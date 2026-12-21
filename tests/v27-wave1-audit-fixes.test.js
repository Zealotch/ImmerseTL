const test = require('node:test');
const assert = require('node:assert/strict');

test('Wave 1 [S1-1]: yt-track-bridge emits on first toggle from CC-OFF & deduplicates onApiChange', () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  const prevCustomEvent = global.CustomEvent;
  const prevSetInterval = global.setInterval;

  try {
    let pollFn = null;
    const winListeners = {};
    const dispatched = [];
    let apiChangeBindCount = 0;
    let currentTrack = null;

    const mockPlayer = {
      getOption: (mod, key) => (mod === 'captions' && key === 'track') ? currentTrack : [],
      setOption: () => {},
      addEventListener: (ev, cb) => {
        if (ev === 'onApiChange') apiChangeBindCount++;
      }
    };

    global.setInterval = (fn) => {
      pollFn = fn;
      return { unref: () => {} };
    };
    global.CustomEvent = class {
      constructor(type, opts) {
        this.type = type;
        this.detail = opts && opts.detail;
      }
    };
    global.document = {
      hidden: false,
      querySelector: (sel) => (sel === '#movie_player' ? mockPlayer : null)
    };
    global.window = {
      addEventListener: (ev, cb) => { winListeners[ev] = cb; },
      dispatchEvent: (ev) => { dispatched.push(ev); }
    };

    delete require.cache[require.resolve('../content/yt-track-bridge.js')];
    require('../content/yt-track-bridge.js');

    assert.equal(typeof pollFn, 'function');

    // Initial poll while CC is OFF establishes empty baseline
    pollFn();
    assert.equal(dispatched.length, 0);
    assert.equal(apiChangeBindCount, 1);

    // User enables CC + Auto-Translate for the first time -> MUST dispatch immediately
    currentTrack = { languageCode: 'ja', translationLanguage: { languageCode: 'id' } };
    pollFn();
    assert.equal(dispatched.length, 1);
    assert.equal(dispatched[0].type, 'itl-yt-track-changed');
    assert.equal(dispatched[0].detail.isAutoTranslated, true);
    assert.equal(dispatched[0].detail.targetLang, 'id');

    // Repeated SPA navigations reusing #movie_player must NOT bind duplicate onApiChange listeners
    winListeners['yt-navigate-finish']();
    pollFn();
    winListeners['yt-navigate-finish']();
    pollFn();
    assert.equal(apiChangeBindCount, 1);
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
    global.CustomEvent = prevCustomEvent;
    global.setInterval = prevSetInterval;
  }
});

test('Wave 1 [S1-2, S1-5, S1-7]: caption-source CC-off detection, resetTrackingState & sized multi-window pick', () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  const prevMO = global.MutationObserver;

  try {
    let ccPressed = 'false';
    const mockPlayer = {
      isConnected: true,
      classList: { contains: () => false },
      querySelector: (sel) => {
        if (sel === '.ytp-subtitles-button') return { getAttribute: (k) => k === 'aria-pressed' ? ccPressed : null };
        return null;
      }
    };

    global.MutationObserver = class { observe() {} disconnect() {} };
    global.document = {
      hidden: false,
      querySelector: (sel) => {
        if (sel === '.ytp-subtitles-button') return { getAttribute: (k) => k === 'aria-pressed' ? ccPressed : null };
        return null;
      },
      querySelectorAll: () => []
    };
    global.window = {
      ImmerseTL: {
        settings: { isSubtitleOverlayEnabled: true },
        captionProcessor: {
          filterAudioTags: (t) => t,
          joinCaptionSegments: (arr) => arr.join(' '),
          cleanCaptionPunctuation: (t) => t.trim()
        }
      }
    };

    delete require.cache[require.resolve('../content/caption-source.js')];
    require('../content/caption-source.js');
    const cs = global.window.ImmerseTL.captionSource;

    assert.equal(cs.isYouTubeCaptionsOff(), true);
    ccPressed = 'true';
    assert.equal(cs.isYouTubeCaptionsOff(), false);

    // Multi-window extraction prefers sized active window over trailing 0x0 stale window
    const activeWin = {
      style: {},
      offsetWidth: 320,
      offsetHeight: 36,
      textContent: 'Active live line',
      querySelectorAll: () => [{ textContent: 'Active live line', closest: () => activeWin }]
    };
    const staleZeroWin = {
      style: {},
      offsetWidth: 0,
      offsetHeight: 0,
      textContent: 'Stale zero-size line',
      querySelector: () => ({ offsetWidth: 0, offsetHeight: 0 }),
      querySelectorAll: () => [{ textContent: 'Stale zero-size line', closest: () => staleZeroWin }]
    };
    const container = {
      querySelectorAll: (sel) => sel.includes('caption-window') ? [activeWin, staleZeroWin] : []
    };

    assert.equal(cs.extractCaptionText(container), 'Active live line');
    assert.equal(typeof cs.resetTrackingState, 'function');
    cs.resetTrackingState();
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
    global.MutationObserver = prevMO;
  }
});

