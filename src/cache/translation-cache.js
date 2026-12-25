// src/cache/translation-cache.js - Persistent IndexedDB LRU Cache with in-memory fallback & in-flight deduplication

(function (root) {
  const DB_NAME = 'ImmerseTL_Cache_v1';
  const DB_VERSION = 1;
  const STORE_NAME = 'videos';
  const DEFAULT_MAX_VIDEOS = 50;
  const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

  function fnv1aHash(str) {
    const input = String(str || '');
    let h1 = 0xdeadbeef ^ input.length;
    let h2 = 0x41c6ce57 ^ input.length;
    for (let i = 0; i < input.length; i++) {
      const ch = input.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  }

  function computeGlossaryHash(entries, activePacks) {
    const packPart = Array.isArray(activePacks)
      ? activePacks.slice().sort().join(',')
      : String(activePacks || '');
    const listPart = Array.isArray(entries)
      ? entries.map(e => `${e && e.source ? e.source : ''}=>${e && e.target ? e.target : ''}:${e && e.pass ? e.pass : ''}`).sort().join('|')
      : '';
    return fnv1aHash(`${packPart}::${listPart}`);
  }

  function buildCacheKey(params) {
    const p = params || {};
    const raw = [
      p.videoId || '',
      p.targetLang || '',
      p.sourceLang || 'auto',
      p.qualityMode || 'balanced',
      p.dualRomajiFlag ? '1' : '0',
      p.activeGlossaryHash || ''
    ].join('|');
    return fnv1aHash(raw);
  }

  function openIndexedDb(idbFactory) {
    return new Promise((resolve, reject) => {
      if (!idbFactory || typeof idbFactory.open !== 'function') {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      let req;
      try {
        req = idbFactory.open(DB_NAME, DB_VERSION);
      } catch (err) {
        reject(err);
        return;
      }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'cacheKey' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    });
  }

  function createTranslationCache(options = {}) {
    const maxVideos = Number(options.maxVideos) > 0 ? Number(options.maxVideos) : DEFAULT_MAX_VIDEOS;
    const ttlMs = Number(options.ttlMs) > 0 ? Number(options.ttlMs) : DEFAULT_TTL_MS;
    const nowFn = typeof options.now === 'function' ? options.now : () => Date.now();
    const idbFactory = options.indexedDB !== undefined
      ? options.indexedDB
      : (typeof indexedDB !== 'undefined' ? indexedDB : null);

    const memoryStore = new Map();
    const inFlightMap = new Map();
    let dbPromise = null;
    let useMemoryFallback = !idbFactory;
    let pruneScheduled = false;

    function getDb() {
      if (useMemoryFallback) return Promise.resolve(null);
      if (!dbPromise) {
        dbPromise = openIndexedDb(idbFactory).catch(() => {
          useMemoryFallback = true;
          return null;
        });
      }
      return dbPromise;
    }

    function idbGet(db, key) {
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const req = store.get(key);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        } catch (e) {
          resolve(null);
        }
      });
    }

    function idbPut(db, record) {
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          const req = store.put(record);
          req.onsuccess = () => resolve(true);
          req.onerror = () => resolve(false);
        } catch (e) {
          resolve(false);
        }
      });
    }

    function idbGetAll(db) {
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const req = store.getAll();
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
          req.onerror = () => resolve([]);
        } catch (e) {
          resolve([]);
        }
      });
    }

    function idbDelete(db, key) {
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          const req = store.delete(key);
          req.onsuccess = () => resolve(true);
          req.onerror = () => resolve(false);
        } catch (e) {
          resolve(false);
        }
      });
    }

    function pruneMemory(nowTs) {
      for (const [k, rec] of memoryStore.entries()) {
        if (!rec || (nowTs - (rec.lastAccessedAt || rec.createdAt || 0)) > ttlMs) {
          memoryStore.delete(k);
        }
      }
      if (memoryStore.size > maxVideos) {
        const sorted = Array.from(memoryStore.entries())
          .sort((a, b) => (a[1].lastAccessedAt || 0) - (b[1].lastAccessedAt || 0));
        const removeCount = memoryStore.size - maxVideos;
        for (let i = 0; i < removeCount; i++) {
          memoryStore.delete(sorted[i][0]);
        }
      }
    }

    async function prune() {
      const nowTs = nowFn();
      pruneMemory(nowTs);
      const db = await getDb();
      if (!db) return;
      const all = await idbGetAll(db);
      const survivors = [];
      for (const rec of all) {
        if (!rec || !rec.cacheKey || (nowTs - (rec.lastAccessedAt || rec.createdAt || 0)) > ttlMs) {
          if (rec && rec.cacheKey) {
            await idbDelete(db, rec.cacheKey);
            memoryStore.delete(rec.cacheKey);
          }
        } else {
          survivors.push(rec);
        }
      }
      if (survivors.length > maxVideos) {
        survivors.sort((a, b) => (a.lastAccessedAt || 0) - (b.lastAccessedAt || 0));
        const removeCount = survivors.length - maxVideos;
        for (let i = 0; i < removeCount; i++) {
          await idbDelete(db, survivors[i].cacheKey);
          memoryStore.delete(survivors[i].cacheKey);
        }
      }
    }

    function scheduleLazyPrune() {
      if (pruneScheduled) return;
      pruneScheduled = true;
      const run = () => {
        pruneScheduled = false;
        prune().catch(() => {});
      };
      if (typeof queueMicrotask === 'function') {
        queueMicrotask(run);
      } else {
        Promise.resolve().then(run);
      }
    }

    async function loadRecord(cacheKey) {
      const nowTs = nowFn();
      if (memoryStore.has(cacheKey)) {
        const rec = memoryStore.get(cacheKey);
        if ((nowTs - (rec.lastAccessedAt || rec.createdAt || 0)) > ttlMs) {
          memoryStore.delete(cacheKey);
          const db = await getDb();
          if (db) await idbDelete(db, cacheKey);
          return null;
        }
        rec.lastAccessedAt = nowTs;
        return rec;
      }
      const db = await getDb();
      if (!db) return null;
      const rec = await idbGet(db, cacheKey);
      if (!rec) return null;
      if ((nowTs - (rec.lastAccessedAt || rec.createdAt || 0)) > ttlMs) {
        await idbDelete(db, cacheKey);
        return null;
      }
      rec.lastAccessedAt = nowTs;
      memoryStore.set(cacheKey, rec);
      return rec;
    }

    async function get(cacheKey, segmentKey) {
      const rec = await loadRecord(cacheKey);
      if (!rec || !rec.segments || !Object.prototype.hasOwnProperty.call(rec.segments, segmentKey)) {
        return null;
      }
      const entry = rec.segments[segmentKey];
      if (!entry) return null;
      if ((nowFn() - (entry.updatedAt || rec.createdAt || 0)) > ttlMs) {
        delete rec.segments[segmentKey];
        return null;
      }
      return { ...entry };
    }

    async function set(cacheKey, videoId, segmentKey, value) {
      if (!cacheKey || !segmentKey || !value) return false;
      const nowTs = nowFn();
      let rec = await loadRecord(cacheKey);
      if (!rec) {
        rec = {
          cacheKey,
          videoId: videoId || '',
          segments: {},
          createdAt: nowTs,
          lastAccessedAt: nowTs
        };
      }
      rec.videoId = videoId || rec.videoId || '';
      rec.lastAccessedAt = nowTs;
      rec.segments[segmentKey] = {
        translated: value.translated !== undefined ? value.translated : (value.translation || ''),
        romaji: value.romaji || '',
        updatedAt: nowTs
      };
      memoryStore.set(cacheKey, rec);
      const db = await getDb();
      if (db) {
        await idbPut(db, rec);
      }
      scheduleLazyPrune();
      return true;
    }

    async function setMany(cacheKey, videoId, entriesMap) {
      if (!cacheKey || !entriesMap) return false;
      const nowTs = nowFn();
      let rec = await loadRecord(cacheKey);
      if (!rec) {
        rec = {
          cacheKey,
          videoId: videoId || '',
          segments: {},
          createdAt: nowTs,
          lastAccessedAt: nowTs
        };
      }
      rec.videoId = videoId || rec.videoId || '';
      rec.lastAccessedAt = nowTs;
      const items = entriesMap instanceof Map ? Array.from(entriesMap.entries()) : Object.entries(entriesMap);
      for (const [segKey, value] of items) {
        if (!segKey || !value) continue;
        rec.segments[segKey] = {
          translated: value.translated !== undefined ? value.translated : (value.translation || ''),
          romaji: value.romaji || '',
          updatedAt: nowTs
        };
      }
      memoryStore.set(cacheKey, rec);
      const db = await getDb();
      if (db) {
        await idbPut(db, rec);
      }
      scheduleLazyPrune();
      return true;
    }

    function dedupeInFlight(requestKey, fetcherFn) {
      if (inFlightMap.has(requestKey)) {
        return inFlightMap.get(requestKey);
      }
      const p = Promise.resolve().then(fetcherFn);
      inFlightMap.set(requestKey, p);
      const cleanup = () => {
        if (inFlightMap.get(requestKey) === p) {
          inFlightMap.delete(requestKey);
        }
      };
      p.then(cleanup, cleanup);
      return p;
    }

    return {
      get,
      set,
      setMany,
      prune,
      dedupeInFlight,
      get size() { return memoryStore.size; },
      get isMemoryFallback() { return useMemoryFallback; }
    };
  }

  const api = {
    DB_NAME,
    STORE_NAME,
    DEFAULT_MAX_VIDEOS,
    DEFAULT_TTL_MS,
    fnv1aHash,
    computeGlossaryHash,
    buildCacheKey,
    createTranslationCache
  };

  root.ImmerseTL_TranslationCache = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
