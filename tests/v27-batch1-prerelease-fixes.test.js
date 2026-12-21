'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

function loadBridgeWithMock({ player, locationObj, fetchImpl } = {}) {
  const prevWindow = global.window;
  const prevDoc = global.document;
  const prevLocation = global.location;
  const prevCustomEvent = global.CustomEvent;
  const prevSetInterval = global.setInterval;
  const prevSetTimeout = global.setTimeout;
  const prevClearTimeout = global.clearTimeout;
  const prevDateNow = Date.now;

  let fakeNow = 500000;
  let pollFn = null;
  const winListeners = {};
  const docListeners = {};
  const dispatched = [];
  const timeouts = [];

  Date.now = () => fakeNow;
  global.setInterval = (fn) => { pollFn = fn; return { unref: () => {} }; };
  global.setTimeout = (fn, ms) => {
    const entry = { fn, ms, cleared: false };
    timeouts.push(entry);
    return entry;
  };
  global.clearTimeout = (entry) => { if (entry) entry.cleared = true; };
  global.CustomEvent = class { constructor(type, opts) { this.type = type; this.detail = opts && opts.detail; } };
  global.location = locationObj || { pathname: '/watch', search: '?v=vid1' };
  global.document = {
    hidden: false,
    documentElement: { dataset: {} },
    querySelector: (sel) => (sel === '#movie_player' ? player : null),
    addEventListener: (ev, cb) => {
      docListeners[ev] = docListeners[ev] || [];
      docListeners[ev].push(cb);
    }
  };
  global.window = {
    fetch: fetchImpl,
    addEventListener: (ev, cb) => { winListeners[ev] = cb; },
    dispatchEvent: (ev) => {
      dispatched.push(ev);
      if (ev && ev.type && winListeners[ev.type]) winListeners[ev.type](ev);
    }
  };

  delete require.cache[require.resolve('../content/yt-track-bridge.js')];
  require('../content/yt-track-bridge.js');

  return {
    getNow: () => fakeNow,
    advanceNow: (ms) => { fakeNow += ms; },
    poll: () => pollFn && pollFn(),
    winListeners,
    docListeners,
    dispatched,
    flushTimeouts: () => {
      const pending = timeouts.splice(0, timeouts.length);
      for (const t of pending) {
        if (!t.cleared) t.fn();
      }
    },
    restore: () => {
      Date.now = prevDateNow;
      global.window = prevWindow;
      global.document = prevDoc;
      global.location = prevLocation;
      global.CustomEvent = prevCustomEvent;
      global.setInterval = prevSetInterval;
      global.setTimeout = prevSetTimeout;
      global.clearTimeout = prevClearTimeout;
    }
  };
}

test('Bug #1: 2-Way CC Menu sync updates desiredSyncMode/desiredTargetLang and survives >10s expiry', () => {
  let currentTrack = { languageCode: 'en' };
  const setOptionCalls = [];
  const mockPlayer = {
    classList: { contains: () => false },
    getOption: (_mod, key) => {
      if (key === 'track') return currentTrack;
      if (key === 'tracklist') return [{ languageCode: 'en', isTranslatable: true }];
      return [];
    },
    setOption: (mod, key, val) => { setOptionCalls.push({ mod, key, val }); currentTrack = val; },
    addEventListener: () => {}
  };

  const env = loadBridgeWithMock({ player: mockPlayer });
  try {
    env.winListeners['itl-set-yt-track']({ detail: { mode: 'original' } });
    env.poll();

    // User manually clicks YT menu and selects Auto-Translate to Japanese
    (env.docListeners.click || []).forEach(fn => fn({ target: { closest: (sel) => sel.includes('.ytp-menuitem') ? {} : null } }));
    env.advanceNow(500);
    currentTrack = { languageCode: 'en', translationLanguage: { languageCode: 'ja' } };
    env.poll();

    let changed = env.dispatched.filter(e => e.type === 'itl-yt-track-changed');
    assert.equal(changed.length, 1);
    assert.equal(changed[0].detail.isAutoTranslated, true);
    assert.equal(changed[0].detail.targetLang, 'ja');

    // Expire >10s menu window and simulate CC blink -> must NOT revert back to original
    env.advanceNow(15000);
    currentTrack = null;
    env.poll();
    currentTrack = { languageCode: 'en', translationLanguage: { languageCode: 'ja' } };
    env.poll();
    assert.equal(currentTrack.translationLanguage && currentTrack.translationLanguage.languageCode, 'ja');

    // User manually turns Auto-Translate OFF -> confirm timer updates desiredSyncMode='original'
    env.advanceNow(3000);
    currentTrack = { languageCode: 'en' };
    env.poll();
    env.advanceNow(1500);
    env.flushTimeouts();
    changed = env.dispatched.filter(e => e.type === 'itl-yt-track-changed');
    assert.equal(changed.length, 2);
    assert.equal(changed[1].detail.isAutoTranslated, false);
    assert.equal(changed[1].detail.fromAutoTranslated, true);

    // Expire >10s and blink -> must NOT re-enable tlang=ja
    env.advanceNow(15000);
    currentTrack = null;
    env.poll();
    currentTrack = { languageCode: 'en' };
    env.poll();
    assert.equal(currentTrack.translationLanguage, undefined);
  } finally {
    env.restore();
  }
});