test('Wave 1 [S1-6]: cue-stabilizer seedAndEmit syncs state without duplicate entrance animation', () => {
  const prevWindow = global.window;
  try {
    const calls = [];
    global.window = {
      ImmerseTL: {
        settings: { targetLang: 'id' },
        overlay: {
          updateCustomSubtitle: (text, force, isNew, bypass) => {
            calls.push({ text, force, isNew, bypass });
          }
        }
      }
    };

    delete require.cache[require.resolve('../content/caption-processor.js')];
    delete require.cache[require.resolve('../content/cue-stabilizer.js')];
    require('../content/caption-processor.js');
    const cs = require('../content/cue-stabilizer.js');

    cs.cleanup();
    cs.seedAndEmit('Hello everyone');
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0], { text: 'Hello everyone', force: true, isNew: true, bypass: false });
    assert.equal(cs.currentState.currentText, 'Hello everyone');
    assert.equal(cs.currentState.lastEmittedVersion, 1);
    assert.equal(cs.currentState.hasFinalized, false);

    // Next rolling word continues the seeded cue with isNew = false (no duplicate pop animation)
    cs.process('Hello everyone welcome');
    assert.equal(calls.length, 2);
    assert.equal(calls[1].isNew, false);
    cs.cleanup();
  } finally {
    global.window = prevWindow;
  }
});

test('Wave 1 [S2-1]: background.js treats AbortError during res.json() as soft-fail & clears cooldown on recovery', async () => {
  const prevFetch = global.fetch;
  try {
    delete require.cache[require.resolve('../background.js')];
    const bg = require('../background.js');
    bg.resetMirrorCooldowns();

    global.fetch = async (url) => {
      if (url.includes('translate.googleapis.com')) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => {
            const err = new Error('The operation was aborted');
            err.name = 'AbortError';
            throw err;
          }
        };
      }
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => [['Halo', 'en']]
      };
    };

    const res1 = await bg.fetchWithMirrorFallback('Hello abort test', 'id', false, 'en');
    assert.equal(res1.success, true);
    assert.equal(res1.mirror, 'clients5-dict');

    // All mirrors aborting should NOT set rateLimited: true
    bg.resetMirrorCooldowns();
    global.fetch = async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => {
        const err = new Error('aborted');
        err.name = 'AbortError';
        throw err;
      }
    });
    const resAbort = await bg.fetchWithMirrorFallback('All abort', 'id', false, 'en');
    assert.equal(resAbort.success, false);
    assert.equal(resAbort.rateLimited, false);

    // Mirror recovery while all cooling down clears cooldown immediately
    bg.resetMirrorCooldowns();
    const now = Date.now();
    bg.markMirrorCooldown('googleapis-gtx', now, 60000, true);
    bg.markMirrorCooldown('clients5-dict', now, 60000, true);
    bg.markMirrorCooldown('google-gtx', now, 60000, true);

    global.fetch = async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => [[['Pulih', 'Recovered']], null, 'en']
    });
    const recovered = await bg.fetchWithMirrorFallback('Recovered', 'id', false, 'en');
    assert.equal(recovered.success, true);
    const activeCandidates = bg.getOrderedMirrorCandidates(false, Date.now());
    assert.equal(activeCandidates.length, 1, 'Recovered mirror should leave cooldown immediately');
    assert.equal(activeCandidates[0].id, recovered.mirror);
    bg.resetMirrorCooldowns();
  } finally {
    global.fetch = prevFetch;
  }
});

