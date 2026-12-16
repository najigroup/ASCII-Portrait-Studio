import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const window = {};
runInNewContext(readFileSync(new URL('../src/portable.js', import.meta.url), 'utf8'), {window, Blob});
const {save, open, savePreset, readPreset} = window.GlyphProject;
const invalid = {code: 'PROJECT_INVALID'};
const json = value => new Blob([JSON.stringify(value)], {type: 'application/json'});
const style = {
  effect: 'hearts', effect2: 'petals', effect3: 'starlight',
  palette: 'gradient', palette2: 'rose', palette3: 'iris', colorA: '#001122', colorB: '#fFeEaa',
  sequence: true, transition: 'wipe', detail: 120, size: 1.1, motion: .5, speed: .8,
  brightness: 1.2, contrast: .9, sharpness: 1, glow: .2, particles: false, gaze: true,
  hud: false, density: .6, crt: true, cameraMove: 'drift', score: 'musicbox', scoreLevel: .4,
  titleStyle: 'love', titlePosition: 'center'
};
const privateSettings = {
  title: 'دوستت دارم', text: 'private', caption: 'secret', font: 'custom', chars: 'custom',
  beat: .3, duration: 20, muted: false, loop: true, rotate: 90, cutout: true, transparent: true,
  panX: 0, panY: .25, zoom: 2, resolution: 1080, fps: 30, aspect: '16:9', format: 'mp4',
  marks: [[.3,.3],[.6,.3],[.5,.7]], file: 'photo.jpg', track: 'music.mp3', assets: {}
};
const blob = savePreset({...privateSettings, ...style});
assert.ok(blob instanceof Blob);
assert.equal(blob.type, 'application/json');
const envelope = {format: 'glyph-preset', version: 1, config: style};
assert.deepEqual(JSON.parse(await blob.text()), envelope);
assert.deepEqual({...await readPreset(blob)}, style);
assert.deepEqual({...await readPreset(savePreset({glow: 0}))}, {glow: 0});
assert.throws(() => savePreset({effect: 'unknown'}), invalid);
assert.throws(() => savePreset({text: 'empty style'}), invalid);

for (const [key, value] of Object.entries(privateSettings)) {
  await assert.rejects(readPreset(json({...envelope, config: {...style, [key]: value}})), invalid);
}
for (const config of [null, [], {}, 'invalid', {unknown: 1}, {['__proto__']: {}}, {constructor: null},
  {size: '1'}, {sequence: 0}, {density: -1}, {scoreLevel: 1.2}, {effect3: ['petals']},
  {palette2: null}, {colorA: '#fff'}, {titlePosition: 'middle'}, {titleStyle: 'scroll'}]) {
  await assert.rejects(readPreset(json({...envelope, config})), invalid);
}
for (const bad of [null, [], {format: 'glyph-preset', version: 1}, {...envelope, version: '1'},
  {...envelope, format: 'glyph-studio'}, {...envelope, version: 2}, {...envelope, assets: {}}]) {
  await assert.rejects(readPreset(json(bad)), invalid);
}
await assert.rejects(readPreset(new Blob(['{'])), invalid);
await assert.rejects(readPreset(new Blob([' '.repeat(16384), blob])), invalid);

// Project titles count Unicode code points. Preserve Dari joiners and non-BMP letters.
const legacy = await save({config: {effect: 'matrix'}, sample: true});
const defaults = {title: '', titleStyle: 'type', titlePosition: 'bottom'};
assert.deepEqual({...(await open(legacy, defaults)).config}, {...defaults, effect: 'matrix', beat: 0});
await assert.rejects(readPreset(legacy), invalid);
await assert.rejects(open(blob), invalid);
for (const [titleStyle, titlePosition] of [['type','top'], ['fade','center'], ['fixed','bottom'], ['love','center']]) {
  const config = {...style, titleStyle, titlePosition, title: 'می‌خواهم'.padEnd(10) + '💚'.repeat(50)};
  const project = await save({config, sample: true});
  assert.deepEqual({...(await open(project)).config}, {...config, beat: 0});
}
for (const title of [true, null, '💚'.repeat(61), '\n', '\u007f', '\u0081', '\ud800', '\u2028']) {
  await assert.rejects(save({config: {title}, sample: true}), invalid);
}
console.log('Passed style preset, title and project compatibility checks.');
