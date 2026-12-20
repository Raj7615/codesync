// @vitest-environment jsdom
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { defaultSettings } from '../../src/storage/settings.js';

const html = readFileSync('src/popup/popup.html', 'utf8');
const tick = () => new Promise((r) => setTimeout(r, 20));

beforeAll(async () => {
  document.body.innerHTML = html.match(/<body>([\s\S]*)<\/body>/)[1].replace(/<script[^>]*><\/script>/, '');
  const settings = defaultSettings();
  settings.github = { connected: true, login: '<img src=x onerror=alert(1)>' };
  const history = [
    { id: '1', at: new Date().toISOString(), platform: 'leetcode', problem: '<b>Two Sum</b>', language: 'cpp', status: 'success', fileUrl: 'https://github.com/u/r/blob/main/a.cpp' },
    { id: '2', at: new Date().toISOString(), platform: 'codeforces', problem: 'X', language: 'py', status: 'failed', error: 'rate limited', fileUrl: 'javascript:alert(1)' }
  ];
  globalThis.chrome = {
    runtime: {
      sendMessage: async ({ type }) => {
        if (type === 'GET_STATE') return { ok: true, data: { settings, stats: { successCount: 3, lastStatus: null }, pendingCount: 1 } };
        if (type === 'GET_HISTORY') return { ok: true, data: history };
        return { ok: true, data: null };
      }
    },
    tabs: { query: async () => [{ url: 'https://leetcode.com/problems/two-sum/' }] },
    permissions: { request: async () => true }
  };
  await import('../../src/popup/popup.js');
  await tick();
});

describe('popup', () => {
  const view = () => document.getElementById('view');
  const open = async (name) => {
    document.querySelector(`.tab[data-view="${name}"]`).click();
    await tick();
  };

  it('renders the dashboard with detected platform and stats', () => {
    expect(view().textContent).toContain('LeetCode (disabled)');
    expect(view().textContent).toContain('3');
    expect(view().textContent).toContain('LeetCode');
  });

  it('never interprets page/user text as HTML', () => {
    expect(view().querySelector('img')).toBeNull();
  });

  it('renders every other view without errors', async () => {
    for (const name of ['platforms', 'github', 'sync', 'history']) {
      await open(name);
      expect(view().textContent.length, name).toBeGreaterThan(20);
      expect(view().textContent).not.toContain('Something went wrong');
    }
  });

  it('shows history safely and only links to github.com', async () => {
    await open('history');
    expect(view().querySelector('b')).toBeNull();
    expect(view().textContent).toContain('<b>Two Sum</b>');
    const links = [...view().querySelectorAll('a')];
    expect(links).toHaveLength(1);
    expect(links[0].href).toBe('https://github.com/u/r/blob/main/a.cpp');
    expect(links[0].rel).toContain('noopener');
  });

  it('has four platform cards with the default repo names', async () => {
    await open('platforms');
    const names = [...view().querySelectorAll('input[type="text"]')].map((i) => i.value);
    expect(names).toEqual(expect.arrayContaining(['LeetCode', 'CodeChef', 'GeeksforGeeks', 'Codeforces']));
  });
});
