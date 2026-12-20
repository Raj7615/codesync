// Single source of truth for platform definitions, storage keys and limits.
// Imported by the service worker, popup and (bundled) content scripts.

export const PLATFORMS = Object.freeze({
  leetcode: {
    id: 'leetcode',
    name: 'LeetCode',
    defaultRepo: 'LeetCode',
    hostnames: ['leetcode.com', 'www.leetcode.com'],
    originPatterns: ['https://leetcode.com/*']
  },
  codechef: {
    id: 'codechef',
    name: 'CodeChef',
    defaultRepo: 'CodeChef',
    hostnames: ['codechef.com', 'www.codechef.com'],
    originPatterns: ['https://*.codechef.com/*']
  },
  geeksforgeeks: {
    id: 'geeksforgeeks',
    name: 'GeeksforGeeks',
    defaultRepo: 'GeeksforGeeks',
    hostnames: ['geeksforgeeks.org', 'www.geeksforgeeks.org', 'practice.geeksforgeeks.org'],
    originPatterns: ['https://*.geeksforgeeks.org/*']
  },
  codeforces: {
    id: 'codeforces',
    name: 'Codeforces',
    defaultRepo: 'Codeforces',
    hostnames: ['codeforces.com', 'www.codeforces.com'],
    originPatterns: ['https://codeforces.com/*']
  }
});

export const PLATFORM_IDS = Object.freeze(Object.keys(PLATFORMS));

/** Returns the platform id for a hostname, or null. Exact hostname match only. */
export function platformFromHostname(hostname) {
  if (typeof hostname !== 'string') return null;
  const host = hostname.toLowerCase();
  for (const id of PLATFORM_IDS) {
    if (PLATFORMS[id].hostnames.includes(host)) return id;
  }
  return null;
}

/** Returns the platform id for a full URL string (https only), or null. */
export function platformFromUrl(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return null;
    return platformFromHostname(u.hostname);
  } catch {
    return null;
  }
}

export const STORAGE_KEYS = Object.freeze({
  SETTINGS: 'cs.settings',
  HISTORY: 'cs.history',
  PENDING: 'cs.pending',
  SECRETS: 'cs.secrets',
  STATS: 'cs.stats'
});

export const LIMITS = Object.freeze({
  HISTORY_MAX: 500,
  PENDING_MAX: 200,
  MESSAGE_MAX_BYTES: 512 * 1024, // 512 KiB per message
  CODE_MAX_BYTES: 256 * 1024, // GitHub Contents API limit is far higher; this is a sanity cap
  STRING_MAX: 2048
});

export const DUPLICATE_POLICIES = Object.freeze(['ask', 'skip', 'suffix', 'overwrite']);
export const THEMES = Object.freeze(['system', 'light', 'dark']);
export const REPO_VISIBILITIES = Object.freeze(['private', 'public']);
