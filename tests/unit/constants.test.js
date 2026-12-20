import { describe, it, expect } from 'vitest';
import { platformFromHostname, platformFromUrl } from '../../src/shared/constants.js';

describe('platform detection', () => {
  it('maps known hostnames', () => {
    expect(platformFromHostname('leetcode.com')).toBe('leetcode');
    expect(platformFromHostname('www.codechef.com')).toBe('codechef');
    expect(platformFromHostname('practice.geeksforgeeks.org')).toBe('geeksforgeeks');
    expect(platformFromHostname('codeforces.com')).toBe('codeforces');
    expect(platformFromHostname('LeetCode.com')).toBe('leetcode');
  });

  it('rejects look-alike and unrelated hosts', () => {
    for (const h of ['leetcode.com.evil.io', 'evilleetcode.com', 'notcodeforces.com', 'github.com', '', null, 5]) {
      expect(platformFromHostname(h), String(h)).toBeNull();
    }
  });

  it('requires https for URLs', () => {
    expect(platformFromUrl('https://leetcode.com/problems/two-sum/')).toBe('leetcode');
    expect(platformFromUrl('http://leetcode.com/problems/two-sum/')).toBeNull();
    expect(platformFromUrl('https://leetcode.com@evil.io/')).toBeNull();
    expect(platformFromUrl('not a url')).toBeNull();
  });
});