test('Wave 1 [S2-2]: translation-trigger hasInFlight is epoch-scoped across invalidation', async () => {
  const prevWindow = global.window;
  try {
    const pending = [];
    global.window = {
      ImmerseTL: {
        settings: { targetLang: 'id' },
        translator: {
          fetchTranslation: (text) => new Promise(resolve => {
            pending.push({ text, resolve });
          })
        }
      }
    };

    delete require.cache[require.resolve('../content/translation-trigger.js')];
    const trigger = require('../content/translation-trigger.js');
    trigger.cancelPendingTranslation();

    trigger.scheduleTranslation({ text: 'old-cue', targetLang: 'id', delay: 0, onResult: () => {} });
    await Promise.resolve();
    assert.equal(global.window.ImmerseTL.translationTrigger.hasInFlight, true);

    // Seek/nav cancels active epoch -> hasInFlight resets immediately
    trigger.cancelPendingTranslation();
    assert.equal(global.window.ImmerseTL.translationTrigger.hasInFlight, false);

    // New epoch request starts
    trigger.scheduleTranslation({ text: 'new-cue', targetLang: 'id', delay: 0, onResult: () => {} });
    await Promise.resolve();
    assert.equal(global.window.ImmerseTL.translationTrigger.hasInFlight, true);

    // Old epoch finishes -> must NOT decrement new epoch's active count
    pending[0].resolve({ translation: 'old' });
    await new Promise(r => setImmediate(r));
    assert.equal(global.window.ImmerseTL.translationTrigger.hasInFlight, true);

    // New epoch finishes -> count drops cleanly to 0
    pending[1].resolve({ translation: 'new' });
    await new Promise(r => setImmediate(r));
    assert.equal(global.window.ImmerseTL.translationTrigger.hasInFlight, false);
  } finally {
    global.window = prevWindow;
  }
});

test('Wave 1 [S1-9, S2-3, S2-4, S2-5, S2-6, S2-8]: translator post-process, JP quote guard, Dual Romaji cache, local fallback & bilingual fold', async () => {
  const prevWindow = global.window;
  const prevLoc = global.location;
  const prevChrome = global.chrome;
  const prevTranslatorApi = globalThis.Translator;

  try {
    global.location = { pathname: '/watch' };
    global.window = {
      ImmerseTL: {
        settings: { translateMode: 'default', shortsTranslateMode: 'dual', dualTopTrack: 'auto', useNativeTranslation: false }
      }
    };
    let bgCalls = 0;
    global.chrome = {
      runtime: {
        id: 'test-ext',
        sendMessage: (req, cb) => {
          bgCalls++;
          cb({
            success: true,
            translation: 'Halo',
            romaji: req.needRomaji ? 'Konnichiwa' : '',
            sourceLang: 'ja'
          });
        }
      }
    };

    delete require.cache[require.resolve('../content/translator.js')];
    const tr = require('../content/translator.js');
    tr.clearCache();

    // [S1-9] Preserve valid lowercase brackets while stripping SFX brackets
    assert.equal(tr.postProcessTranslation('[note] Check the description'), '[note] Check the description');
    assert.equal(tr.postProcessTranslation('[supplement] Extra detail'), '[supplement] Extra detail');
    assert.equal(tr.postProcessTranslation('[ sound of gaspiong ] Halo semua!'), 'Halo semua!');
    assert.equal(tr.postProcessTranslation('[Heavy breathing] Ayo lari!'), 'Ayo lari!');

    // [S2-4] Prevent false 2-speaker splits on ranges & parenthetical dashes, keep valid splits
    assert.equal(tr.postProcessTranslation('- Level 10 - 20'), 'Level 10 - 20');
    assert.equal(tr.postProcessTranslation('- I think - honestly - yes'), 'I think - honestly - yes');
    assert.equal(tr.postProcessTranslation('- Are you ready? - Yes, let\'s go!'), '— Are you ready?\n— Yes, let\'s go!');
    assert.equal(tr.postProcessTranslation('— Pertama.\n— Kedua.'), '— Pertama.\n— Kedua.');

    // [S2-5] JP quote speaker guards adverbs/particles/te-verbs while keeping real names
    assert.equal(tr.separateSpeakerPrefix('例えば「テスト」').speaker, '');
    assert.equal(tr.separateSpeakerPrefix('書いて「テスト」').speaker, '');
    assert.equal(tr.separateSpeakerPrefix('彼から「おはよう」').speaker, '');
    assert.equal(tr.separateSpeakerPrefix('すいせい「おはよう！」').speaker, 'すいせい');
    assert.equal(tr.separateSpeakerPrefix('ぺこら「おはよう！」').speaker, 'ぺこら');

    // [S2-3] Watch Single empty-romaji cache is bypassed in Shorts Dual mode so Romaji is fetched
    const singleRes = await tr.fetchTranslation('こんにちは', 'id');
    assert.equal(singleRes.translation, 'Halo');
    assert.equal(singleRes.romaji, '');
    assert.equal(bgCalls, 1);

    global.location = { pathname: '/shorts/abc123' };
    assert.equal(tr.getCachedTranslation('こんにちは', 'id'), null, 'Empty-romaji cache must miss when Dual Romaji is needed');
    const dualRes = await tr.fetchTranslation('こんにちは', 'id');
    assert.equal(dualRes.romaji, 'Konnichiwa');
    assert.equal(bgCalls, 2);

    // [S2-8] Bilingual pre-segmenter folds 1-char foreign segments instead of dropping words
    global.location = { pathname: '/watch' };
    const segs = tr.splitBilingualCue('あ hello world 안녕하세요 ありがとう', 'en');
    assert.ok(Array.isArray(segs) && segs.length >= 2);
    const joinedSegs = segs.map(s => s.text).join(' ');
    assert.ok(joinedSegs.includes('hello world'), 'English words attached to 1-char foreign token must not be dropped');

    // [S2-6] Local fallback evicts rejected create() promise so subsequent retry succeeds
    let createAttempt = 0;
    globalThis.Translator = {
      availability: async () => 'available',
      create: async () => {
        createAttempt++;
        if (createAttempt === 1) throw new Error('Transient model download failure');
        return { translate: async (t) => `LOCAL:${t}` };
      }
    };
    global.chrome.runtime.sendMessage = (_req, cb) => cb({ success: false, error: 'offline' });
    const firstTry = await tr.fetchTranslation('Hello local retry', 'id');
    assert.equal(firstTry, null);
    const secondTry = await tr.fetchTranslation('Hello local retry', 'id');
    assert.ok(secondTry && secondTry.translation === 'LOCAL:Hello local retry');
  } finally {
    global.window = prevWindow;
    global.location = prevLoc;
    global.chrome = prevChrome;
    globalThis.Translator = prevTranslatorApi;
  }
});

