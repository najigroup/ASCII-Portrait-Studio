// Verify the title layer on a transparent frame using predictable font widths.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

let lines, plates, advance = .54;
const noop = () => {};
function canvas(width, height, record = false) {
  const context = {
    save: noop, restore: noop, rotate: noop, translate: noop, scale: noop, setTransform: noop,
    drawImage: noop, clearRect: noop,
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    measureText(text) {
      const size = parseFloat(this.font.split(' ')[1]);
      return { width: Array.from(text).length * advance * size };
    },
    fillRect(x, y, w, h) {
      if (record) plates.push({x, y, w, h, color: this.fillStyle});
    },
    fillText(text, x, y, limit) {
      if (record) lines.push({text, x, y, limit, color: this.fillStyle, alpha: this.globalAlpha,
        direction: this.direction, font: this.font, size: parseFloat(this.font.split(' ')[1])});
    }
  };
  return { width, height, getContext: () => context };
}
const env = { document: { createElement: () => canvas(1, 1) }, clearTimeout };
runInNewContext(readFileSync(new URL('../src/portrait.js', import.meta.url), 'utf8'), env);
const config = { title: 'یاد تو', titleStyle: 'fixed', titleFont: 'auto', titleColor: '#fDd575',
  effect: 'classic', duration: 6, loop: true, detail: 50, particles: false, transparent: true };
const frame = canvas(360, 640, true);
const engine = env.createPortrait(frame, config, null, true);
engine.setImage({naturalWidth: 40, naturalHeight: 40});
function draw(time = 1) {
  lines = []; plates = [];
  engine.renderAt(time);
  return lines[0];
}
const original = draw();
assert.equal(original.direction, 'rtl');
assert.equal(original.color, config.titleColor);
assert.match(original.font, /Arabic/);
assert.match(engine.toSVG(), /direction="rtl" fill="#fDd575"/);
for (const [family, expected] of Object.entries({
  sans: 'Arial', serif: 'Georgia', mono: 'Liberation Mono', arabic: 'Arabic', custom: 'UserGlyph'
})) {
  config.titleFont = family;
  assert.ok(draw().font.includes(expected));
  assert.ok(engine.toSVG().includes(expected));
}
const narrow = draw().limit;
advance = .7;
engine.colorize(); // Same family with a newly loaded face.
assert.ok(draw().limit > narrow);
config.titleSize = 1.8;
assert.ok(draw().size > original.size);
config.titleSize = .6;
assert.ok(draw().size < original.size);
config.titleColor = '#101010';
assert.equal(draw().color, '#101010');
assert.match(plates[0].color, /^#f/);
config.titleColor = '#fff" onload="unsafe';
config.titleFont = 'unsafe';
draw();
assert.doesNotMatch(engine.toSVG(), /unsafe/);

config.titleStyle = 'rise';
assert.equal(draw(0), undefined);
const entering = draw(.24), resting = draw();
assert.ok(entering.y > resting.y && entering.alpha < resting.alpha);
assert.equal(draw(6), undefined);
config.titleStyle = 'pulse';
const pulse = draw(0);
assert.ok(draw(1).size < pulse.size);
assert.deepEqual(draw(6), pulse);
config.titleSize = 1.8;
for (const [w, h] of [[360, 640], [640, 360], [420, 420]]) {
  frame.width = w; frame.height = h; engine.layout();
  for (const style of ['love', 'type', 'rise', 'pulse']) {
    for (const position of ['top', 'center', 'bottom']) {
      config.title = 'سلام '.repeat(12);
      config.titleStyle = style;
      config.titlePosition = position;
      draw(3.2);
      const plate = plates[0];
      assert.ok(plate.x > 0 && plate.x + plate.w < w && plate.y > 0 && plate.y + plate.h < h);
      assert.ok(lines.every(({x, y, limit}) => x - limit / 2 >= 0 && x + limit / 2 <= w && y > 0 && y < h));
      assert.doesNotMatch(engine.toSVG(), /NaN|Infinity|undefined/);
    }
  }
}
engine.destroy();
console.log('Passed font, color, size, animation and title layout checks.');
