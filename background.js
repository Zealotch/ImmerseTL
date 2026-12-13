// background.js
console.log("[ImmerseTL] Background Service Worker Loaded");

/**
 * Parses Google Translate single endpoint JSON response into clean translation,
 * romaji (for Japanese), and detected source language without leaking trailing
 * romanization-only segments into the translation text.
 */
function parseGoogleTranslateResponse(json) {
  if (!Array.isArray(json)) {
    return { translation: "", romaji: "", sourceLang: "" };
  }

  let translation = "";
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
        translation += seg[0];
      }
    }
  }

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
    const trans = parts.join(' ').trim();
    if (trans) {
      return { translation: trans, romaji: "", sourceLang: detectedSl || fallbackSl };
    }
  }
  if (json.sentences && Array.isArray(json.sentences)) {
    const trans = json.sentences.map(s => (s && s.trans) ? s.trans : '').join('').trim();
    return { translation: trans, romaji: "", sourceLang: json.src || fallbackSl };
  }
  return { translation: "", romaji: "", sourceLang: fallbackSl };
}

const RATE_LIMIT_COOLDOWN_MS = 5 * 60 * 1000;
const COOLDOWN_STORAGE_KEY = 'itlMirrorCooldowns';
const mirrorCooldownUntil = new Map();
let cooldownHydrated = false;

let cooldownHydrationPromise = null;

async function hydrateMirrorCooldowns() {
  if (cooldownHydrated) return;
  if (cooldownHydrationPromise) return cooldownHydrationPromise;
  cooldownHydrationPromise = (async () => {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.session && typeof chrome.storage.session.get === 'function') {
        const data = await chrome.storage.session.get(COOLDOWN_STORAGE_KEY);
        const saved = data && data[COOLDOWN_STORAGE_KEY];
        if (saved && typeof saved === 'object') {
          const now = Date.now();
          for (const [id, until] of Object.entries(saved)) {
            if (typeof until === 'number' && until > now) {
              mirrorCooldownUntil.set(id, Math.max(mirrorCooldownUntil.get(id) || 0, until));
            }
          }
        }
      }
      cooldownHydrated = true;
    } catch (e) {} finally {
      cooldownHydrationPromise = null;
    }
  })();
  return cooldownHydrationPromise;
}

function persistMirrorCooldowns() {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.session && typeof chrome.storage.session.set === 'function') {
      const now = Date.now();
      const obj = {};
      for (const [id, until] of mirrorCooldownUntil.entries()) {
        if (until > now) obj[id] = until;
      }
      chrome.storage.session.set({ [COOLDOWN_STORAGE_KEY]: obj }).catch(() => {});
    }
  } catch (e) {}
}

function markMirrorCooldown(mirrorId, nowTs = Date.now()) {
  mirrorCooldownUntil.set(mirrorId, nowTs + RATE_LIMIT_COOLDOWN_MS);
  persistMirrorCooldowns();
}

function resetMirrorCooldowns() {
  mirrorCooldownUntil.clear();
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
  const q = encodeURIComponent(text);
  const nowTs = Date.now();
  const candidates = getOrderedMirrorCandidates(needRomaji, nowTs);
  const allCoolingDown = candidates.length > 1 && candidates.every(m => (mirrorCooldownUntil.get(m.id) || 0) > nowTs);
  const mirrorsToTry = allCoolingDown ? candidates.slice(0, 1) : candidates;

  let lastError = 'All translation mirrors failed';
  let hitRateLimit = false;
  for (const mirror of mirrorsToTry) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2200);
    try {
      const res = await fetch(mirror.buildUrl(sl, targetLang, dtParams, q), { signal: controller.signal });
      if (res.status === 429 || res.status === 403) {
        hitRateLimit = true;
        markMirrorCooldown(mirror.id);
        lastError = `HTTP ${res.status} (${mirror.id})`;
        continue;
      }
      if (!res.ok) {
        lastError = `HTTP ${res.status} (${mirror.id})`;
        continue;
      }
      const contentType = (res.headers && typeof res.headers.get === 'function')
        ? String(res.headers.get('content-type') || '').toLowerCase()
        : '';
      if (contentType.includes('text/html')) {
        hitRateLimit = true;
        markMirrorCooldown(mirror.id);
        lastError = `HTML/CAPTCHA response (${mirror.id})`;
        continue;
      }
      let json;
      try {
        json = await res.json();
      } catch (parseErr) {
        hitRateLimit = true;
        markMirrorCooldown(mirror.id);
        lastError = `Invalid JSON/CAPTCHA (${mirror.id})`;
        continue;
      }
      const parsed = mirror.parse(json, sl);
      if (parsed && parsed.translation) {
        return { success: true, ...parsed, mirror: mirror.id };
      }
      lastError = `Empty response (${mirror.id})`;
    } catch (err) {
      lastError = (err && err.message) ? err.message : String(err);
    } finally {
      clearTimeout(timeoutId);
    }
  }
  return { success: false, error: lastError, rateLimited: hitRateLimit };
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

if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (!request) return;
    if (request.action === 'fetchTranslation') {
      const { text, targetLang, needRomaji, sourceLang } = request;
      fetchWithMirrorFallback(text, targetLang, needRomaji, sourceLang)
        .then(result => sendResponse(result))
        .catch(error => sendResponse({ success: false, error: error.message }));
      return true; // Indicates async response
    }
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    parseGoogleTranslateResponse,
    parseClients5Response,
    getOrderedMirrorCandidates,
    markMirrorCooldown,
    resetMirrorCooldowns,
    fetchWithMirrorFallback
  };
}
