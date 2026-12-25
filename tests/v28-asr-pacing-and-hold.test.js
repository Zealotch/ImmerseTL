const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

test('voice-sync: hasHealthyVodCues & createPostTranslationPagePlan split 113-char EN translation into 2 clean pages', () => {
  const voiceSync = require('../content/voice-sync.js');
  voiceSync.resetCues('vid-test-1');
  assert.equal(voiceSync.hasHealthyVodCues('vid-test-1'), false);

  voiceSync.ingestTimedtextCues({
    videoId: 'vid-test-1',
    isLive: false,
    isTranslated: false,
    cues: [
      { s: 1000, d: 2000, t: 'こんにちは', w: [] },
      { s: 3200, d: 2500, t: '今日はいい天気ですね', w: [] }
    ]
  });
  assert.equal(voiceSync.hasHealthyVodCues('vid-test-1'), true);
  assert.equal(voiceSync.hasHealthyVodCues('vid-other'), false);

  const longEn = "They don't have much power, but they don't have together with the disaster. Feelings I want to feel together.yes.";
  assert.ok(longEn.length > 100);
  const plan = voiceSync.createPostTranslationPagePlan(longEn);
  assert.ok(plan && plan.isPaged && plan.isWallClock);
  assert.ok(plan.steps.length >= 2);
  for (const step of plan.steps) {
    assert.ok(step.text.length <= 92, `page too long (${step.text.length}): ${step.text}`);
  }
  assert.equal(voiceSync.createPostTranslationPagePlan('Short line.'), null);
});

test('caption-processor: dedupeRollingPhraseOverlap handles unspaced CJK and Latin duplication, extractRollingDelta strips overlap', () => {
  const cp = require('../content/caption-processor.js');

  const jpDup = '今日の配信はすごく楽しいですね楽しいですねみんなありがとう';
  const jpOut = cp.dedupeRollingPhraseOverlap(jpDup);
  assert.ok(jpOut.length < jpDup.length, `expected dedupe, got: ${jpOut}`);
  assert.equal(jpOut, '今日の配信はすごく楽しいですねみんなありがとう');

  const enDup = "they don't have much power they don't have to fight today";
  const enOut = cp.dedupeRollingPhraseOverlap(enDup);
  assert.equal(enOut, "they don't have much power to fight today");

  assert.equal(cp.extractRollingDelta('今日の配信は楽しい', '配信は楽しいですね'), 'ですね');
  assert.equal(cp.extractRollingDelta('we are going to the', 'going to the store now'), 'store now');
  assert.equal(cp.extractRollingDelta('completely different', 'new sentence here'), 'new sentence here');
});

test('yt-track-bridge: contains ASR json3 normalization and VOD fallback track capture', () => {
  const src = fs.readFileSync(path.join(ROOT, 'content/yt-track-bridge.js'), 'utf8');
  assert.ok(src.includes('function normalizeAsrCues('));
  assert.ok(src.includes('ev.aAppend === 1'));
  assert.ok(src.includes('function fetchFallbackVodTrackIfNeeded('));
  assert.ok(src.includes("fmt=json3"));
});

test('overlay: enforces Single-Pending-Slot hold pacing and clears timers on softHide/clear', () => {
  const src = fs.readFileSync(path.join(ROOT, 'content/overlay.js'), 'utf8');
  assert.ok(src.includes('function computeEffectiveHoldMs('));
  assert.ok(src.includes('function runWithHoldPacing('));
  assert.ok(src.includes('function startWallClockPaging('));
  assert.ok(src.includes('pendingCue = { paintFn, renderedText }'));
  assert.ok(src.includes('clearPendingCueAndTimers()'));
  assert.ok(!src.includes('new DOMParser'));
  assert.ok(!src.includes('parseFromString'));
});

test('overlay: pause/buffering-aware hold & paging timers and anti-Translate-2x stabilizer guard', () => {
  const overlaySrc = fs.readFileSync(path.join(ROOT, 'content/overlay.js'), 'utf8');
  const stabilizerSrc = fs.readFileSync(path.join(ROOT, 'content/cue-stabilizer.js'), 'utf8');

  assert.ok(overlaySrc.includes('function isVideoPlaybackBlocked('));
  assert.ok(overlaySrc.includes('video.paused === true'));
  assert.ok(overlaySrc.includes('video.readyState < 3'));
  assert.ok(overlaySrc.includes('function schedulePendingCueFlush('));
  assert.ok(overlaySrc.includes('if (isVideoPlaybackBlocked())'));
  assert.ok(overlaySrc.includes('tickStep(remainingMs)'));

  assert.ok(stabilizerSrc.includes('{ fromStabilizer: true, reason }'));
  assert.ok(overlaySrc.includes('const fromStabilizer = Boolean(meta && meta.fromStabilizer === true);'));
  assert.ok(overlaySrc.includes('const isUserForceRerender = Boolean(forceRerender && !fromStabilizer);'));
  assert.ok(overlaySrc.includes('!isUserForceRerender && (isNewCue || fromStabilizer)'));
  assert.ok(overlaySrc.includes('forceRerender: isUserForceRerender'));
});
