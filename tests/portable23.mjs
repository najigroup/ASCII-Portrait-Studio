// Albums must survive a round trip without trusting MIME metadata, filenames
// or script-like text. Run with node tests/portable23.mjs.
import assert from 'node:assert/strict';
import { File } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const window = {};
const dimensions = [];
const document = {
  querySelector() { return null; },
  getElementById() { return null; },
  createElement() {
    let source;
    return {
      getContext: () => ({
        drawImage(item) { source = item; },
        getImageData() { return {data: [0, 0, 0, source.alpha ?? 255]}; }
      }),
      toDataURL(type) {
        dimensions.push(this.width, this.height);
        return 'data:' + type + ';base64,' + btoa(source.label);
      }
    };
  }
};
function createAlbum(photos, config) {
  return {photos, mode: config.albumMode};
}
function createPortrait(canvas, config) {
  return {setImage(source, marks, sample) { Object.assign(canvas, {source, config, marks, sample}); }};
}
runInNewContext(readFileSync(new URL('../src/portable.js', import.meta.url), 'utf8'),
  {window, Blob, File, atob, btoa, document, createAlbum, createPortrait});
const {save, open, viewer, savePreset, readPreset} = window.GlyphProject;
const invalid = {code: 'PROJECT_INVALID'};
const media = {code: 'PROJECT_MEDIA'};
const fontError = {code: 'PROJECT_FONT'};
const json = value => new Blob([JSON.stringify(value)]);
const plain = value => JSON.parse(JSON.stringify(value));
const marks = [[.27, .33], [.59, .34], [.44, .7]];
const config = {
  effect: 'globe', effect2: 'irisScan', effect3: 'printScan', albumMode: 'couple',
  titleFont: 'custom', titleColor: '#fF97bd', titleSize: 1.8, titleStyle: 'pulse',
  title: 'چشم‌ها · Été 💚 </script><script>☀'
};
const file = new File(['GIF89a', 'first'], 'original.gif', {type: 'video/webm'});
const extra = new File([Uint8Array.of(255, 216, 255), new Uint8Array(786432), 'tail'],
  'private.jpg', {type: 'text/plain'});
const track = new File(['OggS', 'music'], 'song.ogg');
const font = new File(['wOF2', 'font'], 'secret.woff2');
const album = {config, file, extras: [extra], track, font, albumMarks: [marks, null]};
const blob = await save(album);
const decoded = await open(blob);
assert.deepEqual(plain(decoded.config), {...config, beat: 0});
assert.deepEqual(plain(decoded.albumMarks), [marks, null]);
assert.equal(decoded.extras.length, 1);
assert.equal(decoded.file.type, 'image/gif');
assert.equal(decoded.extras[0].type, 'image/jpeg');
assert.equal(decoded.track.type, 'audio/ogg');
assert.equal(decoded.font.type, 'font/woff2');
for (const [source, copy] of [[file, decoded.file], [extra, decoded.extras[0]],
  [font, decoded.font], [track, decoded.track]]) {
  assert.notEqual(copy.name, source.name);
  assert.deepEqual(await copy.arrayBuffer(), await source.arrayBuffer());
}
const fullConfig = {...config, albumMode: 'slides', titleFont: 'auto', titleStyle: 'rise', titleSize: .6};
const slides = Array.from({length: 11}, (_, i) => new Blob(['GIF87a', String(i)]));
const full = await open(await save({config: fullConfig, file, extras: slides}));
assert.equal(full.extras.length, 11);
for (const [i, photo] of full.extras.entries()) assert.equal(await photo.text(), 'GIF87a' + i);

// A 2.2 project has no extra photo assets or per-photo landmarks.
const legacy = json({format: 'glyph-studio', version: 2, config: {title: 'قدیم'}, marks: null,
  sample: false, cut: false, assets: {file: 6, track: 0, font: 0}, chunks: [btoa('GIF89a')]});
