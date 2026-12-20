// Popup UI. Talks to the service worker only (never reads storage directly).
// All dynamic text is inserted with textContent / DOM APIs, never innerHTML.

import { PLATFORMS, PLATFORM_IDS, platformFromUrl, DUPLICATE_POLICIES } from '../shared/constants.js';
import { MSG, send } from '../shared/messages.js';

const viewEl = document.getElementById('view');
const toastEl = document.getElementById('toast');
const themeBtn = document.getElementById('theme-toggle');

let state = null; // { settings, stats, pendingCount }
let currentView = 'dashboard';
let activePlatform = null; // platform id of the active tab, or null
let toastTimer = null;

// ---------- helpers ----------

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else if (value === true) node.setAttribute(key, '');
    else if (value !== false && value != null) node.setAttribute(key, String(value));
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function showToast(message, kind = 'error') {
  clearTimeout(toastTimer);
  toastEl.textContent = message;
  toastEl.className = `toast ${kind}`;
  toastEl.hidden = false;
  toastTimer = setTimeout(() => (toastEl.hidden = true), 4500);
}

async function run(action) {
  try {
    return await action();
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err));
    return undefined;
  }
}

async function refresh() {
  state = await send(MSG.GET_STATE);
  applyTheme(state.settings.theme);
}

async function patchSettings(patch) {
  const settings = await send(MSG.UPDATE_SETTINGS, patch);
  state.settings = settings;
  applyTheme(settings.theme);
  return true;
}

function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
  const label = { system: '◐', light: '☀', dark: '☾' }[theme] ?? '◐';
  themeBtn.textContent = label;
}

function badge(text, kind) {
  return el('span', { class: `badge ${kind}`, text });
}

function row(label, value) {
  return el('div', { class: 'row' }, el('span', { class: 'label', text: label }), value);
}

function toggle(labelText, checked, onChange, { disabled = false } = {}) {
  const input = el('input', { type: 'checkbox', disabled });
  input.checked = checked;
  input.addEventListener('change', () => onChange(input.checked, input));
  return el('label', { class: 'switch' }, input, el('span', { text: labelText }));
}

function formatDate(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString();
}

function safeGithubUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname === 'github.com' ? u.href : null;
  } catch {
    return null;
  }
}

// ---------- views ----------

function renderDashboard() {
  const { settings, stats } = state;
  const gh = settings.github;
  const active = activePlatform ? PLATFORMS[activePlatform] : null;
  const activeCfg = activePlatform ? settings.platforms[activePlatform] : null;

  let repoText = 'Not configured';
  if (activeCfg) {
    repoText = `${activeCfg.repoOwner ?? gh.login ?? '(your account)'}/${activeCfg.repoName}`;
  }

  let lastStatus = badge('No syncs yet', 'muted');
  if (stats.lastStatus?.status === 'success') lastStatus = badge('Last sync succeeded', 'ok');
  if (stats.lastStatus?.status === 'failed') lastStatus = badge('Last sync failed', 'bad');

  return el(
    'div',
    {},
    el(
      'div',
      { class: 'card' },
      row('GitHub', gh.connected ? badge(`Connected${gh.login ? ` as ${gh.login}` : ''}`, 'ok') : badge('Not connected', 'warn')),
      row(
        'Current site',
        active
          ? badge(activeCfg.enabled ? `${active.name} (enabled)` : `${active.name} (disabled)`, activeCfg.enabled ? 'ok' : 'muted')
          : badge('Not a supported site', 'muted')
      ),
      row('Repository', el('span', { text: active ? repoText : '—' })),
      row('Last sync', lastStatus)
    ),
    el(
      'div',
      { class: 'card' },
      el('div', { class: 'row' }, el('span', { class: 'label', text: 'Successful uploads' }), el('span', { class: 'stat', text: String(stats.successCount) })),
      state.pendingCount > 0 ? row('Waiting to upload', badge(String(state.pendingCount), 'warn')) : null
    ),
    !gh.connected ? el('p', { class: 'help', text: 'Connect GitHub in the GitHub tab, then enable your platforms in the Platforms tab.' }) : null
  );
}

