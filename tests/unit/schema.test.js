import { describe, it, expect } from 'vitest';
import {
  validateSettingsPatch,
  validateEnvelope,
  validateRootDir,
  validateRepoName,
  validateRepoOwner,
  ValidationError
} from '../../src/core/schema.js';
import { POPUP_MESSAGES } from '../../src/shared/messages.js';

describe('validateSettingsPatch', () => {
  it('accepts a valid patch', () => {
    const patch = {
      theme: 'dark',
      sync: { autoUpload: false, duplicatePolicy: 'suffix' },
      platforms: { leetcode: { enabled: true, repoName: 'My-LeetCode', visibility: 'public' } }
    };
    expect(validateSettingsPatch(patch)).toEqual(patch);
  });

  it('rejects unknown top-level, sync and platform fields', () => {
    expect(() => validateSettingsPatch({ github: { connected: true } })).toThrow(ValidationError);
    expect(() => validateSettingsPatch({ sync: { onlyAccepted: false } })).toThrow(ValidationError);
    expect(() => validateSettingsPatch({ platforms: { leetcode: { token: 'x' } } })).toThrow(ValidationError);
    expect(() => validateSettingsPatch({ platforms: { hackerrank: {} } })).toThrow(ValidationError);
  });

  it('rejects wrong types and bad enums', () => {
    expect(() => validateSettingsPatch({ theme: 'neon' })).toThrow();
    expect(() => validateSettingsPatch({ sync: { autoUpload: 'yes' } })).toThrow();
    expect(() => validateSettingsPatch({ sync: { duplicatePolicy: 'delete' } })).toThrow();
    expect(() => validateSettingsPatch(null)).toThrow();
    expect(() => validateSettingsPatch([])).toThrow();
  });

  it('is not fooled by prototype pollution payloads', () => {
    const evil = JSON.parse('{"__proto__": {"polluted": true}}');
    expect(() => validateSettingsPatch(evil)).toThrow(ValidationError);
    expect({}.polluted).toBeUndefined();
  });
});

describe('repo and folder validation', () => {
  it('validates repo names', () => {
    expect(validateRepoName('LeetCode')).toBe('LeetCode');
    expect(validateRepoName('a.b_c-d')).toBe('a.b_c-d');
    for (const bad of ['', '.', '..', 'has space', 'a/b', 'x'.repeat(101), 3]) {
      expect(() => validateRepoName(bad)).toThrow();
    }
  });

  it('validates owners', () => {
    expect(validateRepoOwner(null)).toBeNull();
    expect(validateRepoOwner('octo-cat')).toBe('octo-cat');
    expect(() => validateRepoOwner('-bad')).toThrow();
    expect(() => validateRepoOwner('a/b')).toThrow();
  });

  it('normalizes root directories and blocks traversal', () => {
    expect(validateRootDir('')).toBe('');
    expect(validateRootDir('/Practice/DSA/')).toBe('Practice/DSA');
    for (const bad of ['..', 'a/../b', '../x', '.', 'a//..', 'a/b/c/d/e/f', 'bad<name>', 'x\\y']) {
      expect(() => validateRootDir(bad), bad).toThrow();
    }
  });
});

describe('validateEnvelope', () => {
  it('accepts allowed types and defaults payload to {}', () => {
    expect(validateEnvelope({ type: 'GET_STATE' }, POPUP_MESSAGES)).toEqual({ type: 'GET_STATE', payload: {} });
  });

  it('rejects unknown types, extra fields, bad payloads', () => {
    expect(() => validateEnvelope({ type: 'DROP_TABLES' }, POPUP_MESSAGES)).toThrow();
    expect(() => validateEnvelope({ type: 'GET_STATE', extra: 1 }, POPUP_MESSAGES)).toThrow();
    expect(() => validateEnvelope({ type: 'GET_STATE', payload: 'x' }, POPUP_MESSAGES)).toThrow();
    expect(() => validateEnvelope('GET_STATE', POPUP_MESSAGES)).toThrow();
  });

  it('rejects oversized payloads', () => {
    const big = { type: 'UPDATE_SETTINGS', payload: { blob: 'x'.repeat(600 * 1024) } };
    expect(() => validateEnvelope(big, POPUP_MESSAGES)).toThrow(/too large/);
  });
});
