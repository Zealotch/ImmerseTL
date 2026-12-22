// background.js
let TranslationCacheMod = null;
try {
  if (typeof importScripts === 'function') {
    importScripts('src/cache/translation-cache.js');
    TranslationCacheMod = (typeof globalThis !== 'undefined') ? globalThis.ImmerseTL_TranslationCache : null;
  } else if (typeof require === 'function') {
    TranslationCacheMod = require('./src/cache/translation-cache.js');
  }
} catch (e) {}
const bgTranslationCache = (TranslationCacheMod && typeof TranslationCacheMod.createTranslationCache === 'function')
  ? TranslationCacheMod.createTranslationCache()
  : null;

/**
 * Parses Google Translate single endpoint JSON response into clean translation,
 * romaji (for Japanese), and detected source language without leaking trailing
 * romanization-only segments into the translation text.
 */
function joinTranslatedSegments(chunks) {
  let acc = "";
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    if (!chunk) continue;
    if (!acc) {
      acc = chunk;
      continue;
    }
    if (/\s$/.test(acc) || /^\s/.test(chunk)) {
      acc += chunk;
      continue;
    }
    const prevEndsLatinOrPunct = /[A-Za-z0-9\u00C0-\u024F\u1E00-\u1EFF\u0400-\u04FF.,!?;:)\]}"'”’]$/.test(acc);
    const nextStartsLatinOrOpen = /^[A-Za-z0-9\u00C0-\u024F\u1E00-\u1EFF\u0400-\u04FF(["'“‘]/.test(chunk);
    if (prevEndsLatinOrPunct && nextStartsLatinOrOpen) {
      const isDecimalOrEllipsis = acc.endsWith('.') && /^[0-9.]/.test(chunk);
      const isContractionTail = /^['’][a-z]/i.test(chunk);
      acc += (isDecimalOrEllipsis || isContractionTail) ? chunk : (' ' + chunk);
    } else {
      acc += chunk;
    }
  }
  return acc;
}

function parseGoogleTranslateResponse(json) {
  if (!Array.isArray(json)) {
    return { translation: "", romaji: "", sourceLang: "" };
  }

  const transParts = [];
  const segments = Array.isArray(json[0]) ? json[0] : null;
  if (segments) {
    const len = segments.length;
    for (let i = 0; i < len; i++) {
      const seg = segments[i];
      if (!seg) continue;
      // Skip the trailing element if it's a romanization-only segment
      // (has romanization at [3] or [2] without a source text chunk at [1])
      if (i === len - 1 && !seg[1] && (seg[3] || seg[2])) {
        break;
      }
      if (seg[0]) {
        transParts.push(seg[0]);
      }
    }
  }
  const translation = joinTranslatedSegments(transParts);

  let romaji = "";
  const sourceLang = json[2] || "";

  // Only attempt to extract Romanization if source language is Japanese
  if (segments && segments.length > 0 && sourceLang === 'ja') {
    const lastElement = segments[segments.length - 1];
    if (lastElement && lastElement[3]) {
      romaji = lastElement[3];
    }
  }

  return {
    translation: translation.trim(),
    romaji: romaji.trim(),
    sourceLang: sourceLang
  };
}

function parseClients5Response(json, fallbackSl = '') {
  if (!json) return { translation: "", romaji: "", sourceLang: fallbackSl };
  if (Array.isArray(json)) {
    const parts = [];
    let detectedSl = fallbackSl;
    for (const item of json) {
      if (Array.isArray(item) && typeof item[0] === 'string') {
        parts.push(item[0]);
        if (!detectedSl && item[1]) detectedSl = item[1];
      } else if (typeof item === 'string') {
        parts.push(item);
      }
    }
    const trans = joinTranslatedSegments(parts).trim();
    if (trans) {
      return { translation: trans, romaji: "", sourceLang: detectedSl || fallbackSl };
    }
  }
  if (json.sentences && Array.isArray(json.sentences)) {
    const trans = joinTranslatedSegments(json.sentences.map(s => (s && s.trans) ? s.trans : '')).trim();
    return { translation: trans, romaji: "", sourceLang: json.src || fallbackSl };
  }
  return { translation: "", romaji: "", sourceLang: fallbackSl };
}

const RATE_LIMIT_COOLDOWN_MS = 5 * 60 * 1000;
const SOFT_FAIL_COOLDOWN_MS = 30 * 1000;
const COOLDOWN_STORAGE_KEY = 'itlMirrorCooldowns';
const YT_INSTANT_LIMIT_STORAGE_KEY = 'itlYtInstantLimit';
const mirrorCooldownUntil = new Map();
const mirrorCooldownIsRateLimit = new Map();
const inFlightBgRequests = new Map();
let ytInstantLimitState = { limited: false, status: 0, cooldownUntil: 0, estimated: true, updatedAt: 0 };
let cooldownHydrated = false;

let cooldownHydrationPromise = null;

async function hydrateMirrorCooldowns() {
  if (cooldownHydrated) return;
  if (cooldownHydrationPromise) return cooldownHydrationPromise;
  cooldownHydrationPromise = (async () => {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.session && typeof chrome.storage.session.get === 'function') {
        const data = await chrome.storage.session.get([COOLDOWN_STORAGE_KEY, YT_INSTANT_LIMIT_STORAGE_KEY]);
        const saved = data && data[COOLDOWN_STORAGE_KEY];
        const now = Date.now();
        if (saved && typeof saved === 'object') {
          for (const [id, until] of Object.entries(saved)) {
            if (typeof until === 'number' && until > now) {
              mirrorCooldownUntil.set(id, Math.max(mirrorCooldownUntil.get(id) || 0, until));
              mirrorCooldownIsRateLimit.set(id, true);
            }
          }
        }
        const savedYt = data && data[YT_INSTANT_LIMIT_STORAGE_KEY];
        if (savedYt && typeof savedYt === 'object' && savedYt.limited === true && typeof savedYt.cooldownUntil === 'number' && savedYt.cooldownUntil > now) {
          ytInstantLimitState = {
            limited: true,
            status: Number(savedYt.status) || 429,
            cooldownUntil: savedYt.cooldownUntil,
            estimated: savedYt.estimated !== false,
            updatedAt: Number(savedYt.updatedAt) || now
          };
        }
      }
      cooldownHydrated = true;
    } catch (e) {} finally {
      cooldownHydrationPromise = null;
    }
  })();
  return cooldownHydrationPromise;
}

