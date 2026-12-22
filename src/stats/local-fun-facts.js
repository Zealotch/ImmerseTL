(function (root) {
  'use strict';

  const STORAGE_KEY = 'itlLocalFunFacts';
  const EMPTY_STATS = Object.freeze({
    linesTranslated: 0,
    sentencesStitched: 0,
    loreRescued: 0
  });

  function createLocalStatsTracker(options = {}) {
    const storageGet = typeof options.storageGet === 'function' ? options.storageGet : null;
    const storageSet = typeof options.storageSet === 'function' ? options.storageSet : null;
    const flushIntervalMs = typeof options.flushIntervalMs === 'number' && options.flushIntervalMs > 0
      ? options.flushIntervalMs
      : 30000;

    let pending = { linesTranslated: 0, sentencesStitched: 0, loreRescued: 0 };

    function hasDelta() {
      return pending.linesTranslated > 0 || pending.sentencesStitched > 0 || pending.loreRescued > 0;
    }

    function increment(field, amount = 1) {
      if (!(field in pending)) return;
      const n = Number(amount);
      if (!Number.isFinite(n) || n <= 0) return;
      pending[field] += Math.round(n);
    }

    function getPending() {
      return { ...pending };
    }

    function flush() {
      if (!hasDelta()) return Promise.resolve(false);
      const delta = { ...pending };
      pending = { linesTranslated: 0, sentencesStitched: 0, loreRescued: 0 };
      if (!storageSet) return Promise.resolve(true);

      const writeMerged = (existing) => {
        const base = (existing && typeof existing === 'object') ? existing : EMPTY_STATS;
        const next = {
          linesTranslated: (Number(base.linesTranslated) || 0) + delta.linesTranslated,
          sentencesStitched: (Number(base.sentencesStitched) || 0) + delta.sentencesStitched,
          loreRescued: (Number(base.loreRescued) || 0) + delta.loreRescued
        };
        return storageSet({ [STORAGE_KEY]: next });
      };

      try {
        if (storageGet) {
          return Promise.resolve(storageGet(STORAGE_KEY)).then((res) => {
            const current = (res && res[STORAGE_KEY]) ? res[STORAGE_KEY] : res;
            writeMerged(current);
            return true;
          }).catch(() => false);
        }
        writeMerged(null);
        return Promise.resolve(true);
      } catch (e) {
        return Promise.resolve(false);
      }
    }

    function reset() {
      pending = { linesTranslated: 0, sentencesStitched: 0, loreRescued: 0 };
      if (storageSet) {
        try { storageSet({ [STORAGE_KEY]: { ...EMPTY_STATS } }); } catch (e) {}
      }
      return { ...EMPTY_STATS };
    }

    let timerId = null;
    if (options.autoFlush !== false) {
      timerId = setInterval(() => { flush(); }, flushIntervalMs);
      if (timerId && typeof timerId.unref === 'function') timerId.unref();
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('pagehide', () => { flush(); });
      }
      if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'hidden') flush();
        });
      }
    }

    function destroy() {
      if (timerId !== null) {
        clearInterval(timerId);
        timerId = null;
      }
    }

    return {
      increment,
      getPending,
      flush,
      reset,
      destroy
    };
  }

  const exported = {
    STORAGE_KEY,
    EMPTY_STATS,
    createLocalStatsTracker
  };

  if (typeof window !== 'undefined') {
    window.ImmerseTL_LocalStats = exported;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