const old = await open(legacy, {albumMode: 'slides'});
assert.equal(old.extras.length, 0);
assert.equal(old.albumMarks, null);
assert.equal(old.config.albumMode, 'slides');
assert.equal(await old.file.text(), 'GIF89a');

const video = new Blob(['abcdftypmp42'], {type: 'image/png'});
for (const change of [{extras: [video]}, {file: video}, {extras: [new Blob(['<svg>'])]}]) {
  await assert.rejects(save({...album, ...change}), media);
}
for (const change of [{sample: true}, {cut: true}, {extras: [file, file], albumMarks: null},
  {extras: [...slides, file], albumMarks: null, config: fullConfig}, {albumMarks: [marks]},
  {albumMarks: [marks, [[.2, .4], [.4, .4], [.3, .2]]]}]) {
  await assert.rejects(save({...album, ...change}), invalid);
}
await assert.rejects(save({...album, font: null}), fontError);
const wire = JSON.parse(await (await save({config: fullConfig, file, extras: [file]})).text());
await assert.rejects(open(json({...wire, extras: [0]})), {code: 'PROJECT_SIZE'});
await assert.rejects(open(json({...wire, extras: [1.5]})), {code: 'PROJECT_SIZE'});
await assert.rejects(open(json({...wire, extras: null})), invalid);
await assert.rejects(open(json({...wire, config})), fontError);
await assert.rejects(open(json({...wire, cut: true})), invalid);
await assert.rejects(open(json({...wire, albumMarks: [null, 'invalid']})), invalid);
await assert.rejects(open(json({...wire, chunks: [wire.chunks[0], btoa('abcdftypmp4')]})), media);
await assert.rejects(open(blob.slice(0, -4)), invalid);
const {title, ...style} = config;
assert.deepEqual(plain(await readPreset(savePreset({...config, file, photos: [file], albumMarks: [marks]}))), style);
for (const patch of [{albumMode: 'bad'}, {titleFont: 'url(file)'}, {titleColor: '#FFF'},
  {titleSize: 1.81}, {titleSize: .59}, {titleStyle: 'unknown'}]) {
  assert.throws(() => savePreset(patch), invalid);
}

// Execute the standalone viewer in a fresh context. Only the embedded
// functions can reconstruct the album and the on-screen title.
const sources = [{width: 3500, height: 900, label: 'a', glyphMarks: marks},
  {width: 800, height: 1200, label: 'b', alpha: 30}];
const result = await viewer({photos: sources}, config, null, false, font);
const html = await result.text();
assert.ok(Math.max(...dimensions) <= 2200);
assert.equal((html.match(/<script>/g) || []).length, 1);
assert.equal((html.match(/<\/script>/g) || []).length, 1);
assert.ok(html.includes('data:font/woff2;base64,'));
assert.ok(!html.includes(font.name));
assert.ok(!html.includes(config.title));
class Image {
  async decode() { this.ready = true; }
}
async function runViewer(page) {
  const script = page.match(/<script>([\s\S]+?)<\/script>/)[1];
  const canvas = {};
  await runInNewContext(script, {Image, document: {querySelector: () => canvas, addEventListener() {}}});
  return canvas;
}
const restored = await runViewer(html);
assert.equal(restored.config.title, config.title);
assert.equal(restored.source.mode, 'couple');
const [first, second] = restored.source.photos;
assert.ok(first.ready && second.ready);
assert.deepEqual(plain(first.glyphMarks), marks);
assert.equal(second.glyphMarks, null);
assert.equal(first.src, 'data:image/jpeg;base64,' + btoa('a'));
assert.equal(second.src, 'data:image/png;base64,' + btoa('b'));
const solo = await runViewer(await (await viewer(sources[0], {}, null, true)).text());
assert.equal(solo.source.src, first.src);
assert.equal(solo.sample, true);
await assert.rejects(viewer({photos: sources}, config, null, false), fontError);
console.log('Passed album, shared preset, project and standalone viewer checks.');
