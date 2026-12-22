const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sessionTiming = require('../src/timing/session-offset.js');
const locales = require('../locales.js');

const ROOT = path.resolve(__dirname, '..');

test('Stage 2B: session-offset steps +-250ms, clamps [-5000, 5000], resets to 0, and formats cleanly', () => {
  const ctrl = sessionTiming.createSessionTimingController();
  assert.equal(ctrl.getOffsetMs(), 0);
  assert.equal(ctrl.formatOffset(), '0.00s');

  assert.equal(ctrl.step(250), 250);
  assert.equal(ctrl.formatOffset(), '+0.25s');
  assert.equal(ctrl.step(-500), -250);
  assert.equal(ctrl.formatOffset(), '-0.25s');

  ctrl.setOffsetMs(99999);
  assert.equal(ctrl.getOffsetMs(), 5000);
  ctrl.setOffsetMs(-99999);
  assert.equal(ctrl.getOffsetMs(), -5000);

  ctrl.reset();
  assert.equal(ctrl.getOffsetMs(), 0);
});

test('Stage 2B: session-offset VOD shift and Live realistic adjustment', () => {
  const ctrl = sessionTiming.createSessionTimingController();
  ctrl.setOffsetMs(500);
  assert.equal(ctrl.applyVodTimeMs(10000), 9500);
  assert.deepEqual(ctrl.computeLiveTimingAdjustment(300), { extraDelayMs: 500, effectiveDebounceMs: 300 });

  ctrl.setOffsetMs(-500);
  assert.equal(ctrl.applyVodTimeMs(10000), 10500);
  assert.deepEqual(ctrl.computeLiveTimingAdjustment(300), { extraDelayMs: 0, effectiveDebounceMs: 0 });
  assert.deepEqual(ctrl.computeLiveTimingAdjustment(800), { extraDelayMs: 0, effectiveDebounceMs: 300 });
});

test('Stage 2B: Alt+[ / Alt+] / Alt+\\ shortcuts work on normal targets and are ignored on editable inputs', () => {
  const ctrl = sessionTiming.createSessionTimingController();
  const body = { tagName: 'DIV', isContentEditable: false };
  const input = { tagName: 'INPUT', isContentEditable: false };
  const textarea = { tagName: 'TEXTAREA', isContentEditable: false };
  const editable = { tagName: 'DIV', isContentEditable: true };

  assert.equal(ctrl.handleKeydown({ altKey: true, code: 'BracketRight', target: body }).offsetMs, 250);
  assert.equal(ctrl.handleKeydown({ altKey: true, code: 'BracketLeft', target: body }).offsetMs, 0);
  assert.equal(ctrl.handleKeydown({ altKey: true, code: 'BracketRight', target: input }).handled, false);
  assert.equal(ctrl.handleKeydown({ altKey: true, code: 'BracketRight', target: textarea }).handled, false);
  assert.equal(ctrl.handleKeydown({ altKey: true, code: 'BracketRight', target: editable }).handled, false);

  ctrl.step(500);
  const resetRes = ctrl.handleKeydown({ altKey: true, code: 'Backslash', target: body });
  assert.equal(resetRes.handled, true);
  assert.equal(resetRes.offsetMs, 0);
});

test('Stage 2B: manifest keeps v2.7.0, session-offset wired, Stage 2A reset gap fixed, and history quick-fix wired', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '2.7.0');
  assert.equal(manifest.content_scripts[0].js.includes('src/timing/session-offset.js'), true);

  const translatorSrc = fs.readFileSync(path.join(ROOT, 'content/translator.js'), 'utf8');
  assert.match(translatorSrc, /function resetContext\(\)[\s\S]*?sessionAsrCache\.clear\(\)/);

  const historySrc = fs.readFileSync(path.join(ROOT, 'content/history.js'), 'utf8');
  assert.match(historySrc, /function saveQuickFixGlossaryEntry/);
  assert.match(historySrc, /cancelVodPrefetch/);
  assert.match(historySrc, /yt-history-fix-saved/);

  const voiceSyncSrc = fs.readFileSync(path.join(ROOT, 'content/voice-sync.js'), 'utf8');
  assert.match(voiceSyncSrc, /ImmerseTL_SessionTiming/);
  assert.match(voiceSyncSrc, /applyVodTimeMs/);

  const settingsSrc = fs.readFileSync(path.join(ROOT, 'content/settings.js'), 'utf8');
  assert.match(settingsSrc, /adjustSessionTiming/);
  assert.match(settingsSrc, /handleKeydown/);
});

test('Stage 2B: locales.js has 5-locale parity for all new Stage 2B keys', () => {
  const langs = ['en', 'id', 'ja', 'ko', 'zh-CN'];
  const keys = ['lblTimingOffsetSession', 'btnFixLore', 'lblFixLoreSaved', 'hintFixLoreLong', 'lblPassPre', 'lblPassPost'];
  for (const lang of langs) {
    assert.ok(locales.UI_DICT[lang], `Missing locale ${lang}`);
    for (const k of keys) {
      assert.ok(locales.UI_DICT[lang][k], `Missing ${k} in ${lang}`);
    }
  }
});
