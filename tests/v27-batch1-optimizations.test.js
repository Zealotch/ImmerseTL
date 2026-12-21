const test = require('node:test');
const assert = require('node:assert/strict');

test('v2.7 Batch 1: CaptionSource O(n) leaf extraction, Pause-to-Read freeze & playbackRate grace', async () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  const prevMO = global.MutationObserver;
  const prevRAF = global.requestAnimationFrame;
  const prevCAF = global.cancelAnimationFrame;

  try {
    let mutCallbacks = [];
    let processCount = 0;
    let softHideCount = 0;

    const mockVideo = { paused: true, ended: false, readyState: 4, playbackRate: 2.0 };
    const mockSegChild = { textContent: 'Hello world', style: {}, closest: () => null };
    const mockSegParent = { textContent: 'Hello world', style: {}, closest: () => null };
    mockSegChild.parentNode = mockSegParent;

    const mockCaptionNode = {
      isConnected: true,
      dataset: {},
      style: {},
      offsetWidth: 400,
      offsetHeight: 40,
      classList: { contains: () => false },
      closest: (sel) => (sel && sel.includes('html5-video-player')) ? mockPlayer : null,
      querySelector: () => mockSegChild,
      querySelectorAll: (sel) => {
        if (sel.includes('.ytp-caption-segment')) return [mockSegParent, mockSegChild];
        return [];
      }
    };
    mockSegParent.parentNode = mockCaptionNode;

    const mockPlayer = {
      isConnected: true,
      classList: { contains: () => false },
      querySelector: (sel) => sel === 'video' ? mockVideo : null
    };

    global.MutationObserver = class {
      constructor(cb) { mutCallbacks.push(cb); }
      observe() {}
      disconnect() {}
    };
    global.document = {
      hidden: false,
      querySelector: (sel) => sel === 'video' ? mockVideo : null,
      querySelectorAll: (sel) => sel.includes('caption-window') ? [mockCaptionNode] : []
    };
    global.window = {
      ImmerseTL: {
        settings: { isSubtitleOverlayEnabled: true, minHoldTime: 0 },
        overlay: {
          currentTextElement: { style: { opacity: '1' }, innerHTML: 'Hello world' },
          element: { isConnected: true, classList: { remove: () => {} } },
          isHovered: () => false,
          updateVisibility: () => {},
          softHide: () => { softHideCount++; }
        },
        cueStabilizer: {
          process: () => { processCount++; },
          finalize: () => {},
          isLiveStream: () => false,
          isLiveAntiBurstActive: () => false
        }
      }
    };

    delete require.cache[require.resolve('../content/caption-source.js')];
    require('../content/caption-source.js');
    const cs = global.window.ImmerseTL.captionSource;

    // 1. O(n) leaf extraction deduplicates parent wrapper and reads child leaf once
    assert.equal(cs.extractCaptionText(mockCaptionNode), 'Hello world');

    // 2. Playback rate scaling halves VOD hide grace at 2.0x (500ms -> 250ms)
    assert.equal(cs.getActivePlaybackRate(), 2.0);
    assert.equal(cs.getHideGraceMs(), 250);

    // 3. Pause-to-Read Smart Freeze detects paused video
    assert.equal(cs.isActiveVideoPaused(), true);
    mockVideo.paused = false;
    assert.equal(cs.isActiveVideoPaused(), false);

    // 4. 1-tick MutationObserver coalescing batches multiple mutations into 1 microtask flush
    cs.checkObserver();
    assert.equal(mutCallbacks.length, 1);
    processCount = 0;
    mockSegChild.textContent = 'Updated live line';
    mutCallbacks[0]();
    mutCallbacks[0]();
    mutCallbacks[0]();
    await Promise.resolve();
    assert.equal(processCount, 1, 'Multiple mutations in one tick should coalesce into a single microtask flush');
    cs.cleanup();
    assert.equal(softHideCount, 0);
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
    global.MutationObserver = prevMO;
    global.requestAnimationFrame = prevRAF;
    global.cancelAnimationFrame = prevCAF;
  }
});

