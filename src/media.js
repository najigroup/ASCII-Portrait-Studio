// Local photos, video, camera and soundtrack playback. URLs belong to a single
// load or export and are revoked when that operation releases its media.
window.GlyphMedia = (() => {
  'use strict';
  let active = null, loading = null, song = null, choosing = null;
  let context = null, player = null, playing = false, muted = false, offset = 0, origin = null;
  const now = () => performance.now() / 1000;
  const position = () => offset + (origin === null ? 0 : now() - origin);
  const seconds = value => Number.isFinite(value) ? Math.max(0, value) : 0;
  const duration = el => seconds(el?.duration);
  const abort = () => new DOMException('Media operation canceled', 'AbortError');
  const stopTracks = stream => stream?.getTracks().forEach(track => track.stop());
  const videoElement = () => Object.assign(document.createElement('video'), {
    muted: true, playsInline: true, loop: true, preload: 'auto'
  });

  // Permission prompts and audio decoders do not accept AbortSignal. Release
  // any camera stream granted after an operation was canceled or timed out.
  async function bounded(work, signal, ms, discard) {
    let timer, cancel;
    const stopped = new Promise((_, reject) => {
      cancel = () => reject(abort());
      timer = setTimeout(() => reject(new Error('Media timed out')), ms);
      signal.addEventListener('abort', cancel);
      if (signal.aborted) cancel();
    });
    try { return await Promise.race([work, stopped]); }
    catch (error) {
      if (discard) work.then(discard, () => {});
      throw error;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
    }
  }

  // Attach handlers before changing a URL or the playback position. A replacement
  // aborts a pending load, including its event listeners and timeout.
  function until(el, event, start, signal, ms = 15000) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(abort());
      const timer = setTimeout(() => finish(new Error('Media timed out')), ms);
      function finish(error) {
        clearTimeout(timer);
        el.removeEventListener(event, ready);
        el.removeEventListener('error', failed);
        signal?.removeEventListener('abort', canceled);
        if (error) reject(error);
        else resolve();
      }
      const ready = () => finish();
      const failed = () => finish(new Error('Cannot decode media'));
      const canceled = () => finish(abort());
      el.addEventListener(event, ready);
      el.addEventListener('error', failed);
      signal?.addEventListener('abort', canceled);
      try { start()?.catch?.(finish); } catch (error) { finish(error); }
    });
  }

  function release(item) {
    if (!item) return;
    item.controller.abort();
    item.seekRequest?.abort();
    if (item.kind === 'camera' || item.kind === 'video') {
      item.source.pause();
      item.source.srcObject = null;
      item.source.removeAttribute('src');
      item.source.load();
    }
    stopTracks(item.stream);
    if (item.url) URL.revokeObjectURL(item.url);
  }

  function raster(source) {
    const w = source.videoWidth || source.naturalWidth || source.width;
    const h = source.videoHeight || source.naturalHeight || source.height;
    if (!w || !h) throw new Error('No frame available');
    const scale = Math.min(1, 2200 / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const g = canvas.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  // A low-frequency envelope plus short transients. Analyze once so preview
  // and frame-by-frame encoding sample exactly the same part of a track.
  function envelope(buffer) {
    const channels = Array.from({length: Math.min(buffer.numberOfChannels, 2)},
      (_, index) => buffer.getChannelData(index));
    const step = Math.max(1, Math.round(buffer.sampleRate / 60));
    const levels = new Float32Array(Math.ceil(buffer.length / step));
    const alpha = 1 - Math.exp(-2 * Math.PI * 180 / buffer.sampleRate);
    let peak = 0.003, previous = 0, low = 0, decay = 0;
    for (let frame = 0; frame < levels.length; frame++) {
      const first = frame * step, last = Math.min(first + step, buffer.length);
      let energy = 0;
      for (let i = first; i < last; i++) {
        const a = channels[0][i], b = channels[1]?.[i] ?? a;
        low += alpha * ((a + b) * 0.5 - low);
        energy += (a*a + b*b) * 0.14 + low*low * 0.72;
      }
      const rms = Math.sqrt(energy / (last - first));
      decay = Math.max(decay * 0.84, rms + 1.6 * Math.max(0, rms - previous));
      previous = rms;
      peak = Math.max(peak, decay);
      levels[frame] = decay;
    }
    for (let i = 0; i < levels.length; i++) levels[i] = Math.sqrt(levels[i] / peak);
    return levels;
  }

  function beat(time = position()) {
    const audio = song || active?.sound;
    if (!audio?.levels.length || !audio.buffer.duration) return 0;
    const phase = (seconds(time) % audio.buffer.duration) / audio.buffer.duration;
    const index = phase * audio.levels.length, i = Math.floor(index);
    const next = audio.levels[(i + 1) % audio.levels.length];
    return audio.levels[i] + (next - audio.levels[i]) * (index - i);
  }

  async function decode(file, signal, decoder) {
    const bytes = await bounded(file.arrayBuffer(), signal, 30000);
    if (signal.aborted) throw abort();
    const buffer = await bounded(decoder.decodeAudioData(bytes), signal, 30000);
    if (signal.aborted) throw abort();
    if (!buffer?.length || !buffer.numberOfChannels) throw new Error('Empty soundtrack');
    return {file, buffer, levels: envelope(buffer)};
  }

  function stopSong() {
    if (!player) return;
    try { player.stop(); } catch {}
    player.disconnect();
    player = null;
  }

  function startSong() {
    if (!song || muted || origin === null || player) return;
    if (context.state === 'suspended') context.resume().catch(() => {});
    player = context.createBufferSource();
    player.buffer = song.buffer;
    player.loop = true;
    player.connect(context.destination);
    player.start(0, position() % song.buffer.duration);
  }

  function sync() {
    const run = playing && !document.hidden;
    if (!run && origin !== null) {
      offset = position();
      origin = null;
    }
    if (run && origin === null) origin = now();
    if (!run || muted) stopSong();
    else startSong();
    if (active?.kind !== 'video' && active?.kind !== 'camera') return;
    const video = active.source;
    video.muted = muted || !!song || active.kind === 'camera';
    if (!run) return video.pause();
    // If audible autoplay is blocked, still show the moving portrait.
    video.play().catch(error => {
      if (error.name === 'NotAllowedError' && active?.source === video && origin !== null) {
        video.muted = true;
        video.play().catch(() => {});
      }
    });
  }

  // Some browsers require a fresh user gesture after asynchronous decoding.
  function unlock() {
    if (muted || origin === null) return;
    if (song && context?.state === 'suspended') {
      context.resume().then(() => { stopSong(); startSong(); }).catch(() => {});
    }
    if (!song && active?.kind === 'video' && active.source.muted) sync();
  }
  document.addEventListener('pointerdown', unlock);
  document.addEventListener('keydown', unlock);

  async function music(file) {
    choosing?.abort();
    const request = choosing = new AbortController();
    try {
      let next = null;
      if (file) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) throw new Error('Web Audio unavailable');
        context ||= new Audio();
        if (context.state === 'suspended') context.resume().catch(() => {});
        next = await decode(file, request.signal, context);
      }
      if (request.signal.aborted) throw abort();
      stopSong();
      song = next;
      sync();
      return song?.buffer || active?.sound?.buffer || null;
    } finally {
      if (choosing === request) choosing = null;
    }
  }

  function stopCamera() {
    if (loading?.kind === 'camera') loading.controller.abort();
    if (active?.kind !== 'camera') return active?.source || null;
    const old = active;
    let frame;
    try { frame = raster(old.source); } catch { frame = old.firstFrame; }
    active = {kind: 'photo', source: frame, controller: new AbortController()};
    release(old);
    return frame;
  }

  function cameraEnded() {
    if (active?.kind !== 'camera') return;
    stopCamera();
    window.dispatchEvent(new CustomEvent('glyph-camera-ended'));
  }

  async function connectCamera(item) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera unavailable');
    const {source, controller} = item;
    const request = navigator.mediaDevices.getUserMedia({video: true, audio: false});
    const stream = await bounded(request, controller.signal, 90000, stopTracks);
    if (controller.signal.aborted || document.hidden) {
      stopTracks(stream);
      throw abort();
    }
    item.stream = stream;
    await until(source, 'loadeddata', () => {
      source.srcObject = stream;
      return source.play();
    }, controller.signal);
    if (!stream.active) throw new Error('Camera disconnected');
    item.firstFrame = raster(source);
    for (const track of stream.getVideoTracks()) {
      track.addEventListener('ended', () => {
        if (active === item) cameraEnded();
      }, {once: true, signal: controller.signal});
    }
  }

  function fileVideo(item) {
    item.url = URL.createObjectURL(item.file);
    return until(item.source, 'loadeddata', () => {
      item.source.src = item.url;
    }, item.controller.signal);
  }

  async function load(kind, file = null, sample = null) {
    loading?.controller.abort();
    const video = kind === 'camera' || kind === 'video';
    const item = loading = {kind, file, controller: new AbortController(),
      source: video ? videoElement() : new Image()};
    const {source, controller} = item;
    try {
      if (kind === 'camera') await connectCamera(item);
      else if (kind === 'video') {
        await fileVideo(item);
        if (!source.videoWidth || !source.videoHeight) throw new Error('Missing video track');
        // A browser may play a container it cannot decode in Web Audio.
        // Leave large clips on the native video path to avoid huge PCM copies.
        if (window.OfflineAudioContext && file.size <= 96*1024*1024 &&
            duration(source) && duration(source) <= 240) {
          try {
            const decoder = new OfflineAudioContext(2, 1, 48000);
            item.sound = await decode(file, controller.signal, decoder);
          } catch { /* Silent video or unsupported soundtrack. */ }
        }
      } else {
        if (file) item.url = URL.createObjectURL(file);
        await until(source, 'load', () => { source.src = item.url || sample; }, controller.signal);
        if (!source.naturalWidth || !source.naturalHeight) throw new Error('Empty image');
      }
      if (controller.signal.aborted) throw abort();
      const old = active;
      active = item;
      release(old);
      offset = 0;
      origin = null;
      stopSong();
      sync();
      return source;
    } finally {
      if (active !== item) release(item);
      if (loading === item) loading = null;
    }
  }

  async function open(file) {
    if (!file?.size) throw new Error('Empty file');
    const mime = file.type || '', name = file.name || '';
    if (/^video\//i.test(mime) || /\.(mp4|mov|webm|ogv|m4v|mkv)$/i.test(name))
      return load('video', file);
    if (/^image\/(png|jpe?g|gif|webp|bmp|avif|apng)$/i.test(mime) ||
        (!mime && /\.(png|jpe?g|gif|webp|bmp|avif|apng)$/i.test(name)))
      return load('photo', file);
    throw new Error('Unsupported media type');
  }

  async function demo(src) {
    if (!/^data:image\/(png|jpeg|webp|avif);base64,/i.test(src))
      throw new Error('An embedded sample is required');
    return load('sample', null, src);
  }

  async function seekVideo(item, time) {
    const video = item.source, length = duration(video);
    if (!length) return;
    item.seekRequest?.abort();
    const request = item.seekRequest = new AbortController();
    const target = seconds(time) % length;
    if (!video.seeking && Math.abs(video.currentTime - target) < 0.00001) return;
    await until(video, 'seeked', () => { video.currentTime = target; }, request.signal, 10000);
  }

  async function seek(time) {
    offset = seconds(time);
    if (origin !== null) origin = now();
    stopSong();
    startSong();
    if (active?.kind === 'video') {
      try { await seekVideo(active, time); }
      catch (error) { if (error.name !== 'AbortError') throw error; }
    }
  }

  // Use a separate decoder for export. Seeking through 60 seconds of footage
  // must not change the preview position or require audible playback.
  async function prepareExport() {
    const input = active;
    if (!input) throw new Error('Missing source');
    if (input.kind !== 'video' && input.kind !== 'camera')
      return {source: input.source, seek: async () => {}, dispose() {}};
    const source = videoElement(), controller = new AbortController();
    const session = {kind: input.kind, file: input.file, source, controller};
    const dispose = () => release(session);
    try {
      if (input.kind === 'video') {
        await fileVideo(session);
        return {source, seek: time => seekVideo(session, time), dispose};
      }
      // Share the camera track without requesting access again. Only the
      // preview owns the stream, so disposing this element keeps it live.
      await until(source, 'loadeddata', () => {
        source.srcObject = input.stream;
        return source.play();
      }, controller.signal);
      let start = null, last = 0;
      return {source, dispose, async seek(time) {
        if (start === null || time < last) start = now() - time;
        last = time;
        const ms = (start + time - now()) * 1000;
        if (ms > 0) await new Promise(resolve => setTimeout(resolve, ms));
        if (controller.signal.aborted || !input.stream.active) throw abort();
      }};
    } catch (error) {
      dispose();
      throw error;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (loading?.kind === 'camera') loading.controller.abort();
      cameraEnded();
    }
    sync();
  });
  window.addEventListener('pagehide', event => {
    loading?.controller.abort();
    choosing?.abort();
    cameraEnded();
    if (!event.persisted) {
      release(active);
      active = null;
      stopSong();
      context?.close().catch(() => {});
    }
  });

  return Object.freeze({
    open, demo, webcam: () => load('camera'), stopCamera, music, beat, seek, prepareExport,
    snapshot: () => raster(active.source),
    play(yes) { playing = !!yes; sync(); },
    get muted() { return muted; },
    set muted(value) {
      if (muted === !!value) return;
      muted = !!value;
      sync();
    },
    get source() { return active?.source || null; },
    get kind() { return active?.kind || null; },
    get duration() { return active?.kind === 'video' ? duration(active.source) : 0; },
    get videoAudioAvailable() { return !!active?.sound?.buffer; },
    get audioBuffer() { return song?.buffer || active?.sound?.buffer || null; },
    get file() { return active?.file || null; },
    get track() { return song?.file || null; }
  });
})();
