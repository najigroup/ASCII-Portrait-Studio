/*
 * Glyph, local ASCII portrait engine
 * Adapted from Animated ASCII Portrait. See LICENSE for the MIT notice.
 * This module also runs on its own in exported interactive portraits.
 */
function createPortrait(canvas, config, onGrid, offline = false) {
  const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  const makeCanvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
  const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
  const smooth=(a,b,x)=>{
    const k=clamp((x-a)/(b-a));
    return k*k*(3-2*k);
  };
  function random(a,b=0){
    let n=Math.imul(a+23,1597334677)^Math.imul(b+39,3812015801);
    n=Math.imul(n^(n>>>16),0x45d9f3b);
    return ((n^(n>>>16))>>>0)/4294967296;
  }
  const sets={
    classic:'.,:;!-~=+ivx?toafnuJXpZCkhw8O0%#@M',
    binary:'01010101010101',minimal:'.:-=+*#%@',code:'.:<>/[]{}()!$&%#@'
  };
  const palettes={
    ember:['4c1708','d54a10','ff752b','ffac69','ffe6ba'],
    pearl:['252527','838380','c1c0bb','efefeb','ffffff'],
    mint: ['003825','049962','21db87','68ffac','d0ffdb'],
    sky:  ['08264d','0873bf','20b7fa','6addff','d4f7ff'],
    iris: ['281449','7134cb','a06afa','ce9fff','f3e2ff'],
    rose: ['4a0a28','c33161','ff528e','ff97bd','ffdee4'],
    photo:['312522','856d67','bfa99b','e9d8bd','fff7df']
  };
  function ramp(stops){
    const rgbs=stops.map(s=>s.match(/../g).map(a=>parseInt(a,16)));
    return Array.from({length:64},(_,i)=>{
      const p=i*(stops.length-1)/63,k=Math.min(stops.length-2,p|0);
      return 'rgb('+rgbs[k].map((v,j)=>Math.round(v+(rgbs[k+1][j]-v)*(p-k))).join(',')+')';
    });
  }
  const font='"Liberation Mono","Courier New",monospace';
  const bloom=makeCanvas(1,1),light=bloom.getContext('2d',{willReadFrequently:true});
  const pointer={x:0,y:0,sx:0,sy:0,active:false,p:0},waves=[];
  let image=null,marks=null,sample=false,W=0,H=0,ratio=1;
  let left=0,top=0,width=0,height=0,cw=0,ch=0,rows=0,cols=0;
  let cells=[],map=[],dust=[],colors,atlas,aw,ah,chars,center,eyeLine;
  let moving=!matchMedia('(prefers-reduced-motion: reduce)').matches;
  let dirty=true,last=0,clock=0,intro=5,gx=0,gy=0;
  const symbols='01*+x#@%&$?!:/<=>[]{}';
  function redraw(){dirty=true}
  function layout(){
    W=offline?canvas.width:canvas.clientWidth;H=offline?canvas.height:canvas.clientHeight;
    if(!W||!H||!image)return;
    ratio=offline?1:Math.max(1,Math.min(2,Math.max(1.45,window.devicePixelRatio||1),Math.sqrt(4.5e6/(W*H))));
    canvas.width=Math.round(W*ratio);canvas.height=Math.round(H*ratio);
    ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
    bloom.width=Math.max(1,Math.round(W/9));bloom.height=Math.max(1,Math.round(H/9));
    const aspect=image.naturalWidth/image.naturalHeight, narrow=W<650&&H>W;
    if(sample){
      height=Math.min(H*(narrow ? .98 : .975),W*(narrow?1.26:1.01)/aspect);
      width=height*aspect;
      left=W/2-width*(narrow ? .61 : .56);
      top=H*.479-height*.424;
    }else{
      const margin=Math.min(80,H*.12);
      height=Math.min(H-1.96*margin,(W*.99)/aspect);
      width=height*aspect;left=(W-width)/2;top=(H-height)*.46;
    }
    const scale=Math.min(1,(narrow?Math.min(W*1.16,H):H)/690);
    const count=Math.max(42,Math.round(config.detail*Math.pow(scale,.6)));
    rows=Math.max(2,Math.round(count/Math.max(1,aspect/1.12)));
    cols=clamp(Math.round(rows*aspect/.61),2,335);
    cw=width/cols;ch=height/rows;
    if(onGrid)onGrid(cols,rows);samplePixels();makeDust();colorize();
  }

  function samplePixels(){
    const buffer=makeCanvas(cols,rows);
    const g=buffer.getContext('2d',{willReadFrequently:true});
    g.imageSmoothingQuality='high';
    g.drawImage(image,0,0,cols,rows);
    const px=g.getImageData(0,0,cols,rows).data;
    const N=rows*cols,luma=new Float32Array(N),mask=new Uint8Array(N);
    const queue=[];
    for(let i=0;i<N;i++){
      const n=4*i;
      luma[i]=(.299*px[n]+.587*px[n+1]+.114*px[n+2])/255;
      if(px[n+3]<38)mask[i]=1;
      if(i<cols||i>=N-cols||i%cols===0||i%cols===cols-1)queue.push(i);
    }
    // Remove only border-connected, nearly white areas of a light backdrop.
    if(!sample&&config.cutout){
      for(let j=0;j<queue.length;j++){
        const i=queue[j],n=i*4;
        if(mask[i]===2)continue;
        const spread=Math.max(px[n],px[n+1],px[n+2])-Math.min(px[n],px[n+1],px[n+2]);
        if(mask[i]===0&&(luma[i]<.878||spread>35))continue;
        mask[i]=2;
        if(i%cols)queue.push(i-1);
        if(i%cols<cols-1)queue.push(i+1);
        if(i>=cols)queue.push(i-cols);
        if(i<N-cols)queue.push(i+cols);
      }
    }
    const sorted=luma.filter((v,i)=>!mask[i]).sort();
    const lo=sample?0:Math.min(.22,sorted[Math.floor(sorted.length*.025)]||0);
    const hi=sample ? .96:Math.max(.24,sorted[Math.floor(sorted.length*.986)]||1);
    let face={x:.5,y:.43,w:.25,h:.34},eyes=[];
    if(marks){
      const [[a,b],[c,d],[e,f]]=marks;
      const dx=c-a,ey=(b+d)/2;
      face={x:(a+c)*.44+e*.12,y:ey+(f-ey)*.21,w:dx*1.15,h:(f-ey)*.84};
      eyes=marks.slice(0,2).map(([x,y])=>({
        x,y,rx:dx*.255,ry:Math.max(1.6/rows,dx*.097*width/height),tilt:(d-b)/dx
      }));
    }
    center=left+width*face.x;
    eyeLine=top+height*(eyes.length?(eyes[0].y+eyes[1].y)/2:face.y);
    cells=[];map=Array(N);
    for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
      const i=y*cols+x,j=i*4;
      if(mask[i])continue;
      const u=(x+.5)/cols,v=(y+.5)/rows,seed=random(x,y);
      let mean=0,k=0;
      for(let r=Math.max(0,y-2);r<=Math.min(y+2,rows-1);r++){
        for(let c=Math.max(0,x-3);c<=Math.min(x+3,cols-1);c++){
          if(!mask[r*cols+c]){mean+=luma[r*cols+c];k++}
        }
      }
      const raw=(luma[i]-lo+.63*(luma[i]-mean/k))/Math.max(.2,hi-lo);
      const value=clamp(raw*config.contrast+.4*(1-config.contrast));
      const tone=Math.pow(value,.76);
      const dist=Math.hypot((u-face.x)/face.w,(v-face.y)/face.h);
      const edge=sample?smooth(0,.122+seed*.04,u)*smooth(1,.944,u)*smooth(0,.105+seed*.03,v)*smooth(.895+seed*.025,.688,v)
        :.16+.84*smooth(0,.067,Math.min(u,1-u,v,1-v)+seed*.013);
      const strand=Math.round(x*.55+Math.sin(y*.08)*1.5);
      const hair=smooth(.91,1.52,dist)*smooth(.92,.66,v)*(sample?1:smooth(.76,.24,tone));
      const cell={
        i,x:left+u*width,y:top+v*height,u,v,seed,tone,
        fade:edge*(px[j+3]/255)*smooth(.012,.17,tone),
        raw:[px[j],px[j+1],px[j+2]],
        hair:hair*(.21+random(strand,8)**2),phase:random(strand,9)*5.5,
        delay:Math.min(1.25,dist*.29)+seed*.35,
        lower:smooth(.5,.96,v),eye:null
      };
      for(const eye of eyes){
        const a=(u-eye.x)/eye.rx,b=(v-eye.y-eye.tilt*(u-eye.x))/eye.ry;
        if(a*a+b*b<=1){
          cell.eye={a,b,rx:eye.rx*cols,ry:eye.ry*rows,
            lid:Math.round(clamp(eye.y+(u-eye.x)*eye.tilt-eye.ry*1.34,0,.99)*rows)*cols+x};
        }
      }
      map[i]=cell;
      if(cell.fade>.012||cell.eye)cells.push(cell);
    }
  }

  function colorize(){
    if(!image||!W)return;
    colors=ramp(palettes[config.palette]);chars=sets[config.chars];
    // Reuse a tile sheet of each glyph at 64 luminance levels.
    const all=chars+symbols,size=Math.max(8,Math.min(54,ch*ratio*1.10));
    aw=Math.ceil(size*.85);ah=Math.ceil(size*1.3);
    atlas=makeCanvas(aw*all.length,ah*64);
    const g=atlas.getContext('2d',{willReadFrequently:true});
    g.font='bold '+size+'px '+font;
    g.textBaseline='middle';g.textAlign='center';
    colors.forEach((color,j)=>{
      g.fillStyle=color;
      for(let i=0;i<all.length;i++)g.fillText(all[i],(i+.5)*aw,(j+.53)*ah);
    });
    for(const c of cells){
      const level=clamp(.05+.92*c.tone+(c.seed-.5)*.24);
      c.index=Math.min(chars.length-1,Math.floor(level*chars.length));
      c.light=clamp(Math.round(c.tone*61+(random(c.i,14)-.5)*7),0,63);
      if(config.palette==='photo'){
        const m=Math.max(...c.raw,1);
        c.color='rgb('+c.raw.map(v=>Math.round(v/m*(53+202*c.tone))).join(',')+')';
      }
    }
    redraw();
  }
  function makeDust(){
    dust=[];
    const count=clamp(Math.floor(W*H/1050),300,2000);
    for(let i=0;i<count;i++){
      const u=random(i,454),v=random(i,91),x=u*W,y=v*H;
      const dx=(x-W/2)/width,dy=(y-H*.47)/height;
      const d=Math.hypot(dx*1.23,dy),outer=smooth(.12,.51,d);
      const fade=smooth(0,.16,v)*smooth(1,.81,v),seed=random(i,72);
      if(seed<.16||d<.2)continue;
      dust.push({x,y,v,fade:outer*fade*(.095+.49*random(i,284)**3)*(.5+.5*smooth(1,.24,d)),
        char:symbols[Math.floor(random(i,2)*symbols.length)],size:seed,phase:random(i,345)*6.28});
    }
  }

  function blink(t) {
    if(!marks || !config.gaze) return 0;
    const n=Math.floor(t/4.6), a=t%4.6-2.1-random(n,31)*1.45;
    const lid=x=>x>0 && x<.235?Math.sin(x*Math.PI/.235):0;
    return Math.max(lid(a),random(n,54)>.77?lid(a-.32):0);
  }
  function draw(){
    const t=clock, p=pointer, delta=14/100;
    p.sx+=(p.x-p.sx)*delta; p.sy+=(p.y-p.sy)*delta;
    p.p+=((p.active?1:0)-p.p)*.11;
    const strength=p.p, air=config.motion;
    gx+=((Math.sin(t*.92)*.14*(1-strength)+clamp((p.sx-center)/Math.max(W*.26,100),-1,1)*strength)-gx)*.13;
    gy+=((Math.sin(t*.48)*.09*(1-strength)+clamp((p.sy-eyeLine)/Math.max(100,H*.32),-1,1)*strength)-gy)*.13;
    const lid=blink(t), breath=Math.sin(t*1.35)*air;
    while(waves.length && t-waves[0].t>2)waves.shift();
    ctx.fillStyle='#070708';
    ctx.fillRect(0,0,W,H);
    ctx.textAlign='center';ctx.textBaseline='middle';
    if(config.particles){
      ctx.fillStyle=colors[29];
      ctx.font=(W<600?10:12)+'px '+font;
      for(const dot of dust){
        const q=dot.phase, f=.65+.35*Math.sin(t*.87+q*7);
        const x=dot.x+Math.sin(t*.41+q)*14*air;
        const y=dot.y+Math.cos(t*.32+q*.5)*13*air;
        ctx.globalAlpha=dot.fade*f;
        if(dot.size>.53)ctx.fillText(dot.char,x,y);
        else ctx.fillRect(x,y,1.3,1.3);
      }
    }
    ctx.globalAlpha=1;
    const zoom=1+.205*(1-smooth(0,2.1,intro))+.0045*Math.sin(t*.61)*air;
    const offsetX=2.7*Math.sin(t*.56)*air, offsetY=1.9*Math.sin(t*.76)*air;
    ctx.save();ctx.translate(center+offsetX,eyeLine+offsetY);
    ctx.scale(zoom,zoom);ctx.translate(-center,-eyeLine);
    const mx=(p.sx-center-offsetX)/zoom+center, my=(p.sy-eyeLine-offsetY)/zoom+eyeLine;
    const radius=clamp(height*.21,80,224), r2=radius*radius;
    const dw=aw*ch*1.10/Math.max(8,Math.min(54,ch*ratio*1.10));
    const dh=ah/aw*dw, real=config.palette==='photo';
    ctx.font='bold '+(ch*1.1)+'px '+font;
    const timeSlot=Math.floor(t*4.5);
    for(const c of cells){
      let x=c.x, y=c.y;
      let a=c.fade, idx=c.index, l=c.light, ink=c.color;
      let glint=0;
      if(intro<2.2){
        const phase=(intro-c.delay)/.54;
        if(phase<=0)continue;
        if(phase<1){
          a*=smooth(0,.45,phase);
          idx=chars.length+Math.floor(intro*29+c.seed*97)%symbols.length;
          x+=ch*(c.seed-.46)*(1-phase)**2*7;
          l=Math.min(63,l+11);
        }
      }
      if(c.eye && config.gaze){
        const e=c.eye;
        const shiftX=Math.round(gx*e.rx*.274*(1-e.a*e.a)), shiftY=Math.round(gy*e.ry*.25);
        const src=map[c.i-shiftX-shiftY*cols];
        if(src?.eye){
          idx=src.index;l=src.light;ink=src.color;a=src.fade;
          // Preserve the catchlight when a small iris falls between samples.
          const q=src.eye;
          if(Math.abs((q.a-.065)*q.rx)<.54 && Math.abs((q.b+.20)*q.ry)<.54){
            idx=chars.length+2;l=62;ink='#fff';a=.98;
          }
        }
        const line=-1.05+1.94*lid-.2*e.a**2;
        if(lid>.025 && e.b<line){
          const skin=map[c.eye.lid];
          if(skin){idx=skin.index; l=skin.light; a=skin.fade;ink=skin.color}
          if(e.b>line-.38)a*=.16;
        }
      }
      if(a<=.01)continue;
      y-=breath*c.lower*height*.005;
      x+=c.lower*((x-W/2)*breath*.009+Math.sin(t*.8)*1.35*air);
      if(c.hair>.001){
        // Related strands move together. The roots stay close to the face.
        const s=t*1.28-c.v*5.7+c.phase*.15;
        const gust=(.66*Math.sin(s)+.34*Math.sin(1.7*s+c.phase)) * air * c.hair;
        x+=gust*ch*1.2;
        y+=ch*(.55*gust+air*c.hair*.21*Math.sin(t*2.7+c.u*14));
      }
      if(strength>.01){
        const dx=x-mx,dy=y-my,d2=dx*dx+dy*dy;
        if(d2<r2){
          const d=Math.sqrt(d2)||1, f=(1-d2/r2)**2*strength, wave=Math.sin(d*.076-t*6);
          const s=wave*f*4.6/d;
          x+=dx*s;y+=dy*s;
          glint=f*(.48+.38*wave);
        }
      }
      for(let j=0;j<waves.length;j++){
        const w=waves[j], age=t-w.t;
        const dx=x-w.x,dy=y-w.y,dist=Math.sqrt(dx*dx+dy*dy)||1;
        const band=1-Math.abs(dist-age*Math.max(420,W*.5))/58;
        if(band>0){
          const force=band*band*(1-age*.5);
          glint=Math.max(glint,force);
          x+=dx/dist*force*14;y+=dy/dist*force*14;
        }
      }
      if(random(c.i,timeSlot)>.992){
        glint+=.55*air;
        idx=Math.min(chars.length-1,idx+2);
      }
      if(glint>0)l=clamp(Math.round(l+glint*27),0,63);
      ctx.globalAlpha=clamp(a*(.962+.038*Math.cos(t*2+c.phase+c.v*14))+glint*.2);
      if(real){
        ctx.fillStyle=glint>.58?'#fff':ink;
        ctx.fillText(idx<chars.length?chars[idx]:symbols[idx-chars.length],x,y);
      }else{
        ctx.drawImage(atlas,idx*aw,l*ah,aw,ah,x-dw*.5,y-dh*.5,dw,dh);
      }
    }
    ctx.restore();
    if(config.glow>0){
      light.drawImage(canvas,0,0,bloom.width,bloom.height);
      ctx.save();
      ctx.globalCompositeOperation='lighter';
      ctx.globalAlpha=.52*config.glow;
      ctx.drawImage(bloom,0,0,W,H);
      ctx.restore();
    }
  }
  function frame(now){
    requestAnimationFrame(frame);
    if(!image||!W||!H||document.hidden)return;
    if(!dirty && (!moving || now-last<1000/40))return;
    if(moving){
      const dt=last?Math.min(.11,(now-last)/1000):0;
      clock+=dt*config.speed;
      intro+=dt*config.speed;
    }
    last=now; dirty=false;
    draw();
  }
  function setImage(img,points=null,isSample=false){
    image=img;marks=points;sample=isSample;
    layout();
    replay(false);
  }
  function replay(explicit=true){
    if(explicit)moving=true;
    waves.length=0;last=0;clock=0;gx=gy=0;pointer.p=0;
    intro=moving?(explicit?0:.58):5;redraw();
  }
  function play(yes){
    if(moving===yes)return;
    moving=yes;last=0;
    if(moving)redraw();
  }
  function track(event){
    if(!pointer.active&&pointer.p<.08){pointer.sx=event.clientX;pointer.sy=event.clientY}
    pointer.active=true;pointer.x=event.clientX;pointer.y=event.clientY;
  }
  if(offline){
    function renderAt(seconds){
      clock=seconds*config.speed;
      intro=seconds*1.14;
      pointer.active=seconds>1.45;
      pointer.x=W*(.53+.22*Math.sin(seconds*1.5));
      pointer.y=H*(.51+.16*Math.cos(seconds*1.68));
      if(Math.abs(seconds-3.5)<.018)waves.push({x:center,y:eyeLine+height*.09,t:clock});
      draw();
    }
    return {setImage,renderAt};
  }
  canvas.addEventListener('pointermove',track);
  canvas.addEventListener('pointerdown',e=>{
    if(!moving)return;
    track(e);
    if(waves.length>=4)waves.shift();
    waves.push({x:e.clientX,y:e.clientY,t:clock});
  });
  const leave=()=>pointer.active=false;
  canvas.addEventListener('pointerleave',leave);
  canvas.addEventListener('pointercancel',leave);
  window.addEventListener('blur',leave);
  let resized;
  window.addEventListener('resize',()=>{clearTimeout(resized);resized=setTimeout(layout,90)});
  requestAnimationFrame(frame);
  return {setImage,layout,colorize,redraw,play,replay,get playing(){return moving},
    setMarks(points){marks=points;gx=gy=0;layout();intro=5}};
}
