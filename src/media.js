// Local photos, video, camera and soundtrack playback. URLs belong to a single
// load or export and are revoked when that operation releases its media.
window.GlyphMedia = (() => {
  'use strict';
  let active = null, loading = null, song = null, choosing = null;
  let context = null, player = null, playing = false, muted = false, offset = 0, origin = null;
  let scoreTrack = null, scoreLevel = 0, mixed = null;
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

  function levelAt(audio, time) {
    if (!audio?.levels.length || !audio.buffer.duration) return 0;
    const phase = (seconds(time) % audio.buffer.duration) / audio.buffer.duration;
    const index = phase * audio.levels.length, i = Math.floor(index);
    const next = audio.levels[(i + 1) % audio.levels.length];
    return audio.levels[i] + (next - audio.levels[i]) * (index - i);
  }

  function beat(time = position()) {
    return Math.max(levelAt(song || active?.sound, time), scoreLevel * levelAt(scoreTrack, time));
  }

  // Render one deterministic mono loop. The editor and both video encoders
  // share this stem. At 24 kHz a full minute uses less than 6 MB.
  function compose(style, length, sequence) {
    const rate = 24000;
    const buffer = context.createBuffer(1, Math.round(rate * length), rate);
    const samples = buffer.getChannelData(0);
    let seed = 5381;
    const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
    const sine = Float32Array.from({length: 4096}, (_, i) => Math.sin(i * Math.PI / 2048));
    // Exponential decays, short attacks and smooth releases also let sweep
    // and key sounds overlap without discontinuities at either end.
    function note(at, span, frequency, volume, end = frequency, attack = .005, decay = 4) {
      const start = Math.round(at * rate), n = Math.round(span * rate);
      const rise = 1 / (attack * rate), fall = 1 / Math.min(n * .25, rate * .07);
      const change = (end - frequency) * 4096 / (n * rate);
      const fade = Math.exp(-decay / n);
      let step = frequency * 4096 / rate, phase = 0, last = 0;
      for (let i = 0; i < n && start + i < samples.length; i++) {
        let value;
        if (frequency) {
          value = sine[phase & 4095];
          phase += step;
          step += change;
        } else {
          const white = random() - .5;
          value = white - last;
          last = white;
        }
        samples[start + i] += volume * Math.min(1, i * rise, (n - i) * fall) * value;
        volume *= fade;
      }
    }
    const bars = Math.max(2, Math.round(length / 2));
    const bar = length / bars;
    // A lilting six-note pattern in D major. The first pitch is the bass.
    const harmony = [
      [50, 62, 69, 76, 78, 76, 73],
      [47, 59, 66, 74, 78, 74, 69],
      [43, 59, 67, 74, 81, 78, 74],
      [45, 61, 69, 76, 79, 76, 73]
    ];
    const chord = n => n === bars - 1 ? [45, 61, 69, 76, 78, 76, 74] : harmony[n % 4];
    const hz = key => 440 * 2 ** ((key - 69) / 12);
    function bell(at, key, gain) {
      // The short, slightly inharmonic overtones of a plucked steel tine
      // fade into a softer fundamental and a quiet reflection.
      const f = hz(key);
      note(at, 1.65, f, gain, f, .006, 4.5);
      note(at, .56, f * 2.003, gain * .26, f * 2.003, .003);
      note(at, .18, f * 4.17, gain * .095, f * 4.17, .002);
      note(at + .115, 1.35, f * .999, gain * .19, f, .025);
    }
    for (let n = 0; n < bars; n++) {
      const at = bar * n;
      if (style === 'musicbox') {
        const row = chord(n), root = hz(row[0]);
        note(at, bar, root, .096, root, .055, 2.1);
        note(at, bar, 2 * root, .038, 2.004 * root, .09, 2.6);
        const accents = [.102, .077, .088, .112, .068, .081];
        // Leave space for the last note to ring out before repeating.
        const step = n === bars - 1 ? bar / 7 : bar / 6;
        for (let i = 0; i < 6; i++) {
          bell(at + step * i + .007 * (i % 3), row[i + 1], accents[i]);
        }
      } else if (style === 'terminal') {
        note(at, 1.14, 86, .087, 55, .013, 3);
        for (let i = 0; i < 15; i++) {
          if (i && random() < .18) continue;
          const hit = at + bar * (.058 + i * .041 + random() * .02);
          const velocity = .46 + .54 * random();
          note(hit, .032, 0, .14 * velocity, 0, .001);
          note(hit, .055, 670 + 290 * random(), .12 * velocity, 270, .001);
          note(hit + .039, .026, 1840, .035 * velocity, 1480, .002);
        }
        note(at + bar * .704, .14, 740, .043);
        note(at + bar * .766, .34, 988, .057);
      } else if (style === 'radar') {
        note(at, bar, 55, .072, 55.8, .14, 1.4);
        for (let echo = 0; echo < 4; echo++) {
          const start = at + bar * .14 + echo * .138, gain = .14 * .40 ** echo;
          note(start, .76, 659.25, gain, 649, .009);
          note(start, .29, 1318.5, gain * .24, 1305);
        }
        note(at + bar * .57, bar * .39, 195, .039, 932, .19, 1.6);
        note(at + bar * .68, .34, 98, .16, 43);
      } else {
        // A low pulse, slow detuned fifths and a syncopated arpeggio.
        const root = [55, 43.6535, 65.4064, 48.9994][n % 4];
        note(at, bar * 1.08, root, .12, root, .045, .93);
        note(at, bar * 1.06, root * 3, .052, root * 3.012, .22, .9);
        note(at, bar, root * 4.005, .04, root * 3.995, .3, 1.1);
        for (const pulse of [0, .375, .50, .75]) {
          note(at + bar * pulse, .26, 117, .15, 34, .006, 3.4);
        }
        const tones = [220, 329.628, 440, 523.251, 659.255, 440, 392, 329.628];
        tones.forEach((f, index) => {
          const start = at + bar * index / 8;
          note(start, .53, f, .060, f, .012);
          note(start + bar * .19, .41, f * 1.002, .018);
        });
      }
    }
    if (sequence) {
      for (const part of [1, 2]) {
        const cut = length * part / 3;
        if (style === 'musicbox') {
          const row = chord(Math.floor(bars * part / 3));
          bell(cut, row[2] + 12, .048);
          bell(cut + .09, row[3] + 12, .038);
          continue;
        }
        note(cut - .32, .345, 214, .081, 1109, .285, .4);
        note(cut - .20, .217, 0, .028, 0, .18, .2);
        note(cut, .44, 112, .21, 41, .008);
      }
    }
    if (style !== 'musicbox') {
      const finish = length - .91;
      note(finish, .73, 440, .079);
      note(finish + .105, .78, 659.255, .079);
      note(finish + .205, .66, 880, .054);
    }
    let peak = .001;
    for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
    const normal = .34 / peak;
    for (let i = 0; i < samples.length; i++) {
      const ease = Math.min(1, i / (rate * .008), (samples.length - 1 - i) / (rate * .048));
      samples[i] *= normal * ease;
    }
    return {buffer, levels: envelope(buffer), style, length, sequence};
  }

  // Reserve enough headroom for the generated sound without modifying
  // an imported file. Live gain changes do not regenerate the score.
  const musicGain = () => 1 - .35 * scoreLevel;
  function setLevels() {
    if (!player) return;
    for (const {gain, generated} of player) {
      if (gain) gain.gain.setTargetAtTime(generated ? scoreLevel : musicGain(), context.currentTime, .01);
    }
  }

  function score(style, length, level, sequence = false) {
    if (style === 'off' || level === 0) {
      if (scoreTrack) {
        stopSong();
        scoreTrack = mixed = null;
        scoreLevel = 0;
        sync();
      }
      return true;
    }
    if (!['terminal', 'radar', 'synth', 'musicbox'].includes(style) || !Number.isInteger(length) ||
        length < 5 || length > 60 || !Number.isFinite(level) || level < 0 || level > 1) return false;
    try {
      if (scoreTrack?.style === style && scoreTrack.length === length && scoreTrack.sequence === sequence) {
        if (scoreLevel !== level) {
          scoreLevel = level;
          mixed = null;
          setLevels();
        }
        return true;
      }
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return false;
      context ||= new Audio();
      if (!context.createBuffer || !context.createGain || context.state === 'closed') return false;
      if (context.state === 'suspended') context.resume().catch(() => {});
      const next = compose(style, length, sequence);
      stopSong();
      scoreTrack = next;
      scoreLevel = level;
      mixed = null;
      sync();
      return true;
    } catch {
      score('off');
      return false;
    }
  }

  // Materialize the exact Web Audio mix only when an export needs PCM.
  function soundtrack() {
    const music = song?.buffer || active?.sound?.buffer || null;
    if (!scoreTrack) return music;
    if (mixed && mixed.music === music) return mixed.output;
    const stem = scoreTrack.buffer;
    if (!music && scoreLevel === 1) return stem;
    const rate = music ? Math.min(48000, Math.max(stem.sampleRate, music.sampleRate)) : stem.sampleRate;
    const count = Math.min(2, music?.numberOfChannels || 1);
    const output = context.createBuffer(count, rate * scoreTrack.length, rate);
    function blend(target, source, channel, gain) {
      const data = source.getChannelData(channel), step = source.sampleRate / rate;
      for (let i = 0; i < target.length; i++) {
        const pos = i * step % data.length;
        const j = Math.floor(pos), next = j + 1 === data.length ? 0 : j + 1;
        const value = data[j] + (data[next] - data[j]) * (pos - j);
        target[i] += gain * Math.max(-1, Math.min(1, value));
      }
    }
    for (let i = 0; i < count; i++) {
      const channel = output.getChannelData(i);
      blend(channel, stem, 0, scoreLevel);
      if (music) blend(channel, music, i, musicGain());
    }
    mixed = {music, output};
    return output;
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
    for (const {source, gain} of player) {
      try { source.stop(); } catch {}
      source.disconnect();
      gain?.disconnect();
    }
    player = null;
  }

  function startSong() {
    if ((!song && !scoreTrack) || muted || origin === null || player) return;
    if (context.state === 'suspended') context.resume().catch(() => {});
    player = [];
    const at = position(), start = context.currentTime;
    for (const track of [song || active?.sound, scoreTrack]) {
      if (!track) continue;
      const generated = track === scoreTrack;
      const source = context.createBufferSource();
      const gain = scoreTrack ? context.createGain() : null;
      player.push({source, gain, generated});
      source.buffer = track.buffer;
      source.loop = true;
      if (gain) {
        gain.gain.value = generated ? scoreLevel : musicGain();
        gain.connect(context.destination);
      }
      source.connect(gain || context.destination);
      source.start(start || 0, at % track.buffer.duration);
    }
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
    video.muted = muted || !!song || !!scoreTrack || active.kind === 'camera';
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
    if ((song || scoreTrack) && context?.state === 'suspended') {
      context.resume().then(() => { stopSong(); startSong(); }).catch(() => {});
    }
    if (!song && !scoreTrack && active?.kind === 'video' && active.source.muted) sync();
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
      mixed = null;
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
      mixed = null;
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
    open, demo, webcam: () => load('camera'), stopCamera, music, score, beat, seek, prepareExport,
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
    get hasAudio() { return !!(song || scoreTrack || active?.sound); },
    get audioBuffer() { return soundtrack(); },
    get file() { return active?.file || null; },
    get track() { return song?.file || null; }
  });
})();