function renderPlatforms() {
  const wrap = el('div', {});
  for (const id of PLATFORM_IDS) {
    const meta = PLATFORMS[id];
    const cfg = state.settings.platforms[id];

    const enableToggle = toggle('Enabled', cfg.enabled, async (checked, input) => {
      input.disabled = true;
      // chrome.permissions.request must be called directly inside the user gesture handler.
      if (checked) {
        let granted = false;
        try {
          granted = await chrome.permissions.request({ origins: meta.originPatterns });
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Permission request failed.');
        }
        if (!granted) {
          input.checked = false;
          input.disabled = false;
          return;
        }
      }
      const next = await run(() => send(MSG.SET_PLATFORM_ENABLED, { platform: id, enabled: checked }));
      if (next) state = next;
      render();
    });

    const repoInput = el('input', { type: 'text', value: cfg.repoName, 'aria-label': `${meta.name} repository name`, maxlength: 100 });
    repoInput.addEventListener('change', async () => {
      const ok = await run(() => patchSettings({ platforms: { [id]: { repoName: repoInput.value.trim() } } }));
      if (ok === undefined) repoInput.value = state.settings.platforms[id].repoName;
    });

    const visibility = el(
      'select',
      { 'aria-label': `${meta.name} visibility for new repositories` },
      el('option', { value: 'private', text: 'Private' }),
      el('option', { value: 'public', text: 'Public' })
    );
    visibility.value = cfg.visibility;
    visibility.addEventListener('change', () => run(() => patchSettings({ platforms: { [id]: { visibility: visibility.value } } })));

    const rootInput = el('input', { type: 'text', value: cfg.rootDir, placeholder: '(repo root)', 'aria-label': `${meta.name} root folder`, maxlength: 300 });
    rootInput.addEventListener('change', async () => {
      const ok = await run(() => patchSettings({ platforms: { [id]: { rootDir: rootInput.value } } }));
      // On success show the normalized value; on failure restore the last saved one.
      rootInput.value = state.settings.platforms[id].rootDir;
      void ok;
    });

    const subfolders = toggle('Organize into difficulty / contest folders', cfg.useSubfolders, (checked) =>
      run(() => patchSettings({ platforms: { [id]: { useSubfolders: checked } } }))
    );

    wrap.append(
      el(
        'div',
        { class: 'card' },
        el('div', { class: 'platform-head' }, el('span', { text: meta.name }), enableToggle),
        row('Repository', repoInput),
        row('If created', visibility),
        row('Root folder', rootInput),
        subfolders
      )
    );
  }
  wrap.append(el('p', { class: 'help', text: 'Enabling a platform asks Chrome for access to that site only. Disabling it removes that access.' }));
  return wrap;
}

function renderGithub() {
  const gh = state.settings.github;
  return el(
    'div',
    {},
    el(
      'div',
      { class: 'card' },
      row('Status', gh.connected ? badge(`Connected${gh.login ? ` as ${gh.login}` : ''}`, 'ok') : badge('Not connected', 'warn')),
      el(
        'div',
        { class: 'row' },
        el('button', { class: 'btn', type: 'button', disabled: true, text: 'Connect GitHub' }),
        el('button', {
          class: 'btn danger',
          type: 'button',
          disabled: !gh.connected,
          text: 'Disconnect',
          onclick: async () => {
            const next = await run(() => send(MSG.DISCONNECT_GITHUB));
            if (next) {
              state = next;
              showToast('GitHub disconnected. Stored token removed.', 'info');
              render();
            }
          }
        })
      ),
      el('p', { class: 'help', text: 'GitHub sign-in (device flow) arrives in Phase 3. Repository names and visibility are set per platform in the Platforms tab.' })
    ),
    el(
      'div',
      { class: 'card' },
      el('h2', { text: 'Access CodeSync will request' }),
      el(
        'ul',
        { class: 'perms' },
        el('li', { text: 'Contents: read & write, only on repositories you choose when installing the GitHub App.' }),
        el('li', { text: 'Metadata: read (required by GitHub for any app).' }),
        el('li', { text: 'No access to your other repositories, organizations, or account settings.' })
      ),
      el('p', { class: 'help', text: 'Your token stays inside the extension background worker and is never exposed to websites.' })
    )
  );
}