test('Bug #2 & #10: background.js throttles all-cooling probes and computes earliestCooldownUntil across all mirrors', async () => {
  const prevFetch = global.fetch;
  const prevDateNow = Date.now;
  try {
    let fakeNow = 1000000;
    Date.now = () => fakeNow;
    delete require.cache[require.resolve('../background.js')];
    const bg = require('../background.js');
    bg.resetMirrorCooldowns();

    const earliest = fakeNow + 60000;
    bg.markMirrorCooldown('googleapis-gtx', fakeNow, 60000, true);
    bg.markMirrorCooldown('clients5-dict', fakeNow, 180000, true);
    bg.markMirrorCooldown('google-gtx', fakeNow, 240000, true);

    let fetchCalls = 0;
    global.fetch = async () => {
      fetchCalls++;
      return { ok: false, status: 429, headers: { get: () => '' } };
    };

    const res1 = await bg.fetchWithMirrorFallback('Cue 1', 'id', false, 'en');
    assert.equal(res1.success, false);
    assert.equal(res1.rateLimited, true);
    assert.equal(fetchCalls, 1, 'First all-cooling request executes 1 probe');
    assert.equal(res1.cooldownUntil, earliest, 'Must NOT extend already-active cooldown on failed probe');

    // Second request 2s later must be throttled (0 live fetches)
    fakeNow += 2000;
    const res2 = await bg.fetchWithMirrorFallback('Cue 2', 'id', false, 'en');
    assert.equal(res2.success, false);
    assert.equal(res2.rateLimited, true);
    assert.equal(fetchCalls, 1, 'All-cooling probes must be throttled for 30s');
    assert.equal(res2.cooldownUntil, earliest);

    // After 31s, allows 1 probe again
    fakeNow += 29000;
    await bg.fetchWithMirrorFallback('Cue 3', 'id', false, 'en');
    assert.equal(fetchCalls, 2);
    bg.resetMirrorCooldowns();
  } finally {
    global.fetch = prevFetch;
    Date.now = prevDateNow;
  }
});

test('Bug #3: awaitingPostNavBaseline clears on CC-OFF after 2.5s so first manual toggle emits', () => {
  let currentTrack = null;
  const mockPlayer = {
    classList: { contains: () => false },
    getOption: (_mod, key) => (key === 'track' ? currentTrack : []),
    setOption: () => {},
    addEventListener: () => {}
  };
  const env = loadBridgeWithMock({ player: mockPlayer });
  try {
    env.winListeners['yt-navigate-finish']();
    env.poll();
    env.advanceNow(3000);
    env.poll(); // clears awaitingPostNavBaseline & sets lastObservedTrackKey=''

    (env.docListeners.click || []).forEach(fn => fn({ target: { closest: (sel) => sel.includes('.ytp-menuitem') ? {} : null } }));
    currentTrack = { languageCode: 'ja', translationLanguage: { languageCode: 'id' } };
    env.poll();

    const changed = env.dispatched.filter(e => e.type === 'itl-yt-track-changed');
    assert.equal(changed.length, 1);
    assert.equal(changed[0].detail.targetLang, 'id');
  } finally {
    env.restore();
  }
});

