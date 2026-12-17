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
    const photo=displayPalette==='photo';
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
    titleCache=null;
    if(!image||!W||!ch)return;
    sceneCache.clear();displayMode=displayPalette=null;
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
    paintScene(config.sequence?Math.min(2,Math.floor(3*atTime(elapsed)/duration())):0);
    indexGlyphs();redraw();
  }
  function activeColors(){
    const mode=displayMode;
    // Theme presets tint the default palette. A chosen swatch takes priority.
    if(displayPalette&&displayPalette!=='ember')return colors;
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
  // Six screen-space film treatments. The decorative console only uses
  // seeded values, animation time and the portrait's own drawing coordinates.
  const channels={
    cipher:['CIPHER','DECODE','01'], trace:['OPTIC','SCANNING','02'], signal:['SIGNAL','UPLINK','03'],
    globe:['GLOBE','ORBIT','04'], irisScan:['IRIS','FOCUS','05'], printScan:['RIDGES','SWEEP','06']
  };
  const movie=mode=>Object.hasOwn(channels,mode);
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
  // Three decorative instruments. Their geometry and pulse paths are generated
  // locally. The imaginary print and iris never use pixels from the portrait.
  let globeMesh;
  function makeGlobeMesh(){
    // Rough silhouettes, sampled once in equal-area rows on a unit sphere.
    const land=[
      [-168,66,-148,71,-127,69,-114,72,-96,71,-83,63,-94,56,-82,52,-75,62,-55,53,-70,43,-81,32,-81,25,-88,30,-98,26,-96,18,-87,21,-80,9,-84,8,-95,15,-106,20,-118,34,-125,49,-137,58,-149,61,-167,56,-159,62],
      [-74,77,-40,84,-20,80,-23,70,-46,59,-53,67],
      [-81,9,-72,12,-61,10,-49,1,-35,-6,-43,-23,-51,-28,-57,-38,-66,-55,-74,-51,-70,-25,-77,-14,-81,-4],
      [-17,16,-14,28,-6,36,9,37,11,34,32,31,43,12,51,12,48,3,42,-2,40,-15,33,-23,28,-34,19,-35,12,-19,8,-6,9,4,-3,5,-12,8],
      [49,-12,50,-20,45,-26,43,-20],
      [-9,36,-9,43,-1,44,-4,49,8,55,17,55,25,61,24,66,9,56,5,62,20,71,39,68,31,63,46,68,68,72,90,74,101,77,122,72,144,72,166,68,178,66,159,61,156,51,147,59,135,54,130,44,121,40,120,31,110,21,108,11,104,10,101,4,96,16,87,22,78,8,72,18,66,24,56,25,49,29,53,22,44,13,39,23,34,31,26,37,36,43,28,44,22,37,16,45,15,37,9,43,1,42,-2,37],
      [-7,50,-4,58,1,52],[141,45,141,37,132,32,137,38],
      [111,-12,119,-16,130,-12,136,-15,143,-11,153,-26,149,-37,138,-35,131,-31,115,-35],
      [106,0,117,6,119,-5,111,-4],[95,6,106,-6,104,-7],[131,-3,141,-2,152,-10,139,-8]
    ];
    function surface(lon,lat){
      const a=lon*TAU/360,b=lat*TAU/360;
      return [Math.sin(a)*Math.cos(b),-Math.sin(b),Math.cos(a)*Math.cos(b)];
    }
    const dots=[],grid=[];
    for(let lat=-56;lat<84;lat+=2.15){
      const step=2.15/Math.cos(lat*TAU/360);
      for(let lon=-178;lon<180;lon+=step){
        if(land.some(coast=>{
          let hit=false;
          for(let i=0,j=coast.length-2;i<coast.length;j=i,i+=2){
            const a=coast[i+1],b=coast[j+1];
            if((a>lat)!==(b>lat)&&lon<coast[i]+(coast[j]-coast[i])*(lat-a)/(b-a))hit=!hit;
          }
          return hit;
        }))dots.push(surface(lon,lat));
      }
    }
    for(let lat=-75;lat<=75;lat+=15)grid.push(Array.from({length:73},(_,j)=>surface(j*5,lat)));
    for(let lon=0;lon<360;lon+=15)grid.push(Array.from({length:37},(_,j)=>surface(lon,j*5-90)));
    const nodes=[[-125,45],[-77,42],[-53,-12],[-66,-36],[1,49],[11,8],[29,-21],[34,41],[81,27],[116,36],[141,-26],[137,57]].map(p=>surface(...p));
    const links=[[0,1],[0,2],[1,4],[1,2],[2,3],[2,5],[4,5],[4,7],[4,8],[5,6],[6,8],[7,8],[7,9],[8,9],[8,10],[9,10],[9,11],[11,0],[10,0]];
    const paths=links.map(([a,b])=>Array.from({length:33},(_,i)=>{
      const f=i/32,v=nodes[a].map((n,k)=>n*(1-f)+nodes[b][k]*f);
      const h=1+.22*Math.sin(Math.PI*f),len=Math.hypot(...v);
      return v.map(q=>q*h/len);
    }));
    return {dots,grid,nodes,paths};
  }
  function cinemaFX(t,mode,beat,air){
    if(mode!=='globe'&&mode!=='irisScan'&&mode!=='printScan')return;
    const w=screenW,h=screenH,u=Math.min(w,h),wide=w/h>1.27,tall=h/w>1.4;
    const r=u*(wide?.207:.166),x=wide?.212*w:.24*w,y=h*(wide?.488:tall?.573:.493);
    const green='#41ff7b',ice='#d1ffdf',mid='#19d964',hud=config.hud!==false;
    const phase=t.phase(1.48),spin=t.phase(.64),wave=t.phase(3.35);
    const pct=t.cycle(.165),pulse=1+.034*beat+.009*Math.sin(wave)*air;
    const widthUnit=Math.max(.006,.66/r);
    function arc(cx,cy,rad,alpha=.7,weight=1,color=green,start=0,end=TAU){
      ctx.beginPath();ctx.arc(cx,cy,rad,start,end);
      ctx.strokeStyle=color;ctx.lineWidth=widthUnit*weight;ctx.globalAlpha=clamp(alpha);ctx.stroke();
    }
    function disk(cx,cy,rad,alpha,color){
      ctx.globalAlpha=clamp(alpha);ctx.fillStyle=color;
      ctx.beginPath();ctx.arc(cx,cy,rad,0,TAU);ctx.fill();
    }
    function segment(x1,y1,x2,y2,alpha=.75,weight=1,color=green){
      ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);
      ctx.strokeStyle=color;ctx.lineWidth=widthUnit*weight;ctx.globalAlpha=clamp(alpha);ctx.stroke();
    }
    function ticks(radius,count,step,a){
      ctx.save();ctx.rotate(a);
      for(let i=0;i<count;i++){
        const major=i%step===0;
        segment(0,-radius,0,-radius+(major?.074:.033),major?.92:.46,major?1.7:1);
        ctx.rotate(TAU/count);
      }
      ctx.restore();
    }
    function globe(){
      globeMesh??=makeGlobeMesh();
      const rot=spin-.39,c=Math.cos(rot),s=Math.sin(rot);
      // Visibility changes at the tangent plane of the perspective camera.
      const distance=3.24,scale=Math.sqrt(distance*distance-1);
      const tilt=.19+.08*Math.sin(phase)*air,A=Math.cos(tilt),B=Math.sin(tilt);
      function view(p){
        const x=p[0]*c-p[2]*s,z=p[0]*s+p[2]*c;
        const y=p[1]*A+z*B,depth=z*A-p[1]*B;
        const k=scale/(distance-depth),sx=x*k,sy=y*k;
        if(depth<1/distance&&sx*sx+sy*sy<1)return null;
        return [sx,sy,k];
      }
      ctx.save();ctx.rotate(-.16);
      if(!config.transparent){
        const fill=ctx.createRadialGradient(-.2,-.18,.1,0,0,1);
        fill.addColorStop(0,'#002418');fill.addColorStop(.85,'#00130b');fill.addColorStop(1,'#00502a');
        disk(0,0,1,.94,fill);
      }
      function trace(points){
        let pen=false;
        for(const v of points){
          const p=view(v);
          if(p){
            if(pen)ctx.lineTo(p[0],p[1]);else ctx.moveTo(p[0],p[1]);
          }
          pen=!!p;
        }
      }
      ctx.beginPath();for(const line of globeMesh.grid)trace(line);
      ctx.lineWidth=widthUnit*.75;ctx.strokeStyle=mid;ctx.globalAlpha=.44;ctx.stroke();
      ctx.fillStyle=green;ctx.globalAlpha=.79;
      for(const v of globeMesh.dots){
        const p=view(v);
        if(!p)continue;
        const d=.011*p[2];ctx.fillRect(p[0]-d,p[1]-d,2*d,2*d);
      }
      ctx.beginPath();for(const path of globeMesh.paths)trace(path);
      ctx.lineWidth=widthUnit;ctx.strokeStyle=ice;ctx.globalAlpha=.67;ctx.stroke();
      for(const node of globeMesh.nodes){
        const p=view(node);if(!p)continue;
        disk(p[0],p[1],.046,.92,'#00341c');
        disk(p[0],p[1],.022,.98,ice);
        arc(p[0],p[1],.062+.016*Math.sin(wave+p[0]*4),.84,1.15);
      }
      for(let i=0;i<globeMesh.paths.length;i++){
        const path=globeMesh.paths[i],step=fract(t.cycle(.43)+i*.381)*32;
        const j=Math.floor(step),a=path[j],b=path[j+1],f=step-j;
        const p=view([a[0]*(1-f)+b[0]*f,a[1]*(1-f)+b[1]*f,a[2]*(1-f)+b[2]*f]);
        if(p){disk(p[0],p[1],.04,.28,green);disk(p[0],p[1],.017,1,ice)}
      }
      arc(0,0,1,.9,1.5);arc(0,0,1.025,.44);
      if(hud){
        for(let i=0;i<3;i++){
          const a=-spin+i*TAU/3;
          arc(0,0,1.09,.7,1.2,green,a,a+1.62);
          segment(1.09*Math.cos(a),1.09*Math.sin(a),1.15*Math.cos(a),1.15*Math.sin(a),.9,1.45);
        }
      }
      ctx.restore();
    }
    function iris(){
      if(!config.transparent)disk(0,0,1.04,.89,'#001006');
      const aperture=.31+.055*Math.sin(wave)*air+.026*beat;
      // Fiber bundles fan out from a pulsing aperture under nested dials.
      const lens=ctx.createRadialGradient(0,0,aperture,0,0,.81);
      lens.addColorStop(0,'#1cf86caa');lens.addColorStop(.31,'#09c36150');
      lens.addColorStop(.73,'#42f48718');lens.addColorStop(1,'#13cf7100');
      disk(0,0,.81,.89,lens);
      ctx.save();
      for(let i=0;i<216;i++){
        const a=i*TAU/216,f=random(i,74),g=random(i,453);
        const length=.77-.18*f,delta=.07*Math.cos(a*4+phase)*air;
        const glow=clamp(.17+g*.58+.35*Math.cos(a*7+wave)**10);
        segment(aperture+f*.08,0,length*Math.cos(delta),length*Math.sin(delta),glow,.48+.91*f,g>.62?ice:green);
        ctx.rotate(TAU/216);
      }
      ctx.restore();
      if(!config.transparent)disk(0,0,aperture,.98,'#010b05');
      arc(0,0,aperture,.95,1.8,ice);arc(0,0,aperture+.051,.66);
      arc(0,0,.77,.71);arc(0,0,.828,.48);
      ticks(.917,96,8,-spin);
      for(let i=0;i<12;i++){
        const a=phase+i*TAU/12;
        arc(0,0,.78,.67,2.4,i%3?green:ice,a,a+.343);
      }
      for(let i=0;i<4;i++){
        const a=-phase+i*TAU/4;
        arc(0,0,.98,.85,2.4,green,a,a+1.23);
        arc(0,0,1.04,.5,1.2,green,a,a+1.4);
      }
      const sweep=t.phase(2.71);
      for(let i=0;i<18;i++){
        const a=sweep-i*.032;
        segment(.16*Math.cos(a),.16*Math.sin(a),.813*Math.cos(a),.813*Math.sin(a),
          i===0?.97:.32*(1-i/18)**2,i===0?1.8:2.9,i===0?ice:green);
      }
      if(!hud)return;
      arc(0,0,.134,.62);disk(0,0,.034,1,ice);
      for(let i=0;i<4;i++){
        const a=i*TAU/4,c=Math.cos(a),s=Math.sin(a);
        segment(.08*c,.08*s,.18*c,.18*s,.92);
        segment(.98*c,.98*s,1.145*c,1.145*s,.81,1.5);
      }
      if(marks?.length===3){
        const [px,py]=project(left+marks[0][0]*width,top+marks[0][1]*height);
        const X=(px-x)/r,Y=(py-y)/r;
        if(px<w*.934&&py>.16*h&&py<.8*h&&X>1.61){
          const elbow=Math.min(1.46,X-.34);
          segment(1.145,0,elbow,0,.58);
          segment(elbow,0,X-.24,Y,.58);
          disk(elbow,0,.027,.93,ice);
          arc(X,Y,.225,.6);
          for(let i=0;i<4;i++){
            const a=i*TAU/4+spin;
            arc(X,Y,.257,.95,1.9,ice,a,a+.81);
          }
          arc(X,Y,.07,.87,1.1);disk(X,Y,.018,1,ice);
        }
      }
    }
    function ridges(){
      const progress=.5-.5*Math.cos(t.phase(1.84)+.81),lineY=progress*2-1;
      ctx.save();ctx.rotate(-.16);
      ctx.beginPath();ctx.ellipse(0,0,.77,1.04,0,0,TAU);ctx.clip();
      if(!config.transparent)disk(0,0,1.1,.88,'#00160a');
      // Nested loop ridges open into curved tails. A second family of lines
      // fills the delta. The gradient highlights the moving horizontal slice.
      ctx.rotate(.16);
      const ink=ctx.createLinearGradient(0,-1.2,0,1.2);
      const k=(lineY+1.2)/2.4;
      ink.addColorStop(0,'#26e86d');ink.addColorStop(k-.07,'#56ff9c');
      ink.addColorStop(k,'#eafff2');ink.addColorStop(k+.07,'#198c48');ink.addColorStop(1,'#126339');
      ctx.strokeStyle=ink;ctx.lineWidth=.024;ctx.lineCap='round';ctx.globalAlpha=.96;
      for(let j=0;j<17;j++){
        const f=j/16;
        ctx.beginPath();ctx.moveTo(-.70-.86*f,1.18);
        ctx.bezierCurveTo(-.54-.68*f,.77,-.064-.94*f,.314,-.164-.826*f,-.098);
        ctx.bezierCurveTo(-.236-.79*f,-.385-.903*f,.023+.69*f,-.389-.97*f,.051+.811*f,-.111-.14*f);
        ctx.bezierCurveTo(.091+.831*f,.2-.026*f,-.212+.76*f,.478+.033*f,-.34+.774*f,.72);
        ctx.bezierCurveTo(-.446+.823*f,.91,-.50+.852*f,.95,-.58+.908*f,1.18);ctx.stroke();
      }
      ctx.beginPath();ctx.moveTo(-.26,.527);
      ctx.bezierCurveTo(-.147,.253,.03,.127,-.02,-.143);
      ctx.bezierCurveTo(-.031,-.287,-.138,-.282,-.106,-.113);
      ctx.bezierCurveTo(-.07,.041,-.086,.092,-.088,.18);ctx.stroke();
      for(let j=0;j<15;j++){
        const f=j/14;
        ctx.beginPath();ctx.moveTo(.393+f*.81,1.18);
        ctx.bezierCurveTo(.48+f*.73,.85,.39+f*.88,.7,.603+f*.77,.465);
        ctx.bezierCurveTo(.84+f,.204,1+f,.116,1+f,-.161);ctx.stroke();
      }
      ctx.restore();
      const beam=ctx.createLinearGradient(0,lineY-.18,0,lineY+.11);
      beam.addColorStop(0,'#04ed5900');beam.addColorStop(.62,'#41ff7b99');beam.addColorStop(1,'#04ed5900');
      ctx.globalAlpha=.77;ctx.fillStyle=beam;ctx.fillRect(-.948,lineY-.18,1.896,.29);
      segment(-.943,lineY,.943,lineY,1,2.2,ice);
      for(const side of [-1,1]){
        disk(.95*side,lineY,.028,1,ice);
        if(hud)for(const edge of [-1,1]){
          segment(.95*side,1.08*edge,.95*side,.928*edge,.95,1.75);
          segment(.95*side,1.08*edge,.79*side,1.08*edge,.95,1.75);
        }
      }
      if(!hud)return;
      for(let i=0;i<7;i++){
        const a=(i-.8)*TAU/7,X=Math.sin(a)*.5,Y=Math.cos(a)*.57;
        const bright=smooth(-.04,.13,lineY-Y);
        if(bright>0){
          arc(X,Y,.064,.87*bright,1.1,ice);
          disk(X,Y,.022,.91*bright,ice);
        }
      }
    }
    ctx.save();ctx.translate(x,y);ctx.scale(r,r);
    if(mode==='globe'){ctx.save();ctx.scale(pulse,pulse);globe();ctx.restore()}
    else if(mode==='irisScan')iris();
    else ridges();
    if(hud){
      const label=mode==='globe'?'LINK':mode==='irisScan'?'FOCUS':'RIDGE';
      const progress=Math.min(1,pct*1.45);
      ctx.direction='ltr';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='bold .099px '+mono;ctx.fillStyle=ice;ctx.globalAlpha=.91;
      ctx.fillText(label+'  '+String(Math.floor(100*progress)).padStart(3,'0')+'%',0,1.258,1.55);
      for(let i=0;i<32;i++){
        ctx.fillStyle=i/32<progress?green:'#11582e';ctx.globalAlpha=.9;
        ctx.fillRect((i-16)*.05,1.357,.037,.036);
      }
    }
    ctx.restore();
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
    const [kind,label,number]=channels[mode];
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
    text('CH '+number+'   '+String(pct).padStart(3,'0')+'%',rightEdge,topEdge,.94,green,fs,'right');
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
  // Camera-space geometry shares the coordinates used to place the glyphs.
  function drawExtras(t,mode,beat,air){
    if(!cells.length||(mode!=='wire'&&mode!=='vortex'))return;
    ctx.save();
    if(mode==='vortex')spiral(t,beat,air);
    else contourMesh(t);
    ctx.restore();
  }
  function spiral(t,beat,air){
    const scale=Math.min(width,height),cy=eyeLine+height*.087;
    const spin=t.phase(1.28);
    const scroll=t.cycle(.14);
    // Offset streams of tapering, luminous letters curl around the portrait.
    for(let arm=0;arm<4;arm++){
      const origin=arm*TAU/4+.21*Math.sin(arm*5+spin)*air;
      const stretch=.96+random(arm,76)*.23;
      ctx.lineWidth=Math.max(.38,scale*.0011);
      for(let layer=0;layer<3;layer++){
        const stream=arm*3+layer;
        const phase=fract(scroll+random(stream,23));
        ctx.beginPath();
        for(let i=0;i<80;i++){
          const f=fract(i/80+phase),ripple=Math.sin(f*13+spin)*air;
          const wave=origin+4.4*f+.12*ripple+layer*.065;
          const radius=scale*stretch*(.234+.40*f*f+.006*beat+.009*ripple);
          const x=center+radius*Math.cos(wave),y=cy+.88*radius*Math.sin(wave);
          const pulse=Math.sin(f*Math.PI)**2;
          if(layer===1){
            const size=scale*(.009+.011*random(i,26));
            const u=(i+arm*23)%chars.length,level=34+Math.floor(random(i,arm)*29);
            ctx.globalAlpha=pulse*(.40+.58*random(i,91));
            ctx.drawImage(atlas,u*aw,level*ah,aw,ah,x-size*.5,y-size*.75,size,size*1.5);
          }else if(!i||f<1/80||pulse<.18||i%20<7){
            ctx.moveTo(x,y);
          }else ctx.lineTo(x,y);
        }
        if(layer!==1){
          ctx.strokeStyle=atlasColors[layer===0?36:49];
          ctx.globalAlpha=layer===0?.34:.53;
          ctx.stroke();
        }
      }
    }
  }
  function contourMesh(t){
    const stepX=Math.max(2,Math.round(cols/34)),stepY=Math.max(2,Math.round(rows/32));
    const wave=t.phase(1.28);
    const stroke=Math.max(.35,Math.min(width,height)/625);
    // Omit empty cells and eyes. Break paths across moving gaps or ripples.
    for(let pass=0;pass<2;pass++){
      const cross=pass===1;
      const limit=cross?cols:rows,count=cross?rows:cols;
      const pitch=cross?stepX:stepY,spacing=cross?ch:cw;
      for(let j=0;j<limit;j+=pitch){
        const depth=.5+.5*Math.sin(j/limit*13-wave);
        ctx.lineWidth=stroke*(cross?.94:1.04);
        ctx.strokeStyle=atlasColors[35+Math.round(depth*26)];
        ctx.globalAlpha=(cross?.36:.47)+depth**6*(cross?.21:.43);
        ctx.beginPath();
        let last=null;
        for(let i=0;i<count;i++){
          const cell=map[cross?i*cols+j:j*cols+i];
          if(cell.fade<.13||!(cell.alpha>.06)||cell.eye){last=null;continue}
          if(last&&Math.abs(cell.px-last.px)+Math.abs(cell.py-last.py)<spacing*3.4){
            ctx.lineTo(cell.px,cell.py);
          }else ctx.moveTo(cell.px,cell.py);
          last=cell;
        }
        ctx.stroke();
      }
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
  // Measure the full title once so typing never changes the line breaks or
  // nudges the text already on screen. Shape each line as a single string.
  let titleCache,pendingTitleFonts;
  function titleLayout(raw,love){
    const w=screenW,h=screenH;
    const face=config.titleFont,scale=read('titleSize',1,.6,1.8);
    if(titleCache?.raw===raw&&titleCache.w===w&&titleCache.h===h&&titleCache.love===love&&
       titleCache.face===face&&titleCache.scale===scale)return titleCache;
    const text=Array.from(raw.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ud800-\udfff\ufffe\uffff]/gu,''))
      .slice(0,60).join('').trim();
    if(!text)return null;
    const parts=typeof Intl!=='undefined'&&Intl.Segmenter?
      Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(text),s=>s.segment):Array.from(text);
    const dir=/[\u0590-\u08ff\ufb1d-\ufefc]/.test(text.match(/\p{L}/u)?.[0]||'')?'rtl':'ltr';
    const arabic=/[\u0600-\u08ff\ufb50-\ufefc]/.test(text);
    let family=has(families,face)?families[face]:arabic?families.arabic:love?families.serif:mono;
    if(arabic&&['mono','serif','sans'].includes(face)){
      family=family.replace(/,(monospace|serif|sans-serif)$/,',Arabic,$1');
    }
    let size=Math.min(w,h)*.059*scale;
    const max=w*(love?.74:.79),lines=[];
    ctx.direction=dir;
    ctx.font='bold '+size+'px '+family;
    const width=s=>ctx.measureText(s).width;
    const count=clamp(Math.ceil(width(text)/max-.1),1,w/h>1.3?2:3);
    // Balance lines near a space, falling back to whole graphemes for long words.
    for(let n=count;n>0&&parts.length;n--){
      let end=Math.ceil(parts.length/n);
      if(n>1){
        for(let d=0;d<end*.28;d++){
          if(parts[end+d]===' '){end+=d;break}
          if(parts[end-d]===' '){end-=d;break}
        }
      }
      const line=parts.splice(0,end);
      while(parts[0]===' ')parts.shift();
      if(line.length)lines.push(line);
    }
    // Reserve room for brackets or hearts as well as text at the largest size.
    const widest=Math.max(1,...lines.map(line=>width(line.join(''))));
    const padding=love?1.27:.86;
    size*=Math.min(1,max/widest,w*.94/(widest+2*padding*size));
    const limit=Math.min(max,w*.94-2*padding*size);
    ctx.font='bold '+size+'px '+family;
    ctx.textBaseline='alphabetic';
    const rows=lines.map(line=>{
      const metrics=ctx.measureText(line.join(''));
      const offset=(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)*.5;
      return {line,width:Math.min(limit,metrics.width),offset:Number.isFinite(offset)?offset:size*.32};
    });
    const span=Math.max(...rows.map(row=>row.width));
    const total=lines.reduce((sum,line)=>sum+line.length,0);
    // Measuring a new script can trigger a deferred @font-face load. Reflow
    // once the face is ready, including when playback is paused.
    if(!offline&&document.fonts?.status==='loading'&&pendingTitleFonts!==document.fonts.ready){
      pendingTitleFonts=document.fonts.ready;
      pendingTitleFonts.then(()=>{titleCache=null;redraw()});
    }
    return titleCache={raw,w,h,love,face,scale,dir,family,rows,size,padding,span,total};
  }
  // Shared screen-space layer for canvas and SVG. It stays level when the
  // portrait rotates, and appears only once during a two-scene transition.
  function drawTitle(out){
    if(!image||!atlas||typeof config.title!=='string'||!config.title)return;
    const style=config.titleStyle||'type',love=style==='love',typing=style==='type';
    const seconds=atTime(elapsed),d=duration();
    const rise=style==='rise',pulse=style==='pulse';
    const enter=smooth(0,typing?.15:.7,seconds),exit=config.loop?smooth(d-.45,d,seconds):0;
    const strength=pulse ? .5+.5*Math.cos(timing().phase(3.2)) : 1;
    const opacity=typing||style==='fade'||rise?enter*(1-exit):.89+.11*strength;
    if(!opacity)return;
    ctx.save();
    const layout=titleLayout(config.title,love);
    if(!layout){ctx.restore();return}
    const {w,h,dir,family,rows,padding,total}=layout;
    // Scale a single fixed layout so the pulse cannot change the wrapping.
    const zoom=.925+.075*strength,size=layout.size*zoom;
    const hud=config.hud!==false&&(movie(config.effect)||config.sequence&&(movie(config.effect2)||movie(config.effect3)));
    const fullH=layout.size*(1.85+1.32*(rows.length-1));
    const boxH=fullH*zoom,half=layout.span*.5*zoom+size*padding;
    const margin=h*(hud?.172:.071)+fullH*.5;
    const lift=rise?(1-enter-exit)*Math.min(size*.92,h*.052):0;
    const y=(config.titlePosition==='top'?margin:config.titlePosition==='center'?h*.5:h-margin)+lift;
    const x=w*.5,left=x-half,top=y-boxH*.5;
    const ink=typeof config.titleColor==='string'&&/^#[\da-f]{6}$/i.test(config.titleColor)
      ?config.titleColor:love?'#fff0f6':'#f6fffe';
    // Dark lettering needs a light plate even over a bright source frame.
    const [r,g,b]=ink.slice(1).match(/../g).map(s=>parseInt(s,16)/255);
    const dark=.2126*r**2.2+.7152*g**2.2+.0722*b**2.2<.19;
    const plate=dark?(love?'#fff4f8':'#f5fcff'):love?'#210912':'#03090c';
    const accent=dark?(love?'#af2359':'#125049'):love?'#ff6797':movie(displayMode)?'#5fff95':atlasColors[52];
    const rect=(a,b,c,e,color,alpha=1)=>{
      if(out)out.push('<rect x="'+a+'" y="'+b+'" width="'+c+'" height="'+e+'" fill="'+color+'" opacity="'+alpha+'"/>');
      else{
        ctx.fillStyle=color;ctx.globalAlpha=opacity*alpha;
        ctx.fillRect(a,b,c,e);
      }
    };
    const label=(s,a,b,family,fs,color,direction='ltr',limit=fs)=>{
      ctx.font='bold '+fs+'px '+family;ctx.direction=direction;
      if(out){
        const len=Math.min(limit,ctx.measureText(s).width);
        out.push('<text x="'+a+'" y="'+b+'" font-family="'+xml(family)+'" font-size="'+fs+
          '" direction="'+direction+'" fill="'+color+'" textLength="'+len+'" lengthAdjust="spacingAndGlyphs">'+xml(s)+'</text>');
      }else{
        ctx.globalAlpha=opacity;ctx.fillStyle=color;ctx.shadowColor=accent;
        ctx.shadowBlur=dark?0:ratio*fs*(pulse ? .17+.49*strength : love ? .48 : .31);
        ctx.fillText(s,a,b,limit);
        ctx.shadowBlur=0;
      }
    };
    if(out)out.push('<g opacity="'+opacity+'" font-weight="bold" text-anchor="middle" xml:space="preserve">');
    ctx.textAlign='center';ctx.textBaseline='alphabetic';
    rect(left,top,2*half,boxH,plate,dark?.97:.84);
    for(const side of [-1,1]){
      if(love){
        const fs=size*(.74+.08*Math.sin(timing().phase(3.2)));
        label('♥',x+side*(half-size*.65),y+fs*.32,families.sans,fs,accent);
      }else{
        const edge=side<0?left:x+half;
        rect(edge-(side>0?size*.065:0),top,size*.065,boxH,accent,.84);
        const a=edge-(side>0?size*.36:0);
        for(const b of [top,top+boxH-size*.065])rect(a,b,size*.36,size*.065,accent);
      }
    }
    let remaining=typing?Math.ceil(total*clamp(seconds/Math.min(.46*d,.38+total*.059))):total;
    const sign=dir==='rtl'?-1:1;
    rows.forEach(({line,width:baseWidth,offset},i)=>{
      const s=line.slice(0,remaining).join('');
      if(!s)return;
      const width=baseWidth*zoom;
      const cy=y+(i-(rows.length-1)*.5)*size*1.32;
      ctx.font='bold '+size+'px '+family;ctx.direction=dir;
      const len=remaining>=line.length?width:Math.min(width,ctx.measureText(s).width);
      label(s,x+sign*(len-width)*.5,cy+offset*zoom,family,size,ink,dir,width);
      if(typing&&remaining<line.length){
        const caret=x+sign*(len-width*.5+size*.12);
        rect(caret-size*.044,cy-size*.48,size*.088,size*.96,accent);
      }
      remaining=Math.max(0,remaining-line.length);
    });
    if(out)out.push('</g>');
    ctx.restore();
  }
  // Three equal-length scenes share the same source, timing and letter grid.
  // Cache only the color atlases that this project needs. A transition reuses
  // a single extra output surface even for a 4K render.
  const sceneCache=new Map();
  let sceneCanvas,displayMode,displayPalette;
  function paintScene(index){
    const suffix=index===0?'':String(index+1);
    const mode=config['effect'+suffix]||config.effect||'classic';
    const palette=config['palette'+suffix]||config.palette||'ember';
    if(mode===displayMode&&palette===displayPalette&&atlas)return;
    const wasPhoto=displayPalette==='photo';
    displayMode=mode;displayPalette=palette;
    const key=palette+(palette==='ember'?mode:'');
    const cached=sceneCache.get(key);
    if(cached){
      ({colors,atlas,atlasColors}=cached);
    }else{
      colors=ramp(has(palettes,palette)?palettes[palette]:palettes.ember,palette==='gradient');
      bake(activeColors());
      if(sceneCache.size>=3)sceneCache.delete(sceneCache.keys().next().value);
      sceneCache.set(key,{colors,atlas,atlasColors});
    }
    if(!wasPhoto&&palette==='photo')indexGlyphs();
  }
  function draw(){
    if(!image||!atlas||!screenH||!screenW)return;
    const progress=config.sequence?Math.min(3,3*atTime(elapsed)/duration()):0;
    const slot=Math.min(2,Math.floor(progress));
    const blend=config.transition||'fade';
    const span=Math.min(.26,1.35/duration());
    const amount=config.sequence&&(slot<2||config.loop)&&blend!=='cut'?
      smooth(1-span,1,progress-slot):0;
    if(amount>0){
      if(!sceneCanvas||sceneCanvas.width!==canvas.width||sceneCanvas.height!==canvas.height){
        sceneCanvas=make(canvas.width,canvas.height);
      }
      paintScene((slot+1)%3);paintFrame(true);
      const tmp=sceneCanvas.getContext('2d');
      tmp.clearRect(0,0,sceneCanvas.width,sceneCanvas.height);
      tmp.drawImage(canvas,0,0);
    }
    paintScene(slot);paintFrame(false);
    if(amount>0){
      ctx.save();
      if(blend==='wipe'){
        const edge=amount*screenW;
        ctx.beginPath();ctx.rect(0,0,edge,screenH);ctx.clip();
        ctx.clearRect(0,0,screenW,screenH);
        ctx.drawImage(sceneCanvas,0,0,screenW,screenH);
        ctx.fillStyle=colors[55];ctx.globalAlpha=.7*Math.sin(Math.PI*amount);
        ctx.fillRect(edge-screenW*.002,0,screenW*.002,screenH);
      }else{
        if(config.transparent){
          ctx.globalCompositeOperation='destination-in';
          ctx.globalAlpha=1-amount;ctx.fillStyle='#fff';
          ctx.fillRect(0,0,screenW,screenH);
          ctx.globalCompositeOperation='lighter';
        }
        ctx.globalAlpha=amount;ctx.drawImage(sceneCanvas,0,0,screenW,screenH);
      }
      ctx.restore();
    }
    drawTitle();
  }
  // Compute normalized crop changes using the same basis as layout(). The
  // editing grid belongs to the UI and is never part of an exported frame.
  function framing(){
    if(!image||!W||!H||!width||!height)return null;
    const cos=Math.cos(angle),sin=Math.sin(angle);
    const a=read('zoom',1,1,3),iw=width/a,ih=height/a;
    const ax=sample?(W/H<.8?.61:.56):.5,ay=sample?.424:.5;
    const bx=W/2,by=sample?H*.479:H/2;
    const inverse=(x,y)=>[W/2+x*cos+y*sin,H/2+y*cos-x*sin];
    const local=(x,y)=>inverse((x-.5)*screenW,(y-.5)*screenH);
    const cornerX=left,cornerY=top,imgW=width,imgH=height;
    const snap=n=>Math.round(clamp(n,-1,1)*100)/100;
    function put(u,v,z,fx,fy){
      const zoom=Math.round(clamp(z,1,3)*100)/100;
      const [x,y]=local(fx,fy);
      const px=(x-bx+(ax-u)*iw*zoom)/Math.max(iw*zoom*.5,W*.36);
      const py=(y-by+(ay-v)*ih*zoom)/Math.max(ih*zoom*.5,H*.36);
      return {zoom,panX:snap(cos*px-sin*py),panY:snap(sin*px+cos*py)};
    }
    return {
      move(x,y,endX,endY,scale=1){
        const [p,q]=local(x,y);
        return put((p-cornerX)/imgW,(q-cornerY)/imgH,a*scale,endX,endY);
      },
      face(){
        if(!marks)return null;
        const [[lx,ly],[rx,ry],[cx,cy]]=marks;
        const u=(lx+rx)*.43+cx*.14,v=(ly+ry)*.34+cy*.32;
        const zoom=Math.min(W*.32/Math.max(1,(rx-lx)*iw),H*.42/Math.max(1,(cy-(ly+ry)/2)*ih));
        return put(u,v,zoom,.5,.5);
      }
    };
  }
  // Everything in the sky moves in screen space, independent of source rotation.
  const romantic=mode=>mode==='hearts'||mode==='petals'||mode==='starlight';
  function twilight(t,mode){
    if(config.transparent)return;
    const night=mode==='starlight',r=Math.max(screenW,screenH)*.69;
    const g=ctx.createRadialGradient(screenW*.5,screenH*.45,0,screenW*.5,screenH*.45,r);
    g.addColorStop(0,night?'#201946':'#350d24');
    g.addColorStop(.63,night?'#100b26':'#1c0814');
    g.addColorStop(1,'#06050c');
    ctx.fillStyle=g;ctx.fillRect(0,0,screenW,screenH);
    const scale=Math.min(screenW,screenH);
    ctx.save();
    for(let i=0;i<32;i++){
      const a=i*4.12+t.phase(.74),radius=scale*(.007+.069*random(i,79)**2);
      const x=screenW*random(i,232)+Math.sin(a)*scale*.04;
      const y=screenH*random(i,184)+Math.cos(a)*scale*.045;
      const halo=ctx.createRadialGradient(x,y,0,x,y,radius);
      halo.addColorStop(0,night?'#c298fe':'#fb6189');halo.addColorStop(1,'#eb608c00');
      ctx.globalAlpha=.023+.091*(.5+.5*Math.sin(a));
      ctx.fillStyle=halo;ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
    }
    ctx.restore();
  }
  function loveLayer(t,mode,beat,air){
    const w=screenW,h=screenH,s=Math.min(w,h),cx=w*.5,cy=h*.425;
    const phase=t.phase(1.05),flow=t.phase(1.98);
    ctx.save();
    function sparkle(x,y,r,alpha,ink){
      ctx.globalAlpha=clamp(alpha);ctx.fillStyle=ink;
      ctx.beginPath();
      for(let j=0;j<8;j++){
        const d=j%2?r*.20:r,a=j*TAU/8;
        ctx.lineTo(x+d*Math.cos(a),y+d*1.25*Math.sin(a));
      }
      ctx.closePath();ctx.fill();
    }
    function heart(x,y,r,turn,alpha,ink){
      ctx.save();ctx.translate(x,y);ctx.rotate(turn);ctx.scale(r,r);
      ctx.beginPath();ctx.moveTo(0,.92);
      ctx.bezierCurveTo(-.18,.69,-1,.21,-1,-.31);
      ctx.bezierCurveTo(-1,-.97,-.28,-1,0,-.55);
      ctx.bezierCurveTo(.28,-1,1,-.97,1,-.31);
      ctx.bezierCurveTo(1,.21,.18,.69,0,.92);
      ctx.fillStyle=ink;ctx.globalAlpha=clamp(alpha);ctx.fill();ctx.restore();
    }
    if(mode==='hearts'){
      // Follow a parametric heart. Two beads trace the outline in opposite directions.
      const pulse=(.5+.5*Math.sin(t.phase(5.3)))**6;
      const scale=s*(.451+.016*pulse*air+.02*beat);
      function point(a,k=1){
        const y=-13*Math.cos(a)+5*Math.cos(2*a)+2*Math.cos(3*a)+Math.cos(4*a);
        return [cx+scale*k*Math.sin(a)**3,cy+scale*k*y/16];
      }
      ctx.lineWidth=s*.0017;ctx.strokeStyle='#ff659f';
      ctx.shadowColor='#ff377b';ctx.shadowBlur=s*.013;
      ctx.beginPath();
      for(let j=0;j<=180;j++)ctx.lineTo(...point(j*TAU/180));
      ctx.globalAlpha=.47+.12*pulse;ctx.stroke();
      for(let i=0;i<62;i++){
        const a=TAU*(i+.33)/62,light=.5+.5*Math.sin(flow+9*a);
        const [x,y]=point(a,1+.019*Math.sin(a*7+phase)*air);
        if(i%3===0)heart(x,y,s*(.006+.008*light),Math.sin(a*5+phase)*.36,.5+.49*light,'#ffb6cd');
        else sparkle(x,y,s*(.003+.006*light),.47+.5*light,'#fff2e5');
      }
      for(const sign of [-1,1]){
        for(let j=0;j<22;j++){
          const [x,y]=point(sign*(phase-j*.018));
          const f=1-j/22;
          sparkle(x,y,s*(j===0?.025:.007*f),f,'#fff6fa');
        }
      }
      ctx.shadowBlur=0;
      for(let i=0;i<34;i++){
        const f=fract(t.cycle(.14+.15*random(i,75))+random(i,47));
        const x=(i%2?.78:.02)*w+random(i,31)*w*.2+s*.04*Math.sin(i+f*TAU)*air;
        heart(x,h*(1.07-1.14*f),s*(.004+.019*random(i,14)),.35*Math.cos(flow+i),
          Math.sin(Math.PI*f)*.76,i%3?'#fe508c':'#ffc4c7');
      }
    }else if(mode==='petals'){
      // Tilt each curved petal in depth, including a lighter folded edge.
      for(let i=0;i<68;i++){
        const z=random(i,29),f=fract(t.cycle(.12+.18*z)+random(i,61));
        const a=TAU*f+i*2.7;
        const x=(random(i,54)*1.24-.12)*w+s*.105*(Math.sin(a)+.21*Math.sin(a*3+phase))*air;
        const y=h*(1.15*f-.075),r=s*(.004+.029*z*z);
        const inner=Math.hypot((x-cx)/(s*.33),(y-cy)/(s*.40));
        ctx.save();ctx.translate(x,y);ctx.rotate(a+.7*Math.sin(phase+i));
        ctx.scale(r*(.16+.84*Math.cos(2*a+phase)**2),r);
        const petal=ctx.createLinearGradient(-1,-.6,.6,1);
        petal.addColorStop(0,i%3?'#ffe0e4':'#fff0c7');
        petal.addColorStop(.44,i%3?'#fe638d':'#ffb69e');petal.addColorStop(1,'#870a49');
        ctx.globalAlpha=clamp((.36+.63*z)*smooth(0,.07,f)*smooth(1,.92,f)*(.19+.81*smooth(.42,1,inner)));
        ctx.fillStyle=petal;ctx.beginPath();ctx.moveTo(0,1.12);
        ctx.bezierCurveTo(-1,.52,-1.34,-1.21,-.33,-.94);
        ctx.bezierCurveTo(.07,-.77,1.18,-1.44,.81,-.32);
        ctx.bezierCurveTo(.73,.14,.27,.87,0,1.12);ctx.fill();
        ctx.beginPath();ctx.moveTo(-.8,-.52);
        ctx.bezierCurveTo(-.6,.25,-.25,.36,0,1.1);ctx.lineTo(-.09,.49);
        ctx.fillStyle='#ffddda91';ctx.fill();ctx.restore();
      }
    }else{
      for(let i=0;i<146;i++){
        const x=w*random(i,84),y=h*random(i,27);
        const shine=(.5+.5*Math.cos(flow+i*9.4))**5;
        const dim=.15+.85*smooth(.12,.45,Math.hypot(x-cx,y-cy)/s);
        sparkle(x,y,s*(.002+.014*shine*random(i,14)),(.33+.67*shine)*dim,i%4?'#ffe9be':'#ecdfff');
      }
      // Two warm stars pass each other, leaving tapered trails in a tilted orbit.
      for(let side=0;side<2;side++){
        const ink=side?'#ffd796':'#edc0ff';
        let lastX,lastY;
        for(let j=0;j<=54;j++){
          const a=phase+Math.PI*side-j*.017;
          const x=cx+s*.457*Math.cos(a),y=h*.48+s*(.296*Math.sin(a)-.133*Math.cos(a));
          const fade=1-j/55;
          if(!j){
            ctx.shadowColor=ink;ctx.shadowBlur=s*.027;
            sparkle(x,y,s*.032*(1+beat*.4),1,ink);
            ctx.shadowBlur=0;
          }else{
            ctx.beginPath();ctx.moveTo(lastX,lastY);ctx.lineTo(x,y);
            ctx.lineWidth=s*.003*fade;ctx.globalAlpha=.76*fade;ctx.strokeStyle=ink;ctx.stroke();
            if(j%4===0)sparkle(x,y+s*.016*Math.sin(phase+2*j),s*.007*fade,fade,ink);
          }
          lastX=x;lastY=y;
        }
      }
    }
    ctx.restore();
  }

  function paintFrame(extra){
    if(!image||!atlas||!screenH||!screenW)return;
    const mode=displayMode,t=timing(),p=pointer;
    const beat=read('beat',0,0,1),air=read('motion',1,0,2);
    const cinema=movie(mode);
    const sweep=.5-.384*Math.cos(t.phase(1.69)+.66);
    const density=read('density',.72,0,1);
    const tilt=Math.sin(angle),vertical=Math.cos(angle);
    const intro=config.loop?5:resetTime+elapsed*read('speed',1,.1,4);
    // A crossfade paints two effects at one timestamp. Compose and sample
    // the album only once, then reuse the same pixels for the second effect.
    if((video&&image.currentTime!==lastMediaTime)||(sourceCanvas&&(!image.frameAt||image.frameAt(elapsed)))){
      samplePixels();indexGlyphs();
    }
    const breathing=t.phase(1.35),breathe=Math.sin(breathing)*air;
    if(offline){
      p.sx=W*(.53+.22*Math.sin(t.phase(1.5)));p.sy=H*(.51+.16*Math.cos(t.phase(1.68)));
      p.p=config.loop? .85:smooth(1.3,1.8,intro);
      waves.length=0;
      const age=config.loop?t.cycle(1/duration())*duration()-duration()*.46:elapsed-3.5;
      if(age>=0&&age<2)waves.push({x:center,y:eyeLine+height*.09,t:elapsed-age});
    }else if(!extra){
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
    if(romantic(mode))twilight(t,mode);
    orient(ctx);
    ctx.textAlign='center';ctx.textBaseline='middle';
    atmosphere(t,mode,air);
    const staged=mode==='reveal'||mode==='typewriter';
    let zoom=1+(staged?0:.205*(1-smooth(0,2.1,intro)))+.0045*Math.sin(t.phase(.61))*air+.053*beat;
    let offsetX=2.7*Math.sin(t.phase(.56))*air,offsetY=1.9*Math.sin(t.phase(.76))*air;
    const dolly=TAU*atTime(elapsed)/duration();
    if(config.cameraMove==='dolly')zoom+=.095*(1-Math.cos(dolly));
    if(config.cameraMove==='drift'){
      zoom+=.085;
      offsetX+=W*.065*Math.sin(dolly);
      offsetY+=H*.035*Math.sin(2*dolly);
    }
    camera={zoom,dx:offsetX,dy:offsetY};
    ctx.save();frameTransform(ctx);
    const mx=(p.sx-center-offsetX)/zoom+center,my=(p.sy-eyeLine-offsetY)/zoom+eyeLine;
    const radius=clamp(height*.21,80,224),r2=radius*radius;
    const photo=displayPalette==='photo';
    const tones=activeColors();
    if(tones!==atlasColors)bake(tones);
    const scan=.5-.63*Math.cos(t.phase(1.34));
    const phase=t.phase(3.21),wind=t.phase(1.28),gust=t.phase(2.176),fly=t.phase(2.7);
    const shimmer=t.phase(2),sway=Math.sin(t.phase(.8))*air,water=t.phase(6);
    const progress=t.cycle(.163);
    const typing=Math.min(1,progress*1.65)*(1-smooth(.84,1,progress));
    const chunks=t.tick(11),phaseID=t.tick(4.5);
    const glitch=random(chunks,771)>.68,printLine=.5-.5*Math.cos(t.phase(1.84)+.81);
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
        case 'hearts':{
          const d=Math.hypot((x-center)/width,(y-eyeLine)/height);
          const pulse=(.5+.5*Math.sin(t.phase(5.3)-d*8))**5;
          const k=air*(.016*pulse+.0045*Math.sin(phase+d*3));
          x+=(x-center)*k;y+=(y-eyeLine)*k;
          glint+=.39*pulse;
          break;
        }
        case 'petals':{
          const wave=Math.sin(wind+10*c.v+3*c.u);
          x+=ch*.42*wave*air;y+=ch*.17*Math.cos(phase-5*c.u)*air;
          glint+=.34*(.5+.5*wave)**4;
          break;
        }
        case 'starlight':{
          const spark=(.5+.5*Math.cos(shimmer+c.phase*4))**12;
          glint+=spark*(.11+.95*c.seed**3);
          x+=ch*.32*Math.sin(wind+c.v*3)*air;
          break;
        }
        case 'vortex':{
          // A slow outer twist gives way to a short, tighter central whirl.
          const dx=x-center,dy=y-eyeLine-height*.087;
          const radius=Math.sqrt(dx*dx+dy*dy)/Math.min(width,height);
          const edge=smooth(.14,.46,radius);
          const windup=(.5-.5*Math.cos(wind))**4;
          const twist=air*(edge*(.49+.15*Math.sin(shimmer-radius*10))+
            windup*(1.9*edge+.41*smooth(.036,.26,radius)))*(1+.12*beat);
          const s=Math.sin(twist),q=Math.cos(twist);
          const k=1+air*edge*(.06+.20*windup+.085*(c.seed-.5));
          x=center+k*(dx*q-dy*s);
          y=eyeLine+height*.087+k*(dx*s+dy*q);
          const crest=.5+.5*Math.cos(radius*39-phase);
          glint+=edge*(.12+crest**4*.75)+.10*windup;
          a*=1-edge*windup*.19;
          break;
        }
        case 'wire':{
          // Project the same gently moving relief for the type and the mesh.
          const z=clamp(c.depth,-.2,.92)-.25;
          const ripple=Math.sin(18*c.u+11*c.v-phase);
          const stripe=.5+.5*Math.sin(13*c.u+19*c.v-wind);
          const depth=air*(z+.05*ripple)*(1+.18*beat);
          x+=depth*width*(.039*Math.sin(wind)+.034*gx);
          y+=depth*height*(.034*Math.cos(wind)+.012*gy-.041);
          glint+=.12+.55*stripe**6;
          a*=c.eye?1:.51+.26*stripe;
          break;
        }
        case 'globe':{
          const glintBand=.5+.5*Math.cos(wind-6*c.u+2.4*c.v);
          glint+=.39*glintBand**8;
          x+=ch*.42*Math.sin(wind+c.v*3)*c.depth*air;
          break;
        }
        case 'irisScan':{
          const focus=Math.hypot((x-center)/width,(y-eyeLine)/height);
          glint+=.48*(.5+.5*Math.cos(focus*52-phase))**12;
          if(c.eye)glint+=.16+.21*Math.sin(wind)**2;
          break;
        }
        case 'printScan':{
          const pos=screenH/2+(x-W/2)*tilt+(y-H/2)*vertical;
          const glow=1-smooth(0,.068,Math.abs(printLine-pos/screenH));
          glint+=.66*glow;
          x+=ch*.7*glow*Math.sin(c.v*77+phase)*air;
          break;
        }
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
    drawExtras(t,mode,beat,air);
    ctx.restore();
    overlays(t,mode,scan,typing);
    ctx.restore();
    if(cinema){screenScan(t,mode,sweep,beat);cinemaFX(t,mode,beat,air)}
    if(romantic(mode))loveLayer(t,mode,beat,air);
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
      const color=base?(displayPalette==='photo'?c.color:atlasColors[c.light]):c.ink;
      const glyph=base?chars[c.index]:c.glyph;
      const sx=x.toFixed(2),sy=y.toFixed(2);
      const rot=angle?' transform="rotate('+Math.round(angle*360/TAU)+' '+sx+' '+sy+')"':'';
      out.push('<text x="'+sx+'" y="'+sy+'"'+rot+' fill="'+xml(color)+'" opacity="'+alpha.toFixed(3)+'">'+xml(glyph)+'</text>');
    }
    out.push('</g>');
    drawTitle(out);
    return out.join('')+'</svg>';
  }
  function modeNeedsGrid(){
    return displayMode==='reveal'||!cells.some(c=>c.alpha>.1);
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
    image=null;cells=[];map=[];atlas=null;sceneCache.clear();sceneCanvas=null;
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
    setImage,layout,colorize,redraw,framing,play,replay,seek,renderAt:seek,drawOriginal,toSVG,toText,destroy,
    get time(){return atTime(elapsed)},get playing(){return moving},
    setMarks(points){marks=points;gx=gy=0;layout();resetTime=5}
  };
}
