import fs from 'node:fs';
import path from 'node:path';
import cp from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const strictAmo = process.argv.includes('--strict-amo');

const FORBIDDEN_PREFIXES = ['tests/', 'scripts/', 'build/', 'docs/', 'node_modules/', '.git/', '.github/', 'package.json', 'package-lock.json', 'PRIVACY.md', 'SECURITY.md', 'CHANGELOG.md', 'README.md', 'CONTEXT.md', 'PROJECT_CONTEXT.md', 'LICENSE'];

function readZipEntryNames(zipPath) {
  const buf = fs.readFileSync(zipPath);
  if (buf.length < 4 || buf.readUInt32LE(0) !== 0x04034b50) {
    throw new Error(`Invalid ZIP magic bytes in ${zipPath}`);
  }
  const names = [];
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65558); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) throw new Error(`Missing EOCD in ${zipPath}`);
  const cdSize = buf.readUInt32LE(eocdOffset + 12);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  let pos = cdOffset;
  while (pos < cdOffset + cdSize) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) break;
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    names.push(name);
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return names;
}

function collectRuntimeJs(targetDir) {
  const results = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith('.js')) results.push(full);
    }
  };
  walk(targetDir);
  return results;
}

// 1. Version sync check
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
if (manifest.version !== pkg.version) {
  console.error(`[verify] Version mismatch: manifest.json=${manifest.version} vs package.json=${pkg.version}`);
  process.exit(1);
}
console.log(`[verify] Version synced: v${manifest.version}`);

// 2. Build both targets
const buildRes = cp.spawnSync(process.execPath, [path.join(__dirname, 'build-release.mjs'), 'all'], { stdio: 'inherit' });
if (buildRes.status !== 0) process.exit(buildRes.status ?? 1);

// 3. Verify ZIP integrity & zero-leak
for (const target of ['chromium', 'firefox']) {
  const zipPath = path.join(DIST, `immersetl-v${manifest.version}-${target}.zip`);
  if (!fs.existsSync(zipPath)) throw new Error(`Missing output zip: ${zipPath}`);
  const entries = readZipEntryNames(zipPath);
  for (const name of entries) {
    if (name.includes('\\')) throw new Error(`Backslash path found in ${target} ZIP: ${name}`);
    for (const forbid of FORBIDDEN_PREFIXES) {
      if (name === forbid || name.startsWith(forbid)) {
        throw new Error(`Forbidden entry leaked into ${target} ZIP: ${name}`);
      }
    }
  }
  console.log(`[verify:${target}] ZIP OK (${entries.length} entries, 0 backslashes, 0 leaks)`);
}

// 4. Verify 5-locale parity in locales.js
const localesSrc = fs.readFileSync(path.join(ROOT, 'locales.js'), 'utf8');
const localeCodes = ['en', 'id', 'ja', 'ko', 'zh-CN'];
const keySets = {};
for (let i = 0; i < localeCodes.length; i++) {
  const code = localeCodes[i];
  const header = code.includes('-') ? `'${code}': Object.freeze({` : `${code}: Object.freeze({`;
  const start = localesSrc.indexOf(header);
  if (start === -1) throw new Error(`Missing locale block ${code} in locales.js`);
  const end = localesSrc.indexOf('}),', start);
  const block = localesSrc.slice(start, end === -1 ? undefined : end);
  const keys = new Set();
  for (const m of block.matchAll(/^\s{4}([a-zA-Z0-9_]+)\s*:/gm)) keys.add(m[1]);
  keySets[code] = keys;
}
const enKeys = keySets.en;
for (const code of localeCodes.slice(1)) {
  const missing = [...enKeys].filter((k) => !keySets[code].has(k));
  const extra = [...keySets[code]].filter((k) => !enKeys.has(k));
  if (missing.length || extra.length) {
    throw new Error(`Locale parity mismatch for ${code}: missing=[${missing.join(',')}] extra=[${extra.join(',')}]`);
  }
}
console.log(`[verify] locales.js parity OK (${enKeys.size} keys x 5 locales)`);

// 5. AMO Security Risk Scan
const jsFiles = collectRuntimeJs(path.join(DIST, 'chromium'));
const hardFails = [];
let catA = 0;
let catB = 0;
const innerHtmlList = [];
for (const full of jsFiles) {
  const rel = path.relative(path.join(DIST, 'chromium'), full).split(path.sep).join('/');
  const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*')) continue;
    if (/\beval\s*\(|new\s+Function\s*\(|document\.write\s*\(|\.outerHTML\s*=|insertAdjacentHTML\s*\(|\bDOMParser\b|\bparseFromString\s*\(|\bcreateContextualFragment\s*\(|createElement\s*\(\s*['"]svg['"]\s*\)/.test(line)) {
      hardFails.push(`${rel}:${i + 1}: ${trimmed}`);
    }
    if (/\.innerHTML\s*=/.test(line)) {
      if (/=\s*['"`]\s*['"`]\s*;?|=\s*'&times;'|=\s*SVG_|=\s*isLocked\s*\?|=\s*isExpanded\s*\?|=\s*isPackOpen\s*\?|=\s*isPreviewLightBg\s*\?|=\s*'<div/.test(line)) {
        catA++;
      } else {
        catB++;
      }
      innerHtmlList.push(`${rel}:${i + 1}`);
    }
  }
}
if (hardFails.length > 0) {
  console.error('[verify] AMO HARD FAIL:\n' + hardFails.join('\n'));
  process.exit(1);
}
console.log(`[verify] AMO scan: 0 forbidden DOM/eval/DOMParser patterns | innerHTML Cat-A=${catA}, Cat-B=${catB}`);
if (strictAmo && (catB > 0 || catA > 0)) {
  console.error('[verify] --strict-amo failed due to innerHTML assignments:\n' + innerHtmlList.join('\n'));
  process.exit(1);
}
