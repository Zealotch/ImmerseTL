const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const FORBIDDEN_PREFIXES = ['tests/', 'scripts/', 'build/', 'docs/', 'node_modules/', '.git/', '.github/', 'package.json', 'PRIVACY.md', 'SECURITY.md', 'CHANGELOG.md', 'README.md'];

function readZipEntries(zipPath) {
  const buf = fs.readFileSync(zipPath);
  assert.equal(buf.readUInt32LE(0), 0x04034b50, 'ZIP must start with PK\\x03\\x04');
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65558); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocdOffset = i; break; }
  }
  assert.ok(eocdOffset !== -1, 'ZIP must have EOCD');
  const cdSize = buf.readUInt32LE(eocdOffset + 12);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const names = [];
  let pos = cdOffset;
  while (pos < cdOffset + cdSize) {
    assert.equal(buf.readUInt32LE(pos), 0x02014b50);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    names.push(buf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8'));
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return names;
}

test('build-release generates valid chromium & firefox dist folders and ZIPs with zero leaks', () => {
  const rootManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert.equal(rootManifest.version, '2.8.0');
  assert.ok(rootManifest.background && rootManifest.background.service_worker, 'Root manifest must remain Chromium-compatible');

  const res = cp.spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'build-release.mjs'), 'all'], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr || res.stdout);

  const ffManifest = JSON.parse(fs.readFileSync(path.join(DIST, 'firefox', 'manifest.json'), 'utf8'));
  assert.equal(ffManifest.version, '2.8.0');
  assert.equal(ffManifest.browser_specific_settings.gecko.id, 'immersetl@zealotch.github.io');
  assert.equal(ffManifest.browser_specific_settings.gecko.strict_min_version, '142.0');
  assert.equal(ffManifest.browser_specific_settings.gecko_android, undefined);
  assert.deepEqual(ffManifest.background.scripts, ['background.js']);
  assert.equal(ffManifest.background.service_worker, undefined);

  for (const target of ['chromium', 'firefox']) {
    const dir = path.join(DIST, target);
    const zip = path.join(DIST, `immersetl-v${rootManifest.version}-${target}.zip`);
    assert.ok(fs.existsSync(zip), `Expected ${zip}`);
    const entries = readZipEntries(zip);
    assert.ok(entries.includes('manifest.json'));
    for (const name of entries) {
      assert.ok(!name.includes('\\'), `Backslash found in ${target} zip: ${name}`);
      for (const f of FORBIDDEN_PREFIXES) {
        assert.ok(!(name === f || name.startsWith(f)), `Forbidden file ${name} leaked into ${target}`);
      }
    }
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    if (manifest.action && manifest.action.default_popup) {
      assert.ok(fs.existsSync(path.join(dir, manifest.action.default_popup)));
    }
    for (const iconPath of Object.values(manifest.icons || {})) {
      assert.ok(fs.existsSync(path.join(dir, iconPath)));
    }
  }
});

test('release workflow and store docs exist and contain required sections', () => {
  const workflow = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'release.yml'), 'utf8');
  assert.ok(workflow.includes('verify:release'));
  assert.ok(workflow.includes('immersetl-v*-chromium.zip'));
  assert.ok(workflow.includes('immersetl-v*-firefox.zip'));

  const privacy = fs.readFileSync(path.join(ROOT, 'docs', 'PRIVACY.md'), 'utf8');
  assert.ok(privacy.includes('chrome.storage.local'));
  assert.ok(privacy.includes('translate.googleapis.com'));

  const listing = fs.readFileSync(path.join(ROOT, 'docs', 'STORE_LISTING.md'), 'utf8');
  assert.ok(listing.includes('Permission Justifications'));
  assert.ok(listing.includes('Reviewer Testing Notes'));
});

test('strict AMO scan passes with 0 innerHTML, 0 DOMParser/setSafeMarkup, and 0 raw createElement("svg") in runtime', () => {
  const res = cp.spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'verify-release.mjs'), '--strict-amo'], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr || res.stdout);
  assert.ok(res.stdout.includes('Cat-A=0, Cat-B=0'), res.stdout);

  const checkDir = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) checkDir(full);
      else if (entry.isFile() && entry.name.endsWith('.js')) {
        const src = fs.readFileSync(full, 'utf8');
        assert.ok(!/createElement\s*\(\s*['"]svg['"]\s*\)/i.test(src), `Raw createElement('svg') found in ${full}`);
        assert.ok(!/\bDOMParser\b|\bparseFromString\b|\bcreateContextualFragment\b|\bsetSafeMarkup\b/.test(src), `Forbidden parser/wrapper found in ${full}`);
      }
    }
  };
  checkDir(path.join(DIST, 'chromium'));

  const common = require('../common.js');
  assert.equal(typeof common.renderSafeNodes, 'function');
  assert.equal(typeof common.createSvgIcon, 'function');
  assert.equal(common.setSafeMarkup, undefined);
  const mockEl = { textContent: '', innerHTML: '' };
  common.renderSafeNodes(mockEl, '<span>Safe</span>');
  assert.equal(mockEl.innerHTML, '<span>Safe</span>');
  common.renderSafeNodes(mockEl, '');
  assert.equal(mockEl.textContent, '');
});
