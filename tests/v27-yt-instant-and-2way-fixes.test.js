'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

test('1. manifest.json registers yt-track-bridge.js in MAIN world at document_start', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert.ok(Array.isArray(manifest.content_scripts) && manifest.content_scripts.length >= 2);
  assert.ok(manifest.content_scripts[0].js.includes('content/content.js'), 'content_scripts[0] must remain ISOLATED');
  const mainEntry = manifest.content_scripts[1];
  assert.deepEqual(mainEntry.js, ['src/captions/track-hygiene.js', 'content/yt-track-bridge.js']);
  assert.equal(mainEntry.world, 'MAIN');
  assert.equal(mainEntry.run_at, 'document_start');
});

test('2. yt-track-bridge.js prevents video-switch YT Instant hijack, enforces menu-click guard, and recovers post-ad', () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  const prevCustomEvent = global.CustomEvent;
  const prevSetInterval = global.setInterval;
  const prevDateNow = Date.now;
  try {
    let fakeNow = 100000;
    Date.now = () => fakeNow;
    let pollFn = null;
    const winListeners = {};
    const docListeners = {};
    const dispatched = [];
    const setOptionCalls = [];
    let currentTrack = { languageCode: 'en' };
    let isAd = false;

    const mockPlayer = {
      classList: { contains: (c) => isAd && (c === 'ad-showing' || c === 'ad-interrupting') },
      getOption: (mod, key) => {
        if (mod === 'captions' && key === 'track') return currentTrack;
        if (mod === 'captions' && key === 'tracklist') return [{ languageCode: 'en', isTranslatable: true }];
        return [];
      },
      setOption: (mod, key, val) => { setOptionCalls.push({ mod, key, val }); currentTrack = val; },
      addEventListener: () => {}
    };

    global.setInterval = (fn) => { pollFn = fn; return { unref: () => {} }; };
    global.CustomEvent = class { constructor(type, opts) { this.type = type; this.detail = opts && opts.detail; } };
    global.document = {
      hidden: false,
      documentElement: { dataset: {} },
      querySelector: (sel) => (sel === '#movie_player' ? mockPlayer : null),
      addEventListener: (ev, cb) => {
        docListeners[ev] = docListeners[ev] || [];
        docListeners[ev].push(cb);
      }
    };
    global.window = {
      addEventListener: (ev, cb) => { winListeners[ev] = cb; },
      dispatchEvent: (ev) => {
        dispatched.push(ev);
        if (ev && ev.type && winListeners[ev.type]) winListeners[ev.type](ev);
      }
    };

    delete require.cache[require.resolve('../content/yt-track-bridge.js')];
    require('../content/yt-track-bridge.js');

    assert.equal(global.document.documentElement.dataset.itlTrackBridge, '1');

    // Extension mode sets desiredSyncMode = 'original'
    winListeners['itl-set-yt-track']({ detail: { mode: 'original' } });
    pollFn();

    // Navigate to new video: track is null while loading, then YouTube auto-hydrates English >> Japanese
    winListeners['yt-navigate-finish']();
    currentTrack = null;
    pollFn();
    fakeNow += 3000;
    currentTrack = { languageCode: 'en', translationLanguage: { languageCode: 'ja' } };
    pollFn();

    assert.equal(dispatched.filter(e => e.type === 'itl-yt-track-changed').length, 0, 'Must NOT hijack into YT Instant on video switch');
    assert.equal(currentTrack.translationLanguage, undefined, 'Must strip YouTube auto-restored tlang back to original');

    // Even if YouTube flips en| -> en|ja later without user menu click, must strip back
    currentTrack = { languageCode: 'en' };
    pollFn();
    fakeNow += 3000;
    currentTrack = { languageCode: 'en', translationLanguage: { languageCode: 'ja' } };
    pollFn();
    assert.equal(dispatched.filter(e => e.type === 'itl-yt-track-changed').length, 0, 'Late auto-restore without menu click must NOT trigger 2-Way Sync');
    assert.equal(currentTrack.translationLanguage, undefined);

    // Real user click on .ytp-menuitem DOES trigger 2-Way Sync
    (docListeners.click || []).forEach(fn => fn({ target: { closest: (sel) => sel.includes('.ytp-menuitem') ? {} : null } }));
    fakeNow += 500;
    currentTrack = { languageCode: 'en', translationLanguage: { languageCode: 'ja' } };
    pollFn();
    const changedEvs = dispatched.filter(e => e.type === 'itl-yt-track-changed');
    assert.equal(changedEvs.length, 1);
    assert.equal(changedEvs[0].detail.isAutoTranslated, true);
    assert.equal(changedEvs[0].detail.targetLang, 'ja');

    // Post-ad recovery: applyTrackSync during ad defers & re-applies when ad ends
    isAd = true;
    winListeners['itl-set-yt-track']({ detail: { mode: 'original' } });
    isAd = false;
    pollFn();
    assert.equal(currentTrack.translationLanguage, undefined, 'Deferred post-ad original sync must apply when ad ends');
  } finally {
    Date.now = prevDateNow;
    global.window = prevWindow;
    global.document = prevDoc;
    global.CustomEvent = prevCustomEvent;
    global.setInterval = prevSetInterval;
  }
});

