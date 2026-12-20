// Content script entry (bundled to dist/content/bootstrap.js by esbuild).
// Phase 2: identifies the platform and announces itself to the worker.
// Phase 4 will load the matching adapter from here.

import { platformFromHostname } from '../shared/constants.js';
import { MSG } from '../shared/messages.js';
import { sendToBackground } from './bridge.js';

(async function main() {
  if (window.top !== window) return; // top frame only
  const platform = platformFromHostname(location.hostname);
  if (!platform) return;

  const res = await sendToBackground(MSG.CONTENT_READY, {
    platform,
    href: location.href.slice(0, 2048)
  });
  if (!res.ok) console.debug('[CodeSync] background rejected handshake:', res.error);
})();
