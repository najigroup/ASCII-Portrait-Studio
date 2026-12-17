// The editor owns the original files. The dialog owns their thumbnail URLs.
window.GlyphStories = editor => {
  'use strict';
  const {config, defaults, demo, current, onBuild, applyStyle, play, tab} = editor;
  const {$, t, icon, pressed, effects} = GlyphUI;
  const panel = $('builder'), gallery = $('collection');
  const pictures = $('pictures'), status = $('storyStatus');
  const albums = {
    couple: {
      limit: 2, hint: 'coupleHelp', label: 'twoPhotos',
      style: {
        sequence: true, effect: 'hearts', palette: 'rose', effect2: 'petals', palette2: 'rose',
        effect3: 'starlight', palette3: 'iris', titleStyle: 'love', cameraMove: 'still'
      }
    },
    slides: {
      limit: 12, hint: 'slidesHelp', label: 'manyPhotos',
      style: {sequence: false, effect: 'parallax', palette: 'pearl', cameraMove: 'still'}
    }
  };
  const entries = [];
  let mode = 'slides', editingMode = null, originalTitle = '';
  let pendingSong = null, running = false;

  function imageFile(file) {
    if (!file?.size) return false;
    return file.type
      ? /^image\/(png|jpe?g|gif|webp|bmp|avif|apng)$/i.test(file.type)
      : /\.(png|jpe?g|gif|webp|bmp|avif)$/i.test(file.name);
  }

  function update() {
    const {hint, limit} = albums[mode];
    const count = entries.length;
    pressed($('couple'), mode === 'couple');
    pressed($('slides'), mode === 'slides');
    $('buildHint').textContent = t(hint);
    $('imageCount').textContent = count + ' / ' + limit;
    $('addPhotos').disabled = count >= limit;
    $('startOver').disabled = !count;
    $('makeStory').disabled = running || count < 2 || count > limit;
    pictures.classList.toggle('pair', mode === 'couple' && count <= limit);
    $('storySong').hidden = $('storyAudio').value !== 'upload';
    $('storySong').lastElementChild.textContent = pendingSong?.name || t('addTrack');
    status.textContent = count > limit ? t('invalidAlbum') : '';
  }

  function clearPhotos() {
    for (const entry of entries) URL.revokeObjectURL(entry.url);
    entries.length = 0;
    pictures.replaceChildren();
  }

  function movePhoto(index, delta) {
    const [entry] = entries.splice(index, 1);
    entries.splice(index + delta, 0, entry);
    renderList();
  }

  function removePhoto(index) {
    const [entry] = entries.splice(index, 1);
    URL.revokeObjectURL(entry.url);
    renderList();
  }

  function photoButton(bar, label, graphic, handler) {
    const button = document.createElement('button');
    const symbol = document.createElement('i');
    button.title = t(label);
    button.setAttribute('aria-label', button.title);
    button.onclick = handler;
    symbol.dataset.i = graphic;
    icon(symbol, graphic);
    button.append(symbol);
    bar.append(button);
    return button;
  }

  function renderList() {
    pictures.replaceChildren();
    entries.forEach(({url, file}, index) => {
      const tile = document.createElement('div'), bar = document.createElement('div');
      const image = new Image(), number = document.createElement('b');
      image.src = url;
      image.alt = file.name;
      image.draggable = false;
      number.textContent = String(index + 1).padStart(2, '0');
      photoButton(bar, 'earlier', 'left', () => movePhoto(index, -1)).disabled = index === 0;
      photoButton(bar, 'later', 'right', () => movePhoto(index, 1)).disabled = index === entries.length - 1;
      photoButton(bar, 'removePhoto', 'close', () => removePhoto(index));
      tile.append(image, number, bar);
      pictures.append(tile);
    });
    update();
  }

  function addPhotos(files) {
    if (!files.every(imageFile) || entries.length + files.length > albums[mode].limit) {
      status.textContent = t('invalidAlbum');
      return;
    }
    for (const file of files) entries.push({file, url: URL.createObjectURL(file)});
    renderList();
  }

  function open(request, files) {
    const previous = current();
    mode = request || previous.mode || 'slides';
    const editing = !files && previous.files.length > 1 && mode === previous.mode;
    editingMode = editing ? mode : null;
    clearPhotos();
    pendingSong = null;
    originalTitle = config.title;
    const count = files?.length || previous.files.length;
    $('storyText').value = originalTitle || (!editing && mode === 'couple' ? t('pairWish') : '');
    $('storyBlend').value = editing ? config.transition : 'fade';
    $('storySeconds').value = editing ? config.duration : Math.min(60, Math.max(12, count * 3));
    $('storyAudio').value = 'keep';
    panel.showModal();
    update();
    const reuse = mode === 'couple' && previous.files.length > albums.couple.limit ? [] : previous.files;
    addPhotos(files || reuse);
  }

  function setMode(value) {
    const field = $('storyText');
    if (!originalTitle && (!field.value || field.value === t('pairWish'))) {
      field.value = value === 'couple' ? t('pairWish') : '';
    }
    mode = value;
    update();
  }

  async function buildStory() {
    if (running) return;
    const duration = $('storySeconds').valueAsNumber, audio = $('storyAudio').value;
    if (!Number.isInteger(duration) || duration < 5 || duration > 60) {
      status.textContent = t('badTime');
      return;
    }
    if (audio === 'upload' && !pendingSong) {
      $('pickSong').click();
      return;
    }

    // Reordering an existing album must keep the user's framing and effects.
    const preserveFrame = editingMode === mode;
    const settings = {duration, albumMode: mode, transition: $('storyBlend').value, title: $('storyText').value};
    if (!preserveFrame) Object.assign(settings, albums[mode].style);
    const files = entries.map(entry => entry.file);
    const progress = count => { status.textContent = t('busyAlbum') + ' ' + count + ' / ' + files.length; };
    const controls = Array.from(panel.querySelectorAll('button,input,select')).filter(el => !el.disabled);
    running = true;
    panel.setAttribute('aria-busy', 'true');
    for (const control of controls) control.disabled = true;
    try {
      progress(0);
      const built = await onBuild({files, settings, audio, track: pendingSong, progress, preserveFrame});
      if (built) panel.close();
      else status.textContent = t('invalid');
    } finally {
      running = false;
      panel.removeAttribute('aria-busy');
      for (const control of controls) control.disabled = false;
    }
  }

  $('photoStory').onclick = $('editPhotos').onclick = () => open();
  $('couple').onclick = () => setMode('couple');
  $('slides').onclick = () => setMode('slides');
  $('makeStory').onclick = buildStory;
  $('addPhotos').onclick = () => $('pickPhotos').click();
  $('pickPhotos').onchange = ({target}) => {
    const files = Array.from(target.files);
    target.value = '';
    addPhotos(files);
  };
  $('startOver').onclick = () => { clearPhotos(); update(); };
  $('storyAudio').onchange = () => {
    update();
    if (!pendingSong && $('storyAudio').value === 'upload') $('pickSong').click();
  };
  $('storySong').onclick = () => $('pickSong').click();
  $('pickSong').onchange = ({target}) => {
    pendingSong = target.files[0] || null;
    target.value = '';
    update();
  };
  panel.oncancel = event => { if (running) event.preventDefault(); };
  panel.onclose = () => { clearPhotos(); pendingSong = null; };
  panel.ondrop = event => {
    event.preventDefault();
    event.stopPropagation();
    if (!running) addPhotos(Array.from(event.dataTransfer.files));
  };

  // Decode one photo at a time to avoid holding a full-resolution album in memory.
  async function decode(files, positions, valid, progress) {
    if (files.length < 2 || files.length > albums.slides.limit || !files.every(imageFile)) {
      throw new Error('Invalid album');
    }
    const photos = [];
    for (const file of files) {
      if (!valid()) throw new Error('Superseded album');
      const img = new Image(), url = URL.createObjectURL(file);
      try {
        img.src = url;
        await img.decode();
        const scale = Math.min(1, 1440 / Math.max(img.naturalWidth, img.naturalHeight));
        const source = document.createElement('canvas');
        source.width = Math.max(1, Math.round(img.naturalWidth * scale));
        source.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const g = source.getContext('2d', {willReadFrequently: true});
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, 0, 0, source.width, source.height);
        let marks = positions?.[photos.length];
        if (marks === undefined) {
          try { marks = (await GlyphVision.detect(source))?.marks; }
          catch { /* Fall back to the center of the image. */ }
        }
        source.glyphMarks = marks || null;
        photos.push(source);
        progress?.(photos.length);
        await new Promise(resolve => setTimeout(resolve, 0));
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    return photos;
  }

  const templates = [
    {name: 'couple'}, {name: 'slides'},
    {name: 'hackerStory', effect: 'globe', effect2: 'irisScan', effect3: 'printScan',
      titleStyle: 'type', cameraMove: 'still', previewTime: .85},
    {name: 'birthdayStory', effect: 'embers', effect2: 'burst', effect3: 'starlight',
      titleStyle: 'pulse', cameraMove: 'still', note: 'wish'},
    {name: 'anniversaryStory', effect: 'petals', effect2: 'hearts', effect3: 'starlight',
      titleStyle: 'love', cameraMove: 'drift', note: 'anniversaryWish'},
    {name: 'cinemaStory', effect: 'reveal', effect2: 'classic', effect3: 'echo',
      titleStyle: 'rise', cameraMove: 'dolly', previewTime: 1.55},
    {name: 'starsStory', effect: 'starlight', effect2: 'orbit', effect3: 'vortex',
      titleStyle: 'fade', cameraMove: 'drift'},
    {name: 'signalStory', effect: 'wire', effect2: 'hologram', effect3: 'signal',
      titleStyle: 'type', cameraMove: 'dolly'}
  ];

  function chooseTemplate({name, effect, effect2, effect3, titleStyle, cameraMove, note}) {
    gallery.close();
    if (albums[name]) {
      open(name);
      return;
    }
    const title = config.title.trim() ? config.title : note ? t(note) : '';
    applyStyle({
      effect, palette: effects[effect], effect2, palette2: effects[effect2], effect3, palette3: effects[effect3],
      sequence: true, transition: 'fade', titleStyle, title, cameraMove
    });
    if (title) tab('letters');
    else tab('look', false);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) play(true);
  }

  const cards = templates.map(template => {
    const {name, previewTime = 2.65} = template;
    const album = albums[name];
    const button = document.createElement('button'), canvas = document.createElement('canvas');
    const title = document.createElement('strong'), meta = document.createElement('small');
    title.dataset.t = name;
    meta.dataset.t = album?.label || 'story';
    title.textContent = t(name);
    meta.textContent = t(meta.dataset.t);
    canvas.width = 336;
    canvas.height = 190;
    button.append(canvas, title, meta);
    button.onclick = () => chooseTemplate(template);
    $('galleryGrid').append(button);
    return {canvas, effect: album?.style.effect || template.effect, previewTime};
  });

  let rendered = 0, sample = null, rendering = false;
  async function renderCards() {
    if (!sample || rendering) return;
    rendering = true;
    try {
      while (gallery.open && rendered < cards.length) {
        const {canvas, effect, previewTime} = cards[rendered++];
        const cfg = {...defaults, effect, palette: effects[effect], detail: 64};
        const preview = createPortrait(canvas, cfg, null, true);
        try {
          preview.setImage(sample, demo, true);
          preview.renderAt(previewTime);
        } finally {
          preview.destroy();
        }
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
    } finally {
      rendering = false;
    }
  }

  $('gallery').onclick = () => { gallery.showModal(); renderCards(); };
  return {
    decode,
    select: files => open('slides', files),
    sample(image) { sample = image; renderCards(); }
  };
};
