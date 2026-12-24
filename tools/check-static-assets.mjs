import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const checked = new Set();
const MBTI = [
  'INTJ', 'INTP', 'ENTJ', 'ENTP',
  'INFJ', 'INFP', 'ENFJ', 'ENFP',
  'ISTJ', 'ISFJ', 'ESTJ', 'ESFJ',
  'ISTP', 'ISFP', 'ESTP', 'ESFP',
];

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function verifyFile(relFile, reason = '') {
  const normalized = toPosix(path.normalize(relFile)).replace(/^\.\//, '');
  const abs = path.resolve(ROOT, normalized);
  const rel = path.relative(ROOT, abs);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    errors.push(`Path escapes repository: ${normalized} (${reason})`);
    return false;
  }
  try {
    const st = fs.statSync(abs);
    if (!st.isFile() || st.size === 0) {
      errors.push(`Not a non-empty file: ${normalized} (${reason})`);
      return false;
    }
    checked.add(normalized);
    return true;
  } catch {
    errors.push(`Missing file: ${normalized} (${reason})`);
    return false;
  }
}

function localTarget(fromRel, rawRef) {
  if (!rawRef || typeof rawRef !== 'string') return null;
  const ref = rawRef.trim();
  if (!ref || /^(?:https?:|data:|blob:|mailto:|tel:|javascript:|#)/i.test(ref)) return null;
  let clean = ref.split('#')[0].split('?')[0];
  try {
    clean = decodeURIComponent(clean);
  } catch {
    // Keep undecoded path if percent-encoding is malformed.
  }
  if (!clean) return null;
  if (clean.endsWith('/')) clean += 'index.html';
  if (clean.startsWith('/')) {
    return toPosix(clean.slice(1));
  }
  return toPosix(path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), clean)));
}

// 1) Explicit runtime and test dependencies.
const required = [
  'index.html',
  'fonts.css',
  'scales.js',
  'profiles.js',
  'assets/edition.js',
  'assets/mincho.woff2',
  'assets/gothic.woff2',
  'assets/folio.woff2',
  'assets/folio-italic.woff2',
  'assets/notoserifsc-OFL.txt',
  'assets/cormorantgaramond-OFL.txt',
  'm16/favicon.svg',
  'm16/index.html',
  'm16/app.js',
  'm16/style.css',
  'm16/vendor/three.module.min.js',
  'm16/vendor/loaders/GLTFLoader.js',
  'm17/index.html',
  'm17/app.js',
  'm17/style.css',
  'm17/models/manifest.json',
  'tests/scales.cjs',
  ...MBTI.map((t) => `m16/models/${t}.glb`),
];
for (const f of required) verifyFile(f, 'required runtime/test file');

// 2) M17 model manifest entries (paths are relative to m17/).
const manifestRel = 'm17/models/manifest.json';
try {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, manifestRel), 'utf8'));
  const glbPaths = Object.values(manifest).filter(
    (v) => typeof v === 'string' && /models\/.+\.glb$/i.test(v),
  );
  if (glbPaths.length < 4) {
    errors.push(`Unexpectedly few model paths in ${manifestRel}: ${glbPaths.length}`);
  }
  for (const p of glbPaths) {
    verifyFile(toPosix(path.posix.join('m17', p)), `${manifestRel} entry`);
  }
} catch (e) {
  errors.push(`Cannot parse ${manifestRel}: ${e.message}`);
}

// 3) HTML script/link/img refs and inline import maps.
const htmlFiles = ['index.html', 'm16/index.html', 'm17/index.html'];
for (const rel of htmlFiles) {
  const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  for (const m of text.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
    const target = localTarget(rel, m[1]);
    if (target) verifyFile(target, `${rel} HTML reference`);
  }
  for (const m of text.matchAll(/<script[^>]*type=["']importmap["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const map = JSON.parse(m[1]);
      const entries = [
        ...Object.values(map.imports || {}),
        ...Object.values(map.scopes || {}).flatMap((s) => Object.values(s || {})),
      ];
      for (const ref of entries) {
        const target = localTarget(rel, ref);
        if (target) verifyFile(target, `${rel} importmap`);
      }
    } catch (e) {
      errors.push(`Invalid importmap JSON in ${rel}: ${e.message}`);
    }
  }
}

// 4) CSS url(...) references (fonts, images).
for (const rel of ['fonts.css', 'm16/style.css', 'm17/style.css']) {
  const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  for (const m of text.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) {
    const target = localTarget(rel, m[1]);
    if (target) verifyFile(target, `${rel} CSS url()`);
  }
}

// 5) Relative ES module imports.
function walk(dirRel) {
  const abs = path.join(ROOT, dirRel);
  const out = [];
  for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
    const child = path.posix.join(dirRel, entry.name);
    if (entry.isDirectory()) out.push(...walk(child));
    else if (/\.(?:js|mjs)$/i.test(entry.name)) out.push(child);
  }
  return out;
}
const moduleFiles = [...walk('m17'), 'm16/app.js', ...walk('m16/stage')];
for (const rel of moduleFiles) {
  const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  for (const m of text.matchAll(/(?:from\s*|import\s*\(\s*|import\s+)["']([^"']+)["']/g)) {
    if (!m[1].startsWith('.') && !m[1].startsWith('/')) continue;
    const target = localTarget(rel, m[1]);
    if (target) verifyFile(target, `${rel} ES import`);
  }
}

if (errors.length) {
  console.error(`Static asset check FAILED (${errors.length} issue(s)):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(`Static asset check passed: ${checked.size} local files verified, 0 missing.`);
