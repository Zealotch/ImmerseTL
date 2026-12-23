const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function readText(relPath) {
  return fs.readFileSync(path.join(__dirname, '..', relPath), 'utf8');
}

function loadFresh(relPath) {
  const full = require.resolve(path.join(__dirname, '..', relPath));
  delete require.cache[full];
  return require(full);
}

test('yt-track-bridge auto-activates a caption track on /shorts/<id> when active track is empty, but leaves /watch alone', () => {
  const bridgeSrc = readText('content/yt-track-bridge.js');

  function runBridgeScenario(pathname) {
    const listeners = {};
    const setOptionCalls = [];
    const mockTrackList = [
      { languageCode: 'en', vssId: 'a.en', kind: 'asr', isTranslatable: true },
      { languageCode: 'ja', vssId: 'a.ja', kind: 'asr', isTranslatable: true }
    ];
    let currentTrack = {};
    const mockPlayer = {
      id: pathname.startsWith('/shorts/') ? 'shorts-player' : 'movie_player',
      offsetWidth: 400,
      offsetHeight: 700,
      classList: { contains: () => false },
      querySelector: (sel) => {
        if (sel === '.ytp-subtitles-button') return { getAttribute: () => 'true' };
        return null;
      },
      getVideoData: () => ({ video_id: 'short123', isLive: false }),
      getPlayerResponse: () => ({
        captions: {
          playerCaptionsTracklistRenderer: {
            captionTracks: mockTrackList
          }
        }
      }),
      getOption: (mod, opt) => {
        if (mod === 'captions' && opt === 'track') return currentTrack;
        if (mod === 'captions' && opt === 'tracklist') return mockTrackList;
        return null;
      },
      setOption: (mod, opt, val) => {
        setOptionCalls.push({ mod, opt, val });
        if (mod === 'captions' && opt === 'track') currentTrack = val;
      },
      addEventListener: () => {}
    };

    const windowObj = {
      addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
      dispatchEvent: () => {},
      fetch: async () => ({ ok: false })
    };
    const docObj = {
      hidden: false,
      documentElement: { dataset: {} },
      querySelector: (sel) => {
        if (pathname.startsWith('/shorts/') && sel.includes('shorts-player')) return mockPlayer;
        if (sel === '#movie_player') return mockPlayer;
        return null;
      },
      querySelectorAll: () => [],
      addEventListener: () => {}
    };
    const ctx = vm.createContext({
      window: windowObj,
      document: docObj,
      location: { pathname, search: '', href: `https://www.youtube.com${pathname}` },
      navigator: { userAgent: 'Chrome/131.0' },
      CustomEvent: class CustomEvent { constructor(name, init) { this.type = name; this.detail = init && init.detail; } },
      setTimeout: () => 0,
      clearTimeout: () => {},
      setInterval: () => ({ unref() {} }),
      clearInterval: () => {},
      Date, Math, JSON, String, Array, Boolean, Number, RegExp, Object, decodeURIComponent
    });
    vm.runInContext(bridgeSrc, ctx);
    const syncFns = listeners['itl-set-yt-track'] || [];
    for (const fn of syncFns) {
      fn({ detail: { mode: 'original', targetLang: 'id', displayMode: 'default', dualRefMode: 'auto' } });
    }
    return setOptionCalls;
  }

  const shortsCalls = runBridgeScenario('/shorts/abc123');
  assert.ok(shortsCalls.length >= 1, 'Expected Shorts bridge to auto-activate a caption track when track is empty');
  assert.equal(shortsCalls[0].mod, 'captions');
  assert.equal(shortsCalls[0].opt, 'track');
  assert.ok(shortsCalls[0].val && shortsCalls[0].val.languageCode);

  const watchCalls = runBridgeScenario('/watch');
  assert.equal(watchCalls.length, 0, 'Expected Watch bridge NOT to force-activate an empty caption track');
});

