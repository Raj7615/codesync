// Secrets (GitHub token) storage.
//
// Honest security note: browsers have no hardware-backed keystore for extensions.
// chrome.storage.local is plaintext on disk. What we DO guarantee:
//   1. Content scripts (which run in web pages' processes) cannot read storage,
//      because the worker restricts the area to trusted contexts (see lockStorageAccess).
//   2. The popup never receives the token; it asks the worker to act.
//   3. "Disconnect GitHub" deletes the token locally (Phase 3 also revokes it at GitHub).

import { STORAGE_KEYS } from '../shared/constants.js';

/**
 * By default storage.local is readable from content scripts. Restrict it so a compromised
 * content script (or anything in a page's process) cannot read tokens or code.
 * Must be called by the service worker on every start.
 */
export async function lockStorageAccess() {
  const level = { accessLevel: 'TRUSTED_CONTEXTS' };
  await chrome.storage.local.setAccessLevel(level);
  if (chrome.storage.session) await chrome.storage.session.setAccessLevel(level);
  if (chrome.storage.sync) await chrome.storage.sync.setAccessLevel(level);
}

export async function getSecrets() {
  const res = await chrome.storage.local.get(STORAGE_KEYS.SECRETS);
  return res[STORAGE_KEYS.SECRETS] ?? {};
}

export async function setSecrets(secrets) {
  await chrome.storage.local.set({ [STORAGE_KEYS.SECRETS]: secrets });
}

export async function clearSecrets() {
  await chrome.storage.local.remove(STORAGE_KEYS.SECRETS);
}

export async function hasGithubToken() {
  const s = await getSecrets();
  return typeof s.githubToken === 'string' && s.githubToken.length > 0;
}
