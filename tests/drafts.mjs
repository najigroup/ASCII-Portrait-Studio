import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// A deterministic clock lets us put edits and cancellation at exact points
// between serialization, issuing an IDB request and committing its result.
const timers = new Set();
const tick = () => new Promise(resolve => setImmediate(resolve));
async function advance() {
  const jobs = [...timers];
  timers.clear();
  jobs.forEach(fn => fn());
  await tick();
}

const records = new Map();
let initialized = false, opens = 0, quota = false, beforeCommit;
const db = {
  close() {},
  createObjectStore() { initialized = true; },
  transaction(name, mode) {
    assert.equal(name, 'drafts');
    const changes = new Map();
    const tx = {
      abort() { this.canceled = true; },
      objectStore() {
        return {
          put(value, key) {
            assert.equal(mode, 'readwrite');
            changes.set(key, value);
            return {result: key};
          },
          delete(key) {
            assert.equal(mode, 'readwrite');
            changes.set(key, undefined);
          },
          get(key) {
            const req = {result: records.get(key)};
            queueMicrotask(() => req.onsuccess?.());
            return req;
          }
        };
      }
    };
    queueMicrotask(() => queueMicrotask(() => {
      if ([...changes.values()].some(v => v?.blob)) {
        beforeCommit?.();
        if (quota) {
          tx.error = new Error('QuotaExceededError');
          tx.abort();
        }
      }
      if (tx.canceled) return tx.onabort();
      for (const [k,v] of changes) {
        if (v === undefined) records.delete(k);
        else records.set(k, v);
      }
      tx.oncomplete();
    }));
    return tx;
  }
};
const window = {location:{pathname:'/studio/index.html'}, indexedDB: {
  open() {
    opens++;
    const req = {result: db};
    queueMicrotask(() => {
      if (!initialized) req.onupgradeneeded();
      req.onsuccess();
    });
    return req;
  }
}};
runInNewContext(readFileSync(new URL('../src/drafts.js', import.meta.url), 'utf8'), {
  window, Blob, AbortController, setTimeout(fn, ms) {
    assert.ok(ms >= 500);
    timers.add(fn);
    return fn;
  }, clearTimeout: fn => timers.delete(fn)
});
const {create} = window.GlyphDrafts;
const project = text => new Blob([text], {type:'application/json'});
const states = [];
let count = 0, snapshot = () => project('سلام');
const draft = create(() => { count++; return snapshot(); }, (...args) => states.push(args));
assert.equal(draft.enabled, false);
draft.schedule();
await advance();
assert.equal(opens, 0);
assert.equal(await draft.read(), null);
draft.enable(true);
draft.schedule();
draft.schedule();
assert.equal(timers.size, 1);
assert.equal(count, 0);
await advance();
assert.equal(count, 1);
const saved = await draft.read();
assert.equal(await saved.blob.text(), 'سلام');
assert.deepEqual(states.at(-1), ['saved', saved.time]);
const nextSession = create(() => project('new'));
assert.equal(nextSession.enabled, false);
assert.equal((await nextSession.read()).time, saved.time);
window.location.pathname = '/other/index.html';
assert.equal(await create(() => {}).read(), null);
window.location.pathname = '/studio/index.html';

// The camera guard can decline to return a snapshot.
snapshot = () => null;
draft.schedule();
await advance();
assert.equal((await draft.read()).time, saved.time);
draft.schedule();
draft.cancel();
await advance();
assert.equal(count, 2);

// An obsolete serialization should never replace a newer snapshot.
let release;
snapshot = () => new Promise(resolve => { release = resolve; });
draft.schedule();
await advance();
snapshot = () => project('fresh');
draft.schedule();
await advance();
release(project('obsolete'));
await tick();
const text = async () => (await draft.read()).blob.text();
assert.equal(await text(), 'fresh');
snapshot = () => project('too late');
beforeCommit = () => draft.enable(false);
draft.schedule();
await advance();
assert.equal(await text(), 'fresh');
beforeCommit = null;

// Failed quota checks must not destroy the previous recovery copy.
quota = true;
draft.enable(true);
await advance();
assert.equal(draft.enabled, false);
assert.equal(states.at(-1)[0], 'error');
assert.equal(await text(), 'fresh');
quota = false;

// A manual delete in another tab wins over a long-running serialization.
snapshot = () => new Promise(resolve => { release = resolve; });
draft.enable(true);
await advance();
await nextSession.clear();
release(project('deleted'));
await tick();
assert.equal(await draft.read(), null);
assert.equal(records.size, 0);
assert.equal(draft.enabled, false);

nextSession.enable(true);
await advance();
assert.equal(await text(), 'new');
await draft.clear();
assert.equal(states.at(-1)[0], 'cleared');
assert.equal(records.size, 0);

Object.defineProperty(window, 'indexedDB', {get() { throw new Error('Access denied'); }});
draft.enable(true);
await advance();
assert.equal(draft.enabled, false);
assert.equal(states.at(-1)[0], 'error');
await assert.rejects(draft.read(), /Access denied/);
await assert.rejects(draft.clear(), /Access denied/);
console.log('Passed draft opt-in, recovery, cancellation and storage failure checks.');
