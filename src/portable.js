// Exports a local viewer with a freshly encoded photo and no original file metadata.
function portablePortrait(image, config, marks, sample) {
  'use strict';
  const w = image.naturalWidth, h = image.naturalHeight;
  if (!w || !h) throw new Error('Photo has not loaded');
  const scale = Math.min(1, 1800 / Math.max(w, h));
  const copy = document.createElement('canvas');
  copy.width = Math.max(1, Math.round(w * scale));
  copy.height = Math.max(1, Math.round(h * scale));
  const g = copy.getContext('2d', {willReadFrequently: true});
  g.imageSmoothingQuality = 'high';
  g.drawImage(image, 0, 0, copy.width, copy.height);
  const rgba = g.getImageData(0, 0, copy.width, copy.height).data;
  let transparent = false;
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] !== 255) { transparent = true; break; }
  }
  const url = copy.toDataURL(transparent ? 'image/png' : 'image/jpeg', 0.94);
  copy.width = copy.height = 0;
  if (!url.startsWith('data:image/')) throw new Error('Could not encode photo');

  function viewer({config, marks, sample, url}) {
    const engine = createPortrait(document.querySelector('canvas'), config);
    const photo = new Image();
    photo.onload = () => engine.setImage(photo, marks, sample);
    photo.src = url;
    document.addEventListener('keydown', async e => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.code === 'Space') {
        e.preventDefault();
        engine.play(!engine.playing);
      }
      if (e.code === 'KeyR') engine.replay();
      if (e.code === 'KeyF') {
        try {
          if (document.fullscreenElement) await document.exitFullscreen();
          else await document.documentElement.requestFullscreen?.();
        } catch { /* Fullscreen can be unavailable in an embedded viewer. */ }
      }
    });
  }

  const data = JSON.stringify({config, marks, sample: !!sample, url})
    .replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const engine = createPortrait.toString().replace(/<\/script/gi, '<\\/script');
  return new Blob([
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'">',
    '<title>Glyph | ASCII Portrait</title>',
    '<style>html,body,canvas{display:block;width:100%;height:100%;margin:0;overflow:hidden;background:#070708;touch-action:none}</style>',
    '</head><body><canvas aria-label="Animated ASCII portrait"></canvas>\n',
    '<!--\n', `MIT License

Copyright (c) 2026 Animated ASCII Portrait contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`, '-->\n',
    '<script>\n', engine, '\n(', viewer.toString(), ')(', data, ');\n<\/script></body></html>'
  ], {type:'text/html;charset=utf-8'});
}
