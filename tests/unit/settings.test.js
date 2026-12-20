import { describe, it, expect, beforeEach } from 'vitest';
import { installChromeMock } from '../helpers/chrome-mock.js';
import {
  defaultSettings,
  mergeSettings,
  normalizeStored,
  getSettings,
  updateSettings,
  ensureDefaults
} from '../../src/storage/settings.js';
import { STORAGE_KEYS } from '../../src/shared/constants.js';

describe('settings defaults and merging', () => {
  it('has the documented default repo names and safe defaults', () => {
    const s = defaultSettings();
    expect(s.platforms.leetcode.repoName).toBe('LeetCode');
    expect(s.platforms.geeksforgeeks.repoName).toBe('GeeksforGeeks');
    expect(Object.values(s.platforms).every((p) => p.enabled === false)).toBe(true);
    expect(s.platforms.codeforces.visibility).toBe('private');
    expect(s.sync.onlyAccepted).toBe(true);
    expect(s.sync.duplicatePolicy).toBe('ask');
  });

  it('merges nested patches without mutating the base', () => {
    const base = defaultSettings();
    const merged = mergeSettings(base, { platforms: { leetcode: { repoName: 'X' } }, sync: { autoUpload: false } });
    expect(merged.platforms.leetcode.repoName).toBe('X');
    expect(merged.platforms.leetcode.visibility).toBe('private');
    expect(merged.sync.autoUpload).toBe(false);
    expect(base.platforms.leetcode.repoName).toBe('LeetCode');
  });

  it('normalizes stored data, forcing onlyAccepted and ignoring junk', () => {
    const out = normalizeStored({
      sync: { onlyAccepted: false, autoUpload: 'nope' },
      platforms: { leetcode: { enabled: true }, bogus: { enabled: true } }
    });
    expect(out.sync.onlyAccepted).toBe(true);
    expect(out.sync.autoUpload).toBe(true);
    expect(out.platforms.leetcode.enabled).toBe(true);
    expect(out.platforms.bogus).toBeUndefined();
    expect(normalizeStored(undefined)).toEqual(defaultSettings());
  });
});

describe('settings persistence', () => {
  let mock;
  beforeEach(() => {
    mock = installChromeMock();
  });

  it('writes defaults once and keeps user changes', async () => {
    await ensureDefaults();
    await updateSettings({ theme: 'dark' });
    await ensureDefaults();
    expect((await getSettings()).theme).toBe('dark');
    expect(mock.store[STORAGE_KEYS.SETTINGS]).toBeDefined();
  });

  it('rejects invalid patches without changing stored settings', async () => {
    await ensureDefaults();
    await expect(updateSettings({ platforms: { leetcode: { repoName: '../etc' } } })).rejects.toThrow();
    expect((await getSettings()).platforms.leetcode.repoName).toBe('LeetCode');
  });
});