function persistYtInstantLimitState() {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.session && typeof chrome.storage.session.set === 'function') {
      const now = Date.now();
      const payload = (ytInstantLimitState.limited && ytInstantLimitState.cooldownUntil > now)
        ? ytInstantLimitState
        : { limited: false, status: 0, cooldownUntil: 0, estimated: false, updatedAt: now };
      chrome.storage.session.set({ [YT_INSTANT_LIMIT_STORAGE_KEY]: payload }).catch(() => {});
    }
  } catch (e) {}
}

function reportYtInstantLimit(detail = {}, nowTs = Date.now()) {
  if (detail && detail.limited === true) {
    const fallbackUntil = nowTs + (3 * 60 * 1000);
    const nextUntil = (typeof detail.cooldownUntil === 'number' && detail.cooldownUntil > nowTs)
      ? detail.cooldownUntil
      : fallbackUntil;
    ytInstantLimitState = {
      limited: true,
      status: Number(detail.status) || 429,
      cooldownUntil: Math.max(ytInstantLimitState.cooldownUntil || 0, nextUntil),
      estimated: detail.estimated !== false,
      updatedAt: nowTs
    };
  } else {
    ytInstantLimitState = { limited: false, status: Number(detail && detail.status) || 200, cooldownUntil: 0, estimated: false, updatedAt: nowTs };
  }
  persistYtInstantLimitState();
  return getRateLimitStatus(nowTs);
}

