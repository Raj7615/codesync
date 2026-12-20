// Persistent queue of submissions that were verified Accepted but not yet uploaded.
// Source code is never discarded on failure: it stays here until uploaded or the user removes it.
// Writes are serialized because the service worker can handle concurrent messages.

import { STORAGE_KEYS, LIMITS } from '../shared/constants.js';

let chain = Promise.resolve();
function serialized(fn) {
  const run = chain.then(fn, fn);
  chain = run.catch(() => {});
  return run;
}

async function readAll() {
  const res = await chrome.storage.local.get(STORAGE_KEYS.PENDING);
  return Array.isArray(res[STORAGE_KEYS.PENDING]) ? res[STORAGE_KEYS.PENDING] : [];
}

async function writeAll(list) {
  await chrome.storage.local.set({ [STORAGE_KEYS.PENDING]: list });
}

export function listPending() {
  return readAll();
}

/** Adds an item unless one with the same `id` exists. Returns false if the queue is full. */
export function enqueue(item) {
  return serialized(async () => {
    const list = await readAll();
    if (list.some((x) => x.id === item.id)) return true;
    if (list.length >= LIMITS.PENDING_MAX) return false;
    list.push(item);
    await writeAll(list);
    return true;
  });
}

export function updatePending(id, patch) {
  return serialized(async () => {
    const list = await readAll();
    const i = list.findIndex((x) => x.id === id);
    if (i === -1) return false;
    list[i] = { ...list[i], ...patch };
    await writeAll(list);
    return true;
  });
}

export function removePending(id) {
  return serialized(async () => {
    const list = await readAll();
    await writeAll(list.filter((x) => x.id !== id));
  });
}
