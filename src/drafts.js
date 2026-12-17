// One private recovery copy per editor path. Opt-in is deliberately session-only.
window.GlyphDrafts = (() => {
  'use strict';
  const table = 'drafts';

  // Open on demand. A successful put request can still be rolled back for
  // quota or storage errors, so report success only once the transaction commits.
  function transact(mode, action, signal) {
    return new Promise((resolve, reject) => {
      const request = window.indexedDB.open('glyph-studio-recovery', 1);
      let blocked = false;
      request.onblocked = () => {
        blocked = true;
        reject(new Error('Recovery storage blocked'));
      };
      request.onerror = () => reject(request.error);
      request.onupgradeneeded = () => request.result.createObjectStore(table);
      request.onsuccess = () => {
        const db = request.result;
        try {
          if (blocked || signal?.aborted) return resolve();
          const tx = db.transaction(table, mode);
          const stop = () => { try { tx.abort(); } catch {} };
          signal?.addEventListener('abort', stop, {once: true});
          tx.onabort = () => reject(tx.error || new Error('Recovery canceled'));
          const command = action(tx.objectStore(table));
          tx.oncomplete = () => {
            signal?.removeEventListener('abort', stop);
            resolve(command?.result);
          };
        } catch (error) {
          reject(error);
        } finally {
          // Close after any requests already in flight have finished.
          db.close();
        }
      };
    });
  }

  function create(makeBlob, notify = () => {}) {
    const key = window.location.pathname;
    const ticket = 'writer:' + key;
    let enabled = false, timer, controller, queue = Promise.resolve();

    function cancel() {
      clearTimeout(timer);
      controller?.abort();
      controller = null;
    }

    async function save(signal) {
      if (signal.aborted) return;
      try {
        // A second tab may start saving or delete this draft while a large
        // project is being serialized. Only the most recent writer may commit.
        const id = Date.now() + ':' + Math.random();
        await transact('readwrite', store => store.put(id, ticket), signal);
        if (signal.aborted) return;
        const blob = await makeBlob();
        if (signal.aborted || blob == null) return;
        if (!(blob instanceof Blob) || !blob.size) throw new Error('Empty recovery project');
        const time = Date.now();
        const writer = await transact('readwrite', store => {
          const check = store.get(ticket);
          check.onsuccess = () => {
            if (check.result === id) store.put({blob, time}, key);
          };
          return check;
        }, signal);
        if (signal.aborted) return;
        if (writer !== id) return enable(false);
        notify('saved', time);
      } catch {
        if (signal.aborted) return;
        enabled = false;
        notify('error');
      }
    }

    function schedule() {
      if (!enabled) return;
      cancel();
      timer = setTimeout(() => {
        controller = new AbortController();
        const {signal} = controller;
        // Never hold several copies of a large video in memory at once.
        queue = queue.then(() => save(signal));
      }, 900);
      notify('pending');
    }

    function enable(value) {
      enabled = !!value;
      if (enabled) schedule();
      else { cancel(); notify('off'); }
    }

    async function read() {
      const item = await transact('readonly', store => store.get(key));
      if (item === undefined) return null;
      if (!(item?.blob instanceof Blob) || !item.blob.size || !Number.isFinite(item.time))
        throw new Error('Invalid recovery project');
      return item;
    }

    async function clear() {
      enable(false);
      await transact('readwrite', store => {
        store.delete(ticket);
        store.delete(key);
      });
      notify('cleared');
    }

    return Object.freeze({get enabled() { return enabled; }, enable, schedule, cancel, read, clear});
  }
  return {create};
})();
