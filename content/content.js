// content/content.js - Entry point & bootstrap for ImmerseTL content scripts

window.ImmerseTL = window.ImmerseTL || {};

(function (ITL) {

  function cleanupPage() {
    // 1. Disconnect observers & reset observing flags
    if (ITL.captionSource && typeof ITL.captionSource.cleanup === 'function') {
      ITL.captionSource.cleanup();
    }

    // 2. Discard pending cue stabilizer timers & state without emitting stale cues
    if (ITL.captionSource && typeof ITL.captionSource.clearDelayQueue === 'function') {
      ITL.captionSource.clearDelayQueue();
    }
    if (ITL.cueStabilizer && typeof ITL.cueStabilizer.cleanup === 'function') {
      ITL.cueStabilizer.cleanup();
    }
    if (ITL.voiceSync && typeof ITL.voiceSync.cleanup === 'function') {
      ITL.voiceSync.cleanup();
    }
    if (ITL.sessionTiming && typeof ITL.sessionTiming.reset === 'function') {
      ITL.sessionTiming.reset();
    }

    // 3. Clear translation debounce, queue & previous-video sliding context
    if (ITL.translationTrigger && typeof ITL.translationTrigger.cancelPendingTranslation === 'function') {
      ITL.translationTrigger.cancelPendingTranslation();
    }
    if (ITL.translator && typeof ITL.translator.resetContext === 'function') {
      ITL.translator.resetContext();
    }

    // 4. Stop ambient video glow sampler & clear subtitle overlay DOM
    if (ITL.ambientGlow && typeof ITL.ambientGlow.cleanup === 'function') {
      ITL.ambientGlow.cleanup();
    }
    if (ITL.overlay && typeof ITL.overlay.clear === 'function') {
      ITL.overlay.clear();
    }

    // 5. Clear history transcript & pending channel-profile retry
    if (ITL.history && typeof ITL.history.clear === 'function') {
      ITL.history.clear();
    }
    if (ITL.channelProfile && typeof ITL.channelProfile.cleanup === 'function') {
      ITL.channelProfile.cleanup();
    }
  }

  function initPage() {
    if (!chrome || !chrome.runtime || !chrome.runtime.id) return;
    if (ITL.overlay && typeof ITL.overlay.create === 'function') {
      ITL.overlay.create();
    }
    if (ITL.history && typeof ITL.history.ensureOverlay === 'function') {
      ITL.history.ensureOverlay();
    }
    if (ITL.captionSource && typeof ITL.captionSource.checkObserver === 'function') {
      ITL.captionSource.checkObserver();
    }
    if (ITL.captionSource && typeof ITL.captionSource.syncCurrentCaption === 'function') {
      ITL.captionSource.syncCurrentCaption();
    }
    if (ITL.ambientGlow && typeof ITL.ambientGlow.syncState === 'function') {
      ITL.ambientGlow.syncState();
    }
    if (ITL.channelProfile && typeof ITL.channelProfile.syncForCurrentChannel === 'function') {
      ITL.channelProfile.syncForCurrentChannel();
    }
    if (typeof ITL.syncYouTubeCaptionTrack === 'function') {
      ITL.syncYouTubeCaptionTrack();
    }
  }

  function ensureCaptionReady() {
    if (!chrome || !chrome.runtime || !chrome.runtime.id) return;
    if (ITL.overlay && typeof ITL.overlay.create === 'function') {
      ITL.overlay.create();
    }
    if (ITL.overlay && typeof ITL.overlay.updatePositioningMode === 'function') {
      ITL.overlay.updatePositioningMode();
    }
    if (ITL.captionSource && typeof ITL.captionSource.checkObserver === 'function') {
      ITL.captionSource.checkObserver();
    }
    if (ITL.captionSource && typeof ITL.captionSource.syncCurrentCaption === 'function') {
      ITL.captionSource.syncCurrentCaption();
    }
    if (ITL.channelProfile && typeof ITL.channelProfile.syncAutoGlossaryPacks === 'function') {
      ITL.channelProfile.syncAutoGlossaryPacks();
    }
    if (ITL.ambientGlow && typeof ITL.ambientGlow.syncState === 'function') {
      ITL.ambientGlow.syncState();
    }
    if (typeof ITL.syncYouTubeCaptionTrack === 'function' && (!ITL.overlay || !ITL.overlay.currentText)) {
      ITL.syncYouTubeCaptionTrack();
    }
  }

  let initPageTimerId = null;
  let readyRetryTimerId = null;
  let lastNavUrl = (typeof location !== 'undefined' && typeof location.href === 'string') ? location.href : '';

  function scheduleEnsureReady(delayMs) {
    if (readyRetryTimerId) clearTimeout(readyRetryTimerId);
    readyRetryTimerId = setTimeout(() => {
      readyRetryTimerId = null;
      ensureCaptionReady();
    }, delayMs);
  }

  // SPA Navigation Listener
  document.addEventListener('yt-navigate-finish', () => {
    const curUrl = (typeof location !== 'undefined' && typeof location.href === 'string') ? location.href : '';
    if (curUrl && curUrl === lastNavUrl) {
      // Initial page-load hydration fires yt-navigate-finish 1-2s after refresh on the same URL:
      // do NOT wipe the active overlay/observers; just ensure caption observer is ready.
      scheduleEnsureReady(300);
      return;
    }
    const prevUrl = lastNavUrl;
    lastNavUrl = curUrl;
    if (initPageTimerId) {
      clearTimeout(initPageTimerId);
      initPageTimerId = null;
    }
    if (readyRetryTimerId) {
      clearTimeout(readyRetryTimerId);
      readyRetryTimerId = null;
    }
    const isShortsToShorts = prevUrl.includes('/shorts/') && curUrl.includes('/shorts/');
    if (isShortsToShorts) {
      if (ITL.overlay && typeof ITL.overlay.updatePositioningMode === 'function') {
        ITL.overlay.updatePositioningMode();
      }
      if (ITL.captionSource && typeof ITL.captionSource.checkObserver === 'function') {
        ITL.captionSource.checkObserver();
      }
      if (ITL.ambientGlow && typeof ITL.ambientGlow.syncState === 'function') {
        ITL.ambientGlow.syncState();
      }
      initPageTimerId = setTimeout(() => {
        initPageTimerId = null;
        ensureCaptionReady();
        if (typeof ITL.syncYouTubeCaptionTrack === 'function') {
          ITL.syncYouTubeCaptionTrack();
        }
      }, 200);
      return;
    }
    pendingResumeTarget = null;
    resumeCheckTimers.forEach(id => clearTimeout(id));
    resumeCheckTimers = [];
    cleanupPage();
    initPageTimerId = setTimeout(() => {
      initPageTimerId = null;
      initPage();
    }, 1200);
  });

  // Clear pending caption/translation timers when user seeks on the YouTube timeline
  document.addEventListener('seeking', (e) => {
    if (!e || !e.target || e.target.tagName !== 'VIDEO') return;
    if (typeof e.target.closest === 'function') {
      if (!e.target.closest('#shorts-player') && e.target.closest('ytd-reel-video-renderer:not([is-active])')) return;
      const curPath = (typeof location !== 'undefined' && typeof location.pathname === 'string') ? location.pathname : '';
      const hasActiveMiniplayer = Boolean(typeof document.querySelector === 'function' && document.querySelector('ytd-miniplayer[active], .ytp-miniplayer-active'));
      if ((curPath.startsWith('/watch') || hasActiveMiniplayer) && e.target.closest('#inline-preview-player')) return;
    }
    const isAdActive = Boolean(
      (ITL.captionSource && typeof ITL.captionSource.isAdShowing === 'function' && ITL.captionSource.isAdShowing()) ||
      document.querySelector('#movie_player.ad-showing, #movie_player.ad-interrupting, .html5-video-player.ad-showing, .html5-video-player.ad-interrupting')
    );
    if (!isProgrammaticResumeSeek && pendingResumeTarget && !isAdActive) {
      pendingResumeTarget = null;
      resumeCheckTimers.forEach(id => clearTimeout(id));
      resumeCheckTimers = [];
    }
    if (ITL.captionSource && typeof ITL.captionSource.resetTrackingState === 'function') {
      ITL.captionSource.resetTrackingState();
    } else if (ITL.captionSource && typeof ITL.captionSource.clearDelayQueue === 'function') {
      ITL.captionSource.clearDelayQueue();
    }
    if (ITL.voiceSync && typeof ITL.voiceSync.cancelReveal === 'function') {
      ITL.voiceSync.cancelReveal();
    }
    if (ITL.cueStabilizer && typeof ITL.cueStabilizer.cleanup === 'function') {
      ITL.cueStabilizer.cleanup();
    }
    if (ITL.translationTrigger && typeof ITL.translationTrigger.cancelPendingTranslation === 'function') {
      ITL.translationTrigger.cancelPendingTranslation();
    }
    if (ITL.translator && typeof ITL.translator.resetContext === 'function') {
      ITL.translator.resetContext();
    }
    if (ITL.overlay && typeof ITL.overlay.softHide === 'function') {
      ITL.overlay.softHide();
    }
  }, true);

  // Fullscreen Management for Overlay & History Panel (always reparent History into fullscreenElement so it stays visible)
  document.addEventListener('fullscreenchange', () => {
    if (ITL.overlay && typeof ITL.overlay.updatePositioningMode === 'function') {
      ITL.overlay.updatePositioningMode();
    }
    if (ITL.overlay && typeof ITL.overlay.updateControlsAvoidance === 'function') {
      ITL.overlay.updateControlsAvoidance();
    }

    const history = (ITL.history && ITL.history.overlay) || document.getElementById('yt-smart-translate-history');
    if (history) {
      if (ITL.history && typeof ITL.history.updatePositioningMode === 'function') {
        ITL.history.updatePositioningMode();
      } else if (document.fullscreenElement) {
        document.fullscreenElement.appendChild(history);
      } else {
        document.body.appendChild(history);
      }
      if (ITL.history && typeof ITL.history.ensureInBounds === 'function') {
        ITL.history.ensureInBounds();
      }
    }
  });

  // Global Keyboard Shortcut: Alt + C (Quick toggle between ImmerseTL & Original YouTube CC)
  // Registered in CAPTURE phase (true) on window so YouTube's #movie_player cannot swallow it via stopPropagation()
  function isEditableTarget(e) {
    const rawTarget = (typeof e.composedPath === 'function' && e.composedPath()[0]) || e.target || (typeof document !== 'undefined' ? document.activeElement : null);
    if (!rawTarget) return false;
    const tag = rawTarget.tagName ? rawTarget.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (rawTarget.isContentEditable) return true;
    if (typeof rawTarget.getAttribute === 'function' && rawTarget.getAttribute('contenteditable') === 'true') return true;
    return false;
  }

  function handleShortcutKeydown(e) {
    if (!e || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (isEditableTarget(e)) return;

    const isKeyC = e.code === 'KeyC' || (typeof e.key === 'string' && e.key.toLowerCase() === 'c');
    if (isKeyC) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
      if (ITL.shortcuts && typeof ITL.shortcuts.toggleSubtitle === 'function') {
        ITL.shortcuts.toggleSubtitle();
      }
    }
  }

  const keyTarget = (typeof window !== 'undefined' && typeof window.addEventListener === 'function')
    ? window
    : document;
  if (keyTarget && typeof keyTarget.addEventListener === 'function') {
    keyTarget.addEventListener('keydown', handleShortcutKeydown, true);
  }

  // Keep player controls avoidance & dragged overlay/history bounds accurate when viewport resizes
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    let resizeRafId = null;
    const handleViewportResize = () => {
      resizeRafId = null;
      if (ITL.overlay && typeof ITL.overlay.updateControlsAvoidance === 'function') {
        ITL.overlay.updateControlsAvoidance();
      }
      if (ITL.overlay && typeof ITL.overlay.clampDragInBounds === 'function') {
        ITL.overlay.clampDragInBounds();
      }
      if (ITL.history && typeof ITL.history.ensureInBounds === 'function') {
        ITL.history.ensureInBounds();
      }
    };
    window.addEventListener('resize', () => {
      if (typeof requestAnimationFrame === 'function') {
        if (resizeRafId !== null) return;
        resizeRafId = requestAnimationFrame(handleViewportResize);
      } else {
        handleViewportResize();
      }
    });
  }

  // Preserve exact playback timestamp across manual page refreshes (beats stale &t= URL param)
  const RESUME_STORAGE_KEY = 'itl_refresh_resume_ts';
  let pendingResumeTarget = null;
  let resumeCheckTimers = [];
  let lastResumeSaveTs = 0;
  let isProgrammaticResumeSeek = false;

  function getCurrentWatchVideoId() {
    try {
      if (typeof location === 'undefined' || !location.pathname || !location.pathname.startsWith('/watch')) return '';
      return new URLSearchParams(location.search || '').get('v') || '';
    } catch (e) {
      return '';
    }
  }

  function isWatchLiveStream() {
    if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
      if (document.querySelector('#movie_player.ytp-live')) return true;
    }
    return Boolean(ITL.cueStabilizer && typeof ITL.cueStabilizer.isLiveStream === 'function' && ITL.cueStabilizer.isLiveStream());
  }

  function getMainWatchVideo() {
    if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return null;
    const v = document.querySelector('#movie_player video');
    if (v && (!v.closest || !v.closest('#inline-preview-player'))) return v;
    return null;
  }

  function saveCurrentWatchTimestamp(videoEl) {
    try {
      if (typeof sessionStorage === 'undefined') return;
      if (isWatchLiveStream()) return;
      if (typeof document !== 'undefined' && typeof document.querySelector === 'function' && document.querySelector('.html5-video-player.ad-showing, .html5-video-player.ad-interrupting')) {
        return;
      }
      const vid = getCurrentWatchVideoId();
      const vidEl = videoEl || getMainWatchVideo();
      if (!vid || !vidEl || (vidEl.closest && vidEl.closest('#inline-preview-player'))) return;
      if (!Number.isFinite(vidEl.duration) || vidEl.duration <= 0) return;
      const t = Math.floor(vidEl.currentTime || 0);
      if (t >= 5) {
        sessionStorage.setItem(RESUME_STORAGE_KEY, JSON.stringify({ videoId: vid, time: t, savedAt: Date.now() }));
      }
    } catch (e) {}
  }

  function loadPendingRefreshTarget() {
    try {
      if (typeof sessionStorage === 'undefined') return null;
      const raw = sessionStorage.getItem(RESUME_STORAGE_KEY);
      if (!raw) return null;
      const saved = JSON.parse(raw);
      const vid = getCurrentWatchVideoId();
      if (!saved || !vid || saved.videoId !== vid || (Date.now() - saved.savedAt) > 30000) {
        sessionStorage.removeItem(RESUME_STORAGE_KEY);
        return null;
      }
      sessionStorage.removeItem(RESUME_STORAGE_KEY);
      return saved;
    } catch (e) {
      return null;
    }
  }

  function applyPendingResume(videoEl) {
    if (!pendingResumeTarget || !videoEl) return;
    if (typeof document !== 'undefined' && document.querySelector && document.querySelector('.html5-video-player.ad-showing, .html5-video-player.ad-interrupting')) {
      return;
    }
    if (isWatchLiveStream() || (videoEl.closest && videoEl.closest('#inline-preview-player'))) {
      pendingResumeTarget = null;
      return;
    }
    const vid = getCurrentWatchVideoId();
    if (!vid || pendingResumeTarget.videoId !== vid) {
      pendingResumeTarget = null;
      return;
    }
    if (!Number.isFinite(videoEl.duration) || videoEl.duration <= 0) return;
    const targetTime = pendingResumeTarget.time;
    if (targetTime >= 5 && targetTime < videoEl.duration - 2 && Math.abs(videoEl.currentTime - targetTime) > 5) {
      isProgrammaticResumeSeek = true;
      videoEl.currentTime = targetTime;
      setTimeout(() => { isProgrammaticResumeSeek = false; }, 120);
    }
  }

  function scheduleResumeChecks(videoEl) {
    if (!pendingResumeTarget) return;
    applyPendingResume(videoEl);
    resumeCheckTimers.forEach(id => clearTimeout(id));
    resumeCheckTimers = [350, 900, 1600].map(ms => setTimeout(() => {
      const v = videoEl && videoEl.isConnected ? videoEl : getMainWatchVideo();
      applyPendingResume(v);
    }, ms));
    resumeCheckTimers.push(setTimeout(() => {
      if (typeof document !== 'undefined' && document.querySelector && document.querySelector('.html5-video-player.ad-showing, .html5-video-player.ad-interrupting')) {
        return;
      }
      pendingResumeTarget = null;
      resumeCheckTimers = [];
    }, 2200));
  }

  if (typeof module === 'undefined') {
    pendingResumeTarget = loadPendingRefreshTarget();
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('beforeunload', () => saveCurrentWatchTimestamp());
    window.addEventListener('pagehide', () => saveCurrentWatchTimestamp());
  }

  // Re-sync when YouTube finishes updating page data, video starts playing, or a restored tab becomes visible
  document.addEventListener('yt-page-data-updated', () => {
    scheduleEnsureReady(400);
  });

  document.addEventListener('timeupdate', (e) => {
    if (!e || !e.target || e.target.tagName !== 'VIDEO') return;
    if (e.target.closest && e.target.closest('#inline-preview-player')) return;
    if (pendingResumeTarget) return;
    const now = Date.now();
    if (now - lastResumeSaveTs >= 2000) {
      lastResumeSaveTs = now;
      saveCurrentWatchTimestamp(e.target);
    }
  }, true);

  document.addEventListener('playing', (e) => {
    if (!e || !e.target || e.target.tagName !== 'VIDEO') return;
    if (typeof e.target.closest === 'function') {
      if (e.target.closest('#inline-preview-player')) return;
      if (!e.target.closest('#shorts-player') && e.target.closest('ytd-reel-video-renderer:not([is-active])')) return;
    }
    if (pendingResumeTarget) {
      scheduleResumeChecks(e.target);
    }
    if (!ITL.captionSource || !ITL.captionSource.isHooked || !ITL.overlay || !ITL.overlay.element) {
      ensureCaptionReady();
    }
  }, true);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      scheduleEnsureReady(300);
    }
  });

  // Start periodic check loop & initial bootstrap (skip auto-timers when required in unit tests)
  if (typeof module === 'undefined') {
    if (ITL.captionSource && typeof ITL.captionSource.startObserverLoop === 'function') {
      ITL.captionSource.startObserverLoop();
    }

    setTimeout(initPage, 1500);
    setTimeout(ensureCaptionReady, 3000);
    setTimeout(ensureCaptionReady, 5000);
  }

  ITL.cleanupPage = cleanupPage;
  ITL.initPage = initPage;
  ITL.ensureCaptionReady = ensureCaptionReady;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { cleanupPage, initPage, ensureCaptionReady };
  }
})(window.ImmerseTL);
