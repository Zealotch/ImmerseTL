// src/network/live-adaptive-debounce.js - Adaptive Livestream Stability Debounce with early flush & maxWait cap

(function (root) {
  const TERMINAL_PUNCT_RE = /[.!?。！？]$/;
  const STABILITY_BY_QUALITY = {
    fast: 250,
    balanced: 300,
    accurate: 350
  };

  function createLiveAdaptiveDebouncer(options = {}) {
    const onFlush = options.onFlush;
    const qualityMode = String(options.qualityMode || 'balanced').toLowerCase();
    const stabilityMs = Number(options.stabilityMs) > 0
      ? Number(options.stabilityMs)
      : (STABILITY_BY_QUALITY[qualityMode] || 300);
    const maxWaitMs = Number(options.maxWaitMs) > 0 ? Number(options.maxWaitMs) : 1000;
    const deltaFlushChars = Number(options.deltaFlushChars) > 0 ? Number(options.deltaFlushChars) : 28;
    const setTimer = options.setTimeout || setTimeout;
    const clearTimer = options.clearTimeout || clearTimeout;

    let stabilityTimer = null;
    let maxWaitTimer = null;
    let pendingText = '';
    let lastFlushedText = '';
    let sequenceId = 0;
    let lastDeliveredSeq = 0;

    function clearTimers() {
      if (stabilityTimer !== null) {
        clearTimer(stabilityTimer);
        stabilityTimer = null;
      }
      if (maxWaitTimer !== null) {
        clearTimer(maxWaitTimer);
        maxWaitTimer = null;
      }
    }

    function flushNow() {
      clearTimers();
      const text = pendingText;
      pendingText = '';
      if (!text || !text.trim()) return 0;
      sequenceId++;
      const seq = sequenceId;
      lastFlushedText = text;
      if (typeof onFlush === 'function') {
        onFlush(text, seq);
      }
      return seq;
    }

    function push(rawText) {
      const text = String(rawText || '').trim();
      if (!text) return 0;
      pendingText = text;

      const endsWithPunct = TERMINAL_PUNCT_RE.test(text);
      const deltaLen = Math.abs(text.length - lastFlushedText.length);
      if (endsWithPunct || (lastFlushedText && deltaLen >= deltaFlushChars)) {
        return flushNow();
      }

      if (stabilityTimer !== null) {
        clearTimer(stabilityTimer);
      }
      stabilityTimer = setTimer(() => {
        flushNow();
      }, stabilityMs);

      if (maxWaitTimer === null) {
        maxWaitTimer = setTimer(() => {
          flushNow();
        }, maxWaitMs);
      }
      return 0;
    }

    function isLatestResponse(seq) {
      return typeof seq === 'number' && seq > lastDeliveredSeq;
    }

    function markDelivered(seq) {
      if (typeof seq === 'number' && seq > lastDeliveredSeq) {
        lastDeliveredSeq = seq;
        return true;
      }
      return false;
    }

    function cancel() {
      clearTimers();
      pendingText = '';
      sequenceId++;
      lastDeliveredSeq = sequenceId;
    }

    return {
      push,
      flushNow,
      cancel,
      isLatestResponse,
      markDelivered,
      get stabilityMs() { return stabilityMs; },
      get maxWaitMs() { return maxWaitMs; },
      get sequenceId() { return sequenceId; }
    };
  }

  const api = { createLiveAdaptiveDebouncer, STABILITY_BY_QUALITY };
  root.ImmerseTL_LiveDebounce = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
