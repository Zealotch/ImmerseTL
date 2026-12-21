const test = require('node:test');
const assert = require('node:assert');

const common = require('../common.js');
const locales = require('../locales.js');

// Rich mock DOM supporting canvas 2d context, video currentTime, and delegated clicks
function createEl(tag = 'div', registry = null) {
  const classes = new Set();
  let _id = '';
  const el = {
    tagName: tag.toUpperCase(),
    textContent: '',
    innerHTML: '',
    value: '',
    title: '',
    placeholder: '',
    dataset: {},
    children: [],
    scrollHeight: 120,
    scrollTop: 0,
    clientHeight: 120,
    style: {
      display: 'flex',
      position: 'absolute',
      setProperty: function(k, v) { this[k] = v; },
      removeProperty: function(k) { delete this[k]; },
      getPropertyValue: function(k) { return this[k] || ''; }
    },
    classList: {
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      contains: (c) => classes.has(c)
    },
    get className() { return Array.from(classes).join(' '); },
    set className(v) { classes.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach(c => classes.add(c)); },
    set id(v) {
      if (registry && _id) registry.delete(_id);
      _id = v;
      if (registry && v) registry.set(v, el);
    },
    get id() { return _id; },
    appendChild: (ch) => { ch.parentElement = el; el.children.push(ch); return ch; },
    removeChild: (ch) => { el.children = el.children.filter(x => x !== ch); ch.parentElement = null; return ch; },
    remove: () => {
      if (el.parentElement) el.parentElement.removeChild(el);
      if (registry && _id) registry.delete(_id);
    },
    querySelector: (sel) => {
      const search = (parent) => {
        for (const c of parent.children || []) {
          if (sel.startsWith('.') && c.classList && c.classList.contains(sel.slice(1))) return c;
          const found = search(c);
          if (found) return found;
        }
        return null;
      };
      return search(el);
    },
    querySelectorAll: () => []
  };
  return el;
}

const byId = new Map();
const mockBody = createEl('body', byId);
const mockOverlay = createEl('div', byId);
mockOverlay.id = 'yt-smart-translate-overlay';

let mockVideo = {
  currentTime: 74.8,
  duration: 600,
  paused: false,
  ended: false,
  readyState: 4,
  videoWidth: 1920,
  videoHeight: 1080
};

let lastDrawImageArgs = null;
let mockPixelRgba = new Uint8ClampedArray(8 * 4 * 4);
let throwCanvasSecurityError = false;

global.window = {
  ImmerseTL: {},
  ImmerseTL_Common: common,
  ImmerseTL_Locales: locales
};

global.document = {
  hidden: false,
  documentElement: createEl('html'),
  body: mockBody,
  createElement: (tag) => {
    if (tag.toLowerCase() === 'canvas') {
      return {
        width: 0,
        height: 0,
        getContext: () => ({
          drawImage: (...args) => {
            lastDrawImageArgs = args;
          },
          getImageData: () => {
            if (throwCanvasSecurityError) {
              const err = new Error('Tainted canvas');
              err.name = 'SecurityError';
              throw err;
            }
            return { data: mockPixelRgba };
          }
        })
      };
    }
    return createEl(tag, byId);
  },
  getElementById: (id) => byId.get(id) || null,
  querySelector: (sel) => {
    if (sel === 'video') return mockVideo;
    if (sel === '.html5-video-player' || sel === '#movie_player') return mockBody;
    return null;
  },
  querySelectorAll: () => []
};

global.chrome = {
  runtime: { id: 'ambient-hist-test', onMessage: { addListener: () => {} } },
  storage: { local: { get: () => {}, set: () => {} }, onChanged: { addListener: () => {} } }
};

const ambientGlow = require('../content/ambient-glow.js');
const history = require('../content/history.js');
require('../content/settings.js');

const ITL = global.window.ImmerseTL;

function fillRgba(r, g, b, a = 255) {
  const arr = new Uint8ClampedArray(8 * 4 * 4);
  for (let i = 0; i < arr.length; i += 4) {
    arr[i] = r;
    arr[i + 1] = g;
    arr[i + 2] = b;
    arr[i + 3] = a;
  }
  return arr;
}

