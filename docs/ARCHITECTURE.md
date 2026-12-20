# Architecture (Phase 2 snapshot)

```
Platform tab (only if enabled)          Background service worker (ES module)           Popup
┌──────────────────────────┐            ┌──────────────────────────────────┐        ┌───────────┐
│ dist/content/bootstrap.js│  message   │ sender check → schema check →    │ message│ popup.js  │
│  detect platform         ├───────────►│ handler                          │◄───────┤ (views)   │
│  bridge.js               │            │ storage: settings/history/queue/ │        └───────────┘
└──────────────────────────┘            │          secrets (trusted only)  │
                                        │ content-script registration      │
                                        └──────────────────────────────────┘
```

## Trust rules

- Content scripts are untrusted. The worker accepts their messages only from the top frame of a tab whose URL is an enabled platform, validates the schema, and checks the claimed platform against the real tab URL.
- The popup is trusted only if the sender URL is inside `src/popup/`.
- Storage access is restricted to trusted contexts (`setAccessLevel`), so content scripts cannot read it.
- Popup and page text is rendered with `textContent`; there is no `innerHTML` anywhere (enforced by `npm run check`).

## Build and load

```bash
npm install
npm run build     # bundles the content script into dist/
npm test          # unit and popup tests
npm run check     # syntax, manifest paths, unsafe-pattern scan
```

Chrome: `chrome://extensions` → Developer mode → Load unpacked → select the project folder (the one containing `manifest.json`). Run `npm run build` first or enabling a platform will fail to inject.

## Manual verification checklist (Phase 2)

1. Load unpacked; the CodeSync icon appears, popup opens with the Dashboard.
2. Platforms tab: enable Codeforces, accept the Chrome prompt, open codeforces.com; in DevTools for the service worker, no errors appear.
3. Disable it again; `chrome://extensions` → Details → Site access shows no codeforces.com.
4. Change a repo name to something invalid (`a/b`); an error toast appears and the field reverts.
5. Toggle theme; reopen popup; the choice persists.