test('overlay getTargetContainer on /shorts/<id> ignores #movie_player and inactive reels, mounting to active #shorts-player', () => {
  const prevWin = global.window;
  const prevDoc = global.document;
  const prevLoc = global.location;
  try {
    function makeEl(id, { width = 400, height = 700, inactive = false } = {}) {
      const classes = new Set();
      return {
        id,
        offsetWidth: width,
        offsetHeight: height,
        isConnected: true,
        parentElement: null,
        children: [],
        style: {
          position: '',
          display: '',
          opacity: '',
          setProperty(k, v) { this[k] = v; },
          getPropertyValue(k) { return this[k] || ''; },
          removeProperty(k) { delete this[k]; }
        },
        classList: {
          add: (...cs) => cs.forEach(c => classes.add(c)),
          remove: (...cs) => cs.forEach(c => classes.delete(c)),
          contains: (c) => classes.has(c),
          [Symbol.iterator]: () => classes.values()
        },
        closest: (sel) => (inactive && sel.includes(':not([is-active])') ? {} : null),
        querySelector: () => null,
        querySelectorAll: () => [],
        appendChild(child) {
          this.children.push(child);
          child.parentElement = this;
          return child;
        },
        getBoundingClientRect: () => ({ top: 0, left: 0, width, height })
      };
    }

    const staleMoviePlayer = makeEl('movie_player', { width: 1280, height: 720 });
    const inactiveShortsPlayer = makeEl('shorts-player', { width: 400, height: 700, inactive: true });
    const activeShortsPlayer = makeEl('shorts-player', { width: 400, height: 700, inactive: false });
    const bodyEl = makeEl('body', { width: 1280, height: 800 });
    let overlayDom = null;

    global.location = { pathname: '/shorts/xyz789', href: 'https://www.youtube.com/shorts/xyz789' };
    global.document = {
      fullscreenElement: null,
      body: bodyEl,
      documentElement: { classList: { add() {}, remove() {} } },
      getElementById: (id) => (id === 'yt-smart-translate-overlay' ? overlayDom : null),
      createElement: (tag) => {
        const el = makeEl(tag, { width: 320, height: 48 });
        el.addEventListener = () => {};
        el.setAttribute = () => {};
        if (!overlayDom) overlayDom = el;
        return el;
      },
      querySelector: (sel) => {
        if (sel === '#movie_player') return staleMoviePlayer;
        return null;
      },
      querySelectorAll: (sel) => {
        if (sel.includes('ytd-reel-video-renderer[is-active] #shorts-player')) {
          return [activeShortsPlayer];
        }
        return [];
      }
    };
    global.window = {
      innerWidth: 1280,
      innerHeight: 800,
      ImmerseTL: {
        settings: { isSubtitleOverlayEnabled: true, isFreeFloating: false, fontSize: 22, shortsFontSize: 18 },
        captionSource: { activePlayerElement: staleMoviePlayer }
      }
    };

    const overlay = loadFresh('content/overlay.js');
    overlay.create();

    assert.equal(overlay.element.parentElement, activeShortsPlayer);
    assert.equal(overlay.element.classList.contains('itl-shorts-mode'), true);

    // Also verify inactive non-#shorts-player reel captionOwner is ignored
    const inactiveGenericPlayer = makeEl('player-container', { width: 400, height: 700, inactive: true });
    global.window.ImmerseTL.captionSource.activePlayerElement = inactiveGenericPlayer;
    overlay.updatePositioningMode();
    assert.equal(overlay.element.parentElement, activeShortsPlayer);
  } finally {
    global.window = prevWin;
    global.document = prevDoc;
    global.location = prevLoc;
  }
});