test('Wave 1 [S2-4, S2-7]: common.js clamps multi-line 2-speaker cues & restricts honorifics to same line + sunbae', () => {
  const common = require('../common.js');

  // [S2-4] Multi-line 2-speaker clamp respects lineLimit per line
  const longTwoSpeaker = '— This is a very long first speaker sentence that would otherwise wrap onto two lines\n— And this is another very long second speaker sentence that would also wrap twice';
  const clamped = common.clampLiveSubtitleLines(longTwoSpeaker, 2, 40);
  const outLines = clamped.split('\n');
  assert.equal(outLines.length, 2);
  assert.ok(outLines[0].startsWith('— '));
  assert.ok(outLines[1].startsWith('— '));
  assert.ok(outLines[0].length <= 36);
  assert.ok(outLines[1].length <= 36);

  // [S2-7] -sunbae preserved & honorifics do NOT cross newlines
  const entries = [{ source: 'Yuki', target: 'Yuki' }];
  const sunbaePre = common.applyGlossaryPreTranslate('Yuki-sunbae arrived', entries, { pass: 'pre', targetLang: 'en' });
  assert.equal(sunbaePre.tokens[0].honorific, '-sunbae');
  const sunbaePost = common.applyGlossaryPostTranslate(sunbaePre.maskedText, entries, sunbaePre.tokens);
  assert.equal(sunbaePost, 'Yuki-sunbae arrived');

  const crossLinePre = common.applyGlossaryPreTranslate('Yuki\n-san is on next line', entries, { pass: 'pre', targetLang: 'en' });
  assert.equal(crossLinePre.tokens[0].honorific, undefined);
  assert.ok(crossLinePre.maskedText.includes('\n-san'));
  const crossLinePost = common.applyGlossaryPostTranslate(crossLinePre.maskedText, entries, crossLinePre.tokens);
  assert.equal(crossLinePost, 'Yuki\n-san is on next line');
});
