const test = require('node:test');
const assert = require('node:assert/strict');

const {
  computeGlossaryHash,
  buildCacheKey,
  createTranslationCache
} = require('../src/cache/translation-cache.js');
const { createVodPrefetchBatcher } = require('../src/network/vod-prefetch-batcher.js');
const { createLiveAdaptiveDebouncer } = require('../src/network/live-adaptive-debounce.js');

function createMockIndexedDB() {
  const stores = new Map();
  return {
    open() {
      const req = {
        result: {
          objectStoreNames: { contains: (n) => stores.has(n) },
          createObjectStore: (n) => {
            if (!stores.has(n)) stores.set(n, new Map());
            return {};
          },
          transaction: (n) => ({
            objectStore: () => {
              if (!stores.has(n)) stores.set(n, new Map());
              const map = stores.get(n);
              return {
                get: (k) => {
                  const r = { result: map.get(k) };
                  queueMicrotask(() => r.onsuccess && r.onsuccess());
                  return r;
                },
                put: (v) => {
                  map.set(v.cacheKey, v);
                  const r = { result: v.cacheKey };
                  queueMicrotask(() => r.onsuccess && r.onsuccess());
                  return r;
                },
                getAll: () => {
                  const r = { result: Array.from(map.values()) };
                  queueMicrotask(() => r.onsuccess && r.onsuccess());
                  return r;
                },
                delete: (k) => {
                  map.delete(k);
                  const r = { result: true };
                  queueMicrotask(() => r.onsuccess && r.onsuccess());
                  return r;
                }
              };
            }
          })
        }
      };
      queueMicrotask(() => {
        if (req.onupgradeneeded) req.onupgradeneeded();
        if (req.onsuccess) req.onsuccess();
      });
      return req;
    },
    _dump(name = 'videos') {
      return stores.get(name) || new Map();
    }
  };
}

test('Cache: IndexedDB hit/miss, glossary hash invalidation, LRU 50-video eviction, and 7-day TTL', async () => {
  let now = 1_000_000;
  const mockIdb = createMockIndexedDB();
  const cache = createTranslationCache({ indexedDB: mockIdb, maxVideos: 50, ttlMs: 7 * 24 * 60 * 60 * 1000, now: () => now });

  const gHash1 = computeGlossaryHash([{ source: '漂泊者', target: 'Rover' }], ['wuwa']);
  const gHash2 = computeGlossaryHash([{ source: '漂泊者', target: 'Drifter' }], ['wuwa']);
  assert.notEqual(gHash1, gHash2);

  const key1 = buildCacheKey({ videoId: 'vid1', targetLang: 'id', sourceLang: 'ja', qualityMode: 'balanced', dualRomajiFlag: false, activeGlossaryHash: gHash1 });
  const key2 = buildCacheKey({ videoId: 'vid1', targetLang: 'id', sourceLang: 'ja', qualityMode: 'balanced', dualRomajiFlag: false, activeGlossaryHash: gHash2 });
  assert.notEqual(key1, key2);

  assert.equal(await cache.get(key1, 's1'), null);
  await cache.set(key1, 'vid1', 's1', { translated: 'Halo Rover', romaji: 'haro' });
  const hit = await cache.get(key1, 's1');
  assert.equal(hit.translated, 'Halo Rover');
  assert.equal(hit.romaji, 'haro');
  assert.equal(await cache.get(key2, 's1'), null);

  // Evict oldest when exceeding 50 videos
  for (let i = 0; i < 55; i++) {
    now += 100;
    const k = buildCacheKey({ videoId: `v_${i}`, targetLang: 'en', sourceLang: 'ja', qualityMode: 'fast', dualRomajiFlag: false, activeGlossaryHash: gHash1 });
    await cache.set(k, `v_${i}`, 's0', { translated: `T${i}` });
  }
  await cache.prune();
  assert.equal(cache.size, 50);

  // Expire after 7 days TTL
  now += (7 * 24 * 60 * 60 * 1000) + 1;
  await cache.prune();
  assert.equal(cache.size, 0);
});

test('Cache: graceful in-memory fallback when indexedDB is null & in-flight deduplication', async () => {
  const cache = createTranslationCache({ indexedDB: null });
  assert.equal(cache.isMemoryFallback, true);

  let fetchCalls = 0;
  const fetcher = async () => {
    fetchCalls++;
    await new Promise(r => setTimeout(r, 15));
    return { translated: 'Once' };
  };
  const [a, b] = await Promise.all([
    cache.dedupeInFlight('req-1', fetcher),
    cache.dedupeInFlight('req-1', fetcher)
  ]);
  assert.equal(fetchCalls, 1);
  assert.equal(a.translated, 'Once');
  assert.equal(b.translated, 'Once');
});

