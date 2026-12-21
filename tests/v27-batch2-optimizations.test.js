const test = require('node:test');
const assert = require('node:assert/strict');

test('v2.7 Batch 2: background.js in-flight dedup & 30s soft-backoff on 5xx/timeout', async () => {
  const prevFetch = global.fetch;
  try {
    delete require.cache[require.resolve('../background.js')];
    const bg = require('../background.js');
    bg.resetMirrorCooldowns();

    // 1. Concurrent identical requests deduplicate into a single fetch call
    let fetchCount = 0;
    global.fetch = async () => {
      fetchCount++;
      await new Promise(r => setTimeout(r, 15));
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => [[['Halo dunia', 'Hello world']], null, 'en']
      };
    };

    const [r1, r2] = await Promise.all([
      bg.fetchWithMirrorFallback('Hello world', 'id', false, 'en'),
      bg.fetchWithMirrorFallback('Hello world', 'id', false, 'en')
    ]);
    assert.equal(fetchCount, 1, 'Identical concurrent background fetches must deduplicate');
    assert.equal(r1.translation, 'Halo dunia');
    assert.equal(r2.translation, 'Halo dunia');

    // 2. Soft-backoff: HTTP 503 on googleapis-gtx deprioritizes it for 30s so next call goes straight to clients5-dict
    bg.resetMirrorCooldowns();
    const hitUrls = [];
    global.fetch = async (url) => {
      hitUrls.push(url);
      if (url.includes('translate.googleapis.com')) {
        return { ok: false, status: 503, headers: { get: () => 'text/plain' } };
      }
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => [['Berhasil', 'en']]
      };
    };

    const first = await bg.fetchWithMirrorFallback('First cue', 'id', false, 'en');
    assert.equal(first.success, true);
    assert.equal(first.mirror, 'clients5-dict');
    assert.equal(hitUrls.length, 2);

    hitUrls.length = 0;
    const second = await bg.fetchWithMirrorFallback('Second cue', 'id', false, 'en');
    assert.equal(second.success, true);
    assert.equal(second.mirror, 'clients5-dict');
    assert.equal(hitUrls.length, 1, 'Degraded 503 mirror should be skipped via 30s soft-backoff');
    assert.ok(hitUrls[0].includes('clients5.google.com'));
    bg.resetMirrorCooldowns();
  } finally {
    global.fetch = prevFetch;
  }
});

test('v2.7 Batch 2: Smart 2-Speaker Dialogue Split & JP Quote Speaker preservation', () => {
  const prevWindow = global.window;
  try {
    global.window = { ImmerseTL: { settings: { speakerColorEnabled: true } } };
    delete require.cache[require.resolve('../content/translator.js')];
    delete require.cache[require.resolve('../content/theme-renderer.js')];
    const tr = require('../content/translator.js');
    const renderer = require('../content/theme-renderer.js');

    // 1. Two-speaker dash dialogue splits cleanly onto 2 lines
    assert.equal(
      tr.postProcessTranslation('- Are you ready? - Yes, let\'s go!'),
      '— Are you ready?\n— Yes, let\'s go!'
    );
    assert.equal(
      tr.postProcessTranslation('— Kamu yakin? — Yakin banget!'),
      '— Kamu yakin?\n— Yakin banget!'
    );

    // Non-two-speaker text must NOT be split falsely
    assert.equal(tr.postProcessTranslation('Wait — what just happened?'), 'Wait — what just happened?');
    assert.equal(tr.postProcessTranslation('This is a well-known fact.'), 'This is a well-known fact.');

    // 2. JP quote speaker preserved & extracted, while JP grammatical particles are guarded
    const sp1 = tr.separateSpeakerPrefix('ぺこら「おはよう！」');
    assert.equal(sp1.speaker, 'ぺこら');
    assert.equal(sp1.dialogue, '「おはよう！」');

    const spParticle = tr.separateSpeakerPrefix('これは「テスト」');
    assert.equal(spParticle.speaker, '', 'Japanese topic particle は must not be misread as speaker');

    const vnHtml = renderer.renderFinalSubtitle('<div class="yt-single-translation">ぺこら「おはよう！」</div>', 'ぺこら「おはよう！」', 'vnClassic');
    assert.ok(vnHtml.includes('itl-vn-speaker'));
    assert.ok(vnHtml.includes('ぺこら'));
    assert.ok(vnHtml.includes('「おはよう！」'));
  } finally {
    global.window = prevWindow;
  }
});

