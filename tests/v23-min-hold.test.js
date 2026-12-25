const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const common = require(path.join(root, 'common.js'));

test('minHoldTime defaults, channel profile, and validation', () => {
  assert.equal(common.DEFAULT_SETTINGS.minHoldTime, '2500');
  assert.ok(common.CHANNEL_PROFILE_KEYS.includes('minHoldTime'));

  assert.equal(common.validateSettings({ minHoldTime: 'off' }).minHoldTime, 'off');
  assert.equal(common.validateSettings({ minHoldTime: '1500' }).minHoldTime, '1500');
  assert.equal(common.validateSettings({ minHoldTime: '2500' }).minHoldTime, '2500');
  assert.equal(common.validateSettings({ minHoldTime: '9999' }).minHoldTime, '2500');
  assert.equal(common.validateSettings({ minHoldTime: 1500 }).minHoldTime, '2500');
});

test('caption-source getHideGraceMs respects minHoldTime', () => {
  const code = fs.readFileSync(path.join(root, 'content/caption-source.js'), 'utf8');
  const sandbox = {
    window: { ImmerseTL: { settings: { minHoldTime: 'off' } } },
    document: { querySelectorAll: () => [], fullscreenElement: null },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval
  };
  vm.runInNewContext(code, sandbox);
  const cs = sandbox.window.ImmerseTL.captionSource;

  assert.equal(cs.getHideGraceMs(), 500);
  sandbox.window.ImmerseTL.settings.minHoldTime = '1500';
  assert.equal(cs.getHideGraceMs(), 1500);
  sandbox.window.ImmerseTL.settings.minHoldTime = '2500';
  assert.equal(cs.getHideGraceMs(), 2500);
  sandbox.window.ImmerseTL.settings.minHoldTime = 'invalid';
  assert.equal(cs.getHideGraceMs(), 500);
});

test('fullscreenDragX/Y validation and Reset Position in popup.js', () => {
  const v = common.validateSettings({ fullscreenDragX: 42, fullscreenDragY: -18 });
  assert.equal(v.fullscreenDragX, 42);
  assert.equal(v.fullscreenDragY, -18);

  const popupJs = fs.readFileSync(path.join(root, 'popup.js'), 'utf8');
  assert.match(popupJs, /fullscreenDragX:\s*0,\s*fullscreenDragY:\s*0/);
});

test('minHoldTime i18n keys exist in all 5 locales and _locales/en|id', () => {
  const keys = ['lblMinHoldTime', 'hintMinHoldTime', 'optMinHoldOff', 'optMinHold1500', 'optMinHold2500'];
  const localesCode = fs.readFileSync(path.join(root, 'locales.js'), 'utf8');
  for (const k of keys) {
    const matches = localesCode.match(new RegExp(`\\b${k}:`, 'g')) || [];
    assert.equal(matches.length, 5, `Expected 5 translations for ${k} in locales.js`);
  }
  for (const lang of ['en', 'id']) {
    const json = JSON.parse(fs.readFileSync(path.join(root, `_locales/${lang}/messages.json`), 'utf8'));
    for (const k of keys) {
      assert.ok(json[k] && typeof json[k].message === 'string' && json[k].message.length > 0, `Missing ${k} in _locales/${lang}`);
    }
  }
});

test('new text gradients exist in TEXT_GRADIENTS, validateSettings, and i18n', () => {
  const grads = ['emerald', 'sunset', 'amethyst', 'aurora', 'chrome'];
  for (const g of grads) {
    assert.ok(common.TEXT_GRADIENTS[g] && common.TEXT_GRADIENTS[g].startsWith('linear-gradient('), `Missing gradient ${g}`);
    assert.equal(common.validateSettings({ textGradient: g }).textGradient, g);
  }
  const keys = ['gradEmerald', 'gradSunset', 'gradAmethyst', 'gradAurora', 'gradChrome'];
  const localesCode = fs.readFileSync(path.join(root, 'locales.js'), 'utf8');
  for (const k of keys) {
    const matches = localesCode.match(new RegExp(`\\b${k}:`, 'g')) || [];
    assert.equal(matches.length, 5, `Expected 5 translations for ${k}`);
  }
});

test('emotion-shout no longer forces red glow text-shadow in styles.css', () => {
  const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
  assert.doesNotMatch(css, /\.emotion-shout[\s\S]{0,160}rgba\(\s*255,\s*50,\s*50/);
});

test('typewriter animation level is valid and localized in 5 languages', () => {
  assert.equal(common.validateSettings({ animationLevel: 'typewriter' }).animationLevel, 'typewriter');
  const localesCode = fs.readFileSync(path.join(root, 'locales.js'), 'utf8');
  const matches = localesCode.match(/\banimTypewriter:/g) || [];
  assert.equal(matches.length, 5);
});

test('popup-core custom select includes wheel damping, keyboard nav, and chevron/check indicators', () => {
  const coreCode = fs.readFileSync(path.join(root, 'popup/popup-core.js'), 'utf8');
  assert.match(coreCode, /addEventListener\('wheel',\s*clampWheel/);
  assert.match(coreCode, /PageDown/);
  assert.match(coreCode, /itl-cs-chevron/);
  assert.match(coreCode, /itl-cs-check/);
});

test('content.js exports ensureCaptionReady and hooks cold-load recovery events', () => {
  const code = fs.readFileSync(path.join(root, 'content/content.js'), 'utf8');
  assert.match(code, /function ensureCaptionReady\(\)/);
  assert.match(code, /yt-page-data-updated/);
  assert.match(code, /visibilitychange/);
  assert.match(code, /setTimeout\(ensureCaptionReady,\s*3000\)/);
});

test('overlay.js accepts continuation translation results on compact inline preview', () => {
  const code = fs.readFileSync(path.join(root, 'content/overlay.js'), 'utf8');
  assert.match(code, /isRollingContinuation/);
});

test('5 built-in game fonts exist on disk, in FONT_FAMILIES, resolveFontFamilyStack, and 5 locales', () => {
  const files = ['PressStart2P.woff2', 'Orbitron.woff2', 'Cinzel.woff2', 'Bangers.woff2', 'Fredoka.woff2'];
  for (const f of files) {
    const p = path.join(root, 'assets/fonts', f);
    assert.ok(fs.existsSync(p) && fs.statSync(p).size > 1000, `Missing font file ${f}`);
  }
  const families = ['pixel', 'scifi', 'fantasy', 'comic', 'vtuber'];
  for (const fam of families) {
    assert.ok(common.FONT_FAMILIES.includes(fam), `Missing ${fam} in FONT_FAMILIES`);
    assert.equal(common.validateSettings({ fontFamily: fam }).fontFamily, fam);
    assert.match(common.resolveFontFamilyStack(fam), /ITL /);
  }
  const keys = ['fontPixel', 'fontScifi', 'fontFantasy', 'fontComic', 'fontVtuber'];
  const localesCode = fs.readFileSync(path.join(root, 'locales.js'), 'utf8');
  for (const k of keys) {
    const matches = localesCode.match(new RegExp(`\\b${k}:`, 'g')) || [];
    assert.equal(matches.length, 5, `Expected 5 translations for ${k}`);
  }
});
