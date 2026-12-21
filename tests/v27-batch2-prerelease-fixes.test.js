'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

test('Bug #7: overlay keeps ytInstantKnownCooldownUntil after dismissing pill', () => {
  const overlaySrc = fs.readFileSync(path.join(ROOT, 'content', 'overlay.js'), 'utf8');
  assert.ok(overlaySrc.includes('let ytInstantKnownCooldownUntil = 0;'));
  assert.ok(overlaySrc.includes("const isYtInstantCooling = rateLimitActiveSource === 'yt-instant' && rateLimitCooldownUntil > nowTs;"));
  assert.ok(overlaySrc.includes('if (!isYtInstantCooling && ytInstantKnownCooldownUntil <= nowTs && typeof ITL.syncYouTubeCaptionTrack === \'function\')'));
  assert.ok(overlaySrc.includes('const clampInitialFreeFloatingRender = () => {'));
});

test('Bug #8 & #9: yt-track-bridge ignores Ctrl+C / Alt+C / .ytp-subtitles-button and deduplicates silent live empty-200 events', async () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  const prevCustomEvent = global.CustomEvent;
  const prevSetInterval = global.setInterval;
  const prevDateNow = Date.now;

  try {
    let fakeNow = 700000;
    Date.now = () => fakeNow;
    const docListeners = {};
    const dispatched = [];
    const emptyRes = { status: 200, headers: { get: () => null }, clone: () => ({ text: async () => '' }) };

    global.setInterval = () => ({ unref: () => {} });
    global.CustomEvent = class { constructor(type, opts) { this.type = type; this.detail = opts && opts.detail; } };
    global.document = {
      hidden: false,
      documentElement: { dataset: {} },
      querySelector: () => null,
      addEventListener: (ev, cb) => {
        docListeners[ev] = docListeners[ev] || [];
        docListeners[ev].push(cb);
      }
    };
    global.window = {
      fetch: async () => emptyRes,
      addEventListener: () => {},
      dispatchEvent: (ev) => dispatched.push(ev)
    };

    delete require.cache[require.resolve('../content/yt-track-bridge.js')];
    require('../content/yt-track-bridge.js');

    // 4 consecutive silent live segments must emit limit ONLY ONCE (no IPC spam)
    await global.window.fetch('https://www.youtube.com/api/timedtext?lang=ja&tlang=id&sq=1');
    await global.window.fetch('https://www.youtube.com/api/timedtext?lang=ja&tlang=id&sq=2');
    await global.window.fetch('https://www.youtube.com/api/timedtext?lang=ja&tlang=id&sq=3');
    await global.window.fetch('https://www.youtube.com/api/timedtext?lang=ja&tlang=id&sq=4');
    await global.window.fetch('https://www.youtube.com/api/timedtext?lang=ja&tlang=id&sq=5');
    assert.equal(dispatched.filter(e => e.type === 'itl-yt-instant-limit').length, 1);

    const bridgeSrc = fs.readFileSync(path.join(ROOT, 'content', 'yt-track-bridge.js'), 'utf8');
    assert.ok(!bridgeSrc.includes("ev.key === 'c' || ev.key === 'C'"));
    assert.ok(!bridgeSrc.includes('.ytp-subtitles-button, .ytp-settings-button'));
    assert.ok(bridgeSrc.includes('ev.altKey || ev.ctrlKey || ev.metaKey'));
  } finally {
    Date.now = prevDateNow;
    global.window = prevWindow;
    global.document = prevDoc;
    global.CustomEvent = prevCustomEvent;
    global.setInterval = prevSetInterval;
  }
});