function getRateLimitStatus(nowTs = Date.now()) {
  const totalMirrors = TRANSLATE_MIRRORS.length;
  const activeRateLimitUntils = [];
  for (const m of TRANSLATE_MIRRORS) {
    const until = mirrorCooldownUntil.get(m.id) || 0;
    if (until > nowTs && mirrorCooldownIsRateLimit.get(m.id) === true) {
      activeRateLimitUntils.push(until);
    }
  }
  const coolingMirrors = activeRateLimitUntils.length;
  const extLimited = totalMirrors > 0 && coolingMirrors >= totalMirrors;
  const extCooldownUntil = activeRateLimitUntils.length > 0 ? Math.min(...activeRateLimitUntils) : 0;
  const extRemainingMs = extCooldownUntil > nowTs ? (extCooldownUntil - nowTs) : 0;

  const ytActive = Boolean(ytInstantLimitState.limited && ytInstantLimitState.cooldownUntil > nowTs);
  const ytRemainingMs = ytActive ? (ytInstantLimitState.cooldownUntil - nowTs) : 0;
  if (!ytActive && ytInstantLimitState.limited) {
    ytInstantLimitState = { limited: false, status: 0, cooldownUntil: 0, estimated: false, updatedAt: nowTs };
    persistYtInstantLimitState();
  }

  return {
    now: nowTs,
    ytInstant: {
      limited: ytActive,
      status: ytActive ? (ytInstantLimitState.status || 429) : 0,
      cooldownUntil: ytActive ? ytInstantLimitState.cooldownUntil : 0,
      remainingMs: ytRemainingMs,
      estimated: ytActive ? ytInstantLimitState.estimated !== false : false
    },
    extension: {
      limited: extLimited,
      degraded: !extLimited && coolingMirrors > 0,
      coolingMirrors: coolingMirrors,
      totalMirrors: totalMirrors,
      cooldownUntil: extLimited ? extCooldownUntil : 0,
      remainingMs: extLimited ? extRemainingMs : 0
    }
  };
}

function persistMirrorCooldowns() {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.session && typeof chrome.storage.session.set === 'function') {
      const now = Date.now();
      const obj = {};
      for (const [id, until] of mirrorCooldownUntil.entries()) {
        if (until > now && mirrorCooldownIsRateLimit.get(id) === true) obj[id] = until;
      }
      chrome.storage.session.set({ [COOLDOWN_STORAGE_KEY]: obj }).catch(() => {});
    }
  } catch (e) {}
}

function markMirrorCooldown(mirrorId, nowTs = Date.now(), durationMs = RATE_LIMIT_COOLDOWN_MS, isRateLimit = durationMs >= RATE_LIMIT_COOLDOWN_MS) {
  const prev = mirrorCooldownUntil.get(mirrorId) || 0;
  const wasRateLimit = prev > nowTs && mirrorCooldownIsRateLimit.get(mirrorId) === true;
  const keepRateLimit = Boolean(isRateLimit) || wasRateLimit;
  const next = nowTs + durationMs;
  if (next > prev || (Boolean(isRateLimit) && !wasRateLimit)) {
    mirrorCooldownUntil.set(mirrorId, Math.max(prev, next));
    mirrorCooldownIsRateLimit.set(mirrorId, keepRateLimit);
    if (keepRateLimit || durationMs >= RATE_LIMIT_COOLDOWN_MS) {
      persistMirrorCooldowns();
    }
  }
}

const ALL_COOLING_PROBE_INTERVAL_MS = 30 * 1000;
let lastAllCoolingProbeTs = 0;
let allCoolingProbeCursor = 0;

function clearMirrorCooldown(mirrorId) {
  if (!mirrorCooldownUntil.has(mirrorId) && !mirrorCooldownIsRateLimit.has(mirrorId)) return;
  const wasPersisted = mirrorCooldownIsRateLimit.get(mirrorId) === true;
  mirrorCooldownUntil.delete(mirrorId);
  mirrorCooldownIsRateLimit.delete(mirrorId);
  lastAllCoolingProbeTs = 0;
  if (wasPersisted) {
    persistMirrorCooldowns();
  }
}

