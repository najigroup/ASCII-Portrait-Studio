import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

// Snapshot a source layer when drawImage is called, just as a browser does.
// Reusing the same working canvases must not change earlier frames.
let allocations = 0;
const document = {
  createElement(tag) {
    assert.equal(tag, 'canvas');
    allocations++;
    const stack = [];
    const canvas = {draws: [], getContext: () => g};
    const g = {
      canvas, globalAlpha: 1, globalCompositeOperation: 'source-over', clips: 0,
      save() {
        const {globalAlpha, globalCompositeOperation, clips} = this;
        stack.push({globalAlpha, globalCompositeOperation, clips});
      },
      restore() {
        assert.ok(stack.length);
        Object.assign(this, stack.pop());
      },
      clip() { this.clips++; },
      createLinearGradient() { return {addColorStop() {}}; },
      clearRect() { if (!this.clips) canvas.draws = []; },
      drawImage(source, ...args) {
        assert.ok(args.every(Number.isFinite));
        const layer = source.draws ? structuredClone(source.draws) : source.id;
        canvas.draws.push({layer, args, opacity: this.globalAlpha, mode: this.globalCompositeOperation, clips: this.clips});
      },
      stroke() { canvas.draws.push({stroke: this.strokeStyle}); }
    };
    for (const method of ['beginPath','closePath','moveTo','bezierCurveTo','scale','rect','fillRect']) {
      g[method] = (...args) => assert.ok(args.every(Number.isFinite));
    }
    return canvas;
  }
};

const script = readFileSync(new URL('../src/album.js', import.meta.url), 'utf8');
const factory = runInNewContext(script + '\ncreateAlbum', {document});
// Rehydrate using only the factory source, the same way a standalone viewer does.
const createAlbum = runInNewContext('(' + factory.toString() + ')', {document});
const slides = Array.from({length: 12}, (_, id) => ({id, width: 900, height: 900}));
const pair = [
  {id: 20, naturalWidth: 1400, naturalHeight: 900, glyphMarks: [[.42,.4],[.59,.4],[.5,.75]]},
  {id: 21, width: 800, height: 1100, glyphMarks: [[.23,.3],[.4,.31],[.31,.53]]}
];
assert.throws(() => createAlbum([], {}), {name: 'RangeError'});
assert.throws(() => createAlbum([pair[0]], {}), {name: 'RangeError'});
assert.throws(() => createAlbum([...slides, pair[0]], {}), {name: 'RangeError'});
assert.throws(() => createAlbum([{}, pair[0]], {}), /decoded/);

const config = {duration: 12, transition: 'cut', albumMode: 'slides', loop: true};
const album = createAlbum(slides, config);
assert.equal(album.photos, slides);
assert.equal(album.width, album.height);
assert.equal(album.frameAt(0), false);
const start = structuredClone(album.draws);
for (let i = 0; i < slides.length; i++) {
  assert.ok(album.frameAt(i + .5));
  assert.equal(album.draws.length, 1);
  assert.equal(album.draws[0].layer[0].layer, i);
  assert.equal(album.frameAt(i + .5), false);
}
assert.ok(album.frameAt(12));
assert.deepEqual(album.draws, start);
assert.equal(allocations, 3, 'only a pair of layers and the output canvas');
config.loop = false;
album.frameAt(100);
assert.equal(album.draws[0].layer[0].layer, 11);
config.motion = 0;
album.frameAt(1);
assert.equal(album.frameAt(1.5), false, 'skip static slides');
config.albumMode = 'couple';
album.frameAt(2.5);
assert.equal(album.draws[0].layer[0].layer, 2, 'extra photos are never discarded');

const story = {duration: 6, albumMode: 'couple', loop: true, transition: 'fade'};
const heart = createAlbum(pair, story);
const first = structuredClone(heart.draws);
assert.equal(first[0].layer[0].layer, 20);
heart.frameAt(2);
assert.equal(heart.draws[0].layer[0].layer, 21);
heart.frameAt(4);
const together = structuredClone(heart.draws);
const [a,b] = together[0].layer;
assert.deepEqual([a.layer,b.layer], [20,21]);
assert.equal(a.clips, 2);
assert.equal(b.clips, 2);
assert.ok(a.args[0] + a.args[2] * .505 < .5);
assert.ok(b.args[0] + b.args[2] * .315 > .5);
assert.equal(together[0].layer.filter(item => item.stroke).length, 2);
heart.frameAt(5.775);
assert.equal(heart.draws.length, 2);
assert.ok(heart.draws.every(item => Math.abs(item.opacity - .5) < 1e-8));
assert.equal(heart.draws[1].mode, 'lighter');
assert.equal(heart.draws[1].layer[0].layer, 20);
heart.frameAt(6);
assert.deepEqual(heart.draws, first);
heart.frameAt(4);
assert.deepEqual(heart.draws, together, 'repeatable backward seeks');
heart.frameAt(1.775);
story.transition = 'wipe';
assert.ok(heart.frameAt(1.775));
assert.equal(heart.draws.length, 2);
assert.equal(heart.draws[1].clips, 1);
assert.equal(heart.draws[1].opacity, 1);
story.loop = false;
heart.frameAt(6);
assert.equal(heart.draws.length, 1);
assert.deepEqual(heart.draws[0].layer, together[0].layer);
story.albumMode = 'slides';
assert.ok(heart.frameAt(6));
assert.equal(heart.draws[0].layer[0].layer, 21);
assert.equal(allocations, 6);
console.log('Passed slideshow, two-photo heart, loop and transition checks.');
