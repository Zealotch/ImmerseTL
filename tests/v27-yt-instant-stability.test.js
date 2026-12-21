const test = require('node:test');
const assert = require('node:assert/strict');

test('YT Instant adaptive hold extends hide-grace when minHoldTime is off', () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  try {
    global.document = { querySelector: () => null, querySelectorAll: () => [] };
    global.window = {
      ImmerseTL_Common: require('../common.js'),
      ImmerseTL: {
        settings: { minHoldTime: 'off', useNativeTranslation: false },
        overlay: { currentText: '' },
        cueStabilizer: { isLiveStream: () => false, isLiveAntiBurstActive: () => false }
      }
    };
    delete require.cache[require.resolve('../content/caption-source.js')];
    require('../content/caption-source.js');
    const cs = global.window.ImmerseTL.captionSource;

    assert.equal(cs.getHideGraceMs('Short cue.'), 500);

    global.window.ImmerseTL.settings.useNativeTranslation = true;
    const shortNative = cs.getHideGraceMs('Ok.');
    const longNative = cs.getHideGraceMs('This is a full auto-translated sentence from YouTube captions.');
    assert.ok(shortNative >= 950 && shortNative <= 1200, `Expected short native hold 950-1200ms, got ${shortNative}`);
    assert.ok(longNative >= 1600 && longNative <= 1800, `Expected long native hold 1600-1800ms, got ${longNative}`);

    global.window.ImmerseTL.cueStabilizer.isLiveStream = () => true;
    const liveShort = cs.getHideGraceMs('Ok.');
    const liveLong = cs.getHideGraceMs('This is a full auto-translated sentence from YouTube live stream captions.');
    assert.ok(liveShort >= 1250 && liveLong <= 2000);

    global.window.ImmerseTL.settings.minHoldTime = '2500';
    assert.equal(cs.getHideGraceMs('Ok.'), 2500);
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
  }
});

test('caption-source multi-window per-segment banner filter & 1-shot rAF layout retry', async () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  const prevMO = global.MutationObserver;
  const prevRaf = global.requestAnimationFrame;
  const prevCancelRaf = global.cancelAnimationFrame;
  try {
    let moCallback = null;
    const rafQueue = [];
    const processed = [];

    global.MutationObserver = class {
      constructor(cb) { moCallback = cb; }
      observe() {}
      disconnect() {}
    };
    global.requestAnimationFrame = (fn) => {
      rafQueue.push(fn);
      return rafQueue.length;
    };
    global.cancelAnimationFrame = () => {};

    const makeSeg = (text, sized) => ({
      textContent: text,
      offsetWidth: sized ? 100 : 0,
      offsetHeight: sized ? 24 : 0,
      closest: () => null
    });

    const win1Seg = makeSeg('Earlier line', true);
    const win1 = {
      style: {},
      offsetWidth: 200,
      offsetHeight: 30,
      textContent: 'Earlier line',
      querySelector: () => win1Seg,
      querySelectorAll: () => [win1Seg]
    };

    const bannerSeg = makeSeg('Japanese (auto-generated) >> English', true);
    const realSeg = makeSeg('Welcome to the stream!', true);
    const win2 = {
      style: {},
      offsetWidth: 240,
      offsetHeight: 30,
      textContent: 'Japanese (auto-generated) >> English Welcome to the stream!',
      querySelector: () => realSeg,
      querySelectorAll: () => [bannerSeg, realSeg]
    };

    let layoutReady = false;
    const singleSeg = {
      textContent: 'Instant translated cue',
      get offsetWidth() { return layoutReady ? 180 : 0; },
      get offsetHeight() { return layoutReady ? 24 : 0; },
      closest: () => null
    };
    const container = {
      isConnected: true,
      dataset: {},
      style: {},
      get offsetWidth() { return layoutReady ? 200 : 0; },
      get offsetHeight() { return layoutReady ? 30 : 0; },
      closest: () => null,
      contains: () => false,
      querySelector: () => singleSeg,
      querySelectorAll: (sel) => sel.includes('caption-segment') ? [singleSeg] : []
    };

    global.document = {
      hidden: false,
      querySelector: (sel) => (sel === 'video' ? { paused: false, playbackRate: 1 } : null),
      querySelectorAll: (sel) => (sel.includes('ytp-caption-window-container') ? [container] : [])
    };

    delete require.cache[require.resolve('../content/caption-processor.js')];
    const cp = require('../content/caption-processor.js');
    global.window = {
      ImmerseTL: {
        settings: { isSubtitleOverlayEnabled: true, useNativeTranslation: true, minHoldTime: 'off' },
        captionProcessor: cp,
        cueStabilizer: { process: (t) => processed.push(t) },
        overlay: { updateVisibility() {}, currentTextElement: { innerHTML: '', style: {} }, element: { isConnected: true, classList: { add() {}, remove() {}, contains: () => false } } }
      }
    };

    delete require.cache[require.resolve('../content/caption-source.js')];
    require('../content/caption-source.js');
    const cs = global.window.ImmerseTL.captionSource;

    // 1. Multi-window: banner + real dialogue in win2 must still select win2
    const multiContainer = {
      querySelectorAll: (sel) => sel.includes('caption-window') ? [win1, win2] : [bannerSeg, realSeg]
    };
    assert.equal(cs.extractCaptionText(multiContainer), 'Welcome to the stream!');

    // 2. Layout 0x0 on microtask mutation -> triggers 1-shot rAF retry -> emits once layout is ready
    cs.checkObserver();
    assert.equal(processed.length, 0);
    moCallback();
    await new Promise(r => setTimeout(r, 0));
    assert.equal(processed.length, 0);
    assert.equal(rafQueue.length, 1, 'Expected 1-shot rAF layout retry');

    layoutReady = true;
    rafQueue.shift()();
    assert.deepEqual(processed, ['Instant translated cue']);
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
    global.MutationObserver = prevMO;
    global.requestAnimationFrame = prevRaf;
    global.cancelAnimationFrame = prevCancelRaf;
  }
});

