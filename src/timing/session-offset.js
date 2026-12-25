(function (root) {
  'use strict';

  const STEP_MS = 250;
  const MIN_OFFSET_MS = -5000;
  const MAX_OFFSET_MS = 5000;

  function clampOffset(ms) {
    const num = Number(ms);
    if (!Number.isFinite(num)) return 0;
    const rounded = Math.round(num);
    if (rounded < MIN_OFFSET_MS) return MIN_OFFSET_MS;
    if (rounded > MAX_OFFSET_MS) return MAX_OFFSET_MS;
    return rounded;
  }

  function formatOffset(ms) {
    const val = clampOffset(ms);
    const sec = (val / 1000).toFixed(2);
    if (val > 0) return `+${sec}s`;
    if (val < 0) return `${sec}s`;
    return '0.00s';
  }

  function isEditableTarget(el) {
    if (!el) return false;
    const tag = (typeof el.tagName === 'string') ? el.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (el.isContentEditable === true) return true;
    if (typeof el.getAttribute === 'function') {
      const ce = el.getAttribute('contenteditable');
      if (ce === '' || ce === 'true') return true;
    }
    if (typeof el.closest === 'function') {
      try {
        if (el.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]')) {
          return true;
        }
      } catch (e) {}
    }
    return false;
  }

  function createSessionTimingController() {
    let offsetMs = 0;

    function getOffsetMs() {
      return offsetMs;
    }

    function setOffsetMs(ms) {
      offsetMs = clampOffset(ms);
      return offsetMs;
    }

    function step(deltaMs = STEP_MS) {
      offsetMs = clampOffset(offsetMs + Number(deltaMs || 0));
      return offsetMs;
    }

    function reset() {
      offsetMs = 0;
      return offsetMs;
    }

    function applyVodTimeMs(rawVideoTimeMs) {
      const base = Number(rawVideoTimeMs);
      if (!Number.isFinite(base)) return 0;
      return Math.max(0, Math.round(base - offsetMs));
    }

    function computeLiveTimingAdjustment(baseDebounceMs = 0) {
      const base = Math.max(0, Number(baseDebounceMs) || 0);
      if (offsetMs > 0) {
        return { extraDelayMs: offsetMs, effectiveDebounceMs: base };
      }
      if (offsetMs < 0) {
        return { extraDelayMs: 0, effectiveDebounceMs: Math.max(0, base + offsetMs) };
      }
      return { extraDelayMs: 0, effectiveDebounceMs: base };
    }

    function handleKeydown(e) {
      if (!e || !e.altKey || e.ctrlKey || e.metaKey) return { handled: false };
      const target = e.target || ((typeof document !== 'undefined') ? document.activeElement : null);
      if (isEditableTarget(target)) return { handled: false };

      if (e.code === 'BracketLeft') {
        const next = step(-STEP_MS);
        return { handled: true, offsetMs: next, formatted: formatOffset(next) };
      }
      if (e.code === 'BracketRight') {
        const next = step(STEP_MS);
        return { handled: true, offsetMs: next, formatted: formatOffset(next) };
      }
      if (e.code === 'Backslash') {
        const next = reset();
        return { handled: true, offsetMs: next, formatted: formatOffset(next) };
      }
      return { handled: false };
    }

    return {
      getOffsetMs,
      setOffsetMs,
      step,
      reset,
      formatOffset: (ms) => formatOffset(ms === undefined ? offsetMs : ms),
      applyVodTimeMs,
      computeLiveTimingAdjustment,
      isEditableTarget,
      handleKeydown
    };
  }

  const exported = {
    STEP_MS,
    MIN_OFFSET_MS,
    MAX_OFFSET_MS,
    clampOffset,
    formatOffset,
    isEditableTarget,
    createSessionTimingController
  };

  if (typeof window !== 'undefined') {
    window.ImmerseTL_SessionTiming = exported;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
