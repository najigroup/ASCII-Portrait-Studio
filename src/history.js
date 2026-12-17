'use strict';

// A drag, pinch or text edit can emit many input events before it ends.
function createEditHistory(snapshot, limit = 48) {
  const past = [], future = [];
  let group = null;

  function record(key = null) {
    if (key && key === group) return;
    past.push(snapshot());
    if (past.length > limit) past.shift();
    future.length = 0;
    group = key;
  }

  function endGroup(key = group) {
    if (key === group) group = null;
  }

  function move(from, to) {
    if (!from.length) return null;
    to.push(snapshot());
    endGroup();
    return from.pop();
  }

  function clear() {
    past.length = 0;
    future.length = 0;
    endGroup();
  }

  return {
    record, endGroup, clear,
    undo: () => move(past, future),
    redo: () => move(future, past),
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; }
  };
}
