(() => {
  'use strict';
  const {$,all,t,label,pressed,fill,icon,effects,translate,sync,toast,download}=GlyphUI;
  const M=GlyphMedia, P=GlyphProject, V=GlyphVision;
  const defaults=Object.freeze({
    palette:'phosphor',chars:'classic',detail:116,contrast:1,motion:1,speed:1,glow:.75,particles:true,gaze:true,
    cutout:false,effect:'cipher',hud:true,crt:true,density:.72,caption:'ACCESS GRANTED',text:'GLYPH',font:'mono',colorA:'#ff4f1f',colorB:'#fff0af',brightness:1,
    sharpness:1,size:1,zoom:1,panX:0,panY:0,rotate:0,beat:0,loop:true,duration:6,aspect:'16:9',
    sequence:false,effect2:'wire',palette2:'sky',effect3:'vortex',palette3:'phosphor',transition:'fade',
    albumMode:'slides',titleFont:'auto',titleColor:'#fff0f6',titleSize:1,
    title:'',titleStyle:'type',titlePosition:'bottom',
    cameraMove:'still',score:'off',scoreLevel:.55,
    resolution:1080,fps:24,transparent:false,format:'mp4'
  });
  const demo=[[.618,.389],[.806,.368],[.764,.73]];
  // A transparent PNG is an export option. The working canvas always has a dark base.
  const config={...defaults};
  let alpha=false,marks=null,mouth=null,faceState='notFound',mask=null,font=null,face=null;
  let album=null,additional=[];
  let activeTab='look',sequence=0,waiting=false,busy=false,previousTime=0;
  let dragging=false,wasPlaying=false;
  const engine=createPortrait($('portrait'),config,(cols,rows)=>$('gridSize').textContent=cols+' × '+rows);
  const state=()=>({config:{...config,transparent:alpha},marks,sample:M.kind==='sample',font,source:album||mask||M.source});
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
    if(config.sequence)showProgress(pos);
    if(M.hasAudio)$('beat').style.transform='scaleY('+(.2+config.beat*.8)+')';
    if(!dragging){
      const scrub=$('scrub');scrub.value=pos;fill(scrub);
      $('elapsed').textContent=time(Math.min(pos,config.duration));
    }
    if(!$('original').hidden){
      const before=$('before'),dest=$('portrait');
      if(before.width!==dest.width||before.height!==dest.height){before.width=dest.width;before.height=dest.height}
      engine.drawOriginal(before.getContext('2d'),before.width,before.height,album||M.source);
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
    const live=M.kind==='camera',audio=M.hasAudio;
    for(const id of ['camera','live']){
      const k=live?'stopCam':'camera',el=$(id);
      label(el,k);el.querySelector('span').textContent=t(k);pressed(el,live||waiting);
    }
    $('landmarksPanel').hidden=$('backgroundPanel').hidden=!!album;
    $('autoFrame').disabled=!!album;
    $('sourceName').textContent=album?album.photos.length+' '+t('photos'):M.file?.name||t(live?'camera':M.kind==='sample'?'glyphSample':'frozen');
    $('faceState').textContent=t(faceState);
    const btn=$('mask');btn.disabled=live||M.kind==='video';pressed(btn,mask);
    btn.querySelector('span').textContent=t(mask?'unmask':'mask');
    $('audioName').textContent=M.track?.name||(M.videoAudioAvailable?t('soundOn'):t('soundHint'));
    $('removeTrack').hidden=!M.track;$('muteRow').hidden=!audio&&M.kind!=='video';
    $('mute').checked=M.muted;$('music').classList.toggle('active',audio);$('beat').hidden=!audio;
    $('fontStatus').textContent=font?.name||'TTF · OTF · WOFF · WOFF2';
    for(const id of ['font','titleFont'])$(id).querySelector('[value=custom]').disabled=!font;
  }
  function refresh(){
    if(!M.score(config.score,config.duration,config.scoreLevel,config.sequence)){
      config.score='off';M.score('off');toast(t('audioError'));
    }
    showScene();showPlay();showMedia();
    $('toolTitle').textContent=t(activeTab);
    $('scrub').max=config.duration;$('end').textContent=time(config.duration);
    if($('output').open)exporter.refresh();
    historyButtons();
  }
  function attach(keepTime=false){
    const pos=engine.time;
    fit();engine.setImage(album||mask||M.source,marks,M.kind==='sample');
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
    group=key;redo.length=0;historyButtons();saveSoon();
  }
  function clearHistory(){undo.length=redo.length=0;group='';historyButtons()}
  function restore(from,to){
    if(!from.length)return;
    group='';to.push(snapshot());const entry=from.pop();
    if(face&&face!==entry.face)document.fonts.delete(face);
    ({alpha,marks,mouth,faceState,mask,font,face}=entry);
    if(face)document.fonts.add(face);
    M.muted=entry.muted;Object.assign(config,entry.config);attach(true);saveSoon();
  }
  // Keep the selected edit target independent from the running playhead.
  let editScene=0;
  const scenes=all('[data-scene]');
  const slotKey=(key,slot=editScene)=>slot?key+(slot+1):key;
  function showScene(){
    if(!config.sequence)editScene=0;
    $('timeline').hidden=!config.sequence;
    pressed($('story'),config.sequence);
    const shown=state().config;
    if(config.sequence){
      for(const key of ['effect','palette'])shown[key]=config[slotKey(key)];
      scenes.forEach((button,i)=>{
        const title=t(config[slotKey('effect',i)]);
        button.lastElementChild.textContent=title;
        button.title=t('scene')+' '+(i+1)+' · '+title;
        button.setAttribute('aria-label',button.title);
        pressed(button,editScene===i);
      });
    }
    sync(shown);
  }
  function showProgress(pos){
    const progress=Math.min(3,3*pos/config.duration);
    scenes.forEach((button,i)=>{
      const value=Math.min(1,Math.max(0,progress-i));
      button.style.setProperty('--played',(value*100).toFixed(2)+'%');
      button.classList.toggle('now',Math.min(2,Math.floor(progress))===i);
    });
  }
  function selectScene(index){
    editScene=index;
    play(false);
    seek(config.duration*(index+.46)/3);
    refresh();
  }
  scenes.forEach((button,i)=>button.onclick=()=>selectScene(i));
  $('story').onclick=()=>{
    if(!M.source||busy)return;
    editScene=0;
    change('sequence',!config.sequence);
    seek(0);
    if(config.sequence)toast(t('sceneHint'),2600);
  };

  // Measure gestures in preview space and apply them to the initial crop.
  // This keeps the pinch anchor fixed, even with a quarter-turn rotation.
  const surface=$('cropSurface'),touches=new Map();
  let gesture=null,pending=0,wheelEnd;
  function setFraming(active){
    if(active){
      $('original').hidden=true;pressed($('compare'),false);
      if(!isSmall.matches&&activeTab!=='crop')tab('crop');
    }
    surface.hidden=!active;
    for(const id of ['editFrame','moveFrame'])pressed($(id),active);
    touches.clear();gesture=null;group='';
  }
  $('moveFrame').onclick=$('editFrame').onclick=()=>setFraming(surface.hidden);
  function reframe(next,id=''){
    if(!next||busy||!M.source||Object.keys(next).every(key=>config[key]===next[key]))return;
    remember(id);
    Object.assign(config,next);engine.layout();refresh();
  }
  $('autoFrame').onclick=()=>{
    const bounds=engine.framing()?.face();
    if(bounds)reframe(bounds);else toast(t('notFound'));
  };
  function localPoint(clientX,clientY){
    const rect=surface.getBoundingClientRect();
    return {x:(clientX-rect.left)/rect.width,y:(clientY-rect.top)/rect.height};
  }
  function measure(){
    const [a,b=a]=touches.values();
    return {...localPoint((a.x+b.x)/2,(a.y+b.y)/2),distance:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  function startMove(){
    gesture=touches.size?{...measure(),basis:engine.framing()}:null;
    if(!gesture)group='';
  }
  function applyMove(){
    pending=0;
    if(!gesture?.basis)return;
    const {basis,x,y,distance}=gesture,p=measure();
    reframe(basis.move(x,y,p.x,p.y,distance?p.distance/distance:1),'dragFrame');
  }
  function flushMove(){
    if(pending){cancelAnimationFrame(pending);applyMove()}
  }
  surface.onpointerdown=e=>{
    if(e.button!==0||touches.size>=2||busy)return;
    flushMove();surface.setPointerCapture(e.pointerId);
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY});startMove();
  };
  surface.onpointermove=e=>{
    if(!touches.has(e.pointerId))return;
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(!pending)pending=requestAnimationFrame(applyMove);
  };
  surface.onpointerup=surface.onpointercancel=surface.onlostpointercapture=e=>{
    if(!touches.has(e.pointerId))return;
    flushMove();touches.delete(e.pointerId);startMove();
  };
  surface.addEventListener('wheel',e=>{
    e.preventDefault();
    if(touches.size)return;
    const {x,y}=localPoint(e.clientX,e.clientY);
    const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?100:1);
    reframe(engine.framing()?.move(x,y,x,y,Math.exp(-Math.max(-100,Math.min(100,dy))*.0017)),'wheelFrame');
    clearTimeout(wheelEnd);
    wheelEnd=setTimeout(()=>{if(group==='wheelFrame')group=''},280);
  },{passive:false});
  surface.ondblclick=()=>reframe({zoom:1,panX:0,panY:0});

  function change(key,value,groupKey=''){
    if(!M.source||busy){refresh();return}
    const scene=config.sequence&&['effect','palette'].includes(key);
    const target=scene?slotKey(key):key;
    const current=key==='transparent'?alpha:config[target];
    if(current===value&&key!=='effect')return;
    remember(groupKey);
    if(key==='transparent')alpha=value;
    else config[target]=value;
    if(key==='text')config.chars='custom';
    if(key==='effect')config[slotKey('palette')]=effects[value];
    if(key==='aspect')fit();
    if(['title','titleStyle'].includes(key)&&config.title&&!engine.playing&&
      (engine.time<.7||engine.time>config.duration-.45))seek(config.duration*.5);
    if(['detail','contrast','brightness','sharpness','zoom','panX','panY','rotate','cutout','aspect'].includes(key))engine.layout();
    else if(['effect','palette','chars','text','font','size','colorA','colorB'].includes(key))engine.colorize();
    else engine.redraw();
    if((key==='duration'&&previousTime>=value)||key==='loop')seek(previousTime%config.duration);
    if(scene&&Math.floor(3*engine.time/config.duration)!==editScene)selectScene(editScene);
    else if(!config.sequence&&key==='effect'&&engine.playing)replay();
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
    if(name!=='crop'&&!surface.hidden)setFraming(false);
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
    const keys={look:'palette detail contrast brightness sharpness glow speed motion duration particles gaze colorA colorB effect hud crt density caption sequence effect2 palette2 effect3 palette3 transition',
      letters:'text size chars font detail title titleStyle titlePosition titleFont titleColor titleSize',crop:'aspect rotate zoom panX panY cutout cameraMove',source:'score scoreLevel'};
    for(const key of keys[activeTab].split(' '))if(key)config[key]=defaults[key];
    if(activeTab==='crop')mask=null;
    if(activeTab==='source'){M.muted=false;refresh();detect(false);return}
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
  $('compare').onclick=()=>{setFraming(false);const el=$('original');el.hidden=!el.hidden;pressed($('compare'),!el.hidden)};
  $('compareRange').oninput=e=>$('original').style.setProperty('--split',e.target.value+'%');
  function wide(){
    setFraming(false);closeDrawer();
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
    if(!e.target.closest('#inspector,dialog,#projectMenu,#cropSurface,#editFrame,#romance'))closeDrawer();
  });
  $('help').onclick=$('help2').onclick=()=>$('guide').showModal();
  all('dialog .close').forEach(btn=>btn.onclick=()=>btn.closest('dialog').close());

  async function detect(history=true){
    if(!M.source||album)return;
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
    if(!M.source||busy||album)return;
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
    if(!M.source||album)return;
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
  async function music(file,muted=false){
    try{
      await M.music(file);M.muted=muted;await M.seek(engine.time);showMedia();engine.redraw();saveSoon();
    }catch(e){if(e.name!=='AbortError')toast(t('audioError'))}
  }
  function frozen(){
    album=null;additional=[];
    mask=null;marks=mouth=null;faceState='notFound';clearHistory();attach();drawThumb();seek(0);detect(false);
  }
  window.addEventListener('glyph-camera-ended',frozen);
  function projectBlob(){
    const s=state();
    return P.save({...s,config:{...s.config,muted:M.muted},file:M.file,track:M.track,cut:!!mask,
      extras:additional,albumMarks:album?.photos.map(photo=>photo.glyphMarks)||null,
      snapshot:!s.sample&&!M.file?M.snapshot():null});
  }
  let savedTime=0,draftStatus='off',confirmErase=false;
  const drafts=GlyphDrafts.create(
    ()=>busy||!M.source||M.kind==='camera'?null:projectBlob(),
    (status,time)=>{
      draftStatus=status;
      if(time)savedTime=time;
      if(status==='cleared')savedTime=0;
      if(status==='error')toast(t('draftError'));
      showDraft();
    }
  );
  function showDraft(){
    $('draftLight').hidden=!drafts.enabled;
    $('autosave').checked=drafts.enabled;
    $('autosave').disabled=M.kind==='camera'||busy;
    $('recover').disabled=!savedTime;
    $('erase').disabled=!savedTime;
    $('erase').textContent=t(confirmErase?'eraseConfirm':'erase');
    $('draftStatus').textContent=M.kind==='camera'?t('draftCam'):draftStatus==='error'?t('draftError'):
      draftStatus==='pending'?t('draftPending'):savedTime?
      t('draftSaved')+' · '+new Date(savedTime).toLocaleString(document.documentElement.lang):t('draftEmpty');
  }
  function saveSoon(){
    if(!busy&&M.kind!=='camera'&&M.source)drafts.schedule();
  }
  $('backup').onclick=async()=>{
    confirmErase=false;showDraft();$('recovery').showModal();
    try{
      const data=await drafts.read();
      savedTime=Math.max(savedTime,data?.time||0);
      if(!data&&draftStatus!=='pending')savedTime=0;
    }catch{draftStatus='error'}
    showDraft();
  };
  $('autosave').onchange=e=>{confirmErase=false;drafts.enable(e.target.checked)};
  $('erase').onclick=async()=>{
    if(!confirmErase){confirmErase=true;showDraft();return}
    confirmErase=false;
    try{await drafts.clear()}catch{draftStatus='error';showDraft()}
  };
  $('recover').onclick=async()=>{
    drafts.enable(false);
    try{
      const data=await drafts.read();
      if(!data){savedTime=0;showDraft();return}
      $('recovery').close();await open('project',data.blob);
    }catch{draftStatus='error';showDraft()}
  };
  const stories=GlyphStories({
    config,defaults,demo,applyStyle,play,tab,
    current:()=>({files:M.kind==='photo'&&M.file?[M.file,...additional]:[],mode:album?config.albumMode:null}),
    onBuild:request=>open('album',null,request)
  });

  async function open(kind,file,request=null){
    const token=++sequence;
    const camera=kind==='camera',project=kind==='project';
    if(waiting)M.stopCamera();
    drafts.cancel();if(camera)drafts.enable(false);
    busy=true;waiting=camera;
    let committed=false;
    toast(camera?t('camWait'):'',90000);showMedia();
    try{
      const saved=project?await P.open(file,defaults):null;
      const loaded=saved?.font?await loadFont(saved.font):null;
      const files=request?.files||(saved?.extras.length?[saved.file,...saved.extras]:null);
      const photos=files?await stories.decode(files,saved?.albumMarks,()=>token===sequence,request?.progress):null;
      if(token!==sequence)return;
      if(camera)await M.webcam();
      else if(saved?.sample||kind==='sample')await M.demo(window.GLYPH_SAMPLE);
      else await M.open(files?.[0]||saved?.file||file);
      if(token!==sequence)return;
      toast('');setFraming(false);editScene=0;clearHistory();
      album=null;additional=[];
      if(saved||kind==='sample'){
        Object.assign(config,defaults,saved?.config||{});
        delete config.muted;
        config.duration=Math.round(config.duration);
        alpha=config.transparent;config.transparent=false;
        setFont(saved?.font||null,loaded);M.muted=!!saved?.config?.muted;
        await M.music(null);
      }else{
        if(!request?.preserveFrame)Object.assign(config,{rotate:0,zoom:1,panX:0,panY:0,cutout:false});
        if(M.duration)config.duration=Math.max(5,Math.min(60,Math.round(M.duration)));
      }
      if(token!==sequence)return;
      if(request){
        Object.assign(config,request.settings);
        if(request.audio==='mute')M.muted=true;
        if(request.audio==='musicbox'){
          await M.music(null);
          config.score='musicbox';config.scoreLevel=config.scoreLevel||.55;M.muted=false;
        }else if(request.audio==='upload'){
          await M.music(null);
          config.score='off';
        }
      }
      if(token!==sequence)return false;
      if(photos){
        additional=files.slice(1);
        album=createAlbum(photos,config);
      }else config.albumMode='slides';
      marks=album?null:saved?saved.marks:M.kind==='sample'?demo:null;
      mouth=M.kind==='sample'?[.737,.582]:null;
      faceState=marks?(mouth?'found':'manualDone'):'notFound';
      mask=null;drawThumb();attach();committed=true;
      if(kind!=='sample')play(true);
      else play(engine.playing);
      if(saved){
        if(saved.cut&&M.kind!=='video'){mask=await V.cutout(M.source,marks);attach(true)}
        if(saved.track)await music(saved.track,!!saved.config.muted);
        M.muted=!!saved.config.muted;
      }else if(request?.audio==='upload')await music(request.track);
      else if(kind!=='sample'&&!album)await detect(false);
      if(photos)tab('source',false);
      return true;
    }catch(e){
      if(token===sequence&&e.name!=='AbortError')toast(t(camera?'camError':project?'projectError':'invalid'));
    }finally{
      if(token===sequence){
        busy=waiting=false;refresh();
        if(committed)saveSoon();
      }
    }
  }
  $('camera').onclick=$('live').onclick=()=>{
    if(waiting){M.stopCamera();toast('');return}
    if(M.kind==='camera'){M.stopCamera();frozen();return}
    open('camera');
  };
  $('sample').onclick=()=>open('sample');
  $('upload').onclick=$('change').onclick=()=>$('file').click();
  $('file').onchange=e=>{
    const files=Array.from(e.target.files);e.target.value='';
    if(files.length>1)stories.select(files);
    else if(files.length===1)open('media',files[0]);
  };
  $('music').onclick=$('track').onclick=bindFile('audioFile',music);
  $('removeTrack').onclick=()=>music(null);
  $('mute').onchange=e=>{remember();M.muted=e.target.checked};
  $('importFont').onclick=bindFile('fontFile',importFont);
  $('open').onclick=bindFile('projectFile',file=>open('project',file));
  $('clearTitle').onclick=()=>change('title','');
  let line=0;
  function suggestion(){
    line=line%6+1;
    if(t('love'+line)===config.title)line=line%6+1;
    return t('love'+line);
  }
  $('nextLine').onclick=()=>{
    if(!M.source||busy)return;
    remember();config.title=suggestion();config.titleStyle='love';
    engine.redraw();refresh();
  };
  function applyStyle(style){
    if(!M.source||busy)return;
    remember();editScene=0;
    Object.assign(config,style);
    if(!font&&config.titleFont==='custom')config.titleFont='auto';
    if(album?.photos.length!==2)config.albumMode='slides';
    engine.layout();seek(0);refresh();
    const tile=$('strip').querySelector('[aria-pressed=true]');
    tile?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'smooth'});
  }
  $('romance').onclick=()=>{
    if(!M.source||busy)return;
    applyStyle({
      sequence:true,effect:'hearts',palette:'rose',effect2:'petals',palette2:'rose',
      effect3:'starlight',palette3:'iris',transition:'fade',cameraMove:'drift',
      title:config.title.trim()?config.title:suggestion(),titleStyle:'love'
    });
    tab('letters');
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)play(true);
  };
  $('remix').onclick=()=>{
    const choices=Object.keys(effects),style={};
    for(let i=0;i<(config.sequence?3:1);i++){
      const key=slotKey('effect',i);
      const pool=choices.filter(e=>e!==config[key]);
      const effect=pool[Math.floor(Math.random()*pool.length)];
      choices.splice(choices.indexOf(effect),1);
      style[key]=effect;style[slotKey('palette',i)]=effects[effect];
    }
    if(config.sequence)style.transition=['fade','wipe','cut'][Math.floor(Math.random()*3)];
    applyStyle(style);
  };
  $('savePreset').onclick=()=>{
    try{download(P.savePreset(config),'Glyph.preset.json')}
    catch{toast(t('presetError'))}
  };
  async function loadPreset(file){
    const token=sequence;
    if(busy||!M.source)return;
    try{
      const style=await P.readPreset(file);
      if(token!==sequence||busy)return;
      applyStyle(style);toast(t('presetDone'));
    }catch{toast(t('presetError'))}
  }
  $('openPreset').onclick=bindFile('presetFile',loadPreset);
  $('save').onclick=async()=>{
    if(!M.source||busy)return;
    $('save').disabled=true;
    try{
      const blob=await projectBlob();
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
    if(e.dataTransfer.files.length>1)stories.select(Array.from(e.dataTransfer.files));
    else if(/\.preset(\.json)?$/i.test(f.name))loadPreset(f);
    else if(/\.(glyph|json)$/i.test(f.name))open('project',f);
    else if(f.type.startsWith('audio/'))music(f);
    else if(/\.(otf|ttf|woff2?)$/i.test(f.name))importFont(f);
    else open('media',f);
  });
  document.addEventListener('keydown',e=>{
    if(document.querySelector('dialog[open]')||e.altKey||e.target.matches('input[type=text],select'))return;
    const cmd=e.ctrlKey||e.metaKey,k=e.code;
    if(e.repeat)return;
    if(k==='Escape'){
      menu(false);setFraming(false);closeDrawer();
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
      preview.renderAt(({burst:2.15,reveal:1.5,vortex:2.35,wire:1.4,globe:.85,irisScan:1.67,printScan:.66})[effect]||2.7);
      preview.destroy();
      await new Promise(resolve=>requestAnimationFrame(resolve));
    }
  }
  requestAnimationFrame(tick);
  open('sample').then(()=>{
    if(M.kind==='sample'){stories.sample(M.source);thumbnails(M.source)}
    document.fonts.ready.then(()=>engine.colorize());
  });
})();