test('v2.7 Batch 2: Overlay applyRollingTailFade wraps only newly appended text nodes', () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  const prevNodeFilter = global.NodeFilter;

  try {
    global.NodeFilter = { SHOW_TEXT: 4 };
    const textNode = {
      nodeValue: 'Hello world today',
      parentNode: {
        replacedWith: null,
        replaceChild(newNode, oldNode) {
          this.replacedWith = { newNode, oldNode };
        }
      }
    };
    const mockSlot = { _textNodes: [textNode] };
    const mockRoot = {
      querySelector: (sel) => sel === '.yt-single-translation' ? mockSlot : null
    };

    global.document = {
      createTreeWalker: () => {
        let idx = 0;
        return {
          nextNode: () => idx < mockSlot._textNodes.length ? mockSlot._textNodes[idx++] : null
        };
      },
      createDocumentFragment: () => ({
        children: [],
        appendChild(c) { this.children.push(c); return c; }
      }),
      createTextNode: (t) => ({ nodeType: 3, textContent: t }),
      createElement: (tag) => ({ tagName: tag.toUpperCase(), className: '', textContent: '' })
    };
    global.window = {
      ImmerseTL: {
        settings: { animationLevel: 'full', typewriterEffect: false }
      }
    };

    delete require.cache[require.resolve('../content/overlay.js')];
    const overlay = require('../content/overlay.js');

    const wrapped = overlay.applyRollingTailFade(mockRoot, 'Hello world', 'Hello world today');
    assert.equal(wrapped, true);
    const frag = textNode.parentNode.replacedWith.newNode;
    assert.equal(frag.children.length, 2);
    assert.equal(frag.children[0].textContent, 'Hello world');
    assert.equal(frag.children[1].className, 'itl-rolling-new');
    assert.equal(frag.children[1].textContent, ' today');

    // Respects animationLevel === 'off'
    global.window.ImmerseTL.settings.animationLevel = 'off';
    assert.equal(overlay.applyRollingTailFade(mockRoot, 'Hello world', 'Hello world today'), false);
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
    global.NodeFilter = prevNodeFilter;
  }
});

test('v2.7 Live Bugfixes: Spaced/descriptive audio tags stripped & empty-overlay refresh recovery', () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  const prevMO = global.MutationObserver;

  try {
    delete require.cache[require.resolve('../content/caption-processor.js')];
    delete require.cache[require.resolve('../content/translator.js')];
    const cp = require('../content/caption-processor.js');
    const tr = require('../content/translator.js');

    // 1. Spaced & descriptive SFX tags (including typos like "[ sound of gaspiong ]") stripped in both filterAudioTags & postProcessTranslation
    assert.equal(cp.filterAudioTags('[ sound of gaspiong ]'), '');
    assert.equal(cp.filterAudioTags('[ sound of gaspiong ] Hello everyone!'), 'Hello everyone!');
    assert.equal(cp.filterAudioTags('[Sound of footsteps] Watch out [Heavy breathing]'), 'Watch out');
    assert.equal(cp.filterAudioTags('[Suara terengah-engah] Ayo lari!'), 'Ayo lari!');
    assert.equal(tr.postProcessTranslation('[ sound of gaspiong ] Halo semua!'), 'Halo semua!');
    assert.equal(tr.postProcessTranslation('[Sound of gasping] What was that?'), 'What was that?');

    // Speaker tags must still be preserved
    assert.equal(cp.filterAudioTags('[John]: Welcome to the show'), '[John]: Welcome to the show');
    assert.equal(cp.filterAudioTags('[Host] Let us begin'), '[Host] Let us begin');

    // 2. Empty-overlay heartbeat self-heal recovers caption after startup/refresh race
    let forcedOverlayCalls = [];
    const mockPlayer = { isConnected: true, classList: { contains: () => false } };
    const mockCaptionNode = {
      isConnected: true,
      dataset: { isObservedByImmerseTL: 'true' },
      style: {},
      offsetWidth: 400,
      offsetHeight: 40,
      textContent: 'Live stream just started!',
      classList: { contains: () => false },
      closest: (sel) => (sel && sel.includes('html5-video-player')) ? mockPlayer : null,
      querySelector: () => ({ offsetWidth: 200, offsetHeight: 20 }),
      querySelectorAll: () => []
    };
    global.MutationObserver = class { observe() {} disconnect() {} };
    global.document = {
      hidden: false,
      querySelector: (sel) => sel === 'video' ? { paused: false, readyState: 4, playbackRate: 1 } : null,
      querySelectorAll: (sel) => sel.includes('caption-window') ? [mockCaptionNode] : []
    };
    global.window = {
      ImmerseTL: {
        settings: { isSubtitleOverlayEnabled: true },
        overlay: {
          element: { isConnected: true },
          currentTextElement: { innerHTML: '', style: { opacity: '0' } },
          currentText: 'Live stream just started!',
          updateVisibility: () => {},
          updateCustomSubtitle: (txt, force, anim, bypass) => {
            forcedOverlayCalls.push({ txt, force, anim, bypass });
          }
        },
        cueStabilizer: {
          process: () => {},
          isLiveStream: () => true,
          isLiveAntiBurstActive: () => true
        }
      }
    };

    delete require.cache[require.resolve('../content/caption-source.js')];
    require('../content/caption-source.js');
    global.window.ImmerseTL.captionSource.checkObserver();
    assert.equal(forcedOverlayCalls.length, 1, 'Empty overlay on visible live caption must immediately recover with bypass=false');
    assert.equal(forcedOverlayCalls[0].txt, 'Live stream just started!');
    assert.equal(forcedOverlayCalls[0].bypass, false);
    global.window.ImmerseTL.captionSource.cleanup();
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
    global.MutationObserver = prevMO;
  }
});

