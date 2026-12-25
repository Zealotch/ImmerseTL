// content/caption-source.js - YouTube caption DOM observer, fade-out handler, and lifecycle cleanup

window.ImmerseTL = window.ImmerseTL || {};

(function (ITL) {
  const CAPTION_HIDE_GRACE_MS = 500;
  const LIVE_HIDE_GRACE_MS = 1100;
  function getActiveVideoElement() {
    try {
      const curPath = (typeof location !== 'undefined' && typeof location.pathname === 'string') ? location.pathname : '';
      const isShorts = curPath.startsWith('/shorts/');
      const isUsableVideo = (v) => {
        if (!v || v.isConnected === false) return false;
        if (typeof v.closest === 'function' && v.closest('[hidden]')) return false;
        if (typeof v.offsetWidth === 'number' && v.offsetWidth === 0 && typeof v.offsetHeight === 'number' && v.offsetHeight === 0) return false;
        return true;
      };
      if (activePlayerElement && activePlayerElement.isConnected !== false && typeof activePlayerElement.querySelector === 'function') {
        const v = activePlayerElement.querySelector('video');
        if (isUsableVideo(v)) return v;
      }
      const hasActiveMiniplayer = Boolean(typeof document !== 'undefined' && typeof document.querySelector === 'function' && document.querySelector('ytd-miniplayer[active], .ytp-miniplayer-active'));
      if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
        const candidates = [];
        if (isShorts) candidates.push(document.querySelector('ytd-reel-video-renderer[is-active] video'));
        candidates.push(document.querySelector('ytd-miniplayer[active] video'));
        candidates.push(document.querySelector('.ytp-miniplayer-active video'));
        candidates.push(document.querySelector((curPath.startsWith('/watch') || hasActiveMiniplayer)
          ? '.html5-video-player.playing-mode:not(#inline-preview-player) video'
          : '.html5-video-player.playing-mode video'));
        candidates.push(document.querySelector('#movie_player video'));
        candidates.push(document.querySelector('video'));
        for (let i = 0; i < candidates.length; i++) {
          if (isUsableVideo(candidates[i])) return candidates[i];
        }
      }
    } catch (e) {}
    return null;
  }

  function isActiveVideoPaused() {
    const vid = getActiveVideoElement();
    if (!vid) return false;
    return Boolean(vid.paused === true && vid.ended !== true && (typeof vid.readyState !== 'number' || vid.readyState >= 2));
  }

  function isYouTubeCaptionsOff() {
    try {
      const curPath = (typeof location !== 'undefined' && typeof location.pathname === 'string') ? location.pathname : '';
      if (curPath.startsWith('/shorts/')) return false;
      const scope = (activePlayerElement && activePlayerElement.isConnected !== false && typeof activePlayerElement.querySelector === 'function')
        ? activePlayerElement
        : (typeof document !== 'undefined' ? document : null);
      if (!scope || typeof scope.querySelector !== 'function') return false;
      const btn = scope.querySelector('.ytp-subtitles-button');
      if (btn && typeof btn.getAttribute === 'function') {
        return btn.getAttribute('aria-pressed') === 'false';
      }
    } catch (e) {}
    return false;
  }

  function getActivePlaybackRate() {
    const vid = getActiveVideoElement();
    const rate = vid && typeof vid.playbackRate === 'number' && Number.isFinite(vid.playbackRate) ? vid.playbackRate : 1;
    if (rate < 0.75) return 0.75;
    if (rate > 2.0) return 2.0;
    return rate;
  }

  function getHideGraceMs(textHint) {
    const raw = ITL.settings && ITL.settings.minHoldTime;
    const isLive = Boolean(
      ITL.cueStabilizer && (
        (typeof ITL.cueStabilizer.isLiveStream === 'function' && ITL.cueStabilizer.isLiveStream()) ||
        (typeof ITL.cueStabilizer.isLiveAntiBurstActive === 'function' && ITL.cueStabilizer.isLiveAntiBurstActive())
      )
    );
    const rate = isLive ? 1 : getActivePlaybackRate();
    const baseGrace = isLive ? LIVE_HIDE_GRACE_MS : Math.max(250, Math.round(CAPTION_HIDE_GRACE_MS / rate));
    const sample = textHint || (ITL.overlay && ITL.overlay.currentText) || lastHeartbeatSyncedText || '';
    const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
    const isNative = Boolean(ITL.settings && ITL.settings.useNativeTranslation === true);
    let result = baseGrace;
    if (raw === 'auto') {
      const paceMs = (commonApi && typeof commonApi.computeReadingPaceHoldMs === 'function')
        ? commonApi.computeReadingPaceHoldMs(sample)
        : 1200;
      const scaledPace = Math.max(baseGrace, Math.round(paceMs / rate));
      result = scaledPace;
    } else {
      const holdMs = Number(raw);
      if (Number.isFinite(holdMs) && holdMs > baseGrace) {
        result = holdMs;
      } else if (isNative) {
        const rawPace = (commonApi && typeof commonApi.computeReadingPaceHoldMs === 'function')
          ? commonApi.computeReadingPaceHoldMs(sample)
          : 1200;
        const minNative = isLive ? 1250 : 950;
        const maxNative = isLive ? 2000 : 1800;
        const clampedNative = Math.max(minNative, Math.min(maxNative, rawPace));
        result = Math.max(baseGrace, Math.round(clampedNative / rate));
      }
    }
    if (ITL.voiceSync && typeof ITL.voiceSync.computeAdaptiveHoldMs === 'function') {
      return ITL.voiceSync.computeAdaptiveHoldMs({
        mode: isNative ? 'yt-instant' : 'extension',
        text: sample,
        baseGraceMs: result,
        minHoldTime: raw,
        isLive,
        playbackRate: rate
      });
    }
    return result;
  }
  function getSubtitleDelayMs() {
    const raw = ITL.settings && ITL.settings.subtitleDelayMs;
    const delay = Number(raw);
    return (delay === 250 || delay === 500 || delay === 1000) ? delay : 0;
  }
  const MAX_DELAY_QUEUE = 16;
  let captionDelayTimers = [];
  let subtitleObservers = [];
  let isObserverHooked = false;
  let observerIntervalId = null;
  let lastRawCaptionHint = "";
  let activePlayerElement = null;
  let lastShortsPath = "";
  let lastHeartbeatSyncedText = "";
  let lastEmptyOverlayRetryTs = 0;
  let wasAdShowing = false;

  function clearDelayQueue() {
    if (captionDelayTimers.length > 0) {
      for (const id of captionDelayTimers) clearTimeout(id);
      captionDelayTimers = [];
    }
  }

  function enqueueDelayedEmit(emitFn, delayMs) {
    if (delayMs <= 0) {
      clearDelayQueue();
      emitFn();
      return;
    }
    if (captionDelayTimers.length >= MAX_DELAY_QUEUE) {
      const oldest = captionDelayTimers.shift();
      if (oldest) clearTimeout(oldest);
    }
    const timerId = setTimeout(() => {
      const idx = captionDelayTimers.indexOf(timerId);
      if (idx !== -1) captionDelayTimers.splice(idx, 1);
      emitFn();
    }, delayMs);
    captionDelayTimers.push(timerId);
  }

  function isAdShowing(playerEl) {
    try {
      if (playerEl && playerEl.isConnected !== false && playerEl.classList) {
        return playerEl.classList.contains('ad-showing') || playerEl.classList.contains('ad-interrupting');
      }
      if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
        return Boolean(document.querySelector('.html5-video-player.ad-showing, .html5-video-player.ad-interrupting'));
      }
    } catch (e) {}
    return false;
  }

  function isSingleElHidden(el) {
    if (!el) return true;
    // Check YouTube's own inline style FIRST because styles.css forces opacity: 0.001 !important
    if (el.style && (el.style.display === 'none' || el.style.visibility === 'hidden' || el.style.opacity === '0')) {
      return true;
    }
    const st = typeof getComputedStyle === 'function' ? getComputedStyle(el) : null;
    return Boolean(st && (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0'));
  }

  function isCaptionNodeHidden(targetNode) {
    if (!targetNode) return true;
    if (isSingleElHidden(targetNode)) return true;

    const childWindows = targetNode.querySelectorAll
      ? Array.from(targetNode.querySelectorAll('.ytp-caption-window, .caption-window'))
      : [];
    const windows = childWindows.length > 0
      ? childWindows
      : ((targetNode.classList && (targetNode.classList.contains('ytp-caption-window') || targetNode.classList.contains('caption-window'))) ? [targetNode] : []);

    if (windows.length > 0) {
      // Container is visible if AT LEAST ONE .caption-window is visible (Livestreams / auto-translate can leave a hidden sibling window in DOM)
      const visibleWindow = windows.find(w => !isSingleElHidden(w));
      if (!visibleWindow) return true;

      const containerHasSize = targetNode.offsetWidth > 0 && targetNode.offsetHeight > 0;
      const anyWinHasSize = windows.some(w => !isSingleElHidden(w) && w.offsetWidth > 0 && w.offsetHeight > 0);
      if (!containerHasSize && !anyWinHasSize) {
        const anySegHasSize = windows.some(w => {
          if (isSingleElHidden(w) || typeof w.querySelector !== 'function') return false;
          const seg = w.querySelector('.ytp-caption-segment');
          return Boolean(seg && seg.offsetWidth > 0 && seg.offsetHeight > 0);
        });
        if (!anySegHasSize) return true;
      }
      return false;
    }

    // YouTube Inline Preview uses a 0px-height .ytp-caption-window-container wrapping an absolutely-positioned .caption-window.
    const containerHasSize = targetNode.offsetWidth > 0 && targetNode.offsetHeight > 0;
    if (!containerHasSize) {
      const seg = targetNode.querySelector ? targetNode.querySelector('.ytp-caption-segment') : null;
      const segHasSize = Boolean(seg && seg.offsetWidth > 0 && seg.offsetHeight > 0);
      if (!segHasSize) return true;
    }
    return false;
  }

  function resolvePlayerForNode(targetNode) {
    if (!targetNode || typeof targetNode.closest !== 'function') return null;
    return targetNode.closest('.html5-video-player, #shorts-player, #inline-preview-player, #movie_player');
  }

  function extractCaptionText(targetNode) {
    // If targetNode wraps multiple sibling .caption-window nodes (common during YouTube Live
    // rolling transitions where a fading old window overlaps the new active window), read ONLY
    // the latest visible non-empty caption window so old + new lines never merge into 3-4 lines.
    let scopeNode = targetNode;
    const preFilterFn = (ITL.captionProcessor && typeof ITL.captionProcessor.filterAudioTags === 'function')
      ? ITL.captionProcessor.filterAudioTags
      : (t => t);
    if (targetNode && typeof targetNode.querySelectorAll === 'function') {
      const childWindows = Array.from(targetNode.querySelectorAll('.ytp-caption-window, .caption-window'))
        .filter(w => !isSingleElHidden(w));
      if (childWindows.length > 1) {
        const hasVisibleSize = (w) => {
          if (w.offsetWidth > 0 && w.offsetHeight > 0) return true;
          if (typeof w.querySelector === 'function') {
            const seg = w.querySelector('.ytp-caption-segment');
            if (seg && seg.offsetWidth > 0 && seg.offsetHeight > 0) return true;
          }
          return false;
        };
        const sizedWindows = childWindows.filter(hasVisibleSize);
        const candidates = sizedWindows.length > 0 ? sizedWindows : childWindows;
        for (let i = candidates.length - 1; i >= 0; i--) {
          const cand = candidates[i];
          const segs = typeof cand.querySelectorAll === 'function'
            ? Array.from(cand.querySelectorAll('.ytp-caption-segment, .caption-visual-line'))
            : [];
          const hasValidText = segs.length > 0
            ? segs.some(s => preFilterFn(s.textContent || '').trim())
            : Boolean(preFilterFn(cand.textContent || '').trim());
          if (hasValidText) {
            scopeNode = cand;
            break;
          }
        }
      }
    }

    let segments = Array.from(scopeNode.querySelectorAll('.ytp-caption-segment, .caption-visual-line'));
    if (segments.length === 0) {
      segments = Array.from(scopeNode.querySelectorAll('span'));
    }
    
    let ancestorSet = null;
    if (segments.length > 1) {
      const hasParentLinks = segments.some(s => s && s.parentNode);
      if (hasParentLinks) {
        const segSet = new Set(segments);
        ancestorSet = new Set();
        for (let i = 0; i < segments.length; i++) {
          let p = segments[i].parentNode;
          while (p && p !== scopeNode) {
            if (segSet.has(p)) ancestorSet.add(p);
            p = p.parentNode;
          }
        }
      }
    }

    let lastWin = null;
    let lastWinHidden = false;
    const leafSegments = segments.filter(seg => {
      if (ancestorSet) {
        if (ancestorSet.has(seg)) return false;
      } else if (segments.length > 1 && segments.some(other => other !== seg && typeof seg.contains === 'function' && seg.contains(other))) {
        return false;
      }
      const parentWin = typeof seg.closest === 'function' ? seg.closest('.ytp-caption-window, .caption-window') : null;
      if (parentWin) {
        if (parentWin !== lastWin) {
          lastWin = parentWin;
          lastWinHidden = isSingleElHidden(parentWin);
        }
        if (lastWinHidden) return false;
      }
      return true;
    });

    let raw = "";
    let unfilteredRaw = "";
    if (leafSegments.length > 0) {
      const joinFn = (ITL.captionProcessor && typeof ITL.captionProcessor.joinCaptionSegments === 'function')
        ? ITL.captionProcessor.joinCaptionSegments
        : (arr => arr.join(' '));
      const rawParts = leafSegments
        .map(seg => (seg.textContent || ''))
        .filter(t => t && t.trim() !== "");
      unfilteredRaw = joinFn(rawParts).trim();
      const filterFn = (ITL.captionProcessor && typeof ITL.captionProcessor.filterAudioTags === 'function')
        ? ITL.captionProcessor.filterAudioTags
        : (t => t);
      const parts = rawParts
        .map(t => filterFn(t))
        .filter(t => t && t.trim() !== "");
      raw = joinFn(parts);
    } else {
      raw = preFilterFn(scopeNode.textContent || "");
      unfilteredRaw = (scopeNode.textContent || "").trim();
    }

    if (ITL.captionProcessor && typeof ITL.captionProcessor.cleanCaptionPunctuation === 'function') {
      raw = ITL.captionProcessor.cleanCaptionPunctuation(raw);
    }

    lastRawCaptionHint = (raw && raw.trim()) ? unfilteredRaw : "";
    return raw;
  }

  function setSegmentText(seg, nextText) {
    if (!seg) return;
    if (seg.childNodes && seg.childNodes.length === 1 && seg.firstChild && seg.firstChild.nodeType === 3) {
      if (seg.firstChild.nodeValue !== nextText) seg.firstChild.nodeValue = nextText;
    } else if (!seg.children || seg.children.length === 0) {
      if (seg.textContent !== nextText) seg.textContent = nextText;
    }
  }

  function restoreNativeCaptionGlossary(rootNode) {
    const scope = rootNode || (typeof document !== 'undefined' ? document : null);
    if (!scope || typeof scope.querySelectorAll !== 'function') return;
    const segments = Array.from(scope.querySelectorAll('.ytp-caption-segment'));
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (!seg || typeof seg.__itlPatchedFrom !== 'string') continue;
      if (seg.textContent === seg.__itlPatchedTo) {
        setSegmentText(seg, seg.__itlPatchedFrom);
      }
      delete seg.__itlPatchedFrom;
      delete seg.__itlPatchedTo;
    }
  }

  function applyNativeCaptionGlossary(scopeNode, forceReapply = false) {
    if (!scopeNode || typeof scopeNode.querySelectorAll !== 'function') return false;
    if (isContextInvalidated() || ITL.isChannelMuted) return false;
    if (!ITL.settings || ITL.settings.isSubtitleOverlayEnabled !== false) return false;
    if (ITL.settings.glossaryEnabled === false) {
      restoreNativeCaptionGlossary(scopeNode);
      return false;
    }
    const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
    if (!commonApi || typeof commonApi.applyGlossaryPostTranslate !== 'function') return false;

    const rawSegments = Array.from(scopeNode.querySelectorAll('.ytp-caption-segment'))
      .filter((seg) => seg && !isExcludedCaptionNode(seg) && (!seg.querySelector || !seg.querySelector('.ytp-caption-segment')));
    if (rawSegments.length === 0) return false;

    if (ITL.channelProfile && typeof ITL.channelProfile.observeCaptionForAutoPack === 'function') {
      const combinedRaw = rawSegments
        .map((seg) => (typeof seg.__itlPatchedTo === 'string' && seg.textContent === seg.__itlPatchedTo && typeof seg.__itlPatchedFrom === 'string') ? seg.__itlPatchedFrom : (seg.textContent || ''))
        .join(' ')
        .trim();
      if (combinedRaw) ITL.channelProfile.observeCaptionForAutoPack(combinedRaw, { silent: true });
    }

    const packOpts = typeof commonApi.resolveGlossaryPackOptions === 'function'
      ? commonApi.resolveGlossaryPackOptions(ITL.settings, ITL.autoDetectedPacks)
      : {
          includeWuwa: ITL.settings.wuwaGlossaryEnabled === true,
          includeGenshin: ITL.settings.genshinGlossaryEnabled === true,
          includeHsr: ITL.settings.hsrGlossaryEnabled === true,
          includeZzz: ITL.settings.zzzGlossaryEnabled === true,
          includeArknights: ITL.settings.arknightsGlossaryEnabled === true
        };
    const mergedGlossary = typeof commonApi.getMergedGlossaryEntries === 'function'
      ? commonApi.getMergedGlossaryEntries(ITL.settings.customGlossary, packOpts)
      : (ITL.settings.customGlossary || []);
    if (!Array.isArray(mergedGlossary) || mergedGlossary.length === 0) {
      if (forceReapply) restoreNativeCaptionGlossary(scopeNode);
      return false;
    }

    let patchedAny = false;
    for (let i = 0; i < rawSegments.length; i++) {
      const seg = rawSegments[i];
      const curText = seg.textContent || '';
      if (!curText.trim()) continue;
      const alreadyPatched = (typeof seg.__itlPatchedTo === 'string' && curText === seg.__itlPatchedTo);
      if (alreadyPatched && !forceReapply) continue;
      const baseText = (alreadyPatched && typeof seg.__itlPatchedFrom === 'string') ? seg.__itlPatchedFrom : curText;
      const nextText = commonApi.applyGlossaryPostTranslate(baseText, mergedGlossary, [], { pass: 'post' });
      if (nextText !== baseText) {
        seg.__itlPatchedFrom = baseText;
        seg.__itlPatchedTo = nextText;
        if (nextText !== curText) {
          setSegmentText(seg, nextText);
          patchedAny = true;
        }
      } else if (alreadyPatched) {
        setSegmentText(seg, baseText);
        delete seg.__itlPatchedFrom;
        delete seg.__itlPatchedTo;
        patchedAny = true;
      }
    }
    return patchedAny;
  }

  function syncNativeCaptionGlossary(forceReapply = true) {
    if (isContextInvalidated()) return false;
    if (ITL.isChannelMuted || !ITL.settings || ITL.settings.isSubtitleOverlayEnabled !== false || ITL.settings.glossaryEnabled === false) {
      restoreNativeCaptionGlossary();
      return false;
    }
    if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return false;
    const rawNodes = Array.from(document.querySelectorAll('.ytp-caption-window-container, #ytp-caption-window-container, .caption-window'))
      .filter((node) => !isExcludedCaptionNode(node));
    const targetNodes = rawNodes.filter((node) => !rawNodes.some((other) => other !== node && other.contains(node)));
    let patched = false;
    for (let i = 0; i < targetNodes.length; i++) {
      const targetNode = targetNodes[i];
      if (isCaptionNodeHidden(targetNode)) continue;
      const ownerPlayer = resolvePlayerForNode(targetNode);
      if (isAdShowing(ownerPlayer)) continue;
      if (applyNativeCaptionGlossary(targetNode, forceReapply)) patched = true;
    }
    return patched;
  }

  const hadInitialRuntimeId = (() => {
    try {
      return Boolean(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id);
    } catch (e) {
      return false;
    }
  })();

  function isContextInvalidated() {
    if (!hadInitialRuntimeId) return false;
    try {
      return !(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id);
    } catch (e) {
      return true;
    }
  }

  function shutdownInvalidatedContext() {
    if (observerIntervalId) {
      clearInterval(observerIntervalId);
      observerIntervalId = null;
    }
    cleanup();
    if (ITL.ambientGlow && typeof ITL.ambientGlow.cleanup === 'function') {
      ITL.ambientGlow.cleanup();
    }
    if (ITL.overlay && typeof ITL.overlay.clear === 'function') {
      ITL.overlay.clear();
    }
    if (ITL.history && typeof ITL.history.clear === 'function') {
      ITL.history.clear();
    }
  }

  function clearOverlayTimers() {
    if (!ITL.overlay) return;
    if (ITL.overlay.hideGraceTimeoutId) {
      clearTimeout(ITL.overlay.hideGraceTimeoutId);
      ITL.overlay.hideGraceTimeoutId = null;
    }
    if (ITL.overlay.clearTimeoutId) {
      clearTimeout(ITL.overlay.clearTimeoutId);
      ITL.overlay.clearTimeoutId = null;
    }
    if (ITL.overlay.ghostTimeoutId) {
      clearTimeout(ITL.overlay.ghostTimeoutId);
      ITL.overlay.ghostTimeoutId = null;
    }
  }

  function resetTrackingState(options) {
    const clearDelay = !options || options.clearDelay !== false;
    if (clearDelay) clearDelayQueue();
    clearOverlayTimers();
    lastRawCaptionHint = "";
    lastHeartbeatSyncedText = "";
    lastEmptyOverlayRetryTs = 0;
    for (let i = 0; i < subtitleObservers.length; i++) {
      if (typeof subtitleObservers[i].resetExtracted === 'function') {
        subtitleObservers[i].resetExtracted();
      }
    }
  }

  function isExcludedCaptionNode(node) {
    if (!node || typeof node.closest !== 'function') return false;
    if (!node.closest('#shorts-player') && node.closest('ytd-reel-video-renderer:not([is-active])')) return true;
    const curPath = (typeof location !== 'undefined' && typeof location.pathname === 'string') ? location.pathname : '';
    if (curPath.startsWith('/shorts/') && (node.closest('#movie_player') || node.closest('#inline-preview-player'))) return true;
    const hasActiveMiniplayer = Boolean(typeof document !== 'undefined' && typeof document.querySelector === 'function' && document.querySelector('ytd-miniplayer[active], .ytp-miniplayer-active'));
    if ((curPath.startsWith('/watch') || hasActiveMiniplayer) && node.closest('#inline-preview-player')) return true;
    return false;
  }

  function checkObserver() {
    if (isContextInvalidated()) {
      shutdownInvalidatedContext();
      return;
    }
    if (typeof document === 'undefined' || document.hidden || typeof document.querySelector !== 'function') return;
    if (!document.querySelector('video')) return;

    // Ad-Break Auto-Shield: pause subtitle translation & hide overlay during YouTube ads
    if (isAdShowing(activePlayerElement)) {
      if (!wasAdShowing) {
        wasAdShowing = true;
        resetTrackingState();
        if (ITL.voiceSync && typeof ITL.voiceSync.cancelReveal === 'function') ITL.voiceSync.cancelReveal();
        if (ITL.cueStabilizer && typeof ITL.cueStabilizer.cleanup === 'function') ITL.cueStabilizer.cleanup();
        if (ITL.translationTrigger && typeof ITL.translationTrigger.cancelPendingTranslation === 'function') ITL.translationTrigger.cancelPendingTranslation();
        if (ITL.overlay && typeof ITL.overlay.softHide === 'function') ITL.overlay.softHide();
      }
      return;
    } else if (wasAdShowing) {
      wasAdShowing = false;
      resetTrackingState();
      if (typeof ITL.syncYouTubeCaptionTrack === 'function') {
        ITL.syncYouTubeCaptionTrack();
      }
    }

    // Free-Floating overlays live on <body>, so no ResizeObserver tracks Theater/Normal toggles: re-sync per-mode font size here
    if (ITL.settings && ITL.settings.isFreeFloating === true && ITL.overlay && typeof ITL.overlay.syncPlayerState === 'function') {
      ITL.overlay.syncPlayerState();
    }

    // Reset stale subtitle state when scrolling to a different YouTube Shorts reel
    const curPathShorts = (() => {
      try {
        return typeof location !== 'undefined' && typeof location.pathname === 'string' && location.pathname.startsWith('/shorts/');
      } catch (e) {
        return false;
      }
    })();
    try {
      const curPath = (typeof location !== 'undefined' && typeof location.pathname === 'string') ? location.pathname : '';
      if (curPath.startsWith('/shorts/')) {
        if (activePlayerElement && (activePlayerElement.id === 'movie_player' || (activePlayerElement.id !== 'shorts-player' && typeof activePlayerElement.closest === 'function' && activePlayerElement.closest('ytd-reel-video-renderer:not([is-active])')))) {
          activePlayerElement = null;
        }
        if (lastShortsPath && lastShortsPath !== curPath) {
          activePlayerElement = null;
          resetTrackingState();
          if (ITL.voiceSync && typeof ITL.voiceSync.cleanup === 'function') ITL.voiceSync.cleanup();
          if (ITL.cueStabilizer && typeof ITL.cueStabilizer.cleanup === 'function') ITL.cueStabilizer.cleanup();
          if (ITL.translationTrigger && typeof ITL.translationTrigger.cancelPendingTranslation === 'function') ITL.translationTrigger.cancelPendingTranslation();
          if (ITL.translator && typeof ITL.translator.resetContext === 'function') ITL.translator.resetContext();
          if (ITL.overlay && typeof ITL.overlay.softHide === 'function') ITL.overlay.softHide();
          if (ITL.overlay && typeof ITL.overlay.updatePositioningMode === 'function') ITL.overlay.updatePositioningMode();
          if (ITL.history && typeof ITL.history.resetEntries === 'function') ITL.history.resetEntries();
          if (ITL.channelProfile && typeof ITL.channelProfile.cleanup === 'function') ITL.channelProfile.cleanup({ preserveMuteState: true });
          if (ITL.channelProfile && typeof ITL.channelProfile.syncForCurrentChannel === 'function') ITL.channelProfile.syncForCurrentChannel();
          if (ITL.channelProfile && typeof ITL.channelProfile.syncAutoGlossaryPacks === 'function') ITL.channelProfile.syncAutoGlossaryPacks();
          if (typeof ITL.syncYouTubeCaptionTrack === 'function') ITL.syncYouTubeCaptionTrack();
        }
        lastShortsPath = curPath;
      } else {
        lastShortsPath = '';
      }
    } catch (e) {}

    // --- Orphaned Observer GC ---
    // YouTube sometimes replaces caption DOM nodes (ads, mid-roll, reconnect).
    // Old MutationObservers remain alive but observe detached (orphaned) nodes —
    // they waste memory and will never fire again. Clean them up here.
    if (activePlayerElement && !activePlayerElement.isConnected) {
      activePlayerElement = null;
      clearOverlayTimers();
      if (ITL.overlay && typeof ITL.overlay.softHide === 'function') {
        ITL.overlay.softHide();
      }
    }

    if (subtitleObservers.length > 0) {
      subtitleObservers = subtitleObservers.filter(({ obs, node, cancelPending }) => {
        if (!node.isConnected || isExcludedCaptionNode(node)) {
          if (typeof cancelPending === 'function') cancelPending();
          obs.disconnect();
          // Also clear the dataset flag so the node can be re-observed if it
          // somehow re-enters the DOM (edge-case safety net).
          if (node.dataset) delete node.dataset.isObservedByImmerseTL;
          return false; // remove from array
        }
        return true; // keep connected observer
      });
      if (subtitleObservers.length === 0) {
        clearDelayQueue();
        isObserverHooked = false;
      }
    }

    const rawNodes = Array.from(document.querySelectorAll('.ytp-caption-window-container, #ytp-caption-window-container, .caption-window'))
      .filter(node => !isExcludedCaptionNode(node));
    // Deduplicate: skip child .caption-window if an ancestor container is already in the list
    const targetNodes = rawNodes.filter(node => !rawNodes.some(other => other !== node && other.contains(node)));
    let anyVisible = false;
    
    targetNodes.forEach(targetNode => {
      if (!targetNode.dataset.isObservedByImmerseTL) {
        targetNode.dataset.isObservedByImmerseTL = "true";
        isObserverHooked = true;
        if (ITL.overlay && typeof ITL.overlay.updateVisibility === 'function') {
          ITL.overlay.updateVisibility();
        }
        
        let initialText = extractCaptionText(targetNode);
        let didProcessInitial = false;
        
        const canProcessInitial = (!ITL.settings || ITL.settings.isSubtitleOverlayEnabled !== false) && !ITL.isChannelMuted;
        if (canProcessInitial && initialText && initialText.trim() && !isCaptionNodeHidden(targetNode)) {
          didProcessInitial = true;
          lastHeartbeatSyncedText = initialText;
          lastEmptyOverlayRetryTs = Date.now();
          const ownerPlayer = resolvePlayerForNode(targetNode);
          if (ownerPlayer) activePlayerElement = ownerPlayer;
          if (ITL.cueStabilizer && typeof ITL.cueStabilizer.process === 'function') {
            ITL.cueStabilizer.process(initialText);
          } else if (ITL.overlay && typeof ITL.overlay.updateCustomSubtitle === 'function') {
            ITL.overlay.updateCustomSubtitle(initialText);
          }
        }

        let lastExtractedText = didProcessInitial ? initialText : "";
        let pendingMutFlush = false;
        let pendingLayoutRafId = null;
        let pendingLayoutTimerId = null;
        let layoutRetryAttempted = false;
        let observerDisposed = false;
        const clearLayoutRetry = () => {
          if (pendingLayoutRafId !== null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(pendingLayoutRafId);
          }
          pendingLayoutRafId = null;
          if (pendingLayoutTimerId !== null) {
            clearTimeout(pendingLayoutTimerId);
            pendingLayoutTimerId = null;
          }
        };
        const resetExtracted = () => {
          lastExtractedText = "";
          layoutRetryAttempted = false;
          clearLayoutRetry();
        };
        const setExtracted = (t) => {
          lastExtractedText = t || "";
        };
        const cancelPendingMut = () => {
          observerDisposed = true;
          pendingMutFlush = false;
          layoutRetryAttempted = false;
          clearLayoutRetry();
        };

        const processMutationTick = () => {
          if (observerDisposed || !targetNode.isConnected) return;
          if (isContextInvalidated() || ITL.isChannelMuted) return;
          if (isExcludedCaptionNode(targetNode)) return;
          const ownerForMut = resolvePlayerForNode(targetNode);
          if (isAdShowing(ownerForMut)) return;
          const isHidden = isCaptionNodeHidden(targetNode);
          if (ITL.settings && ITL.settings.isSubtitleOverlayEnabled === false) {
            if (!isHidden) applyNativeCaptionGlossary(targetNode, false);
            return;
          }
          let fullText = extractCaptionText(targetNode);

          if (fullText && fullText.trim() && isHidden && !isSingleElHidden(targetNode) && !isYouTubeCaptionsOff()) {
            if (!layoutRetryAttempted && pendingLayoutRafId === null && pendingLayoutTimerId === null) {
              layoutRetryAttempted = true;
              const runLayoutRecheck = () => {
                pendingLayoutRafId = null;
                pendingLayoutTimerId = null;
                if (observerDisposed) return;
                processMutationTick();
              };
              if (typeof requestAnimationFrame === 'function') {
                pendingLayoutRafId = requestAnimationFrame(runLayoutRecheck);
              } else {
                pendingLayoutTimerId = setTimeout(runLayoutRecheck, 32);
              }
              return;
            }
          }

          if (fullText && fullText.trim() && !isHidden) {
            layoutRetryAttempted = false;
            clearLayoutRetry();
            if (ownerForMut) activePlayerElement = ownerForMut;
            if (ITL.overlay) {
              if (ITL.overlay.hideGraceTimeoutId) {
                clearTimeout(ITL.overlay.hideGraceTimeoutId);
                ITL.overlay.hideGraceTimeoutId = null;
              }
              if (ITL.overlay.clearTimeoutId) {
                clearTimeout(ITL.overlay.clearTimeoutId);
                ITL.overlay.clearTimeoutId = null;
              }
              if (ITL.overlay.ghostTimeoutId) {
                clearTimeout(ITL.overlay.ghostTimeoutId);
                ITL.overlay.ghostTimeoutId = null;
              }
              if (ITL.overlay.currentTextElement && ITL.overlay.currentTextElement.innerHTML) {
                ITL.overlay.currentTextElement.style.opacity = '1';
                if (ITL.overlay.element && ITL.overlay.element.classList && typeof ITL.overlay.element.classList.add === 'function') {
                  ITL.overlay.element.classList.add('itl-has-caption');
                }
              }
            }

            if (fullText !== lastExtractedText) {
              lastExtractedText = fullText;
              lastHeartbeatSyncedText = fullText;
              lastEmptyOverlayRetryTs = Date.now();
              const capturedText = fullText;
              const emitCaption = () => {
                if (isAdShowing(activePlayerElement)) return;
                if (ITL.cueStabilizer && typeof ITL.cueStabilizer.process === 'function') {
                  ITL.cueStabilizer.process(capturedText);
                } else if (ITL.overlay && typeof ITL.overlay.updateCustomSubtitle === 'function') {
                  ITL.overlay.updateCustomSubtitle(capturedText);
                }
              };
              const delayMs = getSubtitleDelayMs();
              enqueueDelayedEmit(emitCaption, delayMs);
            }
          } else {
            layoutRetryAttempted = false;
            clearLayoutRetry();
            // When CC is disabled, empty, or temporarily hidden, start grace period
            if (lastExtractedText !== "") {
              if (ITL.overlay && !ITL.overlay.hideGraceTimeoutId) {
                let inFlightDeferCount = 0;
                let voiceDeferCount = 0;
                const runHideGrace = () => {
                  if (observerDisposed || !targetNode.isConnected || isExcludedCaptionNode(targetNode)) {
                    if (ITL.overlay) ITL.overlay.hideGraceTimeoutId = null;
                    return;
                  }
                  const captionsOff = isYouTubeCaptionsOff();
                  if (captionsOff) {
                    clearDelayQueue();
                  }
                  if (!captionsOff && ((ITL.overlay && typeof ITL.overlay.isHovered === 'function' && ITL.overlay.isHovered()) || isActiveVideoPaused())) {
                    ITL.overlay.hideGraceTimeoutId = setTimeout(runHideGrace, 500);
                    return;
                  }
                  if (!captionsOff && captionDelayTimers.length > 0) {
                    ITL.overlay.hideGraceTimeoutId = setTimeout(runHideGrace, 250);
                    return;
                  }
                  const isNativeActive = Boolean(ITL.settings && ITL.settings.useNativeTranslation === true);
                  if (
                    !captionsOff &&
                    inFlightDeferCount < 2 &&
                    ITL.translationTrigger &&
                    ITL.translationTrigger.hasInFlight &&
                    ITL.overlay &&
                    ITL.overlay.currentTextElement &&
                    (!ITL.overlay.currentTextElement.innerHTML || isNativeActive)
                  ) {
                    inFlightDeferCount++;
                    ITL.overlay.hideGraceTimeoutId = setTimeout(runHideGrace, 300);
                    return;
                  }
                  if (
                    !captionsOff &&
                    !isActiveVideoPaused() &&
                    voiceDeferCount < 3 &&
                    ITL.voiceSync &&
                    typeof ITL.voiceSync.getRemainingVoiceMs === 'function'
                  ) {
                    const remVoiceMs = ITL.voiceSync.getRemainingVoiceMs(isNativeActive ? 'yt-instant' : 'extension', lastExtractedText);
                    if (remVoiceMs > 250) {
                      voiceDeferCount++;
                      ITL.overlay.hideGraceTimeoutId = setTimeout(runHideGrace, Math.min(remVoiceMs, 1200));
                      return;
                    }
                  }
                  // Re-verify no active caption appeared before hiding
                  const currentTextCheck = extractCaptionText(targetNode);
                  const stillHidden = isCaptionNodeHidden(targetNode);
                  if (currentTextCheck && currentTextCheck.trim() && !stillHidden) {
                    ITL.overlay.hideGraceTimeoutId = null;
                    const overlayIsEmpty = Boolean(ITL.overlay && ITL.overlay.currentTextElement && !ITL.overlay.currentTextElement.innerHTML);
                    if (currentTextCheck !== lastExtractedText || overlayIsEmpty) {
                      lastExtractedText = currentTextCheck;
                      lastHeartbeatSyncedText = currentTextCheck;
                      if (ITL.cueStabilizer && typeof ITL.cueStabilizer.process === 'function') {
                        ITL.cueStabilizer.process(currentTextCheck);
                      } else if (ITL.overlay && typeof ITL.overlay.updateCustomSubtitle === 'function') {
                        ITL.overlay.updateCustomSubtitle(currentTextCheck);
                      }
                    }
                    return;
                  }

                  lastExtractedText = "";
                  lastRawCaptionHint = "";
                  lastHeartbeatSyncedText = "";
                  if (ITL.overlay) ITL.overlay.hideGraceTimeoutId = null;
                  if (ITL.overlay && typeof ITL.overlay.cancelNativeCoalesce === 'function') {
                    ITL.overlay.cancelNativeCoalesce();
                  }
                  if (captionsOff || isNativeActive) {
                    if (ITL.cueStabilizer && typeof ITL.cueStabilizer.cleanup === 'function') {
                      ITL.cueStabilizer.cleanup();
                    }
                    if (captionsOff && ITL.translationTrigger && typeof ITL.translationTrigger.cancelPendingTranslation === 'function') {
                      ITL.translationTrigger.cancelPendingTranslation();
                    }
                  } else if (ITL.cueStabilizer && typeof ITL.cueStabilizer.finalize === 'function') {
                    ITL.cueStabilizer.finalize();
                  }
                  if (ITL.voiceSync && typeof ITL.voiceSync.cancelReveal === 'function') {
                    ITL.voiceSync.cancelReveal();
                  }
                  if (ITL.overlay && ITL.overlay.currentTextElement) {
                    ITL.overlay.currentTextElement.style.opacity = '0';
                    if (ITL.overlay.element && ITL.overlay.element.classList) {
                      ITL.overlay.element.classList.remove('itl-has-caption');
                    }
                    if (ITL.overlay.ghostTimeoutId) clearTimeout(ITL.overlay.ghostTimeoutId);
                    ITL.overlay.ghostTimeoutId = setTimeout(() => {
                      if (!ITL.overlay) return;
                      if (typeof ITL.overlay.softHide === 'function') {
                        ITL.overlay.softHide();
                      } else if (typeof ITL.overlay.clear === 'function') {
                        ITL.overlay.clear();
                      }
                      ITL.overlay.ghostTimeoutId = null;
                    }, 400);
                  } else if (ITL.overlay && typeof ITL.overlay.softHide === 'function') {
                    ITL.overlay.softHide();
                  } else if (ITL.overlay && typeof ITL.overlay.clear === 'function') {
                    ITL.overlay.clear();
                  }
                };
                const ccAlreadyOff = isYouTubeCaptionsOff();
                if (ccAlreadyOff) clearDelayQueue();
                ITL.overlay.hideGraceTimeoutId = setTimeout(runHideGrace, ccAlreadyOff ? 50 : (getHideGraceMs() + getSubtitleDelayMs()));
              }
            }
          }
        };

        const obs = new MutationObserver(() => {
          if (typeof queueMicrotask === 'function') {
            if (pendingMutFlush) return;
            pendingMutFlush = true;
            queueMicrotask(() => {
              pendingMutFlush = false;
              if (observerDisposed) return;
              processMutationTick();
            });
          } else {
            processMutationTick();
          }
        });

        obs.observe(targetNode, {
          childList: true,
          subtree: true,
          characterData: true,
          attributes: true,
          attributeFilter: ['style', 'class']
        });
        subtitleObservers.push({ obs, node: targetNode, cancelPending: cancelPendingMut, resetExtracted, setExtracted });
      }
      
      if (!isCaptionNodeHidden(targetNode)) {
        if (ITL.settings && ITL.settings.isSubtitleOverlayEnabled === false) {
          if (!ITL.isChannelMuted && !isAdShowing(resolvePlayerForNode(targetNode))) {
            applyNativeCaptionGlossary(targetNode, false);
          }
        } else {
        let fullText = extractCaptionText(targetNode);
        if (fullText && fullText.trim()) {
          const ownerPlayer = resolvePlayerForNode(targetNode);
          if (ownerPlayer) activePlayerElement = ownerPlayer;
          anyVisible = true;
          // Self-heal: if overlay is enabled & detached or empty while caption is visible, re-create & sync
          const subEnabled = (!ITL.settings || ITL.settings.isSubtitleOverlayEnabled !== false) && !ITL.isChannelMuted;
          const overlayDetached = Boolean(ITL.overlay && typeof ITL.overlay.create === 'function' && (!ITL.overlay.element || !ITL.overlay.element.isConnected));
          if (subEnabled && overlayDetached && ITL.overlay) {
            if (typeof ITL.overlay.create === 'function') ITL.overlay.create();
            if (typeof ITL.overlay.updateVisibility === 'function') ITL.overlay.updateVisibility();
            lastHeartbeatSyncedText = "";
          }
          const overlayEmpty = overlayDetached || Boolean(ITL.overlay && ITL.overlay.currentTextElement && (!ITL.overlay.currentTextElement.innerHTML || ITL.overlay.currentTextElement.style.opacity === '0'));
          const overlayStale = Boolean(ITL.overlay && typeof ITL.overlay.currentText === 'string' && ITL.overlay.currentText !== fullText);
          const nowHbTs = Date.now();
          const hasInFlight = Boolean(ITL.translationTrigger && ITL.translationTrigger.hasInFlight);
          const shouldRetryEmpty = Boolean(overlayEmpty && !hasInFlight && (nowHbTs - lastEmptyOverlayRetryTs) >= 2500);
          if (subEnabled && ((overlayEmpty || overlayStale) && lastHeartbeatSyncedText !== fullText || shouldRetryEmpty)) {
            lastHeartbeatSyncedText = fullText;
            for (let i = 0; i < subtitleObservers.length; i++) {
              if (subtitleObservers[i].node === targetNode && typeof subtitleObservers[i].setExtracted === 'function') {
                subtitleObservers[i].setExtracted(fullText);
              }
            }
            if (overlayEmpty) {
              lastEmptyOverlayRetryTs = nowHbTs;
              if (ITL.cueStabilizer && typeof ITL.cueStabilizer.seedAndEmit === 'function') {
                ITL.cueStabilizer.seedAndEmit(fullText);
              } else if (ITL.overlay && typeof ITL.overlay.updateCustomSubtitle === 'function') {
                ITL.overlay.updateCustomSubtitle(fullText, true, true, false);
              } else if (ITL.cueStabilizer && typeof ITL.cueStabilizer.process === 'function') {
                ITL.cueStabilizer.process(fullText);
              }
            } else if (ITL.cueStabilizer && typeof ITL.cueStabilizer.process === 'function') {
              ITL.cueStabilizer.process(fullText);
            } else if (ITL.overlay && typeof ITL.overlay.updateCustomSubtitle === 'function') {
              ITL.overlay.updateCustomSubtitle(fullText, true, true, false);
            }
          }
        }
        }
      }
    });

    if (curPathShorts && activePlayerElement && (activePlayerElement.id === 'movie_player' || (activePlayerElement.id !== 'shorts-player' && typeof activePlayerElement.closest === 'function' && activePlayerElement.closest('ytd-reel-video-renderer:not([is-active])')))) {
      activePlayerElement = null;
    }

    if (curPathShorts && !anyVisible && (!ITL.settings || ITL.settings.isSubtitleOverlayEnabled !== false) && !ITL.isChannelMuted) {
      if (ITL.voiceSync && typeof ITL.voiceSync.getCueAtCurrentTime === 'function') {
        const isNativeShorts = Boolean(ITL.settings && ITL.settings.useNativeTranslation === true);
        const shortsCue = ITL.voiceSync.getCueAtCurrentTime(isNativeShorts ? 'yt-instant' : 'extension');
        if (shortsCue && shortsCue.t && shortsCue.t.trim()) {
          anyVisible = true;
          const cueText = shortsCue.t.trim();
          const shortsOverlayEmpty = Boolean(ITL.overlay && ITL.overlay.currentTextElement && (!ITL.overlay.currentTextElement.innerHTML || ITL.overlay.currentTextElement.style.opacity === '0'));
          if (cueText !== lastHeartbeatSyncedText || shortsOverlayEmpty) {
            lastHeartbeatSyncedText = cueText;
            if (ITL.cueStabilizer && typeof ITL.cueStabilizer.process === 'function') {
              ITL.cueStabilizer.process(cueText);
            } else if (ITL.overlay && typeof ITL.overlay.updateCustomSubtitle === 'function') {
              ITL.overlay.updateCustomSubtitle(cueText, shortsOverlayEmpty, true, false);
            }
          }
        }
      }
    }

    // If no captions are currently active, fade out after 3 seconds
    if (ITL.overlay && ITL.overlay.currentTextElement) {
      if (!anyVisible) {
        const hasActiveContent = Boolean(ITL.overlay.currentTextElement.innerHTML || (ITL.overlay.element && ITL.overlay.element.classList && ITL.overlay.element.classList.contains('itl-has-caption')));
        const ccAlreadyOff = isYouTubeCaptionsOff();
        const hasPendingHideOrDelay = Boolean(ITL.overlay.hideGraceTimeoutId) || captionDelayTimers.length > 0;
        if (!ITL.overlay.clearTimeoutId && hasActiveContent && (ccAlreadyOff || !hasPendingHideOrDelay)) {
          const runIdleFade = () => {
            const captionsOff = isYouTubeCaptionsOff();
            if (captionsOff) {
              clearDelayQueue();
              if (ITL.cueStabilizer && typeof ITL.cueStabilizer.cleanup === 'function') {
                ITL.cueStabilizer.cleanup();
              }
              if (ITL.translationTrigger && typeof ITL.translationTrigger.cancelPendingTranslation === 'function') {
                ITL.translationTrigger.cancelPendingTranslation();
              }
            } else if ((ITL.overlay && ITL.overlay.hideGraceTimeoutId) || captionDelayTimers.length > 0) {
              if (ITL.overlay) ITL.overlay.clearTimeoutId = null;
              return;
            }
            if (!captionsOff && ((ITL.overlay && typeof ITL.overlay.isHovered === 'function' && ITL.overlay.isHovered()) || isActiveVideoPaused())) {
              ITL.overlay.clearTimeoutId = setTimeout(runIdleFade, 600);
              return;
            }
            if (ITL.voiceSync && typeof ITL.voiceSync.cancelReveal === 'function') {
              ITL.voiceSync.cancelReveal();
            }
            if (ITL.overlay && ITL.overlay.currentTextElement) {
              ITL.overlay.currentTextElement.style.opacity = '0';
              if (ITL.overlay.element && ITL.overlay.element.classList) {
                ITL.overlay.element.classList.remove('itl-has-caption');
              }
              // Actually clear the DOM after transition finishes to prevent ghost UI
              if (ITL.overlay.ghostTimeoutId) clearTimeout(ITL.overlay.ghostTimeoutId);
              ITL.overlay.ghostTimeoutId = setTimeout(() => {
                if (ITL.overlay && typeof ITL.overlay.softHide === 'function') {
                  ITL.overlay.softHide();
                } else if (ITL.overlay && typeof ITL.overlay.clear === 'function') {
                  ITL.overlay.clear();
                }
                lastHeartbeatSyncedText = "";
                for (let i = 0; i < subtitleObservers.length; i++) {
                  if (typeof subtitleObservers[i].resetExtracted === 'function') {
                    subtitleObservers[i].resetExtracted();
                  }
                }
                if (ITL.overlay) ITL.overlay.ghostTimeoutId = null;
              }, 400);
            }
            if (ITL.overlay) ITL.overlay.clearTimeoutId = null;
          };
          if (ccAlreadyOff) clearDelayQueue();
          const idleFadeMs = ccAlreadyOff ? 50 : Math.max(3000, getHideGraceMs() + getSubtitleDelayMs() + 500);
          ITL.overlay.clearTimeoutId = setTimeout(runIdleFade, idleFadeMs);
        }
      } else {
        if (ITL.overlay.clearTimeoutId) {
          clearTimeout(ITL.overlay.clearTimeoutId);
          ITL.overlay.clearTimeoutId = null;
        }
        if (ITL.overlay.ghostTimeoutId) {
          clearTimeout(ITL.overlay.ghostTimeoutId);
          ITL.overlay.ghostTimeoutId = null;
        }
        if (ITL.overlay.currentTextElement.innerHTML) {
          ITL.overlay.currentTextElement.style.opacity = '1';
          if (ITL.overlay.element && ITL.overlay.element.classList && typeof ITL.overlay.element.classList.add === 'function') {
            ITL.overlay.element.classList.add('itl-has-caption');
          }
        }
      }
    }
  }

  function cleanup() {
    // Disconnect all observers to prevent memory leaks and ghosts
    if (subtitleObservers && subtitleObservers.length > 0) {
      subtitleObservers.forEach(({ obs, cancelPending }) => {
        if (typeof cancelPending === 'function') cancelPending();
        obs.disconnect();
      });
      subtitleObservers = [];
    }

    if (ITL.overlay) {
      if (ITL.overlay.hideGraceTimeoutId) {
        clearTimeout(ITL.overlay.hideGraceTimeoutId);
        ITL.overlay.hideGraceTimeoutId = null;
      }
      if (ITL.overlay.clearTimeoutId) {
        clearTimeout(ITL.overlay.clearTimeoutId);
        ITL.overlay.clearTimeoutId = null;
      }
      if (ITL.overlay.ghostTimeoutId) {
        clearTimeout(ITL.overlay.ghostTimeoutId);
        ITL.overlay.ghostTimeoutId = null;
      }
    }

    // Reset observing flags on existing DOM nodes
    const targetNodes = document.querySelectorAll('.ytp-caption-window-container, #ytp-caption-window-container, .caption-window');
    targetNodes.forEach(node => {
      delete node.dataset.isObservedByImmerseTL;
    });

    restoreNativeCaptionGlossary();
    clearDelayQueue();
    isObserverHooked = false;
    wasAdShowing = false;
    lastRawCaptionHint = "";
    lastHeartbeatSyncedText = "";
    lastEmptyOverlayRetryTs = 0;
    activePlayerElement = null;
    if (ITL.overlay && typeof ITL.overlay.updateVisibility === 'function') {
      ITL.overlay.updateVisibility();
    }
  }

  function startObserverLoop() {
    if (observerIntervalId) clearInterval(observerIntervalId);
    observerIntervalId = setInterval(checkObserver, 1000);
  }

  function syncCurrentCaption() {
    if (isContextInvalidated() || (ITL.settings && ITL.settings.isSubtitleOverlayEnabled === false) || ITL.isChannelMuted) return false;
    if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return false;
    if (isAdShowing(activePlayerElement)) return false;
    const rawNodes = Array.from(document.querySelectorAll('.ytp-caption-window-container, #ytp-caption-window-container, .caption-window'))
      .filter(node => !isExcludedCaptionNode(node));
    const targetNodes = rawNodes.filter(node => !rawNodes.some(other => other !== node && other.contains(node)));
    for (const targetNode of targetNodes) {
      if (isCaptionNodeHidden(targetNode)) continue;

      const activeText = extractCaptionText(targetNode);
      if (activeText && activeText.trim()) {
        const ownerPlayer = resolvePlayerForNode(targetNode);
        if (isAdShowing(ownerPlayer)) continue;
        if (ownerPlayer) activePlayerElement = ownerPlayer;
        lastHeartbeatSyncedText = activeText;
        for (let i = 0; i < subtitleObservers.length; i++) {
          if (subtitleObservers[i].node === targetNode && typeof subtitleObservers[i].setExtracted === 'function') {
            subtitleObservers[i].setExtracted(activeText);
          }
        }
        if (ITL.cueStabilizer && typeof ITL.cueStabilizer.seedAndEmit === 'function') {
          ITL.cueStabilizer.seedAndEmit(activeText);
        } else if (ITL.overlay && typeof ITL.overlay.updateCustomSubtitle === 'function') {
          ITL.overlay.updateCustomSubtitle(activeText, true, true, false);
        }
        return true;
      }
    }
    return false;
  }

  ITL.captionSource = {
    checkObserver: checkObserver,
    cleanup: cleanup,
    startObserverLoop: startObserverLoop,
    syncCurrentCaption: syncCurrentCaption,
    syncNativeCaptionGlossary: syncNativeCaptionGlossary,
    restoreNativeCaptionGlossary: restoreNativeCaptionGlossary,
    isAdShowing: isAdShowing,
    enqueueDelayedEmit: enqueueDelayedEmit,
    clearDelayQueue: clearDelayQueue,
    resetTrackingState: resetTrackingState,
    isYouTubeCaptionsOff: isYouTubeCaptionsOff,
    getHideGraceMs: getHideGraceMs,
    getSubtitleDelayMs: getSubtitleDelayMs,
    isActiveVideoPaused: isActiveVideoPaused,
    getActivePlaybackRate: getActivePlaybackRate,
    getActiveVideoElement: getActiveVideoElement,
    extractCaptionText: extractCaptionText,
    get isHooked() { return isObserverHooked; },
    get observers() { return subtitleObservers; },
    get lastRawCaptionHint() { return lastRawCaptionHint; },
    get activePlayerElement() { return activePlayerElement; }
  };
})(window.ImmerseTL);
