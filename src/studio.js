(() => {
  'use strict';
  const {$, all, t, label, pressed, fill, icon, effects, translate, sync, toast, download} = GlyphUI;
  const media = GlyphMedia;
  const projects = GlyphProject;
  const vision = GlyphVision;

  const defaults = Object.freeze({
    palette: 'phosphor',
    chars: 'classic',
    detail: 116,
    contrast: 1,
    motion: 1,
    speed: 1,
    glow: 0.75,
    particles: true,
    gaze: true,
    cutout: false,
    effect: 'cipher',
    hud: true,
    crt: true,
    density: 0.72,
    caption: 'ACCESS GRANTED',
    text: 'GLYPH',
    font: 'mono',
    colorA: '#ff4f1f',
    colorB: '#fff0af',
    brightness: 1,
    sharpness: 1,
    size: 1,
    zoom: 1,
    panX: 0,
    panY: 0,
    rotate: 0,
    beat: 0,
    loop: true,
    duration: 6,
    aspect: '16:9',
    sequence: false,
    effect2: 'wire',
    palette2: 'sky',
    effect3: 'vortex',
    palette3: 'phosphor',
    transition: 'fade',
    albumMode: 'slides',
    titleFont: 'auto',
    titleColor: '#fff0f6',
    titleSize: 1,
    title: '',
    titleStyle: 'type',
    titlePosition: 'bottom',
    cameraMove: 'still',
    score: 'off',
    scoreLevel: 0.55,
    resolution: 1080,
    fps: 24,
    transparent: false,
    format: 'mp4',
  });
  const demo = [
    [0.618, 0.389],
    [0.806, 0.368],
    [0.764, 0.73],
  ];
  // A transparent PNG is an export option. The working canvas always has a dark base.
  const config = {...defaults};
  let alpha = false,
    marks = null,
    mouth = null,
    faceState = 'notFound',
    mask = null,
    font = null,
    face = null;
  let album = null,
    additional = [];
  let activeTab = 'look',
    loadId = 0,
    requestingCamera = false,
    busy = false,
    previousTime = 0;
  let dragging = false,
    wasPlaying = false;
  const engine = createPortrait(
    $('portrait'),
    config,
    (cols, rows) => ($('gridSize').textContent = cols + ' × ' + rows)
  );
  const state = () => ({
    config: {...config, transparent: alpha},
    marks,
    sample: media.kind === 'sample',
    font,
    source: album || mask || media.source,
  });
  const exporter = createExportPanel({state, engine, play});
  const isSmall = matchMedia('(max-width:860px)');
  const time = s => [Math.floor(s / 60), Math.floor(s % 60)].map(n => String(n).padStart(2, '0')).join(':');
  const fit = () => {
    const stage = $('stage'),
      frame = $('frame'),
      [x, y] = config.aspect.split(':').map(Number);
    const scale = Math.min(stage.clientWidth / x, stage.clientHeight / y);
    frame.style.width = Math.round(x * scale) + 'px';
    frame.style.height = Math.round(y * scale) + 'px';
  };
  new ResizeObserver(fit).observe($('stage'));
  fit();
  function showPlay() {
    const moving = engine.playing;
    document.body.classList.toggle('paused', !moving);
    $('status').textContent = moving ? 'LIVE' : 'PAUSED';
    label($('play'), moving ? 'pause' : 'play');
    icon($('play').firstElementChild, moving ? 'pause' : 'play');
  }
  function play(yes) {
    if (yes && !config.loop && engine.time >= config.duration) seek(0);
    engine.play(yes);
    media.play(yes);
    showPlay();
  }
  function seek(seconds) {
    previousTime = seconds;
    engine.seek(seconds);
    media
      .seek(seconds)
      .then(() => engine.redraw())
      .catch(() => toast(t('invalid')));
  }
  function replay() {
    seek(0);
    engine.replay();
    play(true);
  }
  function tick() {
    requestAnimationFrame(tick);
    if (!media.source || document.hidden) return;
    const pos = engine.time;
    if (engine.playing && !dragging) {
      if (!config.loop && pos >= config.duration) {
        play(false);
        seek(config.duration);
      } else if (config.loop && previousTime > pos + 0.1) media.seek(pos).catch(() => {});
    }
    previousTime = pos;
    config.beat = media.beat(pos);
    if (config.sequence) showProgress(pos);
    if (media.hasAudio) $('beat').style.transform = 'scaleY(' + (0.2 + config.beat * 0.8) + ')';
    if (!dragging) {
      const scrub = $('scrub');
      scrub.value = pos;
      fill(scrub);
      $('elapsed').textContent = time(Math.min(pos, config.duration));
    }
    if (!$('original').hidden) {
      const before = $('before'),
        dest = $('portrait');
      if (before.width !== dest.width || before.height !== dest.height) {
        before.width = dest.width;
        before.height = dest.height;
      }
      engine.drawOriginal(before.getContext('2d'), before.width, before.height, album || media.source);
    }
  }
  function drawThumbnail() {
    if (!media.source) return;
    const thumb = $('thumb');
    const context = thumb.getContext('2d');
    const source = media.source;
    const width = source.videoWidth || source.naturalWidth || source.width;
    const height = source.videoHeight || source.naturalHeight || source.height;
    const side = Math.min(width, height);
    context.clearRect(0, 0, thumb.width, thumb.height);
    if (side) {
      context.drawImage(
        source,
        (width - side) / 2,
        (height - side) / 2,
        side,
        side,
        0,
        0,
        thumb.width,
        thumb.height
      );
    }
    const length = media.duration ? ' · ' + time(media.duration) : '';
    $('sourceSize').textContent = width + ' × ' + height + length;
  }

  function sourceLabel() {
    if (album) return album.photos.length + ' ' + t('photos');
    if (media.file?.name) return media.file.name;
    if (media.kind === 'camera') return t('camera');
    return t(media.kind === 'sample' ? 'glyphSample' : 'frozen');
  }

  function showMedia() {
    const live = media.kind === 'camera';
    const audio = media.hasAudio;
    const action = live ? 'stopCam' : 'camera';
    for (const id of ['camera', 'live']) {
      const button = $(id);
      label(button, action);
      button.querySelector('span').textContent = t(action);
      pressed(button, live || requestingCamera);
    }
    $('landmarksPanel').hidden = $('backgroundPanel').hidden = !!album;
    $('autoFrame').disabled = !!album;
    $('sourceName').textContent = sourceLabel();
    $('faceState').textContent = t(faceState);
    const btn = $('mask');
    btn.disabled = live || media.kind === 'video';
    pressed(btn, mask);
    btn.querySelector('span').textContent = t(mask ? 'unmask' : 'mask');
    $('audioName').textContent =
      media.track?.name || (media.videoAudioAvailable ? t('soundOn') : t('soundHint'));
    $('removeTrack').hidden = !media.track;
    $('muteRow').hidden = !audio && media.kind !== 'video';
    $('mute').checked = media.muted;
    $('music').classList.toggle('active', audio);
    $('beat').hidden = !audio;
    $('fontStatus').textContent = font?.name || 'TTF · OTF · WOFF · WOFF2';
    for (const id of ['font', 'titleFont']) $(id).querySelector('[value=custom]').disabled = !font;
  }
  function refresh() {
    if (!media.score(config.score, config.duration, config.scoreLevel, config.sequence)) {
      config.score = 'off';
      media.score('off');
      toast(t('audioError'));
    }
    showScene();
    showPlay();
    showMedia();
    $('toolTitle').textContent = t(activeTab);
    $('scrub').max = config.duration;
    $('end').textContent = time(config.duration);
    if ($('output').open) exporter.refresh();
    historyButtons();
  }
  function attach(keepTime = false) {
    const pos = engine.time;
    fit();
    engine.setImage(album || mask || media.source, marks, media.kind === 'sample');
    if (keepTime) engine.seek(Math.min(pos, config.duration));
    previousTime = engine.time;
    refresh();
  }
  const edits = createEditHistory(() => ({
    config: {...config, beat: 0},
    alpha,
    marks,
    mouth,
    faceState,
    mask,
    font,
    face,
    muted: media.muted,
  }));

  function historyButtons() {
    $('undo').disabled = !edits.canUndo;
    $('redo').disabled = !edits.canRedo;
  }

  function remember(key) {
    edits.record(key);
    historyButtons();
    saveSoon();
  }

  function restore(entry) {
    if (!entry) return;
    ({alpha, marks, mouth, faceState, mask} = entry);
    if (face !== entry.face || font !== entry.font) setFont(entry.font, entry.face);
    media.muted = entry.muted;
    Object.assign(config, entry.config);
    attach(true);
    saveSoon();
  }

  // Keep the selected edit target independent from the running playhead.
  let editScene = 0;
  const scenes = all('[data-scene]');
  const slotKey = (key, slot = editScene) => (slot ? key + (slot + 1) : key);
  function showScene() {
    if (!config.sequence) editScene = 0;
    $('timeline').hidden = !config.sequence;
    pressed($('story'), config.sequence);
    const shown = state().config;
    if (config.sequence) {
      for (const key of ['effect', 'palette']) shown[key] = config[slotKey(key)];
      scenes.forEach((button, i) => {
        const title = t(config[slotKey('effect', i)]);
        button.lastElementChild.textContent = title;
        button.title = t('scene') + ' ' + (i + 1) + ' · ' + title;
        button.setAttribute('aria-label', button.title);
        pressed(button, editScene === i);
      });
    }
    sync(shown);
  }
  function showProgress(pos) {
    const progress = Math.min(3, (3 * pos) / config.duration);
    scenes.forEach((button, i) => {
      const value = Math.min(1, Math.max(0, progress - i));
      button.style.setProperty('--played', (value * 100).toFixed(2) + '%');
      button.classList.toggle('now', Math.min(2, Math.floor(progress)) === i);
    });
  }
  function selectScene(index) {
    editScene = index;
    play(false);
    seek((config.duration * (index + 0.46)) / 3);
    refresh();
  }
  scenes.forEach((button, i) => (button.onclick = () => selectScene(i)));
  $('story').onclick = () => {
    if (!media.source || busy) return;
    editScene = 0;
    change('sequence', !config.sequence);
    seek(0);
    if (config.sequence) toast(t('sceneHint'), 2600);
  };

  // Measure gestures in preview space and apply them to the initial crop.
  // This keeps the pinch anchor fixed, even with a quarter-turn rotation.
  const surface = $('cropSurface'),
    touches = new Map();
  let gesture = null,
    pending = 0,
    wheelEnd;
  function setFraming(active) {
    if (active) {
      $('original').hidden = true;
      pressed($('compare'), false);
      if (!isSmall.matches && activeTab !== 'crop') tab('crop');
    }
    surface.hidden = !active;
    for (const id of ['editFrame', 'moveFrame']) pressed($(id), active);
    touches.clear();
    gesture = null;
    edits.endGroup();
  }
  $('moveFrame').onclick = $('editFrame').onclick = () => setFraming(surface.hidden);
  function reframe(next, id = '') {
    if (!next || busy || !media.source || Object.keys(next).every(key => config[key] === next[key])) return;
    remember(id);
    Object.assign(config, next);
    engine.layout();
    refresh();
  }
  $('autoFrame').onclick = () => {
    const bounds = engine.framing()?.face();
    if (bounds) reframe(bounds);
    else toast(t('notFound'));
  };
  function localPoint(clientX, clientY) {
    const rect = surface.getBoundingClientRect();
    return {x: (clientX - rect.left) / rect.width, y: (clientY - rect.top) / rect.height};
  }
  function measure() {
    const [a, b = a] = touches.values();
    return {...localPoint((a.x + b.x) / 2, (a.y + b.y) / 2), distance: Math.hypot(a.x - b.x, a.y - b.y)};
  }
  function startMove() {
    gesture = touches.size ? {...measure(), basis: engine.framing()} : null;
    if (!gesture) edits.endGroup();
  }
  function applyMove() {
    pending = 0;
    if (!gesture?.basis) return;
    const {basis, x, y, distance} = gesture,
      p = measure();
    reframe(basis.move(x, y, p.x, p.y, distance ? p.distance / distance : 1), 'dragFrame');
  }
  function flushMove() {
    if (pending) {
      cancelAnimationFrame(pending);
      applyMove();
    }
  }
  surface.onpointerdown = e => {
    if (e.button !== 0 || touches.size >= 2 || busy) return;
    flushMove();
    surface.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, {x: e.clientX, y: e.clientY});
    startMove();
  };
  surface.onpointermove = e => {
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if (!pending) pending = requestAnimationFrame(applyMove);
  };
  surface.onpointerup =
    surface.onpointercancel =
    surface.onlostpointercapture =
      e => {
        if (!touches.has(e.pointerId)) return;
        flushMove();
        touches.delete(e.pointerId);
        startMove();
      };
  surface.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      if (touches.size) return;
      const {x, y} = localPoint(e.clientX, e.clientY);
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      reframe(
        engine.framing()?.move(x, y, x, y, Math.exp(-Math.max(-100, Math.min(100, dy)) * 0.0017)),
        'wheelFrame'
      );
      clearTimeout(wheelEnd);
      wheelEnd = setTimeout(() => {
        edits.endGroup('wheelFrame');
      }, 280);
    },
    {passive: false}
  );
  surface.ondblclick = () => reframe({zoom: 1, panX: 0, panY: 0});

  const layoutKeys = new Set([
    'detail', 'contrast', 'brightness', 'sharpness', 'zoom', 'panX', 'panY', 'rotate', 'cutout', 'aspect'
  ]);
  const colorKeys = new Set(['effect', 'palette', 'chars', 'text', 'font', 'size', 'colorA', 'colorB']);

  function change(key, value, groupKey = '') {
    if (!media.source || busy) {
      refresh();
      return;
    }
    const scene = config.sequence && ['effect', 'palette'].includes(key);
    const target = scene ? slotKey(key) : key;
    const current = key === 'transparent' ? alpha : config[target];
    if (current === value && key !== 'effect') return;
    remember(groupKey);
    if (key === 'transparent') alpha = value;
    else config[target] = value;
    if (key === 'text') config.chars = 'custom';
    if (key === 'effect') config[slotKey('palette')] = effects[value];
    if (key === 'aspect') fit();
    const editingTitle = key === 'title' || key === 'titleStyle';
    const nearEdge = engine.time < 0.7 || engine.time > config.duration - 0.45;
    if (editingTitle && config.title && !engine.playing && nearEdge) seek(config.duration * 0.5);

    if (layoutKeys.has(key)) engine.layout();
    else if (colorKeys.has(key)) engine.colorize();
    else engine.redraw();
    if ((key === 'duration' && previousTime >= value) || key === 'loop') seek(previousTime % config.duration);
    if (scene && Math.floor((3 * engine.time) / config.duration) !== editScene) selectScene(editScene);
    else if (!config.sequence && key === 'effect' && engine.playing) replay();
    refresh();
  }
  for (const control of all('[data-prop]')) {
    const key = control.dataset.prop;
    const grouped = ['text', 'range', 'color'].includes(control.type);
    control.oninput = () => {
      let value = control.value;
      if (control.type === 'checkbox') value = control.checked;
      else if (typeof config[key] === 'number') value = Number(value);
      change(key, value, grouped ? key : '');
    };
    control.onchange = control.onblur = () => edits.endGroup();
  }

  for (const button of all('[data-key]')) {
    button.onclick = () => {
      const {key, value} = button.dataset;
      change(key, key === 'fps' ? Number(value) : value);
      if (key !== 'effect') return;
      if (effects[value] === 'phosphor' && !isSmall.matches) tab('look', false);
      button.scrollIntoView({block: 'nearest', inline: 'nearest', behavior: 'smooth'});
    };
  }

  function tab(name, open = true) {
    if (name !== 'crop' && !surface.hidden) setFraming(false);
    activeTab = name;
    all('[data-tab]').forEach(el => pressed(el, el.dataset.tab === name));
    all('.tool').forEach(el => (el.hidden = el.id !== name));
    $('toolTitle').textContent = t(name);
    $('drawer').scrollTop = 0;
    document.body.classList.toggle('drawer-open', isSmall.matches && open);
  }
  for (const button of all('[data-tab]')) {
    button.onclick = () => {
      const name = button.dataset.tab;
      const isOpen = document.body.classList.contains('drawer-open');
      tab(name, activeTab !== name || !isOpen);
    };
  }
  const closeDrawer = () => document.body.classList.remove('drawer-open');
  $('collapse').onclick = closeDrawer;
  isSmall.onchange = closeDrawer;
  const tabSettings = {
    look: [
      'palette', 'detail', 'contrast', 'brightness', 'sharpness', 'glow', 'speed', 'motion',
      'duration', 'particles', 'gaze', 'colorA', 'colorB', 'effect', 'hud', 'crt', 'density',
      'caption', 'sequence', 'effect2', 'palette2', 'effect3', 'palette3', 'transition'
    ],
    letters: ['text', 'size', 'chars', 'font', 'detail', 'title', 'titleStyle', 'titlePosition',
      'titleFont', 'titleColor', 'titleSize'],
    crop: ['aspect', 'rotate', 'zoom', 'panX', 'panY', 'cutout', 'cameraMove'],
    source: ['score', 'scoreLevel']
  };

  $('reset').onclick = () => {
    remember();
    for (const key of tabSettings[activeTab]) config[key] = defaults[key];
    if (activeTab === 'crop') mask = null;
    if (activeTab === 'source') {
      media.muted = false;
      refresh();
      detect(false);
      return;
    }
    attach(true);
  };
  $('ccw').onclick = () => change('rotate', (config.rotate + 270) % 360);
  $('cw').onclick = () => change('rotate', (config.rotate + 90) % 360);
  function scrollEffects(direction) {
    const strip = $('strip');
    const step = Math.max(180, strip.clientWidth * 0.77);
    strip.scrollBy({left: step * direction, behavior: 'smooth'});
  }
  $('previous').onclick = () => scrollEffects(-1);
  $('next').onclick = () => scrollEffects(1);
  $('strip').addEventListener(
    'wheel',
    e => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        $('strip').scrollLeft += e.deltaY;
      }
    },
    {passive: false}
  );
  $('undo').onclick = () => restore(edits.undo());
  $('redo').onclick = () => restore(edits.redo());
  $('lang').onclick = () => {
    translate(true);
    refresh();
  };
  $('play').onclick = () => play(!engine.playing);
  $('replay').onclick = replay;
  $('loop').onclick = () => change('loop', !config.loop);
  $('speedCycle').onclick = () =>
    change('speed', [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2].find(x => x > config.speed) || 0.25);
  $('scrub').onpointerdown = () => {
    dragging = true;
    wasPlaying = engine.playing;
    play(false);
  };
  $('scrub').oninput = e => {
    const n = e.target.valueAsNumber;
    seek(config.loop && n === config.duration ? n - 0.01 : n);
    fill(e.target);
    $('elapsed').textContent = time(n);
  };
  $('scrub').onlostpointercapture =
    $('scrub').onpointerup =
    $('scrub').onpointercancel =
      () => {
        if (dragging) {
          dragging = false;
          play(wasPlaying);
        }
      };
  $('compare').onclick = () => {
    setFraming(false);
    const el = $('original');
    el.hidden = !el.hidden;
    pressed($('compare'), !el.hidden);
  };
  $('compareRange').oninput = e => $('original').style.setProperty('--split', e.target.value + '%');
  function wide() {
    setFraming(false);
    closeDrawer();
    const enabled = document.body.classList.toggle('wideView');
    $('exitFull').hidden = !enabled;
    fit();
    if (enabled) $('exitFull').focus();
    else $('full').focus();
  }
  $('full').onclick = $('exitFull').onclick = wide;
  function menu(open) {
    $('projectMenu').hidden = !open;
    $('project').setAttribute('aria-expanded', String(open));
    if (open)
      $('projectMenu').style.left =
        Math.min($('project').getBoundingClientRect().left, innerWidth - $('projectMenu').offsetWidth - 12) +
        'px';
  }
  $('project').onclick = () => menu($('projectMenu').hidden);
  document.addEventListener('click', e => {
    if (!e.target.closest('#project')) menu(false);
    if (!e.target.closest('#inspector,dialog,#projectMenu,#cropSurface,#editFrame,#romance')) closeDrawer();
  });
  $('help').onclick = $('help2').onclick = () => $('guide').showModal();
  all('dialog .close').forEach(btn => (btn.onclick = () => btn.closest('dialog').close()));

  async function detect(recordEdit = true) {
    if (!media.source || album) return;
    const source = media.source;
    $('auto').disabled = true;
    try {
      const data = await vision.detect(source);
      if (source !== media.source) return;
      if (data || !recordEdit) {
        if (recordEdit) remember();
        marks = data?.marks || null;
        mouth = data?.mouth || null;
        faceState = data ? 'found' : 'notFound';
        engine.setMarks(marks);
      }
      showMedia();
      if (recordEdit) toast(t(data ? 'found' : 'notFound'));
    } catch {
      toast(t('notFound'));
    } finally {
      $('auto').disabled = false;
    }
  }
  $('auto').onclick = () => detect();
  $('mask').onclick = async () => {
    if (!media.source || busy || album) return;
    const source = media.source;
    $('mask').disabled = true;
    try {
      const result = mask ? null : await vision.cutout(source, marks);
      if (source !== media.source) return;
      remember();
      mask = result;
      attach(true);
    } catch {
      toast(t('invalid'));
    } finally {
      showMedia();
    }
  };
  let points = [],
    resume = false;
  function mapping() {
    $('step').textContent = t('step' + points.length);
    $('back').disabled = !points.length;
    $('apply').disabled = points.length !== 3;
    $('marks').replaceChildren();
    function dot([x, y], suggested) {
      const el = document.createElement('b');
      el.style.left = x * 100 + '%';
      el.style.top = y * 100 + '%';
      if (suggested) el.className = 'suggested';
      $('marks').append(el);
    }
    if (!points.length && marks) {
      marks.forEach(p => dot(p, true));
      if (mouth) dot(mouth, true);
    }
    points.forEach(p => dot(p, false));
  }
  $('manual').onclick = () => {
    if (!media.source || album) return;
    resume = engine.playing;
    play(false);
    const img = media.snapshot(),
      c = $('calPhoto');
    c.width = img.width;
    c.height = img.height;
    c.getContext('2d').drawImage(img, 0, 0);
    points = [];
    mapping();
    $('setup').showModal();
  };
  $('setup').onclose = () => play(resume);
  $('mapping').onclick = e => {
    if (points.length >= 3) return;
    const r = $('calPhoto').getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width,
      y = (e.clientY - r.top) / r.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    if (points.length === 1 && x <= points[0][0]) {
      $('step').textContent = t('eyeError');
      return;
    }
    if (points.length === 2 && y <= Math.max(points[0][1], points[1][1])) {
      $('step').textContent = t('chinError');
      return;
    }
    points.push([x, y]);
    mapping();
  };
  $('back').onclick = () => {
    points.pop();
    mapping();
  };
  $('apply').onclick = () => {
    if (points.length !== 3) return;
    remember();
    marks = points.slice();
    mouth = null;
    faceState = 'manualDone';
    config.gaze = true;
    engine.setMarks(marks);
    refresh();
    $('setup').close();
  };
  function bindFile(key, fn) {
    const input = $(key);
    input.onchange = () => {
      const file = input.files[0];
      input.value = '';
      if (file) fn(file);
    };
    return () => input.click();
  }
  async function loadFont(file) {
    if (!file) return null;
    return new FontFace('UserGlyph', await file.arrayBuffer()).load();
  }
  function setFont(file, loaded) {
    if (face) document.fonts.delete(face);
    font = file;
    face = loaded;
    if (loaded) document.fonts.add(loaded);
  }
  async function importFont(file) {
    try {
      const f = await loadFont(file);
      remember();
      setFont(file, f);
      config.font = 'custom';
      engine.colorize();
      refresh();
    } catch {
      toast(t('fontError'));
    }
  }
  async function music(file, muted = false) {
    try {
      await media.music(file);
      media.muted = muted;
      await media.seek(engine.time);
      showMedia();
      engine.redraw();
      saveSoon();
    } catch (e) {
      if (e.name !== 'AbortError') toast(t('audioError'));
    }
  }
  function frozen() {
    album = null;
    additional = [];
    mask = null;
    marks = mouth = null;
    faceState = 'notFound';
    edits.clear();
    attach();
    drawThumbnail();
    seek(0);
    detect(false);
  }
  window.addEventListener('glyph-camera-ended', frozen);
  function projectBlob() {
    const project = state();
    return projects.save({
      ...project,
      config: {...project.config, muted: media.muted},
      file: media.file,
      track: media.track,
      cut: !!mask,
      extras: additional,
      albumMarks: album?.photos.map(photo => photo.glyphMarks) || null,
      snapshot: !project.sample && !media.file ? media.snapshot() : null,
    });
  }
  let savedTime = 0,
    draftStatus = 'off',
    confirmErase = false;
  const drafts = GlyphDrafts.create(
    () => (busy || !media.source || media.kind === 'camera' ? null : projectBlob()),
    (status, time) => {
      draftStatus = status;
      if (time) savedTime = time;
      if (status === 'cleared') savedTime = 0;
      if (status === 'error') toast(t('draftError'));
      showDraft();
    }
  );
  function showDraft() {
    $('draftLight').hidden = !drafts.enabled;
    $('autosave').checked = drafts.enabled;
    $('autosave').disabled = media.kind === 'camera' || busy;
    $('recover').disabled = !savedTime;
    $('erase').disabled = !savedTime;
    $('erase').textContent = t(confirmErase ? 'eraseConfirm' : 'erase');
    $('draftStatus').textContent = draftMessage();
  }

  function draftMessage() {
    if (media.kind === 'camera') return t('draftCam');
    if (draftStatus === 'error') return t('draftError');
    if (draftStatus === 'pending') return t('draftPending');
    if (!savedTime) return t('draftEmpty');
    const date = new Date(savedTime).toLocaleString(document.documentElement.lang);
    return t('draftSaved') + ' · ' + date;
  }

  function saveSoon() {
    if (!busy && media.kind !== 'camera' && media.source) drafts.schedule();
  }
  $('backup').onclick = async () => {
    confirmErase = false;
    showDraft();
    $('recovery').showModal();
    try {
      const data = await drafts.read();
      savedTime = Math.max(savedTime, data?.time || 0);
      if (!data && draftStatus !== 'pending') savedTime = 0;
    } catch {
      draftStatus = 'error';
    }
    showDraft();
  };
  $('autosave').onchange = e => {
    confirmErase = false;
    drafts.enable(e.target.checked);
  };
  $('erase').onclick = async () => {
    if (!confirmErase) {
      confirmErase = true;
      showDraft();
      return;
    }
    confirmErase = false;
    try {
      await drafts.clear();
    } catch {
      draftStatus = 'error';
      showDraft();
    }
  };
  $('recover').onclick = async () => {
    drafts.enable(false);
    try {
      const data = await drafts.read();
      if (!data) {
        savedTime = 0;
        showDraft();
        return;
      }
      $('recovery').close();
      await openSource('project', data.blob);
    } catch {
      draftStatus = 'error';
      showDraft();
    }
  };
  const stories = GlyphStories({
    config,
    defaults,
    demo,
    applyStyle,
    play,
    tab,
    current: () => ({
      files: media.kind === 'photo' && media.file ? [media.file, ...additional] : [],
      mode: album ? config.albumMode : null,
    }),
    onBuild: request => openSource('album', null, request),
  });

  async function restoreSettings(saved, loadedFont) {
    const {muted = false, ...settings} = saved?.config || {};
    Object.assign(config, defaults, settings);
    media.muted = muted;
    config.duration = Math.round(config.duration);
    alpha = config.transparent;
    config.transparent = false;
    setFont(saved?.font || null, loadedFont);
    await media.music(null);
  }

  async function applyAlbumSettings({settings, audio}) {
    Object.assign(config, settings);
    if (audio === 'mute') media.muted = true;
    if (audio !== 'musicbox' && audio !== 'upload') return;

    // Drop the previous song even if the new file fails to decode.
    await media.music(null);
    config.score = audio === 'musicbox' ? 'musicbox' : 'off';
    if (audio === 'musicbox') {
      config.scoreLevel ||= defaults.scoreLevel;
      media.muted = false;
    }
  }

  async function openSource(kind, file, request = null) {
    const token = ++loadId;
    const isCurrent = () => token === loadId;
    const camera = kind === 'camera';
    const project = kind === 'project';
    if (requestingCamera) media.stopCamera();
    drafts.cancel();
    if (camera) drafts.enable(false);
    busy = true;
    requestingCamera = camera;
    let committed = false;
    toast(camera ? t('camWait') : '', 90000);
    showMedia();
    try {
      const saved = project ? await projects.open(file, defaults) : null;
      const loaded = saved?.font ? await loadFont(saved.font) : null;
      const files = request?.files || (saved?.extras.length ? [saved.file, ...saved.extras] : null);
      const photos = files
        ? await stories.decode(files, saved?.albumMarks, isCurrent, request?.progress)
        : null;
      if (!isCurrent()) return false;
      if (camera) await media.webcam();
      else if (saved?.sample || kind === 'sample') await media.demo(window.GLYPH_SAMPLE);
      else await media.open(files?.[0] || saved?.file || file);
      if (!isCurrent()) return false;
      toast('');
      setFraming(false);
      editScene = 0;
      edits.clear();
      album = null;
      additional = [];
      if (saved || kind === 'sample') {
        await restoreSettings(saved, loaded);
      } else {
        if (!request?.preserveFrame)
          Object.assign(config, {rotate: 0, zoom: 1, panX: 0, panY: 0, cutout: false});
        if (media.duration) config.duration = Math.max(5, Math.min(60, Math.round(media.duration)));
        if (request) await applyAlbumSettings(request);
      }
      if (!isCurrent()) return false;
      if (photos) {
        additional = files.slice(1);
        album = createAlbum(photos, config);
      } else config.albumMode = 'slides';
      marks = album ? null : saved ? saved.marks : media.kind === 'sample' ? demo : null;
      mouth = media.kind === 'sample' ? [0.737, 0.582] : null;
      faceState = marks ? (mouth ? 'found' : 'manualDone') : 'notFound';
      mask = null;
      drawThumbnail();
      attach();
      committed = true;
      if (kind !== 'sample') play(true);
      else play(engine.playing);
      if (saved) {
        if (saved.cut && media.kind !== 'video') {
          const cutout = await vision.cutout(media.source, marks);
          if (!isCurrent()) return false;
          mask = cutout;
          attach(true);
        }
        if (saved.track) await music(saved.track, !!saved.config.muted);
        if (!isCurrent()) return false;
        media.muted = !!saved.config.muted;
      } else if (request?.audio === 'upload') await music(request.track);
      else if (kind !== 'sample' && !album) await detect(false);
      if (!isCurrent()) return false;
      if (photos) tab('source', false);
      return true;
    } catch (e) {
      if (isCurrent() && e.name !== 'AbortError')
        toast(t(camera ? 'camError' : project ? 'projectError' : 'invalid'));
    } finally {
      if (isCurrent()) {
        busy = requestingCamera = false;
        refresh();
        if (committed) saveSoon();
      }
    }
  }
  $('camera').onclick = $('live').onclick = () => {
    if (requestingCamera) {
      media.stopCamera();
      toast('');
      return;
    }
    if (media.kind === 'camera') {
      media.stopCamera();
      frozen();
      return;
    }
    openSource('camera');
  };
  $('sample').onclick = () => openSource('sample');
  $('upload').onclick = $('change').onclick = () => $('file').click();
  $('file').onchange = e => {
    const files = Array.from(e.target.files);
    e.target.value = '';
    if (files.length > 1) stories.select(files);
    else if (files.length === 1) openSource('media', files[0]);
  };
  $('music').onclick = $('track').onclick = bindFile('audioFile', music);
  $('removeTrack').onclick = () => music(null);
  $('mute').onchange = e => {
    remember();
    media.muted = e.target.checked;
  };
  $('importFont').onclick = bindFile('fontFile', importFont);
  $('open').onclick = bindFile('projectFile', file => openSource('project', file));
  $('clearTitle').onclick = () => change('title', '');
  let line = 0;
  function suggestion() {
    line = (line % 6) + 1;
    if (t('love' + line) === config.title) line = (line % 6) + 1;
    return t('love' + line);
  }
  $('nextLine').onclick = () => {
    if (!media.source || busy) return;
    remember();
    config.title = suggestion();
    config.titleStyle = 'love';
    engine.redraw();
    refresh();
  };
  function applyStyle(style) {
    if (!media.source || busy) return;
    remember();
    editScene = 0;
    Object.assign(config, style);
    if (!font && config.titleFont === 'custom') config.titleFont = 'auto';
    if (album?.photos.length !== 2) config.albumMode = 'slides';
    engine.layout();
    seek(0);
    refresh();
    const tile = $('strip').querySelector('[aria-pressed=true]');
    tile?.scrollIntoView({block: 'nearest', inline: 'nearest', behavior: 'smooth'});
  }
  $('romance').onclick = () => {
    if (!media.source || busy) return;
    applyStyle({
      sequence: true,
      effect: 'hearts',
      palette: 'rose',
      effect2: 'petals',
      palette2: 'rose',
      effect3: 'starlight',
      palette3: 'iris',
      transition: 'fade',
      cameraMove: 'drift',
      title: config.title.trim() ? config.title : suggestion(),
      titleStyle: 'love',
    });
    tab('letters');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) play(true);
  };
  $('remix').onclick = () => {
    const choices = Object.keys(effects),
      style = {};
    for (let i = 0; i < (config.sequence ? 3 : 1); i++) {
      const key = slotKey('effect', i);
      const pool = choices.filter(e => e !== config[key]);
      const effect = pool[Math.floor(Math.random() * pool.length)];
      choices.splice(choices.indexOf(effect), 1);
      style[key] = effect;
      style[slotKey('palette', i)] = effects[effect];
    }
    if (config.sequence) style.transition = ['fade', 'wipe', 'cut'][Math.floor(Math.random() * 3)];
    applyStyle(style);
  };
  $('savePreset').onclick = () => {
    try {
      download(projects.savePreset(config), 'Glyph.preset.json');
    } catch {
      toast(t('presetError'));
    }
  };
  async function loadPreset(file) {
    const token = loadId;
    if (busy || !media.source) return;
    try {
      const style = await projects.readPreset(file);
      if (token !== loadId || busy) return;
      applyStyle(style);
      toast(t('presetDone'));
    } catch {
      toast(t('presetError'));
    }
  }
  $('openPreset').onclick = bindFile('presetFile', loadPreset);
  $('save').onclick = async () => {
    if (!media.source || busy) return;
    $('save').disabled = true;
    try {
      const blob = await projectBlob();
      download(blob, 'Portrait.glyph.json');
    } catch {
      toast(t('failed'));
    } finally {
      $('save').disabled = false;
    }
  };
  document.addEventListener('dragover', e => {
    e.preventDefault();
    if (!document.querySelector('dialog[open]')) $('drop').hidden = false;
  });
  document.addEventListener('dragleave', e => {
    if (!e.relatedTarget) $('drop').hidden = true;
  });
  document.addEventListener('drop', e => {
    e.preventDefault();
    $('drop').hidden = true;
    const f = e.dataTransfer.files[0];
    if (!f || document.querySelector('dialog[open]')) return;
    if (e.dataTransfer.files.length > 1) stories.select(Array.from(e.dataTransfer.files));
    else if (/\.preset(\.json)?$/i.test(f.name)) loadPreset(f);
    else if (/\.(glyph|json)$/i.test(f.name)) openSource('project', f);
    else if (f.type.startsWith('audio/')) music(f);
    else if (/\.(otf|ttf|woff2?)$/i.test(f.name)) importFont(f);
    else openSource('media', f);
  });
  document.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || e.altKey || e.target.matches('input[type=text],select'))
      return;
    const cmd = e.ctrlKey || e.metaKey,
      k = e.code;
    if (e.repeat) return;
    if (k === 'Escape') {
      menu(false);
      setFraming(false);
      closeDrawer();
      if (document.body.classList.contains('wideView')) wide();
      return;
    }
    if (cmd) {
      const action = {
        KeyZ: e.shiftKey ? 'redo' : 'undo',
        KeyY: 'redo',
        KeyS: 'save',
        KeyO: 'open',
        KeyE: 'export',
      }[k];
      if (action) {
        e.preventDefault();
        $(action).click();
      }
      return;
    }
    if (k === 'Space') {
      e.preventDefault();
      play(!engine.playing);
    }
    if (k === 'KeyR') replay();
    if (k === 'KeyF') wide();
    if (k === 'KeyD') $('compare').click();
    if (k === 'KeyC') $('manual').click();
    if (k === 'KeyS') exporter.render('png');
  });
  async function thumbnails(sample) {
    const previewTimes = {
      burst: 2.15, reveal: 1.5, vortex: 2.35, wire: 1.4, globe: 0.85, irisScan: 1.67, printScan: 0.66
    };
    for (const canvas of all('#strip canvas')) {
      const effect = canvas.parentElement.dataset.value;
      const cfg = {...defaults, effect, palette: effects[effect], detail: 68, zoom: 1.04};
      const preview = createPortrait(canvas, cfg, null, true);
      try {
        preview.setImage(sample, demo, true);
        preview.renderAt(previewTimes[effect] ?? 2.7);
      } finally {
        preview.destroy();
      }
      await new Promise(resolve => requestAnimationFrame(resolve));
    }
  }
  requestAnimationFrame(tick);
  openSource('sample').then(() => {
    if (media.kind === 'sample') {
      stories.sample(media.source);
      thumbnails(media.source);
    }
    document.fonts.ready.then(() => engine.colorize());
  });
})();
