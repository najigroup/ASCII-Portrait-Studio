// Standalone offline checks. Run with node tests/score.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../src/media.js', import.meta.url), 'utf8');
const window = new EventTarget(), document = Object.assign(new EventTarget(), {hidden: false});
const voices = new Set();
let contexts = 0, allocations = 0;
const env = {window, document, AbortController, setTimeout, clearTimeout, performance, Math};
runInNewContext(source, env);
const m = window.GlyphMedia;
assert.equal(m.score('off'), true);
assert.equal(m.score('synth', 6, 1), false);
assert.equal(m.hasAudio, false);

class Audio {
  constructor() { contexts++; this.state = 'running'; this.currentTime = 0; }
  createGain() {
    return {gain: {setTargetAtTime(v) { this.value = v; }}, connect() {}, disconnect() {}};
  }
  createBufferSource() {
    return {
      start(t, offset) { this.offset = offset; voices.add(this); },
      stop() { assert.ok(voices.delete(this)); },
      connect(node) { this.output = node; }, disconnect() {}
    };
  }
  createBuffer(numberOfChannels, length, sampleRate) {
    allocations++;
    const data = Array.from({length: numberOfChannels}, () => new Float32Array(length));
    return {numberOfChannels, length, sampleRate, duration: length / sampleRate,
      getChannelData: ch => data[ch]};
  }
  async decodeAudioData() {
    const b = this.createBuffer(2, 44100, 44100);
    b.getChannelData(0).fill(.95);
    b.getChannelData(1).fill(-.95);
    return b;
  }
}
window.AudioContext = Audio;
assert.equal(m.score('off', 6, .75), true);
assert.equal(contexts, 0);
const waveforms = new Set();
for (const style of ['terminal', 'radar', 'synth', 'musicbox']) {
  assert.ok(m.score(style, 6, 1, true));
  assert.ok(m.hasAudio);
  const b = m.audioBuffer, pcm = b.getChannelData(0);
  assert.equal(b.duration, 6);
  assert.ok(pcm[0] === 0 && pcm.at(-1) === 0);
  assert.ok(pcm.every(x => Math.abs(x) <= .341));
  assert.ok(pcm.some(x => Math.abs(x) > .3));
  assert.ok(m.beat(1) > 0 && m.beat(1) <= 1);
  assert.equal(m.beat(1), m.beat(7));
  waveforms.add(pcm[4321]);
  assert.ok(m.score(style, 6, 1, false));
  assert.notDeepEqual(m.audioBuffer.getChannelData(0), pcm);
  assert.ok(m.score(style, 6, 1, true));
  assert.deepEqual(m.audioBuffer.getChannelData(0), pcm);
}
assert.equal(waveforms.size, 4);
// Check the opening D4 and A4 notes separately from the sustained bass.
function tone(time, frequency) {
  const b = m.audioBuffer, pcm = b.getChannelData(0), rate = b.sampleRate;
  const start = Math.round(time * rate), end = start + Math.round(.15 * rate);
  let x = 0, y = 0;
  for (let i = start; i < end; i++) {
    const phase = i * 2 * Math.PI * frequency / rate;
    x += pcm[i] * Math.sin(phase);
    y += pcm[i] * Math.cos(phase);
  }
  return Math.hypot(x, y) / (end - start);
}
assert.ok(tone(.03, 293.66) > .02);
assert.ok(tone(.38, 440) > 5 * tone(.03, 440));
assert.equal(contexts, 1);
assert.equal(voices.size, 0);
m.play(true);
assert.equal(voices.size, 1);
const allocated = allocations;
for (let i = 0; i < 50; i++) m.score('musicbox', 6, .5, true);
assert.equal(allocations, allocated);
assert.equal([...voices][0].output.gain.value, .5);
await m.seek(4.5);
assert.ok(Math.abs([...voices][0].offset - 4.5) < .1);
const file = new Blob(['test audio']);
await m.music(file);
assert.equal(m.track, file);
assert.equal(voices.size, 2);
const mix = m.audioBuffer;
assert.equal(m.audioBuffer, mix);
assert.equal(mix.numberOfChannels, 2);
assert.equal(mix.duration, 6);
assert.ok(mix.getChannelData(0).every(x => x > 0 && x < 1));
assert.ok(mix.getChannelData(1).every(x => x < 0 && x > -1));
m.muted = true;
assert.equal(voices.size, 0);
m.muted = false;
assert.equal(voices.size, 2);
document.hidden = true;
document.dispatchEvent(new Event('visibilitychange'));
assert.equal(voices.size, 0);
document.hidden = false;
document.dispatchEvent(new Event('visibilitychange'));
assert.equal(voices.size, 2);
assert.ok(m.score('off'));
assert.equal(m.track, file);
assert.equal(m.audioBuffer.duration, 1);
assert.equal(voices.size, 1);
await m.music(null);
assert.equal(voices.size, 0);
assert.equal(m.audioBuffer, null);
for (const length of [5, 60]) {
  assert.ok(m.score('musicbox', length, .5, true));
  const b = m.audioBuffer, pcm = b.getChannelData(0);
  assert.equal(b.duration, length);
  assert.ok(pcm[0] === 0 && pcm.at(-1) === 0);
  assert.ok(pcm.every(x => Math.abs(x) <= .171));
  assert.ok(m.beat(length - .25) > 0);
}
assert.ok(m.score('off'));
console.log('Passed score, mix, timing and playback checks.');
