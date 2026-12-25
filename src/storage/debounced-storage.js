(function (root) {
  'use strict';

  function createDebouncedStorageWriter(options = {}) {
    const storageSet = typeof options.storageSet === 'function' ? options.storageSet : null;
    const delayMs = typeof options.delayMs === 'number' && options.delayMs >= 0 ? options.delayMs : 600;

    let pendingPatch = {};
    let hasKeys = false;
    let timerId = null;

    function flush() {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
      if (!hasKeys) return false;
      const toWrite = pendingPatch;
      pendingPatch = {};
      hasKeys = false;
      if (storageSet) {
        try { storageSet(toWrite); } catch (e) {}
      }
      return true;
    }

    function write(patch) {
      if (!patch || typeof patch !== 'object') return;
      Object.assign(pendingPatch, patch);
      hasKeys = true;
      if (timerId !== null) clearTimeout(timerId);
      timerId = setTimeout(flush, delayMs);
    }

    function hasPending() {
      return hasKeys;
    }

    if (options.bindLifecycle !== false) {
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('pagehide', flush);
      }
      if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'hidden') flush();
        });
      }
    }

    return {
      write,
      flush,
      hasPending
    };
  }

  const exported = {
    createDebouncedStorageWriter
  };

  if (typeof window !== 'undefined') {
    window.ImmerseTL_DebouncedStorage = exported;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
