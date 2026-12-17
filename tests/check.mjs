// Run with node tests/check.mjs. No browser, local server or packages required.
import assert from 'node:assert/strict';
import { File } from 'node:buffer';
import { readFileSync, readdirSync } from 'node:fs';
import { Script, createContext } from 'node:vm';
import './score.mjs';
import './history.mjs';
import './drafts.mjs';
import './titles.mjs';
import './portable23.mjs';
import './album.mjs';
import './presets.mjs';
import { checkCinema } from './cinema.mjs';

const root = new URL('../', import.meta.url);
const read = file => readFileSync(new URL(file, root), 'utf8');
function compile(code, filename) {
  const script = new Script(code, { filename });
  const network = /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|RTCPeerConnection|import)\s*\(/;
  assert.ok(!network.test(code), `Check network access in ${filename}`);
  return script;
}

const modules = new Map();
for (const name of readdirSync(new URL('src/', root))) {
  if (name.endsWith('.js')) modules.set(name, compile(read('src/' + name), name));
}

// Inspect the shipped page separately. Build parity is checked by node build.mjs --check.
let scripts = 0;
const page = read('index.html').replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi,
  (_, attrs, code) => {
    assert.doesNotMatch(attrs, /\bsrc\s*=/i);
    compile(code, 'index.html script ' + ++scripts);
    return '';
  });
assert.ok(page.includes('font-family:Arabic') && page.includes('#stage{') && page.includes('[hidden]{display:none!important}'), 'Missing base CSS');
assert.equal(scripts, modules.size, 'The bundle must include all editor scripts');
assert.ok(page.includes('Glyph ' + read('VERSION').trim() + ' • ASCII Portrait Studio'));
const policy = page.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/i)?.[1];
assert.match(policy, /default-src 'none'(?:;|$)/);
assert.match(policy, /connect-src 'none'(?:;|$)/);
assert.ok(!/@import\b|\ssrcset\s*=/i.test(page), 'Unexpected CSS import or srcset');
for (const [, url] of page.matchAll(/(?:\s(?:src|href|poster)\s*=|\burl\()\s*["']?([^\s"')>]+)/gi)) {
  assert.ok(/^(?:data:|#)/i.test(url), 'Linked asset in index.html: ' + url.slice(0, 80));
}

// Run the actual browser modules with a two-pixel image and Node's native web APIs.
const env = createContext({ Blob, File, atob, btoa, AbortController, setTimeout, clearTimeout,
  document: new EventTarget() });
env.window = env;
for (const file of ['cinematic.js', 'gif.js', 'capture.js', 'portable.js']) {
  modules.get(file).runInContext(env);
}
const { GlyphExport: video, GlyphCinema: cinema, GlyphProject: project } = env;
for (const fps of [24, 30, 60]) {
  const plan = cinema.plan(3840, 2160, fps);
  assert.deepEqual(plan, cinema.plan(2160, 3840, fps));
  assert.equal(parseInt(plan.avc.slice(-2), 16), fps === 60 ? 52 : 51);
}
const limited = video.gifSize(3840, 2160, 60, 60);
assert.equal(limited.fps, 20);
assert.ok(limited.width <= 720 && limited.width * limited.height * 1200 <= 165000000);

const red = [255, 0, 0], blue = [0, 0, 255];
const colors = index => index % 2 ? [blue, red] : [red, blue];
let frames = 0, data;
const canvas = { width: 2, height: 1, getContext: () => ({ getImageData: () => ({ data }) }) };
const options = { format: 'gif', fps: 10, duration: 5, loop: true };
const { blob } = await video.record(canvas, async t => {
  await Promise.resolve();
  assert.equal(t, frames / 10);
  const [a, b] = colors(frames++);
  data = Uint8ClampedArray.of(...a, 255, ...b, 255);
}, options).promise;
assert.equal(frames, 50);
assert.equal(blob.type, 'image/gif');
const bytes = Buffer.from(await blob.arrayBuffer());
assert.equal(bytes.toString('ascii', 0, 6), 'GIF89a');
assert.equal(bytes.toString('ascii', 16, 27), 'NETSCAPE2.0');
let offset = 32;
for (let i = 0; i < frames; i++) {
  // 10 centiseconds, local two-color table, LZW codes [clear, 0, 1, end].
  const expected = Buffer.from([0x21, 0xf9, 4, 4, 10, 0, 0, 0,
    0x2c, 0, 0, 0, 0, 2, 0, 1, 0, 0x80, ...colors(i).flat(), 2, 2, 0x44, 0x0a, 0]);
  assert.deepEqual(bytes.subarray(offset, offset + expected.length), expected);
  offset += expected.length;
}
assert.equal(bytes.toString('hex', offset), '3b');
const pending = video.record(canvas, () => {}, options);
pending.cancel();
assert.equal(await pending.promise, null);
await assert.rejects(video.record(canvas, () => {}, { ...options, duration: 61 }).promise, { code: 'OPTIONS' });

// Unicode changes the byte offset where the embedded media starts.
const config = { text: 'آسمان', effect: 'wave', fps: 30 };
const saved = await project.save({ config, file: blob });
const opened = await project.open(saved);
assert.equal(opened.config.text, config.text);
assert.equal(opened.file.type, blob.type);
assert.deepEqual(Buffer.from(await opened.file.arrayBuffer()), bytes);
const invalid = JSON.parse(await saved.text());
invalid.config.fps = 0;
await assert.rejects(project.open(new Blob([JSON.stringify(invalid)])), { code: 'PROJECT_INVALID' });
await assert.rejects(project.open(saved.slice(0, -1)), { code: 'PROJECT_INVALID' });
await checkCinema(modules.get('portrait.js'), project);
console.log('Passed script, offline asset, export, cinema and project checks.');
