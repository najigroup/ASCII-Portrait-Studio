// A project can contain private source media. A viewer contains re-encoded
// photos (one frame for a video) and an independent copy of the renderer.
window.GlyphProject = (() => {
  'use strict';
  const format = 'glyph-studio', version = 2;
  const roles = ['file', 'track', 'font'];
  const maxPhotos = 12;
  const chunkSize = 3 * 256 * 1024;
  const boundary = ',"chunks":[';
  const fail = code => { throw Object.assign(new Error(code), {code}); };
  const invalid = () => fail('PROJECT_INVALID');
  const range = (min, max) => n => Number.isFinite(n) && n >= min && n <= max;
  const oneOf = (...values) => v => values.includes(v);
  const flag = x => typeof x === 'boolean';
  const color = x => typeof x === 'string' && /^#[\da-f]{6}$/i.test(x);
  const mode = oneOf('cipher', 'trace', 'signal', 'globe', 'irisScan', 'printScan',
      'wire', 'vortex', 'hearts', 'petals', 'starlight',
      'classic', 'matrix', 'glitch', 'reveal', 'burst', 'hologram', 'parallax',
      'dna', 'terminal', 'typewriter', 'wave', 'orbit', 'prism', 'embers', 'scan', 'echo');
  const palette = oneOf('phosphor', 'ember', 'pearl', 'mint', 'sky', 'iris', 'rose', 'photo', 'gradient');
  const checks = {
    palette, palette2: palette, palette3: palette,
    chars: oneOf('classic', 'binary', 'minimal', 'code', 'latin', 'russian', 'dari', 'pashto', 'custom'),
    effect: mode, effect2: mode, effect3: mode,
    sequence: flag, transition: oneOf('fade','wipe','cut'), albumMode: oneOf('couple','slides'),
    cameraMove: oneOf('still','drift','dolly'),
    score: oneOf('off','terminal','radar','synth','musicbox'), scoreLevel: range(0,1),
    hud: flag, crt: flag, density: range(0, 1),
    caption: x => typeof x === 'string' && Array.from(x).length <= 40 && !/[\u0000-\u001f]/.test(x),
    title: x => typeof x === 'string' && Array.from(x).length <= 60 && !/[\p{Cc}\p{Cs}\u2028\u2029]/u.test(x),
    titleStyle: oneOf('type', 'fade', 'fixed', 'love', 'rise', 'pulse'),
    titlePosition: oneOf('top', 'center', 'bottom'),
    titleFont: oneOf('auto', 'mono', 'sans', 'serif', 'arabic', 'custom'),
    titleColor: color, titleSize: range(.6, 1.8),
    font: oneOf('mono', 'sans', 'serif', 'arabic', 'custom'),
    text: x => typeof x === 'string' && Array.from(x).length <= 64 && !/[\u0000-\u001f]/.test(x),
    colorA: color, colorB: color, detail: range(50, 175), contrast: range(.5, 2),
    motion: range(0, 2), speed: range(.25, 2), glow: range(0, 1),
    brightness: range(.5, 1.5), sharpness: range(0, 2), size: range(.7, 1.4),
    zoom: range(1, 3), panX: range(-1, 1), panY: range(-1, 1),
    rotate: oneOf(0, 90, 180, 270), beat: range(0, 1), duration: range(5, 60),
    muted: flag, loop: flag, particles: flag, gaze: flag, cutout: flag, transparent: flag,
    aspect: oneOf('16:9', '9:16', '1:1', '4:5'),
    resolution: oneOf(720, 1080, 1440, 2160), fps: oneOf(24, 30, 60),
    format: oneOf('mp4', 'webm', 'gif', 'png', 'svg', 'txt', 'html')
  };
  function record(value, allowed) {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        Object.keys(value).some(key => !allowed.includes(key))) invalid();
  }
  function settings(value, defaults = {}) {
    record(value, Object.keys(checks));
    const clean = {};
    for (const [key, valid] of Object.entries(checks)) {
      const field = Object.hasOwn(value, key) ? value[key] : defaults[key];
      if (field === undefined) continue;
      if (!valid(field)) invalid();
      clean[key] = field;
    }
    clean.beat = 0;
    return clean;
  }

  // Keep presets independent of project assets, user text and export settings.
  // Only add fields here when they are safe to share with another portrait.
  const presetKeys = [
    'effect', 'effect2', 'effect3', 'palette', 'palette2', 'palette3', 'sequence', 'transition',
    'colorA', 'colorB', 'size', 'detail', 'brightness', 'contrast', 'sharpness', 'glow',
    'motion', 'speed', 'particles', 'gaze', 'hud', 'crt', 'density', 'cameraMove',
    'score', 'scoreLevel', 'titleStyle', 'titlePosition', 'titleFont', 'titleColor',
    'titleSize', 'albumMode'
  ];
  const presetFormat = 'glyph-preset', presetVersion = 1;
  function presetSettings(config) {
    if (!config || typeof config !== 'object' || Array.isArray(config)) invalid();
    const clean = {};
    for (const key of presetKeys) {
      if (!Object.hasOwn(config, key)) continue;
      const value = config[key];
      if (!checks[key](value)) invalid();
      clean[key] = value;
    }
    if (!Object.keys(clean).length) invalid();
    return clean;
  }
  function savePreset(config) {
    const preset = {format: presetFormat, version: presetVersion, config: presetSettings(config)};
    return new Blob([JSON.stringify(preset)], {type: 'application/json'});
  }
  async function readPreset(file) {
    if (!(file instanceof Blob) || file.size > 16384) invalid();
    let preset;
    try { preset = JSON.parse(await file.text()); } catch { invalid(); }
    record(preset, ['format', 'version', 'config']);
    if (preset.format !== presetFormat || preset.version !== presetVersion) invalid();
    record(preset.config, presetKeys);
    return presetSettings(preset.config);
  }

  function points(value) {
    if (value === null) return null;
    if (!Array.isArray(value) || value.length !== 3 ||
        !value.every(pair => Array.isArray(pair) && pair.length === 2 && pair.every(range(0, 1))) ||
        value[1][0] <= value[0][0] || value[2][1] <= Math.max(value[0][1], value[1][1])) invalid();
    return value.map(pair => [...pair]);
  }

  const needsFont = config => config.font === 'custom' || config.titleFont === 'custom';

  function checkAlbum({config, sample, cut}, extras, albumMarks) {
    if (!Array.isArray(extras) || extras.length >= maxPhotos) invalid();
    if (extras.length && (sample || cut || (config.albumMode === 'couple' && extras.length !== 1))) invalid();
    if (albumMarks == null) return null;
    if (!Array.isArray(albumMarks) || albumMarks.length !== extras.length + 1 || !extras.length) invalid();
    return Array.from(albumMarks, points);
  }

  async function assetType(blob, index, album) {
    const role = roles[index] || 'file';
    const [type, ext] = await identify(blob, role);
    if (album && role === 'file' && !type.startsWith('image/')) fail('PROJECT_MEDIA');
    return [type, ext];
  }

  // Never treat a filename or MIME string supplied by project JSON as a URL.
  // Infer a permitted media type from the bytes and supply a neutral filename.
  async function identify(blob, role) {
    const b = new Uint8Array(await blob.slice(0, 128).arrayBuffer());
    const s = String.fromCharCode(...b), starts = sig => s.startsWith(sig);
    const box = s.slice(4, 8) === 'ftyp';
    if (role === 'font') {
      if (starts('\x00\x01\x00\x00') || starts('true')) return ['font/ttf', 'ttf'];
      if (starts('OTTO')) return ['font/otf', 'otf'];
      if (starts('wOFF')) return ['font/woff', 'woff'];
      if (starts('wOF2')) return ['font/woff2', 'woff2'];
      fail('PROJECT_FONT');
    }
    const riff = starts('RIFF') && s.slice(8, 12);
    const ebml = starts('\x1a\x45\xdf\xa3');
    if (role === 'file') {
      if (starts('\xff\xd8\xff')) return ['image/jpeg', 'jpg'];
      if (starts('\x89PNG\r\n\x1a\n')) return ['image/png', 'png'];
      if (starts('GIF89a') || starts('GIF87a')) return ['image/gif', 'gif'];
      if (starts('BM')) return ['image/bmp', 'bmp'];
      if (riff === 'WEBP') return ['image/webp', 'webp'];
      if (box && /avif|avis/.test(s.slice(8, 48))) return ['image/avif', 'avif'];
      if (box && s.slice(8, 12) === 'qt  ') return ['video/quicktime', 'mov'];
      if (box) return ['video/mp4', 'mp4'];
      if (ebml && s.includes('matroska')) return ['video/x-matroska', 'mkv'];
      if (ebml) return ['video/webm', 'webm'];
      if (starts('OggS')) return ['video/ogg', 'ogv'];
    } else {
      if (riff === 'WAVE') return ['audio/wav', 'wav'];
      if (starts('fLaC')) return ['audio/flac', 'flac'];
      if (starts('OggS')) return ['audio/ogg', 'ogg'];
      if (box) return ['audio/mp4', 'm4a'];
      if (ebml) return ['audio/webm', 'webm'];
      if (b[0] === 255 && (b[1] & 246) === 240) return ['audio/aac', 'aac'];
      if (starts('ID3') || (b[0] === 255 && (b[1] & 224) === 224)) return ['audio/mpeg', 'mp3'];
    }
    fail('PROJECT_MEDIA');
  }

  const png = canvas => new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PROJECT_SNAPSHOT')), 'image/png');
  });
  async function base64(blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (bytes.toBase64) return bytes.toBase64();
    let binary = '';
    for (let i = 0; i < bytes.length; i += 16384) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
    }
    return btoa(binary);
  }

  // Store JSON as a short header and a flat array of bounded base64 strings.
  // Slice these separately so long videos never require one huge JS string.
  async function save({config, marks = null, sample = false, file, track, font, snapshot, cut = false,
                       extras = [], albumMarks = null}) {
    const head = {format, version, config: settings(config), marks: points(marks),
      sample: !!sample, cut: !!cut, assets: {}};
    const positions = checkAlbum(head, extras, albumMarks);
    if (extras.length) {
      if (!file?.size || Array.from(extras).some(photo => !photo?.size)) fail('PROJECT_MEDIA');
      head.extras = extras.map(photo => photo.size);
      if (positions) head.albumMarks = positions;
    }
    if (!sample && !file && snapshot) file = await png(snapshot);
    if (!sample && !file) fail('PROJECT_SNAPSHOT');
    if (needsFont(head.config) && !font) fail('PROJECT_FONT');
    // Keep the original three assets in their existing order, then append
    // photos 2 through 12 in playback order. No user filenames are recorded.
    const inputs = [sample ? null : file, track, font, ...extras];
    const chunks = [];
    for (const [index, source] of inputs.entries()) {
      if (index < roles.length) head.assets[roles[index]] = source?.size || 0;
      if (!source) continue;
      await assetType(source, index, extras.length > 0);
      for (let i = 0; i < source.size; i += chunkSize) {
        const data = await base64(source.slice(i, i + chunkSize));
        chunks.push(new Blob([chunks.length ? ',"' : '"', data, '"']));
      }
    }
    return new Blob([JSON.stringify(head).slice(0, -1), boundary, ...chunks, ']}'],
      {type: 'application/json'});
  }

  async function open(project, defaults) {
    const header = await project.slice(0, 16384).text();
    const pos = header.indexOf(boundary);
    if (pos < 0) invalid();
    let head;
    try { head = JSON.parse(header.slice(0, pos) + '}'); } catch { invalid(); }
    record(head, ['format', 'version', 'config', 'marks', 'sample', 'cut', 'assets', 'extras', 'albumMarks']);
    if (head.format !== format || !flag(head.sample) || !flag(head.cut)) invalid();
    if (head.version !== version) fail('PROJECT_VERSION');
    record(head.assets, roles);
    const {assets, sample, cut, extras = []} = head;
    const result = {config: settings(head.config, defaults), marks: points(head.marks), sample, cut, extras: []};
    result.albumMarks = checkAlbum(result, extras, head.albumMarks);
    const sizes = [...roles.map(role => assets[role]), ...extras];
    let offset = new Blob([header.slice(0, pos + boundary.length)]).size;
    let length = offset + 2, count = 0;
    for (const [index, size] of sizes.entries()) {
      if (!Number.isSafeInteger(size) || size < 0 || size > project.size ||
          (index >= roles.length && size === 0)) fail('PROJECT_SIZE');
      count += Math.ceil(size / chunkSize);
      length += Math.ceil(size / 3) * 4;
    }
    length += Math.max(0, count * 3 - 1);
    if (length !== project.size || sample !== (assets.file === 0) ||
        await project.slice(-2).text() !== ']}') invalid();
    if (needsFont(result.config) && !assets.font) fail('PROJECT_FONT');

    let first = true;
    for (const [index, bytesLeft] of sizes.entries()) {
      const parts = [];
      for (let left = bytesLeft; left > 0; left -= chunkSize) {
        const size = Math.min(chunkSize, left);
        const start = first ? '"' : ',"';
        first = false;
        const end = offset + start.length + Math.ceil(size / 3) * 4 + 1;
        const text = await project.slice(offset, end).text();
        if (!text.startsWith(start) || !text.endsWith('"')) invalid();
        let data;
        try { data = atob(text.slice(start.length, -1)); } catch { invalid(); }
        if (data.length !== size) invalid();
        const bytes = new Uint8Array(size);
        for (let i = 0; i < size; i++) bytes[i] = data.charCodeAt(i);
        parts.push(new Blob([bytes]));
        offset = end;
      }
      const role = roles[index];
      if (role) result[role] = null;
      if (!parts.length) continue;
      const [type, ext] = await assetType(new Blob(parts), index, extras.length > 0);
      const label = role || 'photo' + (result.extras.length + 2);
      const file = new File(parts, label + '.' + ext, {type});
      if (role) result[role] = file;
      else result.extras.push(file);
    }
    return result;
  }

  function still(source, limit) {
    const w = source.videoWidth || source.naturalWidth || source.width;
    const h = source.videoHeight || source.naturalHeight || source.height;
    if (!w || !h) fail('PROJECT_SNAPSHOT');
    const scale = Math.min(1, limit / Math.max(w, h));
    const copy = document.createElement('canvas');
    copy.width = Math.max(1, Math.round(w * scale));
    copy.height = Math.max(1, Math.round(h * scale));
    const ctx = copy.getContext('2d', {willReadFrequently: true});
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, copy.width, copy.height);
    const rgba = ctx.getImageData(0, 0, copy.width, copy.height).data;
    let transparent = false;
    for (let i = 3; i < rgba.length; i += 4) {
      if (rgba[i] !== 255) { transparent = true; break; }
    }
    const url = copy.toDataURL(transparent ? 'image/png' : 'image/jpeg', .94);
    copy.width = copy.height = 0;
    if (!/^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(url)) fail('PROJECT_SNAPSHOT');
    return url;
  }

  async function boot({config, marks, sample, albumMarks}, urls) {
    const images = urls.map((url, index) => {
      const image = new Image();
      image.src = url;
      if (albumMarks) image.glyphMarks = albumMarks[index];
      return image;
    });
    const faces = Array.from(document.fonts || []);
    await Promise.allSettled(faces.map(face => face.load()));
    await Promise.all(images.map(image => image.decode()));
    const source = images.length > 1 ? createAlbum(images, config) : images[0];
    const engine = createPortrait(document.querySelector('canvas'), config);
    engine.setImage(source, marks, sample);
    document.addEventListener('keydown', async event => {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.code === 'Space') {
        event.preventDefault();
        engine.play(!engine.playing);
      }
      if (event.code === 'KeyR') engine.replay();
      if (event.code === 'KeyF') {
        try {
          if (document.fullscreenElement) await document.exitFullscreen();
          else await document.documentElement.requestFullscreen?.();
        } catch { /* Fullscreen can be unavailable in an embedded viewer. */ }
      }
    });
  }

  async function viewer(source, config, marks, sample, font) {
    const options = settings(config);
    const photos = Array.isArray(source.photos) ? source.photos : [source];
    if (!photos.length || photos.length > maxPhotos) invalid();
    const album = photos.length > 1;
    const positions = album ? photos.map(photo => photo.glyphMarks ?? null) : null;
    const albumMarks = checkAlbum({config: options, sample}, photos.slice(1), positions);
    const payload = JSON.stringify({config: options, marks: points(marks ?? null),
      sample: !!sample, albumMarks})
      .replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    const [x, y] = (options.aspect || '16:9').split(':').map(Number);
    const css = document.querySelector('style')?.textContent || '';
    const faces = (css.match(/@font-face\s*\{[^{}]*\}/gi) || []).filter(rule =>
      /font-family:\s*['"]?Arabic\b/i.test(rule) && /url\(['"]?data:font\//.test(rule) &&
      !/[<>]/.test(rule));
    if (needsFont(options)) {
      if (!font) fail('PROJECT_FONT');
      const [type] = await identify(font, 'font');
      faces.push('@font-face{font-family:UserGlyph;font-weight:100 900;src:url(data:' +
        type + ';base64,' + await base64(font) + ')}');
    }
    const template = document.getElementById('licenses');
    const notices = (template?.content?.textContent || template?.textContent || '')
      .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    const engine = createPortrait.toString().replace(/<\/script/gi, '<\\/script');
    const composer = album ? createAlbum.toString().replace(/<\/script/gi, '<\\/script') : '';
    // Keep the viewer's decoded frames within a shared pixel budget and
    // append each encoded frame as a separate part to avoid a giant string.
    const limit = Math.min(2200, Math.floor(Math.sqrt(18000000 / photos.length)));
    const urls = photos.map((photo, i) => new Blob([i ? ',"' : '"', still(photo, limit), '"']));
    return new Blob([
      '<!doctype html><html lang="en"><head><meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; ',
      'font-src data:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; base-uri \'none\'">',
      '<title>Glyph | ASCII Portrait</title><style>', ...faces,
      'html,body{height:100%;margin:0;overflow:hidden;background:#070708}',
      'body{display:grid;place-items:center}canvas{display:block;touch-action:none;width:min(100vw,',
      100 * x / y, 'vh);height:min(100vh,', 100 * y / x, 'vw)}</style></head><body>',
      '<canvas aria-label="Animated ASCII portrait"></canvas><template id="licenses"><pre>',
      notices, '</pre></template>\n<script>\n', engine, '\n', composer, '\n(', boot.toString(), ')(', payload,
      ',[', ...urls, ']);\n<\/script></body></html>'
    ], {type: 'text/html;charset=utf-8'});
  }

  return {save, open, viewer, savePreset, readPreset};
})();
