// src/network/vod-prefetch-batcher.js - VOD Prefetch Batching with strict alignment guard & binary-split fallback

(function (root) {
  function sanitizeLine(text) {
    return String(text || '').replace(/[\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  }

  function splitLines(text) {
    if (!text) return [];
    return String(text).split(/\r?\n/);
  }

  function createVodPrefetchBatcher(options = {}) {
    const cache = options.cache || null;
    const translateFn = options.translateFn;
    const maxBatchCues = Math.min(Math.max(Number(options.maxBatchCues) || 12, 1), 15);
    const maxBatchChars = Math.min(Math.max(Number(options.maxBatchChars) || 2200, 200), 2500);

    let generationId = 0;
    let activeController = null;

    function cancel() {
      generationId++;
      if (activeController && typeof activeController.abort === 'function') {
        try { activeController.abort(); } catch (e) {}
      }
      activeController = null;
    }

    function chunkCues(cues) {
      const batches = [];
      let current = [];
      let currentChars = 0;
      for (const cue of cues) {
        const sanitized = sanitizeLine(cue.text);
        if (!sanitized) continue;
        const addLen = sanitized.length + (current.length > 0 ? 1 : 0);
        if (current.length > 0 && (current.length >= maxBatchCues || (currentChars + addLen) > maxBatchChars)) {
          batches.push(current);
          current = [];
          currentChars = 0;
        }
        current.push({ ...cue, sanitized });
        currentChars += sanitized.length + (current.length > 1 ? 1 : 0);
      }
      if (current.length > 0) batches.push(current);
      return batches;
    }

    async function translateBatchWithSplit(items, ctx, reqGen, signal) {
      const results = new Map();
      if (!items || items.length === 0 || reqGen !== generationId) return results;

      const joined = items.map(it => it.sanitized).join('\n');
      let res = null;
      try {
        res = await translateFn(joined, {
          targetLang: ctx.targetLang,
          sourceLang: ctx.sourceLang,
          needRomaji: ctx.needRomaji,
          signal,
          isBatch: items.length > 1
        });
      } catch (err) {
        res = null;
      }

      if (reqGen !== generationId) return results;

      const ok = res && (res.success !== false) && typeof res.translation === 'string' && res.translation.length > 0;
      if (ok) {
        const transLines = splitLines(res.translation);
        if (transLines.length === items.length) {
          let romajiLines = null;
          let romajiAligned = true;
          if (ctx.needRomaji && res.romaji) {
            const candidate = splitLines(res.romaji);
            if (candidate.length === items.length) {
              romajiLines = candidate;
            } else {
              romajiAligned = false;
            }
          }
          if (items.length === 1 || romajiAligned) {
            for (let i = 0; i < items.length; i++) {
              results.set(items[i].segmentKey, {
                translated: transLines[i].trim(),
                romaji: (romajiLines && romajiLines[i]) ? romajiLines[i].trim() : ''
              });
            }
            return results;
          }
        }
      }

      // Single item failed: do not recurse further
      if (items.length <= 1) {
        return results;
      }

      // Alignment mismatch or batch error: binary-split into smaller batches
      const mid = Math.ceil(items.length / 2);
      const left = await translateBatchWithSplit(items.slice(0, mid), ctx, reqGen, signal);
      if (reqGen !== generationId) return results;
      const right = await translateBatchWithSplit(items.slice(mid), ctx, reqGen, signal);
      for (const [k, v] of left.entries()) results.set(k, v);
      for (const [k, v] of right.entries()) results.set(k, v);
      return results;
    }

    async function prefetch(cues, ctx = {}) {
      if (!Array.isArray(cues) || cues.length === 0 || typeof translateFn !== 'function') {
        return { results: new Map(), cacheHits: 0, fetchedCues: 0, cancelled: false };
      }

      cancel();
      const reqGen = generationId;
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      activeController = controller;
      const signal = controller ? controller.signal : undefined;

      const results = new Map();
      const misses = [];
      let cacheHits = 0;

      for (const cue of cues) {
        if (reqGen !== generationId) {
          return { results: new Map(), cacheHits, fetchedCues: 0, cancelled: true };
        }
        const segKey = cue.segmentKey || sanitizeLine(cue.text);
        if (!segKey) continue;
        if (cache && ctx.cacheKey) {
          const hit = await cache.get(ctx.cacheKey, segKey);
          if (hit) {
            results.set(segKey, hit);
            cacheHits++;
            continue;
          }
        }
        misses.push({ ...cue, segmentKey: segKey });
      }

      const batches = chunkCues(misses);
      let fetchedCues = 0;
      const toCache = new Map();

      for (const batch of batches) {
        if (reqGen !== generationId) {
          return { results: new Map(), cacheHits, fetchedCues, cancelled: true };
        }
        const batchRes = await translateBatchWithSplit(batch, ctx, reqGen, signal);
        if (reqGen !== generationId) {
          return { results: new Map(), cacheHits, fetchedCues, cancelled: true };
        }
        for (const [k, v] of batchRes.entries()) {
          results.set(k, v);
          toCache.set(k, v);
          fetchedCues++;
        }
      }

      if (cache && ctx.cacheKey && toCache.size > 0 && reqGen === generationId) {
        await cache.setMany(ctx.cacheKey, ctx.videoId || '', toCache);
      }

      return { results, cacheHits, fetchedCues, cancelled: false };
    }

    return {
      prefetch,
      cancel,
      onNavigate: cancel,
      chunkCues,
      sanitizeLine,
      get generationId() { return generationId; }
    };
  }

  const api = { createVodPrefetchBatcher, sanitizeLine, splitLines };
  root.ImmerseTL_VodPrefetchBatcher = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
