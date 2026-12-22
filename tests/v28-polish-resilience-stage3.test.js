const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const debouncedStorage = require('../src/storage/debounced-storage.js');
const selectors = require('../src/dom/selectors.js');
const locales = require('../locales.js');

const ROOT = path.resolve(__dirname, '..');

test('Stage 3: Transcript History keeps MAX_HISTORY=5000 and DEFAULT_RENDER_WINDOW=60 while wiring selectors', () => {
  const historySrc = fs.readFileSync(path.join(ROOT, 'content/history.js'), 'utf8');
  assert.match(historySrc, /const MAX_HISTORY = 5000;/);
  assert.match(historySrc, /const DEFAULT_RENDER_WINDOW = 60;/);
  assert.match(historySrc, /ImmerseTL_Selectors/);
});

test('Stage 3: debounced-storage consolidates 20 rapid writes into 1 and flushes immediately on demand', async () => {
  const calls = [];
  const writer = debouncedStorage.createDebouncedStorageWriter({
    storageSet: (patch) => calls.push(patch),
    delayMs: 30,
    bindLifecycle: false
  });
  for (let i = 1; i <= 20; i++) {
    writer.write({ fontSize: i });
  }
  assert.equal(calls.length, 0);
  assert.equal(writer.hasPending(), true);

  await new Promise((r) => setTimeout(r, 60));
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], { fontSize: 20 });
  assert.equal(writer.hasPending(), false);

  writer.write({ bgOpacity: 80 });
  assert.equal(writer.flush(), true);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1], { bgOpacity: 80 });
});

test('Stage 3: selectors.js uses primary selector and falls back cleanly when primary is missing', () => {
  const fakeDocPrimary = {
    querySelector: (sel) => (sel === '#movie_player' ? { id: 'movie_player' } : null)
  };
  assert.deepEqual(selectors.queryFirst('player', fakeDocPrimary), { id: 'movie_player' });

  const fakeDocFallback = {
    querySelector: (sel) => (sel === '#shorts-player' ? { id: 'shorts-player' } : null)
  };
  assert.deepEqual(selectors.queryFirst('player', fakeDocFallback), { id: 'shorts-player' });
});

test('Stage 3 / UI Cleanup: local-fun-facts is completely removed from disk, manifest, HTML, JS, and locales', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'src/stats/local-fun-facts.js')), false);

  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '2.7.0');
  assert.equal(manifest.content_scripts[0].js.includes('src/dom/selectors.js'), true);
  assert.equal(manifest.content_scripts[0].js.includes('src/stats/local-fun-facts.js'), false);
  assert.equal(manifest.content_scripts[1].world, 'MAIN');
  assert.equal(manifest.content_scripts[1].js.includes('src/dom/selectors.js'), false);

  const popupHtml = fs.readFileSync(path.join(ROOT, 'popup.html'), 'utf8');
  const popupJs = fs.readFileSync(path.join(ROOT, 'popup.js'), 'utf8');
  const translatorJs = fs.readFileSync(path.join(ROOT, 'content/translator.js'), 'utf8');
  assert.equal(popupHtml.includes('localFunFactsCard'), false);
  assert.equal(popupJs.includes('initLocalFunFacts'), false);
  assert.equal(translatorJs.includes('localStats'), false);

  const removedKeys = ['lblFunFactsTitle', 'lblStatLines', 'lblStatStitched', 'lblStatLore', 'btnResetStats'];
  const langs = ['en', 'id', 'ja', 'ko', 'zh-CN'];
  for (const lang of langs) {
    assert.ok(locales.UI_DICT[lang], `Missing locale ${lang}`);
    for (const k of removedKeys) {
      assert.equal(Object.prototype.hasOwnProperty.call(locales.UI_DICT[lang], k), false, `Removed key ${k} still in ${lang}`);
    }
  }
  for (const loc of ['en', 'id']) {
    const msgs = JSON.parse(fs.readFileSync(path.join(ROOT, '_locales', loc, 'messages.json'), 'utf8'));
    for (const k of removedKeys) {
      assert.equal(Object.prototype.hasOwnProperty.call(msgs, k), false, `Removed key ${k} still in _locales/${loc}`);
    }
  }
});

