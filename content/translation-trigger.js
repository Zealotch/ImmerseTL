// content/translation-trigger.js - Coordinates debounce and scheduling of translations

if (typeof window === 'undefined') {
  global.window = {};
}
window.ImmerseTL = window.ImmerseTL || {};

(function (ITL) {
  let debounceTimer = null;
  let currentRequestText = "";
  let currentRequestGeneration = 0;
  let currentDebounceGeneration = 0;

  function cancelPendingTranslation() {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    currentDebounceGeneration++;
    currentRequestGeneration++;
    currentRequestText = "";
  }

  function invalidateCurrentRequest() {
    currentRequestGeneration++;
  }

  function computeAdaptiveDelay(text, baseDelay = 400) {
    const delay = Number(baseDelay) || 0;
    if (delay < 200) return delay;
    if (ITL.settings && ITL.settings.translationQuality === 'fast') return delay;
    const trimmed = (text || "").trim();
    if (!trimmed) return delay;
    const endsWithPunct = /[.!?。！？…♪]$/.test(trimmed);
    const words = trimmed.split(/\s+/).filter(Boolean).length;
    if (!endsWithPunct && trimmed.length <= 40 && words <= 8) {
      return delay + 160;
    }
    return delay;
  }

  function scheduleTranslation(params) {
    const { text, delay = 400, onResult, onError } = params;
    
    cancelPendingTranslation();
    
    if (!text || !text.trim()) return;

    currentRequestText = text;
    currentDebounceGeneration++;
    const debGen = currentDebounceGeneration;
    
    const runFetch = async () => {
      // Check if the debounce was superseded
      if (debGen !== currentDebounceGeneration) {
        return;
      }
      
      // Debounce completed, prepare actual network request
      currentRequestGeneration++;
      const reqGen = currentRequestGeneration;
      const activeTargetLang = (ITL.settings && ITL.settings.targetLang) ? ITL.settings.targetLang : params.targetLang;
      
      try {
        let transData = null;
        if (ITL.translator && typeof ITL.translator.fetchTranslation === 'function') {
          transData = await ITL.translator.fetchTranslation(text, activeTargetLang, { useContext: true });
        }
        
        // Check if the request identity changed while we were waiting for the network
        if (reqGen !== currentRequestGeneration) {
           return;
        }

        if (!transData) {
           if (onError) onError();
           return;
        }

        if (onResult) onResult(transData);
      } catch (err) {
        if (reqGen === currentRequestGeneration && onError) {
          onError(err);
        }
      }
    };

    const effectiveDelay = computeAdaptiveDelay(text, delay);
    debounceTimer = setTimeout(runFetch, Math.max(0, effectiveDelay));
  }

  ITL.translationTrigger = {
    scheduleTranslation: scheduleTranslation,
    cancelPendingTranslation: cancelPendingTranslation,
    invalidateCurrentRequest: invalidateCurrentRequest,
    computeAdaptiveDelay: computeAdaptiveDelay,
    get currentRequestText() { return currentRequestText; },
    get currentRequestGeneration() { return currentRequestGeneration; }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { scheduleTranslation, cancelPendingTranslation, computeAdaptiveDelay };
  }
})(window.ImmerseTL);
