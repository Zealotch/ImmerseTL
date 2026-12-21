'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

test('1. yt-track-bridge passively emits itl-yt-timedtext-cues for base & tlang json3 without breaking Bug #4', async () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  const prevCustomEvent = global.CustomEvent;
  const prevSetInterval = global.setInterval;
  try {
    const dispatched = [];
    const baseJson = JSON.stringify({
      events: [
        {
          tStartMs: 10000,
          dDurationMs: 4200,
          segs: [
            { utf8: 'This is a ', tOffsetMs: 0 },
            { utf8: 'very long ', tOffsetMs: 900 },
            { utf8: 'subtitle sentence ', tOffsetMs: 1900 },
            { utf8: 'with real timing.', tOffsetMs: 2800 }
          ]
        }
      ]
    });
    const tlangJson = JSON.stringify({
      events: [
        {
          tStartMs: 10000,
          dDurationMs: 4200,
          segs: [{ utf8: 'Ini adalah kalimat subtitle yang sangat panjang dengan waktu nyata.' }]
        }
      ]
    });

    let nextRes = { status: 200, headers: { get: () => null }, clone: () => ({ text: async () => baseJson }) };
    global.setInterval = () => ({ unref: () => {} });
    global.CustomEvent = class { constructor(type, opts) { this.type = type; this.detail = opts && opts.detail; } };
    global.document = { hidden: false, documentElement: { dataset: {} }, querySelector: () => null };
    global.window = {
      fetch: async () => nextRes,
      addEventListener: () => {},
      dispatchEvent: (ev) => dispatched.push(ev)
    };

    delete require.cache[require.resolve('../content/yt-track-bridge.js')];
    require('../content/yt-track-bridge.js');

    // Base json3 emits cues with isTranslated=false and NEVER emits limit event
    await global.window.fetch('https://www.youtube.com/api/timedtext?lang=en&v=vidA&fmt=json3');
    await new Promise(r => setImmediate(r));
    const cueEvs1 = dispatched.filter(e => e.type === 'itl-yt-timedtext-cues');
    assert.equal(cueEvs1.length, 1);
    assert.equal(cueEvs1[0].detail.isTranslated, false);
    assert.equal(cueEvs1[0].detail.videoId, 'vidA');
    assert.equal(cueEvs1[0].detail.cues[0].w.length, 4);
    assert.equal(dispatched.filter(e => e.type === 'itl-yt-instant-limit').length, 0);

    // tlang json3 emits cues with isTranslated=true
    nextRes = { status: 200, headers: { get: () => null }, clone: () => ({ text: async () => tlangJson }) };
    await global.window.fetch('https://www.youtube.com/api/timedtext?lang=en&tlang=id&v=vidA&fmt=json3');
    await new Promise(r => setImmediate(r));
    const cueEvs2 = dispatched.filter(e => e.type === 'itl-yt-timedtext-cues');
    assert.equal(cueEvs2.length, 2);
    assert.equal(cueEvs2[1].detail.isTranslated, true);
    assert.equal(cueEvs2[1].detail.tlang, 'id');
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
    global.CustomEvent = prevCustomEvent;
    global.setInterval = prevSetInterval;
  }
});