test('caption-source checkObserver resets state and reparents overlay on Shorts-to-Shorts swipe', () => {
  const prevWin = global.window;
  const prevDoc = global.document;
  const prevLoc = global.location;
  try {
    let repositionCalls = 0;
    let softHideCalls = 0;
    let voiceCleanupCalls = 0;
    let stabilizerCleanupCalls = 0;
    let resetContextCalls = 0;
    let historyResetCalls = 0;

    global.location = { pathname: '/shorts/aaa111', href: 'https://www.youtube.com/shorts/aaa111' };
    global.document = {
      hidden: false,
      querySelector: (sel) => (sel === 'video' ? { isConnected: true } : null),
      querySelectorAll: () => []
    };
    global.window = {
      ImmerseTL: {
        settings: { isSubtitleOverlayEnabled: true, isFreeFloating: false },
        overlay: {
          softHide: () => { softHideCalls++; },
          updatePositioningMode: () => { repositionCalls++; },
          element: null,
          currentTextElement: null
        },
        voiceSync: { cleanup: () => { voiceCleanupCalls++; } },
        cueStabilizer: { cleanup: () => { stabilizerCleanupCalls++; } },
        translator: { resetContext: () => { resetContextCalls++; } },
        history: { resetEntries: () => { historyResetCalls++; } }
      }
    };

    loadFresh('content/caption-source.js');
    const cs = global.window.ImmerseTL.captionSource;
    cs.checkObserver();
    assert.equal(repositionCalls, 0);

    // Simulate swiping to next Short
    global.location = { pathname: '/shorts/bbb222', href: 'https://www.youtube.com/shorts/bbb222' };
    cs.checkObserver();

    assert.equal(softHideCalls, 1);
    assert.equal(repositionCalls, 1);
    assert.equal(voiceCleanupCalls, 1);
    assert.equal(stabilizerCleanupCalls, 1);
    assert.equal(resetContextCalls, 1);
    assert.equal(historyResetCalls, 1);
  } finally {
    global.window = prevWin;
    global.document = prevDoc;
    global.location = prevLoc;
  }
});

test('hidden #movie_player alongside active #shorts-player on /shorts/* always yields to #shorts-player', () => {
  const bridgeSrc = readText('content/yt-track-bridge.js');
  const listeners = {};
  const setOptionCalls = [];
  const trackList = [{ languageCode: 'en', vssId: 'a.en', kind: 'asr', isTranslatable: true }];
  const hiddenMoviePlayer = {
    id: 'movie_player',
    offsetWidth: 0,
    offsetHeight: 0,
    classList: { contains: () => false },
    querySelector: () => null,
    getVideoData: () => ({ video_id: 'old-watch' }),
    getOption: () => null,
    setOption: () => { throw new Error('Must NOT touch hidden #movie_player'); },
    addEventListener: () => {}
  };
  let activeTrack = {};
  const activeShortsPlayer = {
    id: 'shorts-player',
    offsetWidth: 400,
    offsetHeight: 711,
    classList: { contains: () => false },
    querySelector: (sel) => (sel === '.ytp-subtitles-button' ? { getAttribute: () => 'true' } : null),
    getVideoData: () => ({ video_id: 'short-999', isLive: false }),
    getPlayerResponse: () => ({ captions: { playerCaptionsTracklistRenderer: { captionTracks: trackList } } }),
    getOption: (m, o) => (m === 'captions' && o === 'track' ? activeTrack : (m === 'captions' && o === 'tracklist' ? trackList : null)),
    setOption: (m, o, v) => { setOptionCalls.push({ m, o, v }); if (m === 'captions' && o === 'track') activeTrack = v; },
    addEventListener: () => {}
  };

  const ctx = vm.createContext({
    window: {
      addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
      dispatchEvent: () => {},
      fetch: async () => ({ ok: false })
    },
    document: {
      hidden: false,
      documentElement: { dataset: {} },
      querySelector: (sel) => {
        if (sel === '#movie_player') return hiddenMoviePlayer;
        if (sel.includes('#shorts-player')) return activeShortsPlayer;
        return null;
      },
      querySelectorAll: () => [],
      addEventListener: () => {}
    },
    location: { pathname: '/shorts/short-999', search: '', href: 'https://www.youtube.com/shorts/short-999' },
    navigator: { userAgent: 'Chrome/131.0' },
    CustomEvent: class CustomEvent { constructor(name, init) { this.type = name; this.detail = init && init.detail; } },
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => ({ unref() {} }),
    clearInterval: () => {},
    Date, Math, JSON, String, Array, Boolean, Number, RegExp, Object, decodeURIComponent
  });
  vm.runInContext(bridgeSrc, ctx);
  for (const fn of (listeners['itl-set-yt-track'] || [])) {
    fn({ detail: { mode: 'original', targetLang: 'id', displayMode: 'default', dualRefMode: 'auto' } });
  }
  assert.equal(setOptionCalls.length, 1);
  assert.equal(setOptionCalls[0].v.languageCode, 'en');
});

