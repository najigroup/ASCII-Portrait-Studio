(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const all=s=>Array.from(document.querySelectorAll(s));
  const icons={
    globe:'<circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19M12 2.5c-5.3 5.2-5.3 13.8 0 19 5.3-5.2 5.3-13.8 0-19Z"/>',
    help:'<circle cx="12" cy="12" r="9.5"/><path d="M9.2 9a2.8 2.7 0 1 1 4.2 2.4c-.9.55-1.4 1-1.4 2.1M12 17v.1"/>',
    upload:'<path d="M12 15V3m-5 5 5-5 5 5M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
    download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
    face:'<path d="M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M8 9v1.5m8-1.5v1.5m-4-.5v3h-1m-2.5 2.3a5 5 0 0 0 7 0"/>',
    eye:'<path d="M2 12Q12 -3 22 12 12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    pause:'<g fill="currentColor" stroke="none"><rect x="5" y="4" width="5" height="16" rx="1.25"/><rect x="14" y="4" width="5" height="16" rx="1.25"/></g>',
    play:'<path fill="currentColor" d="M6.5 4 20 12 6.5 20Z"/>',
    replay:'<path d="M3.3 9A9 9 0 1 1 4 16M3 3.5V9h5.5"/>',
    sliders:'<circle cx="8" cy="7" r="2.6"/><path d="M3 7h2M11 7h10M3 17h10M19 17h2"/><circle cx="16" cy="17" r="2.6"/>',
    full:'<path d="M3 9V4a1 1 0 0 1 1-1h5M15 3h5a1 1 0 0 1 1 1v5m0 6v5a1 1 0 0 1-1 1h-5M9 21H4a1 1 0 0 1-1-1v-5"/>',
    exit:'<path d="M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6"/>',
    mouse:'<rect x="5.5" y="2" width="13" height="20" rx="6.5"/><path d="M12 6v4"/>',
    close:'<path d="m6 6 12 12M6 18 18 6"/>',chevron:'<path d="m6 9 6 6 6-6"/>',
    picture:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m4 19 5-5 3 3 5-6 4 4"/>',
    code:'<path d="m7 6-5 6 5 6m10-12 5 6-5 6m-3-15-4 18"/>',
    video:'<rect x="2" y="5" width="14" height="14" rx="3"/><path d="m16 10 6-4v12l-6-4"/>',
    lock:'<rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M7.5 10V7a4.5 4.5 0 0 1 9 0v3M12 14v3"/>',
    undo:'<path d="m8 4-5 5 5 5M3 9h11a6 6 0 1 1 0 12h-2"/>'
  };
  function icon(el,key){el.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[key]+'</svg>'}
  all('[data-i]').forEach(i=>icon(i,i.dataset.i));
  const strings={
    portrait:['پرترهٔ متحرک با حروف','Animated ASCII portrait'],
    switchLang:['English','دری'],help:['راهنمای استفاده','How to use Glyph'],
    upload:['انتخاب عکس','Choose photo'],export:['ذخیره','Export'],saveAs:['ذخیرهٔ پرتره','Export portrait'],
    play:['پخش','Play'],pause:['توقف','Pause'],replay:['پخش دوباره','Replay reveal'],
    toggle:['پخش یا توقف','Play or pause'],original:['عکس اصلی','Original'],compare:['دیدن عکس اصلی','View original photo'],
    align:['تنظیم چهره','Set face points'],toolbar:['ابزارها','Controls'],palette:['رنگ حروف','Color palette'],
    ember:['نارنجی','Ember'],pearl:['سفید','Pearl'],mint:['سبز','Mint'],sky:['آبی','Sky'],iris:['بنفش','Iris'],
    rose:['گلابی','Rose'],photo:['رنگ‌های خود عکس','Photo colors'],
    tune:['تنظیمات','Adjustments'],full:['تمام‌صفحه','Full screen'],exitFull:['خروج از تمام‌صفحه','Exit full screen'],
    hint:['ماوس را حرکت بده یا برای ساختن موج کلیک کن','Move your cursor to interact · Click for a ripple'],
    touch:['برای ساختن موج روی چهره بزن','Tap the portrait for a ripple'],
    paused:['برای ادامه دکمهٔ پخش را بزن','Press play to continue'],
    close:['بستن','Close'],chars:['نوع حروف','Characters'],detail:['جزئیات','Detail'],motion:['شدت حرکت','Motion'],
    contrast:['تضاد روشنی و تاریکی','Contrast'],speed:['سرعت','Speed'],glow:['درخشش','Glow'],
    particles:['حروف شناور','Floating letters'],gaze:['پلک زدن و حرکت چشم‌ها','Blink and follow cursor'],
    cutout:['حذف زمینهٔ سفید','Remove white backdrop'],reset:['تنظیمات اولیه','Reset controls'],sample:['بازگشت به نمونه','Load sample'],
    png:['عکس PNG','Still image · PNG'],video:['ویدیوی ۶ ثانیه‌ای','6-second video'],
    videoHelp:['تا پایان ساخت ویدیو صفحه را باز نگه دار.','Keep this tab open while the clip is created.'],
    noVideo:['مرورگر ضبط ویدیو را پشتیبانی نمی‌کند.','Recording is unavailable in this browser.'],
    html:['پرترهٔ تعاملی HTML','Interactive portrait · HTML'],
    htmlHelp:['این فایل یک نسخه از عکس اصلی را هم دارد.','Works offline. Includes a copy of the original photo.'],
    guide:['یک عکس از نزدیک انتخاب کن یا آن را روی صفحه بینداز. برای فعال شدن پلک زدن، در «تنظیم چهره» هر دو چشم و پایین چانه را مشخص کن.',
           'Choose a close-up photo or drop it on the canvas. Use Set face points to mark both eyes and the chin for blinking and gaze tracking.'],
    privacy:['عکس در مرورگرت پردازش می‌شود و به سرور فرستاده نمی‌شود.','Your photo is processed in this browser and stays on your device.'],
    undo:['برگشت','Undo'],apply:['تأیید','Apply'],cancel:['لغو','Cancel'],recording:['ساخت ویدیو','Creating video'],
    drop:['عکس را اینجا رها کن','Drop a photo here'],loaded:['برای حرکت چشم‌ها، «تنظیم چهره» را بزن.','Select Set face points to activate blinking and gaze.'],
    invalid:['این عکس باز نشد. یک فایل JPG، PNG یا WebP انتخاب کن.','Could not open this image. Try a JPG, PNG or WebP.'],
    step0:['۱ از ۳  ·  وسط چشمی را که سمت چپ صفحه است انتخاب کن.','1 of 3  ·  Select the center of the eye on the left of the screen.'],
    step1:['۲ از ۳  ·  وسط چشمی را که سمت راست صفحه است انتخاب کن.','2 of 3  ·  Select the eye on the right of the screen.'],
    step2:['۳ از ۳  ·  پایین‌ترین نقطهٔ چانه را انتخاب کن.','3 of 3  ·  Select the bottom of the chin.'],
    step3:['جای هر سه نقطه را بررسی کن و تأیید را بزن.','Check all three points, then press Apply.'],
    eyeError:['چشم دوم باید در سمت راست چشم اول باشد.','Select the eye to the right of the first one.'],
    chinError:['پایین چانه را در زیر چشم‌ها مشخص کن.','The chin should be below both eyes.'],
    active:['پلک زدن و دنبال کردن ماوس فعال شد.','Blinking and gaze tracking are on.'],
    failed:['ذخیره نشد. دوباره امتحان کن یا گزینهٔ دیگری را انتخاب کن.','Export failed. Try another format.'],
    canceled:['ضبط لغو شد.','Recording canceled.'],again:['برای حرکت دادن چشم‌ها پخش را بزن.','Press play to see the eyes move.']
  };
  let language=0;
  try{language=localStorage.getItem('glyph-language')==='en'?1:0}catch{}
  const t=k=>strings[k][language];
  const defaults={palette:'ember',chars:'classic',detail:116,contrast:1,motion:1,speed:1,glow:.75,particles:true,gaze:true,cutout:true};
  const config={...defaults};
  const demo=[[.618,.389],[.806,.368],[.764,.73]];
  let photo=null,marks=demo,sample=true,job=null,request=0,timer;
  const engine=createPortrait($('portrait'),config,(x,y)=>{
    $('size').textContent=x+' × '+y;
  });
  const ranges=[['detail',58,165,1],['contrast',.65,1.75,.05],['speed',.25,2,.05],['motion',0,2,.05],['glow',0,1,.05]];
  function label(button,key){
    button.setAttribute('aria-label',t(key));
    if(button.tagName==='BUTTON')button.title=t(key);
  }
  function toast(key,ms=3300){
    clearTimeout(timer);
    $('toast').hidden=!key;
    if(!key)return;
    $('toast').textContent=t(key);
    timer=setTimeout(()=>$('toast').hidden=true,ms);
  }
  function setLang(){
    document.documentElement.lang=language?'en':'fa-AF';
    $('lang').lastElementChild.textContent=t('switchLang')==='English'?'EN':'دری';
    all('.localized').forEach(el=>el.dir=language?'ltr':'rtl');
    all('[data-t]').forEach(el=>el.textContent=t(el.dataset.t));
    all('[data-label]').forEach(el=>label(el,el.dataset.label));
    $('keys').replaceChildren();
    for(const [text,key] of [['toggle','Space'],['replay','R'],['align','C'],['png','S'],['full','F'],['original','D']]){
      const row=document.createElement('div');row.className='row';
      row.innerHTML='<span>'+t(text)+'</span><kbd>'+key+'</kbd>';$('keys').append(row);
    }
    $('calPhoto').alt=$('photoView').alt=t('original');
    $('video').disabled=!GlyphCapture.supported()&&!GlyphCinema.supported();
    if($('video').disabled)$('video').querySelector('small').textContent=t('noVideo');
    syncPlay();toast(null);
  }
  function syncPlay(){
    const playing=engine.playing,key=playing?'pause':'play';
    label($('play'),key);icon($('play').firstElementChild,key);
    $('status').textContent=playing?'LIVE':'PAUSED';
    document.body.classList.toggle('paused',!playing);
    document.querySelector('.hint span').textContent=t(!playing?'paused':matchMedia('(pointer:coarse)').matches?'touch':'hint');
  }
  function toggle(){engine.play(!engine.playing);syncPlay()}
  function replay(){engine.replay();syncPlay()}
  function swatches(){
    all('[data-color]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.color===config.palette)));
  }
  all('[data-color]').forEach(b=>b.onclick=()=>{
    config.palette=b.dataset.color;engine.colorize();swatches();
  });
  function updateRange(key){
    const range=$(key);
    range.style.setProperty('--fill',100*(range.value-range.min)/(range.max-range.min)+'%');
    range.closest('label').querySelector('output').textContent=key==='detail'?range.value:
      key==='speed'?config[key].toFixed(2)+'×':Math.round(config[key]*100)+'%';
  }
  let relayout;
  for(const [key,min,max,step] of ranges){
    const row=document.createElement('label');
    row.htmlFor=key;
    row.innerHTML='<span class="row"><span data-t="'+key+'"></span><output dir="ltr"></output></span>';
    const range=Object.assign(document.createElement('input'),{type:'range',min,max,step,id:key});
    row.append(range);$('ranges').append(row);
    range.oninput=()=>{
      config[key]=Number(range.value);updateRange(key);
      if(key==='detail'||key==='contrast'){
        clearTimeout(relayout);relayout=setTimeout(engine.layout,38);
      }else engine.redraw();
    };
  }
  $('chars').onchange=()=>{config.chars=$('chars').value;engine.colorize()};
  for(const key of ['gaze','particles','cutout'])$(key).onchange=()=>{
    config[key]=$(key).checked;
    if(key==='cutout')engine.layout();else engine.redraw();
  };
  function syncPanel(){
    for(const [key] of ranges){$(key).value=config[key];updateRange(key)}
    for(const key of ['gaze','particles','cutout'])$(key).checked=config[key];
    $('chars').value=config.chars;
    $('gazeRow').hidden=!marks;
    $('sample').hidden=$('cutoutRow').hidden=sample;
    swatches();syncPlay();
  }
  $('reset').onclick=()=>{Object.assign(config,defaults);syncPanel();engine.layout()};
  function closeMenus(){
    $('saveMenu').hidden=$('settings').hidden=true;
    for(const id of ['tune','export'])$(id).setAttribute('aria-expanded','false');
  }
  for(const [button,panel] of [['tune','settings'],['export','saveMenu']]){
    $(button).onclick=()=>{
      const open=$(panel).hidden;closeMenus();toast(null);
      if(open){
        $('imageSize').textContent=$('portrait').width+' × '+$('portrait').height+' px';
        $(button).setAttribute('aria-expanded','true');$(panel).hidden=false;
      }
    };
  }
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('aside,#export,#tune'))closeMenus();
  });
  function modal(id){
    closeMenus();toast(null);$(id).showModal();
  }
  all('.close').forEach(button=>button.onclick=()=>{
    const dialog=button.closest('dialog');if(dialog)dialog.close();else closeMenus();
  });
  all('dialog').forEach(dialog=>dialog.addEventListener('click',e=>{
    const b=dialog.getBoundingClientRect();
    if(e.target===dialog && (e.clientX<b.left||e.clientY<b.top||e.clientX>b.right||e.clientY>b.bottom))dialog.close();
  }));
  $('helpMobile').onclick=$('help').onclick=()=>modal('guide');
  $('lang').onclick=()=>{
    language=1-language;setLang();
    try{localStorage.setItem('glyph-language',language?'en':'fa')}catch{}
  };
  $('play').onclick=toggle;$('replay').onclick=replay;
  $('compare').onclick=()=>{if(photo)modal('originalView')};
  $('photoView').onclick=()=>$('originalView').close();

  // No network access is needed for either the built-in portrait or a local photo.
  async function load(file=null){
    if(job)return;
    const seq=++request;
    if(file && (!/^image\/(png|jpe?g|webp|bmp|avif)$/i.test(file.type) && !(!file.type && /\.(png|jpe?g|webp|bmp|avif)$/i.test(file.name)))){
      toast('invalid');return;
    }
    const url=file?URL.createObjectURL(file):window.GLYPH_SAMPLE;
    const img=new Image();
    try{
      img.src=url;await img.decode();
      if(seq!==request||job){if(file)URL.revokeObjectURL(url);return}
      if(!img.naturalWidth||!img.naturalHeight)throw Error('Invalid image');
      if(photo&&!sample)URL.revokeObjectURL(photo.src);
      sample=!file;marks=sample?demo:null;photo=img;
      $('thumb').src=$('photoView').src=$('calPhoto').src=url;
      $('upload').disabled=false;
      config.gaze=true;
      engine.setImage(photo,marks,sample);
      syncPanel();closeMenus();
      toast(file?'loaded':null,4700);
    }catch(error){
      if(file)URL.revokeObjectURL(url);
      if(seq===request)toast('invalid');
    }
  }
  $('upload').onclick=()=>$('file').click();
  $('file').onchange=e=>{
    const f=e.target.files[0];e.target.value='';if(f)load(f);
  };
  $('sample').onclick=()=>load();
  function allowDrop(){return !job&&!document.querySelector('dialog[open]')}
  window.addEventListener('dragover',e=>{
    e.preventDefault();
    $('drop').hidden=!allowDrop()||!Array.from(e.dataTransfer.types).includes('Files');
  });
  window.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').hidden=true});
  window.addEventListener('drop',e=>{
    e.preventDefault();$('drop').hidden=true;
    const f=e.dataTransfer.files[0];if(f&&allowDrop())load(f);
  });
  window.addEventListener('paste',e=>{
    const f=e.clipboardData?.files[0];if(f&&allowDrop())load(f);
  });
  let points=[];
  function renderPoints(){
    $('step').textContent=t('step'+points.length);
    $('marks').replaceChildren();
    for(const [x,y] of points){
      const pin=document.createElement('b');
      pin.style.left=x*100+'%';pin.style.top=y*100+'%';
      $('marks').append(pin);
    }
    $('undo').disabled=!points.length;
    $('apply').disabled=points.length!==3;
  }
  $('calibrate').onclick=()=>{
    if(!photo)return;
    points=[];renderPoints();modal('setup');
  };
  $('mapping').onclick=e=>{
    const {left,top,width,height}=$('calPhoto').getBoundingClientRect();
    const x=(e.clientX-left)/width,y=(e.clientY-top)/height;
    if(!(x>=0&&x<=1&&y>=0&&y<=1)||points.length>=3)return;
    if(points.length===1 && x<points[0][0]+.018){
      $('step').textContent=t('eyeError');return;
    }
    if(points.length===2 && y<=Math.max(points[0][1],points[1][1])+.015){
      $('step').textContent=t('chinError');return;
    }
    points.push([x,y]);renderPoints();
  };
  $('undo').onclick=()=>{points.pop();renderPoints()};
  $('apply').onclick=()=>{
    if(points.length!==3)return;
    marks=points;config.gaze=true;engine.setMarks(marks);
    $('setup').close();syncPanel();toast(engine.playing?'active':'again');
  };

  function focusView(enabled){
    closeMenus();document.body.classList.toggle('clean',enabled);
    $('exitFull').hidden=!enabled;
  }
  async function full(){
    if(document.body.classList.contains('clean')){
      focusView(false);
      if(document.fullscreenElement)try{await document.exitFullscreen()}catch{}
    }else{
      focusView(true);
      try{await document.documentElement.requestFullscreen?.()}catch{}
    }
  }
  document.addEventListener('fullscreenchange',()=>focusView(!!document.fullscreenElement));
  $('full').onclick=$('exitFull').onclick=full;

  function download(blob,ext){
    if(!blob){toast('failed');return}
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);link.download='Glyph-Portrait.'+ext;
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),60000);
  }
  $('png').onclick=()=>{
    closeMenus();
    if(photo)$('portrait').toBlob(blob=>download(blob,'png'),'image/png');
  };
  $('html').onclick=()=>{
    closeMenus();
    if(photo)try{download(portablePortrait(photo,config,marks,sample),'html')}catch{toast('failed')}
  };
  $('video').onclick=async()=>{
    closeMenus();toast(null);
    if(!photo||job)return;
    const wasPlaying=engine.playing;
    engine.play(false);
    document.body.classList.add('recording');
    $('record').hidden=false;
    const bar=$('record').querySelector('progress');bar.value=0;
    try{
      let result;
      const progress=k=>bar.value=k;
      if(GlyphCinema.supported()){
        const surface=document.createElement('canvas');
        const ratio=1600/Math.max(innerWidth,innerHeight);
        surface.width=Math.max(2,2*Math.round(innerWidth*ratio/2));
        surface.height=Math.max(2,2*Math.round(innerHeight*ratio/2));
        try{
          const cinema=createPortrait(surface,{...config},null,true);
          cinema.setImage(photo,marks,sample);
          job=GlyphCinema.record(surface,cinema.renderAt,progress);
          result=await job.promise;
        }catch(error){
          if(!GlyphCapture.supported())throw error;
        }finally{surface.width=surface.height=0}
      }
      if(result===undefined){
        engine.replay();
        job=GlyphCapture.record($('portrait'),progress);
        result=await job.promise;
      }
      if(result)download(result.blob,result.ext);else toast('canceled');
    }catch{toast('failed')}
    finally{
      $('record').hidden=true;document.body.classList.remove('recording');
      job=null;engine.play(wasPlaying);syncPlay();
    }
  };
  $('cancel').onclick=()=>job?.cancel();
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.repeat)return;
    if(job){if(e.code==='Escape')job.cancel();return}
    if(document.querySelector('dialog[open]')){
      if(e.code==='KeyD'&&$('originalView').open)$('originalView').close();
      return;
    }
    if(e.code==='Escape'){
      if(document.body.classList.contains('clean'))full();
      else closeMenus();
      return;
    }
    if(e.target.matches('input,select')||e.code==='Space'&&e.target.matches('button:focus-visible'))return;
    if(document.body.classList.contains('clean')&&!['Space','KeyF','KeyR','KeyS'].includes(e.code))return;
    const action={Space:toggle,KeyR:replay,KeyS:$('png').onclick,KeyC:$('calibrate').onclick,
      KeyD:$('compare').onclick,KeyF:full,KeyT:$('tune').onclick,Slash:$('help').onclick}[e.code];
    if(action){e.preventDefault();action()}
  });
  setLang();syncPanel();load();
})();
