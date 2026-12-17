// The exported viewer embeds this function verbatim. Keep it self-contained.
function createAlbum(images, config) {
  'use strict';
  if (!Array.isArray(images) || images.length < 2 || images.length > 12)
    throw new RangeError('Choose between 2 and 12 photos.');
  const size = 1024;
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const ease = x => x * x * (3 - 2 * x);
  function surface() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const g = canvas.getContext('2d', {willReadFrequently: true});
    g.scale(size, size);
    return g;
  }
  const sources = images.map(image => {
    const w = image.naturalWidth || image.width, h = image.naturalHeight || image.height;
    if (!(w > 0 && h > 0 && Number.isFinite(w + h))) throw new Error('Photo not decoded.');
    const marks = image.glyphMarks;
    if (Array.isArray(marks) && marks.length === 3 && marks.every(p =>
      Array.isArray(p) && p.length === 2 && p.every(v => Number.isFinite(v) && v >= 0 && v <= 1))) {
      const [[a,b],[c,d],[,chin]] = marks, y = (b + d) / 2;
      if (c > a && chin > y) return {
        image, w, h, x: (a + c) / 2, y, eyes: (c - a) * w, jaw: (chin - y) * h
      };
    }
    return {image, w, h, x: .5, y: .39};
  });
  const out = surface(), album = out.canvas;
  album.photos = images;

  // Aim for the same eye line on both sides, allowing space below the chin.
  // Limit magnification for full-body photos and keep unmarked scenes wide.
  function photo(g, source, side) {
    const {image, w, h, x, y, eyes, jaw} = source;
    const pair = side !== undefined, left = side ? .5 : 0;
    const width = pair ? .5 : 1, height = pair ? .65 : 1, top = pair ? .08 : 0;
    const cover = Math.max(width / w, height / h);
    let scale = pair ? Math.max(width / w, .532 / h) : Math.min(cover, 1.22 / Math.max(w, h));
    if (eyes) {
      const best = Math.min((pair ? .142 : .205) / eyes, (pair ? .235 : .35) / jaw);
      scale = clamp(best, cover * (pair ? .82 : .85), cover * 2.2);
    }
    const sw = w * scale, sh = h * scale;
    const anchorX = pair ? (side ? .71 : .29) : .5;
    const anchorY = pair ? .36 : .392;
    const dx = sw < width ? left + (width - sw) / 2 : clamp(anchorX - x * sw, left + width - sw, left);
    const dy = sh < height ? top + (height - sh) / 2 : clamp(anchorY - y * sh, top + height - sh, top);
    g.drawImage(image, dx, dy, sw, sh);
  }

  function heart(g) {
    g.beginPath();
    g.moveTo(.5, .946);
    g.bezierCurveTo(.444, .854, .031, .596, .031, .34);
    g.bezierCurveTo(.031, .063, .333, .018, .5, .222);
    g.bezierCurveTo(.667, .018, .969, .063, .969, .34);
    g.bezierCurveTo(.969, .596, .556, .854, .5, .946);
    g.closePath();
  }
  function together(g) {
    g.save();
    heart(g);
    g.clip();
    g.fillStyle = '#180813';
    g.fillRect(0, 0, 1, 1);
    // Clip each half in place. Never allocate a full-size canvas per photo.
    for (let side = 0; side < 2; side++) {
      g.save();
      g.beginPath();
      g.rect(side / 2, 0, .5, 1);
      g.clip();
      photo(g, sources[side], side);
      g.restore();
    }
    const seam = g.createLinearGradient(.438, 0, .562, 0);
    seam.addColorStop(0, '#13081700');
    seam.addColorStop(.5, '#130817da');
    seam.addColorStop(1, '#13081700');
    g.fillStyle = seam;
    g.fillRect(0, 0, 1, 1);
    const shade = g.createLinearGradient(0, .139, 0, .671);
    shade.addColorStop(0, '#180813');
    shade.addColorStop(.105, '#18081300');
    shade.addColorStop(.694, '#18081300');
    shade.addColorStop(1, '#180813');
    g.fillStyle = shade;
    g.fillRect(0, 0, 1, 1);
    g.restore();
    // A broad two-tone outline stays visible after glyph downsampling.
    heart(g);
    g.lineWidth = .032;
    g.strokeStyle = '#963458';
    g.stroke();
    g.lineWidth = .014;
    g.strokeStyle = '#ffd8e5';
    g.stroke();
  }

  // Only the outgoing and incoming crop need to remain at working resolution.
  const cache = new Map();
  function layer(key) {
    let g = cache.get(key);
    if (!g) {
      if (cache.size === 2) {
        const oldest = cache.keys().next().value;
        g = cache.get(oldest);
        cache.delete(oldest);
        g.clearRect(0, 0, 1, 1);
      } else g = surface();
      g.imageSmoothingQuality = 'high';
      if (key === 'pair') together(g);
      else photo(g, sources[key]);
    }
    cache.delete(key);
    cache.set(key, g);
    return g.canvas;
  }
  let previous;
  album.frameAt = seconds => {
    const duration = Number.isFinite(config.duration) && config.duration > 0 ? config.duration : 6;
    const time = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
    const couple = config.albumMode === 'couple' && images.length === 2;
    const count = couple ? 3 : images.length;
    const progress = count * (config.loop ? time % duration : Math.min(time, duration)) / duration;
    const slot = Math.min(count - 1, Math.floor(progress));
    const local = progress - slot;
    const motion = Number.isFinite(config.motion) ? clamp(config.motion, 0, 1.5) : 1;
    const blend = ['cut','wipe'].includes(config.transition) ? config.transition : 'fade';
    const span = Math.min(.26, .45 * count / duration);
    const amount = (config.loop || slot + 1 < count) && blend !== 'cut' ?
      ease(clamp((local - 1 + span) / span, 0, 1)) : 0;
    const key = [couple, slot, motion, motion ? local : 0, blend, amount].join('/');
    if (key === previous) return false;

    function draw(index, u) {
      const pair = couple && index === 2;
      const p = ease(u);
      const zoom = 1 + motion * (pair ? .023 * p : .065 * (index % 2 ? 1 - p : p));
      const x = (1 - zoom) * (pair ? .5 : index % 2 ? .64 : .36);
      out.drawImage(layer(pair ? 'pair' : index), x, (1 - zoom) * .41, zoom, zoom);
    }
    out.clearRect(0, 0, 1, 1);
    out.save();
    if (blend === 'fade') out.globalAlpha = 1 - amount;
    draw(slot, local);
    if (amount > 0) {
      if (blend === 'wipe') {
        out.beginPath();
        out.rect(0, 0, amount, 1);
        out.clip();
        out.clearRect(0, 0, 1, 1);
      } else {
        // Add both weighted premultiplied images, including transparent edges.
        out.globalCompositeOperation = 'lighter';
        out.globalAlpha = amount;
      }
      draw((slot + 1) % count, 0);
    }
    out.restore();
    previous = key;
    return true;
  };
  album.frameAt(0);
  return album;
}