test('UI Overhaul (Crisp Dark Utility): removes PRO badge, relocates #subtitleDelayMs to Features, preserves critical IDs & neutral surfaces', () => {
  const popupHtml = fs.readFileSync(path.join(ROOT, 'popup.html'), 'utf8');
  const popupCss = fs.readFileSync(path.join(ROOT, 'popup.css'), 'utf8');
  const stylesCss = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');

  assert.equal(popupHtml.includes('badge-ver'), false);
  assert.equal(popupHtml.includes('>PRO<'), false);
  assert.equal(popupHtml.includes('data-i18n="uiSubtitle"'), false);
  assert.equal(popupHtml.includes('id="headerVerLabel"'), true);

  const criticalIds = [
    'enableSubtitle', 'fontSize', 'bgOpacity', 'bgBlur', 'target-lang', 'translate-mode',
    'minHoldTime', 'translationQuality', 'timingOffsetValue', 'timingOffsetMinusBtn',
    'timingOffsetPlusBtn', 'timingOffsetResetBtn', 'subtitleDelayMs', 'useNativeTranslation',
    'voiceSyncExtension', 'voiceSyncYtInstant', 'glossaryDrawer', 'glossarySourceInput',
    'glossaryTargetInput', 'glossaryAddBtn', 'glossarySearchInput', 'ui-accent', 'uiAccentSwatches'
  ];
  for (const id of criticalIds) {
    assert.equal(popupHtml.includes(`id="${id}"`), true, `Missing critical control #${id}`);
  }

  const generalMatch = popupHtml.match(/<div id="tab-general"[\s\S]*?<!-- TAB 2: THEME BUILDER -->/);
  const featuresMatch = popupHtml.match(/<div id="tab-features"[\s\S]*?<!-- TAB 4: TOOLS & SYSTEM -->/);
  assert.ok(generalMatch && !generalMatch[0].includes('id="subtitleDelayMs"'), '#subtitleDelayMs must be moved out of Tab General');
  assert.ok(featuresMatch && featuresMatch[0].includes('id="subtitleDelayMs"'), '#subtitleDelayMs must reside in Tab Features');

  assert.equal(popupCss.includes('#0E0E10'), true);
  assert.equal(popupCss.includes('#161619'), true);
  assert.equal(popupCss.includes('#1F1F23'), true);
  assert.equal(/box-shadow:[^\n]*accent-rgb/.test(popupCss), false, 'Popup CSS must not use neon accent box-shadow glows');

  const histTitleMatch = stylesCss.match(/\.yt-history-header-title\s*\{[\s\S]*?\}/);
  assert.ok(histTitleMatch && histTitleMatch[0].includes('#F4F4F5') && !histTitleMatch[0].includes('#ff4444'), 'History title must be neutral #F4F4F5');
  assert.equal(stylesCss.includes('.yt-history-accent-dot'), true);

  // Verify 5-locale key parity remains intact
  const enKeys = Object.keys(locales.UI_DICT.en);
  for (const lang of ['en', 'id', 'ja', 'ko', 'zh-CN']) {
    for (const k of enKeys) {
      assert.ok(locales.UI_DICT[lang][k], `Missing key ${k} in ${lang}`);
    }
  }
});