test('v2.7 Batch 1: CueStabilizer Playback-Speed-Aware timing & fast-path live check', () => {
  const prevWindow = global.window;
  const prevDoc = global.document;

  try {
    let rate = 1.0;
    let ownerIsLive = false;
    global.document = {
      querySelector: () => null
    };
    global.window = {
      ImmerseTL: {
        settings: { translationQuality: 'balanced' },
        captionSource: {
          get activePlayerElement() {
            return {
              isConnected: true,
              classList: { contains: (c) => c === 'ytp-live' && ownerIsLive }
            };
          },
          getActivePlaybackRate: () => rate
        }
      }
    };

    delete require.cache[require.resolve('../content/cue-stabilizer.js')];
    const stab = require('../content/cue-stabilizer.js');

    // 1.0x VOD baseline
    assert.deepEqual(stab.getTimingProfile(), {
      naturalPause: 220,
      maxBuild: 450,
      fastPunct: 70,
      liveCoalescing: false
    });

    // 2.0x VOD scales proportionally
    rate = 2.0;
    assert.deepEqual(stab.getTimingProfile(), {
      naturalPause: 110,
      maxBuild: 225,
      fastPunct: 35,
      liveCoalescing: false
    });

    // 1.5x VOD scales proportionally
    rate = 1.5;
    assert.deepEqual(stab.getTimingProfile(), {
      naturalPause: 147,
      maxBuild: 300,
      fastPunct: 47,
      liveCoalescing: false
    });

    // Live fast-path via activePlayerElement ignores playbackRate scaling
    ownerIsLive = true;
    rate = 2.0;
    assert.equal(stab.isLiveStream(), true);
    assert.equal(stab.getTimingProfile().maxBuild, 720);
    stab.cleanup();
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
  }
});

test('v2.7 Batch 1: Translator True LRU cache & single-pass slang regex parity', async () => {
  const prevWindow = global.window;
  const prevChrome = global.chrome;

  try {
    global.window = { ImmerseTL: { settings: { translationQuality: 'fast' } } };
    global.chrome = {
      runtime: {
        sendMessage: (msg, cb) => cb({ success: true, translation: `T:${msg.text}`, romaji: '', sourceLang: 'en' })
      }
    };

    delete require.cache[require.resolve('../content/translator.js')];
    const tr = require('../content/translator.js');
    tr.clearCache();

    // Single-pass KR/JP slang regex handles longest-match first without corrupting shorter keys
    assert.equal(tr.normalizeStreamSlang('개떡상 했고 떡상이다 억까 노답', 'ko'), '대폭 상승 했고 크게 상승이다 억지 불운 답이 없다');
    assert.equal(tr.normalizeStreamSlang('人権キャラがぶっ壊れで大草原', 'ja'), '必須級の最強キャラが圧倒的に最強で大爆笑');

    // True LRU: touching oldest entry keeps it alive past MAX_CACHE_SIZE eviction
    await tr.fetchTranslation('hot-line-0', 'en');
    await tr.fetchTranslation('cold-line-1', 'en');
    // Touch hot-line-0 so cold-line-1 becomes the least-recently-used entry
    assert.ok(tr.getCachedTranslation('hot-line-0', 'en'));

    for (let i = 2; i <= tr.maxCacheSize; i++) {
      await tr.fetchTranslation(`fill-line-${i}`, 'en');
    }

    assert.equal(tr.cacheSize, tr.maxCacheSize);
    assert.ok(tr.getCachedTranslation('hot-line-0', 'en'), 'Recently-hit entry must survive LRU eviction');
    assert.equal(tr.getCachedTranslation('cold-line-1', 'en'), null, 'Untouched oldest entry should be evicted first');
    tr.clearCache();
  } finally {
    global.window = prevWindow;
    global.chrome = prevChrome;
  }
});

