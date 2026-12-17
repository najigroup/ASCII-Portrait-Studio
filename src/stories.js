// Modal album editor and starting points for single portraits. Only keep photo
// URLs while this dialog is open. No original filename enters generated HTML.
window.GlyphStories = editor => {
  'use strict';
  const {config, defaults, demo, current, onBuild, applyStyle, play, tab}=editor;
  const {$, t, icon, pressed, toast, effects} = GlyphUI;
  const panel=$('builder'), gallery=$('collection');
  let mode='slides', entries=[], pendingSong=null, running=false, originalTitle='', editingMode=null;
  const imageFile=file=>file?.size>0&&(/^image\/(png|jpe?g|gif|webp|bmp|avif|apng)$/i.test(file.type)||
    (!file.type&&/\.(png|jpe?g|gif|webp|bmp|avif)$/i.test(file.name)));
  const action=(parent,key,graphic,handler)=>{
    const button=document.createElement('button'), i=document.createElement('i');
    button.title=t(key);button.setAttribute('aria-label',t(key));
    button.onclick=handler;i.dataset.i=graphic;icon(i,graphic);
    button.append(i);parent.append(button);
    return button;
  };
  function update(){
    const pair=mode==='couple',count=entries.length;
    pressed($('couple'),pair);pressed($('slides'),!pair);
    $('buildHint').textContent=t(pair?'coupleHelp':'slidesHelp');
    $('imageCount').textContent=count+' / '+(pair?2:12);
    $('addPhotos').disabled=count>=(pair?2:12);
    $('startOver').disabled=!count;
    $('makeStory').disabled=running||count<2||(pair&&count!==2);
    $('pictures').classList.toggle('pair',pair&&count<=2);
    $('storySong').hidden=$('storyAudio').value!=='upload';
    $('storySong').lastElementChild.textContent=pendingSong?.name||t('addTrack');
    $('storyStatus').textContent=pair&&count>2?t('invalidAlbum'):'';
  }
  function clear(){
    for(const entry of entries)URL.revokeObjectURL(entry.url);
    entries=[];$('pictures').replaceChildren();
  }
  function reorder(i,delta){
    const from=entries[i];
    if(delta===0){
      URL.revokeObjectURL(from.url);entries.splice(i,1);
    }else{
      entries.splice(i,1);entries.splice(i+delta,0,from);
    }
    renderList();
  }
  function renderList(){
    const root=$('pictures');root.replaceChildren();
    entries.forEach(({url,file},i)=>{
      const tile=document.createElement('div'),image=new Image(),bar=document.createElement('div');
      image.src=url;image.alt=file.name;image.draggable=false;
      const number=document.createElement('b');number.textContent=String(i+1).padStart(2,'0');
      action(bar,'earlier','left',()=>reorder(i,-1)).disabled=!i;
      action(bar,'later','right',()=>reorder(i,1)).disabled=i===entries.length-1;
      action(bar,'removePhoto','close',()=>reorder(i,0));
      tile.append(image,number,bar);root.append(tile);
    });
    update();
  }
  function add(files){
    if(!files.every(imageFile)||entries.length+files.length>(mode==='couple'?2:12)){
      $('storyStatus').textContent=t('invalidAlbum');return;
    }
    for(const file of files)entries.push({file,url:URL.createObjectURL(file)});
    renderList();
  }
  function open(request,files){
    const previous=current();
    mode=request||previous.mode||'slides';
    const same=!files&&previous.files.length>1&&mode===previous.mode;
    editingMode=same?mode:null;
    clear();pendingSong=null;
    originalTitle=config.title;
    $('storyText').value=config.title||(!same&&mode==='couple'?t('pairWish'):'');
    $('storyBlend').value=same?config.transition:'fade';
    $('storySeconds').value=same?config.duration:Math.min(60,Math.max(12,(files?.length||previous.files.length)*3));
    $('storyAudio').value='keep';
    panel.showModal();
    renderList();
    add(files||(mode==='couple'&&previous.files.length>2?[]:previous.files));
  }
  function setMode(value){
    const field=$('storyText');
    if(!originalTitle&&(!field.value||field.value===t('pairWish')))field.value=value==='couple'?t('pairWish'):'';
    mode=value;update();
  }
  $('photoStory').onclick=$('editPhotos').onclick=()=>open();
  $('couple').onclick=()=>setMode('couple');
  $('slides').onclick=()=>setMode('slides');
  $('addPhotos').onclick=()=>$('pickPhotos').click();
  $('pickPhotos').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';add(files)};
  $('startOver').onclick=()=>{clear();update()};
  $('storyAudio').onchange=()=>{
    update();if(!pendingSong&&$('storyAudio').value==='upload')$('pickSong').click();
  };
  $('storySong').onclick=()=>$('pickSong').click();
  $('pickSong').onchange=e=>{pendingSong=e.target.files[0]||null;e.target.value='';update()};
  panel.oncancel=e=>{if(running)e.preventDefault()};
  panel.onclose=()=>{clear();pendingSong=null};
  panel.ondrop=e=>{
    e.preventDefault();e.stopPropagation();
    if(!running)add(Array.from(e.dataTransfer.files));
  };
  $('makeStory').onclick=async()=>{
    if(running)return;
    const duration=$('storySeconds').valueAsNumber, audio=$('storyAudio').value;
    if(!Number.isInteger(duration)||duration<5||duration>60){$('storyStatus').textContent=t('badTime');return}
    if(audio==='upload'&&!pendingSong){$('pickSong').click();return}
    const settings={duration,albumMode:mode,transition:$('storyBlend').value,title:$('storyText').value};
    const preserveFrame=editingMode===mode;
    if(!preserveFrame&&mode==='couple')Object.assign(settings,{
      sequence:true,effect:'hearts',palette:'rose',effect2:'petals',palette2:'rose',
      effect3:'starlight',palette3:'iris',titleStyle:'love',cameraMove:'still'
    });
    else if(!preserveFrame)Object.assign(settings,{sequence:false,effect:'parallax',palette:'pearl',cameraMove:'still'});
    const files=entries.map(e=>e.file);
    running=true;panel.setAttribute('aria-busy','true');
    const buttons=Array.from(panel.querySelectorAll('button,input,select')).filter(el=>!el.disabled);
    buttons.forEach(el=>el.disabled=true);
    try{
      const progress=n=>{$('storyStatus').textContent=t('busyAlbum')+' '+n+' / '+files.length};
      progress(0);
      if(await onBuild({files,settings,audio,track:pendingSong,progress,preserveFrame}))panel.close();
      else $('storyStatus').textContent=t('invalid');
    }finally{
      running=false;panel.removeAttribute('aria-busy');buttons.forEach(el=>el.disabled=false);
    }
  };

  // Decode sequentially and retain bounded, orientation-corrected copies.
  async function decode(files,positions,valid,progress){
    if(files.length<2||files.length>12||!files.every(imageFile))throw new Error('Invalid album');
    const photos=[];
    for(const file of files){
      if(!valid())throw new Error('Superseded album');
      const img=new Image(),url=URL.createObjectURL(file);
      try{
        img.src=url;await img.decode();
        const scale=Math.min(1,1440/Math.max(img.naturalWidth,img.naturalHeight));
        const source=document.createElement('canvas');
        source.width=Math.max(1,Math.round(img.naturalWidth*scale));
        source.height=Math.max(1,Math.round(img.naturalHeight*scale));
        const g=source.getContext('2d',{willReadFrequently:true});
        g.imageSmoothingQuality='high';g.drawImage(img,0,0,source.width,source.height);
        let marks=positions?.[photos.length];
        if(marks===undefined){
          try{marks=(await GlyphVision.detect(source))?.marks}catch{/* Center framing is available. */}
        }
        source.glyphMarks=marks||null;photos.push(source);
        progress?.(photos.length);
        await new Promise(resolve=>setTimeout(resolve,0));
      }finally{URL.revokeObjectURL(url)}
    }
    return photos;
  }

  const templates=[
    ['couple','hearts'],['slides','parallax'],
    ['hackerStory','globe','irisScan','printScan','type','still'],
    ['birthdayStory','embers','burst','starlight','pulse','still','wish'],
    ['anniversaryStory','petals','hearts','starlight','love','drift','anniversaryWish'],
    ['cinemaStory','reveal','classic','echo','rise','dolly'],
    ['starsStory','starlight','orbit','vortex','fade','drift'],
    ['signalStory','wire','hologram','signal','type','dolly']
  ];
  const cards=templates.map(([name,first,second,third,titleStyle,cameraMove,note])=>{
    const button=document.createElement('button'),canvas=document.createElement('canvas');
    const title=document.createElement('strong'),meta=document.createElement('small');
    title.dataset.t=name;
    meta.dataset.t=second?'story':name==='couple'?'twoPhotos':'manyPhotos';
    title.textContent=t(name);meta.textContent=t(meta.dataset.t);
    canvas.width=336;canvas.height=190;
    button.append(canvas,title,meta);$('galleryGrid').append(button);
    button.onclick=()=>{
      gallery.close();
      if(!second){open(name);return}
      const title=config.title.trim()?config.title:note?t(note):'';
      applyStyle({effect:first,palette:effects[first],effect2:second,palette2:effects[second],
        effect3:third,palette3:effects[third],sequence:true,transition:'fade',titleStyle,title,cameraMove});
      if(title)tab('letters');else tab('look',false);
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)play(true);
    };
    return {canvas,first};
  });
  let rendered=0,sample=null,rendering=false;
  async function renderCards(){
    if(!sample||rendering)return;
    rendering=true;
    try{
      while(gallery.open&&rendered<cards.length){
        const {canvas,first}=cards[rendered++];
        const cfg={...defaults,effect:first,palette:effects[first],detail:64};
        const preview=createPortrait(canvas,cfg,null,true);
        try{
          preview.setImage(sample,demo,true);
          preview.renderAt(({burst:2.1,reveal:1.55,globe:.85})[first]||2.65);
        }finally{preview.destroy()}
        await new Promise(resolve=>requestAnimationFrame(resolve));
      }
    }finally{rendering=false}
  }
  $('gallery').onclick=()=>{gallery.showModal();renderCards()};
  return {decode,select:files=>open('slides',files),sample:image=>{sample=image;renderCards()}};
};
