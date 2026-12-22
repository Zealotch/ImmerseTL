const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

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
    }
  };
}

test('1. Cache: IndexedDB hit/miss and persistence', async () => {
  const cache = createTranslationCache({ indexedDB: createMockIndexedDB() });
  const key = buildCacheKey({ videoId: 'vid1', targetLang: 'id', sourceLang: 'ja', qualityMode: 'balanced', dualRomajiFlag: false, activeGlossaryHash: 'abc' });
  assert.equal(await cache.get(key, 'seg1'), null);
  await cache.set(key, 'vid1', 'seg1', { translated: 'Halo', romaji: 'haro' });
  const hit = await cache.get(key, 'seg1');
  assert.equal(hit.translated, 'Halo');
  assert.equal(hit.romaji, 'haro');
});

test('2. Cache: invalidates automatically when activeGlossaryHash changes', async () => {
  const cache = createTranslationCache({ indexedDB: createMockIndexedDB() });
  const h1 = computeGlossaryHash([{ source: '漂泊者', target: 'Rover' }], ['wuwa']);
  const h2 = computeGlossaryHash([{ source: '漂泊者', target: 'Drifter' }], ['wuwa']);
  const h3 = computeGlossaryHash([{ source: '漂泊者', target: 'Rover' }], []);
  assert.notEqual(h1, h2);
  assert.notEqual(h1, h3);

  const k1 = buildCacheKey({ videoId: 'v1', targetLang: 'id', sourceLang: 'ja', qualityMode: 'balanced', dualRomajiFlag: false, activeGlossaryHash: h1 });
  const k2 = buildCacheKey({ videoId: 'v1', targetLang: 'id', sourceLang: 'ja', qualityMode: 'balanced', dualRomajiFlag: false, activeGlossaryHash: h2 });
  await cache.set(k1, 'v1', 's1', { translated: 'Rover' });
  assert.equal(await cache.get(k1, 's1') !== null, true);
  assert.equal(await cache.get(k2, 's1'), null);
});

test('3. Cache: LRU eviction > 50 videos and 7-day TTL expiry', async () => {
  let now = 1_000_000;
  const cache = createTranslationCache({ indexedDB: createMockIndexedDB(), maxVideos: 50, ttlMs: 7 * 24 * 60 * 60 * 1000, now: () => now });
  for (let i = 0; i < 55; i++) {
    now += 100;
    const k = buildCacheKey({ videoId: `v_${i}`, targetLang: 'en', sourceLang: 'ja', qualityMode: 'fast', dualRomajiFlag: false, activeGlossaryHash: 'h' });
    await cache.set(k, `v_${i}`, 's0', { translated: `T${i}` });
  }
  await cache.prune();
  assert.equal(cache.size, 50);

  now += (7 * 24 * 60 * 60 * 1000) + 1;
  await cache.prune();
  assert.equal(cache.size, 0);
});

test('4. Cache: graceful in-memory fallback and in-flight deduplication', async () => {
  const cache = createTranslationCache({ indexedDB: null });
  assert.equal(cache.isMemoryFallback, true);
  let calls = 0;
  const fetcher = async () => {
    calls++;
    await new Promise(r => setTimeout(r, 15));
    return { translated: 'Once' };
  };
  const [a, b] = await Promise.all([
    cache.dedupeInFlight('req-1', fetcher),
    cache.dedupeInFlight('req-1', fetcher)
  ]);
  assert.equal(calls, 1);
  assert.equal(a.translated, 'Once');
  assert.equal(b.translated, 'Once');
});

test('5. VOD Batcher: 12 cues = 1 HTTP request and skips cache hits on repeat', async () => {
  const cache = createTranslationCache({ indexedDB: null });
  const calls = [];
  const batcher = createVodPrefetchBatcher({
    cache,
    maxBatchCues: 12,
    maxBatchChars: 2200,
    translateFn: async (joined) => {
      const lines = joined.split('\n');
      calls.push(lines.length);
      return { success: true, translation: lines.map((l, idx) => `ID:${idx}:${l}`).join('\n') };
    }
  });
  const cues12 = Array.from({ length: 12 }, (_, i) => ({ segmentKey: `k${i}`, text: `Line ${i}` }));
  const r1 = await batcher.prefetch(cues12, { cacheKey: 'ck1', videoId: 'v1', targetLang: 'id', sourceLang: 'en' });
  assert.equal(calls.length, 1);
  assert.equal(r1.fetchedCues, 12);

  const r2 = await batcher.prefetch(cues12, { cacheKey: 'ck1', videoId: 'v1', targetLang: 'id', sourceLang: 'en' });
  assert.equal(calls.length, 1);
  assert.equal(r2.cacheHits, 12);
});

test('6. VOD Batcher: maxBatchChars splits oversized cues into multiple requests', async () => {
  const calls = [];
  const batcher = createVodPrefetchBatcher({
    cache: null,
    maxBatchCues: 12,
    maxBatchChars: 250,
    translateFn: async (joined) => {
      const lines = joined.split('\n');
      calls.push(lines.length);
      return { success: true, translation: lines.map(l => `T:${l}`).join('\n') };
    }
  });
  const longCues = Array.from({ length: 4 }, (_, i) => ({ segmentKey: `L${i}`, text: 'A'.repeat(120) }));
  await batcher.prefetch(longCues, { targetLang: 'id', sourceLang: 'en' });
  assert.ok(calls.length >= 2);
});