test('Shorts caption-source falls back to voiceSync json3 cue when DOM caption window is empty', () => {
  const prevWin = global.window;
  const prevDoc = global.document;
  const prevLoc = global.location;
  try {
    const emitted = [];
    global.location = { pathname: '/shorts/json3test', href: 'https://www.youtube.com/shorts/json3test' };
    global.document = {
      hidden: false,
      querySelector: (sel) => (sel === 'video' ? { isConnected: true } : null),
      querySelectorAll: () => []
    };
    global.window = {
      ImmerseTL: {
        settings: { isSubtitleOverlayEnabled: true, useNativeTranslation: false },
        voiceSync: {
          getCueAtCurrentTime: () => ({ s: 1000, d: 2000, t: 'Hello from Shorts json3' })
        },
        overlay: {
          updateCustomSubtitle: (t) => emitted.push(t),
          element: null,
          currentTextElement: null
        }
      }
    };
    loadFresh('content/caption-source.js');
    global.window.ImmerseTL.captionSource.checkObserver();
    assert.deepEqual(emitted, ['Hello from Shorts json3']);
  } finally {
    global.window = prevWin;
    global.document = prevDoc;
    global.location = prevLoc;
  }
});

test('Shorts ignores hidden .ytp-subtitles-button[aria-pressed="false"] so overlay is never wiped after 50ms', () => {
  const bridgeSrc = readText('content/yt-track-bridge.js');
  const listeners = {};
  const setOptionCalls = [];
  const trackList = [{ languageCode: 'en', vssId: 'a.en', kind: 'asr', isTranslatable: true }];
  let activeTrack = {};
  const mockPlayer = {
    id: 'shorts-player',
    offsetWidth: 400,
    offsetHeight: 711,
    classList: { contains: () => false },
    querySelector: (sel) => (sel === '.ytp-subtitles-button' ? { getAttribute: () => 'false' } : null),
    getVideoData: () => ({ video_id: 'short-btn-false', isLive: false }),
    getPlayerResponse: () => ({ captions: { playerCaptionsTracklistRenderer: { captionTracks: trackList } } }),
    getOption: (m, o) => (m === 'captions' && o === 'track' ? activeTrack : (m === 'captions' && o === 'tracklist' ? trackList : null)),
    setOption: (m, o, v) => { setOptionCalls.push({ m, o, v }); if (m === 'captions' && o === 'track') activeTrack = v; },
    addEventListener: () => {}
  };
  const ctx = vm.createContext({
    window: {
      addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
      dispatchEvent: () => {},
      fetch: async () => ({ ok: false })
    },
    document: {
      hidden: false,
      documentElement: { dataset: {} },
      querySelector: (sel) => (sel.includes('#shorts-player') ? mockPlayer : null),
      querySelectorAll: () => [],
      addEventListener: () => {}
    },
    location: { pathname: '/shorts/short-btn-false', search: '', href: 'https://www.youtube.com/shorts/short-btn-false' },
    navigator: { userAgent: 'Chrome/131.0' },
    CustomEvent: class CustomEvent { constructor(name, init) { this.type = name; this.detail = init && init.detail; } },
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => ({ unref() {} }),
    clearInterval: () => {},
    Date, Math, JSON, String, Array, Boolean, Number, RegExp, Object, decodeURIComponent
  });
  vm.runInContext(bridgeSrc, ctx);
  for (const fn of (listeners['itl-set-yt-track'] || [])) {
    fn({ detail: { mode: 'original', targetLang: 'id', displayMode: 'default', dualRefMode: 'auto' } });
  }
  assert.equal(setOptionCalls.length, 1, 'Shorts bridge must ignore hidden aria-pressed=false subtitles button');

  const prevWin = global.window;
  const prevDoc = global.document;
  const prevLoc = global.location;
  const prevSetTimeout = global.setTimeout;
  try {
    const scheduledDelays = [];
    global.setTimeout = (_fn, ms) => { scheduledDelays.push(ms); return 1; };
    global.location = { pathname: '/shorts/short-btn-false', href: 'https://www.youtube.com/shorts/short-btn-false' };
    global.document = {
      hidden: false,
      querySelector: (sel) => {
        if (sel === 'video') return { isConnected: true };
        if (sel === '.ytp-subtitles-button') return { getAttribute: () => 'false' };
        return null;
      },
      querySelectorAll: () => []
    };
    global.window = {
      ImmerseTL: {
        settings: { isSubtitleOverlayEnabled: true, useNativeTranslation: false },
        overlay: {
          element: { classList: { contains: () => true, add() {}, remove() {} } },
          currentTextElement: { innerHTML: '<span>Active</span>', style: { opacity: '1' } },
          clearTimeoutId: null,
          hideGraceTimeoutId: null,
          ghostTimeoutId: null
        }
      }
    };
    loadFresh('content/caption-source.js');
    global.window.ImmerseTL.captionSource.checkObserver();
    assert.equal(scheduledDelays.includes(50), false, 'Must NOT trigger 50ms ccAlreadyOff wipe on Shorts');
  } finally {
    global.setTimeout = prevSetTimeout;
    global.window = prevWin;
    global.document = prevDoc;
    global.location = prevLoc;
  }
});

