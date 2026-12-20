// Strict, dependency-free validation for everything that crosses a trust boundary:
// messages from content scripts/popup, and settings patches from the popup.
// Unknown keys are rejected, not ignored, so malformed input fails loudly.

import {
  PLATFORM_IDS,
  DUPLICATE_POLICIES,
  THEMES,
  REPO_VISIBILITIES,
  LIMITS
} from '../shared/constants.js';

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
  }
}

const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;
const ROOT_DIR_SEGMENT_RE = /^[A-Za-z0-9._ -]{1,60}$/;

export function isPlainObject(v) {
  if (v === null || typeof v !== 'object') return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function fail(path, msg) {
  throw new ValidationError(`${path}: ${msg}`);
}

function expectBool(v, path) {
  if (typeof v !== 'boolean') fail(path, 'must be a boolean');
  return v;
}

function expectEnum(v, allowed, path) {
  if (typeof v !== 'string' || !allowed.includes(v)) {
    fail(path, `must be one of ${allowed.join(', ')}`);
  }
  return v;
}

function rejectUnknownKeys(obj, allowedKeys, path) {
  for (const key of Object.keys(obj)) {
    if (!allowedKeys.includes(key)) fail(path, `unknown field "${key}"`);
  }
}

export function validateRepoOwner(v, path = 'repoOwner') {
  if (v === null) return null;
  if (typeof v !== 'string' || !OWNER_RE.test(v)) fail(path, 'is not a valid GitHub username');
  return v;
}

export function validateRepoName(v, path = 'repoName') {
  if (typeof v !== 'string' || !REPO_RE.test(v) || v === '.' || v === '..') {
    fail(path, 'is not a valid GitHub repository name');
  }
  return v;
}

/** Folder prefix inside the repo: '' or segments like "Practice/DSA". No dots-only, no traversal. */
export function validateRootDir(v, path = 'rootDir') {
  if (typeof v !== 'string') fail(path, 'must be a string');
  const trimmed = v.trim().replace(/^\/+|\/+$/g, '');
  if (trimmed === '') return '';
  const segments = trimmed.split('/');
  if (segments.length > 5) fail(path, 'has too many folder levels');
  for (const seg of segments) {
    if (!ROOT_DIR_SEGMENT_RE.test(seg) || seg === '.' || seg === '..' || /^\.+$/.test(seg)) {
      fail(path, 'contains an invalid folder name');
    }
  }
  return segments.join('/');
}

function validatePlatformPatch(p, path) {
  if (!isPlainObject(p)) fail(path, 'must be an object');
  rejectUnknownKeys(
    p,
    ['enabled', 'repoOwner', 'repoName', 'visibility', 'useSubfolders', 'rootDir'],
    path
  );
  const out = {};
  if ('enabled' in p) out.enabled = expectBool(p.enabled, `${path}.enabled`);
  if ('repoOwner' in p) out.repoOwner = validateRepoOwner(p.repoOwner, `${path}.repoOwner`);
  if ('repoName' in p) out.repoName = validateRepoName(p.repoName, `${path}.repoName`);
  if ('visibility' in p) {
    out.visibility = expectEnum(p.visibility, REPO_VISIBILITIES, `${path}.visibility`);
  }
  if ('useSubfolders' in p) out.useSubfolders = expectBool(p.useSubfolders, `${path}.useSubfolders`);
  if ('rootDir' in p) out.rootDir = validateRootDir(p.rootDir, `${path}.rootDir`);
  return out;
}

/**
 * Validates a settings patch coming from the popup. Returns a sanitized patch.
 * Not patchable from the UI: version, github (worker-owned), sync.onlyAccepted (always on).
 */
export function validateSettingsPatch(patch) {
  if (!isPlainObject(patch)) fail('settings', 'must be an object');
  rejectUnknownKeys(patch, ['theme', 'sync', 'platforms'], 'settings');
  const out = {};

  if ('theme' in patch) out.theme = expectEnum(patch.theme, THEMES, 'theme');

  if ('sync' in patch) {
    const s = patch.sync;
    if (!isPlainObject(s)) fail('sync', 'must be an object');
    rejectUnknownKeys(s, ['autoUpload', 'duplicatePolicy', 'notifySuccess', 'notifyFailure'], 'sync');
    out.sync = {};
    if ('autoUpload' in s) out.sync.autoUpload = expectBool(s.autoUpload, 'sync.autoUpload');
    if ('duplicatePolicy' in s) {
      out.sync.duplicatePolicy = expectEnum(s.duplicatePolicy, DUPLICATE_POLICIES, 'sync.duplicatePolicy');
    }
    if ('notifySuccess' in s) out.sync.notifySuccess = expectBool(s.notifySuccess, 'sync.notifySuccess');
    if ('notifyFailure' in s) out.sync.notifyFailure = expectBool(s.notifyFailure, 'sync.notifyFailure');
  }

  if ('platforms' in patch) {
    const pl = patch.platforms;
    if (!isPlainObject(pl)) fail('platforms', 'must be an object');
    out.platforms = {};
    for (const [id, value] of Object.entries(pl)) {
      if (!PLATFORM_IDS.includes(id)) fail('platforms', `unknown platform "${id}"`);
      out.platforms[id] = validatePlatformPatch(value, `platforms.${id}`);
    }
  }
  return out;
}

/** Validates the { type, payload } envelope and its approximate size. */
export function validateEnvelope(msg, allowedTypes) {
  if (!isPlainObject(msg)) fail('message', 'must be an object');
  rejectUnknownKeys(msg, ['type', 'payload'], 'message');
  if (typeof msg.type !== 'string' || !allowedTypes.includes(msg.type)) {
    fail('message.type', 'is not an accepted message type');
  }
  const payload = msg.payload === undefined ? {} : msg.payload;
  if (!isPlainObject(payload)) fail('message.payload', 'must be an object');
  let size;
  try {
    size = JSON.stringify(payload).length;
  } catch {
    fail('message.payload', 'is not serializable');
  }
  if (size > LIMITS.MESSAGE_MAX_BYTES) fail('message.payload', 'is too large');
  return { type: msg.type, payload };
}

export function validatePlatformId(v, path = 'platform') {
  if (typeof v !== 'string' || !PLATFORM_IDS.includes(v)) fail(path, 'is not a supported platform');
  return v;
}

export function validateContentReady(payload) {
  rejectUnknownKeys(payload, ['platform', 'href'], 'payload');
  const platform = validatePlatformId(payload.platform);
  if (typeof payload.href !== 'string' || payload.href.length > LIMITS.STRING_MAX) {
    fail('payload.href', 'must be a string');
  }
  return { platform, href: payload.href };
}

export function validateSetPlatformEnabled(payload) {
  rejectUnknownKeys(payload, ['platform', 'enabled'], 'payload');
  return {
    platform: validatePlatformId(payload.platform),
    enabled: expectBool(payload.enabled, 'payload.enabled')
  };
}
