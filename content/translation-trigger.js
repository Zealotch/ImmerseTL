// content/translation-trigger.js - Coordinates debounce and scheduling of translations

if (typeof window === 'undefined') {
  global.window = {};
}
window.ImmerseTL = window.ImmerseTL || {};

(function (ITL) {
  let debounceTimer = null;
  let maxWaitTimer = null;
  let liveOffsetDelayTimer = null;
  let currentRequestText = "";
  let currentRequestGeneration = 0;
  let currentDebounceGeneration = 0;
  let invalidationEpoch = 0;
  let lastDeliveredGeneration = 0;
  let activeEpochInFlight = 0;

  function clearPendingDebounce() {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    currentDebounceGeneration++;
  }

  function clearMaxWaitTimer() {
    if (maxWaitTimer) {
      clearTimeout(maxWaitTimer);
      maxWaitTimer = null;
    }
  }

  function cancelPendingTranslation() {
    clearPendingDebounce();
    clearMaxWaitTimer();
    if (liveOffsetDelayTimer) {
      clearTimeout(liveOffsetDelayTimer);
      liveOffsetDelayTimer = null;
    }
    invalidationEpoch++;
    activeEpochInFlight = 0;
    currentRequestGeneration++;
    currentRequestText = "";
    if (ITL.overlay && typeof ITL.overlay.stopPendingPulse === 'function') {
      ITL.overlay.stopPendingPulse();
    }
  }

  function invalidateCurrentRequest() {
    invalidationEpoch++;
    activeEpochInFlight = 0;
    currentRequestGeneration++;
    if (ITL.overlay && typeof ITL.overlay.stopPendingPulse === 'function') {
      ITL.overlay.stopPendingPulse();
    }
  }

  function computeAdaptiveDelay(text, baseDelay = 400) {
    const delay = Number(baseDelay) || 0;
    if (delay < 200) return delay;
    const mode = (ITL.settings && ITL.settings.translationQuality) || 'accurate';
    if (mode === 'fast') return Math.max(120, Math.round(delay * 0.65));
    const trimmed = (text || "").trim();
    if (!trimmed) return delay;
    const endsWithPunct = /[.!?。！？…♪]$/.test(trimmed);
    const words = trimmed.split(/\s+/).filter(Boolean).length;
    if (!endsWithPunct && trimmed.length <= 40 && words <= 8) {
      return mode === 'balanced' ? (delay + 100) : (delay + 180);
    }
    return delay;
  }

  function scheduleTranslation(params) {
    const { text, delay = 400, isLive = false, maxWaitMs = 1000, onResult, onError } = params;

    // Only cancel an unsent debounce timer — NEVER kill already-in-flight live requests
    // (killing in-flight requests on every rolling emit starves subtitles for 10-15s when
    // network latency > cue interval). Explicit cancel/invalidate bumps invalidationEpoch.
    clearPendingDebounce();

    if (!text || !text.trim()) {
      clearMaxWaitTimer();
      return;
    }

    currentRequestText = text;
    const debGen = currentDebounceGeneration;

    const runFetch = async () => {
      clearMaxWaitTimer();
      // Check if the debounce was superseded or explicitly cancelled
      if (debGen !== currentDebounceGeneration) {
        return;
      }

      // Debounce completed, capture current invalidation epoch & monotonic generation
      currentRequestGeneration++;
      const reqGen = currentRequestGeneration;
      const reqEpoch = invalidationEpoch;
      const activeTargetLang = (ITL.settings && ITL.settings.targetLang) ? ITL.settings.targetLang : params.targetLang;

      activeEpochInFlight++;
      try {
        let transData = null;
        if (ITL.translator && typeof ITL.translator.fetchTranslation === 'function') {
          transData = await ITL.translator.fetchTranslation(text, activeTargetLang, { useContext: true });
        }

        // Discard if explicitly invalidated (seek/nav/disable/lang-change) or if a NEWER request already delivered
        if (reqEpoch !== invalidationEpoch || reqGen <= lastDeliveredGeneration) {
          return;
        }

        if (!transData) {
          if (reqGen === currentRequestGeneration && onError) onError();
          return;
        }

        lastDeliveredGeneration = reqGen;
        if (onResult) onResult(transData);
      } catch (err) {
        if (reqEpoch === invalidationEpoch && reqGen === currentRequestGeneration && reqGen > lastDeliveredGeneration && onError) {
          onError(err);
        }
      } finally {
        if (reqEpoch === invalidationEpoch) {
          activeEpochInFlight = Math.max(0, activeEpochInFlight - 1);
        }
      }
    };

    const trimmedLive = isLive ? text.trim() : '';
    const liveEarlyFlush = isLive && /[.!?。！？]$/.test(trimmedLive);
    let effectiveDelay = liveEarlyFlush ? 0 : computeAdaptiveDelay(text, delay);
    if (isLive && ITL.sessionTiming && typeof ITL.sessionTiming.computeLiveTimingAdjustment === 'function') {
      const liveAdj = ITL.sessionTiming.computeLiveTimingAdjustment(effectiveDelay);
      effectiveDelay = liveAdj.effectiveDebounceMs;
      if (liveAdj.extraDelayMs > 0) {
        const origOnResult = onResult;
        onResult = (td) => {
          if (liveOffsetDelayTimer) clearTimeout(liveOffsetDelayTimer);
          liveOffsetDelayTimer = setTimeout(() => {
            liveOffsetDelayTimer = null;
            if (reqEpoch === invalidationEpoch && reqGen === lastDeliveredGeneration && origOnResult) {
              origOnResult(td);
            }
          }, liveAdj.extraDelayMs);
        };
      }
    }
    if (effectiveDelay <= 0) {
      clearMaxWaitTimer();
      if (typeof queueMicrotask === 'function') {
        queueMicrotask(runFetch);
      } else {
        Promise.resolve().then(runFetch);
      }
    } else {
      debounceTimer = setTimeout(runFetch, effectiveDelay);
      if (isLive && !maxWaitTimer && maxWaitMs > 0) {
        maxWaitTimer = setTimeout(() => {
          clearPendingDebounce();
          clearMaxWaitTimer();
          runFetch();
        }, maxWaitMs);
      }
    }
  }

  ITL.translationTrigger = {
    scheduleTranslation: scheduleTranslation,
    cancelPendingTranslation: cancelPendingTranslation,
    invalidateCurrentRequest: invalidateCurrentRequest,
    computeAdaptiveDelay: computeAdaptiveDelay,
    get currentRequestText() { return currentRequestText; },
    get currentRequestGeneration() { return currentRequestGeneration; },
    get hasInFlight() { return activeEpochInFlight > 0; }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { scheduleTranslation, cancelPendingTranslation, invalidateCurrentRequest, computeAdaptiveDelay };
  }
})(window.ImmerseTL);