test('2. voice-sync.js separates TL Extension (word-level) vs YT Instant (cue-level) & toggles independently', () => {
  const prevWindow = global.window;
  try {
    global.window = {
      ImmerseTL: {
        settings: { voiceSyncExtension: true, voiceSyncYtInstant: true }
      },
      ImmerseTL_Common: require('../common.js'),
      addEventListener: () => {}
    };
    delete require.cache[require.resolve('../content/voice-sync.js')];
    const vs = require('../content/voice-sync.js');

    const mockVideo = { currentTime: 10.1, playbackRate: 1, paused: false, ended: false, readyState: 4, duration: 120, isConnected: true };

    vs.ingestTimedtextCues({
      isTranslated: false,
      videoId: 'vid1',
      isLive: false,
      cues: [{
        s: 10000,
        d: 5000,
        t: 'First we open the menu, then we adjust the subtitle timing, and finally we enjoy smooth reading.',
        w: [
          { o: 0, l: 8 },
          { o: 1200, l: 15 },
          { o: 2400, l: 20 },
          { o: 3600, l: 24 },
          { o: 4500, l: 10 }
        ]
      }]
    });
    vs.ingestTimedtextCues({
      isTranslated: true,
      videoId: 'vid1',
      isLive: false,
      cues: [{
        s: 10000,
        d: 5000,
        t: 'Pertama kita buka menu, lalu kita atur waktu subtitle, dan akhirnya kita nikmati bacaan yang mulus.',
        w: []
      }]
    });

    const counts = vs.getCueCounts();
    assert.equal(counts.original, 1);
    assert.equal(counts.translated, 1);

    // Extension plan uses word-level offsets
    const extPlan = vs.createVoiceSyncPlan({
      mode: 'extension',
      rawText: 'First we open the menu, then we adjust the subtitle timing, and finally we enjoy smooth reading.',
      displayText: 'Pertama kita buka menu, lalu kita atur waktu subtitle, dan akhirnya kita nikmati bacaan yang mulus.',
      video: mockVideo
    });
    assert.ok(extPlan && extPlan.steps.length >= 2);
    assert.equal(extPlan.usedWordOffsets, true);

    // YT Instant plan uses cue-level proportional pacing (usedWordOffsets = false)
    const ytPlan = vs.createVoiceSyncPlan({
      mode: 'yt-instant',
      rawText: 'Pertama kita buka menu, lalu kita atur waktu subtitle, dan akhirnya kita nikmati bacaan yang mulus.',
      displayText: 'Pertama kita buka menu, lalu kita atur waktu subtitle, dan akhirnya kita nikmati bacaan yang mulus.',
      video: mockVideo
    });
    assert.ok(ytPlan && ytPlan.steps.length >= 2);
    assert.equal(ytPlan.usedWordOffsets, false);

    // Disabling voiceSyncYtInstant must NOT disable voiceSyncExtension
    global.window.ImmerseTL.settings.voiceSyncYtInstant = false;
    assert.equal(vs.isEnabledForMode('yt-instant'), false);
    assert.equal(vs.isEnabledForMode('extension'), true);

    const extHold = vs.computeAdaptiveHoldMs({ mode: 'extension', text: 'Long spoken sentence here', baseGraceMs: 500, video: mockVideo });
    assert.ok(extHold > 500, 'Extension adaptive hold should extend past spoken end');

    const ytHoldOff = vs.computeAdaptiveHoldMs({ mode: 'yt-instant', text: 'Long spoken sentence here', baseGraceMs: 500, video: mockVideo });
    assert.equal(ytHoldOff, 500, 'Disabled YT Instant sync returns baseGraceMs unchanged');

    vs.cleanup();
    assert.deepEqual(vs.getCueCounts(), { original: 0, translated: 0 });
  } finally {
    global.window = prevWindow;
  }
});