test('v2.7 Live Anti-Starvation: In-flight live translations deliver monotonically without starving', async () => {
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

    const delivered = [];
    // Simulate rapid livestream rolling cues emitted faster than network round-trip
    trigger.scheduleTranslation({ text: 'cue-1', targetLang: 'id', delay: 0, onResult: (r) => delivered.push(r.translation) });
    await Promise.resolve();
    trigger.scheduleTranslation({ text: 'cue-2', targetLang: 'id', delay: 0, onResult: (r) => delivered.push(r.translation) });
    await Promise.resolve();
    trigger.scheduleTranslation({ text: 'cue-3', targetLang: 'id', delay: 0, onResult: (r) => delivered.push(r.translation) });
    await Promise.resolve();

    assert.equal(pending.length, 3);
    assert.equal(global.window.ImmerseTL.translationTrigger.hasInFlight, true);

    // 1. cue-1 finishes while cue-2 & cue-3 are still in flight -> MUST deliver immediately (no starvation!)
    pending[0].resolve({ translation: 'T:cue-1' });
    await new Promise(r => setImmediate(r));
    assert.deepEqual(delivered, ['T:cue-1']);

    // 2. cue-3 finishes faster than cue-2 -> cue-3 delivers, then late cue-2 is discarded (strict monotonic order)
    pending[2].resolve({ translation: 'T:cue-3' });
    await new Promise(r => setImmediate(r));
    assert.deepEqual(delivered, ['T:cue-1', 'T:cue-3']);

    pending[1].resolve({ translation: 'T:cue-2' });
    await new Promise(r => setImmediate(r));
    assert.deepEqual(delivered, ['T:cue-1', 'T:cue-3'], 'Out-of-order older cue-2 must NOT overwrite newer cue-3');
    assert.equal(global.window.ImmerseTL.translationTrigger.hasInFlight, false);
  } finally {
    global.window = prevWindow;
  }
});

test('v2.7 2-Way YouTube Auto-Translate Sync: Manual YT CC change updates ImmerseTL settings automatically', () => {
  const prevWindow = global.window;
  const prevChrome = global.chrome;
  try {
    const listeners = {};
    const savedPatches = [];
    let trackSyncDispatches = 0;
    let syncedCaptions = 0;
    let cancelledPending = 0;

    global.window = {
      addEventListener: (ev, cb) => { listeners[ev] = cb; },
      dispatchEvent: (ev) => {
        if (ev && ev.type === 'itl-set-yt-track') trackSyncDispatches++;
      },
      ImmerseTL: {
        overlay: { applyThemeAndStyles: () => {}, setRateLimitBanner: () => {} },
        translationTrigger: {
          cancelPendingTranslation: () => { cancelledPending++; },
          invalidateCurrentRequest: () => {}
        },
        captionSource: {
          syncCurrentCaption: () => { syncedCaptions++; }
        }
      }
    };
    global.chrome = {
      runtime: { id: 'test-ext', onMessage: { addListener: () => {} } },
      storage: {
        local: {
          get: () => {},
          set: (patch) => { savedPatches.push(patch); }
        },
        onChanged: { addListener: () => {} }
      }
    };

    delete require.cache[require.resolve('../content/settings.js')];
    require('../content/settings.js');
    const ITL = global.window.ImmerseTL;
    ITL.settings.useNativeTranslation = false;
    ITL.settings.targetLang = 'en';
    ITL.settings.translateMode = 'dual';

    assert.equal(typeof listeners['itl-yt-track-changed'], 'function');
    listeners['itl-yt-track-changed']({
      detail: { isAutoTranslated: true, targetLang: 'id', sourceLang: 'ja' }
    });

    assert.equal(ITL.settings.useNativeTranslation, true);
    assert.equal(ITL.settings.targetLang, 'id');
    assert.equal(ITL.settings.translateMode, 'default');
    assert.equal(trackSyncDispatches, 0, '2-way sync from YouTube must NOT echo back to YouTube');
    assert.equal(cancelledPending, 1);
    assert.equal(syncedCaptions >= 1, true);
    assert.deepEqual(savedPatches[savedPatches.length - 1], {
      useNativeTranslation: true,
      targetLang: 'id',
      translateMode: 'default'
    });
  } finally {
    global.window = prevWindow;
    global.chrome = prevChrome;
  }
});
