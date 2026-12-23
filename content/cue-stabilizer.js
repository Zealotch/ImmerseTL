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
  const LIVE_DEFER_MIN_DELTA_WEIGHT = 4;
  const LIVE_DEFER_MAX_HOLD_MS = 1050;
  const TERMINAL_PUNCT_RE = /[.!?。！？…]$/;
  const CJK_HANGUL_CHAR_RE = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF\u3400-\u4DBF\uAC00-\uD7AF]/;

  let rollingWindowActive = false;
  let rollingDetectedAt = 0;

  function isVisibleVideo(el) {
    if (!el || el.isConnected === false) return false;
    if (typeof el.closest === 'function' && el.closest('[hidden]')) return false;
    return (typeof el.offsetWidth !== 'number' || el.offsetWidth > 0);
  }

  function isShortsPath() {
    return typeof location !== 'undefined' && typeof location.pathname === 'string' && location.pathname.startsWith('/shorts/');
  }

  function isLiveDomStream() {
    try {
      const ownerPlayer = ITL.captionSource && ITL.captionSource.activePlayerElement;
      const hasOwner = Boolean(ownerPlayer && ownerPlayer.isConnected !== false && (typeof ownerPlayer.offsetWidth !== 'number' || ownerPlayer.offsetWidth > 0));
      if (hasOwner) {
        if (ownerPlayer.classList && ownerPlayer.classList.contains('ytp-live')) return true;
        if (typeof ownerPlayer.querySelector === 'function') {
          const liveBadge = ownerPlayer.querySelector('.ytp-live-badge[disabled]');
          if (liveBadge && (liveBadge.offsetWidth > 0 || liveBadge.offsetHeight > 0)) return true;
          const ownerVid = ownerPlayer.querySelector('video');
          if (ownerVid && ownerVid.readyState >= 1 && ownerVid.duration === Infinity) return true;
        }
        return false;
      }
      if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
        const activeShortsPlayer = isShortsPath() ? document.querySelector('ytd-reel-video-renderer[is-active] .html5-video-player') : null;
        const activeMiniPlayer = document.querySelector('ytd-miniplayer[active] .html5-video-player, .ytp-miniplayer-active');
        const mainPlayer = document.querySelector('#movie_player');
        const scopedPlayer = (activeShortsPlayer && isVisibleVideo(activeShortsPlayer))
          ? activeShortsPlayer
          : ((activeMiniPlayer && isVisibleVideo(activeMiniPlayer)) ? activeMiniPlayer : (mainPlayer && isVisibleVideo(mainPlayer) ? mainPlayer : null));
        if (scopedPlayer) {
          if (scopedPlayer.classList && scopedPlayer.classList.contains('ytp-live')) return true;
          const liveBadge = scopedPlayer.querySelector('.ytp-live-badge[disabled]');
          if (liveBadge && (liveBadge.offsetWidth > 0 || liveBadge.offsetHeight > 0)) return true;
          const vid = scopedPlayer.querySelector('video');
          if (vid && vid.readyState >= 1 && vid.duration === Infinity) return true;
          return false;
        }
        const vid = (isShortsPath() && document.querySelector('ytd-reel-video-renderer[is-active] video'))
          || document.querySelector('.html5-video-player.playing-mode:not(#inline-preview-player) video')
          || document.querySelector('#movie_player video')
          || document.querySelector('video');
        if (vid && isVisibleVideo(vid) && vid.readyState >= 1 && vid.duration === Infinity) return true;
      }
    } catch (e) {}
    return false;
  }

  function getActivePlaybackRate() {
    try {
      if (ITL.captionSource && typeof ITL.captionSource.getActivePlaybackRate === 'function') {
        return ITL.captionSource.getActivePlaybackRate();
      }
      if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
        const vid = (isShortsPath() && document.querySelector('ytd-reel-video-renderer[is-active] video'))
          || document.querySelector('ytd-miniplayer[active] video')
          || document.querySelector('.html5-video-player.playing-mode:not(#inline-preview-player) video')
          || document.querySelector('#movie_player video')
          || document.querySelector('video');
        const rate = vid && typeof vid.playbackRate === 'number' && Number.isFinite(vid.playbackRate) ? vid.playbackRate : 1;
        return Math.max(0.75, Math.min(2.0, rate));
      }
    } catch (e) {}
    return 1;
  }

  function isRollingCaptionActive() {
    return Boolean(rollingWindowActive && (Date.now() - rollingDetectedAt < LIVE_ROLLING_TTL_MS));
  }

  function isLiveStream() {
    return isLiveDomStream();
  }

  function isLiveAntiBurstActive() {
    const mode = ITL.settings && ITL.settings.translationQuality;
    if (mode === 'fast') return false;
    return isLiveStream() || isRollingCaptionActive();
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

  function scaleForPlaybackRate(profile, rate) {
    if (!rate || Math.abs(rate - 1) < 0.05) return profile;
    return {
      naturalPause: Math.max(60, Math.round(profile.naturalPause / rate)),
      maxBuild: Math.max(160, Math.round(profile.maxBuild / rate)),
      fastPunct: Math.max(25, Math.round(profile.fastPunct / rate)),
      liveCoalescing: profile.liveCoalescing
    };
  }

  function getTimingProfile() {
    const mode = ITL.settings && ITL.settings.translationQuality;
    const live = isLiveAntiBurstActive();
    const rate = live ? 1 : getActivePlaybackRate();
    if (mode === 'fast') {
      return scaleForPlaybackRate({ naturalPause: 90, maxBuild: 260, fastPunct: 30, liveCoalescing: false }, rate);
    }
    if (mode === 'balanced') {
      if (live) {
        return { naturalPause: 340, maxBuild: 720, fastPunct: 90, liveCoalescing: true };
      }
      return scaleForPlaybackRate({ naturalPause: 220, maxBuild: 450, fastPunct: 70, liveCoalescing: false }, rate);
    }
    if (live) {
      return { naturalPause: 480, maxBuild: 950, fastPunct: 120, liveCoalescing: true };
    }
    return scaleForPlaybackRate({ naturalPause: NATURAL_PAUSE_MS, maxBuild: MAX_BUILD_WAIT_MS, fastPunct: FAST_PUNCTUATION_MS, liveCoalescing: false }, rate);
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
    if (ITL.captionProcessor && typeof ITL.captionProcessor.sanitizeSpeakerMarkers === 'function') {
      rawText = ITL.captionProcessor.sanitizeSpeakerMarkers(rawText);
      if (!rawText || !rawText.trim()) return;
    }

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
      hasFinalized = true;
      clearTimers();
    }

    if (ITL.settings && ITL.settings.useNativeTranslation === true) {
      clearTimers();
      if (isNewCue) {
        currentCueId++;
        currentVersion = 1;
      } else if (rawText !== currentText) {
        currentVersion++;
      }
      currentText = rawText;
      lastEmittedVersion = currentVersion;
      lastEmittedNormText = rawText.trim().replace(/\s+/g, ' ');
      lastEmitTimestamp = now;
      hasFinalized = false;
      lastCueTime = now;
      if (ITL.overlay && typeof ITL.overlay.updateCustomSubtitle === 'function') {
        ITL.overlay.updateCustomSubtitle(rawText, false, isNewCue, false);
      }
      return;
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
    const trimmed = (currentText || '').trim();
    const hasCjk = CJK_HANGUL_CHAR_RE.test(trimmed);
    const reachedIdealLen = hasCjk ? trimmed.length >= 45 : trimmed.length >= 78;
    const delay = (TERMINAL_PUNCT_RE.test(trimmed) || reachedIdealLen)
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

    const rawNorm = (currentText || '')
      .split(/\r?\n/)
      .map(l => l.replace(/[ \t\u3000]+/g, ' ').trim())
      .filter(Boolean)
      .join('\n');
    const normCurrent = (ITL.captionProcessor && typeof ITL.captionProcessor.dedupeRollingPhraseOverlap === 'function')
      ? ITL.captionProcessor.dedupeRollingPhraseOverlap(rawNorm)
      : rawNorm;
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
      ITL.overlay.updateCustomSubtitle(normCurrent, true, false, false, { fromStabilizer: true, reason });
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
    if (!currentText || lastEmittedVersion === 0) return false;
    
    // Force overlay to re-process the current text with the newly updated targetLang,
    // bypassing the unchanged check, but preventing a new entrance animation.
    if (ITL.overlay && typeof ITL.overlay.updateCustomSubtitle === 'function') {
      ITL.overlay.updateCustomSubtitle(currentText, true, false, false);
      return true;
    }
    return false;
  }

  function seedAndEmit(rawText) {
    if (!rawText || !rawText.trim()) return;
    if (ITL.captionProcessor && typeof ITL.captionProcessor.sanitizeSpeakerMarkers === 'function') {
      rawText = ITL.captionProcessor.sanitizeSpeakerMarkers(rawText);
      if (!rawText || !rawText.trim()) return;
    }
    const normText = rawText.split(/\r?\n/).map(l => l.replace(/[ \t\u3000]+/g, ' ').trim()).filter(Boolean).join('\n');
    clearTimers();
    currentCueId++;
    currentVersion = 1;
    currentText = rawText;
    lastEmittedVersion = 1;
    lastEmittedNormText = normText;
    lastEmitTimestamp = Date.now();
    hasFinalized = false;
    lastCueTime = lastEmitTimestamp;
    if (ITL.overlay && typeof ITL.overlay.updateCustomSubtitle === 'function') {
      ITL.overlay.updateCustomSubtitle(rawText, true, true, false);
    }
  }

  ITL.cueStabilizer = {
    process,
    finalize,
    cleanup,
    seedAndEmit,
    retranslateCurrentCue,
    computeMeaningfulDelta,
    isLiveStream,
    isRollingCaptionActive,
    isLiveAntiBurstActive,
    getTimingProfile,
    get currentCueId() { return currentCueId; },
    get currentVersion() { return currentVersion; },
    get currentText() { return currentText; }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { 
      process, finalize, cleanup, seedAndEmit, retranslateCurrentCue,
      computeMeaningfulDelta, isLiveStream, isRollingCaptionActive, isLiveAntiBurstActive, getTimingProfile,
      get currentState() { return { currentCueId, currentVersion, currentText, lastEmittedVersion, hasFinalized, rollingWindowActive }; }
    };
  }
})(window.ImmerseTL);