test('Bug #11 & #12: history.js preserves short dialogue lines and skips hidden #movie_player', () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  const prevLoc = global.location;
  try {
    const bodyChildren = [];
    const mockBody = {
      appendChild(el) { bodyChildren.push(el); el.parentElement = mockBody; }
    };
    const hiddenPlayer = {
      offsetWidth: 0,
      offsetHeight: 0,
      appendChild() {}
    };
    global.location = { pathname: '/' };
    global.document = {
      fullscreenElement: null,
      body: mockBody,
      querySelector: (sel) => (sel === '#movie_player' ? hiddenPlayer : null),
      querySelectorAll: () => [],
      getElementById: () => null,
      createElement: (tag) => ({
        tagName: String(tag).toUpperCase(),
        style: { setProperty() {} },
        classList: { add() {}, remove() {}, contains() { return false; } },
        appendChild() {},
        setAttribute() {},
        addEventListener() {},
        querySelector() { return null; },
        querySelectorAll() { return []; }
      })
    };
    global.window = {
      ImmerseTL: { settings: { isFreeFloating: false, showHistory: false } },
      ImmerseTL_Locales: require('../locales.js'),
      addEventListener: () => {}
    };

    delete require.cache[require.resolve('../content/history.js')];
    const history = require('../content/history.js');
    history.clear();

    // Short dialogue line "No" must NOT be swallowed by "know" in "I don't know what to say"
    history.update("I don't know what to say", { translation: 'Saya tidak tahu harus bilang apa' }, 10);
    history.update('No', { translation: 'Tidak' }, 14);
    assert.equal(history.list.length, 2, 'Short reply "No" must remain a separate history entry');

    // "Yes" must NOT be overwritten by "Yesterday we went out"
    history.update('Yes', { translation: 'Ya' }, 20);
    history.update('Yesterday we went out', { translation: 'Kemarin kami keluar' }, 24);
    assert.equal(history.list.length, 4, '"Yes" must not be overwritten by "Yesterday we went out"');

    // Hidden #movie_player must fall back to document.body with position: fixed
    history.ensureOverlay();
    assert.equal(history.overlay.parentElement, mockBody);
    assert.equal(history.overlay.style.position, 'fixed');
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
    global.location = prevLoc;
  }
});

test('Bug #14, #17, #18: locales parity, common.js punctuation boundary, background Cyrillic/VI spacing, popup.js wuwa & popup.css clean', () => {
  const locales = require('../locales.js');
  for (const lang of ['en', 'id', 'ja', 'ko', 'zh-CN']) {
    assert.ok(locales.UI_DICT[lang].msgGlossaryEmptyExport, `${lang}.msgGlossaryEmptyExport missing`);
    assert.ok(locales.UI_DICT[lang].msgGlossaryLimitReached, `${lang}.msgGlossaryLimitReached missing`);
  }
  for (const loc of ['en', 'id']) {
    const msg = JSON.parse(fs.readFileSync(path.join(ROOT, '_locales', loc, 'messages.json'), 'utf8'));
    assert.ok(msg.msgGlossaryEmptyExport && msg.msgGlossaryEmptyExport.message);
    assert.ok(msg.msgGlossaryLimitReached && msg.msgGlossaryLimitReached.message);
  }

  const popupSrc = fs.readFileSync(path.join(ROOT, 'popup.js'), 'utf8');
  assert.ok(popupSrc.includes("d.wuwaGlossaryEnabled === true ? 'wuwa' : null"));

  const popupCss = fs.readFileSync(path.join(ROOT, 'popup.css'), 'utf8');
  assert.ok(!popupCss.includes('tabFadeIn'), 'popup.css must have zero dangling tabFadeIn references');

  const common = require('../common.js');
  const custom = [{ source: 'Dr.', target: 'Doctor' }, { source: 'Dr. Ratio', target: 'Doctor Ratio' }];
  assert.equal(common.applyGlossaryPostTranslate('Addr. line', custom, []), 'Addr. line');
  assert.equal(common.applyGlossaryPostTranslate('Dr. Ratio spoke', custom, []), 'Doctor Ratio spoke');

  const bg = require('../background.js');
  assert.equal(bg.joinTranslatedSegments(['Привет', 'мир']), 'Привет мир');
  assert.equal(bg.joinTranslatedSegments(['Xin chào', 'bạn']), 'Xin chào bạn');
});
