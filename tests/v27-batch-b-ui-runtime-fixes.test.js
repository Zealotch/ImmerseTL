const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Batch B #36/#55/#56/#57/#60: overlay.js fixes & preserved contracts', () => {
  const src = read('content/overlay.js');
  assert.match(src, /else if \(hasValidLastTrans && forceRerender\)\s*\{\s*cancelVoiceSyncReveal\(\);\s*lastRenderedSeq = \+\+cueScheduleSeq;/);
  assert.match(src, /const comparisonTranslation = \(transData && typeof transData\.fullTranslation === 'string' && transData\.fullTranslation\)/);
  assert.match(src, /rateLimitCooldownUntil > 0 && rateLimitCooldownUntil <= Date\.now\(\)/);
  assert.match(src, /fsEl\.querySelectorAll\('#movie_player, #shorts-player, \.html5-video-player'\)/);
  assert.match(src, /overlayElement\.style\.position = \(isFree \|\| container === document\.body\) \? 'fixed' : 'absolute';/);
  assert.match(src, /overlayElement\.classList\.contains\('itl-is-dragging'\)/);
  assert.match(src, /const clampInitialFreeFloatingRender = \(\) => \{/);
  assert.match(src, /const isYtInstantCooling = rateLimitActiveSource === 'yt-instant' && rateLimitCooldownUntil > nowTs;/);
});

test('Batch B #37: settings.js pre-hydration merge falls through & preserves contracts', () => {
  const src = read('content/settings.js');
  assert.match(src, /const hadPreHydrationPatch = !hasHydratedSettings && settingsPatchEpoch !== startEpoch;/);
  assert.match(src, /const knownKeys = Object\.keys\(patch\)\.filter/);
  assert.match(src, /const startEpoch = settingsPatchEpoch;/);
  assert.match(src, /if \(settingsPatchEpoch !== startEpoch\) return;/);
  assert.match(src, /ITL\.hasHydratedSettings = \(\) => hasHydratedSettings;/);
  assert.match(src, /uiAccent: 'rose'/);
});

test('Batch B #38/#62: channel-profile.js scoping & unmute track sync', () => {
  const src = read('content/channel-profile.js');
  assert.doesNotMatch(src, /fallbackSelectors/);
  assert.match(src, /ytd-reel-video-renderer\[is-active\] ytd-reel-player-header-renderer a\[href\^="\/@"\]/);
  assert.match(src, /ytd-miniplayer\[active\] ytd-channel-name a/);
  assert.match(src, /ITL\.syncYouTubeCaptionTrack\(\);/);
});

test('Batch B #39: ambient-glow.js clears offscreen canvas on SecurityError and cleanup', () => {
  const src = read('content/ambient-glow.js');
  const matches = src.match(/offscreenCanvas = null;\s*offscreenCtx = null;/g) || [];
  assert.ok(matches.length >= 2);
});

test('Batch B #40/#60: drag.js window listeners and mode snapshot guard', () => {
  const src = read('content/drag.js');
  assert.match(src, /window\.addEventListener\('pointermove', onWindowPointerMove\)/);
  assert.match(src, /window\.removeEventListener\('pointermove', onWindowPointerMove\)/);
  assert.match(src, /window\.addEventListener\('blur', onWindowBlur\)/);
  assert.match(src, /const dragSnapshot = \{ isShortsDrag, isFullscreenDrag \};/);
  assert.match(src, /snap\.isShortsDrag !== isShortsDrag \|\| snap\.isFullscreenDrag !== isFullscreenDrag/);
});

test('Batch B #34/#61: history.js visible video resolution & parentElement bounds', () => {
  const src = read('content/history.js');
  assert.match(src, /ytd-miniplayer\[active\] video/);
  assert.match(src, /cand\.offsetWidth <= 0/);
  assert.match(src, /historyOverlay\.parentElement && historyOverlay\.parentElement !== document\.body/);
});

test('Batch B #41/#58/#59: theme-renderer.js P5 speaker nameplate, JP quote guard & Word-Glow', () => {
  const src = read('content/theme-renderer.js');
  assert.match(src, /class="itl-p5-speaker"/);
  assert.match(src, /JP_QUOTE_NON_SPEAKER_EXACT_RE\.test\(candidate\)/);
  assert.match(src, /SPEAKER_TOKEN_GLOW/);
});

test('Batch B #42/#63/#72: styles.css emotion specificity, P5 max-width & compact anchor-top pill', () => {
  const src = read('styles.css');
  assert.match(src, /\.yt-smart-translate-text\.emotion-sad \.yt-dual-translation/);
  assert.match(src, /\.yt-smart-translate-text\.emotion-sing \.yt-dual-translation/);
  assert.match(src, /\.yt-smart-translate-text\.emotion-flirt \.yt-dual-translation/);
  assert.match(src, /max-width: min\(100%, calc\(100vw - 160px\)\);/);
  assert.match(src, /#yt-smart-translate-overlay\.itl-anchor-top:not\(\.itl-compact-player\) \.itl-rate-limit-pill/);
});