test('Bug #4: non-tlang /api/timedtext 200 in translate mode never clears active YT Instant limit or triggers empty-200', async () => {
  let nextRes = { status: 429, headers: { get: () => null } };
  const mockPlayer = {
    classList: { contains: () => false },
    getOption: () => null,
    setOption: () => {},
    addEventListener: () => {}
  };
  const env = loadBridgeWithMock({
    player: mockPlayer,
    fetchImpl: async () => nextRes
  });
  try {
    env.winListeners['itl-set-yt-track']({ detail: { mode: 'translate', targetLang: 'id' } });
    await global.window.fetch('https://www.youtube.com/api/timedtext?lang=ja&tlang=id&v=1');
    assert.equal(env.dispatched.filter(e => e.type === 'itl-yt-instant-limit').length, 1);

    // Base non-tlang 200 must NOT clear the active limit
    nextRes = { status: 200, headers: { get: () => null }, clone: () => ({ text: async () => '{"events":[{"segs":[{"utf8":"ok"}]}]}' }) };
    await global.window.fetch('https://www.youtube.com/api/timedtext?lang=ja&v=1');
    await new Promise(r => setImmediate(r));
    assert.equal(env.dispatched.filter(e => e.type === 'itl-yt-instant-limit').length, 1);

    // Real tlang 200 DOES clear the active limit
    await global.window.fetch('https://www.youtube.com/api/timedtext?lang=ja&tlang=id&v=1');
    await new Promise(r => setImmediate(r));
    const evs = env.dispatched.filter(e => e.type === 'itl-yt-instant-limit');
    assert.equal(evs.length, 2);
    assert.equal(evs[1].detail.limited, false);
  } finally {
    env.restore();
  }
});

test('Bug #20: empty track + Japanese tracklist[0] NEVER calls setOption to auto-enable Japanese CC', () => {
  const setOptionCalls = [];
  const mockPlayer = {
    classList: { contains: () => false },
    querySelector: () => ({ getAttribute: () => 'false' }),
    getOption: (_mod, key) => {
      if (key === 'track') return null;
      if (key === 'tracklist') return [{ languageCode: 'ja', kind: 'asr', isTranslatable: true }];
      return [];
    },
    setOption: (mod, key, val) => setOptionCalls.push({ mod, key, val }),
    addEventListener: () => {}
  };
  const env = loadBridgeWithMock({ player: mockPlayer });
  try {
    env.winListeners['itl-set-yt-track']({ detail: { mode: 'translate', targetLang: 'id' } });
    env.flushTimeouts();
    assert.equal(setOptionCalls.length, 0, 'Must never force-enable tracklist[0] (Japanese) when active track is empty');
  } finally {
    env.restore();
  }
});

test('Bug #5, #6, #21: static contracts for settings race guard, popup invisibleFxStyle refresh, and smoothed animations', () => {
  const settingsSrc = fs.readFileSync(path.join(ROOT, 'content', 'settings.js'), 'utf8');
  assert.ok(settingsSrc.includes('if (!ITL.settings || ITL.settings.isSubtitleOverlayEnabled === false || ITL.isChannelMuted) return;'));
  assert.ok(settingsSrc.includes('const startEpoch = settingsPatchEpoch;'));
  assert.ok(settingsSrc.includes('if (settingsPatchEpoch !== startEpoch) return;'));
  assert.ok(settingsSrc.includes('ITL.hasHydratedSettings = () => hasHydratedSettings;'));

  const popupSrc = fs.readFileSync(path.join(ROOT, 'popup.js'), 'utf8');
  assert.ok(popupSrc.includes('if (!isInvisible) return;'));
  assert.ok(popupSrc.includes("styleEl.value = fx.invisibleFxStyle || 'both';"));

  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  assert.ok(css.includes('.yt-smart-translate-text.anim-cue-in {'));
  assert.ok(css.includes('animation: ripple-in 0.30s ease-out forwards !important;'));
  assert.ok(css.includes('animation: cinematic-flip-in 0.28s'));
  assert.ok(css.includes('var(--itl-word-step, 18ms)'));

  const overlaySrc = fs.readFileSync(path.join(ROOT, 'content', 'overlay.js'), 'utf8');
  assert.ok(overlaySrc.includes('const RAPID_CUE_ANIM_GUARD_MS = 350;'));
  assert.ok(overlaySrc.includes("rootEl.style.setProperty('--itl-word-step', `${stepMs}ms`);"));
  assert.ok(overlaySrc.includes('ITL.hasHydratedSettings'));
});