test('cueStabilizer single-pass YT Instant fast path & overlay live leak guard + cancelNativeCoalesce', async () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  try {
    const calls = [];
    global.window = {
      ImmerseTL: {
        settings: { useNativeTranslation: true, translationQuality: 'balanced' },
        captionProcessor: require('../content/caption-processor.js'),
        overlay: {
          updateCustomSubtitle: (...args) => calls.push(args)
        }
      }
    };
    delete require.cache[require.resolve('../content/cue-stabilizer.js')];
    const stab = require('../content/cue-stabilizer.js');

    stab.process('Hello from YT Instant');
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0], ['Hello from YT Instant', false, true, false]);
    assert.equal(stab.retranslateCurrentCue(), true);
    assert.equal(calls.length, 2);

    // Overlay guard: short 3-4 char JP interjections & Live 5 leaks do not trigger track bounce
    let healCalls = 0;
    const makeEl = () => ({
      id: '', className: '', innerHTML: '', textContent: '',
      style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => '' },
      dataset: {}, children: [], isConnected: true,
      classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } },
      appendChild(c) { this.children.push(c); return c; },
      insertBefore(c) { this.children.unshift(c); return c; },
      addEventListener() {}, querySelector: () => null, querySelectorAll: () => [],
      getBoundingClientRect: () => ({ width: 1280, height: 64 })
    });
    const player = makeEl();
    const byId = new Map();
    global.document = {
      documentElement: makeEl(),
      body: player,
      createElement: () => {
        const el = makeEl();
        Object.defineProperty(el, 'id', { get() { return this._id || ''; }, set(v) { this._id = v; if (v) byId.set(v, this); } });
        return el;
      },
      getElementById: (id) => byId.get(id) || null,
      querySelector: () => player,
      querySelectorAll: () => []
    };
    global.window = {
      ImmerseTL: {
        settings: {
          isSubtitleOverlayEnabled: true, useNativeTranslation: true,
          targetLang: 'en', translateMode: 'default', subtitleTheme: 'default',
          wordGlowEnabled: false, autoEmojiEnabled: false, glossaryEnabled: false
        },
        syncYouTubeCaptionTrack: () => { healCalls++; },
        cueStabilizer: { isLiveStream: () => true },
        captionProcessor: require('../content/caption-processor.js'),
        translator: {
          getCachedTranslation: () => null,
          highlightSafeText: (s) => s,
          postProcessTranslation: (s) => s
        },
        translationTrigger: {
          scheduleTranslation: (p) => p.onResult({ translation: 'Rescued', sourceLang: 'ja', romaji: '' })
        }
      }
    };
    delete require.cache[require.resolve('../content/overlay.js')];
    require('../content/overlay.js');
    const ov = global.window.ImmerseTL.overlay;
    ov.create();
    ov._resetNativeHealForTest();

    // Short 3-4 char JP interjections must NOT bounce track
    ov.updateCustomSubtitle('なるほど', true, true, false);
    ov.updateCustomSubtitle('すごいね', true, true, false);
    ov.updateCustomSubtitle('ほんとに', true, true, false);
    assert.equal(healCalls, 0);

    // Live stream requires 6 consecutive distinct pure-foreign cues (>=5 chars)
    for (let i = 1; i <= 5; i++) {
      ov.updateCustomSubtitle(`これはテストの文章です${i}`, true, true, false);
    }
    assert.equal(healCalls, 0, '5 leaks on Live must stay below 6-leak bounce threshold');
    ov.updateCustomSubtitle('これは六番目のテスト文章です', true, true, false);
    assert.equal(healCalls, 1, '6th consecutive leak on Live triggers 1 track heal');

    // cancelNativeCoalesce prevents queued micro-coalesced paint from firing after fade-out
    ov.updateCustomSubtitle('First English line', false, true, false);
    ov.updateCustomSubtitle('First English line extended', false, false, false);
    ov.cancelNativeCoalesce();
    await new Promise(r => setTimeout(r, 140));
    assert.ok(!ov.currentTextElement.innerHTML.includes('extended'));
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
  }
});

