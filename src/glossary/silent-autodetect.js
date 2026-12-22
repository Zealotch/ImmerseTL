(function (root) {
  'use strict';

  function createSilentAutoDetector(options = {}) {
    const registry = Array.isArray(options.registry) ? options.registry : [];
    const maxLines = typeof options.maxLines === 'number' && options.maxLines > 0 ? options.maxLines : 15;
    const windowMs = typeof options.windowMs === 'number' && options.windowMs > 0 ? options.windowMs : 60000;

    let cueWindow = [];
    let dismissedPacks = new Set();
    let activeAutoPack = null;

    function pruneWindow(now) {
      const cutoff = now - windowMs;
      if (cueWindow.length > 0) {
        cueWindow = cueWindow.filter((c) => c.ts >= cutoff);
      }
      if (cueWindow.length > maxLines) {
        cueWindow = cueWindow.slice(cueWindow.length - maxLines);
      }
    }

    function observe(rawText, opts = {}) {
      if (opts && opts.hasManualOrTitlePack) {
        return { activated: false, packId: activeAutoPack };
      }
      const clean = typeof rawText === 'string' ? rawText.trim() : '';
      if (!clean) {
        return { activated: false, packId: activeAutoPack };
      }
      const now = typeof opts.now === 'number' ? opts.now : Date.now();
      cueWindow.push({ text: clean, lower: clean.toLowerCase(), ts: now });
      pruneWindow(now);

      if (activeAutoPack) {
        return { activated: false, packId: activeAutoPack };
      }

      for (let i = 0; i < registry.length; i++) {
        const pack = registry[i];
        if (!pack || !pack.id || !pack.autoDetectSignals) continue;
        if (dismissedPacks.has(pack.id)) continue;

        const superUnique = Array.isArray(pack.autoDetectSignals.superUnique) ? pack.autoDetectSignals.superUnique : [];
        const signals = Array.isArray(pack.autoDetectSignals.signals) ? pack.autoDetectSignals.signals : [];

        for (let s = 0; s < superUnique.length; s++) {
          const term = superUnique[s];
          if (!term) continue;
          if (clean.toLowerCase().includes(term.toLowerCase())) {
            activeAutoPack = pack.id;
            return { activated: true, packId: pack.id, source: 'subtitle-auto' };
          }
        }

        const matchedSignals = new Set();
        for (let c = 0; c < cueWindow.length; c++) {
          const cue = cueWindow[c];
          for (let j = 0; j < signals.length; j++) {
            const sig = signals[j];
            if (!sig) continue;
            if (cue.lower.includes(sig.toLowerCase())) {
              matchedSignals.add(sig.toLowerCase());
            }
          }
          if (matchedSignals.size >= 2) {
            activeAutoPack = pack.id;
            return { activated: true, packId: pack.id, source: 'subtitle-auto' };
          }
        }
      }

      return { activated: false, packId: null };
    }

    function dismiss(packId) {
      if (!packId) return;
      dismissedPacks.add(packId);
      if (activeAutoPack === packId) {
        activeAutoPack = null;
      }
    }

    function resetSession() {
      cueWindow = [];
      dismissedPacks.clear();
      activeAutoPack = null;
    }

    function getState() {
      return {
        activeAutoPack,
        dismissedPacks: Array.from(dismissedPacks)
      };
    }

    return {
      observe,
      dismiss,
      resetSession,
      getState
    };
  }

  const exported = {
    createSilentAutoDetector
  };

  if (typeof window !== 'undefined') {
    window.ImmerseTL_SilentAutoDetect = exported;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
