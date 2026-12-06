// content/content.js - Entry point & bootstrap for ImmerseTL content scripts

window.ImmerseTL = window.ImmerseTL || {};

(function (ITL) {
  console.log("[ImmerseTL] Multi-module Content Script initialized.");

  function cleanupPage() {
    // 1. Disconnect observers & reset observing flags
    if (ITL.captionSource && typeof ITL.captionSource.cleanup === 'function') {
      ITL.captionSource.cleanup();
    }

    // 2. Discard pending cue stabilizer timers & state without emitting stale cues
    if (ITL.cueStabilizer && typeof ITL.cueStabilizer.cleanup === 'function') {
      ITL.cueStabilizer.cleanup();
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
  }

  function ensureCaptionReady() {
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
  }

  let initPageTimerId = null;
  let readyRetryTimerId = null;

  function scheduleEnsureReady(delayMs) {
    if (readyRetryTimerId) clearTimeout(readyRetryTimerId);
    readyRetryTimerId = setTimeout(() => {
      readyRetryTimerId = null;
      ensureCaptionReady();
    }, delayMs);
  }

  // SPA Navigation Listener
  document.addEventListener('yt-navigate-finish', () => {
    console.log("[ImmerseTL] SPA Navigation detected, cleaning up & re-initializing...");
    if (initPageTimerId) {
      clearTimeout(initPageTimerId);
      initPageTimerId = null;
    }
    cleanupPage();
    initPageTimerId = setTimeout(() => {
      initPageTimerId = null;
      initPage();
    }, 1200);
  });

  // Clear pending caption/translation timers when user seeks on the YouTube timeline
  document.addEventListener('seeking', (e) => {
    if (!e || !e.target || e.target.tagName !== 'VIDEO') return;
    if (ITL.cueStabilizer && typeof ITL.cueStabilizer.cleanup === 'function') {
      ITL.cueStabilizer.cleanup();
    }
    if (ITL.translationTrigger && typeof ITL.translationTrigger.cancelPendingTranslation === 'function') {
      ITL.translationTrigger.cancelPendingTranslation();
    }
    if (ITL.translator && typeof ITL.translator.resetContext === 'function') {
      ITL.translator.resetContext();
    }
  }, true);

  // Fullscreen Management for both Locked & Free-Floating Overlays
  document.addEventListener('fullscreenchange', () => {
    if (ITL.overlay && typeof ITL.overlay.updatePositioningMode === 'function') {
      ITL.overlay.updatePositioningMode();
    }
    if (ITL.overlay && typeof ITL.overlay.updateControlsAvoidance === 'function') {
      ITL.overlay.updateControlsAvoidance();
    }

    const isFree = ITL.settings ? (ITL.settings.isFreeFloating === true) : false;
    if (!isFree) return;

    const history = document.getElementById('yt-smart-translate-history');
    if (document.fullscreenElement) {
      if (history) document.fullscreenElement.appendChild(history);
    } else {
      if (history) document.body.appendChild(history);
    }
  });

  // Global Keyboard Shortcut: Alt + S (Quick toggle between ImmerseTL & Original YouTube CC)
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

    const isKeyS = e.code === 'KeyS' || (typeof e.key === 'string' && e.key.toLowerCase() === 's');
    if (isKeyS) {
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

  // Keep player controls avoidance offset accurate when viewport resizes
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', () => {
      if (ITL.overlay && typeof ITL.overlay.updateControlsAvoidance === 'function') {
        ITL.overlay.updateControlsAvoidance();
      }
    });
  }

  // Re-sync when YouTube finishes updating page data, video starts playing, or a restored tab becomes visible
  document.addEventListener('yt-page-data-updated', () => {
    scheduleEnsureReady(400);
  });

  document.addEventListener('playing', (e) => {
    if (!e || !e.target || e.target.tagName !== 'VIDEO') return;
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
