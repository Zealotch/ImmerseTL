// content/caption-source.js - YouTube caption DOM observer, fade-out handler, and lifecycle cleanup

window.ImmerseTL = window.ImmerseTL || {};

(function (ITL) {
  const CAPTION_HIDE_GRACE_MS = 400;
  let subtitleObservers = [];
  let isObserverHooked = false;
  let observerIntervalId = null;
  let lastRawCaptionHint = "";

  function extractCaptionText(targetNode) {
    let segments = Array.from(targetNode.querySelectorAll('.ytp-caption-segment, .caption-visual-line'));
    if (segments.length === 0) {
      segments = Array.from(targetNode.querySelectorAll('span'));
    }
    
    const leafSegments = segments.filter(seg => {
      return !segments.some(other => other !== seg && seg.contains(other));
    });

    let raw = "";
    if (leafSegments.length > 0) {
      const parts = leafSegments.map(seg => seg.textContent).filter(t => t && t.trim() !== "");
      if (ITL.captionProcessor && typeof ITL.captionProcessor.joinCaptionSegments === 'function') {
        raw = ITL.captionProcessor.joinCaptionSegments(parts);
      } else {
        raw = parts.join(' ');
      }
    } else {
      raw = targetNode.textContent || "";
    }

    const unfilteredRaw = raw.trim();

    if (ITL.captionProcessor && typeof ITL.captionProcessor.filterAudioTags === 'function') {
      raw = ITL.captionProcessor.filterAudioTags(raw);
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

  function checkObserver() {
    if (isContextInvalidated()) {
      shutdownInvalidatedContext();
      return;
    }
    if (!document.querySelector('video')) return;

    // --- Orphaned Observer GC ---
    // YouTube sometimes replaces caption DOM nodes (ads, mid-roll, reconnect).
    // Old MutationObservers remain alive but observe detached (orphaned) nodes —
    // they waste memory and will never fire again. Clean them up here.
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
        isObserverHooked = false;
      }
    }

    const targetNodes = document.querySelectorAll('.ytp-caption-window-container, #ytp-caption-window-container, .caption-window');
    let anyVisible = false;
    
    targetNodes.forEach(targetNode => {
      if (!targetNode.dataset.isObservedByImmerseTL) {
        targetNode.dataset.isObservedByImmerseTL = "true";
        isObserverHooked = true;
        if (ITL.overlay && typeof ITL.overlay.updateVisibility === 'function') {
          ITL.overlay.updateVisibility();
        }
        
        let initialText = extractCaptionText(targetNode);
        
        if (initialText && initialText.trim()) {
          if (ITL.cueStabilizer && typeof ITL.cueStabilizer.process === 'function') {
            ITL.cueStabilizer.process(initialText);
          } else if (ITL.overlay && typeof ITL.overlay.updateCustomSubtitle === 'function') {
            ITL.overlay.updateCustomSubtitle(initialText);
          }
        }

        let lastExtractedText = initialText || "";

        const obs = new MutationObserver(() => {
          const compStyle = getComputedStyle(targetNode);
          const isContainerHidden = (targetNode.offsetWidth === 0 || targetNode.offsetHeight === 0 || compStyle.display === 'none' || compStyle.visibility === 'hidden' || compStyle.opacity === '0');

          const captionWindow = targetNode.querySelector('.ytp-caption-window') || (targetNode.classList.contains('ytp-caption-window') ? targetNode : null);
          const cwStyle = captionWindow ? getComputedStyle(captionWindow) : null;
          const isWindowHidden = cwStyle && (cwStyle.display === 'none' || cwStyle.visibility === 'hidden' || cwStyle.opacity === '0');
          
          const isHidden = isContainerHidden || isWindowHidden;
          let fullText = extractCaptionText(targetNode);

          if (fullText && fullText.trim() && !isHidden) {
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
              if (ITL.cueStabilizer && typeof ITL.cueStabilizer.process === 'function') {
                ITL.cueStabilizer.process(fullText);
              } else if (ITL.overlay && typeof ITL.overlay.updateCustomSubtitle === 'function') {
                ITL.overlay.updateCustomSubtitle(fullText);
              }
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
                  lastExtractedText = "";
                  lastRawCaptionHint = "";
                  if (ITL.overlay) ITL.overlay.hideGraceTimeoutId = null;
                  if (ITL.cueStabilizer && typeof ITL.cueStabilizer.finalize === 'function') {
                    ITL.cueStabilizer.finalize();
                  }
                  if (ITL.overlay && ITL.overlay.currentTextElement) {
                    ITL.overlay.currentTextElement.style.opacity = '0';
                    if (ITL.overlay.element && ITL.overlay.element.classList) {
                      ITL.overlay.element.classList.remove('itl-has-caption');
                    }
                    ITL.overlay.ghostTimeoutId = setTimeout(() => {
                      if (typeof ITL.overlay.clear === 'function') {
                        ITL.overlay.clear();
                      }
                      ITL.overlay.ghostTimeoutId = null;
                    }, 400);
                  } else if (ITL.overlay && typeof ITL.overlay.clear === 'function') {
                    ITL.overlay.clear();
                  }
                };
                ITL.overlay.hideGraceTimeoutId = setTimeout(runHideGrace, CAPTION_HIDE_GRACE_MS);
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
      
      const compStyle = getComputedStyle(targetNode);
      if (targetNode.offsetWidth > 0 && targetNode.offsetHeight > 0 && compStyle.display !== 'none' && compStyle.visibility !== 'hidden' && compStyle.opacity !== '0') {
        const captionWindow = targetNode.querySelector('.ytp-caption-window') || (targetNode.classList.contains('ytp-caption-window') ? targetNode : null);
        const cwStyle = captionWindow ? getComputedStyle(captionWindow) : null;
        const isHidden = cwStyle && (cwStyle.display === 'none' || cwStyle.visibility === 'hidden' || cwStyle.opacity === '0');
        
        let fullText = extractCaptionText(targetNode);
        
        if (fullText && fullText.trim() && !isHidden) {
          anyVisible = true;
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
              ITL.overlay.ghostTimeoutId = setTimeout(() => {
                if (ITL.overlay && typeof ITL.overlay.clear === 'function') {
                  ITL.overlay.clear();
                }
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

    isObserverHooked = false;
    lastRawCaptionHint = "";
    if (ITL.overlay && typeof ITL.overlay.updateVisibility === 'function') {
      ITL.overlay.updateVisibility();
    }
  }

  function startObserverLoop() {
    if (observerIntervalId) clearInterval(observerIntervalId);
    observerIntervalId = setInterval(checkObserver, 1000);
  }

  function syncCurrentCaption() {
    if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return false;
    const targetNodes = document.querySelectorAll('.ytp-caption-window-container, #ytp-caption-window-container, .caption-window');
    for (const targetNode of targetNodes) {
      const compStyle = typeof getComputedStyle === 'function' ? getComputedStyle(targetNode) : null;
      const isContainerHidden = (targetNode.offsetWidth === 0 || targetNode.offsetHeight === 0 ||
        (compStyle && (compStyle.display === 'none' || compStyle.visibility === 'hidden' || compStyle.opacity === '0')));
      if (isContainerHidden) continue;

      const captionWindow = targetNode.querySelector ? (targetNode.querySelector('.ytp-caption-window') || (targetNode.classList && targetNode.classList.contains('ytp-caption-window') ? targetNode : null)) : null;
      const cwStyle = (captionWindow && typeof getComputedStyle === 'function') ? getComputedStyle(captionWindow) : null;
      const isWindowHidden = cwStyle && (cwStyle.display === 'none' || cwStyle.visibility === 'hidden' || cwStyle.opacity === '0');
      if (isWindowHidden) continue;

      const activeText = extractCaptionText(targetNode);
      if (activeText && activeText.trim()) {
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
    get isHooked() { return isObserverHooked; },
    get observers() { return subtitleObservers; },
    get lastRawCaptionHint() { return lastRawCaptionHint; }
  };
})(window.ImmerseTL);
