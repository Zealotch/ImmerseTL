'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const locales = require(path.join(ROOT, 'locales.js'));

function loadVoiceSync(quality = 'accurate') {
  const code = fs.readFileSync(path.join(ROOT, 'content/voice-sync.js'), 'utf8');
  const video = { currentTime: 1.0, paused: false, duration: 120, playbackRate: 1 };
  const sandbox = {
    window: {
      ImmerseTL: { settings: { translationQuality: quality, voiceSyncExtension: true, voiceSyncYtInstant: true } },
      location: { search: '?v=vid1', pathname: '/watch' }
    },
    document: { querySelector: () => video },
    location: { search: '?v=vid1', pathname: '/watch' },
    performance: { now: () => 1000 },
    Date,
    Math,
    URLSearchParams,
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (cb) => setTimeout(cb, 16),
    cancelAnimationFrame: clearTimeout
  };
  vm.runInNewContext(code, sandbox);
  return { vs: sandbox.window.ImmerseTL.voiceSync, video, ITL: sandbox.window.ImmerseTL };
}

test('Smart Paged Chunking: splits long 40+ word sentence into balanced contiguous pages without mid-word cuts', () => {
  const { vs } = loadVoiceSync('accurate');
  const longText = "We can give form to those who do not have it and work with them closely during the entire mission. Furthermore, by reproducing their memories inside the resonance chamber, everyone will finally be able to understand what happened before.";
  const pages = vs.splitIntoTimedPages(longText, 1000, 9000, { maxLatinChars: 88, minPageMs: 900 });
  assert.ok(pages.length >= 2 && pages.length <= 4, `Expected 2-4 pages, got ${pages.length}`);
  assert.equal(pages[0].startMs, 1000);
  assert.equal(pages[pages.length - 1].endMs, 9000);
  for (let i = 0; i < pages.length; i++) {
    assert.ok(pages[i].text.split(/\s+/).length >= 3, `Orphan short page: "${pages[i].text}"`);
    assert.ok(pages[i].endMs - pages[i].startMs >= 900, `Page duration below minPageMs: ${pages[i].endMs - pages[i].startMs}`);
    if (i > 0) assert.equal(pages[i].startMs, pages[i - 1].endMs, 'Timestamps must be contiguous');
  }
});

test('VOD Stitcher: hard-stops at sentence boundary and returns null in fast mode', () => {
  const { vs, ITL } = loadVoiceSync('accurate');
  vs.ingestTimedtextCues({
    kind: 'original',
    videoId: 'vid1',
    isLive: false,
    cues: [
      { s: 500, d: 2500, t: 'We can give form to them.' },
      { s: 3100, d: 2500, t: 'Furthermore, we can reproduce it.' }
    ]
  });

  // First cue already ends with terminal punctuation -> must NOT merge with 2nd sentence
  assert.equal(vs.resolveStitchedVodCue({ mode: 'extension', captionText: 'We can give form to them.' }), null);

  // Non-terminal cues: fast mode disables stitching completely
  vs.ingestTimedtextCues({
    kind: 'original',
    videoId: 'vid1',
    isLive: false,
    cues: [
      { s: 500, d: 2000, t: 'I want to show you' },
      { s: 2600, d: 2000, t: 'the new area today.' }
    ]
  });
  ITL.settings.translationQuality = 'fast';
  assert.equal(vs.resolveStitchedVodCue({ mode: 'extension', captionText: 'I want to show you' }), null);

  // Accurate mode stitches incomplete cues cleanly
  ITL.settings.translationQuality = 'accurate';
  const stitched = vs.resolveStitchedVodCue({ mode: 'extension', captionText: 'I want to show you' });
  assert.ok(stitched && stitched.cueCount === 2);
});

test('Translation Quality: fast < balanced < accurate adaptive delay & instant settings invalidation', () => {
  const trigCode = fs.readFileSync(path.join(ROOT, 'content/translation-trigger.js'), 'utf8');
  const makeTrig = (quality) => {
    const sandbox = {
      window: { ImmerseTL: { settings: { translationQuality: quality } } },
      setTimeout,
      clearTimeout
    };
    vm.runInNewContext(trigCode, sandbox);
    return sandbox.window.ImmerseTL.translationTrigger;
  };
  const dFast = makeTrig('fast').computeAdaptiveDelay('hello world', 400);
  const dBal = makeTrig('balanced').computeAdaptiveDelay('hello world', 400);
  const dAcc = makeTrig('accurate').computeAdaptiveDelay('hello world', 400);
  assert.ok(dFast < dBal && dBal < dAcc, `Expected fast(${dFast}) < balanced(${dBal}) < accurate(${dAcc})`);

  // Verify settings.js calls cancelVodPrefetch & clearActiveStitch when quality changes
  const setSrc = fs.readFileSync(path.join(ROOT, 'content/settings.js'), 'utf8');
  assert.match(setSrc, /const qualityChanged = updateField\('translationQuality'/);
  assert.match(setSrc, /cancelVodPrefetch/);
  assert.match(setSrc, /clearActiveStitch/);
});

test('Locales: optQualityBalanced no longer carries stale (Default) label in all 5 languages', () => {
  for (const lang of ['en', 'id', 'ja', 'ko', 'zh-CN']) {
    const lbl = locales.UI_DICT[lang].optQualityBalanced;
    assert.ok(lbl && !/default|bawaan|デフォルト|기본|默认/i.test(lbl), `${lang}.optQualityBalanced still contains Default: "${lbl}"`);
  }
});