test('3. yt-track-bridge.js detects empty 200 timedtext responses (VOD 1x, Live 3x) & replays early limits', async () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  const prevCustomEvent = global.CustomEvent;
  const prevSetInterval = global.setInterval;
  const prevDateNow = Date.now;
  try {
    let fakeNow = 200000;
    Date.now = () => fakeNow;
    const winListeners = {};
    const dispatched = [];
    let nextRes = { status: 200, headers: { get: () => null }, clone: () => ({ text: async () => '' }) };

    global.setInterval = () => ({ unref: () => {} });
    global.CustomEvent = class { constructor(type, opts) { this.type = type; this.detail = opts && opts.detail; } };
    global.document = { hidden: false, documentElement: { dataset: {} }, querySelector: () => null };
    global.window = {
      fetch: async () => nextRes,
      addEventListener: (ev, cb) => { winListeners[ev] = cb; },
      dispatchEvent: (ev) => { dispatched.push(ev); }
    };

    delete require.cache[require.resolve('../content/yt-track-bridge.js')];
    require('../content/yt-track-bridge.js');

    // Live segment requires 3 consecutive empty 200s
    await global.window.fetch('https://www.youtube.com/api/timedtext?lang=ja&tlang=en&sq=1');
    await new Promise(r => setImmediate(r));
    await global.window.fetch('https://www.youtube.com/api/timedtext?lang=ja&tlang=en&sq=2');
    await new Promise(r => setImmediate(r));
    assert.equal(dispatched.length, 0, '1-2 silent live segments must not false-trigger');

    // VOD empty 200 triggers immediately
    await global.window.fetch('https://www.youtube.com/api/timedtext?lang=ja&tlang=en&v=abc');
    await new Promise(r => setImmediate(r));
    const limitEvs = dispatched.filter(e => e.type === 'itl-yt-instant-limit');
    assert.equal(limitEvs.length, 1);
    assert.equal(limitEvs[0].detail.limited, true);
    assert.equal(limitEvs[0].detail.status, 200);

    // Early limit replays on itl-yt-bridge-ready
    winListeners['itl-yt-bridge-ready']();
    assert.equal(dispatched.filter(e => e.type === 'itl-yt-instant-limit').length, 2);

    // Non-empty 200 clears limit
    nextRes = { status: 200, headers: { get: () => null }, clone: () => ({ text: async () => '{"events":[{"segs":[{"utf8":"ok"}]}]}' }) };
    await global.window.fetch('https://www.youtube.com/api/timedtext?lang=ja&tlang=en&v=abc');
    await new Promise(r => setImmediate(r));
    const allLimits = dispatched.filter(e => e.type === 'itl-yt-instant-limit');
    assert.equal(allLimits[allLimits.length - 1].detail.limited, false);
  } finally {
    Date.now = prevDateNow;
    global.window = prevWindow;
    global.document = prevDoc;
    global.CustomEvent = prevCustomEvent;
    global.setInterval = prevSetInterval;
  }
});

test('4 & 5. settings.js reads res.status.ytInstant, popup.js hides (200) tag, and overlay.js skips heal during YT Instant cooldown', () => {
  const settingsSrc = fs.readFileSync(path.join(ROOT, 'content', 'settings.js'), 'utf8');
  assert.ok(settingsSrc.includes('const statusObj = (res && res.status && typeof res.status === \'object\') ? res.status : res;'));
  assert.ok(settingsSrc.includes('syncActiveModeRateLimitBanner();'));

  const popupSrc = fs.readFileSync(path.join(ROOT, 'popup.js'), 'utf8');
  assert.ok(popupSrc.includes('(yt.status && yt.status >= 400)'));

  const overlaySrc = fs.readFileSync(path.join(ROOT, 'content', 'overlay.js'), 'utf8');
  assert.ok(overlaySrc.includes("const isYtInstantCooling = rateLimitActiveSource === 'yt-instant' && rateLimitCooldownUntil > nowTs;"));
});
