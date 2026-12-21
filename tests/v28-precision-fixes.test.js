const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

function loadCaptionProcessor() {
  global.window = { ImmerseTL: { settings: {} } };
  delete require.cache[require.resolve('../content/caption-processor.js')];
  return require('../content/caption-processor.js');
}

test('1. chunkCaptionText supports optional maxCjkChars while preserving default 56 & TL Extension uses relaxed opts', () => {
  const cp = loadCaptionProcessor();
  const cjkLong = 'あ'.repeat(90);

  // Default behavior stays clamped at 56 CJK code points
  const defaultOut = cp.chunkCaptionText(cjkLong);
  assert.equal(Array.from(defaultOut).length, 56);

  // Relaxed maxCjkChars keeps full 90 chars intact
  const relaxedOut = cp.chunkCaptionText(cjkLong, { maxWords: 38, maxLatinChars: 240, maxCjkChars: 110 });
  assert.equal(Array.from(relaxedOut).length, 90);

  // Check overlay.js passes relaxed options for TL Extension while keeping YT Instant / Shorts intact
  const overlaySrc = fs.readFileSync(path.join(ROOT, 'content', 'overlay.js'), 'utf8');
  assert.ok(overlaySrc.includes('{ maxLatinChars: 240, maxWords: 38, maxCjkChars: 110 }'));
  assert.ok(overlaySrc.includes('{ maxLatinChars: 175, maxWords: 30 }'));
});

test('2. filterAudioTags preserves editorial bracket tags while removing audio/SFX tags', () => {
  const cp = loadCaptionProcessor();
  assert.equal(cp.filterAudioTags('[note] Check the description'), '[note] Check the description');
  assert.equal(cp.filterAudioTags('[tip] Press Ctrl+S'), '[tip] Press Ctrl+S');
  assert.equal(cp.filterAudioTags('[supplement] Updated stats'), '[supplement] Updated stats');
  assert.equal(cp.filterAudioTags('[catatan] Ini penting'), '[catatan] Ini penting');
  assert.equal(cp.filterAudioTags('[Music] Hello world'), 'Hello world');
  assert.equal(cp.filterAudioTags('[sighs] Okay fine'), 'Okay fine');
  assert.equal(cp.filterAudioTags('[ sound of gasping ] Wait what?'), 'Wait what?');
});

test('3. repairUnspacedEnglishTokens protects URLs & valid English words while splitting glued tokens', () => {
  const cp = loadCaptionProcessor();
  assert.equal(
    cp.repairUnspacedEnglishTokens('Check https://youtube.com/watch?v=abc for details'),
    'Check https://youtube.com/watch?v=abc for details'
  );
  assert.equal(cp.repairUnspacedEnglishTokens('The cantata was beautiful'), 'The cantata was beautiful');
  assert.equal(cp.repairUnspacedEnglishTokens('That joke is overdone'), 'That joke is overdone');
  assert.equal(cp.repairUnspacedEnglishTokens('Back on myspace days'), 'Back on myspace days');
  assert.equal(cp.repairUnspacedEnglishTokens('A cool crossover event'), 'A cool crossover event');

  assert.equal(cp.repairUnspacedEnglishTokens('thankyouall'), 'thank you all');
  assert.equal(cp.repairUnspacedEnglishTokens('ohmygod'), 'oh my god');
  assert.equal(cp.repairUnspacedEnglishTokens('whatagreatgame'), 'what a great game');
});

