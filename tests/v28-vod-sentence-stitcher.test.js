const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadVoiceSync(videoMock) {
  const code = fs.readFileSync(path.join(__dirname, '..', 'content', 'voice-sync.js'), 'utf8');
  const ctx = {
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Date,
    Math,
    location: { pathname: '/watch' },
    document: {
      querySelector: (sel) => {
        if (sel.includes('video')) return videoMock;
        return null;
      }
    },
    window: {
      ImmerseTL: {
        settings: { voiceSyncExtension: true, voiceSyncYtInstant: true }
      },
      addEventListener: () => {}
    }
  };
  ctx.global = ctx;
  ctx.module = { exports: {} };
  vm.runInNewContext(code, ctx, { filename: 'content/voice-sync.js' });
  return { voiceSync: ctx.window.ImmerseTL.voiceSync, ITL: ctx.window.ImmerseTL };
}

function makeVideo(timeSec = 1.0, extra = {}) {
  return {
    currentTime: timeSec,
    playbackRate: 1,
    paused: false,
    ended: false,
    readyState: 4,
    duration: 300,
    isConnected: true,
    offsetWidth: 1280,
    offsetHeight: 720,
    ...extra
  };
}

function makeMockElement(tag = 'div') {
  const classes = new Set();
  const styles = new Map();
  const el = {
    tagName: tag.toUpperCase(),
    id: '',
    innerHTML: '',
    textContent: '',
    children: [],
    parentElement: null,
    isConnected: true,
    offsetWidth: 800,
    offsetHeight: 40,
    className: '',
    classList: {
      add: (...names) => names.forEach(n => classes.add(n)),
      remove: (...names) => names.forEach(n => classes.delete(n)),
      contains: (n) => classes.has(n)
    },
    style: {
      display: '',
      opacity: '',
      transform: '',
      setProperty: (k, v) => styles.set(k, String(v)),
      getPropertyValue: (k) => styles.get(k) || '',
      removeProperty: (k) => styles.delete(k)
    },
    appendChild: (child) => {
      child.parentElement = el;
      el.children.push(child);
      return child;
    },
    insertBefore: (child) => {
      child.parentElement = el;
      el.children.unshift(child);
      return child;
    },
    removeChild: (child) => {
      el.children = el.children.filter(c => c !== child);
      child.parentElement = null;
      return child;
    },
    remove: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 1280, bottom: 720, width: 1280, height: 720 }),
    closest: () => null,
    matches: () => false
  };
  return el;
}

function loadOverlayWithVoiceSync(videoMock) {
  const voiceSyncCode = fs.readFileSync(path.join(__dirname, '..', 'content', 'voice-sync.js'), 'utf8');
  const overlayCode = fs.readFileSync(path.join(__dirname, '..', 'content', 'overlay.js'), 'utf8');

  const overlayEl = makeMockElement('div');
  overlayEl.id = 'yt-smart-translate-overlay';
  const textEl = makeMockElement('div');
  textEl.classList.add('yt-smart-translate-text');
  overlayEl.appendChild(textEl);
  overlayEl.querySelector = (sel) => (sel === '.yt-smart-translate-text' ? textEl : null);

  const playerEl = makeMockElement('div');
  playerEl.id = 'movie_player';
  playerEl.classList.add('html5-video-player');
  playerEl.appendChild(overlayEl);
  playerEl.querySelector = (sel) => (sel === 'video' ? videoMock : null);

  const byId = new Map([
    ['yt-smart-translate-overlay', overlayEl],
    ['movie_player', playerEl]
  ]);

  const scheduleCalls = [];
  const doc = {
    body: makeMockElement('body'),
    documentElement: makeMockElement('html'),
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => {
      const el = makeMockElement(tag);
      return el;
    },
    querySelector: (sel) => {
      if (sel === 'video' || sel.endsWith(' video')) return videoMock;
      if (sel.includes('#movie_player') || sel.includes('.html5-video-player')) return playerEl;
      return null;
    },
    querySelectorAll: () => []
  };

  const ctx = {
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    Date,
    Math,
    location: { pathname: '/watch' },
    document: doc,
    window: {
      ImmerseTL: {
        settings: {
          isSubtitleOverlayEnabled: true,
          useNativeTranslation: false,
          translateMode: 'default',
          targetLang: 'en',
          voiceSyncExtension: true,
          voiceSyncYtInstant: true,
          animationLevel: 'off',
          subtitleTheme: 'default',
          fontSize: 28,
          wordGlowEnabled: false
        },
        isChannelMuted: false,
        cueStabilizer: { isLiveStream: () => false },
        translator: {
          getCachedTranslation: () => null,
          highlightSafeText: (t) => String(t || '')
        },
        translationTrigger: {
          scheduleTranslation: (opts) => {
            scheduleCalls.push(opts);
            if (opts && typeof opts.onResult === 'function') {
              opts.onResult({ translation: 'This boss is really strong and nobody can beat it.', sourceLang: 'ja', romaji: '' });
            }
          },
          cancelPendingTranslation: () => {}
        }
      },
      addEventListener: () => {}
    }
  };
  ctx.global = ctx;
  vm.runInNewContext(voiceSyncCode, ctx, { filename: 'content/voice-sync.js' });
  vm.runInNewContext(overlayCode, ctx, { filename: 'content/overlay.js' });

  return {
    voiceSync: ctx.window.ImmerseTL.voiceSync,
    overlay: ctx.window.ImmerseTL.overlay,
    scheduleCalls,
    textEl,
    overlayEl
  };
}