test('Feature #3 (Dynamic Video Ambient Glow) & Feature #4 (Interactive Timestamped History)', async (t) => {
  t.beforeEach(() => {
    ambientGlow.cleanup();
    history.clear();
    byId.clear();
    mockOverlay.id = 'yt-smart-translate-overlay';
    mockOverlay.className = '';
    mockOverlay.style = {
      display: 'flex',
      setProperty: function(k, v) { this[k] = v; },
      removeProperty: function(k) { delete this[k]; }
    };
    mockVideo = {
      currentTime: 74.8,
      duration: 600,
      paused: false,
      ended: false,
      readyState: 4,
      videoWidth: 1920,
      videoHeight: 1080
    };
    throwCanvasSecurityError = false;
    lastDrawImageArgs = null;
    ITL.settings = Object.assign({}, common.DEFAULT_SETTINGS, { showHistory: true, uiLang: 'en' });
  });

  await t.test('AMBIENT 1: computeVibrantAmbientRgb returns null on pitch-black frames and vibrant clamped RGB on colored scenes', () => {
    const blackFrame = fillRgba(4, 5, 6);
    assert.strictEqual(ambientGlow.computeVibrantAmbientRgb(blackFrame), null, 'Pitch-black scene should fade off glow');

    // Dim warm sunset orange -> boosted into clean readable warm glow (R > G > B)
    const warmFrame = fillRgba(90, 42, 18);
    const warmRgb = ambientGlow.computeVibrantAmbientRgb(warmFrame);
    assert.ok(warmRgb, 'Warm scene produces RGB string');
    const [wr, wg, wb] = warmRgb.split(',').map(s => Number(s.trim()));
    assert.ok(wr > wg && wg > wb, `Expected warm R > G > B, got ${warmRgb}`);
    assert.ok(wr >= 140, 'Lightness clamp boosts dim color so border aura is visible');

    // Cool night ocean blue -> B > R
    const coolFrame = fillRgba(15, 45, 95);
    const [cr, , cb] = ambientGlow.computeVibrantAmbientRgb(coolFrame).split(',').map(s => Number(s.trim()));
    assert.ok(cb > cr, 'Cool scene produces B > R');
  });

  await t.test('AMBIENT 2: Sampler reads bottom 35% of video, skips when paused, handles DRM SecurityError, and cleans up', () => {
    mockPixelRgba = fillRgba(30, 140, 220);

    // Paused video -> skips sampling (0% CPU)
    ITL.settings.ambientGlowEnabled = true;
    mockVideo.paused = true;
    assert.strictEqual(ambientGlow.sampleOnce(), null, 'Paused video must skip canvas read');

    // Playing video -> samples bottom 35% (sy = Math.floor(1080 * 0.65) = 702)
    mockVideo.paused = false;
    mockOverlay.classList.add('itl-has-caption');
    ambientGlow.syncState();
    assert.strictEqual(ambientGlow.isRunning, true, 'Sampler interval started');
    assert.ok(lastDrawImageArgs, 'drawImage should be called');
    assert.strictEqual(lastDrawImageArgs[2], Math.floor(1080 * 0.65), 'Samples bottom 35% of video behind subtitle');
    assert.ok(mockOverlay.classList.contains('ambient-glow-active'), 'Overlay receives ambient-glow-active class');
    assert.ok(mockOverlay.style['--ambient-rgb'], 'Overlay receives --ambient-rgb CSS variable');

    // Simulate DRM SecurityError -> disables gracefully without throwing
    throwCanvasSecurityError = true;
    assert.strictEqual(ambientGlow.sampleOnce(), null);
    assert.strictEqual(ambientGlow.isSecurityBlocked, true);
    assert.strictEqual(mockOverlay.classList.contains('ambient-glow-active'), false);

    // SPA navigation cleanup resets security block and stops interval
    ambientGlow.cleanup();
    assert.strictEqual(ambientGlow.isRunning, false);
    assert.strictEqual(ambientGlow.isSecurityBlocked, false);
  });

  await t.test('HISTORY 1: Records sentence-start timestamp, preserves it across rolling updates, and jumps video on badge click', () => {
    mockVideo.currentTime = 74.9; // 01:14
    history.update('Konnichiwa', { translation: 'Hello' });
    assert.strictEqual(history.list.length, 1);
    assert.strictEqual(history.list[0].timeSec, 74);
    assert.strictEqual(history.list[0].formattedTime, '01:14');

    // Rolling continuation arrives 3 seconds later -> start timestamp 74 (01:14) MUST be preserved!
    mockVideo.currentTime = 77.4;
    history.update('Konnichiwa minna!', { translation: 'Hello everyone!' });
    assert.strictEqual(history.list.length, 1);
    assert.strictEqual(history.list[0].timeSec, 74, 'Rolling update must preserve sentence start timestamp');
    assert.ok(history.content.children[0].innerHTML.includes('▶ 01:14'), 'Rendered line includes clickable timestamp pill');

    // Simulate clicking the timestamp pill inside historyContent
    mockVideo.currentTime = 300;
    let propStopped = false;
    history.content.onclick({
      target: {
        classList: { contains: (c) => c === 'yt-history-time-btn' },
        dataset: { time: '74' }
      },
      stopPropagation: () => { propStopped = true; }
    });
    assert.strictEqual(propStopped, true);
    assert.strictEqual(mockVideo.currentTime, 74, 'Clicking timestamp pill jumps video to exact sentence start');
  });

  await t.test('HISTORY 2: Instant search filters lines, stops YouTube player key shortcuts, and shows localized no-match message', () => {
    mockVideo.currentTime = 12;
    history.update('Sakura bought a sword', { translation: 'Sakura membeli pedang' });
    mockVideo.currentTime = 25;
    history.update('Ryuji is running', { translation: 'Ryuji sedang berlari' });
    assert.strictEqual(history.content.children.length, 2);

    // Verify typing in search input stops key propagation so YouTube k/f/m shortcuts never fire
    const searchInput = history.overlay.querySelector('.yt-history-search-input');
    assert.ok(searchInput, 'Search input exists in history overlay');
    let keyStopped = false;
    searchInput.onkeydown({ key: 'f', stopPropagation: () => { keyStopped = true; } });
    assert.strictEqual(keyStopped, true, 'Search input must stopPropagation on keydown');

    // Filter for "pedang"
    history.setSearchQuery('pedang');
    assert.strictEqual(history.content.children.length, 1);
    assert.ok(history.content.children[0].innerHTML.includes('Sakura membeli pedang'));

    // Filter with zero matches -> shows localized empty search message
    history.setSearchQuery('nonexistent_xyz');
    assert.strictEqual(history.content.children.length, 1);
    assert.strictEqual(history.content.children[0].className, 'yt-history-empty');
    assert.strictEqual(history.content.children[0].textContent, 'No matching subtitles found.');

    // Clear search -> restores both items
    history.setSearchQuery('');
    assert.strictEqual(history.content.children.length, 2);
  });

  await t.test('HISTORY 3: Multi-format export generates valid .TXT, .SRT, and .JSON transcripts', () => {
    assert.strictEqual(history.formatTimestamp(3665), '1:01:05');

    const sampleItems = [
      { raw: 'おはよう', romaji: 'Ohayou', translation: 'Good morning', timeSec: 65, formattedTime: '01:05' },
      { raw: '行こう！', romaji: 'Ikou!', translation: "Let's go!", timeSec: 68, formattedTime: '01:08' }
    ];

    const txt = history.formatHistoryExport(sampleItems, 'txt');
    assert.ok(txt.includes('[01:05] Good morning'));
    assert.ok(txt.includes('おはよう (Ohayou)'));

    const srt = history.formatHistoryExport(sampleItems, 'srt');
    assert.ok(srt.includes('1\n00:01:05,000 --> 00:01:08,000\nOhayou\nGood morning'));
    assert.ok(srt.includes('2\n00:01:08,000 --> 00:01:12,000\nIkou!\nLet\'s go!'));

    const json = JSON.parse(history.formatHistoryExport(sampleItems, 'json'));
    assert.strictEqual(json.length, 2);
    assert.strictEqual(json[0].timeSec, 65);
  });

  await t.test('HISTORY 4: Clicking timestamp pill to replay earlier lines does NOT duplicate History entries (while allowing genuine repeats later)', () => {
    let stabilizerCleaned = false;
    let triggerCancelled = false;
    ITL.cueStabilizer = { cleanup: () => { stabilizerCleaned = true; } };
    ITL.translationTrigger = { cancelPendingTranslation: () => { triggerCancelled = true; } };

    // 1. Play 3 distinct lines at 01:14 (74s), 01:20 (80s), and 01:28 (88s)
    mockVideo.currentTime = 74;
    history.update('Konnichiwa minna!', { translation: 'Hello everyone!' });
    mockVideo.currentTime = 80;
    history.update('Kyou wa geemu desu', { translation: 'Today is gaming' });
    mockVideo.currentTime = 88;
    history.update('Yoroshiku!', { translation: 'Nice to meet you!' });

    assert.strictEqual(history.list.length, 3);
    assert.strictEqual(history.content.children.length, 3);

    // 2. User clicks [▶ 01:14] timestamp badge to jump back from 01:28 -> 01:14
    history.content.onclick({
      target: {
        classList: { contains: (c) => c === 'yt-history-time-btn' },
        dataset: { time: '74' }
      },
      stopPropagation: () => {}
    });

    assert.strictEqual(mockVideo.currentTime, 74);
    assert.strictEqual(stabilizerCleaned, true, 'Seeking via History badge cleans pending cueStabilizer timers');
    assert.strictEqual(triggerCancelled, true, 'Seeking via History badge cancels in-flight translation debounce');

    // 3. Video replays 01:14 (partial chunk first, then full line at 75s) and continues into 01:20 (80s)
    mockVideo.currentTime = 74;
    history.update('Konnichiwa', { translation: 'Hello' });
    mockVideo.currentTime = 75;
    history.update('Konnichiwa minna!', { translation: 'Hello everyone!' });
    mockVideo.currentTime = 80.5;
    history.update('Kyou wa geemu desu', { translation: 'Today is gaming' });

    assert.strictEqual(history.list.length, 3, 'Replaying seeked captions MUST NOT create duplicate entries');
    assert.strictEqual(history.content.children.length, 3, 'DOM history list count MUST stay 3 without duplicates');
    assert.strictEqual(history.list[0].raw, 'Konnichiwa minna!', 'Existing full sentence must not be shrunk by partial replay chunk');
    assert.strictEqual(history.list[0].translation, 'Hello everyone!');

    // 4. Much later at 03:30 (210s), speaker genuinely says "Yoroshiku!" again -> SHOULD record as a new entry
    mockVideo.currentTime = 210;
    history.update('Yoroshiku!', { translation: 'Nice to meet you!' });
    assert.strictEqual(history.list.length, 4, 'Genuinely repeated phrase minutes later is still recorded');
    assert.strictEqual(history.list[3].formattedTime, '03:30');
  });

  await t.test('HISTORY 5: Toggling showHistory ON auto-resets off-screen historyDragX/Y back inside player bounds', () => {
    ITL.settings.showHistory = false;
    ITL.settings.isFreeFloating = false;
    ITL.settings.historyDragX = 1600;
    ITL.settings.historyDragY = 900;

    history.ensureOverlay();
    // Simulate player rect 854x480 while historyOverlay was pushed far off-screen at left=1620
    mockBody.getBoundingClientRect = () => ({ left: 0, top: 0, right: 854, bottom: 480, width: 854, height: 480 });
    history.overlay.getBoundingClientRect = () => ({ left: 1620, top: 920, right: 1940, bottom: 1120, width: 320, height: 200 });

    ITL.applySettingsPatch({ showHistory: true });

    assert.strictEqual(history.overlay.style.display, 'flex', 'History overlay display becomes flex');
    assert.strictEqual(ITL.settings.historyDragX, 0, 'Off-screen historyDragX clamped back to 0');
    assert.strictEqual(ITL.settings.historyDragY, 0, 'Off-screen historyDragY clamped back to 0');
    assert.strictEqual(history.overlay.style['--drag-x'], '0px');
    assert.strictEqual(history.overlay.style['--drag-y'], '0px');
  });
});