function resetMirrorCooldowns() {
  mirrorCooldownUntil.clear();
  mirrorCooldownIsRateLimit.clear();
  inFlightBgRequests.clear();
  lastAllCoolingProbeTs = 0;
  ytInstantLimitState = { limited: false, status: 0, cooldownUntil: 0, estimated: true, updatedAt: 0 };
  cooldownHydrated = false;
  cooldownHydrationPromise = null;
}

const TRANSLATE_MIRRORS = [
  {
    id: 'googleapis-gtx',
    supportsRomaji: true,
    buildUrl: (sl, tl, dtParams, q) =>
      `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&${dtParams}&q=${q}`,
    parse: (json) => parseGoogleTranslateResponse(json)
  },
  {
    id: 'clients5-dict',
    supportsRomaji: false,
    buildUrl: (sl, tl, _dtParams, q) =>
      `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&q=${q}`,
    parse: (json, sl) => parseClients5Response(json, sl === 'auto' ? '' : sl)
  },
  {
    id: 'google-gtx',
    supportsRomaji: true,
    buildUrl: (sl, tl, dtParams, q) =>
      `https://translate.google.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&${dtParams}&q=${q}`,
    parse: (json) => parseGoogleTranslateResponse(json)
  }
];

function getOrderedMirrorCandidates(needRomaji, now = Date.now()) {
  const orderedBase = (needRomaji === false)
    ? [...TRANSLATE_MIRRORS]
    : [
        ...TRANSLATE_MIRRORS.filter(m => m.supportsRomaji),
        ...TRANSLATE_MIRRORS.filter(m => !m.supportsRomaji)
      ];

  const active = orderedBase.filter(m => (mirrorCooldownUntil.get(m.id) || 0) <= now);
  if (active.length > 0) return active;

  return [...orderedBase].sort((a, b) => (mirrorCooldownUntil.get(a.id) || 0) - (mirrorCooldownUntil.get(b.id) || 0));
}