test('SOV Japanese Stitching: merges 2 tight VOD cues into 1 full sentence', () => {
  const video = makeVideo(1.2);
  const { voiceSync } = loadVoiceSync(video);

  voiceSync.ingestTimedtextCues({
    videoId: 'vod123',
    isTranslated: false,
    isLive: false,
    cues: [
      { s: 1000, d: 1800, t: 'このボスは本当に強くて' },
      { s: 2950, d: 1700, t: '誰も倒せない。' }
    ]
  });

  const stitched = voiceSync.resolveStitchedVodCue({
    mode: 'extension',
    captionText: 'このボスは本当に強くて',
    isLive: false,
    isDual: false,
    video
  });

  assert.ok(stitched, 'expected stitched cue');
  assert.equal(stitched.cueCount, 2);
  assert.equal(stitched.stitchedText, 'このボスは本当に強くて誰も倒せない。');
  assert.equal(stitched.endMs, 4650);
  assert.equal(stitched.isContinuation, false);
});

test('Boundary Guards: skips stitching for terminal punct, large gap, speaker tag, live, and low textScore', () => {
  const video = makeVideo(1.2);
  const { voiceSync } = loadVoiceSync(video);

  // Terminal punctuation
  voiceSync.resetCues('g1');
  voiceSync.ingestTimedtextCues({
    videoId: 'g1',
    isTranslated: false,
    isLive: false,
    cues: [
      { s: 1000, d: 1500, t: '今日は楽しかった。' },
      { s: 2600, d: 1500, t: 'また明日ね。' }
    ]
  });
  assert.equal(voiceSync.resolveStitchedVodCue({ captionText: '今日は楽しかった。', video }), null);

  // Gap > 650ms
  voiceSync.resetCues('g2');
  voiceSync.ingestTimedtextCues({
    videoId: 'g2',
    isTranslated: false,
    isLive: false,
    cues: [
      { s: 1000, d: 1500, t: 'このボスは本当に強くて' },
      { s: 3300, d: 1500, t: '誰も倒せない。' }
    ]
  });
  assert.equal(voiceSync.resolveStitchedVodCue({ captionText: 'このボスは本当に強くて', video }), null);

  // Speaker tag (JP & EN)
  voiceSync.resetCues('g3');
  voiceSync.ingestTimedtextCues({
    videoId: 'g3',
    isTranslated: false,
    isLive: false,
    cues: [
      { s: 1000, d: 1500, t: 'このボスは本当に強くて' },
      { s: 2600, d: 1500, t: '【ぺこら】ほんとだ！' }
    ]
  });
  assert.equal(voiceSync.resolveStitchedVodCue({ captionText: 'このボスは本当に強くて', video }), null);

  voiceSync.resetCues('g4');
  voiceSync.ingestTimedtextCues({
    videoId: 'g4',
    isTranslated: false,
    isLive: false,
    cues: [
      { s: 1000, d: 1500, t: 'I think this boss is' },
      { s: 2600, d: 1500, t: 'Ann: watch out!' }
    ]
  });
  assert.equal(voiceSync.resolveStitchedVodCue({ captionText: 'I think this boss is', video }), null);

  // Live stream
  voiceSync.resetCues('g5');
  voiceSync.ingestTimedtextCues({
    videoId: 'g5',
    isTranslated: false,
    isLive: false,
    cues: [
      { s: 1000, d: 1500, t: 'このボスは本当に強くて' },
      { s: 2600, d: 1500, t: '誰も倒せない。' }
    ]
  });
  assert.equal(voiceSync.resolveStitchedVodCue({ captionText: 'このボスは本当に強くて', isLive: true, video }), null);

  // Low textScore (DOM mismatch)
  assert.equal(voiceSync.resolveStitchedVodCue({ captionText: 'まったく違うテキスト', video }), null);
});

