// Settings persistence. Settings are non-secret; the GitHub token lives in secrets.js.
// All writes go through the service worker; the popup never touches storage directly.

import { STORAGE_KEYS, PLATFORMS, PLATFORM_IDS } from '../shared/constants.js';
import { validateSettingsPatch, isPlainObject } from '../core/schema.js';

export const SETTINGS_VERSION = 1;

export function defaultPlatformSettings(id) {
  return {
    enabled: false,
    repoOwner: null, // null = the authenticated user (resolved in Phase 3)
    repoName: PLATFORMS[id].defaultRepo,
    visibility: 'private',
    useSubfolders: true,
    rootDir: ''
  };
}

export function defaultSettings() {
  const platforms = {};
  for (const id of PLATFORM_IDS) platforms[id] = defaultPlatformSettings(id);
  return {
    version: SETTINGS_VERSION,
    theme: 'system',
    // Worker-owned; not patchable from the popup.
    github: { connected: false, login: null },
    sync: {
      autoUpload: true,
      onlyAccepted: true, // fixed: CodeSync never uploads an unverified submission
      duplicatePolicy: 'ask',
      notifySuccess: true,
      notifyFailure: true
    },
    platforms
  };
}

/** Deep-merge `patch` over `base` for the known settings shape (plain objects only). */
export function mergeSettings(base, patch) {
  const out = structuredClone(base);
  if (patch.theme !== undefined) out.theme = patch.theme;
  if (patch.sync) Object.assign(out.sync, patch.sync);
  if (patch.platforms) {
    for (const [id, p] of Object.entries(patch.platforms)) {
      out.platforms[id] = { ...out.platforms[id], ...p };
    }
  }
  return out;
}

/** Fill in any missing keys from defaults (forward-compatible with older stored data). */
export function normalizeStored(stored) {
  const defaults = defaultSettings();
  if (!isPlainObject(stored)) return defaults;
  const out = structuredClone(defaults);
  if (typeof stored.theme === 'string') out.theme = stored.theme;
  if (isPlainObject(stored.github)) {
    out.github.connected = stored.github.connected === true;
    out.github.login = typeof stored.github.login === 'string' ? stored.github.login : null;
  }
  if (isPlainObject(stored.sync)) {
    for (const key of Object.keys(out.sync)) {
      if (key in stored.sync && typeof stored.sync[key] === typeof out.sync[key]) {
        out.sync[key] = stored.sync[key];
      }
    }
    out.sync.onlyAccepted = true;
  }
  if (isPlainObject(stored.platforms)) {
    for (const id of PLATFORM_IDS) {
      if (isPlainObject(stored.platforms[id])) {
        out.platforms[id] = { ...out.platforms[id], ...stored.platforms[id] };
      }
    }
  }
  return out;
}

export async function getSettings() {
  const res = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
  return normalizeStored(res[STORAGE_KEYS.SETTINGS]);
}

async function saveSettings(settings) {
  await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: settings });
  return settings;
}

/** Validate and apply a popup-supplied patch. Throws ValidationError on bad input. */
export async function updateSettings(rawPatch) {
  const patch = validateSettingsPatch(rawPatch);
  const current = await getSettings();
  return saveSettings(mergeSettings(current, patch));
}

/** Worker-internal: record GitHub connection status (never from the popup). */
export async function setGithubStatus({ connected, login }) {
  const current = await getSettings();
  current.github = { connected: !!connected, login: connected ? login ?? null : null };
  return saveSettings(current);
}

/** Worker-internal: set one platform's enabled flag. */
export async function setPlatformEnabled(platform, enabled) {
  const current = await getSettings();
  current.platforms[platform].enabled = !!enabled;
  return saveSettings(current);
}

export async function ensureDefaults() {
  const res = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
  if (!res[STORAGE_KEYS.SETTINGS]) await saveSettings(defaultSettings());
}