test('v2.7 Batch 1: TranslationTrigger zero-hop microtask dispatch & sync cancel', async () => {
  const prevWindow = global.window;

  try {
    const calls = [];
    global.window = {
      ImmerseTL: {
        settings: { targetLang: 'en' },
        translator: {
          fetchTranslation: async (text) => {
            calls.push(text);
            return { translation: `OK:${text}`, romaji: '' };
          }
        }
      }
    };

    delete require.cache[require.resolve('../content/translation-trigger.js')];
    const trigger = require('../content/translation-trigger.js');

    // Synchronous cancel immediately after delay:0 prevents fetchTranslation from firing
    trigger.scheduleTranslation({ text: 'cancelled-cue', targetLang: 'en', delay: 0, onResult: () => {} });
    trigger.cancelPendingTranslation();
    await Promise.resolve();
    await Promise.resolve();
    assert.deepEqual(calls, []);

    // delay:0 resolves via microtask without macrotask timer wait
    let resolvedText = '';
    trigger.scheduleTranslation({
      text: 'instant-cue',
      targetLang: 'en',
      delay: 0,
      onResult: (res) => { resolvedText = res.translation; }
    });
    await new Promise(r => setImmediate(r));
    assert.deepEqual(calls, ['instant-cue']);
    assert.equal(resolvedText, 'OK:instant-cue');
  } finally {
    global.window = prevWindow;
  }
});

test('v2.7 Batch 1: Persistent Theme Shell patches text/speaker in-place without SVG teardown', () => {
  const prevWindow = global.window;
  try {
    global.window = {
      ImmerseTL: { settings: { speakerColorEnabled: true } },
      ImmerseTL_Common: { getSpeakerColor: () => '#ffcc00' }
    };
    delete require.cache[require.resolve('../content/theme-renderer.js')];
    const tr = require('../content/theme-renderer.js');

    // Simulate mounted Persona 5 shell with an SVG frame identity
    const svgRef = { tag: 'svg', id: 'p5-svg-instance' };
    const p5TextSlot = { innerHTML: 'old', style: { setProperty(k, v) { this[k] = v; } } };
    const p5Container = {
      svg: svgRef,
      querySelector: (sel) => sel === '.itl-p5-text' ? p5TextSlot : null
    };

    const patchedP5 = tr.tryPatchThemeShellInPlace(p5Container, '<div>New line!</div>', 'Ann: New line!', 'comicHeist', { fontColor: '#00ffff' });
    assert.equal(patchedP5, true);
    assert.equal(p5Container.svg, svgRef, 'SVG frame reference must stay untouched');
    assert.equal(p5TextSlot.innerHTML, '<div>New line!</div>');
    assert.equal(p5TextSlot.style.color, '#00ffff');

    // Simulate mounted WuWa shell
    const wuwaSlot = { innerHTML: 'old' };
    const wuwaContainer = { querySelector: (sel) => sel === '.itl-wuwa-content' ? wuwaSlot : null };
    const patchedWuwa = tr.tryPatchThemeShellInPlace(wuwaContainer, '<div class="yt-single-translation">Rover: Hello</div>', 'Rover: Hello', 'wuwa');
    assert.equal(patchedWuwa, true);
    assert.ok(wuwaSlot.innerHTML.includes('itl-wuwa-speaker'));
    assert.ok(wuwaSlot.innerHTML.includes('Rover'));
    assert.ok(wuwaSlot.innerHTML.includes('Hello'));

    // Simulate mounted Metaphor shell switching from speaker -> generic DIALOGUE
    const metaSpeaker = { textContent: 'Strohl', className: 'itl-metaphor-speaker', style: { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } } };
    const metaSlot = { innerHTML: 'old' };
    const metaContainer = {
      querySelector: (sel) => sel === '.itl-metaphor-speaker' ? metaSpeaker : (sel === '.itl-metaphor-text' ? metaSlot : null)
    };
    const patchedMeta = tr.tryPatchThemeShellInPlace(metaContainer, '<div>Plain line</div>', 'Plain line', 'metaphor');
    assert.equal(patchedMeta, true);
    assert.equal(metaSpeaker.textContent, 'DIALOGUE');
    assert.equal(metaSpeaker.className, 'itl-metaphor-speaker generic-dialogue');
    assert.equal(metaSlot.innerHTML, '<div>Plain line</div>');
  } finally {
    global.window = prevWindow;
  }
});
