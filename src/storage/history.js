// Activity history and aggregate stats. Capped so storage cannot grow without bound.

import { STORAGE_KEYS, LIMITS } from '../shared/constants.js';

/**
 * Entry shape (populated by the Phase 5 pipeline):
 * { id, at (ISO string), platform, problem, language, status: 'success'|'failed'|'skipped',
 *   error?, fileUrl? }
 */
export async function listHistory() {
  const res = await chrome.storage.local.get(STORAGE_KEYS.HISTORY);
  return Array.isArray(res[STORAGE_KEYS.HISTORY]) ? res[STORAGE_KEYS.HISTORY] : [];
}

export async function addHistoryEntry(entry) {
  const list = await listHistory();
  list.unshift(entry); // newest first
  if (list.length > LIMITS.HISTORY_MAX) list.length = LIMITS.HISTORY_MAX;
  await chrome.storage.local.set({ [STORAGE_KEYS.HISTORY]: list });

  if (entry.status === 'success') {
    const stats = await getStats();
    stats.successCount += 1;
    stats.lastStatus = { status: 'success', at: entry.at, problem: entry.problem };
    await chrome.storage.local.set({ [STORAGE_KEYS.STATS]: stats });
  } else if (entry.status === 'failed') {
    const stats = await getStats();
    stats.lastStatus = { status: 'failed', at: entry.at, problem: entry.problem, error: entry.error };
    await chrome.storage.local.set({ [STORAGE_KEYS.STATS]: stats });
  }
}

export async function getStats() {
  const res = await chrome.storage.local.get(STORAGE_KEYS.STATS);
  const s = res[STORAGE_KEYS.STATS];
  return {
    successCount: Number.isInteger(s?.successCount) ? s.successCount : 0,
    lastStatus: s?.lastStatus ?? null
  };
}

/** Clears the activity list only. The lifetime success counter is kept. */
export async function clearHistory() {
  await chrome.storage.local.remove(STORAGE_KEYS.HISTORY);
}