test('VOD Batcher: 12 cues = 1 HTTP request, char limit split, cache skip, binary-split on mismatch, and cancel', async () => {
  const cache = createTranslationCache({ indexedDB: null });
  const calls = [];
  const batcher = createVodPrefetchBatcher({
    cache,
    maxBatchCues: 12,
    maxBatchChars: 250,
    translateFn: async (joined) => {
      const lines = joined.split('\n');
      calls.push(lines.length);
      return {
        success: true,
        translation: lines.map((l, idx) => `ID:${idx}:${l}`).join('\n')
      };
    }
  });

  const cues12 = Array.from({ length: 12 }, (_, i) => ({ segmentKey: `k${i}`, text: `Line ${i}` }));
  const res1 = await batcher.prefetch(cues12, { cacheKey: 'ck1', videoId: 'v1', targetLang: 'id', sourceLang: 'en' });
  assert.equal(calls.length, 1);
  assert.equal(res1.fetchedCues, 12);
  assert.equal(res1.cacheHits, 0);

  // Re-running hits cache (0 new HTTP requests)
  const res2 = await batcher.prefetch(cues12, { cacheKey: 'ck1', videoId: 'v1', targetLang: 'id', sourceLang: 'en' });
  assert.equal(calls.length, 1);
  assert.equal(res2.cacheHits, 12);

  // Char limit splits into multiple batches
  calls.length = 0;
  const longCues = Array.from({ length: 4 }, (_, i) => ({ segmentKey: `L${i}`, text: 'A'.repeat(120) }));
  await batcher.prefetch(longCues, { cacheKey: 'ck2', videoId: 'v2', targetLang: 'id', sourceLang: 'en' });
  assert.ok(calls.length >= 2);

  // Binary-split fallback when mirror merges lines on batch > 2
  const splitCalls = [];
  const splitBatcher = createVodPrefetchBatcher({
    cache: null,
    maxBatchCues: 10,
    maxBatchChars: 2000,
    translateFn: async (joined) => {
      const lines = joined.split('\n');
      splitCalls.push(lines.length);
      if (lines.length >= 4) {
        return { success: true, translation: 'MERGED SINGLE LINE' };
      }
      return { success: true, translation: lines.map(l => `OK:${l}`).join('\n') };
    }
  });
  const cues4 = Array.from({ length: 4 }, (_, i) => ({ segmentKey: `s${i}`, text: `Cue ${i}` }));
  const splitRes = await splitBatcher.prefetch(cues4, { targetLang: 'id', sourceLang: 'en' });
  assert.equal(splitCalls[0], 4);
  assert.ok(splitCalls.includes(2));
  assert.equal(splitRes.fetchedCues, 4);

  // Cancellation ignores stale batch
  const slowBatcher = createVodPrefetchBatcher({
    cache: null,
    translateFn: async (joined) => {
      await new Promise(r => setTimeout(r, 30));
      return { success: true, translation: joined };
    }
  });
  const p = slowBatcher.prefetch([{ segmentKey: 'x', text: 'hello' }], { targetLang: 'id' });
  slowBatcher.cancel();
  const cancelledRes = await p;
  assert.equal(cancelledRes.cancelled, true);
  assert.equal(cancelledRes.results.size, 0);
});

test('Live Adaptive Debounce: delays rapid mutations, early flushes on punctuation, enforces maxWait, and blocks out-of-order', () => {
  let fakeNow = 0;
  let nextId = 1;
  const timers = new Map();
  const fakeSetTimeout = (fn, ms) => {
    const id = nextId++;
    timers.set(id, { fn, at: fakeNow + ms });
    return id;
  };
  const fakeClearTimeout = (id) => timers.delete(id);
  const advance = (ms) => {
    const target = fakeNow + ms;
    while (true) {
      let earliest = null;
      for (const [id, t] of timers.entries()) {
        if (t.at <= target && (!earliest || t.at < earliest.t.at)) {
          earliest = { id, t };
        }
      }
      if (!earliest) break;
      fakeNow = earliest.t.at;
      timers.delete(earliest.id);
      earliest.t.fn();
    }
    fakeNow = target;
  };

  const flushed = [];
  const deb = createLiveAdaptiveDebouncer({
    qualityMode: 'balanced',
    maxWaitMs: 1000,
    setTimeout: fakeSetTimeout,
    clearTimeout: fakeClearTimeout,
    onFlush: (text, seq) => flushed.push({ text, seq })
  });

  // Rapid word-by-word mutations should coalesce
  deb.push('hello');
  advance(150);
  deb.push('hello world');
  advance(150);
  assert.equal(flushed.length, 0);
  advance(160);
  assert.equal(flushed.length, 1);
  assert.equal(flushed[0].text, 'hello world');

  // Early flush on sentence punctuation
  deb.push('Are you okay?');
  assert.equal(flushed.length, 2);
  assert.equal(flushed[1].text, 'Are you okay?');

  // Continuous mutations still flush at maxWait (1000ms)
  deb.push('one');
  advance(200);
  deb.push('one two');
  advance(200);
  deb.push('one two three');
  advance(200);
  deb.push('one two three four');
  advance(200);
  deb.push('one two three four five');
  advance(250);
  assert.equal(flushed.length, 3);

  // Monotonic sequenceId blocks out-of-order responses
  assert.equal(deb.isLatestResponse(flushed[2].seq), true);
  assert.equal(deb.markDelivered(flushed[2].seq), true);
  assert.equal(deb.isLatestResponse(flushed[0].seq), false);
});
