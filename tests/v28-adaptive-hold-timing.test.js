'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function loadVoiceSync() {
  const code = fs.readFileSync(path.join(ROOT, 'content/voice-sync.js'), 'utf8');
  const video = { currentTime: 1.0, paused: false, ended: false, duration: 120, playbackRate: 1, isConnected: true };
  const sandbox = {
    window: {
      ImmerseTL: { settings: { translationQuality: 'accurate', voiceSyncExtension: true, voiceSyncYtInstant: true, minHoldTime: '2500' } },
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
    setInterval,
    clearInterval
  };
  vm.runInNewContext(code, sandbox);
  return { vs: sandbox.window.ImmerseTL.voiceSync, video, ITL: sandbox.window.ImmerseTL };
}

test('Adaptive Reading-Time Hold: scales short vs long Latin & CJK text cleanly', () => {
  const { vs } = loadVoiceSync();
  const shortLat = vs.computeReadingTimeHoldMs('Hello there.');
  const longLat = vs.computeReadingTimeHoldMs("Now that we have obtained this wonderful treasure, let's move on to the next game play, but you know, Mr. Takahashi, it's a waste to introduce so much even though you're here this time.");
  assert.ok(shortLat >= 1500 && shortLat <= 2200, `Short Latin hold unexpected: ${shortLat}`);
  assert.ok(longLat >= 5000 && longLat <= 6000, `Long Latin hold unexpected: ${longLat}`);

  const shortCjk = vs.computeReadingTimeHoldMs('了解です');
  const longCjk = vs.computeReadingTimeHoldMs('この素晴らしい宝物を手に入れたので次のゲームプレイに進みましょう');
  assert.ok(shortCjk >= 1500 && shortCjk <= 2000, `Short CJK hold unexpected: ${shortCjk}`);
  assert.ok(longCjk >= 4500 && longCjk <= 6000, `Long CJK hold unexpected: ${longCjk}`);
});

test('Anti-Drift Capped Spillover: never blocks new sentences longer than 1000ms', () => {
  const { vs } = loadVoiceSync();
  const longText = "Now that we have obtained this wonderful treasure, let's move on to the next game play, but you know, Mr. Takahashi, it's a waste to introduce so much even though you're here this time.";
  const fresh = vs.computeSpilloverCapMs(longText, 0);
  const mid = vs.computeSpilloverCapMs(longText, 500);
  const late = vs.computeSpilloverCapMs(longText, 1200);
  assert.ok(fresh > 0 && fresh <= 1000, `Fresh spillover out of range: ${fresh}`);
  assert.equal(mid, Math.max(0, fresh - 500));
  assert.equal(late, 0);
});

test('createVoiceSyncPlan emits non-cumulative isPaged plan for 185-char real-world block', () => {
  const { vs, video } = loadVoiceSync();
  const longText = "Now that we have obtained this wonderful treasure, let's move on to the next game play, but you know, Mr. Takahashi, it's a waste to introduce so much even though you're here this time.";
  vs.ingestTimedtextCues({
    kind: 'original',
    videoId: 'vid1',
    isLive: false,
    cues: [{ s: 500, d: 8000, t: longText }]
  });
  video.currentTime = 1.0;

  const plan = vs.createVoiceSyncPlan({
    mode: 'extension',
    rawText: longText,
    displayText: longText,
    isLive: false,
    video
  });
  assert.ok(plan && plan.isPaged === true, 'Expected isPaged: true plan');
  assert.ok(plan.steps.length >= 2 && plan.steps.length <= 4);
  for (const step of plan.steps) {
    assert.ok(step.text.length < longText.length, 'Pages must be non-cumulative');
  }
});

test('computeAdaptiveHoldMs holds long 3-line block during silence and respects minHoldTime="off"', () => {
  const { vs } = loadVoiceSync();
  const longText = "Now that we have obtained this wonderful treasure, let's move on to the next game play, but you know, Mr. Takahashi, it's a waste to introduce so much even though you're here this time.";
  const softHold = vs.computeAdaptiveHoldMs({ mode: 'extension', text: longText, baseGraceMs: 500, minHoldTime: '2500', isLive: false });
  assert.ok(softHold >= 4800 && softHold <= 6000, `Expected softHold 4800..6000ms, got ${softHold}`);

  const holdOff = vs.computeAdaptiveHoldMs({ mode: 'extension', text: longText, baseGraceMs: 500, minHoldTime: 'off', isLive: false });
  assert.equal(holdOff, 500);
});
