// Content-script side of the message channel. Content scripts only talk to the
// background worker; they never hold credentials and cannot read extension storage.

export async function sendToBackground(type, payload = {}) {
  try {
    const res = await chrome.runtime.sendMessage({ type, payload });
    if (!res) return { ok: false, error: 'No response from CodeSync.' };
    return res;
  } catch (err) {
    // Happens if the extension was reloaded while the page stayed open.
    return { ok: false, error: err instanceof Error ? err.message : 'Messaging failed.' };
  }
}