async function fetchWithMirrorFallback(text, targetLang, needRomaji, sourceLang) {
  await hydrateMirrorCooldowns();
  const sl = (typeof sourceLang === 'string' && sourceLang.trim()) ? sourceLang.trim() : 'auto';
  const dtParams = (needRomaji === false) ? 'dt=t' : 'dt=t&dt=rm';
  const inflightKey = `${sl}|${targetLang}|${needRomaji === false ? 0 : 1}|${text}`;
  if (inFlightBgRequests.has(inflightKey)) {
    return inFlightBgRequests.get(inflightKey);
  }

  const runPromise = (async () => {
    const safeText = String(text || '').replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '');
    let q;
    try {
      q = encodeURIComponent(safeText);
    } catch (encErr) {
      return { success: false, error: (encErr && encErr.message) ? encErr.message : 'URI encode error', rateLimited: false };
    }
    const nowTs = Date.now();
    const candidates = getOrderedMirrorCandidates(needRomaji, nowTs);
    const allCoolingDown = candidates.length > 1 && candidates.every(m => (mirrorCooldownUntil.get(m.id) || 0) > nowTs);
    const anyRateLimitedCooldown = allCoolingDown && candidates.some(m => (mirrorCooldownUntil.get(m.id) || 0) > nowTs && mirrorCooldownIsRateLimit.get(m.id) === true);
    let mirrorsToTry = candidates;
    let lastError = 'All translation mirrors failed';
    if (allCoolingDown) {
      if (lastAllCoolingProbeTs > 0 && (nowTs - lastAllCoolingProbeTs) < ALL_COOLING_PROBE_INTERVAL_MS) {
        mirrorsToTry = [];
        lastError = 'All translation mirrors cooling down';
      } else {
        lastAllCoolingProbeTs = nowTs;
        const probeIdx = allCoolingProbeCursor % candidates.length;
        allCoolingProbeCursor = (allCoolingProbeCursor + 1) % candidates.length;
        mirrorsToTry = [candidates[probeIdx]];
      }
    }

    const markRateLimitIfNeeded = (mirrorId) => {
      const tNow = Date.now();
      const alreadyActiveRl = (mirrorCooldownUntil.get(mirrorId) || 0) > tNow && mirrorCooldownIsRateLimit.get(mirrorId) === true;
      if (!allCoolingDown || !alreadyActiveRl) {
        markMirrorCooldown(mirrorId, tNow, RATE_LIMIT_COOLDOWN_MS, true);
      }
    };

    let hitRateLimit = false;
    for (const mirror of mirrorsToTry) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2200);
      try {
        const res = await fetch(mirror.buildUrl(sl, targetLang, dtParams, q), { signal: controller.signal });
        if (res.status === 429 || res.status === 403) {
          hitRateLimit = true;
          markRateLimitIfNeeded(mirror.id);
          lastError = `HTTP ${res.status} (${mirror.id})`;
          continue;
        }
        if (!res.ok) {
          if (res.status >= 500) {
            markMirrorCooldown(mirror.id, Date.now(), SOFT_FAIL_COOLDOWN_MS, false);
          }
          lastError = `HTTP ${res.status} (${mirror.id})`;
          continue;
        }
        const contentType = (res.headers && typeof res.headers.get === 'function')
          ? String(res.headers.get('content-type') || '').toLowerCase()
          : '';
        if (contentType.includes('text/html')) {
          hitRateLimit = true;
          markRateLimitIfNeeded(mirror.id);
          lastError = `HTML/CAPTCHA response (${mirror.id})`;
          continue;
        }
        let json;
        try {
          json = await res.json();
        } catch (parseErr) {
          const isSyntaxErr = (parseErr instanceof SyntaxError) || (parseErr && parseErr.name === 'SyntaxError');
          if (!isSyntaxErr || controller.signal.aborted) {
            markMirrorCooldown(mirror.id, Date.now(), SOFT_FAIL_COOLDOWN_MS, false);
            lastError = `Body timeout/network (${mirror.id})`;
            continue;
          }
          hitRateLimit = true;
          markRateLimitIfNeeded(mirror.id);
          lastError = `Invalid JSON/CAPTCHA (${mirror.id})`;
          continue;
        }
        const parsed = mirror.parse(json, sl);
        if (parsed && parsed.translation) {
          clearMirrorCooldown(mirror.id);
          return { success: true, ...parsed, mirror: mirror.id };
        }
        lastError = `Empty response (${mirror.id})`;
      } catch (err) {
        markMirrorCooldown(mirror.id, Date.now(), SOFT_FAIL_COOLDOWN_MS, false);
        lastError = (err && err.message) ? err.message : String(err);
      } finally {
        clearTimeout(timeoutId);
      }
    }
    const checkNow = Date.now();
    const allMirrorsRateLimited = TRANSLATE_MIRRORS.every(m => (mirrorCooldownUntil.get(m.id) || 0) > checkNow && mirrorCooldownIsRateLimit.get(m.id) === true);
    const isRateLimited = (hitRateLimit || anyRateLimitedCooldown) && allMirrorsRateLimited;
    let earliestCooldownUntil = 0;
    if (isRateLimited) {
      const activeUntils = TRANSLATE_MIRRORS
        .map(m => (mirrorCooldownIsRateLimit.get(m.id) === true ? (mirrorCooldownUntil.get(m.id) || 0) : 0))
        .filter(u => u > checkNow);
      earliestCooldownUntil = activeUntils.length > 0 ? Math.min(...activeUntils) : (checkNow + RATE_LIMIT_COOLDOWN_MS);
    }
    return {
      success: false,
      error: lastError,
      rateLimited: isRateLimited,
      cooldownUntil: earliestCooldownUntil
    };
  })();

  inFlightBgRequests.set(inflightKey, runPromise);
  const cleanupInFlight = () => {
    if (inFlightBgRequests.get(inflightKey) === runPromise) {
      inFlightBgRequests.delete(inflightKey);
    }
  };
  runPromise.then(cleanupInFlight, cleanupInFlight);
  return runPromise;
}