test('4. translator.getCachedTranslation hits immediately after context-window fetch without polluting standalone cache', async () => {
  const prevWindow = global.window;
  const prevChrome = global.chrome;
  try {
    let calls = 0;
    global.chrome = {
      runtime: {
        id: 'test-ext',
        lastError: null,
        sendMessage: (msg, cb) => {
          calls++;
          const text = msg.text || '';
          const lines = text.split('\n');
          const translated = lines.map((l, idx) => l.includes('そうですね') ? 'Ya benar' : `Anchor ${idx + 1}`).join('\n');
          cb({ success: true, translation: translated, romaji: '', sourceLang: 'ja' });
        }
      }
    };
    global.window = {
      ImmerseTL: {
        settings: { targetLang: 'id', glossaryEnabled: false, translateMode: 'single' }
      }
    };
    delete require.cache[require.resolve('../content/translator.js')];
    const tr = require('../content/translator.js');

    // Seed contextHistory with an initial anchor cue
    const r1 = await tr.fetchTranslation('おはようございます', 'id', { useContext: true });
    assert.ok(r1 && r1.translation);

    // Second short cue goes through context window and records itself at the end of contextHistory
    const r2 = await tr.fetchTranslation('そうですね', 'id', { useContext: true });
    assert.ok(r2 && r2.translation);
    assert.ok(r2.translation.includes('Ya benar'));

    // Immediate getCachedTranslation MUST HIT despite currNorm === prevNorm
    const hit = tr.getCachedTranslation('そうですね', 'id');
    assert.ok(hit && hit.translation === r2.translation, 'Expected immediate context cache HIT');

    // After resetting context, standalone cache MUST NOT be polluted by context result
    tr.resetContext();
    const afterReset = tr.getCachedTranslation('そうですね', 'id');
    assert.equal(afterReset, null, 'Standalone cache must stay clean after resetContext()');
    assert.ok(calls >= 2);
  } finally {
    global.window = prevWindow;
    global.chrome = prevChrome;
  }
});

test('5. yt-track-bridge emits itl-yt-track-untranslatable without setOption & overlay skips heal loop', () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  const prevCustomEvent = global.CustomEvent;
  const prevSetInterval = global.setInterval;
  try {
    const winListeners = {};
    const dispatched = [];
    const setOptionCalls = [];
    let currentTrack = { languageCode: 'ja', vssId: '.ja' };
    let tracklist = [{ languageCode: 'ja', vssId: '.ja', isTranslatable: false }];
    let currentVideoId = 'vid1';

    const mockPlayer = {
      classList: { contains: () => false },
      getVideoData: () => ({ video_id: currentVideoId }),
      getOption: (_mod, key) => {
        if (key === 'track') return currentTrack;
        if (key === 'tracklist') return tracklist;
        return [];
      },
      setOption: (...args) => { setOptionCalls.push(args); },
      addEventListener: () => {}
    };

    global.setInterval = () => ({ unref: () => {} });
    global.CustomEvent = class { constructor(type, opts) { this.type = type; this.detail = opts && opts.detail; } };
    global.document = { hidden: false, documentElement: { dataset: {} }, querySelector: (sel) => sel === '#movie_player' ? mockPlayer : null };
    global.window = {
      addEventListener: (ev, cb) => { winListeners[ev] = cb; },
      dispatchEvent: (ev) => { dispatched.push(ev); }
    };

    delete require.cache[require.resolve('../content/yt-track-bridge.js')];
    require('../content/yt-track-bridge.js');

    winListeners['itl-set-yt-track']({ detail: { mode: 'translate', targetLang: 'id' } });
    assert.equal(setOptionCalls.length, 0, 'Must NOT call setOption when all tracks are untranslatable');
    const evs1 = dispatched.filter(e => e.type === 'itl-yt-track-untranslatable');
    assert.equal(evs1.length, 1);
    assert.equal(evs1[0].detail.untranslatable, true);
    assert.equal(evs1[0].detail.videoId, 'vid1');

    // Navigating to a new video resets untranslatable to false
    currentVideoId = 'vid2';
    winListeners['yt-navigate-finish']();
    const evs2 = dispatched.filter(e => e.type === 'itl-yt-track-untranslatable');
    assert.equal(evs2.length, 2);
    assert.equal(evs2[1].detail.untranslatable, false);

    // Verify overlay skips syncYouTubeCaptionTrack(true) while untranslatable
    let syncCalls = 0;
    global.window.ImmerseTL = {
      settings: { isSubtitleOverlayEnabled: true, useNativeTranslation: true, targetLang: 'id' },
      syncYouTubeCaptionTrack: () => { syncCalls++; },
      translator: { getCachedTranslation: () => null },
      translationTrigger: { trigger: () => {}, cancelPendingTranslation: () => {} }
    };
    delete require.cache[require.resolve('../content/overlay.js')];
    const overlay = require('../content/overlay.js');
    overlay._resetNativeHealForTest();
    overlay.setTrackUntranslatable(true);
    overlay.updateCustomSubtitle('こんにちは世界テスト一', true, true, false);
    overlay.updateCustomSubtitle('こんにちは世界テスト二', true, true, false);
    overlay.updateCustomSubtitle('こんにちは世界テスト三', true, true, false);
    assert.equal(syncCalls, 0, 'Overlay must skip leak-heal sync when track is untranslatable');
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
    global.CustomEvent = prevCustomEvent;
    global.setInterval = prevSetInterval;
  }
});

