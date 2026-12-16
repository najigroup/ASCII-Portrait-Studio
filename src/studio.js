(() => {
  'use strict';
  const {$,all,t,label,pressed,fill,icon,effects,translate,sync,toast,download}=GlyphUI;
  const M=GlyphMedia, P=GlyphProject, V=GlyphVision;
  const defaults=Object.freeze({
    palette:'phosphor',chars:'classic',detail:116,contrast:1,motion:1,speed:1,glow:.75,particles:true,gaze:true,
    cutout:false,effect:'cipher',hud:true,crt:true,density:.72,caption:'ACCESS GRANTED',text:'GLYPH',font:'mono',colorA:'#ff4f1f',colorB:'#fff0af',brightness:1,
    sharpness:1,size:1,zoom:1,panX:0,panY:0,rotate:0,beat:0,loop:true,duration:6,aspect:'16:9',
    resolution:1080,fps:24,transparent:false,format:'mp4'
  });
  const demo=[[.618,.389],[.806,.368],[.764,.73]];
  // A transparent PNG is an export option. The working canvas always has a dark base.
  const config={...defaults};
  let alpha=false,marks=null,mouth=null,faceState='notFound',mask=null,font=null,face=null;
  let activeTab='look',sequence=0,waiting=false,busy=false,previousTime=0;
  let dragging=false,wasPlaying=false;
  const engine=createPortrait($('portrait'),config,(cols,rows)=>$('gridSize').textContent=cols+' × '+rows);
  const state=()=>({config:{...config,transparent:alpha},marks,sample:M.kind==='sample',font,source:mask||M.source});
  const exporter=createExportPanel({state,engine,play});
  const isSmall=matchMedia('(max-width:860px)');
  const time=s=>[Math.floor(s/60),Math.floor(s%60)].map(n=>String(n).padStart(2,'0')).join(':');
  const fit=()=>{
    const stage=$('stage'),frame=$('frame'),[x,y]=config.aspect.split(':').map(Number);
    const scale=Math.min(stage.clientWidth/x,stage.clientHeight/y);
    frame.style.width=Math.round(x*scale)+'px';frame.style.height=Math.round(y*scale)+'px';
  };
  new ResizeObserver(fit).observe($('stage'));
  fit();
  function showPlay(){
    const moving=engine.playing;
    document.body.classList.toggle('paused',!moving);
    $('status').textContent=moving?'LIVE':'PAUSED';
    label($('play'),moving?'pause':'play');icon($('play').firstElementChild,moving?'pause':'play');
  }
  function play(yes){
    if(yes&&!config.loop&&engine.time>=config.duration)seek(0);
    engine.play(yes);M.play(yes);showPlay();
  }
  function seek(seconds){
    previousTime=seconds;
    engine.seek(seconds);
    M.seek(seconds).then(()=>engine.redraw()).catch(()=>toast(t('invalid')));
  }
  function replay(){seek(0);engine.replay();play(true)}
  function tick(){
    requestAnimationFrame(tick);
    if(!M.source||document.hidden)return;
    const pos=engine.time;
    if(engine.playing&&!dragging){
      if(!config.loop&&pos>=config.duration){play(false);seek(config.duration)}
      else if(config.loop&&previousTime>pos+.1)M.seek(pos).catch(()=>{});
    }
    previousTime=pos;
    config.beat=M.beat(pos);
    if(M.audioBuffer)$('beat').style.transform='scaleY('+(.2+config.beat*.8)+')';
    if(!dragging){
      const scrub=$('scrub');scrub.value=pos;fill(scrub);
      $('elapsed').textContent=time(Math.min(pos,config.duration));
    }
    if(!$('original').hidden){
      const before=$('before'),dest=$('portrait');
      if(before.width!==dest.width||before.height!==dest.height){before.width=dest.width;before.height=dest.height}
      engine.drawOriginal(before.getContext('2d'),before.width,before.height,M.source);
    }
  }
  function drawThumb(){
    if(!M.source)return;
    const g=$('thumb').getContext('2d'),a=M.source;
    const x=a.videoWidth||a.naturalWidth||a.width,y=a.videoHeight||a.naturalHeight||a.height;
    const n=Math.min(x,y);
    g.clearRect(0,0,120,120);
    if(n)g.drawImage(a,(x-n)/2,(y-n)/2,n,n,0,0,120,120);
    $('sourceSize').textContent=x+' × '+y+(M.duration?' · '+time(M.duration):'');
  }
  function showMedia(){
    const live=M.kind==='camera',audio=!!M.audioBuffer;
    for(const id of ['camera','live']){
      const k=live?'stopCam':'camera',el=$(id);
      label(el,k);el.querySelector('span').textContent=t(k);pressed(el,live||waiting);
    }
    $('sourceName').textContent=M.file?.name||t(live?'camera':M.kind==='sample'?'glyphSample':'frozen');
    $('faceState').textContent=t(faceState);
    const btn=$('mask');btn.disabled=live||M.kind==='video';pressed(btn,mask);
    btn.querySelector('span').textContent=t(mask?'unmask':'mask');
    $('audioName').textContent=M.track?.name||(M.videoAudioAvailable?t('soundOn'):t('soundHint'));
    $('removeTrack').hidden=!M.track;$('muteRow').hidden=!audio&&M.kind!=='video';
    $('mute').checked=M.muted;$('music').classList.toggle('active',audio);$('beat').hidden=!audio;
    $('fontStatus').textContent=font?.name||'TTF · OTF · WOFF · WOFF2';
    $('font').querySelector('[value=custom]').disabled=!font;
  }
  function refresh(){
    sync(state().config);showPlay();showMedia();
    $('toolTitle').textContent=t(activeTab);
    $('scrub').max=config.duration;$('end').textContent=time(config.duration);
    if($('output').open)exporter.refresh();
    historyButtons();
  }
  function attach(keepTime=false){
    const pos=engine.time;
    fit();engine.setImage(mask||M.source,marks,M.kind==='sample');
    if(keepTime)engine.seek(Math.min(pos,config.duration));
    previousTime=engine.time;
    refresh();
  }
  // Snapshot settings per edit, grouping the input events from a single drag.
  const undo=[],redo=[];
  let group='';
  const snapshot=()=>({config:{...config,beat:0},alpha,marks,mouth,faceState,mask,font,face,muted:M.muted});
  function historyButtons(){
    $('undo').disabled=!undo.length;$('redo').disabled=!redo.length;
  }
  function remember(key=''){
    if(!key||group!==key){undo.push(snapshot());if(undo.length>48)undo.shift()}
    group=key;redo.length=0;historyButtons();
  }
  function clearHistory(){undo.length=redo.length=0;group='';historyButtons()}
  function restore(from,to){
    if(!from.length)return;
    group='';to.push(snapshot());const entry=from.pop();
    if(face&&face!==entry.face)document.fonts.delete(face);
    ({alpha,marks,mouth,faceState,mask,font,face}=entry);
    if(face)document.fonts.add(face);
    M.muted=entry.muted;Object.assign(config,entry.config);attach(true);
  }
  function change(key,value,groupKey=''){
    if(!M.source||busy){refresh();return}
    const current=key==='transparent'?alpha:config[key];
    if(current===value&&key!=='effect')return;
    remember(groupKey);
    if(key==='transparent')alpha=value;
    else config[key]=value;
    if(key==='text')config.chars='custom';
    if(key==='effect')config.palette=effects[value];
    if(key==='aspect')fit();
    if(['detail','contrast','brightness','sharpness','zoom','panX','panY','rotate','cutout','aspect'].includes(key))engine.layout();
    else if(['effect','palette','chars','text','font','size','colorA','colorB'].includes(key))engine.colorize();
    else engine.redraw();
    if((key==='duration'&&previousTime>=value)||key==='loop')seek(previousTime%config.duration);
    if(key==='effect'&&engine.playing)replay();
    refresh();
  }
  all('[data-prop]').forEach(el=>{
    const key=el.dataset.prop;
    el.oninput=()=>{
      const val=el.type==='checkbox'?el.checked:typeof config[key]==='number'?Number(el.value):el.value;
      change(key,val,['text','range','color'].includes(el.type)?key:'');
    };
    el.onchange=el.onblur=()=>{group=''};
  });
  all('[data-key]').forEach(btn=>btn.onclick=()=>{
    const {key,value}=btn.dataset;
    change(key,key==='fps'?Number(value):value);
    if(key==='effect'&&effects[value]==='phosphor'&&!isSmall.matches)tab('look',false);
    if(key==='effect')btn.scrollIntoView({block:'nearest',inline:'nearest',behavior:'smooth'});
  });
  function tab(name,open=true){
    activeTab=name;
    all('[data-tab]').forEach(el=>pressed(el,el.dataset.tab===name));
    all('.tool').forEach(el=>el.hidden=el.id!==name);
    $('toolTitle').textContent=t(name);$('drawer').scrollTop=0;
    document.body.classList.toggle('drawer-open',isSmall.matches&&open);
  }
  all('[data-tab]').forEach(btn=>btn.onclick=()=>tab(btn.dataset.tab,activeTab!==btn.dataset.tab||!document.body.classList.contains('drawer-open')));
  const closeDrawer=()=>document.body.classList.remove('drawer-open');
  $('collapse').onclick=closeDrawer;
  isSmall.onchange=closeDrawer;
  $('reset').onclick=()=>{
    remember();
    const keys={look:'palette detail contrast brightness sharpness glow speed motion duration particles gaze colorA colorB effect hud crt density caption',
      letters:'text size chars font detail',crop:'aspect rotate zoom panX panY cutout',source:''};
    for(const key of keys[activeTab].split(' '))if(key)config[key]=defaults[key];
    if(activeTab==='crop')mask=null;
    if(activeTab==='source'){M.muted=false;detect(false);return}
    attach(true);
  };
  for(const [id,delta] of [['ccw',270],['cw',90]])$(id).onclick=()=>change('rotate',(config.rotate+delta)%360);
  for(const [id,direction] of [['previous',-1],['next',1]])$(id).onclick=()=>$('strip').scrollBy({left:Math.max(180,$('strip').clientWidth*.77)*direction,behavior:'smooth'});
  $('strip').addEventListener('wheel',e=>{
    if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){e.preventDefault();$('strip').scrollLeft+=e.deltaY}
  },{passive:false});
  $('undo').onclick=()=>restore(undo,redo);$('redo').onclick=()=>restore(redo,undo);
  $('lang').onclick=()=>{translate(true);refresh()};
  $('play').onclick=()=>play(!engine.playing);$('replay').onclick=replay;
  $('loop').onclick=()=>change('loop',!config.loop);
  $('speedCycle').onclick=()=>change('speed',[.25,.5,.75,1,1.25,1.5,2].find(x=>x>config.speed)||.25);
  $('scrub').onpointerdown=()=>{dragging=true;wasPlaying=engine.playing;play(false)};
  $('scrub').oninput=e=>{
    const n=e.target.valueAsNumber;
    seek(config.loop&&n===config.duration?n-.01:n);fill(e.target);$('elapsed').textContent=time(n);
  };
  $('scrub').onlostpointercapture=$('scrub').onpointerup=$('scrub').onpointercancel=()=>{
    if(dragging){dragging=false;play(wasPlaying)}
  };
  $('compare').onclick=()=>{const el=$('original');el.hidden=!el.hidden;pressed($('compare'),!el.hidden)};
  $('compareRange').oninput=e=>$('original').style.setProperty('--split',e.target.value+'%');
  function wide(){
    closeDrawer();
    const enabled=document.body.classList.toggle('wideView');
    $('exitFull').hidden=!enabled;fit();
    if(enabled)$('exitFull').focus();else $('full').focus();
  }
  $('full').onclick=$('exitFull').onclick=wide;
  function menu(open){
    $('projectMenu').hidden=!open;$('project').setAttribute('aria-expanded',String(open));
    if(open)$('projectMenu').style.left=Math.min($('project').getBoundingClientRect().left,innerWidth-$('projectMenu').offsetWidth-12)+'px';
  }
  $('project').onclick=()=>menu($('projectMenu').hidden);
  document.addEventListener('click',e=>{
    if(!e.target.closest('#project'))menu(false);
    if(!e.target.closest('#inspector,dialog,#projectMenu'))closeDrawer();
  });
  $('help').onclick=$('help2').onclick=()=>$('guide').showModal();
  all('dialog .close').forEach(btn=>btn.onclick=()=>btn.closest('dialog').close());

  async function detect(history=true){
    if(!M.source)return;
    const source=M.source;
    $('auto').disabled=true;
    try{
      const data=await V.detect(source);
      if(source!==M.source)return;
      if(data||!history){
        if(history)remember();
        marks=data?.marks||null;mouth=data?.mouth||null;
        faceState=data?'found':'notFound';engine.setMarks(marks);
      }
      showMedia();if(history)toast(t(data?'found':'notFound'));
    }catch{toast(t('notFound'))}
    finally{$('auto').disabled=false}
  }
  $('auto').onclick=()=>detect();
  $('mask').onclick=async()=>{
    if(!M.source||busy)return;
    const source=M.source;
    $('mask').disabled=true;
    try{
      const result=mask?null:await V.cutout(source,marks);
      if(source!==M.source)return;
      remember();mask=result;attach(true);
    }catch{toast(t('invalid'))}
    finally{showMedia()}
  };
  let points=[],resume=false;
  function mapping(){
    $('step').textContent=t('step'+points.length);
    $('back').disabled=!points.length;$('apply').disabled=points.length!==3;
    $('marks').replaceChildren();
    function dot([x,y],suggested){
      const el=document.createElement('b');
      el.style.left=x*100+'%';el.style.top=y*100+'%';
      if(suggested)el.className='suggested';
      $('marks').append(el);
    }
    if(!points.length&&marks){
      marks.forEach(p=>dot(p,true));if(mouth)dot(mouth,true);
    }
    points.forEach(p=>dot(p,false));
  }
  $('manual').onclick=()=>{
    if(!M.source)return;
    resume=engine.playing;play(false);
    const img=M.snapshot(),c=$('calPhoto');
    c.width=img.width;c.height=img.height;c.getContext('2d').drawImage(img,0,0);
    points=[];mapping();$('setup').showModal();
  };
  $('setup').onclose=()=>play(resume);
  $('mapping').onclick=e=>{
    if(points.length>=3)return;
    const r=$('calPhoto').getBoundingClientRect();
    const x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
    if(x<0||x>1||y<0||y>1)return;
    if(points.length===1&&x<=points[0][0]){$('step').textContent=t('eyeError');return}
    if(points.length===2&&y<=Math.max(points[0][1],points[1][1])){$('step').textContent=t('chinError');return}
    points.push([x,y]);mapping();
  };
  $('back').onclick=()=>{points.pop();mapping()};
  $('apply').onclick=()=>{
    if(points.length!==3)return;
    remember();marks=points.slice();mouth=null;faceState='manualDone';
    config.gaze=true;engine.setMarks(marks);refresh();$('setup').close();
  };
  function bindFile(key,fn){
    const input=$(key);
    input.onchange=()=>{
      const file=input.files[0];input.value='';if(file)fn(file);
    };
    return ()=>input.click();
  }
  async function loadFont(file){
    if(!file)return null;
    return new FontFace('UserGlyph',await file.arrayBuffer()).load();
  }
  function setFont(file,loaded){
    if(face)document.fonts.delete(face);
    font=file;face=loaded;
    if(loaded)document.fonts.add(loaded);
  }
  async function importFont(file){
    try{
      const f=await loadFont(file);
      remember();setFont(file,f);config.font='custom';engine.colorize();refresh();
    }catch{toast(t('fontError'))}
  }
  async function music(file){
    try{
      await M.music(file);M.muted=false;await M.seek(engine.time);showMedia();engine.redraw();
    }catch(e){if(e.name!=='AbortError')toast(t('audioError'))}
  }
  function frozen(){
    mask=null;marks=mouth=null;faceState='notFound';clearHistory();attach();drawThumb();seek(0);detect(false);
  }
  window.addEventListener('glyph-camera-ended',frozen);
  async function open(kind,file){
    const token=++sequence;
    const camera=kind==='camera',project=kind==='project';
    if(waiting)M.stopCamera();
    busy=true;waiting=camera;
    toast(camera?t('camWait'):'',90000);showMedia();
    try{
      const saved=project?await P.open(file,defaults):null;
      const loaded=saved?.font?await loadFont(saved.font):null;
      if(token!==sequence)return;
      if(camera)await M.webcam();
      else if(saved?.sample||kind==='sample')await M.demo(window.GLYPH_SAMPLE);
      else await M.open(saved?.file||file);
      if(token!==sequence)return;
      toast('');clearHistory();
      if(saved||kind==='sample'){
        Object.assign(config,defaults,saved?.config||{});
        delete config.muted;
        config.duration=Math.round(config.duration);
        alpha=config.transparent;config.transparent=false;
        setFont(saved?.font||null,loaded);M.muted=false;
        await M.music(null);
      }else{
        Object.assign(config,{rotate:0,zoom:1,panX:0,panY:0,cutout:false});
        if(M.duration)config.duration=Math.max(5,Math.min(60,Math.round(M.duration)));
      }
      if(token!==sequence)return;
      marks=saved?saved.marks:M.kind==='sample'?demo:null;
      mouth=M.kind==='sample'?[.737,.582]:null;
      faceState=marks?(mouth?'found':'manualDone'):'notFound';
      mask=null;drawThumb();attach();
      if(kind!=='sample')play(true);
      else play(engine.playing);
      if(saved){
        if(saved.cut&&M.kind!=='video'){mask=await V.cutout(M.source,marks);attach(true)}
        if(saved.track)await music(saved.track);
        M.muted=!!saved.config.muted;
      }else if(kind!=='sample')await detect(false);
    }catch(e){
      if(token===sequence&&e.name!=='AbortError')toast(t(camera?'camError':project?'projectError':'invalid'));
    }finally{
      if(token===sequence){busy=waiting=false;refresh()}
    }
  }
  $('camera').onclick=$('live').onclick=()=>{
    if(waiting){M.stopCamera();toast('');return}
    if(M.kind==='camera'){M.stopCamera();frozen();return}
    open('camera');
  };
  $('sample').onclick=()=>open('sample');
  $('upload').onclick=$('change').onclick=bindFile('file',file=>open('media',file));
  $('music').onclick=$('track').onclick=bindFile('audioFile',music);
  $('removeTrack').onclick=()=>music(null);
  $('mute').onchange=e=>{remember();M.muted=e.target.checked};
  $('importFont').onclick=bindFile('fontFile',importFont);
  $('open').onclick=bindFile('projectFile',file=>open('project',file));
  $('save').onclick=async()=>{
    if(!M.source||busy)return;
    $('save').disabled=true;
    try{
      const s=state();
      const blob=await P.save({...s,config:{...s.config,muted:M.muted},file:M.file,track:M.track,cut:!!mask,
        snapshot:!s.sample&&!M.file?M.snapshot():null});
      download(blob,'Portrait.glyph.json');
    }catch{toast(t('failed'))}
    finally{$('save').disabled=false}
  };
  document.addEventListener('dragover',e=>{
    e.preventDefault();
    if(!document.querySelector('dialog[open]'))$('drop').hidden=false;
  });
  document.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').hidden=true});
  document.addEventListener('drop',e=>{
    e.preventDefault();$('drop').hidden=true;
    const f=e.dataTransfer.files[0];
    if(!f||document.querySelector('dialog[open]'))return;
    if(/\.(glyph|json)$/i.test(f.name))open('project',f);
    else if(f.type.startsWith('audio/'))music(f);
    else if(/\.(otf|ttf|woff2?)$/i.test(f.name))importFont(f);
    else open('media',f);
  });
  document.addEventListener('keydown',e=>{
    if(document.querySelector('dialog[open]')||e.altKey||e.target.matches('input[type=text],select'))return;
    const cmd=e.ctrlKey||e.metaKey,k=e.code;
    if(e.repeat)return;
    if(k==='Escape'){
      menu(false);closeDrawer();
      if(document.body.classList.contains('wideView'))wide();
      return;
    }
    if(cmd){
      const action={KeyZ:e.shiftKey?'redo':'undo',KeyY:'redo',KeyS:'save',KeyO:'open',KeyE:'export'}[k];
      if(action){e.preventDefault();$(action).click()}
      return;
    }
    if(k==='Space'){e.preventDefault();play(!engine.playing)}
    if(k==='KeyR')replay();
    if(k==='KeyF')wide();
    if(k==='KeyD')$('compare').click();
    if(k==='KeyC')$('manual').click();
    if(k==='KeyS')exporter.render('png');
  });
  async function thumbnails(sample){
    for(const canvas of all('#strip canvas')){
      const effect=canvas.parentElement.dataset.value;
      const cfg={...defaults,effect,palette:effects[effect],detail:68,zoom:1.04};
      const preview=createPortrait(canvas,cfg,null,true);
      preview.setImage(sample,demo,true);
      preview.renderAt(effect==='burst'?2.15:effect==='reveal'?1.5:2.7);
      preview.destroy();
      await new Promise(resolve=>requestAnimationFrame(resolve));
    }
  }
  requestAnimationFrame(tick);
  open('sample').then(()=>{
    if(M.kind==='sample')thumbnails(M.source);
    document.fonts.ready.then(()=>engine.colorize());
  });
})();
