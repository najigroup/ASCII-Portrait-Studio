// Export coordinator. Prefer exact frame timestamps. Real-time capture is
// reserved for browsers that cannot encode the selected tracks offline.
window.GlyphExport = (() => {
  'use strict';
  const fail=(code,message)=>Object.assign(new Error(message),{code});
  const codecs = (type, sound, avc='avc1.42E028') => {
    if(typeof window.MediaRecorder?.isTypeSupported!=='function' ||
       typeof window.HTMLCanvasElement?.prototype?.captureStream!=='function')return [];
    const candidates=type==='mp4'
      ? (sound?[avc+',mp4a.40.2','avc1,mp4a.40.2',avc+',opus','avc1,opus']:[avc,'avc1',''])
      : (sound?['vp8,opus','vp9,opus']:['vp8','vp9','']);
    return candidates.map(c=>'video/'+type+(c?';codecs='+c:'')).filter(m=>MediaRecorder.isTypeSupported(m));
  };
  function supported(type) {
    if(type==='gif')return typeof window.GlyphGIF?.encode==='function';
    return ['mp4','webm'].includes(type) &&
      (window.GlyphCinema?.supported()===true||codecs(type,false).length>0);
  }

  async function realtime(canvas,renderAt,options,job){
    const {audioBuffer,format,fps,duration}=options;
    const {avc,bitrate}=GlyphCinema.plan(canvas.width,canvas.height,fps);
    const types=codecs(format,!!audioBuffer,avc);
    const unsupported=code=>fail(code,'The selected video or audio format is unavailable.');
    if(!types.length)throw unsupported(audioBuffer?'AUDIO':'UNSUPPORTED');
    let stream,recorder,audio,source,timer,raf,stopped=false;
    const chunks=[];
    try{
      job.check();
      stream=canvas.captureStream(fps);
      if(audioBuffer){
        try{
          const Context=window.AudioContext||window.webkitAudioContext;
          audio=new Context();
          const dest=audio.createMediaStreamDestination();
          source=audio.createBufferSource();
          source.buffer=audioBuffer;
          source.loop=true;
          source.connect(dest);
          const track=dest.stream.getAudioTracks()[0];
          if(!track||track.readyState==='ended')throw unsupported('AUDIO');
          stream.addTrack(track);
          await job.wait(audio.resume(),5000);
          if(audio.state!=='running')throw unsupported('AUDIO');
        }catch(e){job.check();throw unsupported('AUDIO')}
      }
      await renderAt(0);
      job.check();
      const elapsedMs=duration*1000;
      const result=new Promise((resolve,reject)=>{
        function stop() {
          if(stopped)return;
          stopped=true;
          cancelAnimationFrame(raf);
          try{recorder.stop()}
          catch(e){reject(e)}
        }
        for(const mimeType of types){
          try{
            recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:bitrate,
              ...(audioBuffer?{audioBitsPerSecond:160000}:{})});
            recorder.ondataavailable=ev=>{if(ev.data.size)chunks.push(ev.data)};
            recorder.onerror=()=>reject(unsupported(audioBuffer?'AUDIO':'ENCODER'));
            recorder.onstop=()=>{
              if(!chunks.length||!stopped)return reject(fail('ENCODER','Incomplete recording.'));
              const type=(chunks[0].type||recorder.mimeType).split(';')[0];
              if(type!=='video/'+format)return reject(unsupported('UNSUPPORTED'));
              resolve({blob:new Blob(chunks,{type}),ext:format});
            };
            recorder.start(1000);
            break;
          }catch{recorder=null}
        }
        if(!recorder)return reject(unsupported(audioBuffer?'AUDIO':'UNSUPPORTED'));
        source?.start();
        const started=performance.now();
        let last=-1;
        async function draw(){
          if(stopped)return;
          try{
            job.check();
            const t=(performance.now()-started)/1000;
            if(t>=duration)return stop();
            const idx=Math.floor(t*fps);
            if(idx!==last){
              last=idx;
              await renderAt(idx/fps);
              if(stopped)return;
              job.progress(t/duration);
            }
            raf=requestAnimationFrame(draw);
          }catch(e){reject(e)}
        }
        timer=setTimeout(stop,elapsedMs);
        draw();
      });
      const movie=await job.wait(result,elapsedMs+12000);
      job.progress(1);
      return movie;
    }finally{
      stopped=true;clearTimeout(timer);cancelAnimationFrame(raf);
      if(recorder){
        recorder.onstop=recorder.onerror=recorder.ondataavailable=null;
        if(recorder.state!=='inactive')try{recorder.stop()}catch{}
      }
      try{source?.stop();source?.disconnect()}catch{}
      stream?.getTracks().forEach(t=>t.stop());
      if(audio)audio.close().catch(()=>{});
    }
  }

  function record(canvas,renderAt,options,onProgress=()=>{}){
    const controller=new AbortController(), signal=controller.signal;
    let mode='offline';
    const cancel=()=>controller.abort();
    const hidden=()=>{if(document.hidden)cancel()};
    const job={
      check(){if(signal.aborted)throw fail('CANCELLED','Canceled')},
      progress(fraction){if(!signal.aborted)onProgress(Math.max(0,Math.min(1,fraction)),mode)},
      wait(work,ms=45000){
        return new Promise((resolve,reject)=>{
          const finish=(fn,value)=>{
            clearTimeout(timer);
            signal.removeEventListener('abort',abort);
            fn(value);
          };
          const abort=()=>finish(reject,fail('CANCELLED','Canceled'));
          const timer=setTimeout(()=>finish(reject,fail('TIMEOUT','Media operation timed out.')),ms);
          signal.addEventListener('abort',abort,{once:true});
          Promise.resolve(work).then(value=>finish(resolve,value),err=>finish(reject,err));
          if(signal.aborted)abort();
        });
      }
    };
    async function render(t){
      job.check();
      try{await job.wait(renderAt(t))}
      catch(e){
        job.check();
        if(e.code==='TIMEOUT')throw e;
        throw fail('RENDER',e.message||'Frame could not be rendered.');
      }
      job.check();
    }
    const promise=(async()=>{
      document.addEventListener('visibilitychange',hidden);
      try{
        const {format,fps,duration,audioBuffer}=options;
        const {width:w,height:h}=canvas;
        if(!['mp4','webm','gif'].includes(format)||!Number.isInteger(duration)||duration<5||duration>60||
           !(format==='gif'?[10,12,15,20,24,30,60]:[24,30,60]).includes(fps)||
           !w||!h||Math.max(w,h)>3840||w*h>3840*2160||(format!=='gif'&&((w|h)&1)))
          throw fail('OPTIONS','Invalid export parameters.');
        if(!supported(format))throw fail('UNSUPPORTED','This browser cannot export this format.');
        hidden();job.check();
        job.progress(0);
        if(format==='gif')return await GlyphGIF.encode(canvas,render,options,job);
        if(GlyphCinema.supported()){
          try{return await GlyphCinema.encode(canvas,render,options,job)}
          catch(e){
            job.check();
            if(['RENDER','TIMEOUT','OPTIONS'].includes(e.code))throw e;
            if(!codecs(format,!!audioBuffer,GlyphCinema.plan(w,h,fps).avc).length)
              throw fail(e.code==='AUDIO'?'AUDIO':'UNSUPPORTED',e.message);
          }
        }
        mode='realtime';
        job.progress(0);
        return await realtime(canvas,render,options,job);
      }catch(e){
        if(signal.aborted)return null;
        if(typeof e.code==='string')throw e;
        throw fail('ENCODER',e.message||'Export failed.');
      }finally{document.removeEventListener('visibilitychange',hidden)}
    })();
    return {promise,cancel};
  }
  return {supported,record,gifSize:(...args)=>GlyphGIF.size(...args)};
})();
