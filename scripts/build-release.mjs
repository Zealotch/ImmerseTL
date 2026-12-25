import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

const ALLOW_FILES = [
  'manifest.json',
  'background.js',
  'common.js',
  'locales.js',
  'popup.html',
  'popup.css',
  'popup.js',
  'styles.css'
];

const ALLOW_DIRS = [
  '_locales',
  'assets',
  'content',
  'data',
  'popup',
  'src'
];

// Standard CRC32 table
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function copyDirRecursive(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, dstPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

function collectFiles(dir, baseDir = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, baseDir, out);
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, full).split(path.sep).join('/');
      out.push({ full, rel });
    }
  }
  return out;
}

function writeZip(sourceDir, outZipPath) {
  const files = collectFiles(sourceDir).sort((a, b) => a.rel.localeCompare(b.rel));
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const f of files) {
    const nameBuf = Buffer.from(f.rel, 'utf8');
    const raw = fs.readFileSync(f.full);
    const comp = zlib.deflateRawSync(raw, { level: 9 });
    const crc = crc32(raw);

    const localHdr = Buffer.alloc(30);
    localHdr.writeUInt32LE(0x04034b50, 0); // local file header sig
    localHdr.writeUInt16LE(20, 4);         // version needed
    localHdr.writeUInt16LE(0, 6);          // flags
    localHdr.writeUInt16LE(8, 8);          // method: deflate
    localHdr.writeUInt16LE(0, 10);         // mod time
    localHdr.writeUInt16LE(0x5421, 12);    // mod date
    localHdr.writeUInt32LE(crc, 14);
    localHdr.writeUInt32LE(comp.length, 18);
    localHdr.writeUInt32LE(raw.length, 22);
    localHdr.writeUInt16LE(nameBuf.length, 26);
    localHdr.writeUInt16LE(0, 28);         // extra len

    localParts.push(localHdr, nameBuf, comp);

    const centralHdr = Buffer.alloc(46);
    centralHdr.writeUInt32LE(0x02014b50, 0); // central dir sig
    centralHdr.writeUInt16LE(20, 4);         // version made by
    centralHdr.writeUInt16LE(20, 6);         // version needed
    centralHdr.writeUInt16LE(0, 8);          // flags
    centralHdr.writeUInt16LE(8, 10);         // method: deflate
    centralHdr.writeUInt16LE(0, 12);
    centralHdr.writeUInt16LE(0x5421, 14);
    centralHdr.writeUInt32LE(crc, 16);
    centralHdr.writeUInt32LE(comp.length, 20);
    centralHdr.writeUInt32LE(raw.length, 24);
    centralHdr.writeUInt16LE(nameBuf.length, 28);
    centralHdr.writeUInt16LE(0, 30);         // extra len
    centralHdr.writeUInt16LE(0, 32);         // comment len
    centralHdr.writeUInt16LE(0, 34);         // disk start
    centralHdr.writeUInt16LE(0, 36);         // int attrs
    centralHdr.writeUInt32LE(0, 38);         // ext attrs
    centralHdr.writeUInt32LE(offset, 42);    // local header offset

    centralParts.push(centralHdr, nameBuf);
    offset += localHdr.length + nameBuf.length + comp.length;
  }

  const centralSize = centralParts.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  fs.mkdirSync(path.dirname(outZipPath), { recursive: true });
  fs.writeFileSync(outZipPath, Buffer.concat([...localParts, ...centralParts, eocd]));
  return files.length;
}

function validateManifestRefs(outDir, manifest) {
  const missing = [];
  const check = (relPath) => {
    if (!relPath || typeof relPath !== 'string') return;
    if (relPath.includes('*')) {
      const prefix = relPath.split('*')[0].replace(/\/$/, '');
      const fullPrefix = path.join(outDir, prefix);
      if (!fs.existsSync(fullPrefix)) missing.push(relPath);
      return;
    }
    if (!fs.existsSync(path.join(outDir, relPath))) {
      missing.push(relPath);
    }
  };

  if (manifest.background) {
    if (manifest.background.service_worker) check(manifest.background.service_worker);
    if (Array.isArray(manifest.background.scripts)) {
      manifest.background.scripts.forEach(check);
    }
  }
  if (Array.isArray(manifest.content_scripts)) {
    for (const cs of manifest.content_scripts) {
      if (Array.isArray(cs.js)) cs.js.forEach(check);
      if (Array.isArray(cs.css)) cs.css.forEach(check);
    }
  }
  if (manifest.action) {
    if (manifest.action.default_popup) check(manifest.action.default_popup);
    if (manifest.action.default_icon && typeof manifest.action.default_icon === 'object') {
      Object.values(manifest.action.default_icon).forEach(check);
    }
  }
  if (manifest.icons && typeof manifest.icons === 'object') {
    Object.values(manifest.icons).forEach(check);
  }
  if (Array.isArray(manifest.web_accessible_resources)) {
    for (const war of manifest.web_accessible_resources) {
      if (Array.isArray(war.resources)) war.resources.forEach(check);
    }
  }
  if (missing.length > 0) {
    throw new Error(`Missing manifest-referenced files in ${outDir}: ${missing.join(', ')}`);
  }
}

function buildTarget(target) {
  const rootManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  const version = rootManifest.version;
  const outDir = path.join(DIST, target);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  for (const file of ALLOW_FILES) {
    const src = path.join(ROOT, file);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(outDir, file));
  }
  for (const dir of ALLOW_DIRS) {
    const src = path.join(ROOT, dir);
    if (fs.existsSync(src)) copyDirRecursive(src, path.join(outDir, dir));
  }

  let manifest = rootManifest;
  if (target === 'firefox') {
    const patch = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'manifest.firefox.patch.json'), 'utf8'));
    manifest = structuredClone(rootManifest);
    manifest.browser_specific_settings = patch.browser_specific_settings;
    if (patch.backgroundTransform === 'service_worker_to_scripts' && manifest.background && manifest.background.service_worker) {
      const sw = manifest.background.service_worker;
      const nextBg = { scripts: [sw] };
      if (manifest.background.type) nextBg.type = manifest.background.type;
      manifest.background = nextBg;
    }
    fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  }

  validateManifestRefs(outDir, manifest);
  const zipPath = path.join(DIST, `immersetl-v${version}-${target}.zip`);
  const fileCount = writeZip(outDir, zipPath);
  const sizeBytes = fs.statSync(zipPath).size;
  const sizeKb = (sizeBytes / 1024).toFixed(1);
  console.log(`[build:${target}] ${fileCount} files -> ${path.relative(ROOT, zipPath).split(path.sep).join('/')} (${sizeKb} KB / ${sizeBytes} bytes)`);
  return { target, version, outDir, zipPath, fileCount, sizeBytes };
}

const arg = (process.argv[2] || 'all').toLowerCase();
if (!['chromium', 'firefox', 'all'].includes(arg)) {
  console.error(`Invalid target "${arg}". Use chromium, firefox, or all.`);
  process.exit(1);
}
const targets = arg === 'all' ? ['chromium', 'firefox'] : [arg];
for (const t of targets) buildTarget(t);