test('Shorts caption window inside #shorts-player is NOT excluded even if reel renderer lacks is-active', () => {
  const prevWin = global.window;
  const prevDoc = global.document;
  const prevLoc = global.location;
  const prevMO = global.MutationObserver;
  try {
    const emitted = [];
    const capWin = {
      offsetWidth: 320,
      offsetHeight: 28,
      isConnected: true,
      dataset: {},
      style: { display: '', visibility: '', opacity: '' },
      classList: { contains: (c) => c === 'caption-window' },
      textContent: '>> Oh, I see. >> That thing is loose.',
      contains: () => false,
      closest: (sel) => {
        if (sel.includes('#shorts-player')) return { id: 'shorts-player' };
        if (sel.includes('ytd-reel-video-renderer:not([is-active])')) return {};
        return null;
      },
      querySelector: () => null,
      querySelectorAll: () => []
    };
    global.MutationObserver = class { observe() {} disconnect() {} };
    global.location = { pathname: '/shorts/o3dQ2ihCHKM', href: 'https://www.youtube.com/shorts/o3dQ2ihCHKM' };
    global.document = {
      hidden: false,
      querySelector: (sel) => (sel === 'video' ? { isConnected: true } : null),
      querySelectorAll: (sel) => (sel.includes('caption-window') ? [capWin] : [])
    };
    global.window = {
      ImmerseTL: {
        settings: { isSubtitleOverlayEnabled: true, useNativeTranslation: false },
        overlay: {
          updateCustomSubtitle: (t) => emitted.push(t),
          updateVisibility: () => {},
          element: null,
          currentTextElement: null
        }
      }
    };
    loadFresh('content/caption-source.js');
    global.window.ImmerseTL.captionSource.checkObserver();
    assert.ok(emitted.length >= 1, 'Expected #shorts-player caption window to be observed & emitted');
    assert.ok(emitted[0].includes('That thing is loose.'));
  } finally {
    global.MutationObserver = prevMO;
    global.window = prevWin;
    global.document = prevDoc;
    global.location = prevLoc;
  }
});

