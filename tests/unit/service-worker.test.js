import { describe, it, expect, beforeAll } from 'vitest';
import { installChromeMock } from '../helpers/chrome-mock.js';

const LC = ['https://leetcode.com/*'];
const popupSender = { id: 'test-extension-id', url: 'chrome-extension://test-extension-id/src/popup/popup.html' };
const tabSender = (url, extra = {}) => ({ id: 'test-extension-id', url, frameId: 0, tab: { id: 1, url }, ...extra });

let mock;

beforeAll(async () => {
  mock = installChromeMock({ grantedOrigins: LC });
  await import('../../src/background/service-worker.js');
});

describe('service worker message routing', () => {
  it('serves state to the popup', async () => {
    const res = await mock.dispatch({ type: 'GET_STATE' }, popupSender);
    expect(res.ok).toBe(true);
    expect(res.data.settings.platforms.leetcode.enabled).toBe(false);
    expect(res.data.stats.successCount).toBe(0);
  });

  it('rejects popup messages from other extension pages or other extensions', async () => {
    const otherPage = { id: 'test-extension-id', url: 'chrome-extension://test-extension-id/other.html' };
    const otherExt = { id: 'someone-else', url: popupSender.url };
    expect((await mock.dispatch({ type: 'GET_STATE' }, otherPage)).ok).toBe(false);
    expect((await mock.dispatch({ type: 'GET_STATE' }, otherExt)).ok).toBe(false);
  });

  it('rejects content messages from a platform that is not enabled', async () => {
    const msg = { type: 'CONTENT_READY', payload: { platform: 'leetcode', href: 'https://leetcode.com/' } };
    const res = await mock.dispatch(msg, tabSender('https://leetcode.com/problems/two-sum/'));
    expect(res.ok).toBe(false);
  });

  it('enables a platform (with granted permission) and registers its content script', async () => {
    const res = await mock.dispatch(
      { type: 'SET_PLATFORM_ENABLED', payload: { platform: 'leetcode', enabled: true } },
      popupSender
    );
    expect(res.ok).toBe(true);
    expect(res.data.settings.platforms.leetcode.enabled).toBe(true);
    expect(mock.registered.get('codesync-content-leetcode').js).toEqual(['dist/content/bootstrap.js']);
  });

  it('accepts a valid handshake from an enabled platform top frame', async () => {
    const msg = { type: 'CONTENT_READY', payload: { platform: 'leetcode', href: 'https://leetcode.com/' } };
    const res = await mock.dispatch(msg, tabSender('https://leetcode.com/problems/two-sum/'));
    expect(res).toEqual({ ok: true, data: { acknowledged: true } });
  });

  it('rejects subframes, look-alike hosts, spoofed platforms and popup-only types from content', async () => {
    const ready = { type: 'CONTENT_READY', payload: { platform: 'leetcode', href: 'https://leetcode.com/' } };
    expect((await mock.dispatch(ready, tabSender('https://leetcode.com/', { frameId: 3 }))).ok).toBe(false);
    expect((await mock.dispatch(ready, tabSender('https://leetcode.com.evil.io/'))).ok).toBe(false);
    const spoof = { type: 'CONTENT_READY', payload: { platform: 'codeforces', href: 'https://x' } };
    expect((await mock.dispatch(spoof, tabSender('https://leetcode.com/'))).ok).toBe(false);
    const settingsMsg = { type: 'UPDATE_SETTINGS', payload: { theme: 'dark' } };
    expect((await mock.dispatch(settingsMsg, tabSender('https://leetcode.com/'))).ok).toBe(false);
    const stateMsg = { type: 'GET_STATE' };
    expect((await mock.dispatch(stateMsg, tabSender('https://leetcode.com/'))).ok).toBe(false);
  });

  it('refuses to enable a platform without host permission', async () => {
    const res = await mock.dispatch(
      { type: 'SET_PLATFORM_ENABLED', payload: { platform: 'codeforces', enabled: true } },
      popupSender
    );
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/not been granted/);
    expect(mock.registered.has('codesync-content-codeforces')).toBe(false);
  });

  it('disables a platform: unregisters the script and removes host access', async () => {
    const res = await mock.dispatch(
      { type: 'SET_PLATFORM_ENABLED', payload: { platform: 'leetcode', enabled: false } },
      popupSender
    );
    expect(res.ok).toBe(true);
    expect(res.data.settings.platforms.leetcode.enabled).toBe(false);
    expect(mock.registered.has('codesync-content-leetcode')).toBe(false);
    expect(mock.granted.has(LC[0])).toBe(false);
  });

  it('applies valid settings updates and rejects invalid ones', async () => {
    const ok = await mock.dispatch({ type: 'UPDATE_SETTINGS', payload: { sync: { autoUpload: false } } }, popupSender);
    expect(ok.data.sync.autoUpload).toBe(false);
    const bad = await mock.dispatch({ type: 'UPDATE_SETTINGS', payload: { github: { connected: true } } }, popupSender);
    expect(bad.ok).toBe(false);
  });

  it('disconnect clears the stored token', async () => {
    mock.store['cs.secrets'] = { githubToken: 'ghu_test' };
    const res = await mock.dispatch({ type: 'DISCONNECT_GITHUB' }, popupSender);
    expect(res.ok).toBe(true);
    expect(mock.store['cs.secrets']).toBeUndefined();
    expect(res.data.settings.github.connected).toBe(false);
  });

  it('never returns source code from the pending queue to the popup', async () => {
    mock.store['cs.pending'] = [{ id: 'a', platform: 'leetcode', problem: 'Two Sum', code: 'SECRET' }];
    const res = await mock.dispatch({ type: 'GET_PENDING' }, popupSender);
    expect(JSON.stringify(res.data)).not.toContain('SECRET');
  });
});