if (typeof chrome !== 'undefined' && chrome.commands && chrome.commands.onCommand) {
  chrome.commands.onCommand.addListener((command) => {
    if (command !== 'toggle_subtitle') return;
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs && tabs[0] && tabs[0].id) {
        chrome.tabs.sendMessage(tabs[0].id, { command: command }, () => {
          if (chrome.runtime && chrome.runtime.lastError) { /* ignore non-YouTube tabs */ }
        });
      }
    });
  });
}

async function handleFetchTranslationRequest(request) {
  const { text, targetLang, needRomaji, sourceLang, cacheMeta } = request || {};
  const hasCacheMeta = Boolean(bgTranslationCache && cacheMeta && cacheMeta.cacheKey && cacheMeta.segmentKey);
  if (hasCacheMeta) {
    const cached = await bgTranslationCache.get(cacheMeta.cacheKey, cacheMeta.segmentKey);
    if (cached && cached.translated) {
      return {
        success: true,
        translation: cached.translated,
        romaji: cached.romaji || '',
        sourceLang: sourceLang || '',
        mirror: 'idb-cache',
        fromCache: true
      };
    }
  }
  const runFetch = async () => {
    const res = await fetchWithMirrorFallback(text, targetLang, needRomaji, sourceLang);
    if (hasCacheMeta && res && res.success && res.translation) {
      await bgTranslationCache.set(cacheMeta.cacheKey, cacheMeta.videoId || '', cacheMeta.segmentKey, {
        translated: res.translation,
        romaji: res.romaji || ''
      });
    }
    return res;
  };
  if (hasCacheMeta) {
    return bgTranslationCache.dedupeInFlight(`${cacheMeta.cacheKey}::${cacheMeta.segmentKey}`, runFetch);
  }
  return runFetch();
}

if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (!request) return;
    if (request.action === 'fetchTranslation') {
      handleFetchTranslationRequest(request)
        .then(result => sendResponse(result))
        .catch(error => sendResponse({ success: false, error: (error && error.message) ? error.message : String(error || 'Translation error') }));
      return true; // Indicates async response
    }
    if (request.action === 'reportYtInstantLimit') {
      hydrateMirrorCooldowns()
        .then(() => sendResponse({ success: true, status: reportYtInstantLimit(request) }))
        .catch(() => sendResponse({ success: true, status: reportYtInstantLimit(request) }));
      return true;
    }
    if (request.action === 'getRateLimitStatus') {
      hydrateMirrorCooldowns()
        .then(() => sendResponse({ success: true, status: getRateLimitStatus() }))
        .catch(() => sendResponse({ success: true, status: getRateLimitStatus() }));
      return true;
    }
    if (request.action === 'cacheGet' && bgTranslationCache) {
      bgTranslationCache.get(request.cacheKey, request.segmentKey)
        .then(entry => sendResponse({ success: true, entry }))
        .catch(() => sendResponse({ success: false, entry: null }));
      return true;
    }
    if (request.action === 'cacheSet' && bgTranslationCache) {
      bgTranslationCache.set(request.cacheKey, request.videoId, request.segmentKey, request.value)
        .then(ok => sendResponse({ success: ok }))
        .catch(() => sendResponse({ success: false }));
      return true;
    }
    if (request.action === 'cacheSetMany' && bgTranslationCache) {
      bgTranslationCache.setMany(request.cacheKey, request.videoId, request.entries)
        .then(ok => sendResponse({ success: ok }))
        .catch(() => sendResponse({ success: false }));
      return true;
    }
    if (request.action === 'cachePrune' && bgTranslationCache) {
      bgTranslationCache.prune()
        .then(() => sendResponse({ success: true }))
        .catch(() => sendResponse({ success: false }));
      return true;
    }
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    joinTranslatedSegments,
    parseGoogleTranslateResponse,
    parseClients5Response,
    getOrderedMirrorCandidates,
    markMirrorCooldown,
    resetMirrorCooldowns,
    reportYtInstantLimit,
    getRateLimitStatus,
    fetchWithMirrorFallback,
    handleFetchTranslationRequest,
    bgTranslationCache
  };
}
