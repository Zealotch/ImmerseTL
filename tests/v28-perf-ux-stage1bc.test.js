const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

test('Fase 0: no dead live-adaptive-debounce.js in manifest/disk, IndexedDB isolated to background, cacheSetMany wired', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '2.7.0');
  assert.deepEqual(manifest.permissions, ['storage']);
  assert.ok(!manifest.content_scripts[0].js.includes('src/network/live-adaptive-debounce.js'));
  assert.equal(fs.existsSync(path.join(ROOT, 'src', 'network', 'live-adaptive-debounce.js')), false);

  const translatorSrc = fs.readFileSync(path.join(ROOT, 'content', 'translator.js'), 'utf8');
  assert.ok(!translatorSrc.includes('indexedDB.open'));
  assert.ok(translatorSrc.includes('cacheSetMany'));

  const bgSrc = fs.readFileSync(path.join(ROOT, 'background.js'), 'utf8');
  assert.ok(bgSrc.includes("request.action === 'cacheSetMany'"));
});

test('Tahap 1B: single-pass compiled glossary preserves longest-match and memoizes compilation', () => {
  const common = require('../common.js');
  const entries = [
    { source: '今汐', target: 'Jinhsi' },
    { source: '今汐ちゃん', target: 'Jinhsi-chan' },
    { source: '鳴潮', target: 'Wuthering Waves' }
  ];
  const before = common.getGlossaryPatternCompileCount();
  const r1 = common.applyGlossaryPreTranslate('今汐ちゃんと鳴潮', entries);
  const afterFirst = common.getGlossaryPatternCompileCount();
  assert.ok(afterFirst > before, 'first compile should increment counter');

  const r2 = common.applyGlossaryPreTranslate('今汐ちゃんと鳴潮', entries);
  assert.equal(common.getGlossaryPatternCompileCount(), afterFirst, 'repeated call with same entries must reuse cached matcher');
  assert.deepEqual(r1.tokens.map(t => t.target), ['Jinhsi-chan', 'Wuthering Waves']);
  assert.equal(r1.text, r2.text);

  const updated = [...entries, { source: '漂泊者', target: 'Rover' }];
  common.applyGlossaryPreTranslate('漂泊者', updated);
  assert.ok(common.getGlossaryPatternCompileCount() > afterFirst, 'changed entries must recompile');
});

test('Tahap 1B: ambient glow uses <=16x9 canvas, 350-500ms interval, and auto-pauses cleanly', () => {
  const ambientGlow = require('../content/ambient-glow.js');
  assert.ok(ambientGlow.SAMPLE_W <= 16 && ambientGlow.SAMPLE_H <= 9);
  assert.ok(ambientGlow.SAMPLE_INTERVAL_MS >= 350 && ambientGlow.SAMPLE_INTERVAL_MS <= 500);

  const prevDoc = global.document;
  const listeners = new Map();
  global.document = {
    visibilityState: 'hidden',
    hidden: true,
    addEventListener: (ev, fn) => listeners.set(ev, fn),
    removeEventListener: (ev) => listeners.delete(ev),
    querySelector: () => null,
    getElementById: () => null
  };
  global.window.ImmerseTL.settings = { ambientGlowEnabled: true, isSubtitleOverlayEnabled: true };
  try {
    ambientGlow.syncState();
    assert.equal(ambientGlow.isRunning, false, 'must stay paused while document is hidden');
  } finally {
    ambientGlow.cleanup();
    global.document = prevDoc;
  }
});

test('Tahap 1B: styles.css applies contain: layout style on overlay wrapper', () => {
  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  assert.ok(/#yt-smart-translate-overlay\s*\{[\s\S]*?contain:\s*layout\s+style;/.test(css));
});

test('Tahap 1C: status UX suppresses Mirror cooling down label and syncs all 5 locales', () => {
  const popupSrc = fs.readFileSync(path.join(ROOT, 'popup.js'), 'utf8');
  assert.ok(!popupSrc.includes("stateClass = 'is-degraded'"));
  assert.ok(popupSrc.includes('rlStatusExtDegradedTooltip'));
  assert.ok(popupSrc.includes('rlStatusNoCcHint'));
  assert.ok(popupSrc.includes("actionType = 'switch-yt-instant'"));

  const localesSrc = fs.readFileSync(path.join(ROOT, 'locales.js'), 'utf8');
  assert.equal((localesSrc.match(/rlStatusNoCcHint:/g) || []).length, 5);
  assert.equal((localesSrc.match(/rlStatusExtDegradedTooltip:/g) || []).length, 5);
});
