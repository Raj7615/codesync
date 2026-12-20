// Lightweight static checks: every JS file parses, manifest paths exist,
// and no forbidden patterns (innerHTML, eval, remote scripts) appear in src/.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { execFileSync } from 'node:child_process';

let failures = 0;
const fail = (msg) => {
  failures++;
  console.error('FAIL:', msg);
};

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const files = walk('src').filter((f) => ['.js', '.mjs'].includes(extname(f)));
for (const f of files) {
  try {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  } catch (e) {
    fail(`syntax error in ${f}\n${e.stderr}`);
  }
  const text = readFileSync(f, 'utf8');
  if (/\.innerHTML\s*=|insertAdjacentHTML|document\.write\(/.test(text)) fail(`unsafe HTML sink in ${f}`);
  if (/\beval\(|new Function\(/.test(text)) fail(`eval-like call in ${f}`);
}

const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));
const refs = [
  manifest.background?.service_worker,
  manifest.action?.default_popup,
  ...Object.values(manifest.icons ?? {}),
  ...Object.values(manifest.action?.default_icon ?? {})
].filter(Boolean);
for (const r of refs) if (!existsSync(r)) fail(`manifest references missing file: ${r}`);

for (const html of files.length ? walk('src').filter((f) => f.endsWith('.html')) : []) {
  const text = readFileSync(html, 'utf8');
  if (/<script(?![^>]*\bsrc=)[^>]*>/.test(text)) fail(`inline script in ${html}`);
  if (/https?:\/\/[^"' ]+\.js/.test(text)) fail(`remote script in ${html}`);
}

if (failures) {
  console.error(`${failures} check(s) failed`);
  process.exit(1);
}
console.log(`OK: ${files.length} JS files parsed, manifest references resolve, no unsafe patterns.`);