test('2-way yt-track-bridge cooldown preservation & safe manual Auto-Translate OFF sync', async () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  const prevCustomEvent = global.CustomEvent;
  const prevSetInterval = global.setInterval;
  const prevDateNow = Date.now;
  try {
    let fakeNow = 10000;
    Date.now = () => fakeNow;
    let pollFn = null;
    const winListeners = {};
    const dispatched = [];
    let currentTrack = { languageCode: 'ja' };

    const mockPlayer = {
      getOption: (mod, key) => (mod === 'captions' && key === 'track') ? currentTrack : [],
      setOption: () => {},
      addEventListener: () => {}
    };
    global.setInterval = (fn) => { pollFn = fn; return { unref: () => {} }; };
    global.CustomEvent = class { constructor(type, opts) { this.type = type; this.detail = opts && opts.detail; } };
    global.document = { hidden: false, querySelector: (sel) => (sel === '#movie_player' ? mockPlayer : null) };
    global.window = {
      addEventListener: (ev, cb) => { winListeners[ev] = cb; },
      dispatchEvent: (ev) => { dispatched.push(ev); }
    };

    delete require.cache[require.resolve('../content/yt-track-bridge.js')];
    require('../content/yt-track-bridge.js');

    // Navigate resets baseline; initial poll observes ja|
    const trackChanged = () => dispatched.filter(e => e.type === 'itl-yt-track-changed');
    winListeners['yt-navigate-finish']();
    fakeNow += 1000;
    pollFn();
    assert.equal(trackChanged().length, 0);

    // User selects >> English during <2500ms nav cooldown -> deferred, NOT swallowed
    currentTrack = { languageCode: 'ja', translationLanguage: { languageCode: 'en' } };
    fakeNow += 500;
    pollFn();
    assert.equal(trackChanged().length, 0);

    // After cooldown passes, next poll MUST emit itl-yt-track-changed
    fakeNow += 1500;
    pollFn();
    assert.equal(trackChanged().length, 1);
    assert.equal(trackChanged()[0].detail.isAutoTranslated, true);
    assert.equal(trackChanged()[0].detail.targetLang, 'en');

    // Manual Auto-Translate OFF (ja|en -> ja|) confirms after 1200ms
    currentTrack = { languageCode: 'ja' };
    fakeNow += 1000;
    pollFn();
    assert.equal(trackChanged().length, 1, 'Must wait 1200ms confirmation before emitting manual OFF');
    fakeNow += 1300;
    await new Promise(r => setTimeout(r, 1260));
    assert.equal(trackChanged().length, 2);
    assert.equal(trackChanged()[1].detail.isAutoTranslated, false);
    assert.equal(trackChanged()[1].detail.fromAutoTranslated, true);
  } finally {
    Date.now = prevDateNow;
    global.window = prevWindow;
    global.document = prevDoc;
    global.CustomEvent = prevCustomEvent;
    global.setInterval = prevSetInterval;
  }
});

test('settings.js turns off useNativeTranslation only on confirmed manual Auto-Translate OFF', () => {
  const prevWindow = global.window;
  const prevChrome = global.chrome;
  try {
    const listeners = {};
    const savedPatches = [];
    let trackSyncDispatches = 0;
    let retranslated = 0;

    global.window = {
      ImmerseTL_Common: require('../common.js'),
      ImmerseTL: {
        overlay: { applyThemeAndStyles() {}, updateVisibility() {} },
        cueStabilizer: { currentText: '日本語テキスト', retranslateCurrentCue: () => { retranslated++; return true; } },
        translationTrigger: { invalidateCurrentRequest() {}, cancelPendingTranslation() {} },
        captionSource: { syncCurrentCaption: () => true }
      },
      addEventListener: (ev, cb) => { listeners[ev] = cb; },
      dispatchEvent: (ev) => { if (ev && ev.type === 'itl-set-yt-track') trackSyncDispatches++; }
    };
    global.chrome = {
      runtime: { id: 'test-ext', onMessage: { addListener: () => {} } },
      storage: {
        local: { get: () => {}, set: (p) => savedPatches.push(p) },
        onChanged: { addListener: () => {} }
      }
    };

    delete require.cache[require.resolve('../content/settings.js')];
    require('../content/settings.js');
    const ITL = global.window.ImmerseTL;
    ITL.settings.useNativeTranslation = true;

    // Unconfirmed/non-transition OFF must NOT flip useNativeTranslation
    listeners['itl-yt-track-changed']({ detail: { isAutoTranslated: false, fromAutoTranslated: false, sourceLang: 'ja' } });
    assert.equal(ITL.settings.useNativeTranslation, true);

    // Confirmed manual Auto-Translate OFF flips back cleanly without echoing to YouTube
    listeners['itl-yt-track-changed']({ detail: { isAutoTranslated: false, fromAutoTranslated: true, sourceLang: 'ja' } });
    assert.equal(ITL.settings.useNativeTranslation, false);
    assert.equal(trackSyncDispatches, 0);
    assert.equal(retranslated, 1);
    assert.deepEqual(savedPatches[savedPatches.length - 1], { useNativeTranslation: false });
  } finally {
    global.window = prevWindow;
    global.chrome = prevChrome;
  }
});