test('7. VOD Batcher: binary-split fallback on text line mismatch AND misaligned dt=rm romaji', async () => {
  const textCalls = [];
  const textBatcher = createVodPrefetchBatcher({
    cache: null,
    maxBatchCues: 10,
    translateFn: async (joined) => {
      const lines = joined.split('\n');
      textCalls.push(lines.length);
      if (lines.length >= 4) return { success: true, translation: 'MERGED LINE' };
      return { success: true, translation: lines.map(l => `OK:${l}`).join('\n') };
    }
  });
  const cues4 = Array.from({ length: 4 }, (_, i) => ({ segmentKey: `s${i}`, text: `Cue ${i}` }));
  const rText = await textBatcher.prefetch(cues4, { targetLang: 'id', sourceLang: 'en' });
  assert.equal(textCalls[0], 4);
  assert.ok(textCalls.includes(2));
  assert.equal(rText.fetchedCues, 4);

  const romajiCalls = [];
  const romajiBatcher = createVodPrefetchBatcher({
    cache: null,
    maxBatchCues: 10,
    translateFn: async (joined) => {
      const lines = joined.split('\n');
      romajiCalls.push(lines.length);
      return {
        success: true,
        translation: lines.map(l => `EN:${l}`).join('\n'),
        romaji: lines.length > 1 ? 'MERGED ROMAJI SINGLE BLOCK' : `rm:${lines[0]}`
      };
    }
  });
  const rRm = await romajiBatcher.prefetch(cues4.slice(0, 2), { targetLang: 'en', sourceLang: 'ja', needRomaji: true });
  assert.equal(romajiCalls[0], 2);
  assert.ok(romajiCalls.includes(1));
  assert.equal(rRm.results.get('s0').romaji, 'rm:Cue 0');
});

test('8. VOD Batcher: cancels in-flight batch on seek / navigation', async () => {
  const batcher = createVodPrefetchBatcher({
    cache: null,
    translateFn: async (joined) => {
      await new Promise(r => setTimeout(r, 30));
      return { success: true, translation: joined };
    }
  });
  const p = batcher.prefetch([{ segmentKey: 'x', text: 'hello' }], { targetLang: 'id' });
  batcher.onNavigate();
  const res = await p;
  assert.equal(res.cancelled, true);
  assert.equal(res.results.size, 0);
});

test('9. Live Adaptive Debounce: coalescing, early flush, maxWait cap, and sequenceId guard', () => {
  let fakeNow = 0;
  let nextId = 1;
  const timers = new Map();
  const deb = createLiveAdaptiveDebouncer({
    qualityMode: 'balanced',
    maxWaitMs: 1000,
    setTimeout: (fn, ms) => { const id = nextId++; timers.set(id, { fn, at: fakeNow + ms }); return id; },
    clearTimeout: (id) => timers.delete(id),
    onFlush: (text, seq) => flushed.push({ text, seq })
  });
  const flushed = [];
  const advance = (ms) => {
    const target = fakeNow + ms;
    while (true) {
      let earliest = null;
      for (const [id, t] of timers.entries()) {
        if (t.at <= target && (!earliest || t.at < earliest.t.at)) earliest = { id, t };
      }
      if (!earliest) break;
      fakeNow = earliest.t.at;
      timers.delete(earliest.id);
      earliest.t.fn();
    }
    fakeNow = target;
  };

  deb.push('hello');
  advance(150);
  deb.push('hello world');
  advance(150);
  assert.equal(flushed.length, 0);
  advance(160);
  assert.equal(flushed.length, 1);

  deb.push('大丈夫ですか？');
  assert.equal(flushed.length, 2);

  for (const w of ['a', 'ab', 'abc', 'abcd', 'abcde']) {
    deb.push(w);
    advance(220);
  }
  assert.equal(flushed.length, 3);

  assert.equal(deb.isLatestResponse(flushed[2].seq), true);
  assert.equal(deb.markDelivered(flushed[2].seq), true);
  assert.equal(deb.isLatestResponse(flushed[0].seq), false);
});

test('10. Runtime integration: manifest registers v2.8 modules (v2.7.0 & perms frozen) and background serves cache hit', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '2.7.0');
  assert.deepEqual(manifest.permissions, ['storage']);
  const csJs = manifest.content_scripts[0].js;
  assert.ok(csJs.includes('src/cache/translation-cache.js'));
  assert.ok(csJs.includes('src/network/vod-prefetch-batcher.js'));
  assert.ok(csJs.includes('src/network/live-adaptive-debounce.js'));

  const bg = require('../background.js');
  assert.equal(typeof bg.handleFetchTranslationRequest, 'function');
  const prevFetch = global.fetch;
  let fetchCount = 0;
  global.fetch = async () => {
    fetchCount++;
    return {
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => [[['Halo dunia', 'Hello world', null, null]], null, 'en']
    };
  };
  try {
    const req = {
      action: 'fetchTranslation',
      text: 'Hello world',
      targetLang: 'id',
      needRomaji: false,
      sourceLang: 'en',
      cacheMeta: { cacheKey: 'int-ck-1', videoId: 'int-v1', segmentKey: 'Hello world' }
    };
    const r1 = await bg.handleFetchTranslationRequest(req);
    const r2 = await bg.handleFetchTranslationRequest(req);
    assert.equal(r1.success, true);
    assert.equal(r2.fromCache, true);
    assert.equal(r2.translation, 'Halo dunia');
    assert.equal(fetchCount, 1);
  } finally {
    global.fetch = prevFetch;
  }
});
