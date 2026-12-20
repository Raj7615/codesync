// CodeSync background service worker (ES module).
// Responsibilities in Phase 2: lock storage access, route validated messages,
// register/unregister per-platform content scripts, expose state to the popup.
// MV3 workers are ephemeral: nothing important is kept in module-level memory.

import { PLATFORMS, PLATFORM_IDS, platformFromUrl } from '../shared/constants.js';
import { MSG, POPUP_MESSAGES, CONTENT_MESSAGES } from '../shared/messages.js';
import {
  validateEnvelope,
  validateSettingsPatch,
  validateContentReady,
  validateSetPlatformEnabled,
  ValidationError
} from '../core/schema.js';
import {
  getSettings,
  updateSettings,
  ensureDefaults,
  setPlatformEnabled,
  setGithubStatus
} from '../storage/settings.js';
import { lockStorageAccess, clearSecrets } from '../storage/secrets.js';
import { listHistory, clearHistory, getStats } from '../storage/history.js';
import { listPending } from '../storage/pending-queue.js';

const SCRIPT_ID_PREFIX = 'codesync-content-';
const CONTENT_SCRIPT_FILE = 'dist/content/bootstrap.js';
const POPUP_URL_PREFIX = chrome.runtime.getURL('src/popup/');

// ---------- lifecycle ----------

async function init() {
  await lockStorageAccess();
  await ensureDefaults();
  await reconcileContentScripts();
}

// Runs on every worker start (the worker is restarted often in MV3).
const ready = init().catch((err) => console.error('[CodeSync] init failed:', err));

chrome.runtime.onInstalled.addListener(() => {
  ready.then(() => console.info('[CodeSync] installed/updated'));
});
chrome.runtime.onStartup.addListener(() => {
  ready.then(reconcileContentScripts);
});

// ---------- content script registration ----------

async function reconcileContentScripts() {
  const settings = await getSettings();
  const registered = await chrome.scripting.getRegisteredContentScripts();
  const registeredIds = new Set(registered.map((s) => s.id));

  for (const id of PLATFORM_IDS) {
    const scriptId = SCRIPT_ID_PREFIX + id;
    const wantsScript = settings.platforms[id].enabled;
    const hasPermission = await chrome.permissions.contains({
      origins: PLATFORMS[id].originPatterns
    });

    if (wantsScript && hasPermission && !registeredIds.has(scriptId)) {
      await registerPlatformScript(id);
    } else if (wantsScript && !hasPermission) {
      // The user revoked the host permission in chrome://extensions: reflect that in settings.
      await setPlatformEnabled(id, false);
      if (registeredIds.has(scriptId)) await chrome.scripting.unregisterContentScripts({ ids: [scriptId] });
    } else if (!wantsScript && registeredIds.has(scriptId)) {
      await chrome.scripting.unregisterContentScripts({ ids: [scriptId] });
    }
  }
}

async function registerPlatformScript(id) {
  await chrome.scripting.registerContentScripts([
    {
      id: SCRIPT_ID_PREFIX + id,
      matches: PLATFORMS[id].originPatterns,
      js: [CONTENT_SCRIPT_FILE],
      runAt: 'document_idle',
      allFrames: false,
      persistAcrossSessions: true
    }
  ]);
}

async function enablePlatform(id) {
  const granted = await chrome.permissions.contains({ origins: PLATFORMS[id].originPatterns });
  if (!granted) {
    // The popup must call chrome.permissions.request() (needs a user gesture) before this.
    throw new Error(`Site access for ${PLATFORMS[id].name} has not been granted.`);
  }
  const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [SCRIPT_ID_PREFIX + id] });
  if (existing.length === 0) await registerPlatformScript(id);
  await setPlatformEnabled(id, true);
}

async function disablePlatform(id) {
  const scriptId = SCRIPT_ID_PREFIX + id;
  const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [scriptId] });
  if (existing.length > 0) await chrome.scripting.unregisterContentScripts({ ids: [scriptId] });
  await setPlatformEnabled(id, false);
  // Drop the host permission too (least privilege). Ignore failure: it is only a tidy-up.
  try {
    await chrome.permissions.remove({ origins: PLATFORMS[id].originPatterns });
  } catch (err) {
    console.warn('[CodeSync] could not remove host permission:', err);
  }
}

// ---------- sender validation ----------

function isFromPopup(sender) {
  return (
    sender.id === chrome.runtime.id &&
    typeof sender.url === 'string' &&
    sender.url.startsWith(POPUP_URL_PREFIX)
  );
}

/** Content messages must come from a top-level frame of an enabled platform tab. */
async function validateContentSender(sender) {
  if (sender.id !== chrome.runtime.id) return null;
  if (!sender.tab || sender.frameId !== 0) return null;
  const platform = platformFromUrl(sender.url ?? sender.tab.url);
  if (!platform) return null;
  const settings = await getSettings();
  return settings.platforms[platform].enabled ? platform : null;
}

// ---------- handlers ----------

async function buildState() {
  const [settings, stats, pending] = await Promise.all([getSettings(), getStats(), listPending()]);
  return { settings, stats, pendingCount: pending.length };
}

const popupHandlers = {
  async [MSG.GET_STATE]() {
    return buildState();
  },
  async [MSG.UPDATE_SETTINGS](payload) {
    return updateSettings(payload);
  },
  async [MSG.SET_PLATFORM_ENABLED](payload) {
    const { platform, enabled } = validateSetPlatformEnabled(payload);
    if (enabled) await enablePlatform(platform);
    else await disablePlatform(platform);
    return buildState();
  },
  async [MSG.GET_HISTORY]() {
    return listHistory();
  },
  async [MSG.CLEAR_HISTORY]() {
    await clearHistory();
    return null;
  },
  async [MSG.GET_PENDING]() {
    // Strip source code before sending to the popup; it only needs the summary.
    const pending = await listPending();
    return pending.map(({ code, ...rest }) => rest);
  },
  async [MSG.DISCONNECT_GITHUB]() {
    // Phase 3 will additionally revoke the token at GitHub before deleting it.
    await clearSecrets();
    await setGithubStatus({ connected: false });
    return buildState();
  }
};

const contentHandlers = {
  async [MSG.CONTENT_READY](payload, platformFromSender) {
    const { platform } = validateContentReady(payload);
    // Never trust the page-supplied claim; it must match what the browser says the tab is.
    if (platform !== platformFromSender) throw new ValidationError('platform mismatch');
    return { acknowledged: true };
  }
};

// Settings patch validation is exported for tests; handlers call it via updateSettings.
export { validateSettingsPatch };

// ---------- message router ----------

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    await ready;

    if (isFromPopup(sender)) {
      const { type, payload } = validateEnvelope(message, POPUP_MESSAGES);
      return popupHandlers[type](payload);
    }

    const platform = await validateContentSender(sender);
    if (platform) {
      const { type, payload } = validateEnvelope(message, CONTENT_MESSAGES);
      return contentHandlers[type](payload, platform);
    }

    throw new Error('Message rejected: untrusted sender.');
  })()
    .then((data) => sendResponse({ ok: true, data }))
    .catch((err) => {
      const safe = err instanceof ValidationError || err instanceof Error ? err.message : 'Unknown error';
      sendResponse({ ok: false, error: safe });
    });
  return true; // keep the channel open for the async response
});

// Reject any external (other extension / web page) connections outright.
chrome.runtime.onMessageExternal?.addListener((_m, _s, sendResponse) => {
  sendResponse({ ok: false, error: 'External messages are not accepted.' });
});
