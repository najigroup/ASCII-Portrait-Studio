// Export from an independent renderer so the preview stays at the chosen frame.
window.createExportPanel = editor => {
  'use strict';
  const {state,play,engine}=editor;
  const {$,t,download,toast}=GlyphUI;
  const M=GlyphMedia, output=$('output'), record=$('record');
  let session=null;
  function dimensions(c){
    const [x,y]=c.aspect.split(':').map(Number);
    const unit=c.resolution/Math.min(x,y);
    const width=2*Math.round(x*unit/2),height=2*Math.round(y*unit/2);
    return c.format==='gif'?GlyphExport.gifSize(width,height,c.fps,c.duration):{width,height,fps:c.fps};
  }
  function refresh(){
    const c=state().config,f=c.format;
    const clip=['mp4','webm','gif'].includes(f);
    const video=clip&&f!=='gif', sound=!M.muted&&M.hasAudio;
    const {width,height,fps}=dimensions(c);
    $('dimensions').hidden=f==='html'||f==='txt';
    $('videoOptions').hidden=!clip;
    $('fpsRow').hidden=!video;
    $('alphaRow').hidden=f!=='png';
    $('formatName').textContent=f.toUpperCase();
    const available=!clip||GlyphExport.supported(f);
    $('render').disabled=!available;
    const info=[f.toUpperCase()];
    if(!$('dimensions').hidden)info.push(width+' × '+height);
    if(clip)info.push(fps+' fps',c.duration+' s');
    $('outputInfo').textContent=info.join('  ·  ');
    $('formatHint').textContent=!available?t('formatError'):video?
      t(sound?'soundOn':'silent')+' · '+t('codecHint'):t(f==='html'&&state().source?.photos?'storyWarning':f+'Hint');
  }
  function open(){
    if(!M.source||session)return;
    refresh();output.showModal();
  }
  function progress(fraction){
    record.querySelector('progress').value=fraction;
    $('progressValue').textContent=Math.round(fraction*100)+'%';
  }
  function cancel(){
    if(session){session.cancelled=true;session.job?.cancel()}
  }
  function png(canvas){
    return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('PNG unavailable')),'image/png'));
  }
  async function render(override){
    if(session||!M.source)return;
    const active=session={cancelled:false,job:null};
    const {config,marks,font,source,sample}=state();
    const f=override||config.format, animated=['mp4','webm','gif'].includes(f);
    const c={...config,format:f,transparent:f==='png'&&config.transparent};
    const wasPlaying=engine.playing,time=engine.time;
    const {width,height,fps}=dimensions(c);
    let prep,offline,blob,error;
    play(false);
    if(output.open)output.close();
    progress(0);record.showModal();
    try{
      await new Promise(resolve=>setTimeout(resolve,30));
      if(f==='html'){
        blob=await GlyphProject.viewer(source,c,marks,sample,font);
      }else{
        const canvas=Object.assign(document.createElement('canvas'),{width,height});
        if(animated&&['video','camera'].includes(M.kind))prep=await M.prepareExport();
        if(active.cancelled)return;
        offline=createPortrait(canvas,c,null,true);
        const frameSource=source.photos?createAlbum(source.photos,c):prep?.source||source;
        offline.setImage(frameSource,marks,sample);
        if(animated){
          const renderAt=async seconds=>{
            if(prep)await prep.seek(seconds);
            c.beat=M.beat(seconds);
            offline.renderAt(seconds);
          };
          active.job=GlyphExport.record(canvas,renderAt,{
            format:f,fps,duration:c.duration,loop:c.loop,audioBuffer:M.muted||f==='gif'?null:M.audioBuffer
          },progress);
          const result=await active.job.promise;
          if(!result)active.cancelled=true;
          else blob=result.blob;
        }else{
          offline.renderAt(time);
          if(f==='png')blob=await png(canvas);
          else if(f==='txt')blob=new Blob([offline.toText()],{type:'text/plain;charset=utf-8'});
          else if(f==='svg')blob=new Blob([offline.toSVG()],{type:'image/svg+xml;charset=utf-8'});
        }
      }
      if(!active.cancelled&&blob?.size)download(blob,'Glyph-'+(source.photos?c.albumMode:c.sequence?'sequence':c.effect)+'.'+f);
      else if(!active.cancelled)error='failed';
    }catch(e){
      error=e.code==='AUDIO'?'soundError':animated?'formatError':'failed';
    }finally{
      prep?.dispose();offline?.destroy();
      session=null;record.close();play(wasPlaying);
      if(active.cancelled)toast(t('canceled'));
      else if(error)toast(t(error));
    }
  }
  $('export').onclick=open;
  $('render').onclick=()=>render();
  $('cancel').onclick=cancel;
  record.oncancel=e=>{e.preventDefault();cancel()};
  return {open,refresh,render};
};
