import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source = readFileSync(new URL('../src/history.js', import.meta.url), 'utf8');
const env = {};
runInNewContext(source, env);
let zoom = 1;
const edits = env.createEditHistory(() => ({zoom}), 2);
function change(value, key) {
  edits.record(key);
  zoom = value;
}

assert.equal(edits.undo(), null);
assert.equal(edits.canUndo, false);
change(1.1, 'wheel');
change(1.3, 'wheel');
edits.endGroup('wheel');
change(1.5, 'wheel');
zoom = edits.undo().zoom;
assert.equal(zoom, 1.3);
zoom = edits.undo().zoom;
assert.equal(zoom, 1);
assert.equal(edits.canRedo, true);
zoom = edits.redo().zoom;
assert.equal(zoom, 1.3);

// A delayed wheel timer should leave a new pinch gesture alone.
change(2, 'pinch');
edits.endGroup('wheel');
change(2.5, 'pinch');
assert.equal(edits.canRedo, false);
assert.equal(edits.undo().zoom, 1.3);
edits.clear();
assert.equal(edits.canUndo, false);
assert.equal(edits.redo(), null);

change(1);
change(1.5);
change(2);
assert.equal(edits.undo().zoom, 1.5);
assert.equal(edits.undo().zoom, 1);
assert.equal(edits.canUndo, false);
console.log('Passed grouped edits, undo, redo and history limit checks.');
