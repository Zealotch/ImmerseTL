// content/cue-stabilizer.js - Coalesces incremental caption updates into stable cues

if (typeof window === 'undefined') {
  global.window = {};
}
window.ImmerseTL = window.ImmerseTL || {};

(function (ITL) {
  const NATURAL_PAUSE_MS = 350;
  const MAX_BUILD_WAIT_MS = 650;
  const FAST_PUNCTUATION_MS = 120;
  const LIVE_ROLLING_TTL_MS = 20000;
  const LIVE_DEFER_MIN_DELTA_WEIGHT = 6;
  const LIVE_DEFER_MAX_HOLD_MS = 1500;
  const TERMINAL_PUNCT_RE = /[.!?。！？…]$/;
  const CJK_HANGUL_CHAR_RE = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF\u3400-\u4DBF\uAC00-\uD7AF]/;

  let rollingWindowActive = false;
  let rollingDetectedAt = 0;

  function isLiveDomStream() {
    try {
      if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
        if (document.querySelector('.html5-video-player.ytp-live')) return true;
        const liveBadge = document.querySelector('.ytp-live-badge[disabled]');
        if (liveBadge && (liveBadge.offsetWidth > 0 || liveBadge.offsetHeight > 0)) return true;
        const vid = document.querySelector('ytd-reel-video-renderer[is-active] video')
          || document.querySelector('.html5-video-player.playing-mode video')
          || document.querySelector('#movie_player video')
          || document.querySelector('video');
        if (vid && vid.readyState >= 1 && vid.duration === Infinity) return true;
      }
    } catch (e) {}
    return false;
  }

  function isLiveStream() {
    if (isLiveDomStream()) return true;
    return Boolean(rollingWindowActive && (Date.now() - rollingDetectedAt < LIVE_ROLLING_TTL_MS));
  }

  function isLiveAntiBurstActive() {
    const mode = ITL.settings && ITL.settings.translationQuality;
    if (mode === 'fast') return false;
    return isLiveStream();
  }

  function computeMeaningfulDelta(prevText, nextText) {
    const prev = String(prevText || '').trim().replace(/\s+/g, ' ');
    const next = String(nextText || '').trim().replace(/\s+/g, ' ');
    if (!next || prev === next) return 0;
    if (!prev) return next.length;

    let added = next;
    if (next.startsWith(prev)) {
      added = next.slice(prev.length).trim();
    } else {
      const maxOverlap = Math.min(prev.length, next.length);
      let overlapLen = 0;
      for (let len = maxOverlap; len >= 3; len--) {
        if (prev.endsWith(next.slice(0, len))) {
          overlapLen = len;
          break;
        }
      }
      if (overlapLen > 0) {
        added = next.slice(overlapLen).trim();
      }
    }

    let weight = 0;
    for (let i = 0; i < added.length; i++) {
      const ch = added[i];
      if (/[\s.,!?;:。、！？'"“”‘’\-~…]/.test(ch)) continue;
      weight += CJK_HANGUL_CHAR_RE.test(ch) ? 1.5 : 1;
    }
    return weight;
  }

  function getTimingProfile() {
    const mode = ITL.settings && ITL.settings.translationQuality;
    if (mode === 'fast') {
      return { naturalPause: 90, maxBuild: 260, fastPunct: 30, liveCoalescing: false };
    }
    const live = isLiveAntiBurstActive();
    if (mode === 'balanced') {
      return live
        ? { naturalPause: 340, maxBuild: 720, fastPunct: 90, liveCoalescing: true }
        : { naturalPause: 220, maxBuild: 450, fastPunct: 70, liveCoalescing: false };
    }
    return live
      ? { naturalPause: 480, maxBuild: 950, fastPunct: 120, liveCoalescing: true }
      : { naturalPause: NATURAL_PAUSE_MS, maxBuild: MAX_BUILD_WAIT_MS, fastPunct: FAST_PUNCTUATION_MS, liveCoalescing: false };
  }

  let currentCueId = 0;
  let currentVersion = 0;
  let currentText = "";
  let lastEmittedVersion = 0;
  let lastEmittedNormText = "";
  let lastEmitTimestamp = 0;
  
  let naturalPauseTimer = null;
  let maxBuildTimer = null;
  let hasFinalized = true;
  let lastCueTime = 0;

  function process(rawText) {
    if (!rawText || !rawText.trim()) return;

    let isNewCue = true;
    const now = Date.now();
    if (!hasFinalized && ITL.captionProcessor && typeof ITL.captionProcessor.isNewDialogueCue === 'function') {
      isNewCue = ITL.captionProcessor.isNewDialogueCue(currentText, rawText, lastCueTime, now);
    }

    // Behavioral Live rolling-window detector (catches Live DVR streams where duration is finite)
    if (!isNewCue && currentText && rawText) {
      const prevNorm = currentText.trim().toLowerCase();
      const nextNorm = rawText.trim().toLowerCase();
      if (prevNorm.length >= 8 && nextNorm.length >= 8 && !nextNorm.startsWith(prevNorm)) {
        rollingWindowActive = true;
        rollingDetectedAt = now;
      }
    }

    if (isNewCue) {
      finalize(); // Finalize any pending old cue before updating overlay with new cue
    }

    // 1. Pass raw text to overlay for immediate display logic (native/cached)
    // bypassSchedule = true ensures it doesn't trigger translation fetch yet
    if (ITL.overlay && typeof ITL.overlay.updateCustomSubtitle === 'function') {
      ITL.overlay.updateCustomSubtitle(rawText, false, isNewCue, true);
    }

    if (isNewCue) {
      currentCueId++;
      currentVersion = 1;
      currentText = rawText;
      lastEmittedVersion = 0;
      lastEmittedNormText = "";
      hasFinalized = false;
      lastCueTime = now;
      
      startTimers();
    } else {
      if (rawText !== currentText) {
        currentText = rawText;
        currentVersion++;
        lastCueTime = now;
        if (!maxBuildTimer) {
          startTimers();
        } else {
          resetNaturalPauseTimer();
        }
      }
    }
  }

  function startTimers() {
    resetNaturalPauseTimer();
    
    if (maxBuildTimer) clearTimeout(maxBuildTimer);
    const { maxBuild } = getTimingProfile();
    maxBuildTimer = setTimeout(() => {
      maxBuildTimer = null;
      if (!hasFinalized) {
        emit("FORCE_EMIT");
        if (!hasFinalized && lastEmittedVersion !== currentVersion) {
          startTimers(); // Only keep polling if live anti-burst deferred the pending text
        }
      }
    }, maxBuild);
  }

  function resetNaturalPauseTimer() {
    if (naturalPauseTimer) clearTimeout(naturalPauseTimer);
    const { naturalPause, fastPunct } = getTimingProfile();
    const delay = TERMINAL_PUNCT_RE.test((currentText || '').trim())
      ? fastPunct
      : naturalPause;
    naturalPauseTimer = setTimeout(() => {
      if (!hasFinalized) {
        emit("STABLE");
      }
    }, delay);
  }

  function emit(reason) {
    if (lastEmittedVersion === currentVersion) return;

    const normCurrent = (currentText || '').trim().replace(/\s+/g, ' ');
    if (!normCurrent) return;

    if (normCurrent === lastEmittedNormText) {
      lastEmittedVersion = currentVersion;
      return;
    }

    const now = Date.now();
    const profile = getTimingProfile();
    if (
      reason === 'FORCE_EMIT' &&
      profile.liveCoalescing &&
      lastEmittedNormText &&
      !TERMINAL_PUNCT_RE.test(normCurrent)
    ) {
      const deltaWeight = computeMeaningfulDelta(lastEmittedNormText, normCurrent);
      if (deltaWeight < LIVE_DEFER_MIN_DELTA_WEIGHT && (now - lastEmitTimestamp) < LIVE_DEFER_MAX_HOLD_MS) {
        return;
      }
    }

    lastEmittedVersion = currentVersion;
    lastEmittedNormText = normCurrent;
    lastEmitTimestamp = now;
    
    // We delegate the actual translation invocation to overlay's existing method
    // but with bypassSchedule = false, so it triggers translation-trigger.js.
    // The reason is passed just conceptually for architecture, but updateCustomSubtitle
    // just treats it as a text update that needs fetching.
    if (ITL.overlay && typeof ITL.overlay.updateCustomSubtitle === 'function') {
      // Force it to not animate again since the cue already animated on entry,
      // but forceRerender = true ensures overlay schedules the translation without being blocked by unchanged check
      ITL.overlay.updateCustomSubtitle(currentText, true, false, false);
    }
  }

  function finalize() {
    if (hasFinalized) return;
    
    if (lastEmittedVersion !== currentVersion) {
      emit("FINAL");
    }
    
    hasFinalized = true;
    clearTimers();
  }

  function clearTimers() {
    if (naturalPauseTimer) {
      clearTimeout(naturalPauseTimer);
      naturalPauseTimer = null;
    }
    if (maxBuildTimer) {
      clearTimeout(maxBuildTimer);
      maxBuildTimer = null;
    }
  }

  function cleanup() {
    clearTimers();
    currentCueId = 0;
    currentVersion = 0;
    currentText = "";
    lastEmittedVersion = 0;
    lastEmittedNormText = "";
    lastEmitTimestamp = 0;
    rollingWindowActive = false;
    rollingDetectedAt = 0;
    hasFinalized = true;
    lastCueTime = 0;
  }

  function retranslateCurrentCue() {
    if (!currentText || lastEmittedVersion === 0) return;
    
    // Force overlay to re-process the current text with the newly updated targetLang,
    // bypassing the unchanged check, but preventing a new entrance animation.
    if (ITL.overlay && typeof ITL.overlay.updateCustomSubtitle === 'function') {
      ITL.overlay.updateCustomSubtitle(currentText, true, false, false);
    }
  }

  ITL.cueStabilizer = {
    process,
    finalize,
    cleanup,
    retranslateCurrentCue,
    computeMeaningfulDelta,
    isLiveStream,
    isLiveAntiBurstActive,
    getTimingProfile,
    get currentCueId() { return currentCueId; },
    get currentVersion() { return currentVersion; },
    get currentText() { return currentText; }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { 
      process, finalize, cleanup, retranslateCurrentCue,
      computeMeaningfulDelta, isLiveStream, isLiveAntiBurstActive, getTimingProfile,
      get currentState() { return { currentCueId, currentVersion, currentText, lastEmittedVersion, hasFinalized, rollingWindowActive }; }
    };
  }
})(window.ImmerseTL);