test('chunkCaptionText preserves 2-sentence YT Instant burst with relaxed options', () => {
  const cp = require('../content/caption-processor.js');
  const burst = 'I think this boss fight is actually really tough right now, honestly. Let us try again with a completely different team build!';
  const defaultOut = cp.chunkCaptionText(burst);
  const nativeOut = cp.chunkCaptionText(burst, { maxLatinChars: 175, maxWords: 30 });
  assert.equal(defaultOut, 'Let us try again with a completely different team build!');
  assert.equal(nativeOut, burst);
});

test('yt-track-bridge seek guard prevents DVR seek from turning off YT Instant', async () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  const prevCustomEvent = global.CustomEvent;
  const prevSetInterval = global.setInterval;
  const prevDateNow = Date.now;
  try {
    let fakeNow = 20000;
    Date.now = () => fakeNow;
    let pollFn = null;
    const winListeners = {};
    const docListeners = {};
    const dispatched = [];
    let currentTrack = { languageCode: 'ja', translationLanguage: { languageCode: 'en' } };
    const setOptionCalls = [];

    const mockVideo = { tagName: 'VIDEO', seeking: false };
    const mockPlayer = {
      getOption: (mod, key) => {
        if (mod === 'captions' && key === 'track') return currentTrack;
        if (mod === 'captions' && key === 'tracklist') return [{ languageCode: 'ja', isTranslatable: true }];
        if (mod === 'captions' && key === 'translationLanguages') return [{ languageCode: 'en' }];
        return [];
      },
      setOption: (mod, key, val) => { setOptionCalls.push({ mod, key, val }); currentTrack = val; },
      querySelector: (sel) => (sel === 'video' ? mockVideo : null),
      addEventListener: () => {}
    };
    global.setInterval = (fn) => { pollFn = fn; return { unref: () => {} }; };
    global.CustomEvent = class { constructor(type, opts) { this.type = type; this.detail = opts && opts.detail; } };
    global.document = {
      hidden: false,
      querySelector: (sel) => (sel === '#movie_player' ? mockPlayer : null),
      addEventListener: (ev, cb) => { docListeners[ev] = cb; }
    };
    global.window = {
      addEventListener: (ev, cb) => { winListeners[ev] = cb; },
      dispatchEvent: (ev) => { dispatched.push(ev); }
    };

    delete require.cache[require.resolve('../content/yt-track-bridge.js')];
    require('../content/yt-track-bridge.js');

    // Initial baseline observes ja|en
    pollFn();
    assert.equal(dispatched.length, 0);

    // User seeks forward; YouTube temporarily drops translationLanguage to ja|
    mockVideo.seeking = true;
    docListeners.seeking({ target: mockVideo });
    fakeNow += 500;
    mockVideo.seeking = false;
    docListeners.seeked({ target: mockVideo });
    currentTrack = { languageCode: 'ja' };
    fakeNow += 1000;
    pollFn();

    // Wait past manualOffConfirmTimer (1200ms) & seekResyncTimer (1000ms)
    fakeNow += 1500;
    await new Promise(r => setTimeout(r, 1300));
    const offEvents = dispatched.filter(e => e.detail && e.detail.fromAutoTranslated === true);
    assert.equal(offEvents.length, 0, 'DVR seek must NOT emit manual auto-translate OFF');
    assert.ok(setOptionCalls.length >= 1, 'Seek guard should gently re-attach translationLanguage');
    assert.equal(currentTrack.translationLanguage.languageCode, 'en');
  } finally {
    Date.now = prevDateNow;
    global.window = prevWindow;
    global.document = prevDoc;
    global.CustomEvent = prevCustomEvent;
    global.setInterval = prevSetInterval;
  }
});