test('3. Bugs #23–#27 static & runtime regression contracts + manifest/settings/popup/locale wiring', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert.ok(manifest.content_scripts[0].js.includes('content/voice-sync.js'));

  const overlaySrc = fs.readFileSync(path.join(ROOT, 'content', 'overlay.js'), 'utf8');
  const clampIdx = overlaySrc.indexOf('const clampInitialFreeFloatingRender = () => {');
  const nativeIdx = overlaySrc.indexOf('if (ITL.settings && ITL.settings.useNativeTranslation) {');
  assert.ok(clampIdx > 0 && nativeIdx > 0 && clampIdx < nativeIdx, 'Bug #23: clampInitialFreeFloatingRender must be declared before native if-block');
  assert.ok(/const container = getTargetContainer\(\);\r?\n\s*if \(!container\) return;/.test(overlaySrc), 'Bug #25: updatePositioningMode must guard null container');

  const historySrc = fs.readFileSync(path.join(ROOT, 'content', 'history.js'), 'utf8');
  assert.ok(historySrc.includes('container === document.body'), 'Bug #24: createHistoryOverlay must use fixed position on document.body fallback');

  const settingsSrc = fs.readFileSync(path.join(ROOT, 'content', 'settings.js'), 'utf8');
  assert.ok(settingsSrc.includes('preHydrationPatchedKeys'), 'Bug #26: settings.js must merge untouched keys on pre-hydration patch');

  const bg = require('../background.js');
  assert.equal(typeof bg.joinTranslatedSegments, 'function', 'Bug #27: background.js must export joinTranslatedSegments');

  const common = require('../common.js');
  assert.equal(common.DEFAULT_SETTINGS.voiceSyncExtension, true);
  assert.equal(common.DEFAULT_SETTINGS.voiceSyncYtInstant, true);
  const validated = common.validateSettings({ voiceSyncExtension: false, voiceSyncYtInstant: true });
  assert.equal(validated.voiceSyncExtension, false);
  assert.equal(validated.voiceSyncYtInstant, true);

  const popupHtml = fs.readFileSync(path.join(ROOT, 'popup.html'), 'utf8');
  assert.ok(popupHtml.includes('id="voiceSyncExtension"'));
  assert.ok(popupHtml.includes('id="voiceSyncYtInstant"'));

  const locales = require('../locales.js');
  for (const lang of ['en', 'id', 'ja', 'ko', 'zh-CN']) {
    for (const key of ['lblVoiceSyncExt', 'hintVoiceSyncExt', 'lblVoiceSyncYt', 'hintVoiceSyncYt']) {
      assert.ok(locales.UI_DICT[lang][key], `${lang}.${key} missing`);
    }
  }
  for (const loc of ['en', 'id']) {
    const msg = JSON.parse(fs.readFileSync(path.join(ROOT, '_locales', loc, 'messages.json'), 'utf8'));
    for (const key of ['lblVoiceSyncExt', 'hintVoiceSyncExt', 'lblVoiceSyncYt', 'hintVoiceSyncYt']) {
      assert.ok(msg[key] && msg[key].message, `_locales/${loc}.${key} missing`);
    }
  }
});

test('4. voice-sync binary search finds active cues accurately in 5000+ cue arrays & long-duration cues', () => {
  const prevWindow = global.window;
  try {
    global.window = {
      ImmerseTL: {
        settings: { voiceSyncExtension: true, voiceSyncYtInstant: true }
      }
    };
    delete require.cache[require.resolve('../content/voice-sync.js')];
    const vs = require('../content/voice-sync.js');

    const cues = [];
    for (let i = 0; i < 5200; i++) {
      cues.push({
        s: i * 3000,
        d: i === 4500 ? 28000 : 2200,
        t: i === 4500 ? 'Long duration subtitle sentence near the end!' : `Subtitle line number ${i}`,
        w: []
      });
    }
    vs.ingestTimedtextCues({ isTranslated: false, videoId: 'bigVid', isLive: false, cues });

    const exact = vs.findActiveCue('extension', 'Subtitle line number 5000', 5000 * 3000 + 500);
    assert.ok(exact && exact.cue);
    assert.equal(exact.cue.s, 5000 * 3000);
    assert.equal(typeof exact.cue.nt, 'string');
    assert.equal(exact.cue.nt, 'subtitle line number 5000');

    const longCue = vs.findActiveCue('extension', 'Long duration subtitle sentence near the end!', 4500 * 3000 + 26500);
    assert.ok(longCue && longCue.cue);
    assert.equal(longCue.cue.s, 4500 * 3000);
    assert.equal(longCue.cue.d, 28000);
  } finally {
    global.window = prevWindow;
  }
});