function renderSync() {
  const { sync } = state.settings;
  const policy = el(
    'select',
    { 'aria-label': 'Duplicate submission handling' },
    ...DUPLICATE_POLICIES.map((p) =>
      el('option', {
        value: p,
        text: {
          ask: 'Skip identical, ask if different',
          skip: 'Always skip existing files',
          suffix: 'Save as a new numbered file',
          overwrite: 'Overwrite existing files'
        }[p]
      })
    )
  );
  policy.value = sync.duplicatePolicy;
  policy.addEventListener('change', () => run(() => patchSettings({ sync: { duplicatePolicy: policy.value } })));

  return el(
    'div',
    {},
    el(
      'div',
      { class: 'card stack' },
      toggle('Upload automatically after an Accepted verdict', sync.autoUpload, (c) => run(() => patchSettings({ sync: { autoUpload: c } }))),
      toggle('Upload only verified Accepted submissions', true, () => {}, { disabled: true }),
      el('p', { class: 'help', text: 'Always on: CodeSync never uploads a result it could not verify as Accepted.' })
    ),
    el('div', { class: 'card' }, row('Duplicates', policy)),
    el(
      'div',
      { class: 'card stack' },
      toggle('Notify on successful upload', sync.notifySuccess, (c) => run(() => patchSettings({ sync: { notifySuccess: c } }))),
      toggle('Notify on failed upload', sync.notifyFailure, (c) => run(() => patchSettings({ sync: { notifyFailure: c } })))
    ),
    el(
      'div',
      { class: 'card' },
      row('Waiting to upload', badge(String(state.pendingCount), state.pendingCount ? 'warn' : 'muted')),
      el('button', { class: 'btn secondary', type: 'button', disabled: true, text: 'Retry pending uploads' }),
      el('p', { class: 'help', text: 'Manual retry is enabled once uploads are implemented (Phases 3 and 5).' })
    )
  );
}

async function renderHistory() {
  const history = await send(MSG.GET_HISTORY);
  const wrap = el('div', {});
  if (history.length === 0) {
    wrap.append(el('div', { class: 'empty', text: 'No activity yet. Accepted submissions will appear here.' }));
    return wrap;
  }
  for (const h of history) {
    const kind = h.status === 'success' ? 'ok' : h.status === 'failed' ? 'bad' : 'muted';
    const link = h.fileUrl ? safeGithubUrl(h.fileUrl) : null;
    wrap.append(
      el(
        'div',
        { class: 'history-item' },
        el('div', { class: 'row' }, el('span', { class: 'history-title', text: String(h.problem ?? 'Unknown problem') }), badge(String(h.status), kind)),
        el('div', { class: 'history-meta', text: `${PLATFORMS[h.platform]?.name ?? h.platform} · ${h.language ?? 'unknown language'} · ${formatDate(h.at)}` }),
        h.error ? el('div', { class: 'history-meta', text: String(h.error) }) : null,
        link ? el('a', { href: link, target: '_blank', rel: 'noopener noreferrer', text: 'View on GitHub' }) : null
      )
    );
  }
  wrap.append(
    el('button', {
      class: 'btn secondary',
      type: 'button',
      text: 'Clear history',
      onclick: async () => {
        await run(() => send(MSG.CLEAR_HISTORY));
        render();
      }
    })
  );
  return wrap;
}

// ---------- render loop ----------

async function render() {
  document.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.view === currentView)));
  let content;
  try {
    if (!state) await refresh();
    if (currentView === 'dashboard') content = renderDashboard();
    else if (currentView === 'platforms') content = renderPlatforms();
    else if (currentView === 'github') content = renderGithub();
    else if (currentView === 'sync') content = renderSync();
    else content = await renderHistory();
  } catch (err) {
    content = el('div', { class: 'empty', text: err instanceof Error ? err.message : 'Something went wrong.' });
  }
  viewEl.replaceChildren(content);
}

document.querySelector('.tabs').addEventListener('click', (e) => {
  const tab = e.target.closest('.tab');
  if (!tab) return;
  currentView = tab.dataset.view;
  render();
});

themeBtn.addEventListener('click', async () => {
  const order = ['system', 'light', 'dark'];
  const next = order[(order.indexOf(state.settings.theme) + 1) % order.length];
  await run(() => patchSettings({ theme: next }));
});

(async function start() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    // tab.url is readable here thanks to the activeTab permission (popup opened by the user).
    activePlatform = tab?.url ? platformFromUrl(tab.url) : null;
  } catch {
    activePlatform = null;
  }
  await run(refresh);
  render();
})();
