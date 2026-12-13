// content/caption-source.js - YouTube caption DOM observer, fade-out handler, and lifecycle cleanup

window.ImmerseTL = window.ImmerseTL || {};

(function (ITL) {
  const CAPTION_HIDE_GRACE_MS = 500;
  const LIVE_HIDE_GRACE_MS = 1100;
  function getHideGraceMs() {
    const raw = ITL.settings && ITL.settings.minHoldTime;
    const holdMs = Number(raw);
    const isLive = Boolean(
      ITL.cueStabilizer && (
        (typeof ITL.cueStabilizer.isLiveStream === 'function' && ITL.cueStabilizer.isLiveStream()) ||
        (typeof ITL.cueStabilizer.isLiveAntiBurstActive === 'function' && ITL.cueStabilizer.isLiveAntiBurstActive())
      )
    );
    const baseGrace = isLive ? LIVE_HIDE_GRACE_MS : CAPTION_HIDE_GRACE_MS;
    return Number.isFinite(holdMs) && holdMs > baseGrace ? holdMs : baseGrace;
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
        const seg = visibleWindow.querySelector ? visibleWindow.querySelector('.ytp-caption-segment') : null;
        const segHasSize = Boolean(seg && seg.offsetWidth > 0 && seg.offsetHeight > 0);
        if (!segHasSize) return true;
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
        for (let i = childWindows.length - 1; i >= 0; i--) {
          if (preFilterFn(childWindows[i].textContent || '').trim()) {
            scopeNode = childWindows[i];
            break;
          }
        }
      }
    }

    let segments = Array.from(scopeNode.querySelectorAll('.ytp-caption-segment, .caption-visual-line'));
    if (segments.length === 0) {
      segments = Array.from(scopeNode.querySelectorAll('span'));
    }
    
    let lastWin = null;
    let lastWinHidden = false;
    const leafSegments = segments.filter(seg => {
      if (segments.some(other => other !== seg && seg.contains(other))) return false;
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

  function isExcludedCaptionNode(node) {
    if (!node || typeof node.closest !== 'function') return false;
    if (node.closest('ytd-reel-video-renderer:not([is-active])')) return true;
    const curPath = (typeof location !== 'undefined' && typeof location.pathname === 'string') ? location.pathname : '';
    if (curPath.startsWith('/watch') && node.closest('#inline-preview-player')) return true;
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
        clearDelayQueue();
        clearOverlayTimers();
        lastHeartbeatSyncedText = "";
        if (ITL.cueStabilizer && typeof ITL.cueStabilizer.cleanup === 'function') ITL.cueStabilizer.cleanup();
        if (ITL.translationTrigger && typeof ITL.translationTrigger.cancelPendingTranslation === 'function') ITL.translationTrigger.cancelPendingTranslation();
        if (ITL.overlay && typeof ITL.overlay.softHide === 'function') ITL.overlay.softHide();
      }
      return;
    } else if (wasAdShowing) {
      wasAdShowing = false;
      lastHeartbeatSyncedText = "";
    }

    // Free-Floating overlays live on <body>, so no ResizeObserver tracks Theater/Normal toggles: re-sync per-mode font size here
    if (ITL.settings && ITL.settings.isFreeFloating === true && ITL.overlay && typeof ITL.overlay.syncPlayerState === 'function') {
      ITL.overlay.syncPlayerState();
    }

    // Reset stale subtitle state when scrolling to a different YouTube Shorts reel
    try {
      const curPath = (typeof location !== 'undefined' && typeof location.pathname === 'string') ? location.pathname : '';
      if (curPath.startsWith('/shorts/')) {
        if (lastShortsPath && lastShortsPath !== curPath) {
          activePlayerElement = null;
          lastHeartbeatSyncedText = "";
          clearDelayQueue();
          clearOverlayTimers();
          if (ITL.cueStabilizer && typeof ITL.cueStabilizer.cleanup === 'function') ITL.cueStabilizer.cleanup();
          if (ITL.translationTrigger && typeof ITL.translationTrigger.cancelPendingTranslation === 'function') ITL.translationTrigger.cancelPendingTranslation();
          if (ITL.translator && typeof ITL.translator.resetContext === 'function') ITL.translator.resetContext();
          if (ITL.overlay && typeof ITL.overlay.softHide === 'function') ITL.overlay.softHide();
          if (ITL.channelProfile && typeof ITL.channelProfile.cleanup === 'function') ITL.channelProfile.cleanup();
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
      subtitleObservers = subtitleObservers.filter(({ obs, node }) => {
        if (!node.isConnected) {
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
        
        if (initialText && initialText.trim() && !isCaptionNodeHidden(targetNode)) {
          didProcessInitial = true;
          lastHeartbeatSyncedText = initialText;
          const ownerPlayer = resolvePlayerForNode(targetNode);
          if (ownerPlayer) activePlayerElement = ownerPlayer;
          if (ITL.cueStabilizer && typeof ITL.cueStabilizer.process === 'function') {
            ITL.cueStabilizer.process(initialText);
          } else if (ITL.overlay && typeof ITL.overlay.updateCustomSubtitle === 'function') {
            ITL.overlay.updateCustomSubtitle(initialText);
          }
        }

        let lastExtractedText = didProcessInitial ? initialText : "";

        const obs = new MutationObserver(() => {
          if (isContextInvalidated() || (ITL.settings && ITL.settings.isSubtitleOverlayEnabled === false) || ITL.isChannelMuted) return;
          const ownerForMut = resolvePlayerForNode(targetNode);
          if (isAdShowing(ownerForMut)) return;
          const isHidden = isCaptionNodeHidden(targetNode);
          let fullText = extractCaptionText(targetNode);

          if (fullText && fullText.trim() && !isHidden) {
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
              if (ITL.overlay.currentTextElement) {
                ITL.overlay.currentTextElement.style.opacity = '1';
              }
            }

            if (fullText !== lastExtractedText) {
              lastExtractedText = fullText;
              lastHeartbeatSyncedText = fullText;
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
            // When CC is disabled, empty, or temporarily hidden, start grace period
            if (lastExtractedText !== "") {
              if (ITL.overlay && !ITL.overlay.hideGraceTimeoutId) {
                const runHideGrace = () => {
                  if (ITL.overlay && typeof ITL.overlay.isHovered === 'function' && ITL.overlay.isHovered()) {
                    ITL.overlay.hideGraceTimeoutId = setTimeout(runHideGrace, 500);
                    return;
                  }
                  // Re-verify no active caption appeared before hiding
                  const currentTextCheck = extractCaptionText(targetNode);
                  const stillHidden = isCaptionNodeHidden(targetNode);
                  if (currentTextCheck && currentTextCheck.trim() && !stillHidden) {
                    ITL.overlay.hideGraceTimeoutId = null;
                    return;
                  }

                  lastExtractedText = "";
                  lastRawCaptionHint = "";
                  lastHeartbeatSyncedText = "";
                  clearDelayQueue();
                  if (ITL.overlay) ITL.overlay.hideGraceTimeoutId = null;
                  if (ITL.cueStabilizer && typeof ITL.cueStabilizer.finalize === 'function') {
                    ITL.cueStabilizer.finalize();
                  }
                  if (ITL.overlay && ITL.overlay.currentTextElement) {
                    ITL.overlay.currentTextElement.style.opacity = '0';
                    if (ITL.overlay.element && ITL.overlay.element.classList) {
                      ITL.overlay.element.classList.remove('itl-has-caption');
                    }
                    if (ITL.overlay.ghostTimeoutId) clearTimeout(ITL.overlay.ghostTimeoutId);
                    ITL.overlay.ghostTimeoutId = setTimeout(() => {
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
                ITL.overlay.hideGraceTimeoutId = setTimeout(runHideGrace, getHideGraceMs());
              }
            }
          }
        });

        obs.observe(targetNode, {
          childList: true,
          subtree: true,
          characterData: true,
          attributes: true,
          attributeFilter: ['style', 'class']
        });
        subtitleObservers.push({ obs, node: targetNode });
      }
      
      if (!isCaptionNodeHidden(targetNode)) {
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
          if (subEnabled && (overlayEmpty || overlayStale) && lastHeartbeatSyncedText !== fullText) {
            lastHeartbeatSyncedText = fullText;
            if (ITL.cueStabilizer && typeof ITL.cueStabilizer.process === 'function') {
              ITL.cueStabilizer.process(fullText);
            } else if (ITL.overlay && typeof ITL.overlay.updateCustomSubtitle === 'function') {
              ITL.overlay.updateCustomSubtitle(fullText, true, true, false);
            }
          }
        }
      }
    });

    // If no captions are currently active, fade out after 3 seconds
    if (ITL.overlay && ITL.overlay.currentTextElement) {
      if (!anyVisible) {
        if (!ITL.overlay.clearTimeoutId) {
          const runIdleFade = () => {
            if (ITL.overlay && typeof ITL.overlay.isHovered === 'function' && ITL.overlay.isHovered()) {
              ITL.overlay.clearTimeoutId = setTimeout(runIdleFade, 600);
              return;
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
                if (ITL.overlay) ITL.overlay.ghostTimeoutId = null;
              }, 400);
            }
            if (ITL.overlay) ITL.overlay.clearTimeoutId = null;
          };
          ITL.overlay.clearTimeoutId = setTimeout(runIdleFade, 3000);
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
        ITL.overlay.currentTextElement.style.opacity = '1';
      }
    }
  }

  function cleanup() {
    // Disconnect all observers to prevent memory leaks and ghosts
    if (subtitleObservers && subtitleObservers.length > 0) {
      subtitleObservers.forEach(({ obs }) => obs.disconnect());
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

    clearDelayQueue();
    isObserverHooked = false;
    wasAdShowing = false;
    lastRawCaptionHint = "";
    lastHeartbeatSyncedText = "";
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
        if (ownerPlayer) activePlayerElement = ownerPlayer;
        lastHeartbeatSyncedText = activeText;
        if (ITL.overlay && typeof ITL.overlay.updateCustomSubtitle === 'function') {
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
    isAdShowing: isAdShowing,
    enqueueDelayedEmit: enqueueDelayedEmit,
    clearDelayQueue: clearDelayQueue,
    getHideGraceMs: getHideGraceMs,
    getSubtitleDelayMs: getSubtitleDelayMs,
    get isHooked() { return isObserverHooked; },
    get observers() { return subtitleObservers; },
    get lastRawCaptionHint() { return lastRawCaptionHint; },
    get activePlayerElement() { return activePlayerElement; }
  };
})(window.ImmerseTL);