test('Micro-polish UX: 2-row timing stepper, shortcut list, clean glossaryEmpty and emoji-free Gradient', () => {
  const popupHtml = fs.readFileSync(path.join(ROOT, 'popup.html'), 'utf8');
  assert.equal(popupHtml.includes('class="timing-offset-header"'), true);
  assert.equal(popupHtml.includes('class="timing-stepper"'), true);
  assert.equal(popupHtml.includes('id="timingOffsetResetBtn"'), true);
  assert.equal(popupHtml.includes('id="timingOffsetMinusBtn"'), true);
  assert.equal(popupHtml.includes('id="timingOffsetValue"'), true);
  assert.equal(popupHtml.includes('id="timingOffsetPlusBtn"'), true);

  assert.equal(popupHtml.includes('data-i18n="lblShortcutTimingStep"'), true);
  assert.equal(popupHtml.includes('data-i18n="lblShortcutTimingReset"'), true);
  assert.equal(popupHtml.includes('Alt + ['), true);
  assert.equal(popupHtml.includes('Alt + ]'), true);
  assert.equal(popupHtml.includes('Alt + \\'), true);

  for (const lang of ['en', 'id', 'ja', 'ko', 'zh-CN']) {
    assert.equal(locales.UI_DICT[lang].glossaryEmpty.includes('📖'), false, `${lang}.glossaryEmpty must not contain book emoji`);
    assert.equal(locales.UI_DICT[lang].btnColorGradient.includes('✨'), false, `${lang}.btnColorGradient must not contain sparkles emoji`);
  }
});

test('Global Dropdown Overhaul & Presets Polish: no scroll arrows, MY PRESETS first, <=3 starters, hidden #ui-accent', () => {
  const popupHtml = fs.readFileSync(path.join(ROOT, 'popup.html'), 'utf8');
  const popupCss = fs.readFileSync(path.join(ROOT, 'popup.css'), 'utf8');
  const popupCore = fs.readFileSync(path.join(ROOT, 'popup', 'popup-core.js'), 'utf8');
  const popupPresets = fs.readFileSync(path.join(ROOT, 'popup', 'popup-presets.js'), 'utf8');

  // Timing offset monochrome SVG icon
  const timingBlock = popupHtml.match(/id="sessionTimingCard"[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/);
  assert.ok(timingBlock && timingBlock[0].includes('class="ui-ico"'), 'Timing Offset should have a monochrome SVG icon');

  // Scroll arrows removed, chevron & checkmark SVG added
  assert.equal(popupCore.includes('itl-cs-scroll-step'), false);
  assert.equal(popupCore.includes('▲'), false);
  assert.equal(popupCore.includes('▼'), false);
  assert.equal(popupCore.includes('itl-cs-chevron'), true);
  assert.equal(popupCore.includes('itl-cs-check'), true);
  assert.equal(popupCss.includes('itl-cs-scroll-step'), false);
  assert.equal(popupCss.includes('#1C1C21'), true);

  // MY PRESETS before STARTERS, max 3 starters
  const myIdx = popupHtml.indexOf('id="myPresetsGroup"');
  const defIdx = popupHtml.indexOf('id="defaultPresetsGroup"');
  assert.ok(myIdx > 0 && defIdx > myIdx, '#myPresetsGroup must appear before #defaultPresetsGroup');
  const startersMatch = popupHtml.match(/id="defaultPresetsGroup">([\s\S]*?)<\/optgroup>/);
  assert.ok(startersMatch);
  const starterOpts = startersMatch[1].match(/<option\b/g) || [];
  assert.ok(starterOpts.length <= 3, `Expected <= 3 starter presets, got ${starterOpts.length}`);

  // No auto emoji prepend in popup-presets.js & graceful fallback via STARTER_PRESET_KEYS
  assert.equal(popupPresets.includes("`${preset.icon || '⭐'}"), false);
  assert.equal(popupPresets.includes('STARTER_PRESET_KEYS'), true);

  // Redundant #ui-accent dropdown hidden with active label
  assert.equal(/<select[^>]*id="ui-accent"[^>]*hidden/.test(popupHtml), true);
  assert.equal(popupHtml.includes('id="uiAccentActiveLabel"'), true);

  // Locale parity for new key
  for (const lang of ['en', 'id', 'ja', 'ko', 'zh-CN']) {
    assert.ok(locales.UI_DICT[lang].msgNoSavedPresets, `${lang}.msgNoSavedPresets missing`);
  }
});
