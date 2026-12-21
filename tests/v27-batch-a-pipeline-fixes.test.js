const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

test('Batch A (#28, #52): content.js preserves voiceSync cues on seek and ignores inline preview players', () => {
  const src = read('content/content.js');
  const seekingStart = src.indexOf("document.addEventListener('seeking'");
  const seekingEnd = src.indexOf('}, true);', seekingStart);
  const seekingBlock = src.slice(seekingStart, seekingEnd);
  assert.ok(seekingBlock.includes('ITL.voiceSync.cancelReveal()'), 'seeking should cancel active reveal');
  assert.ok(!seekingBlock.includes('ITL.voiceSync.cleanup()'), 'seeking must NOT wipe cached voiceSync cues');
  assert.ok(seekingBlock.includes('hasActiveMiniplayer'), 'seeking should ignore #inline-preview-player when miniplayer is active');

  const playingStart = src.indexOf("document.addEventListener('playing'");
  const playingEnd = src.indexOf('}, true);', playingStart);
  const playingBlock = src.slice(playingStart, playingEnd);
  assert.ok(playingBlock.includes("#inline-preview-player"), 'playing should ignore #inline-preview-player');
});

test('Batch A (#29, #34): cue-stabilizer.js splits isRollingCaptionActive from isLiveStream', () => {
  global.window = { ImmerseTL: { settings: { translationQuality: 'balanced' } } };
  const cueStabilizer = require('../content/cue-stabilizer.js');
  assert.strictEqual(typeof cueStabilizer.isRollingCaptionActive, 'function');
  assert.strictEqual(cueStabilizer.isLiveStream(), false);
  delete require.cache[require.resolve('../content/cue-stabilizer.js')];
});

test('Batch A (#30, #31, #32, #53): yt-track-bridge.js buffers early cues, filters videoId, supports blob/4MB, clears retryTimerId', () => {
  const src = read('content/yt-track-bridge.js');
  assert.ok(src.includes('lastBufferedOriginalCues'), 'bridge should buffer early original cues');
  assert.ok(src.includes('replayEarlyCuesIfActive'), 'bridge should replay buffered cues on ready');
  assert.ok(src.includes('payloadVid && activeVid && payloadVid !== activeVid'), 'bridge should filter cues by active videoId');
  assert.ok(src.includes('var maxCues = 6000;'), 'bridge should allow 6000 cues for long VODs');
  assert.ok(src.includes('4194304'), 'bridge should decode up to 4MB timedtext payloads');
  assert.ok(src.includes("this.responseType === 'blob' && this.response"), 'bridge should decode blob base timedtext payloads');
  assert.ok(src.includes('clearTimeout(retryTimerId)'), 'bridge should clear retryTimerId on navigation');
});

test('Batch A (#33, #47, #48, #49, #51): voice-sync.js honors minHoldTime off, CJK split/join/match, and safe reveal timer', () => {
  global.window = { ImmerseTL: { settings: { voiceSyncExtension: true, voiceSyncYtInstant: true } } };
  const voiceSync = require('../content/voice-sync.js');

  const holdOff = voiceSync.computeAdaptiveHoldMs({
    mode: 'extension',
    text: 'This is a long sentence that normally gets a big reading pace fallback hold.',
    baseGraceMs: 500,
    minHoldTime: 'off',
    isLive: false,
    playbackRate: 1,
    video: { currentTime: 10, paused: false, ended: false, playbackRate: 1, readyState: 4, duration: 100 }
  });
  assert.strictEqual(holdOff, 500, 'minHoldTime off should honor baseGraceMs when no active cue remains');

  const src = read('content/voice-sync.js');
  assert.ok(src.includes('const MAX_CUES_PER_STORE = 6000;'));
  assert.ok(src.includes('function joinFragments(a, b)'));
  assert.ok(src.includes('(?<=[.!?])\\s+|(?<=[。！？])\\s*'));
  assert.ok(src.includes('const localTimerId = setInterval('));
  assert.ok(src.includes('clearInterval(localTimerId);'));
  assert.ok(src.includes('if (nextVid && activeVideoId && nextVid === activeVideoId)'));
  delete require.cache[require.resolve('../content/voice-sync.js')];
});

test('Batch A (#35, #50): caption-source.js disconnects excluded observers and cancels voiceSync before fade', () => {
  const src = read('content/caption-source.js');
  assert.ok(src.includes('!node.isConnected || isExcludedCaptionNode(node)'));
  assert.ok(src.includes('minHoldTime: raw,'));
  const cancelMatches = src.match(/ITL\.voiceSync\.cancelReveal\(\);/g) || [];
  assert.ok(cancelMatches.length >= 2, 'runHideGrace and runIdleFade should cancel voiceSync reveal before fading');
});

test('Batch A (#54): joinCaptionSegments preserves space before opening quotes', () => {
  global.window = { ImmerseTL: {} };
  const processor = require('../content/caption-processor.js');
  assert.strictEqual(processor.joinCaptionSegments(['He said', '"hello"']), 'He said "hello"');
  assert.strictEqual(processor.joinCaptionSegments(['It', "'s", 'fine']), "It's fine");
  delete require.cache[require.resolve('../content/caption-processor.js')];
});