test('Anti-Duplicate Request in overlay.js: Cue 2 reuses active stitch with 0 extra scheduleTranslation calls', async () => {
  const video = makeVideo(1.2);
  const { voiceSync, overlay, scheduleCalls } = loadOverlayWithVoiceSync(video);

  voiceSync.ingestTimedtextCues({
    videoId: 'ov1',
    isTranslated: false,
    isLive: false,
    cues: [
      { s: 1000, d: 1800, t: 'このボスは本当に強くて' },
      { s: 2950, d: 1700, t: '誰も倒せない。' }
    ]
  });

  await overlay.updateCustomSubtitle('このボスは本当に強くて', false, true, false);
  assert.equal(scheduleCalls.length, 1);
  assert.equal(scheduleCalls[0].text, 'このボスは本当に強くて誰も倒せない。');

  // Advance playback into Cue 2 and simulate YouTube DOM updating to Cue 2 text
  video.currentTime = 3.2;
  await overlay.updateCustomSubtitle('誰も倒せない。', false, true, false);
  assert.equal(scheduleCalls.length, 1, 'Cue 2 must not fire a duplicate translation request');
});

test('Extended Hold: getRemainingVoiceMs and computeAdaptiveHoldMs use Cue 2 endMs while stitch is active', () => {
  const video = makeVideo(1.5);
  const { voiceSync } = loadVoiceSync(video);

  voiceSync.ingestTimedtextCues({
    videoId: 'hold1',
    isTranslated: false,
    isLive: false,
    cues: [
      { s: 1000, d: 1800, t: 'このボスは本当に強くて' },
      { s: 2950, d: 2050, t: '誰も倒せない。' }
    ]
  });

  const stitched = voiceSync.resolveStitchedVodCue({
    captionText: 'このボスは本当に強くて',
    video
  });
  assert.ok(stitched);
  assert.equal(stitched.endMs, 5000);

  const remMs = voiceSync.getRemainingVoiceMs('extension', stitched.stitchedText, video);
  assert.ok(remMs >= 3400 && remMs <= 3600, `expected remaining ~3500ms, got ${remMs}`);

  const holdMs = voiceSync.computeAdaptiveHoldMs({
    mode: 'extension',
    text: stitched.stitchedText,
    baseGraceMs: 500,
    minHoldTime: 'off',
    video
  });
  assert.ok(holdMs >= 3900, `expected adaptive hold >= 3900ms, got ${holdMs}`);
});

test('Anti-Duplicate Request with forceRerender=true (cueStabilizer STABLE emit) on Cue 2', async () => {
  const video = makeVideo(1.2);
  const { voiceSync, overlay, scheduleCalls } = loadOverlayWithVoiceSync(video);

  voiceSync.ingestTimedtextCues({
    videoId: 'ov2',
    isTranslated: false,
    isLive: false,
    cues: [
      { s: 1000, d: 1800, t: 'このボスは本当に強くて' },
      { s: 2950, d: 1700, t: '誰も倒せない。' }
    ]
  });

  await overlay.updateCustomSubtitle('このボスは本当に強くて', false, true, false);
  assert.equal(scheduleCalls.length, 1);

  // Advance into Cue 2 and simulate cueStabilizer.emit("STABLE") which passes forceRerender = true
  video.currentTime = 3.2;
  await overlay.updateCustomSubtitle('誰も倒せない。', true, false, false);
  assert.equal(scheduleCalls.length, 1, 'forceRerender on Cue 2 continuation must not fire a duplicate request');
});