test('6. setTrackSourceLang resolves pure-Kanji tie-breaks & yt-track-bridge emits itl-yt-track-lang', () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  const prevCustomEvent = global.CustomEvent;
  const prevSetInterval = global.setInterval;
  try {
    global.window = { ImmerseTL: { settings: { targetLang: 'id' } } };
    delete require.cache[require.resolve('../content/translator.js')];
    const tr = require('../content/translator.js');

    tr.resetContext();
    tr.setTrackSourceLang('ja');
    assert.equal(tr.detectDominantSourceLang('大丈夫', 'id'), 'ja');
    assert.equal(tr.detectDominantSourceLang('了解', 'id'), 'ja');
    assert.equal(tr.detectDominantSourceLang('这很好', 'id'), 'zh-CN');

    const winListeners = {};
    const dispatched = [];
    let currentVideoId = 'vidA';
    const mockPlayer = {
      classList: { contains: () => false },
      getVideoData: () => ({ video_id: currentVideoId }),
      getOption: (_mod, key) => key === 'track' ? { languageCode: 'ja' } : [],
      setOption: () => {},
      addEventListener: () => {}
    };
    global.setInterval = () => ({ unref: () => {} });
    global.CustomEvent = class { constructor(type, opts) { this.type = type; this.detail = opts && opts.detail; } };
    global.document = { hidden: false, documentElement: { dataset: {} }, querySelector: (sel) => sel === '#movie_player' ? mockPlayer : null };
    global.window = {
      addEventListener: (ev, cb) => { winListeners[ev] = cb; },
      dispatchEvent: (ev) => { dispatched.push(ev); }
    };

    delete require.cache[require.resolve('../content/yt-track-bridge.js')];
    require('../content/yt-track-bridge.js');

    winListeners['itl-set-yt-track']({ detail: { mode: 'original' } });
    const langEvs1 = dispatched.filter(e => e.type === 'itl-yt-track-lang');
    assert.equal(langEvs1.length, 1);
    assert.equal(langEvs1[0].detail.lang, 'ja');
    assert.equal(langEvs1[0].detail.videoId, 'vidA');

    currentVideoId = 'vidB';
    winListeners['yt-navigate-finish']();
    const langEvs2 = dispatched.filter(e => e.type === 'itl-yt-track-lang');
    assert.equal(langEvs2.length, 2);
    assert.equal(langEvs2[1].detail.lang, '');
    assert.equal(langEvs2[1].detail.videoId, 'vidB');
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
    global.CustomEvent = prevCustomEvent;
    global.setInterval = prevSetInterval;
  }
});

test('7. context-window circuit-breaker trips on clients5-dict line merge so next cue uses 1 standalone request', async () => {
  const prevWindow = global.window;
  const prevChrome = global.chrome;
  try {
    let calls = 0;
    global.chrome = {
      runtime: {
        id: 'test-ext',
        lastError: null,
        sendMessage: (msg, cb) => {
          calls++;
          // Always return a single merged line from clients5-dict to trigger split mismatch on context requests
          cb({ success: true, translation: 'Gabungan satu baris', romaji: '', sourceLang: 'ja', mirror: 'clients5-dict' });
        }
      }
    };
    global.window = {
      ImmerseTL: {
        settings: { targetLang: 'id', glossaryEnabled: false, translateMode: 'single' }
      }
    };
    delete require.cache[require.resolve('../content/translator.js')];
    const tr = require('../content/translator.js');
    tr.resetContext();

    // Seed context anchor
    await tr.fetchTranslation('おはようございます', 'id', { useContext: true });
    assert.equal(calls, 1);

    // Trigger context request -> clients5-dict merges lines -> fallback standalone (2 requests total)
    const beforeMismatch = calls;
    await tr.fetchTranslation('すごいですね', 'id', { useContext: true });
    assert.equal(calls - beforeMismatch, 2, 'First mismatch falls back to standalone (2 requests)');

    // Next short cue MUST skip context window and use 1 standalone request
    const beforeNext = calls;
    await tr.fetchTranslation('なるほど', 'id', { useContext: true });
    assert.equal(calls - beforeNext, 1, 'Circuit-breaker must route directly to 1 standalone request');
  } finally {
    global.window = prevWindow;
    global.chrome = prevChrome;
  }
});
