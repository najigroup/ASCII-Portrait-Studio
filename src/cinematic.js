// Frame-by-frame movies. Wall-clock rendering speed never changes the frame rate.
window.GlyphCinema = (() => {
  'use strict';
  const audioRate = 48000;
  const bytes = (...nums) => new Uint8Array(nums);
  const u16 = (...v) => new Uint8Array(v.flatMap(n => [n >>> 8, n]));
  const u32 = (...v) => new Uint8Array(v.flatMap(n => [n >>> 24, n >>> 16, n >>> 8, n]));
  const pad = n => new Uint8Array(n);
  const error = (code, message) => Object.assign(new Error(message), {code});

  function plan(width, height, fps) {
    // Limit both macroblocks per picture and macroblocks per second for AVC.
    const blocks = Math.ceil(width / 16) * Math.ceil(height / 16);
    const level = [[8192,245760,'28'], [8704,522240,'2a'], [22080,589824,'32'],
      [36864,983040,'33'], [36864,2073600,'34']].find(([a,b]) => blocks <= a && blocks * fps <= b);
    if (!level) throw error('UNSUPPORTED', 'Frame dimensions exceed the encoder limits.');
    return {avc:'avc1.42E0'+level[2], bitrate:Math.round(Math.max(3200000,
      Math.min(48000000,width*height*4.5*Math.pow(fps/30,.72))))};
  }

  // ISO BMFF with length-prefixed H.264 and an optional AAC-LC or Opus track. Use
  // a timescale divisible by all output frame rates and store metadata first.
  function mp4({width, height, fps, duration}, video, audio) {
    const box = (name, ...parts) => {
      const body = new Blob(parts);
      return new Blob([u32(body.size+8), name, body]);
    };
    const full = (name, flags, ...parts) => box(name, u32(flags), ...parts);
    const matrix = u32(65536,0,0,0,65536,0,0,0,0x40000000);
    const ticks = Math.round(duration * audioRate);
    const clock = n => u32(0,0,audioRate,n);
    const file = box('ftyp','isom',u32(512),'isomiso2avc1mp41',audio?.opus?'iso8':'');
    const movie = full('mvhd',0,clock(ticks),u32(65536),u16(256),pad(10),matrix,pad(24),u32(audio?3:2));
    const data = box('dinf',full('dref',0,u32(1),full('url ',1)));
    function sampleEntry(track) {
      if (track===video)
        return box('avc1',pad(6),u16(1),pad(16),u16(width,height),u32(72<<16,72<<16,0),
          u16(1),pad(32),u16(24,65535),box('avcC',track.config));
      if(track.opus){
        // dOps is big-endian and uses version zero. Mapping family 0
        // covers the one- and two-channel streams emitted below.
        const config=box('dOps',bytes(0,track.channels),u16(track.skip),u32(audioRate),u16(0),bytes(0));
        return box('Opus',pad(6),u16(1),pad(8),u16(track.channels,16,0,0),u32(audioRate<<16),config);
      }
      const desc = (kind,...parts) => {
        const payload = new Blob(parts);
        if (payload.size>=128) throw error('AUDIO','Unexpected AAC descriptor.');
        return new Blob([bytes(kind,payload.size),payload]);
      };
      const decoder = desc(4,bytes(0x40,0x15,0,0x60,0),u32(256000,track.bitrate),desc(5,track.config));
      const esds = full('esds',0,desc(3,u16(2),bytes(0),decoder,desc(6,bytes(2))));
      return box('mp4a',pad(6),u16(1),pad(8),u16(track.channels,16,0,0),u32(audioRate<<16),esds);
    }
    function makeTrack(track, offset) {
      const sound=track===audio, count=track.samples.length;
      const unit=sound ? track.step : audioRate/fps;
      const tkhd=full('tkhd',7,u32(0,0,sound?2:1,0,ticks),pad(12),u16(sound?256:0,0),
        matrix,u32(sound?0:width<<16,sound?0:height<<16));
      const media=full('mdhd',0,clock(count*unit),u16(0x55c4,0));
      const handler=full('hdlr',0,u32(0),sound?'soun':'vide',pad(12),sound?'SoundHandler\0':'VideoHandler\0');
      const table=box('stbl',
        full('stsd',0,u32(1),sampleEntry(track)),
        full('stts',0,u32(1,count,unit)),
        sound?pad(0):full('stss',0,u32(track.keys.length,...track.keys)),
        full('stsc',0,u32(1,1,count,1)),
        full('stsz',0,u32(0,count,...track.samples.map(s=>s.size))),
        full('stco',0,u32(1,offset)),
        // Seek with 80ms of Opus pre-roll (four 20ms packets).
        track.opus?full('sgpd',0x01000000,'roll',u32(2,1),u16(-4)):pad(0),
        track.opus?full('sbgp',0,'roll',u32(1,count,1)):pad(0));
      const info=box('minf',sound?full('smhd',0,pad(4)):full('vmhd',1,pad(8)),data,table);
      const trim=sound?box('edts',full('elst',0,u32(1,ticks,track.skip),u16(1,0))):pad(0);
      return box('trak',tkhd,trim,box('mdia',media,handler,info));
    }
    const frames=new Blob(video.samples);
    const header = pos => box('moov',movie,makeTrack(video,pos),audio?makeTrack(audio,pos+frames.size):pad(0));
    const moov=header(file.size+header(0).size+8);
    return new Blob([file,moov,box('mdat',frames,...(audio?.samples||[]))],{type:'video/mp4'});
  }

  // WebM uses timecodes in milliseconds. Cues make seeking work in local players.
  function webm({width,height,fps,duration},video,audio) {
    const integer=(n,length=Math.max(1,Math.ceil(Math.log2(n+1)/8)))=>{
      const value=pad(length);
      for(let i=length-1;i>=0;i--){value[i]=n%256;n=Math.floor(n/256)}
      return value;
    };
    const decimal=n=>{const b=pad(8);new DataView(b.buffer).setFloat64(0,n);return b};
    const element=(id,...parts)=>{
      const body=new Blob(parts.map(p=>typeof p==='number'?integer(p):p));
      const n=Math.max(1,Math.ceil(Math.log2(body.size+2)/7));
      const length=integer(body.size,n);length[0]|=1<<(8-n);
      return new Blob([integer(id),length,body]);
    };
    const ebml=element(0x1a45dfa3,element(0x4286,1),element(0x42f7,1),element(0x42f2,4),
      element(0x42f3,8),element(0x4282,'webm'),element(0x4287,4),element(0x4285,2));
    const info=element(0x1549a966,element(0x2ad7b1,1000000),element(0x4d80,'Glyph'),
      element(0x5741,'Glyph'),element(0x4489,decimal(duration*1000)));
    const tracks=[element(0xae,element(0xd7,1),element(0x73c5,1),element(0x83,1),
      element(0x86,video.codec==='vp8'?'V_VP8':'V_VP9'),element(0x23e383,Math.round(1e9/fps)),
      element(0xe0,element(0xb0,width),element(0xba,height)))];
    if(audio)tracks.push(element(0xae,element(0xd7,2),element(0x73c5,2),element(0x83,2),
      element(0x86,'A_OPUS'),element(0x63a2,audio.config),
      element(0x56aa,Math.round(audio.skip*1e9/audioRate)),element(0x56bb,80000000),
      element(0xe1,element(0xb5,decimal(audioRate)),element(0x9f,audio.channels))));
    const ids=element(0x1654ae6b,...tracks);
    const seek=(id,pos)=>element(0x4dbb,element(0x53ab,integer(id)),element(0x53ac,integer(pos,4)));
    function index(start,end) {
      return element(0x114d9b74,seek(0x1549a966,start),seek(0x1654ae6b,start+info.size),seek(0x1c53bb6b,end));
    }
    const first=index(0,0).size;
    let pos=first+info.size+ids.size;
    const cues=[],clusters=[], packets=[];
    const keyframes=new Set(video.keys);
    video.samples.forEach((payload,i)=>packets.push({
      payload,t:Math.round(i*1000/fps),track:1,key:keyframes.has(i+1)}));
    audio?.samples.forEach((payload,i)=>packets.push({payload,t:i*20,track:2,key:true}));
    packets.sort((a,b)=>a.t-b.t||a.track-b.track);
    let cluster=[], start=0;
    function flush(){
      if(!cluster.length)return;
      const block=element(0x1f43b675,element(0xe7,start),...cluster);
      cues.push(element(0xbb,element(0xb3,start),element(0xb7,element(0xf7,1),element(0xf1,pos))));
      pos+=block.size;clusters.push(block);cluster=[];
    }
    for(const p of packets) {
      if(p.track===1&&p.key){flush();start=p.t}
      const tail=p.track===2?Math.round((p.t+20-duration*1000)*1e6-audio.skip*1e9/audioRate):0;
      const header=[bytes(128+p.track),u16(p.t-start)];
      if(tail>0){
        cluster.push(element(0xa0,element(0xa1,...header,bytes(0),p.payload),element(0x75a2,integer(tail,8))));
      }else cluster.push(element(0xa3,...header,bytes(p.key?128:0),p.payload));
    }
    flush();
    const segment=element(0x18538067,index(first,pos),info,ids,...clusters,element(0x1c53bb6b,...cues));
    return new Blob([ebml,segment],{type:'video/webm'});
  }

  const supported = () => typeof window.VideoEncoder==='function' && typeof window.VideoFrame==='function'
    && typeof VideoEncoder.isConfigSupported==='function';
  const delay = () => new Promise(resolve=>setTimeout(resolve,0));
  async function configure(encoder,options,code) {
    for(const option of options){
      try {if((await encoder.isConfigSupported(option)).supported)return option}catch{}
    }
    throw error(code,'The selected encoding profile is unavailable.');
  }
  function sample(chunk) {
    const data=pad(chunk.byteLength);chunk.copyTo(data);
    return new Blob([data]);
  }

  // Encode the selected soundtrack separately. Fixed 48 kHz packets remain in
  // sync with offline video, even if rendering takes longer than playback.
  async function soundtrack(buffer,format,duration,job) {
    if(typeof window.AudioEncoder!=='function'||typeof window.AudioData!=='function')
      throw error('AUDIO','No offline audio encoder.');
    const channels=Math.min(2,buffer.numberOfChannels), bitrate=channels*80000;
    if(!channels||!buffer.length||!buffer.sampleRate) throw error('AUDIO','Empty soundtrack.');
    // Some browsers encode H.264 and Opus but have no AAC encoder. Keep
    // exact frame timestamps in this case, even on a slow rendering device.
    const base={sampleRate:audioRate,numberOfChannels:channels,bitrate};
    const options=[{...base,codec:'opus',opus:{frameDuration:20000}}];
    if(format==='mp4')options.unshift({...base,codec:'mp4a.40.2',aac:{format:'aac'}});
    const config=await configure(AudioEncoder,options,'AUDIO');
    const aac=config.codec==='mp4a.40.2';
    job.check();
    const pcm=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));
    const total=Math.round(audioRate*duration), step=aac?1024:960;
    const track={channels,bitrate,samples:[],skip:0,step,opus:!aac};
    let failed;
    const encoder=new AudioEncoder({
      error:e=>{failed=e},
      output(chunk,metadata) {
        try {
          const asc=metadata?.decoderConfig?.description;
          if(asc&&!track.config)track.config=new Uint8Array(asc).slice();
          if(!track.samples.length)track.skip=Math.max(0,Math.round(-chunk.timestamp*audioRate/1e6));
          if(!chunk.byteLength)throw error('AUDIO','Empty audio packet.');
          track.samples.push(sample(chunk));
        }catch(e){ failed=e }
      }
    });
    try {
      encoder.configure(config);
      const ratio=buffer.sampleRate/audioRate;
      for(let offset=0;offset<total;offset+=step) {
        const start=performance.now();
        while(encoder.encodeQueueSize>=20&&!failed) {
          if(performance.now()-start>30000)throw error('TIMEOUT','The audio encoder stopped responding.');
          job.check();await delay();
        }
        if(failed)throw failed;
        job.check();
        const data=new Float32Array(step*channels);
        for(let i=0;i<step&&offset+i<total;i++) {
          const p=((offset+i)*ratio)%buffer.length;
          const ip=Math.floor(p), next=(ip+1)%buffer.length;
          for(let c=0;c<channels;c++) {
            const a=pcm[c][ip], b=pcm[c][next];
            data[c*step+i]=a+(b-a)*(p-ip);
          }
        }
        const frame=new AudioData({format:'f32-planar',sampleRate:audioRate,
          numberOfChannels:channels,numberOfFrames:step,
          timestamp:Math.round(offset*1e6/audioRate),data});
        try{encoder.encode(frame)}finally{frame.close()}
        if(offset%(step*32)===0)job.progress(.04*offset/total);
      }
      await job.wait(encoder.flush());
      if(failed)throw failed;
      if(aac){
        if(!track.config?.length)track.config=bytes(0x11,0x80|(channels<<3));
      }else{
        const head=track.config;
        if(!head||head.length<19||String.fromCharCode(...head.slice(0,8))!=='OpusHead') {
          const skip=track.skip||312;
          track.config=bytes(79,112,117,115,72,101,97,100,1,channels,skip&255,skip>>8,128,187,0,0,0,0,0);
        }
        track.skip=track.config[10]+track.config[11]*256;
      }
      if(track.samples.length<Math.ceil(total/step))throw error('AUDIO','Missing audio packets.');
      track.samples.length=Math.min(track.samples.length,Math.ceil((total+track.skip)/step));
      track.skip=Math.min(track.skip,Math.max(0,track.samples.length*step-total));
      return track;
    }finally{if(encoder.state!=='closed')encoder.close()}
  }

  async function encode(canvas,renderAt,options,job){
    const {width,height}=canvas, {format,fps,duration,audioBuffer}=options;
    const count=Math.round(duration*fps), avc=format==='mp4';
    const {avc:codec,bitrate}=plan(width,height,fps);
    const base={width,height,framerate:fps,bitrate,latencyMode:'quality'};
    const profiles=avc?[{...base,codec,avc:{format:'avc'}}]:
      [{...base,codec:'vp8'},{...base,codec:'vp09.00.51.08'}];
    const config=await configure(VideoEncoder,profiles,'UNSUPPORTED');
    let audio=null, failure;
    if(audioBuffer){
      try{audio=await soundtrack(audioBuffer,format,duration,job)}
      catch(e){job.check();throw error('AUDIO',e.message)}
    }
    job.check();
    const track={config:null,samples:[],keys:[],codec:config.codec};
    const timestamp=i=>Math.round(i*1e6/fps);
    const encoder=new VideoEncoder({
      error:e=>{failure=e},
      output(chunk,metadata){
        if(failure)return;
        try{
          const desc=metadata?.decoderConfig?.description;
          if(avc&&desc){
            const value=new Uint8Array(desc);
            if(track.config&&(value.length!==track.config.length||value.some((b,i)=>track.config[i]!==b)))
              throw error('ENCODER','The video configuration changed.');
            track.config=value.slice();
          }
          if(!chunk.byteLength||Math.abs(chunk.timestamp-timestamp(track.samples.length))>1)
            throw error('ENCODER','Frame lost or reordered.');
          track.samples.push(sample(chunk));
          if(chunk.type==='key')track.keys.push(track.samples.length);
        }catch(e){failure=e}
      }
    });
    try{
      encoder.configure(config);
      let yielded=performance.now();
      const lead=audio ? .04 : 0;
      for(let i=0;i<count;i++){
        const start=performance.now();
        while(encoder.encodeQueueSize>=4&&!failure) {
          if(performance.now()-start>30000)throw error('TIMEOUT','The video encoder stopped responding.');
          job.check();await delay();
        }
        if(failure)throw failure;
        job.check();
        await renderAt(i/fps);
        job.check();
        const frame=new VideoFrame(canvas,{timestamp:timestamp(i),duration:timestamp(i+1)-timestamp(i),alpha:'discard'});
        try{encoder.encode(frame,{keyFrame:i%(2*fps)===0})}
        finally{frame.close()}
        job.progress(lead+(1-lead)*(i+1)/(count+1));
        if(performance.now()-yielded>=14){await delay();yielded=performance.now()}
      }
      await job.wait(encoder.flush());
      job.check();
      if(failure)throw failure;
      if((avc&&track.config?.[0]!==1)||track.samples.length!==count||track.keys[0]!==1)
        throw error('ENCODER','Incomplete movie.');
      const blob=(avc?mp4:webm)({width,height,fps,duration},track,audio);
      job.progress(1);
      return {blob,ext:format};
    }finally{if(encoder.state!=='closed')encoder.close()}
  }
  return {supported,encode,plan};
})();
