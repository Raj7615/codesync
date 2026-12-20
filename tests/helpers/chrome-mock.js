// Minimal in-memory mock of the chrome.* APIs used by CodeSync (tests only).

export function installChromeMock({ grantedOrigins = [] } = {}) {
  const store = {};
  const registered = new Map();
  const granted = new Set(grantedOrigins);
  let messageListener = null;

  const area = {
    async get(keys) {
      if (typeof keys === 'string') return keys in store ? { [keys]: structuredClone(store[keys]) } : {};
      const out = {};
      for (const k of keys) if (k in store) out[k] = structuredClone(store[k]);
      return out;
    },
    async set(obj) {
      for (const [k, v] of Object.entries(obj)) store[k] = structuredClone(v);
    },
    async remove(key) {
      delete store[key];
    },
    setAccessLevel: async () => {}
  };

  globalThis.chrome = {
    storage: { local: area, session: { ...area }, sync: { ...area } },
    runtime: {
      id: 'test-extension-id',
      getURL: (p) => `chrome-extension://test-extension-id/${p}`,
      onMessage: { addListener: (fn) => (messageListener = fn) },
      onInstalled: { addListener: () => {} },
      onStartup: { addListener: () => {} }
    },
    scripting: {
      getRegisteredContentScripts: async (filter) =>
        [...registered.values()].filter((s) => !filter?.ids || filter.ids.includes(s.id)),
      registerContentScripts: async (scripts) => scripts.forEach((s) => registered.set(s.id, s)),
      unregisterContentScripts: async ({ ids }) => ids.forEach((id) => registered.delete(id))
    },
    permissions: {
      contains: async ({ origins }) => origins.every((o) => granted.has(o)),
      remove: async ({ origins }) => {
        origins.forEach((o) => granted.delete(o));
        return true;
      }
    }
  };

  return {
    store,
    registered,
    granted,
    /** Dispatch a message through the worker's listener and resolve with its response. */
    dispatch(message, sender) {
      return new Promise((resolve) => messageListener(message, sender, resolve));
    }
  };
}
