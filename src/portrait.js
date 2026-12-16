/*
 * Glyph, local ASCII portrait engine
 * Adapted from Animated ASCII Portrait. See LICENSE-ORIGINAL.txt.
 * Keep this factory self-contained. HTML exports embed the entire function.
 */
function createPortrait(canvas, config, onGrid, offline = false) {
  const ctx=canvas.getContext('2d',{alpha:true,willReadFrequently:true});
  const make=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
  const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(n,hi));
  const read=(key,fallback,lo,hi)=>Number.isFinite(config[key])?clamp(config[key],lo,hi):fallback;
  const smooth=(a,b,x)=>{
    const u=clamp((x-a)/(b-a));
    return u*u*(3-2*u);
  };
  const fract=x=>x-Math.floor(x);
  const TAU=Math.PI*2;
  const rgb=channels=>'rgb('+channels.join(',')+')';
  function random(a,b=0){
    let n=Math.imul(a+23,1597334677)^Math.imul(b+39,3812015801);
    n=Math.imul(n^(n>>>16),0x45d9f3b);
    return ((n^(n>>>16))>>>0)/4294967296;
  }
  const sets={
    classic:'.,:;!-~=+ivx?toafnuJXpZCkhw8O0%#@M',
    binary:'01010101010101',minimal:'.:-=+*#%@',code:'.:<>/[]{}()!$&%#@',
    latin:'iltrcfvxykjueoszhbqdnmwIATUVKZCFHDEBRGMW',
    russian:'гтлксчзхнупжцвяофбюышщГТЛКСЧЗХНУПЖЦВЯОФБЮЫШЩ',
    dari:'ادذرزژوکلطظحخجبپتثچفغهعیسشصضقطمندهگ',
    pashto:'ادډذرړزژږوکلطظحخجبپتټثچفغهعیسښشصضئنڅځقمڼنېګ'
  };
  const palettes={
    phosphor:['003315','00852c','1bf84d','6bff8c','ddffe2'],
    ember:['4c1708','d54a10','ff752b','ffac69','ffe6ba'],
    pearl:['252527','838380','c1c0bb','efefeb','ffffff'],
    mint: ['003825','049962','21db87','68ffac','d0ffdb'],
    sky:  ['08264d','0873bf','20b7fa','6addff','d4f7ff'],
    iris: ['281449','7134cb','a06afa','ce9fff','f3e2ff'],
    rose: ['4a0a28','c33161','ff528e','ff97bd','ffdee4'],
    photo:['312522','856d67','bfa99b','e9d8bd','fff7df']
  };
  const families={
    mono:'"Liberation Mono","Courier New",monospace',
    sans:'Arial,Helvetica,sans-serif',serif:'Georgia,"Times New Roman",serif',
    arabic:'Arabic,"Noto Sans Arabic",Tahoma,sans-serif',
    custom:'UserGlyph,Arabic,Arial,sans-serif'
  };
  const has=(dict,key)=>Object.prototype.hasOwnProperty.call(dict,key);
  const mono=families.mono;
  const symbols=Array.from('01*+x#@%&$?!:/<=>[]{}');
  const xml=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  function ramp(stops, gradient=false){
    const parse=(s,fallback)=>typeof s==='string' && /^#[\da-f]{6}$/i.test(s)?s.slice(1):fallback;
    if(gradient)stops=[parse(config.colorA,'127eff'),parse(config.colorB,'ffc952')];
    const rgbs=stops.map(s=>s.match(/../g).map(a=>parseInt(a,16)));
    return Array.from({length:64},(_,i)=>{
      const p=i*(stops.length-1)/63,k=Math.min(stops.length-2,p|0);
      const fade=gradient? .20+.8*Math.pow(i/63,.55):1;
      return rgb(rgbs[k].map((v,j)=>Math.round(fade*(v+(rgbs[k+1][j]-v)*(p-k)))));
    });
  }
  const plane=make(1,1), sampler=plane.getContext('2d',{willReadFrequently:true});
  const bloom=make(1,1),light=bloom.getContext('2d',{willReadFrequently:true});
  const pointer={x:0,y:0,sx:0,sy:0,active:false,p:0};
  const waves=[];
  let image=null,marks=null,sample=false,screenW=0,screenH=0,W=0,H=0,angle=0,ratio=1;
  let left=0,top=0,width=0,height=0,cw=0,ch=0,rows=0,cols=0;
  let cells=[],map=[],dust=[],colors=[],atlas,atlasColors,aw,ah,chars=[],all=[],center,eyeLine;
  let font=mono,fontSize=10,dw=0,dh=0,custom=false,rtl=false;
  let moving=offline||typeof matchMedia!=='function'||!matchMedia('(prefers-reduced-motion: reduce)').matches;
  let dirty=true,last=0,elapsed=0,resetTime=0,gx=0,gy=0;
  let video=false,sourceCanvas=false,lastMediaTime=-1;
  let luma,mask,queue,sum,weights,hist;
  let camera={dx:0,dy:0,zoom:1};
  let raf=0,observer;
  function redraw(){dirty=true}
  function duration(){return read('duration',6,1,3600)}
  function atTime(t){return config.loop?(t%duration()):t}
  function sourceSize(){
    return [image.videoWidth||image.naturalWidth||image.width,image.videoHeight||image.naturalHeight||image.height];
  }

  // Model coordinates follow the unrotated source. Camera transforms are applied
  // once to the whole drawing, including pointer hit tests and the original view.
  function layout(){
    screenW=offline?canvas.width:canvas.clientWidth;
    screenH=offline?canvas.height:canvas.clientHeight;
    if(!screenW||!screenH||!image)return;
    const [iw,ih]=sourceSize();
    if(!iw||!ih)return;
    const turn=Math.round(read('rotate',0,-360,360)/90);
    angle=turn*Math.PI/2;
    W=turn%2?screenH:screenW;H=turn%2?screenW:screenH;
    ratio=offline?1:clamp(Math.max(1.45,window.devicePixelRatio||1),1,Math.min(2,Math.sqrt(4.5e6/(W*H))));
    canvas.width=Math.round(screenW*ratio);canvas.height=Math.round(screenH*ratio);
    ctx.setTransform(canvas.width/screenW,0,0,canvas.height/screenH,0,0);
    bloom.width=Math.max(1,Math.round(screenW/9));bloom.height=Math.max(1,Math.round(screenH/9));
    const aspect=iw/ih,narrow=W/H<.8;
    const crop=read('zoom',1,1,3);
    const fit=sample?Math.min(H*.975,W*(narrow?1.26:1.01)/aspect):Math.min(H*.96,W*.98/aspect);
    height=fit*crop;width=height*aspect;
    const ux=read('panX',0,-1,1),uy=read('panY',0,-1,1);
    left=W/2-width*(sample?(narrow? .61:.56):.5)+
      (Math.cos(angle)*ux+Math.sin(angle)*uy)*Math.max(width*.5,W*.36);
    top=(sample?H*.479-height*.424:(H-height)/2)+
      (Math.cos(angle)*uy-Math.sin(angle)*ux)*Math.max(height*.5,H*.36);
    const count=Math.round(read('detail',116,24,240));
    rows=Math.max(2,Math.round(count/Math.max(1,aspect/1.12)));
    cols=clamp(Math.round(rows*aspect/.61),2,440);
    cw=width/cols;ch=height/rows;
    if(onGrid)onGrid(cols,rows);
    plane.width=cols;plane.height=rows;
    const n=cols*rows;
    luma=new Float32Array(n);mask=new Uint8Array(n);queue=new Int32Array(n);
    hist=new Uint32Array(256);
    sum=new Float64Array((cols+1)*(rows+1));weights=new Uint32Array(sum.length);
    geometry();makeDust();samplePixels();colorize();
  }
  function geometry(){
    let face={x:.5,y:.43,w:.25,h:.34},eyes=[];
    if(marks?.length>=3){
      const [[a,b],[c,d],[e,f]]=marks;
      const dx=Math.max(.012,c-a),ey=(b+d)/2;
      face={x:(a+c)*.44+e*.12,y:ey+(f-ey)*.21,w:dx*1.15,h:Math.max(.02,(f-ey)*.84)};
      eyes=marks.slice(0,2).map(([x,y])=>({
        x,y,rx:dx*.255,ry:Math.max(1.6/rows,dx*.097*width/height),tilt:(d-b)/dx
      }));
    }
    center=left+width*face.x;
    eyeLine=top+height*(eyes.length?(eyes[0].y+eyes[1].y)/2:face.y);
    map=new Array(rows*cols);
    for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
      const i=y*cols+x,u=(x+.5)/cols,v=(y+.5)/rows,seed=random(x,y);
      const fx=(u-face.x)/face.w,fy=(v-face.y)/face.h,dist=Math.hypot(fx,fy);
      const edge=sample?smooth(0,.122+seed*.04,u)*smooth(1,.944,u)*smooth(0,.105+seed*.03,v)*smooth(.895+seed*.025,.688,v)
        :.16+.84*smooth(0,.055,Math.min(u,1-u,v,1-v)+seed*.013);
      const strand=Math.round(x*.55+Math.sin(y*.08)*1.5);
      const baseHair=smooth(.91,1.52,dist)*smooth(.92,.66,v)*(.21+random(strand,8)**2);
      const cell={
        i,x:left+u*width,y:top+v*height,u,v,seed,edge,baseHair,
        sx:x,sy:y,r:0,g:0,b:0,tone:0,fade:0,color:'',index:0,light:0,
        hair:0,phase:random(strand,9)*5.5,dither:random(i,14)-.5,
        // A rounded head, narrow nasal ridge and receding shoulders form the
        // main relief. Local average luminance supplies smaller features.
        relief:Math.sqrt(Math.max(0,1-dist*dist))*.7+.21*Math.exp(-32*fx*fx-12*fy*fy)
          -.32*smooth(.65,.97,v)-.24*smooth(.85,1.55,dist),
        depth:0,delay:Math.min(1.25,dist*.29)+seed*.35,
        lower:smooth(.5,.96,v),eye:null
      };
      for(const eye of eyes){
        const a=(u-eye.x)/eye.rx,b=(v-eye.y-eye.tilt*(u-eye.x))/eye.ry;
        if(a*a+b*b<=1)cell.eye={a,b,rx:eye.rx*cols,ry:eye.ry*rows,
          lid:clamp(Math.round((eye.y+(u-eye.x)*eye.tilt-eye.ry*1.34)*rows),0,rows-1)*cols+x};
      }
      map[i]=cell;
    }
  }

  // Flood only near-white pixels connected to the outside of the frame.
  // Mark cells before enqueueing to bound memory to one entry per pixel.
  function removeBorder(px){
    let count=0;
    function put(i){
      if(mask[i]===2)return;
      const b=i*4;
      if(!mask[i]&&(luma[i]<.878 ||
          Math.max(px[b],px[b+1],px[b+2])-Math.min(px[b],px[b+1],px[b+2])>35))return;
      queue[count++]=i;mask[i]=2;
    }
    for(let x=0;x<cols;x++){put(x);put((rows-1)*cols+x)}
    for(let y=1;y<rows-1;y++){put(y*cols);put(y*cols+cols-1)}
    for(let j=0;j<count;j++){
      const i=queue[j];
      if(i%cols)put(i-1);
      if(i%cols<cols-1)put(i+1);
      if(i>=cols)put(i-cols);
      if(i<map.length-cols)put(i+cols);
    }
  }
  function samplePixels(){
    if(!image||!map.length||(video&&image.readyState<2))return;
    sampler.clearRect(0,0,cols,rows);
    sampler.imageSmoothingQuality=video?'medium':'high';
    sampler.drawImage(image,0,0,cols,rows);
    if(video)lastMediaTime=image.currentTime;
    const px=sampler.getImageData(0,0,cols,rows).data;
    hist.fill(0);
    for(let i=0;i<map.length;i++){
      const j=i*4;
      luma[i]=(.299*px[j]+.587*px[j+1]+.114*px[j+2])/255;
      mask[i]=px[j+3]<38?1:0;
    }
    if(!sample&&config.cutout)removeBorder(px);
    // Summed-area tables keep the high-pass filter linear in cell count.
    let count=0;
    const stride=cols+1;
    for(let y=0;y<rows;y++){
      let rowLum=0,rowCount=0;
      for(let x=0;x<cols;x++){
        const i=y*cols+x,n=(y+1)*stride+x+1;
        if(!mask[i]){
          hist[clamp(Math.round(luma[i]*255),0,255)]++;count++;
          rowLum+=luma[i];rowCount++;
        }
        sum[n]=sum[n-stride]+rowLum;
        weights[n]=weights[n-stride]+rowCount;
      }
    }
    function percentile(fraction){
      let current=0;
      for(let n=0;n<256;n++)if((current+=hist[n])>=count*fraction)return n/255;
      return 1;
    }
    const lo=sample?0:Math.min(.22,percentile(.025));
    const hi=sample? .96:Math.max(.24,percentile(.986));
    const range=Math.max(.2,hi-lo);
    const bright=read('brightness',1,.5,1.5),contrast=read('contrast',1,.25,2.5);
    const sharp=read('sharpness',1,0,2)*.63;
    cells.length=0;
    for(const c of map){
      const i=c.i,j=4*i;
      if(mask[i]){c.fade=0;continue}
      const x0=Math.max(0,c.sx-3),x1=Math.min(cols,c.sx+4);
      const y0=Math.max(0,c.sy-2)*stride,y1=Math.min(rows,c.sy+3)*stride;
      const count=weights[y1+x1]-weights[y1+x0]-weights[y0+x1]+weights[y0+x0];
      const mean=(sum[y1+x1]-sum[y1+x0]-sum[y0+x1]+sum[y0+x0])/Math.max(count,1);
      const raw=(luma[i]-lo+sharp*(luma[i]-mean))/range;
      const value=clamp((raw*contrast+.4*(1-contrast))*bright);
      c.depth=c.relief+.25*(mean-.45);
      c.tone=Math.pow(value,.76);
      c.fade=c.edge*(px[j+3]/255)*smooth(.012,.17,c.tone);
      c.r=px[j];c.g=px[j+1];c.b=px[j+2];
      c.hair=c.baseHair*(sample?1:smooth(.76,.24,c.tone));
      if(c.fade>.012||c.eye)cells.push(c);
    }
  }

  function indexGlyphs(){
    const photo=config.palette==='photo';
    for(const c of cells){
      if(custom){
        const x=rtl?cols-1-c.sx:c.sx;
        c.index=(c.sy*cols+x)%chars.length;
      }else{
        const level=clamp(.05+.92*c.tone+(c.seed-.5)*.24);
        c.index=Math.min(chars.length-1,Math.floor(level*chars.length));
      }
      c.light=clamp(Math.round(c.tone*61+c.dither*7),0,63);
      if(photo){
        const mul=(53+202*c.tone)/Math.max(c.r,c.g,c.b,1);
        c.color='rgb('+Math.round(c.r*mul)+','+Math.round(c.g*mul)+','+Math.round(c.b*mul)+')';
      }
    }
  }
  function colorize(){
    if(!image||!W||!ch)return;
    colors=ramp(has(palettes,config.palette)?palettes[config.palette]:palettes.ember,config.palette==='gradient');
    const user=typeof config.text==='string'?config.text
      .replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ud800-\udfff\ufffe\uffff]/gu,'').trim():'';
    custom=config.chars==='custom'&&user.length>0;
    chars=custom?Array.from(user).slice(0,64):Array.from(has(sets,config.chars)?sets[config.chars]:sets.classic);
    rtl=custom?/^[^a-zA-Z\u0400-\u04ff]*[\u0600-\u06ff]/u.test(user):
      config.chars==='dari'||config.chars==='pashto';
    all=chars.concat(symbols);
    const arabic=/[\u0600-\u06ff]/.test(chars.join(''));
    font=(arabic&&config.font!=='custom')?families.arabic:
      has(families,config.font)?families[config.font]:mono;
    fontSize=ch*1.10*read('size',1,.7,1.4);
    bake(activeColors());
    indexGlyphs();redraw();
  }
  function activeColors(){
    const mode=config.effect;
    // Theme presets tint the default palette. A chosen swatch takes priority.
    if(config.palette&&config.palette!=='ember')return colors;
    if(mode==='matrix'||mode==='terminal')return greens;
    if(mode==='hologram')return cyan;
    if(mode==='embers')return fire;
    return colors;
  }
  function bake(tones){
    atlasColors=tones;
    // Bake glyphs at a fixed upper tile size to avoid huge textures at 4K.
    const size=clamp(fontSize*ratio,9,38);
    aw=Math.ceil(size*.92);ah=Math.ceil(size*1.42);
    dw=aw*fontSize/size;dh=ah*fontSize/size;
    atlas=make(aw*all.length,ah*64);
    const g=atlas.getContext('2d',{willReadFrequently:true});
    g.font='bold '+size+'px '+font;
    g.textBaseline='middle';g.textAlign='center';
    tones.forEach((color,j)=>{
      g.fillStyle=color;
      for(let i=0;i<all.length;i++)g.fillText(all[i],(i+.5)*aw,(j+.53)*ah,size*.72);
    });
  }
  function makeDust(){
    dust=[];
    const count=clamp(Math.floor(W*H/1050),300,2000);
    for(let i=0;i<count;i++){
      const u=random(i,454),v=random(i,91),x=u*W,y=v*H;
      const d=Math.hypot((x-W/2)/width*1.23,(y-H*.47)/height);
      const fade=smooth(0,.16,v)*smooth(1,.81,v),seed=random(i,72);
      if(seed<.16||d<.2)continue;
      dust.push({x,y,v,fade:smooth(.12,.51,d)*fade*(.095+.49*random(i,284)**3)*(.5+.5*smooth(1,.24,d)),
        char:symbols[Math.floor(random(i,2)*symbols.length)],size:seed,phase:random(i,345)*TAU});
    }
  }

  function orient(g){
    g.translate(screenW/2,screenH/2);
    g.rotate(angle);
    g.translate(-W/2,-H/2);
  }
  function frameTransform(g){
    g.translate(center+camera.dx,eyeLine+camera.dy);
    g.scale(camera.zoom,camera.zoom);
    g.translate(-center,-eyeLine);
  }
  function drawOriginal(g,w,h,original=image){
    if(!image||!W||(video&&image.readyState<2))return;
    g.save();
    g.scale(w/screenW,h/screenH);
    g.fillStyle='#070708';
    g.fillRect(0,0,screenW,screenH);
    orient(g);frameTransform(g);
    g.drawImage(original,left,top,width,height);
    g.restore();
  }

  // A loop closes on whole cycles for rain, particle flight and all oscillators.
  // Non-looping playback uses the natural frequency of each movement.
  function timing(){
    const speed=read('speed',1,.1,4),d=duration();
    const progress=atTime(elapsed)/d;
    const phase=rate=>config.loop?
      TAU*progress*Math.max(1,Math.round(d*speed*rate/TAU)):elapsed*speed*rate;
    const cycle=rate=>fract(phase(rate*TAU)/TAU);
    const tick=rate=>Math.floor(phase(rate*TAU)/TAU);
    return {phase,cycle,tick};
  }
  function blink(timing){
    if(!marks||!config.gaze)return 0;
    const n=timing.tick(1/4.6),a=timing.cycle(1/4.6)*4.6-2.1-random(n,31)*1.45;
    const lid=x=>x>0&&x<.235?Math.sin(x*Math.PI/.235):0;
    return Math.max(lid(a),random(n,54)>.77?lid(a-.32):0);
  }
  // Three screen-space film treatments. The decorative console only uses
  // seeded values, animation time and the portrait's own drawing coordinates.
  const movie=mode=>mode==='cipher'||mode==='trace'||mode==='signal';
  const codebook='01011001ABCDEF78934<>/#%+$01';
  let codeAtlas;
  function codeTiles(){
    if(codeAtlas)return codeAtlas;
    const c=codeAtlas=make(32*codebook.length,48*3);
    const g=c.getContext('2d');
    g.textAlign='center';g.textBaseline='middle';g.font='bold 34px '+mono;
    ['#1dd652','#58ff78','#e1ffdc'].forEach((value,row)=>{
      g.fillStyle=value;
      for(let i=0;i<codebook.length;i++)g.fillText(codebook[i],i*32+16,row*48+25);
    });
    return c;
  }
  function backdrop(t,mode,beat){
    const w=screenW,h=screenH,unit=Math.min(w,h),density=read('density',.72,0,1);
    ctx.save();
    if(!config.transparent){
      const wash=ctx.createRadialGradient(w*.52,h*.45,0,w*.5,h*.5,Math.hypot(w,h)*.54);
      wash.addColorStop(0,'#072713');wash.addColorStop(.48,'#041307');wash.addColorStop(1,'#010502');
      ctx.fillStyle=wash;ctx.fillRect(0,0,w,h);
    }
    const build=t.tick(6);
    if(mode==='trace'){
      const gap=unit/16;
      ctx.fillStyle='#57ff92';
      ctx.globalAlpha=.065;
      for(let x=w*.5%gap;x<w;x+=gap)ctx.fillRect(x,0,unit/1040,h);
      for(let y=h*.5%gap;y<h;y+=gap)ctx.fillRect(0,y,w,unit/1040);
      ctx.globalAlpha=.33;
      for(let x=w*.5%(2*gap);x<w;x+=2*gap){
        for(let y=h*.5%(2*gap);y<h;y+=2*gap){
          ctx.fillRect(x-unit*.004,y,unit*.008,unit*.0013);
          ctx.fillRect(x,y-unit*.004,unit*.0013,unit*.008);
        }
      }
    }
    if(density>0){
      const tiles=codeTiles();
      const depth=mode==='cipher'?2:1;
      for(let layer=0;layer<depth;layer++){
        const step=unit*(layer?.031:.019),spacing=step*.79;
        const span=Math.ceil(h/step)+28;
        for(let i=0;i<w/spacing;i++){
          const seed=i+layer*1031;
          if(random(seed,48)>density*(mode==='cipher'?.96:.63))continue;
          const weight=random(seed,11);
          const x=(i+.5)*spacing;
          const front=fract(t.cycle((layer?.25:.12)+weight*.12)+random(seed,29))*span;
          const length=8+Math.round(random(seed,57)*19);
          const strength=(layer?.87:.50)*(.54+weight*.46)*(mode==='cipher'?1:.68);
          for(let j=0;j<length;j++){
            const y=(front-j)*step;
            if(y<0||y>h+step)continue;
            const margin=Math.abs(x/w-.5);
            const fade=smooth(.04,.40,margin)*.92+.08;
            const edge=smooth(0,.15,y/h)*smooth(1,.80,y/h);
            const index=Math.floor(random(seed*71+j,build>>1)*codebook.length);
            const row=j===0?2:j<4?1:0;
            ctx.globalAlpha=clamp(strength*fade*edge*(1-j/length)**1.25*(j===0?1.5:1)+beat*.025);
            ctx.drawImage(tiles,index*32,row*48,32,48,x-step*.51,y-step*.64,step,step*1.35);
          }
        }
      }
    }
    if(mode==='signal'){
      ctx.fillStyle='#49ff73';
      for(let i=0;i<54;i++){
        const y=random(i,build)*h;
        const x=random(i,69)*w;
        ctx.globalAlpha=.035+.17*random(i,17)**4;
        ctx.fillRect(x,y,(i%2?-1:1)*unit*(.02+.27*random(i,384)),unit*(i%13?.0017:.005));
      }
    }
    ctx.restore();
  }
  function screenScan(t,mode,sweep,beat){
    const w=screenW,h=screenH,u=Math.min(w,h);
    ctx.save();
    if(mode==='trace'){
      const y=sweep*h;
      const tail=ctx.createLinearGradient(0,y-u*.105,0,y+u*.026);
      tail.addColorStop(0,'rgba(24,245,80,0)');tail.addColorStop(.77,'rgba(30,255,90,.30)');
      tail.addColorStop(.81,'rgba(130,255,153,.48)');tail.addColorStop(1,'rgba(0,218,54,0)');
      ctx.fillStyle=tail;ctx.fillRect(.048*w,y-u*.105,.904*w,u*.131);
      ctx.fillStyle='#a5ffae';ctx.globalAlpha=.92;
      ctx.fillRect(.05*w,y,.9*w,u*.0025);
    }
    if(config.crt!==false){
      // Source-atop keeps empty PNG pixels transparent.
      ctx.globalCompositeOperation='source-atop';
      ctx.fillStyle='#000904';ctx.globalAlpha=mode==='signal'?.30:.19;
      const pitch=Math.max(2.5,u/165);
      for(let y=0;y<h;y+=pitch)ctx.fillRect(0,y,w,pitch*.33);
      const y=t.cycle(.16)*(h+u*.24)-u*.12;
      const beam=ctx.createLinearGradient(0,y-u*.12,0,y+u*.12);
      beam.addColorStop(0,'rgba(0,255,70,0)');beam.addColorStop(.52,'rgba(70,255,120,.075)');
      beam.addColorStop(1,'rgba(0,255,70,0)');
      ctx.globalAlpha=1;ctx.fillStyle=beam;ctx.fillRect(0,y-u*.12,w,u*.24);
      const edge=ctx.createRadialGradient(w/2,h/2,u*.24,w/2,h/2,Math.hypot(w,h)*.54);
      edge.addColorStop(0,'rgba(0,0,0,0)');edge.addColorStop(1,'rgba(0,5,0,.60)');
      ctx.fillStyle=edge;ctx.fillRect(0,0,w,h);
    }
    ctx.restore();
    if(config.hud!==false)consoleFrame(t,mode,beat);
  }
  function consoleFrame(t,mode,beat){
    const w=screenW,h=screenH,u=Math.min(w,h),wide=w/h>1.27;
    const leftEdge=.049*w,rightEdge=w-leftEdge;
    const topEdge=.104*h,bottomEdge=h-topEdge;
    const fs=u*(wide?.019:.025);
    const high='#bbffc9',green='#46ff78';
    const kind=mode==='cipher'?'CIPHER':mode==='trace'?'OPTIC':'SIGNAL';
    const clock=t.cycle(.165),stage=t.tick(8);
    ctx.save();
    ctx.textBaseline='middle';ctx.direction='ltr';
    const text=(s,x,y,alpha=1,color=green,size=fs,align='left',max=w)=>{
      ctx.globalAlpha=clamp(alpha);ctx.fillStyle=color;ctx.textAlign=align;
      ctx.font='bold '+size+'px '+mono+',Arabic';
      ctx.fillText(s,x,y,max);
    };
    const bar=(x,y,b,d,a=.9,c=green)=>{
      ctx.fillStyle=c;ctx.globalAlpha=clamp(a);ctx.fillRect(x,y,b,d);
    };
    const line=(x1,y1,x2,y2,alpha=.7)=>{
      ctx.strokeStyle=green;ctx.lineWidth=u*.0016;ctx.globalAlpha=alpha;
      ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
    };
    const bracket=(x,y,sx,sy,r,a)=>{
      bar(x,y,sx*r,sy*u*.0024,a);bar(x,y,sx*u*.0024,sy*r,a);
    };
    for(const sx of [-1,1])for(const sy of [-1,1]){
      bracket(sx>0?.025*w:.975*w,sy>0?.061*h:.939*h,sx,sy,u*.026,.75);
    }
    // Status marker, short instrument labels and animated time segments.
    for(let i=0;i<5;i++){
      const n=(.46+.47*Math.sin(i*1.23+t.phase(2.8))**2)*fs;
      bar(leftEdge+i*fs*.34,topEdge-n*.5,.19*fs,n,.96);
    }
    text('GLYPH / '+kind,leftEdge+2.25*fs,topEdge,.93,high,fs);
    const pct=Math.min(100,Math.floor(clock*145));
    text('CH '+(mode==='cipher'?'01':mode==='trace'?'02':'03')+'   '+String(pct).padStart(3,'0')+'%',rightEdge,topEdge,.94,green,fs,'right');
    for(let i=0;i<26;i++)bar(rightEdge-(26-i)*fs*.32,topEdge+fs*.95,fs*.23,fs*.23,i<26*pct/100?.91:.22);
    if(wide){
      for(let i=0;i<29;i++){
        const pos=i/28;
        bar(rightEdge,topEdge+h*(.12+pos*.53),-u*(i%7===0?.023:.009),u*.00165,.48);
      }
      const y=topEdge+h*(.12+(.5+.5*Math.sin(t.phase(1.35)))*.53);
      bar(rightEdge-.03*u,y,.03*u,u*.0034,.96,high);
      for(let n=0;n<4;n++){
        const hex=(Math.floor(65536*random(stage>>1,n+47))).toString(16).padStart(4,'0').toUpperCase();
        text((n?'  ':'> ')+hex,leftEdge,topEdge+fs*(3.25+n*1.32),.62-n*.085,green,fs*.85);
      }
    }
    if(mode==='trace'){
      const focus=marks?.length===3?marks:null;
      const position=([a,b])=>project(left+a*width,top+b*height);
      const mid=focus?[(focus[0][0]+focus[1][0])*.5,(focus[0][1]+focus[1][1])*.35+focus[2][1]*.3]:[.5,.46];
      const [x,y]=position(mid);
      const radius=focus?clamp((focus[1][0]-focus[0][0])*width*.96,u*.095,u*.30):u*.19;
      const a=t.phase(.95);
      ctx.strokeStyle=green;
      for(let i=0;i<4;i++){
        const start=i*Math.PI/2+a;
        ctx.beginPath();ctx.arc(x,y,radius,start,start+1.07);
        ctx.lineWidth=u*.0016;ctx.globalAlpha=.66;ctx.stroke();
        const cx=x+Math.sin(start)*radius,cy=y+Math.cos(start)*radius;
        bar(cx-.003*u,cy-.003*u,.006*u,.006*u,.97,high);
      }
      for(const sx of [-1,1])for(const sy of [-1,1]){
        bracket(x-radius*sx,y-radius*sy,sx,sy,radius*.21,.92);
      }
      if(focus){
        for(const pt of focus){
          const [px,py]=position(pt);
          line(px-fs*.53,py,px+fs*.53,py,.82);line(px,py-fs*.53,px,py+fs*.53,.82);
        }
      }
    }
    const span=wide?.29*w:.68*w;
    if(!config.transparent){
      const shade=ctx.createLinearGradient(0,0,leftEdge+span,0);
      shade.addColorStop(0,'rgba(0,10,5,.88)');shade.addColorStop(1,'rgba(0,10,5,0)');
      bar(0,bottomEdge-fs*3.1,leftEdge+span,fs*4.4,1,shade);
    }
    const label=mode==='cipher'?'DECODE':mode==='trace'?'SCANNING':'UPLINK';
    text('> '+label+'  /  '+cols+' x '+rows,leftEdge,bottomEdge-1.86*fs,.82,green,fs*.86);
    const message=Array.from(typeof config.caption==='string'?config.caption:'ACCESS GRANTED').slice(0,40);
    const typed=message.slice(0,Math.floor(message.length*clamp(clock*3.8))).join('');
    const shown=typed+(t.tick(2)%2||!typed?'_':'');
    const rtlCaption=/[\u0600-\u06ff]/.test(typed);
    if(message.length){
      if(rtlCaption)ctx.direction='rtl';
      text(shown,leftEdge,bottomEdge-.18*fs,1,high,fs*1.42,'left',span);
      ctx.direction='ltr';
    }
    const bins=wide?48:18;
    const gap=fs*(wide?.34:.32);
    for(let i=0;i<bins;i++){
      const gain=Math.sin(i*.32+t.phase(3.2))*.45+Math.sin(i*.63-t.phase(6))*.3;
      const n=(.24+(.26+Math.abs(gain))**2*(1.9+beat*2.7))*fs;
      bar(rightEdge-(bins-i)*gap,bottomEdge-.5*fs-n*.5,gap*.56,n,.58+.35*random(i,2),i%7?green:high);
    }
    ctx.restore();
  }
  function rain(t){
    const step=clamp(H/62,9,36),trail=Math.ceil(H/step*.34),span=Math.ceil(H/step)+trail;
    ctx.font='bold '+step+'px '+mono;
    const seed=t.tick(9);
    for(let i=0;i<W/step;i++){
      const x=(i+.5)*step;
      const front=fract(t.cycle(.17+.22*random(i,17))+random(i,9))*span;
      for(let j=0;j<trail;j++){
        const y=(Math.floor(front)-j)*step;
        if(y<0||y>H)continue;
        ctx.fillStyle=j===0?'#abffd0':'#36ff8e';
        ctx.globalAlpha=(j===0? .8:.40*(1-j/trail)**2)*(.6+.4*random(i,8));
        ctx.fillText(symbols[Math.floor(random(i*223+j,seed)*symbols.length)],x,y);
      }
    }
  }
  function helix(t){
    const thickness=Math.min(W*.139,H*.128);
    const span=Math.min(W*.33,width*.50);
    const step=clamp(H/76,7,26);
    ctx.font='bold '+step+'px '+mono;
    for(const side of [-1,1]){
      const x=W/2+span*side;
      for(let n=0;n*step<H;n++){
        const y=n*step,v=y/H;
        const a=v*TAU*2.7+t.phase(1.63)+side*1.3;
        const w=Math.sin(a)*thickness;
        const fade=smooth(0,.15,v)*smooth(1,.84,v);
        if(n%3===0){
          ctx.globalAlpha=.25*fade;ctx.fillStyle=colors[39];
          for(let k=-.85;k<.9;k+=.2)ctx.fillText('·',x+k*w,y);
        }
        for(const z of [-1,1]){
          const depth=.5+.5*z*Math.cos(a);
          ctx.globalAlpha=(.28+.57*depth)*fade;
          ctx.fillStyle=z>0?colors[60]:'#5af0ee';
          const letter=Math.floor(4*random(n,13));
          ctx.fillText((z>0?'AGCT':'TCGA')[letter],x+w*z,y);
        }
      }
    }
  }
  function orbits(t,front){
    const radius=Math.min(W*.365,H*.45);
    ctx.font='bold '+clamp(radius*.042,9,32)+'px '+mono;
    for(let j=0;j<3;j++){
      const tilt=(j-1)*.52-.31;
      for(let i=0;i<100;i++){
        const a=i/100*TAU+(j===1?-1:1)*t.phase(.8+j*.2)+j;
        const z=Math.sin(a);
        if((z>=0)!==front)continue;
        const u=Math.cos(a)*radius*(.86+.11*j),v=z*radius*.28;
        ctx.globalAlpha=(front? .25:.14)+.49*random(i,j)**5;
        ctx.fillStyle=colors[30+Math.round(30*random(i,3))];
        ctx.fillText(i%11===0?'+':'·',W/2+u*Math.cos(tilt)-v*Math.sin(tilt),
          H*.484+u*Math.sin(tilt)+v*Math.cos(tilt));
      }
    }
  }
  function sparks(t){
    ctx.font='bold '+clamp(H*.014,9,28)+'px '+mono;
    for(let i=0;i<220;i++){
      const f=fract(random(i,7)+t.cycle(.10+.2*random(i,90)));
      const x=W*(.06+.88*random(i,3))+.08*height*Math.sin(f*4+i);
      const y=H*(1-f);
      ctx.globalAlpha=Math.sin(f*Math.PI)*(.25+.71*random(i,2));
      ctx.fillStyle=i%4?'#ff8b38':'#ffce87';
      ctx.fillText(i%6?'•':'*',x,y);
    }
  }
  function atmosphere(t,mode,air){
    ctx.save();
    if(config.particles!==false){
      ctx.fillStyle=colors[29];ctx.font=clamp(H/73,9,25)+'px '+mono;
      const wave=t.phase(.87),spin=t.phase(.41),drift=t.phase(.32);
      for(const dot of dust){
        const q=dot.phase,f=.65+.35*Math.sin(wave+q*7);
        const x=dot.x+Math.sin(spin+q)*14*air;
        const y=dot.y+Math.cos(drift+q*.5)*13*air;
        ctx.globalAlpha=dot.fade*f;
        if(dot.size>.53)ctx.fillText(dot.char,x,y);
        else ctx.fillRect(x,y,1.3,1.3);
      }
    }
    if(mode==='matrix')rain(t);
    if(mode==='dna')helix(t);
    if(mode==='orbit')orbits(t,false);
    if(mode==='embers')sparks(t);
    ctx.restore();
  }
  function overlays(t,mode,scan,typing){
    ctx.save();
    if(mode==='orbit')orbits(t,true);
    if(mode==='terminal'||mode==='hologram'){
      const step=Math.max(3,Math.round(H/240));
      ctx.fillStyle=mode==='hologram'?'#86efff':'#0a1a0d';
      ctx.globalAlpha=mode==='hologram'? .095:.29;
      for(let y=0;y<H;y+=step)ctx.fillRect(0,y,W,1);
      if(mode==='terminal'){
        const step=clamp(H/56,11,26);
        ctx.font=step+'px '+mono;
        ctx.fillStyle='#72f29f';ctx.globalAlpha=.8;
        ctx.textAlign='left';
        const s='> render '+cols+'x'+rows;
        ctx.fillText(s.slice(0,Math.floor(t.cycle(.22)*40))+(t.tick(2)%2?'_':''),W*.043,H*.921);
      }
    }
    if(mode==='scan'){
      const y=top+height*scan;
      const glow=ctx.createLinearGradient(0,y-H*.09,0,y+H*.025);
      glow.addColorStop(0,'transparent');glow.addColorStop(.78,colors[42]);glow.addColorStop(1,'transparent');
      ctx.globalAlpha=.2;ctx.fillStyle=glow;
      ctx.fillRect(0,y-H*.09,W,H*.115);
      ctx.globalAlpha=.72;ctx.fillStyle=colors[59];
      ctx.fillRect(0,y,W,Math.max(1,H/740));
    }
    if(mode==='typewriter'&&typing<1&&t.tick(6)%3){
      ctx.fillStyle=colors[63];ctx.globalAlpha=.96;
      const x=fract(typing*rows);
      ctx.fillRect(left+(rtl?1-x:x)*width,top+Math.floor(typing*rows)*ch,cw,ch);
    }
    ctx.restore();
  }
  const greens=ramp(['01230f','087333','11cd50','54ff92','c6ffe9']);
  const cyan=ramp(['002538','036a86','0bb9d6','6be5fa','dcffff']);
  const fire=ramp(['4c140e','b03105','ff7102','ffbd3e','fff2cb']);
  function draw(){
    if(!image||!atlas||!screenH||!screenW)return;
    const mode=config.effect||'classic',t=timing(),p=pointer;
    const beat=read('beat',0,0,1),air=read('motion',1,0,2);
    const cinema=movie(mode);
    const sweep=.5-.384*Math.cos(t.phase(1.69)+.66);
    const density=read('density',.72,0,1);
    const tilt=Math.sin(angle),vertical=Math.cos(angle);
    const intro=config.loop?5:resetTime+elapsed*read('speed',1,.1,4);
    if((video&&image.currentTime!==lastMediaTime)||sourceCanvas){
      samplePixels();indexGlyphs();
    }
    const breathing=t.phase(1.35),breathe=Math.sin(breathing)*air;
    if(offline){
      p.sx=W*(.53+.22*Math.sin(t.phase(1.5)));p.sy=H*(.51+.16*Math.cos(t.phase(1.68)));
      p.p=config.loop? .85:smooth(1.3,1.8,intro);
      waves.length=0;
      const age=config.loop?t.cycle(1/duration())*duration()-duration()*.46:elapsed-3.5;
      if(age>=0&&age<2)waves.push({x:center,y:eyeLine+height*.09,t:elapsed-age});
    }else{
      p.sx+=(p.x-p.sx)*.14;p.sy+=(p.y-p.sy)*.14;
      p.p+=((p.active?1:0)-p.p)*.11;
    }
    const strength=p.p;
    const ax=Math.sin(t.phase(.92))*.14*(1-strength)+clamp((p.sx-center)/Math.max(W*.26,100),-1,1)*strength;
    const ay=Math.sin(t.phase(.48))*.09*(1-strength)+clamp((p.sy-eyeLine)/Math.max(100,H*.32),-1,1)*strength;
    gx=offline||config.loop?ax:gx+(ax-gx)*.13;
    gy=offline||config.loop?ay:gy+(ay-gy)*.13;
    const lid=blink(t);
    while(waves.length&&(elapsed-waves[0].t>2||elapsed<waves[0].t))waves.shift();
    ctx.save();
    ctx.globalAlpha=1;
    if(config.transparent)ctx.clearRect(0,0,screenW,screenH);
    else{
      ctx.fillStyle='#070708';
      ctx.fillRect(0,0,screenW,screenH);
    }
    if(cinema)backdrop(t,mode,beat);
    orient(ctx);
    ctx.textAlign='center';ctx.textBaseline='middle';
    atmosphere(t,mode,air);
    const staged=mode==='reveal'||mode==='typewriter';
    const zoom=1+(staged?0:.205*(1-smooth(0,2.1,intro)))+.0045*Math.sin(t.phase(.61))*air+.053*beat;
    const offsetX=2.7*Math.sin(t.phase(.56))*air,offsetY=1.9*Math.sin(t.phase(.76))*air;
    camera={zoom,dx:offsetX,dy:offsetY};
    ctx.save();frameTransform(ctx);
    const mx=(p.sx-center-offsetX)/zoom+center,my=(p.sy-eyeLine-offsetY)/zoom+eyeLine;
    const radius=clamp(height*.21,80,224),r2=radius*radius;
    const photo=config.palette==='photo';
    const tones=activeColors();
    if(tones!==atlasColors)bake(tones);
    const scan=.5-.63*Math.cos(t.phase(1.34));
    const phase=t.phase(3.21),wind=t.phase(1.28),gust=t.phase(2.176),fly=t.phase(2.7);
    const shimmer=t.phase(2),sway=Math.sin(t.phase(.8))*air,water=t.phase(6);
    const progress=t.cycle(.163);
    const typing=Math.min(1,progress*1.65)*(1-smooth(.84,1,progress));
    const chunks=t.tick(11),phaseID=t.tick(4.5);
    const glitch=random(chunks,771)>.68;
    const depthX=(gx+Math.sin(t.phase(1.1))*.16)*width*.068;
    const depthY=(gy+Math.cos(t.phase(1.31))*.15)*height*.055;
    const letterWave=t.phase(4.1);
    const explosion=Math.pow(Math.max(0,-Math.cos(t.phase(1.45))),2);
    const shift=1.2-1.42*(.5+.5*Math.cos(t.phase(1.19)));
    const laser=t.phase(2.65);
    // Reveal is a genuine wipe from the source image to the glyph surface.
    if(mode==='reveal'&&(!video||image.readyState>=2)){
      ctx.save();
      ctx.beginPath();ctx.rect(left+width*clamp(shift),top,width*(1-clamp(shift)),height);ctx.clip();
      ctx.drawImage(image,left,top,width,height);ctx.restore();
    }
    ctx.font='bold '+fontSize+'px '+font;
    const tick=t.tick(9);
    for(const c of cells){
      let x=c.x,y=c.y,a=c.fade,idx=c.index,l=c.light,ink=c.color;
      c.alpha=0;
      let glint=beat*.61;
      if(intro<2.2&&!staged){
        const phase=(intro-c.delay)/.54;
        if(phase<=0)continue;
        if(phase<1){
          a*=smooth(0,.45,phase);
          idx=chars.length+Math.floor(intro*29+c.seed*97)%symbols.length;
          x+=ch*(c.seed-.46)*(1-phase)**2*7;
          l=Math.min(63,l+11);
        }
      }
      if(c.eye&&config.gaze){
        const e=c.eye;
        const shiftX=Math.round(gx*e.rx*.274*(1-e.a*e.a)),shiftY=Math.round(gy*e.ry*.25);
        const src=map[c.i-shiftX-shiftY*cols];
        if(src?.eye){
          idx=src.index;l=src.light;ink=src.color;a=src.fade;
          const q=src.eye;
          if(Math.abs((q.a-.065)*q.rx)<.54&&Math.abs((q.b+.20)*q.ry)<.54){
            idx=chars.length+2;l=62;ink='#fff';a=.98;
          }
        }
        const line=-1.05+1.94*lid-.2*e.a**2;
        if(lid>.025&&e.b<line){
          const skin=map[c.eye.lid];
          if(skin){idx=skin.index;l=skin.light;a=skin.fade;ink=skin.color}
          if(e.b>line-.38)a*=.16;
        }
      }
      if(a<=.01)continue;
      y-=breathe*c.lower*height*.005;
      x+=c.lower*((x-W/2)*breathe*.009+sway*1.35);
      if(c.hair>.001){
        const s=-c.v*5.7+c.phase*.15;
        const g=(.66*Math.sin(wind+s)+.34*Math.sin(gust+1.7*s+c.phase))*air*c.hair;
        x+=g*ch*1.2;
        y+=ch*(.55*g+air*c.hair*.21*Math.sin(fly+c.u*14));
      }
      if(strength>.01){
        const dx=x-mx,dy=y-my,d2=dx*dx+dy*dy;
        if(d2<r2){
          const d=Math.sqrt(d2)||1,f=(1-d2/r2)**2*strength,wave=Math.sin(d*.076-water);
          const s=wave*f*4.6/d;
          x+=dx*s;y+=dy*s;
          glint=Math.max(glint,f*(.48+.38*wave));
        }
      }
      for(const w of waves){
        const age=elapsed-w.t,dx=x-w.x,dy=y-w.y,dist=Math.sqrt(dx*dx+dy*dy)||1;
        const band=1-Math.abs(dist-age*Math.max(420,W*.5))/58;
        if(band>0){
          const force=band*band*(1-age*.5);
          glint=Math.max(glint,force);
          x+=dx/dist*force*14;y+=dy/dist*force*14;
        }
      }
      if(random(c.i,phaseID)>.992){
        glint+=.55*air;
        if(!custom)idx=Math.min(chars.length-1,idx+2);
      }
      let split=0,echo=0;
      switch(mode){
        case 'cipher':{
          // The face resolves wherever a column of bright characters passes.
          const head=fract(random(c.sx,13)+t.cycle(.17+.14*random(c.sx,41)));
          const d=fract(head-c.v);
          const power=Math.max(0,1-d/.16)*density;
          glint+=power*.95+.09*c.tone;
          if(!custom&&power>.36&&c.seed<power)idx=chars.length+(c.sx+c.sy+(tick>>1))%2;
          y+=power*ch*.6*air;
          break;
        }
        case 'trace':{
          const pos=screenH/2+(x-W/2)*tilt+(y-H/2)*vertical;
          const delta=sweep-pos/screenH;
          const highlight=1-smooth(0,.067,Math.abs(delta));
          const fraction=smooth(-.04,.02,delta);
          a*=.61+.39*fraction;
          glint+=highlight*.95;
          if(!custom&&c.seed>.5&&delta<-.012)idx=chars.length+((c.sx+c.sy)%2);
          x+=highlight*(x-center)*.047*air;
          break;
        }
        case 'signal':{
          const band=random(Math.floor(c.sy/3),chunks);
          const tear=band>.908?((band-.908)/.092)**2:0;
          const pulse=Math.sin(c.v*32+laser);
          x+=ch*(pulse*.29+tear*(9+beat*8)*Math.sign(pulse))*air;
          echo=(1.03+.63*Math.cos(c.v*10+phase)+tear*3)*air;
          a*=.78+.22*Math.cos(c.v*92-wind);
          glint+=.19+.44*tear;
          if(!custom&&tear>.56)idx=chars.length+Math.floor(random(c.i,chunks)*symbols.length);
          break;
        }
        case 'matrix':{
          const head=fract(random(c.sx,13)+t.cycle(.2+.17*random(c.sx,3)));
          const d=fract(head-c.v);
          a*=.68+.32*smooth(.3,0,d);
          if(d<.09){glint+=.83*(1-d/.09);idx=chars.length+Math.floor(random(c.i,tick)*symbols.length)}
          break;
        }
        case 'glitch':{
          const rx=random(Math.floor(c.sy/4),chunks);
          if(rx<(glitch? .31:.06)){
            const step=random(c.sy>>2,chunks+14)-.5;
            x+=width*step*(glitch? .135:.029);
            split=(.5+c.seed)*cw*(glitch?2:.71);
            glint+=.3;
          }
          break;
        }
        case 'reveal':{
          const delta=shift-c.u;
          if(delta<-.01)continue;
          a*=smooth(-.01,.035,delta);
          if(delta<.055){x-=cw*c.seed*5;glint+=.9}
          break;
        }
        case 'burst':{
          const power=clamp(explosion*1.55-c.seed*.51);
          const q=(c.seed-.5)*3*power;
          const dx=x-center,dy=y-eyeLine-height*.07;
          x+=power*(dx*1.12+Math.sin(q*7)*width*.32);
          y+=power*(dy*1.12+Math.cos(q*4+c.phase)*height*.38);
          glint+=power*.87;a*=1-.65*power;
          break;
        }
        case 'hologram':{
          const crosstalk=Math.cos(c.v*14-phase);
          const stripe=Math.max(0,1-Math.abs(c.v-scan)*13);
          x+=cw*(crosstalk*.45+stripe*(random(c.sy,tick)-.5)*7);
          glint+=stripe*.65;
          a*=.84+.16*Math.sin(c.v*134+laser);
          break;
        }
        case 'parallax':{
          x+=depthX*(c.depth-.21);y+=depthY*(c.depth-.21);
          glint+=.17*Math.max(0,-gx*(c.u-.5)*2+gy*(c.v-.5));
          break;
        }
        case 'dna':{
          const d=Math.sin(phase+c.v*TAU*2.7);
          x+=d*ch*(1-c.tone)*2;
          const along=Math.abs((c.u-.5)-d*.2);
          if(along<.04){glint+=.42;if(!custom&&c.seed>.5)idx=chars.length+(c.sx%2)}
          break;
        }
        case 'terminal':{
          const column=(c.sy+fract(c.u*2))/rows;
          a*=.5+.5*smooth(.03,-.01,column-typing);
          if(!custom)idx=chars.length+((c.sx+c.sy+Math.floor(random(c.i,chunks)*2))%2);
          if(Math.abs(column-typing)<.018)glint+=.81;
          break;
        }
        case 'typewriter':{
          const pos=(c.sy+(rtl?1-c.u:c.u))/rows;
          if(pos>typing)a*=.13;
          else glint+=smooth(.043,0,typing-pos)*.85;
          break;
        }
        case 'wave':{
          const d=c.u*11+c.v*4;
          y+=height*.035*Math.sin(d-phase);x+=width*.013*Math.cos(phase-c.v*10);
          glint+=.38*Math.max(0,Math.cos(d-phase));
          break;
        }
        case 'orbit':{
          const d=c.phase+laser;
          x+=cw*Math.cos(d)*c.hair*2;
          y+=ch*Math.sin(d)*c.hair;
          glint+=.35*Math.max(0,Math.sin(c.u*7+c.v*6+phase))**5;
          break;
        }
        case 'prism':{
          split=cw*(.8+1.3*(.5+.5*Math.sin(phase-c.v*8+c.u*2)));
          x+=Math.sin(c.v*8-phase)*cw;
          break;
        }
        case 'embers':{
          const f=fract(c.seed+t.cycle(.33));
          const lift=Math.max(0,f-.42)*smooth(1,.94,f)*c.hair;
          y-=height*.28*lift;x+=Math.sin(c.phase+laser)*cw*lift*11;
          glint+=lift*1.7;
          break;
        }
        case 'scan':{
          const d=scan-c.v,edge=1-smooth(0,.057,Math.abs(d));
          glint+=edge;
          x+=edge*(x-W/2)*.045;
          a*=.65+.35*smooth(-.04,.02,d);
          break;
        }
        case 'echo':{
          echo=Math.sin(letterWave+c.v*3);
          x+=cw*echo*1.9;
          break;
        }
      }
      if(x<-dw||x>W+dw||y<-dh||y>H+dh)continue;
      if(glint>0)l=clamp(Math.round(l+glint*27),0,63);
      const alpha=clamp(a*(.962+.038*Math.cos(shimmer+c.phase+c.v*14))+glint*.2);
      const color=photo?(glint>.58?'#fff':ink):tones[l];
      if(split){
        ctx.globalAlpha=alpha*.62;
        ctx.fillStyle='#ff2266';ctx.fillText(all[idx],x+split,y,fontSize*.72);
        ctx.fillStyle='#27ebff';ctx.fillText(all[idx],x-split,y,fontSize*.72);
      }else if(echo){
        ctx.globalAlpha=alpha*.33;
        ctx.drawImage(atlas,idx*aw,l*ah,aw,ah,x-dw*.5-echo*cw*5,y-dh*.5-ch*.4,dw,dh);
        ctx.globalAlpha=alpha*.17;
        ctx.drawImage(atlas,idx*aw,l*ah,aw,ah,x-dw*.5-echo*cw*10,y-dh*.5-ch*.8,dw,dh);
      }
      ctx.globalAlpha=alpha;
      if(photo){
        ctx.fillStyle=color;
        ctx.fillText(all[idx],x,y,fontSize*.72);
      }else{
        ctx.drawImage(atlas,idx*aw,l*ah,aw,ah,x-dw*.5,y-dh*.5,dw,dh);
      }
      c.px=x;c.py=y;c.alpha=alpha;c.glyph=all[idx];c.ink=color;
    }
    ctx.restore();
    overlays(t,mode,scan,typing);
    ctx.restore();
    if(cinema)screenScan(t,mode,sweep,beat);
    if(config.glow>0){
      light.clearRect(0,0,bloom.width,bloom.height);
      light.drawImage(canvas,0,0,bloom.width,bloom.height);
      ctx.save();
      ctx.globalCompositeOperation='lighter';
      ctx.globalAlpha=.52*clamp(config.glow);
      ctx.drawImage(bloom,0,0,screenW,screenH);
      ctx.restore();
    }
    dirty=false;
  }

  function project(x,y){
    x=(x-center)*camera.zoom+center+camera.dx-W/2;
    y=(y-eyeLine)*camera.zoom+eyeLine+camera.dy-H/2;
    return [screenW/2+x*Math.cos(angle)-y*Math.sin(angle),screenH/2+x*Math.sin(angle)+y*Math.cos(angle)];
  }
  // Text is the unanimated luminance grid, cropped and rotated with the source.
  // Reserve spaces for dark cells so Unicode exports retain their silhouette.
  function toText(){
    if(!map.length)return '';
    const turned=Math.abs(Math.sin(angle))>.5;
    const nx=turned?rows:cols,ny=turned?cols:rows;
    const lines=Array.from({length:ny},()=>new Array(nx).fill(' '));
    for(const c of cells){
      if(c.fade<.14||c.tone<.055)continue;
      const x=screenW/2+(c.x-W/2)*Math.cos(angle)-(c.y-H/2)*Math.sin(angle);
      const y=screenH/2+(c.x-W/2)*Math.sin(angle)+(c.y-H/2)*Math.cos(angle);
      if(x<0||x>=screenW||y<0||y>=screenH)continue;
      const col=turned?(Math.sin(angle)>0?rows-1-c.sy:c.sy):(Math.cos(angle)>0?c.sx:cols-1-c.sx);
      const row=turned?(Math.sin(angle)>0?c.sx:cols-1-c.sx):(Math.cos(angle)>0?c.sy:rows-1-c.sy);
      lines[row][col]=chars[c.index];
    }
    return lines.map(line=>(rtl?line.reverse():line).join('')).join('\n')+'\n';
  }
  // Capture the current glyph positions without embedding the original photo.
  function toSVG(){
    if(dirty)draw();
    const out=['<svg xmlns="http://www.w3.org/2000/svg" width="'+screenW+'" height="'+screenH+
      '" viewBox="0 0 '+screenW+' '+screenH+'">'];
    if(!config.transparent)out.push('<rect width="100%" height="100%" fill="#070708"/>');
    out.push('<g font-family="'+xml(font)+'" font-weight="bold" font-size="'+fontSize.toFixed(2)+
      '" text-anchor="middle" dominant-baseline="central">');
    const base=modeNeedsGrid();
    for(const c of cells){
      const alpha=base?c.fade:c.alpha;
      if(!(alpha>.015))continue;
      const [x,y]=project(base?c.x:c.px,base?c.y:c.py);
      if(x<-dw||y<-dh||x>screenW+dw||y>screenH+dh)continue;
      const color=base?(config.palette==='photo'?c.color:atlasColors[c.light]):c.ink;
      const glyph=base?chars[c.index]:c.glyph;
      const sx=x.toFixed(2),sy=y.toFixed(2);
      const rot=angle?' transform="rotate('+Math.round(angle*360/TAU)+' '+sx+' '+sy+')"':'';
      out.push('<text x="'+sx+'" y="'+sy+'"'+rot+' fill="'+xml(color)+'" opacity="'+alpha.toFixed(3)+'">'+xml(glyph)+'</text>');
    }
    return out.join('')+'</g></svg>';
  }
  function modeNeedsGrid(){
    return config.effect==='reveal'||!cells.some(c=>c.alpha>.1);
  }
  function frame(now){
    raf=requestAnimationFrame(frame);
    if(!image||!W||!H||document.hidden)return;
    const step=video||sourceCanvas?1000/30:1000/40;
    if(!dirty&&(!moving||now-last<step))return;
    if(moving&&last)elapsed+=Math.min(.15,(now-last)/1000);
    last=now;draw();
  }
  function setImage(img,points=null,isSample=false){
    image=img;marks=points;sample=isSample;
    video=!!img&&typeof img.videoWidth==='number';
    sourceCanvas=!!img&&typeof img.getContext==='function';
    lastMediaTime=-1;
    layout();replay(false);
  }
  function replay(explicit=true){
    if(explicit)moving=true;
    waves.length=0;last=0;elapsed=0;gx=gy=0;pointer.p=0;
    resetTime=moving?(explicit?0:.58):5;redraw();
  }
  function play(yes){
    if(moving===yes)return;
    moving=yes;last=0;
    if(moving)redraw();
  }
  function seek(seconds){
    elapsed=Number.isFinite(seconds)?Math.max(0,seconds):0;
    resetTime=.58;last=0;waves.length=0;draw();
  }
  function track(event){
    const rect=canvas.getBoundingClientRect();
    const x=(event.clientX-rect.left)*screenW/rect.width-screenW/2;
    const y=(event.clientY-rect.top)*screenH/rect.height-screenH/2;
    pointer.x=W/2+x*Math.cos(angle)+y*Math.sin(angle);
    pointer.y=H/2-x*Math.sin(angle)+y*Math.cos(angle);
    if(!pointer.active&&pointer.p<.08){pointer.sx=pointer.x;pointer.sy=pointer.y}
    pointer.active=true;
  }
  function push(event){
    if(!moving)return;
    track(event);
    if(waves.length>=4)waves.shift();
    waves.push({x:pointer.x,y:pointer.y,t:elapsed});
  }
  const leave=()=>pointer.active=false;
  let resized;
  function resize(){clearTimeout(resized);resized=setTimeout(layout,70)}
  function destroy(){
    observer?.disconnect();
    if(raf)cancelAnimationFrame(raf);
    if(!offline){
      clearTimeout(resized);
      window.removeEventListener('resize',resize);
      window.removeEventListener('blur',leave);
      canvas.removeEventListener('pointermove',track);
      canvas.removeEventListener('pointerdown',push);
      canvas.removeEventListener('pointerleave',leave);
      canvas.removeEventListener('pointercancel',leave);
    }
    image=null;cells=[];map=[];atlas=null;
  }
  if(!offline){
    canvas.addEventListener('pointermove',track);
    canvas.addEventListener('pointerdown',push);
    canvas.addEventListener('pointerleave',leave);
    canvas.addEventListener('pointercancel',leave);
    window.addEventListener('blur',leave);
    window.addEventListener('resize',resize);
    if(typeof ResizeObserver==='function'){
      observer=new ResizeObserver(resize);observer.observe(canvas);
    }
    raf=requestAnimationFrame(frame);
  }
  return {
    setImage,layout,colorize,redraw,play,replay,seek,renderAt:seek,drawOriginal,toSVG,toText,destroy,
    get time(){return atTime(elapsed)},get playing(){return moving},
    setMarks(points){marks=points;gx=gy=0;layout();resetTime=5}
  };
}
