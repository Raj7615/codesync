// Message type names and a small promise wrapper around chrome.runtime.sendMessage.

export const MSG = Object.freeze({
  // popup -> worker
  GET_STATE: 'GET_STATE',
  UPDATE_SETTINGS: 'UPDATE_SETTINGS',
  SET_PLATFORM_ENABLED: 'SET_PLATFORM_ENABLED',
  GET_HISTORY: 'GET_HISTORY',
  CLEAR_HISTORY: 'CLEAR_HISTORY',
  GET_PENDING: 'GET_PENDING',
  DISCONNECT_GITHUB: 'DISCONNECT_GITHUB',
  // content -> worker
  CONTENT_READY: 'CONTENT_READY'
});

export const POPUP_MESSAGES = Object.freeze([
  MSG.GET_STATE,
  MSG.UPDATE_SETTINGS,
  MSG.SET_PLATFORM_ENABLED,
  MSG.GET_HISTORY,
  MSG.CLEAR_HISTORY,
  MSG.GET_PENDING,
  MSG.DISCONNECT_GITHUB
]);

export const CONTENT_MESSAGES = Object.freeze([MSG.CONTENT_READY]);

/**
 * Send a message to the background worker and unwrap the { ok, data | error } envelope.
 * Throws an Error with the worker's message if ok is false.
 */
export async function send(type, payload = {}) {
  const res = await chrome.runtime.sendMessage({ type, payload });
  if (!res) throw new Error('No response from the CodeSync background worker.');
  if (!res.ok) throw new Error(res.error || 'Unknown error');
  return res.data;
}
