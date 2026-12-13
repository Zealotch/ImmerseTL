// common.js - Shared configuration, presets, theme tokens, and validator

const THEME_TOKENS = Object.freeze({
  default: {
    label: 'Glassmorphism',
    animation: 'fade',
    borderRadius: '12px',
    fontWeight: 500,
    highContrast: false
  },
  cinema: {
    label: 'Cinema',
    animation: 'fade',
    borderRadius: '4px',
    fontWeight: 700,
    highContrast: true
  },
  comicHeist: {
    label: 'Comic Heist',
    animation: 'comic-pop',
    borderRadius: '0px',
    fontWeight: 900,
    highContrast: true,
    hasPseudoBadge: true
  },
  wuwa: {
    label: 'Wuthering Waves',
    animation: 'fade',
    borderRadius: '0px',
    fontWeight: 600,
    highContrast: true
  },
  metaphor: {
    label: 'Metaphor: ReFantazio',
    animation: 'fade',
    borderRadius: '0px',
    fontWeight: 500,
    highContrast: true
  },
  medieval: {
    label: 'Fantasy Scroll (Medieval)',
    animation: 'fade',
    borderRadius: '2px',
    fontWeight: 500,
    highContrast: true
  },
  neon: {
    label: 'Neon Glow',
    animation: 'glitch',
    borderRadius: '6px',
    fontWeight: 700,
    highContrast: true
  },
  retro: {
    label: 'Retro VHS',
    animation: 'scanline',
    borderRadius: '2px',
    fontWeight: 700,
    highContrast: true
  },
  sakura: {
    label: 'Sakura',
    animation: 'float',
    borderRadius: '16px',
    fontWeight: 600,
    highContrast: false
  },
  nature: {
    label: 'Nature',
    animation: 'fade',
    borderRadius: '14px',
    fontWeight: 600,
    highContrast: false
  },
  invisible: {
    label: 'Invisible',
    animation: 'fade',
    borderRadius: '0px',
    fontWeight: 800,
    highContrast: true
  },
  gaming: {
    label: 'Gaming HUD',
    animation: 'slide',
    borderRadius: '2px 8px 8px 2px',
    fontWeight: 600,
    highContrast: true
  },
  vnClassic: {
    label: 'Visual Novel Classic',
    animation: 'fade',
    borderRadius: '6px',
    fontWeight: 500,
    highContrast: true
  },
  scifiTerminal: {
    label: 'Sci-Fi Terminal',
    animation: 'expand',
    borderRadius: '0px',
    fontWeight: 600,
    highContrast: true
  },
  mangaBubble: {
    label: 'Manga Speech Bubble',
    animation: 'comic-pop',
    borderRadius: '18px',
    fontWeight: 700,
    highContrast: true
  },
  jrpgPixel: {
    label: 'JRPG 16-Bit',
    animation: 'fade',
    borderRadius: '4px',
    fontWeight: 600,
    highContrast: true
  },
  vtuberPop: {
    label: 'Holo-Pop (VTuber)',
    animation: 'elastic-wave',
    borderRadius: '22px',
    fontWeight: 600,
    highContrast: true
  },
  editorial: {
    label: 'Editorial (A24 Minimal)',
    animation: 'blur-focus',
    borderRadius: '2px',
    fontWeight: 500,
    highContrast: true
  },
  lofiChalk: {
    label: 'Lo-Fi Chalkboard',
    animation: 'fade',
    borderRadius: '8px',
    fontWeight: 600,
    highContrast: true
  }
});

const PRESETS = Object.freeze({
  cinema: {
    key: 'cinema',
    name: 'Cinema',
    icon: '🎬',
    description: 'High contrast movie experience with solid dark backdrop',
    settings: {
      subtitleTheme: 'cinema',
      fontSize: 28,
      fontColor: '#ffffff',
      bgOpacity: 92,
      bgBlur: 0,
      translateMode: 'default',
      isSubtitleOverlayEnabled: true
    }
  },
  comicHeist: {
    key: 'comicHeist',
    name: 'Comic Heist',
    icon: '🎭',
    description: 'Stylized comic/manga look inspired by Persona 5',
    settings: {
      subtitleTheme: 'comicHeist',
      fontSize: 30,
      fontColor: '#ffffff',
      bgOpacity: 95,
      bgBlur: 0,
      translateMode: 'default',
      isSubtitleOverlayEnabled: true
    }
  },
  wuwa: {
    key: 'wuwa',
    name: 'Wuthering Waves',
    icon: '🌊',
    description: 'Sleek dark sci-fi glass with neon accents',
    settings: {
      subtitleTheme: 'wuwa',
      fontSize: 26,
      fontColor: '#ffffff',
      bgOpacity: 85,
      bgBlur: 10,
      translateMode: 'default',
      isSubtitleOverlayEnabled: true
    }
  },
  focusLearning: {
    key: 'focusLearning',
    name: 'Focus Learn',
    icon: '🎓',
    description: 'Dual subtitle with golden Romaji for language learners',
    settings: {
      subtitleTheme: 'default',
      fontSize: 26,
      fontColor: '#ffd700',
      bgOpacity: 75,
      bgBlur: 10,
      translateMode: 'dual',
      useNativeTranslation: false,
      isSubtitleOverlayEnabled: true
    }
  },
  neonCity: {
    key: 'neonCity',
    name: 'Neon City',
    icon: '🌆',
    description: 'Vibrant cyberpunk neon glow with electric cyan accents',
    settings: {
      subtitleTheme: 'neon',
      fontSize: 28,
      fontColor: '#00ffff',
      bgOpacity: 85,
      bgBlur: 6,
      translateMode: 'default',
      isSubtitleOverlayEnabled: true
    }
  },
  minimal: {
    key: 'minimal',
    name: 'Minimal Glass',
    icon: '🪟',
    description: 'Sleek frosted glass look that preserves video visibility',
    settings: {
      subtitleTheme: 'default',
      fontSize: 24,
      fontColor: '#ffffff',
      bgOpacity: 35,
      bgBlur: 14,
      translateMode: 'default',
      isSubtitleOverlayEnabled: true
    }
  },
  accessibility: {
    key: 'accessibility',
    name: 'Accessibility',
    icon: '👁️',
    description: 'Large high-visibility text on maximum opacity background',
    settings: {
      subtitleTheme: 'cinema',
      fontSize: 36,
      fontColor: '#ffd700',
      bgOpacity: 100,
      bgBlur: 0,
      translateMode: 'default',
      isSubtitleOverlayEnabled: true
    }
  }
});

const DEFAULT_SETTINGS = Object.freeze({
  isSubtitleOverlayEnabled: true,
  fontSize: 28,
  theaterFontSize: null, // null = inherit fontSize, or number (10..72) auto-saved for Theater Mode
  fullscreenFontSize: null, // null = auto-scale +25% of fontSize, or number (10..72) auto-saved for Fullscreen
  shortsFontSize: 18,
  bgOpacity: 60,
  bgBlur: 8,
  fontColor: '#ffffff',
  textGradient: 'none', // 'none' | 'gold' | 'cyber' | 'sakura' | 'crimson' | 'ice'
  fontFamily: 'default', // 'default' | 'modern' | 'anime' | 'serif' | 'mono' | 'cjk' | 'custom'
  customFontName: '',
  fontWeight: 600,
  letterSpacing: 0,
  speakerColorEnabled: true,
  subtitleTheme: 'default',
  subtitleAlign: 'center', // 'left' | 'center' | 'right'
  subtitleMaxWidth: 80, // 50..95 (%)
  subtitleMaxLines: 'auto', // 'auto' | '2' | '3'
  subtitleRadius: 'theme', // 'theme' | 'sharp' | 'rounded' | 'pill'
  subtitleTexture: 'none', // 'none' | 'grain' | 'scanline' | 'paper' | 'grid'
  uiLang: 'en',
  uiAccent: 'red',
  targetLang: 'id',
  translateMode: 'default',
  shortsTranslateMode: null, // null = inherit default, or 'default' | 'dual' independent for Shorts
  dualTopTrack: 'auto', // 'auto' | 'romaji' | 'original'
  dualSwapOrder: false,
  dualBlurTranslation: false,
  dualRefScale: 82, // 65..100 (%)
  dualRefColor: 'auto', // 'auto' | 'soft-gray' | 'warm-gold' | 'sky-cyan' | 'sakura-pink'
  animationLevel: 'full', // 'full' | 'subtle' | 'off'
  showHistory: false,
  showHoverToolbar: true,
  isFreeFloating: false,
  isPositionLocked: false,
  isShortsPositionLocked: false,
  wordGlowEnabled: true,
  ambientGlowEnabled: false,
  autoEmojiEnabled: false,
  typewriterEffect: false,
  emotionDetection: false,
  mangaSfxEnabled: false,
  useNativeTranslation: false,
  glossaryEnabled: true,
  autoDetectGlossaryPack: true,
  wuwaGlossaryEnabled: true,
  genshinGlossaryEnabled: false,
  hsrGlossaryEnabled: false,
  zzzGlossaryEnabled: false,
  arknightsGlossaryEnabled: false,
  customGlossary: [],
  channelProfiles: {},
  lastGlobalProfile: null,
  activePreset: 'custom',
  customPresets: {},
  dragX: 0,
  dragY: 0,
  fullscreenDragX: 0,
  fullscreenDragY: 0,
  minHoldTime: 'off', // 'off' | '1500' | '2500'
  translationQuality: 'balanced', // 'balanced' | 'fast' | 'accurate'
  subtitleDelayMs: '0', // '0' | '250' | '500' | '1000'
  disabledChannels: [],
  shortsDragX: 0,
  shortsDragY: 0,
  historyDragX: 0,
  historyDragY: 0,
  // Invisible theme: advanced Text Outline & Shadow
  invisibleFxEnabled: true,
  invisibleFxStyle: 'both', // 'both' | 'outline' | 'shadow'
  invisibleOutlineWidth: 2,
  invisibleOutlineColor: '#000000',
  invisibleOutlineOpacity: 100,
  invisibleShadowBlur: 6,
  invisibleShadowOffsetX: 2,
  invisibleShadowOffsetY: 2,
  invisibleShadowStrength: 2,
  invisibleShadowColor: '#000000',
  invisibleShadowOpacity: 90
});

const INVISIBLE_FX_STYLES = Object.freeze(['both', 'outline', 'shadow']);
const UI_ACCENTS = Object.freeze(['red', 'blue', 'pink', 'yellow', 'emerald', 'violet', 'cyan', 'mono']);
const SUBTITLE_ALIGNS = Object.freeze(['left', 'center', 'right']);
const SUBTITLE_MAX_LINES = Object.freeze(['auto', '2', '3']);
const SUBTITLE_RADII = Object.freeze(['theme', 'sharp', 'rounded', 'pill']);
const SUBTITLE_TEXTURES = Object.freeze(['none', 'grain', 'scanline', 'paper', 'grid']);
const DUAL_TOP_TRACKS = Object.freeze(['auto', 'romaji', 'original']);
const DUAL_REF_COLORS = Object.freeze({
  auto: '',
  'soft-gray': '#cbd5e1',
  'warm-gold': '#fde047',
  'sky-cyan': '#7dd3fc',
  'sakura-pink': '#f9a8d4'
});
const FONT_FAMILIES = Object.freeze(['default', 'modern', 'anime', 'serif', 'mono', 'cjk', 'pixel', 'scifi', 'fantasy', 'comic', 'vtuber', 'custom']);
const TEXT_GRADIENTS = Object.freeze({
  none: '',
  gold: 'linear-gradient(135deg, #fde047 0%, #f59e0b 55%, #fef08a 100%)',
  cyber: 'linear-gradient(135deg, #22d3ee 0%, #ec4899 100%)',
  sakura: 'linear-gradient(135deg, #fbcfe8 0%, #f472b6 55%, #fff1f2 100%)',
  crimson: 'linear-gradient(135deg, #ff6b6b 0%, #ff3333 55%, #fca5a5 100%)',
  ice: 'linear-gradient(135deg, #e0f2fe 0%, #38bdf8 55%, #818cf8 100%)',
  emerald: 'linear-gradient(135deg, #6ee7b7 0%, #10b981 55%, #a7f3d0 100%)',
  sunset: 'linear-gradient(135deg, #fb923c 0%, #f43f5e 55%, #fde047 100%)',
  amethyst: 'linear-gradient(135deg, #e879f9 0%, #8b5cf6 55%, #c4b5fd 100%)',
  aurora: 'linear-gradient(135deg, #2dd4bf 0%, #38bdf8 50%, #a855f7 100%)',
  chrome: 'linear-gradient(135deg, #ffffff 0%, #cbd5e1 50%, #94a3b8 100%)'
});

const SPEAKER_PALETTE_DARK = Object.freeze([
  '#7efcf0', '#ffb833', '#ff8fa3', '#a78bfa', '#34d399',
  '#38bdf8', '#f472b6', '#fde047', '#fb923c', '#93c5fd'
]);
const SPEAKER_PALETTE_LIGHT = Object.freeze([
  '#991b1b', '#1e40af', '#065f46', '#6b21a8', '#9a3412',
  '#831843', '#0f766e', '#3730a3', '#b45309', '#3f6212'
]);

function sanitizeCustomFontName(name) {
  if (typeof name !== 'string') return '';
  const cleaned = name.trim().replace(/[^a-zA-Z0-9\s\-_]/g, '').slice(0, 40).trim();
  return cleaned;
}

function resolveFontFamilyStack(fontFamily, customFontName = '') {
  const cjkFallback = "'Noto Sans JP', 'Hiragino Sans', 'Yu Gothic UI', 'Meiryo', sans-serif";
  switch (fontFamily) {
    case 'modern': return `'Inter', 'Segoe UI', 'Roboto', ${cjkFallback}`;
    case 'anime': return `'Comic Neue', 'M PLUS Rounded 1c', 'Trebuchet MS', ${cjkFallback}`;
    case 'serif': return `'Georgia', 'Palatino Linotype', 'Yu Mincho', serif`;
    case 'mono': return `'JetBrains Mono', 'Consolas', 'Courier New', monospace`;
    case 'cjk': return cjkFallback;
    case 'pixel': return `'ITL Press Start 2P', 'Consolas', monospace, ${cjkFallback}`;
    case 'scifi': return `'ITL Orbitron', 'Segoe UI', sans-serif, ${cjkFallback}`;
    case 'fantasy': return `'ITL Cinzel', 'Georgia', serif, ${cjkFallback}`;
    case 'comic': return `'ITL Bangers', 'Impact', cursive, ${cjkFallback}`;
    case 'vtuber': return `'ITL Fredoka', 'Trebuchet MS', sans-serif, ${cjkFallback}`;
    case 'custom': {
      const safe = sanitizeCustomFontName(customFontName);
      return safe ? `'${safe}', ${cjkFallback}` : `'YouTube Noto', 'Roboto', 'Inter', ${cjkFallback}`;
    }
    default: return `'YouTube Noto', 'Roboto', 'Inter', ${cjkFallback}`;
  }
}

function getSpeakerColor(speakerName, isLightTheme = false) {
  const clean = typeof speakerName === 'string' ? speakerName.trim().toLowerCase() : '';
  if (!clean) return '';
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = ((hash << 5) - hash) + clean.charCodeAt(i);
    hash |= 0;
  }
  const palette = isLightTheme ? SPEAKER_PALETTE_LIGHT : SPEAKER_PALETTE_DARK;
  return palette[Math.abs(hash) % palette.length];
}
const GLOSSARY_MAX_ENTRIES = 500;
const _glossaries = (typeof window !== 'undefined' && window.ImmerseTL_Glossaries)
  ? window.ImmerseTL_Glossaries
  : (typeof require === 'function' ? require('./data/glossaries.js') : {});
const BUILTIN_GENERAL_GLOSSARY = _glossaries.BUILTIN_GENERAL_GLOSSARY || Object.freeze([]);
const BUILTIN_WUWA_GLOSSARY = _glossaries.BUILTIN_WUWA_GLOSSARY || Object.freeze([]);
const BUILTIN_GENSHIN_GLOSSARY = _glossaries.BUILTIN_GENSHIN_GLOSSARY || Object.freeze([]);
const BUILTIN_HSR_GLOSSARY = _glossaries.BUILTIN_HSR_GLOSSARY || Object.freeze([]);
const BUILTIN_ZZZ_GLOSSARY = _glossaries.BUILTIN_ZZZ_GLOSSARY || Object.freeze([]);
const BUILTIN_ARKNIGHTS_GLOSSARY = _glossaries.BUILTIN_ARKNIGHTS_GLOSSARY || Object.freeze([]);
const BUILTIN_GLOSSARY_ENTRIES = _glossaries.BUILTIN_GLOSSARY_ENTRIES || Object.freeze([]);
const GLOSSARY_PACK_REGISTRY = _glossaries.GLOSSARY_PACK_REGISTRY || Object.freeze([]);

const _packMatcherCache = new Map();

function getPackKeywordMatcher(pack, isCaptionMode) {
  const kwList = (isCaptionMode && Array.isArray(pack.captionKeywords)) ? pack.captionKeywords : pack.keywords;
  if (!Array.isArray(kwList) || kwList.length === 0) return null;
  const key = `${pack.id}:${isCaptionMode ? 'cap' : 'meta'}`;
  if (_packMatcherCache.has(key)) return _packMatcherCache.get(key);
  const asciiParts = [];
  const nonAscii = [];
  for (const kw of kwList) {
    if (!kw || typeof kw !== 'string') continue;
    const needle = kw.toLowerCase();
    if (/^[a-z0-9\s\-']+$/.test(needle)) {
      asciiParts.push(needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    } else {
      nonAscii.push(needle);
    }
  }
  const asciiRegex = asciiParts.length > 0 ? new RegExp(`(?:^|[^a-z0-9])(?:${asciiParts.join('|')})(?:[^a-z0-9]|$)`, 'i') : null;
  const matcher = { asciiRegex, nonAscii };
  _packMatcherCache.set(key, matcher);
  return matcher;
}

function detectGlossaryPacksFromText(text, options = {}) {
  if (!text || typeof text !== 'string') return [];
  const lower = text.toLowerCase();
  const isCaptionMode = Boolean(options && options.mode === 'caption');
  const matched = [];
  for (const pack of GLOSSARY_PACK_REGISTRY) {
    if (!pack || !pack.id) continue;
    const m = getPackKeywordMatcher(pack, isCaptionMode);
    if (!m) continue;
    let hit = false;
    if (m.asciiRegex && m.asciiRegex.test(lower)) {
      hit = true;
    } else if (m.nonAscii.length > 0) {
      for (let i = 0; i < m.nonAscii.length; i++) {
        if (lower.includes(m.nonAscii[i])) {
          hit = true;
          break;
        }
      }
    }
    if (hit) matched.push(pack.id);
  }
  return matched;
}

function resolveGlossaryPackOptions(settings, autoDetectedIds = []) {
  const s = settings || {};
  const autoEnabled = s.autoDetectGlossaryPack !== false;
  const autoSet = new Set(Array.isArray(autoDetectedIds) ? autoDetectedIds : []);
  return {
    includeWuwa: (s.wuwaGlossaryEnabled !== false) || (autoEnabled && autoSet.has('wuwa')),
    includeGenshin: (s.genshinGlossaryEnabled === true) || (autoEnabled && autoSet.has('genshin')),
    includeHsr: (s.hsrGlossaryEnabled === true) || (autoEnabled && autoSet.has('hsr')),
    includeZzz: (s.zzzGlossaryEnabled === true) || (autoEnabled && autoSet.has('zzz')),
    includeArknights: (s.arknightsGlossaryEnabled === true) || (autoEnabled && autoSet.has('arknights'))
  };
}

function measureVisualCharWidth(str) {
  let width = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    // CJK, Hangul, Katakana, Hiragana, Fullwidth punctuation occupy ~1.85 Latin columns
    if (
      (code >= 0x3000 && code <= 0x9FFF) ||
      (code >= 0xAC00 && code <= 0xD7AF) ||
      (code >= 0xF900 && code <= 0xFAFF) ||
      (code >= 0xFF00 && code <= 0xFFEF)
    ) {
      width += 1.85;
    } else {
      width += 1;
    }
  }
  return width;
}

function clampLiveSubtitleLines(text, maxLines, charsPerLine = 46) {
  if (!text || typeof text !== 'string') return text || '';
  const lineLimit = Number(maxLines);
  if (lineLimit !== 2 && lineLimit !== 3) return text;

  const trimmed = text.trim();
  if (!trimmed) return '';
  const safeCharsPerLine = Math.max(22, Math.min(90, Number(charsPerLine) || 46));
  const fillRatio = lineLimit === 2 ? 0.88 : 0.90;
  const budget = Math.floor(lineLimit * safeCharsPerLine * fillRatio);

  if (measureVisualCharWidth(trimmed) <= budget) {
    return trimmed;
  }

  // Prefer keeping the newest complete clauses/sentences from the end backwards
  const clauses = trimmed.split(/(?<=[.!?。！？;；,、—])\s+|(?<=[。！？、])/).filter(Boolean);
  if (clauses.length > 1) {
    let acc = '';
    for (let i = clauses.length - 1; i >= 0; i--) {
      const part = clauses[i].trim();
      if (!part) continue;
      const sep = /[。！？、；]$/.test(part) ? '' : ' ';
      const candidate = acc ? `${part}${sep}${acc}` : part;
      if (measureVisualCharWidth(candidate) <= budget) {
        acc = candidate;
      } else {
        break;
      }
    }
    if (acc && measureVisualCharWidth(acc) >= budget * 0.42) {
      return acc;
    }
  }

  // Fallback: slice tail cleanly on word boundary (Latin/KR) or char boundary (CJK)
  const chars = Array.from(trimmed);
  let accWidth = 0;
  let startIdx = chars.length;
  for (let i = chars.length - 1; i >= 0; i--) {
    const w = measureVisualCharWidth(chars[i]);
    if (accWidth + w > budget) break;
    accWidth += w;
    startIdx = i;
  }
  let tail = chars.slice(startIdx).join('').trim();
  if (startIdx > 0 && /[A-Za-z0-9\uAC00-\uD7AF]/.test(chars[startIdx - 1]) && /[A-Za-z0-9\uAC00-\uD7AF]/.test(chars[startIdx])) {
    const firstSpace = tail.indexOf(' ');
    if (firstSpace > 0 && firstSpace < tail.length - 6) {
      tail = tail.slice(firstSpace + 1).trim();
    }
  }
  return tail || trimmed;
}

let _mergedGlossaryCacheKey = '';
let _mergedGlossaryCacheVal = null;

function getMergedGlossaryEntries(customEntries, options = {}) {
  const custom = Array.isArray(customEntries) ? customEntries : [];
  const opts = options || {};
  const incWuwa = opts.includeWuwa !== false;
  const incGenshin = opts.includeGenshin !== false;
  const incHsr = opts.includeHsr !== false;
  const incZzz = opts.includeZzz !== false;
  const incArknights = opts.includeArknights !== false;

  let customKey = '';
  for (let i = 0; i < custom.length; i++) {
    const e = custom[i];
    if (e && typeof e.source === 'string') {
      customKey += e.source + '\x00' + (e.target || '') + '\x01';
    }
  }
  const cacheKey = `${incWuwa ? 1 : 0}${incGenshin ? 1 : 0}${incHsr ? 1 : 0}${incZzz ? 1 : 0}${incArknights ? 1 : 0}|${custom.length}|${customKey}`;
  if (cacheKey === _mergedGlossaryCacheKey && _mergedGlossaryCacheVal) {
    return _mergedGlossaryCacheVal;
  }

  const builtins = [...BUILTIN_GENERAL_GLOSSARY];
  if (incWuwa) builtins.push(...BUILTIN_WUWA_GLOSSARY);
  if (incGenshin) builtins.push(...BUILTIN_GENSHIN_GLOSSARY);
  if (incHsr) builtins.push(...BUILTIN_HSR_GLOSSARY);
  if (incZzz) builtins.push(...BUILTIN_ZZZ_GLOSSARY);
  if (incArknights) builtins.push(...BUILTIN_ARKNIGHTS_GLOSSARY);
  const seen = new Set();
  const seenNormalized = new Set();
  for (const e of custom) {
    if (e && typeof e.source === 'string' && e.source.trim()) {
      const low = e.source.trim().toLowerCase();
      seen.add(low);
      seenNormalized.add(normalizeGlossaryLookupKey(low));
    }
  }
  const merged = custom.slice();
  const customCount = merged.length;
  for (const entry of builtins) {
    const low = entry.source.toLowerCase();
    if (!seen.has(low) && !seenNormalized.has(normalizeGlossaryLookupKey(low))) {
      merged.push(entry);
    }
  }
  Object.defineProperty(merged, '_customCount', { value: customCount, enumerable: false, configurable: true });
  _mergedGlossaryCacheKey = cacheKey;
  _mergedGlossaryCacheVal = merged;
  return merged;
}
const CHANNEL_PROFILE_MAX = 200;
const CHANNEL_PROFILE_KEYS = Object.freeze([
  'subtitleTheme',
  'translateMode',
  'dualTopTrack',
  'dualSwapOrder',
  'dualBlurTranslation',
  'dualRefScale',
  'dualRefColor',
  'targetLang',
  'useNativeTranslation',
  'fontColor',
  'bgOpacity',
  'bgBlur',
  'subtitleAlign',
  'subtitleMaxWidth',
  'subtitleMaxLines',
  'subtitleRadius',
  'subtitleTexture',
  'minHoldTime',
  'translationQuality',
  'subtitleDelayMs',
  'glossaryEnabled',
  'autoDetectGlossaryPack',
  'wuwaGlossaryEnabled',
  'genshinGlossaryEnabled',
  'hsrGlossaryEnabled',
  'zzzGlossaryEnabled',
  'arknightsGlossaryEnabled'
]);

function pickChannelProfileSettings(settings) {
  const src = settings || {};
  const out = {};
  for (const k of CHANNEL_PROFILE_KEYS) {
    if (src[k] !== undefined) out[k] = src[k];
  }
  return out;
}

function validateChannelProfiles(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  let count = 0;
  for (const [k, entry] of Object.entries(raw)) {
    if (count >= CHANNEL_PROFILE_MAX) break;
    if (!k || typeof k !== 'string' || !entry || typeof entry !== 'object') continue;
    const cleanKey = k.trim();
    if (!cleanKey) continue;
    const name = (typeof entry.name === 'string' && entry.name.trim()) ? entry.name.trim() : cleanKey;
    const rawSettings = (entry.settings && typeof entry.settings === 'object') ? entry.settings : {};
    const safeSub = Object.assign({}, rawSettings, { channelProfiles: {}, lastGlobalProfile: null });
    const validatedFull = validateSettings(safeSub);
    out[cleanKey] = {
      key: cleanKey,
      name,
      settings: pickChannelProfileSettings(validatedFull),
      updatedAt: typeof entry.updatedAt === 'number' ? entry.updatedAt : Date.now()
    };
    count++;
  }
  return out;
}

function encodeUtf8Base64(str) {
  const bytes = new TextEncoder().encode(String(str));
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function decodeUtf8Base64(b64) {
  const bin = atob(String(b64).trim());
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function encodeShareCode(kind, payload) {
  if (kind === 'preset') {
    const raw = (payload && typeof payload === 'object') ? payload : {};
    const srcSettings = (raw.settings && typeof raw.settings === 'object') ? raw.settings : {};
    const compact = {};
    for (const [k, v] of Object.entries(srcSettings)) {
      if (k === 'customPresets' || k === 'customGlossary' || k === 'channelProfiles' || k === 'lastGlobalProfile') continue;
      if (DEFAULT_SETTINGS[k] !== v) compact[k] = v;
    }
    const obj = { n: (typeof raw.name === 'string' && raw.name.trim()) ? raw.name.trim() : 'Shared Preset', i: raw.icon || '✨', s: compact };
    return 'ITL2-P:' + encodeUtf8Base64(JSON.stringify(obj));
  }
  if (kind === 'glossary') {
    const valid = validateGlossaryEntries(payload);
    const pairs = valid.map((e) => [e.source, e.target]);
    return 'ITL2-G:' + encodeUtf8Base64(JSON.stringify(pairs));
  }
  return '';
}

function decodeShareCode(rawCode) {
  const code = typeof rawCode === 'string' ? rawCode.trim() : '';
  if (!code) return { ok: false, error: 'EMPTY_CODE' };

  if (code.startsWith('ITL2-P:')) {
    try {
      const parsed = JSON.parse(decodeUtf8Base64(code.slice(7)));
      if (!parsed || typeof parsed !== 'object' || !parsed.s || typeof parsed.s !== 'object') {
        return { ok: false, error: 'INVALID_PRESET_CODE' };
      }
      const validated = validateSettings(parsed.s);
      const cleanSettings = {};
      for (const k of Object.keys(parsed.s)) {
        if (k in validated && k !== 'customPresets' && k !== 'customGlossary' && k !== 'channelProfiles' && k !== 'lastGlobalProfile') {
          cleanSettings[k] = validated[k];
        }
      }
      return {
        ok: true,
        kind: 'preset',
        name: (typeof parsed.n === 'string' && parsed.n.trim()) ? parsed.n.trim().slice(0, 40) : 'Shared Preset',
        icon: (typeof parsed.i === 'string' && parsed.i.trim()) ? parsed.i.trim() : '✨',
        settings: cleanSettings
      };
    } catch (e) {
      return { ok: false, error: 'INVALID_PRESET_CODE' };
    }
  }

  if (code.startsWith('ITL2-G:')) {
    try {
      const parsed = JSON.parse(decodeUtf8Base64(code.slice(7)));
      if (!Array.isArray(parsed)) return { ok: false, error: 'INVALID_GLOSSARY_CODE' };
      const mapped = parsed.map((item) => Array.isArray(item)
        ? { source: item[0], target: item[1] }
        : item);
      const entries = validateGlossaryEntries(mapped);
      if (entries.length === 0) return { ok: false, error: 'EMPTY_GLOSSARY_CODE' };
      return { ok: true, kind: 'glossary', entries };
    } catch (e) {
      return { ok: false, error: 'INVALID_GLOSSARY_CODE' };
    }
  }

  return { ok: false, error: 'UNKNOWN_PREFIX' };
}

function buildBackupPayload(settings) {
  const validated = validateSettings(settings || {});
  return {
    app: 'ImmerseTL',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: validated
  };
}

function parseBackupPayload(rawInput) {
  let parsed = rawInput;
  if (typeof rawInput === 'string') {
    try {
      parsed = JSON.parse(rawInput);
    } catch (e) {
      return { ok: false, error: 'INVALID_JSON' };
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'INVALID_FORMAT' };
  }
  if (parsed.app !== 'ImmerseTL' || !parsed.data || typeof parsed.data !== 'object' || Array.isArray(parsed.data)) {
    return { ok: false, error: 'INVALID_BACKUP_SCHEMA' };
  }
  const validated = validateSettings(parsed.data);
  validated.lastGlobalProfile = null;
  return { ok: true, data: validated };
}

function escapeGlossaryRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function validateGlossaryEntries(entries, maxEntries = GLOSSARY_MAX_ENTRIES) {
  if (!Array.isArray(entries)) return [];
  const limit = (typeof maxEntries === 'number' && maxEntries > 0) ? maxEntries : GLOSSARY_MAX_ENTRIES;
  const map = new Map();
  for (const item of entries) {
    if (!item || typeof item !== 'object') continue;
    const source = typeof item.source === 'string' ? item.source.trim() : '';
    const target = typeof item.target === 'string' ? item.target.trim() : '';
    if (!source || !target) continue;
    const key = source.toLowerCase();
    if (map.has(key)) map.delete(key);
    map.set(key, { source, target });
    if (map.size >= limit) break;
  }
  return Array.from(map.values());
}

function mergeGlossaryEntries(existing, incoming) {
  const base = validateGlossaryEntries(existing);
  const add = validateGlossaryEntries(incoming);
  const map = new Map();
  for (const item of base) map.set(item.source.toLowerCase(), item);
  for (const item of add) {
    const k = item.source.toLowerCase();
    if (map.has(k)) map.delete(k);
    map.set(k, item);
  }
  return Array.from(map.values()).slice(0, GLOSSARY_MAX_ENTRIES);
}

let _glossaryPatternCacheKey = '';
let _glossaryPatternCacheVal = null;
let _glossaryPatternLastRef = null;
let _glossaryPatternLastLen = -1;

const GLOSSARY_HANGUL_RE = /[\uAC00-\uD7AF\u1100-\u11FF]/;
const GLOSSARY_CJK_RE = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF\u3400-\u4DBF]/;
const GLOSSARY_LATIN_RE = /[A-Za-z]/;
const GLOSSARY_OTHER_RE = /[^\x00-\x7F\uAC00-\uD7AF\u1100-\u11FF\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF\u3400-\u4DBF\u3000-\u303F\uFF00-\uFFEF]/;

const GLOSSARY_DIRECT_NOUN_RE = /^[A-Z][a-z]{2,18}(?:-[A-Z][a-z]{1,12})?$/;
// Whitelist of European-phonetic proper nouns that Google NMT never translates or corrupts when
// attached to KR/JP particles. Pinyin/compound names (Jinhsi, Jianxin, Shorekeeper, Startorch, Echo)
// stay 100% protected by ZXQ tokens so Google can never mangle Jinhsi -> "Hsin" or Shorekeeper -> "Penjaga pantai".
const GLOSSARY_SAFE_DIRECT_NOUNS = new Set([
  'rinascita', 'cartethyia', 'carlotta', 'cantarella', 'camellya', 'phrolova', 'roccia',
  'brant', 'phoebe', 'calcharo', 'mortefi', 'aalto', 'galbrena', 'ciaccona', 'fleurdelys',
  'septimont', 'ragunna', 'lahai-roi', 'fractsidus', 'furina', 'neuvillette', 'arlecchino',
  'mavuika', 'fontaine', 'snezhnaya', 'penacony', 'amphoreus', 'castorice', 'acheron',
  'phaethon', 'originium', 'perlica'
]);
const GLOSSARY_EN_ONLY_DIRECT_NOUNS = new Set(['rover', 'shorekeeper']);

function isSafeDirectProperNoun(target, targetLang = '') {
  if (!target || typeof target !== 'string') return false;
  if (!GLOSSARY_DIRECT_NOUN_RE.test(target)) return false;
  const lower = target.toLowerCase();
  const baseTarget = String(targetLang || '').toLowerCase().split('-')[0];
  if (baseTarget === 'en' && GLOSSARY_EN_ONLY_DIRECT_NOUNS.has(lower)) return true;
  return GLOSSARY_SAFE_DIRECT_NOUNS.has(lower);
}

function normalizeGlossaryLookupKey(str) {
  const lower = String(str || '').toLowerCase();
  if (/[\u3040-\u30ff\u4e00-\u9fff\u3400-\u4dbf\uac00-\ud7af]/.test(lower) && !/[a-z]/.test(lower)) {
    return lower.replace(/[\s・]+/g, '');
  }
  return lower;
}
function getScriptBitmask(str) {
  let mask = 0;
  if (GLOSSARY_HANGUL_RE.test(str)) mask |= 1;
  if (GLOSSARY_CJK_RE.test(str)) mask |= 2;
  if (GLOSSARY_LATIN_RE.test(str)) mask |= 4;
  if (GLOSSARY_OTHER_RE.test(str)) mask |= 8;
  return mask;
}

function buildGlossaryPattern(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return null;

  // O(1) fast path when the exact memoized array from getMergedGlossaryEntries is reused
  if (entries === _glossaryPatternLastRef && entries.length === _glossaryPatternLastLen && _glossaryPatternCacheVal) {
    return _glossaryPatternCacheVal;
  }

  const customSourceSet = new Set();
  const customCount = typeof entries._customCount === 'number' ? entries._customCount : 0;
  for (let i = 0; i < Math.min(customCount, entries.length); i++) {
    const item = entries[i];
    if (item && typeof item.source === 'string' && item.source.trim()) {
      customSourceSet.add(item.source.trim().toLowerCase());
    }
  }

  const valid = validateGlossaryEntries(entries, 5000);
  if (valid.length === 0) return null;

  let cacheKey = `${valid.length}|${customSourceSet.size}|`;
  for (let i = 0; i < valid.length; i++) {
    cacheKey += valid[i].source + '\x00' + valid[i].target + '\x01';
  }
  if (cacheKey === _glossaryPatternCacheKey && _glossaryPatternCacheVal) {
    if (entries === _mergedGlossaryCacheVal || Object.isFrozen(entries)) {
      _glossaryPatternLastRef = entries;
      _glossaryPatternLastLen = entries.length;
    }
    return _glossaryPatternCacheVal;
  }

  const sorted = [...valid].sort((a, b) => b.source.length - a.source.length);
  const compiledItems = [];
  const normalizedLookup = new Map();

  for (let i = 0; i < sorted.length; i++) {
    const src = sorted[i].source;
    const escaped = escapeGlossaryRegex(src);
    const isAsciiWord = /^[A-Za-z0-9][A-Za-z0-9\s\-']*$/.test(src);
    const mask = getScriptBitmask(src);
    const isPureNonAscii = (mask & 3) !== 0 && (mask & 4) === 0;
    let part;
    if (isAsciiWord) {
      part = `\\b${escaped}\\b`;
    } else if (isPureNonAscii && /[\s・]/.test(src)) {
      // Allow optional whitespace in Korean compound terms (e.g. "용의 별자리" matches "용의별자리")
      // and optional middle-dot/space in Japanese terms (e.g. "歳主・角" matches "歳主角" & "歳主 角")
      part = escaped.replace(/\s+/g, '\\s*').replace(/・+/g, '[・\\s]*');
    } else {
      part = escaped;
    }
    const isCustom = customSourceSet.has(src.toLowerCase());
    compiledItems.push({ part, mask, isCustom });

    const normKey = normalizeGlossaryLookupKey(src);
    if (!normalizedLookup.has(normKey)) {
      normalizedLookup.set(normKey, sorted[i]);
    }
  }

  const matcher = {
    compiledItems,
    customSourceSet,
    maskCache: new Map(),
    lookup: new Map(sorted.map((e) => [e.source.toLowerCase(), e])),
    normalizedLookup
  };
  _glossaryPatternCacheKey = cacheKey;
  _glossaryPatternCacheVal = matcher;
  _glossaryPatternLastRef = (entries === _mergedGlossaryCacheVal || Object.isFrozen(entries)) ? entries : null;
  _glossaryPatternLastLen = _glossaryPatternLastRef ? entries.length : -1;
  return matcher;
}

function selectGlossaryRegexForText(matcher, text, options = {}) {
  if (!matcher || !text) return null;
  const textMask = getScriptBitmask(text);
  const isPrePass = Boolean(options && options.pass === 'pre');
  const skipBuiltinLatin = isPrePass && ((textMask & 3) !== 0);
  const cacheKey = (textMask << 1) | (skipBuiltinLatin ? 1 : 0);

  if (matcher.maskCache.has(cacheKey)) {
    const cachedRx = matcher.maskCache.get(cacheKey);
    if (cachedRx) cachedRx.lastIndex = 0;
    return cachedRx;
  }

  // Only include entries whose required scripts are ALL present in text (i.e. (entry.mask & ~textMask) === 0).
  // During Pre-Pass on Hangul/CJK source captions, skip pure built-in Latin/Other literal-rescue entries
  // while always preserving user custom entries.
  const parts = [];
  const items = matcher.compiledItems;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if ((it.mask & ~textMask) !== 0) continue;
    if (skipBuiltinLatin && !it.isCustom && (it.mask & 3) === 0 && (it.mask & 4) !== 0) continue;
    parts.push(it.part);
  }

  const rx = parts.length > 0 ? new RegExp(`(${parts.join('|')})`, 'gi') : null;
  matcher.maskCache.set(cacheKey, rx);
  return rx;
}

const GLOSSARY_HONORIFIC_MAP = {
  'さん': '-san',
  'ちゃん': '-chan',
  'くん': '-kun',
  'さま': '-sama',
  '様': '-sama',
  '先輩': '-senpai',
  'せんぱい': '-senpai',
  '先生': '-sensei',
  'せんせい': '-sensei',
  '님': '-nim',
  '씨': '-ssi',
  '선배': '-sunbae',
  '-san': '-san',
  '-chan': '-chan',
  '-kun': '-kun',
  '-sama': '-sama',
  '-senpai': '-senpai',
  '-sensei': '-sensei',
  '-nim': '-nim',
  '-ssi': '-ssi'
};
const GLOSSARY_HONORIFIC_SUFFIX_PATTERN = '(?:さん|ちゃん|くん|さま|様|先輩|せんぱい|先生|せんせい|님|선배|씨(?=$|[\\s.,!?~\'"’”)\\]]|[은는이가을를의도에와과로야아랑께]|한테|에게)|-(?:san|chan|kun|sama|senpai|sensei|nim|ssi)\\b)';
const GLOSSARY_HONORIFIC_PREFIX_RE = new RegExp(`^(?:\\s*)(${GLOSSARY_HONORIFIC_SUFFIX_PATTERN})`, 'i');
const GLOSSARY_TOKEN_HONORIFIC_RE = new RegExp(`(ZXQ(\\d+)QXZ)(?:\\s*)(${GLOSSARY_HONORIFIC_SUFFIX_PATTERN})`, 'gi');

function resolveGlossaryHonorific(rawHonorific, targetLang) {
  if (!rawHonorific) return '';
  const baseTgt = String(targetLang || '').toLowerCase().split('-')[0];
  if (baseTgt === 'ja' && /^(?:さん|ちゃん|くん|さま|様|先輩|せんぱい|先生|せんせい)$/.test(rawHonorific)) {
    return rawHonorific;
  }
  if (baseTgt === 'ko' && /^(?:님|씨|선배)$/.test(rawHonorific)) {
    return rawHonorific;
  }
  return GLOSSARY_HONORIFIC_MAP[rawHonorific.toLowerCase()] || '';
}

function applyGlossaryPreTranslate(text, entries, options = {}) {
  if (!text || typeof text !== 'string') return { maskedText: text || '', tokens: [] };
  const matcher = buildGlossaryPattern(entries);
  const rx = selectGlossaryRegexForText(matcher, text, options);
  if (!rx) return { maskedText: text, tokens: [] };

  const allowNaturalNouns = Boolean(options && options.naturalNouns === true);
  const targetLang = options && options.targetLang ? options.targetLang : '';
  const trimmedLen = text.trim().length;

  const tokens = [];
  let maskedText = text.replace(rx, (...args) => {
    const matched = args[0];
    const offset = args[args.length - 2];
    const fullStr = args[args.length - 1];
    const lowerMatched = matched.toLowerCase();
    const normMatched = normalizeGlossaryLookupKey(matched);
    const entry = matcher.lookup.get(lowerMatched) || (matcher.normalizedLookup && matcher.normalizedLookup.get(normMatched));
    if (!entry) return matched;
    const isCustom = matcher.customSourceSet ? (matcher.customSourceSet.has(lowerMatched) || matcher.customSourceSet.has(entry.source.toLowerCase())) : false;
    const hasTrailingHonorific = typeof fullStr === 'string' && GLOSSARY_HONORIFIC_PREFIX_RE.test(fullStr.slice(offset + matched.length));

    // Natural-Noun Injection: embed unique fantasy/character proper nouns directly into
    // multi-token KR/JP sentences so Google NMT sees real nouns instead of opaque ZXQ codes.
    if (allowNaturalNouns && !isCustom && !hasTrailingHonorific && trimmedLen > matched.length && isSafeDirectProperNoun(entry.target, targetLang)) {
      tokens.push({ token: entry.target, source: matched, target: entry.target, isDirectNoun: true });
      return entry.target;
    }

    const token = `ZXQ${tokens.length}QXZ`;
    tokens.push({ token, source: matched, target: entry.target, isDirectNoun: false });
    return token;
  });

  if (tokens.length > 0) {
    maskedText = maskedText.replace(GLOSSARY_TOKEN_HONORIFIC_RE, (full, tokenStr, idxStr, rawHon) => {
      const tok = tokens[Number(idxStr)];
      if (!tok) return full;
      const hon = resolveGlossaryHonorific(rawHon, targetLang);
      if (!hon) return full;
      tok.honorific = hon;
      tok.source = tok.source + rawHon;
      return tokenStr;
    });
  }
  return { maskedText, tokens };
}

function buildFlexibleTokenRegex(token, isDirectNoun = false) {
  if (isDirectNoun) {
    return new RegExp(`\\b${escapeGlossaryRegex(token)}\\b`, 'gi');
  }
  const m = /^ZXQ(\d+)QXZ$/i.exec(String(token || ''));
  if (m) return new RegExp(`ZXQ\\s*${m[1]}\\s*QXZ`, 'gi');
  return new RegExp(escapeGlossaryRegex(token), 'gi');
}

function applyGlossaryPostTranslate(translatedText, entries, tokens = [], options = {}) {
  if (!translatedText || typeof translatedText !== 'string') return translatedText || '';
  let out = translatedText;

  // Pass 2A: single-pass replacement for post-translation terms (e.g. bleacher -> Rover)
  const matcher = buildGlossaryPattern(entries);
  const rx = selectGlossaryRegexForText(matcher, out, Object.assign({ pass: 'post' }, options));
  if (rx) {
    out = out.replace(rx, (matched) => {
      const entry = matcher.lookup.get(matched.toLowerCase()) || (matcher.normalizedLookup && matcher.normalizedLookup.get(normalizeGlossaryLookupKey(matched)));
      return entry ? entry.target : matched;
    });
  }

  // Pass 2B: restore pre-translate tokens (ZXQ0QXZ -> target, or normalize direct proper-noun casing)
  if (Array.isArray(tokens) && tokens.length > 0) {
    for (const t of tokens) {
      if (!t || !t.token) continue;
      const replacement = t.honorific ? `${t.target}${t.honorific}` : t.target;
      out = out.replace(buildFlexibleTokenRegex(t.token, t.isDirectNoun), () => replacement);
    }
  }
  return out;
}

function restoreGlossaryRomaji(romajiText, tokens = []) {
  if (!romajiText || typeof romajiText !== 'string' || !Array.isArray(tokens) || tokens.length === 0) {
    return romajiText || '';
  }
  let out = romajiText;
  for (const t of tokens) {
    if (!t || !t.token) continue;
    out = out.replace(buildFlexibleTokenRegex(t.token, t.isDirectNoun), () => t.source);
  }
  return out;
}

function isSameSubtitleTrack(a, b) {
  if (!a || !b) return false;
  const norm = (s) => String(s).replace(/[\s.,!?;:。、！？'"“”‘’\-]/g, '').toLowerCase();
  const na = norm(a);
  const nb = norm(b);
  return Boolean(na && na === nb);
}

/**
 * Resolves the secondary/reference text for Dual Subtitle mode.
 * Returns { text, kind: 'romaji' | 'original' } or null when source & target
 * are identical so the caller collapses cleanly to a single line.
 */
function resolveDualReferenceTrack({ rawText, translation, romaji, dualTopTrack = 'auto' }) {
  const mode = DUAL_TOP_TRACKS.includes(dualTopTrack) ? dualTopTrack : 'auto';
  const cleanRomaji = typeof romaji === 'string' ? romaji.trim() : '';
  const cleanRaw = typeof rawText === 'string' ? rawText : '';

  if (mode === 'original') {
    if (cleanRaw && !isSameSubtitleTrack(cleanRaw, translation)) {
      return { text: cleanRaw, kind: 'original' };
    }
    return null;
  }

  // 'auto' or 'romaji': prefer Japanese Romaji when available, otherwise fall back to original CC
  if (cleanRomaji && !isSameSubtitleTrack(cleanRomaji, translation)) {
    return { text: cleanRomaji, kind: 'romaji' };
  }
  if (cleanRaw && !isSameSubtitleTrack(cleanRaw, translation)) {
    return { text: cleanRaw, kind: 'original' };
  }
  return null;
}

const INVISIBLE_FX_LIMITS = Object.freeze({
  invisibleOutlineWidth: Object.freeze({ min: 0, max: 8 }),
  invisibleOutlineOpacity: Object.freeze({ min: 0, max: 100 }),
  invisibleShadowBlur: Object.freeze({ min: 0, max: 30 }),
  invisibleShadowOffsetX: Object.freeze({ min: -12, max: 12 }),
  invisibleShadowOffsetY: Object.freeze({ min: -12, max: 12 }),
  invisibleShadowStrength: Object.freeze({ min: 1, max: 4 }),
  invisibleShadowOpacity: Object.freeze({ min: 0, max: 100 })
});

const INVISIBLE_FX_KEYS = Object.freeze([
  'invisibleFxEnabled',
  'invisibleFxStyle',
  'invisibleOutlineColor',
  'invisibleShadowColor',
  ...Object.keys(INVISIBLE_FX_LIMITS)
]);

function hexToRgba(hex, opacityPercent) {
  const safe = (typeof hex === 'string' && /^#[0-9A-Fa-f]{6}$/.test(hex)) ? hex : '#000000';
  const r = parseInt(safe.slice(1, 3), 16);
  const g = parseInt(safe.slice(3, 5), 16);
  const b = parseInt(safe.slice(5, 7), 16);
  const alpha = Math.round(Math.min(Math.max(Number(opacityPercent) || 0, 0), 100)) / 100;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Builds the CSS for the Invisible theme's Text Outline & Shadow from settings.
 * Pure function (no DOM) so overlay, popup preview and unit tests share one source of truth.
 * Outline uses paint-order: stroke fill, so only the OUTER half of the stroke is visible;
 * the stroke width is therefore doubled to make "N px" read as N px of visible outline.
 */
function buildInvisibleTextFx(settings) {
  const s = Object.assign({}, DEFAULT_SETTINGS, settings || {});
  const style = INVISIBLE_FX_STYLES.includes(s.invisibleFxStyle) ? s.invisibleFxStyle : 'both';
  const enabled = s.invisibleFxEnabled !== false;
  const result = { enabled, style, textShadow: 'none', strokeWidth: '0px', strokeColor: 'transparent' };
  if (!enabled) return result;

  if ((style === 'both' || style === 'outline') && s.invisibleOutlineWidth > 0 && s.invisibleOutlineOpacity > 0) {
    result.strokeWidth = `${s.invisibleOutlineWidth * 2}px`;
    result.strokeColor = hexToRgba(s.invisibleOutlineColor, s.invisibleOutlineOpacity);
  }

  if ((style === 'both' || style === 'shadow') && s.invisibleShadowOpacity > 0) {
    const layer = `${s.invisibleShadowOffsetX}px ${s.invisibleShadowOffsetY}px ${s.invisibleShadowBlur}px ${hexToRgba(s.invisibleShadowColor, s.invisibleShadowOpacity)}`;
    const layers = [];
    for (let i = 0; i < s.invisibleShadowStrength; i++) layers.push(layer);
    result.textShadow = layers.join(', ');
  }
  return result;
}

const SETTINGS_LIMITS = Object.freeze({
  fontSize: Object.freeze({ min: 10, max: 72 }),
  bgOpacity: Object.freeze({ min: 0, max: 100 }),
  bgBlur: Object.freeze({ min: 0, max: 50 }),
  fontWeight: Object.freeze({ min: 400, max: 900 }),
  letterSpacing: Object.freeze({ min: -1, max: 6 }),
  subtitleMaxWidth: Object.freeze({ min: 50, max: 95 }),
  dualRefScale: Object.freeze({ min: 65, max: 100 })
});

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function validateSettings(rawSettings) {
  const settings = (rawSettings && typeof rawSettings === 'object' && !Array.isArray(rawSettings)) ? rawSettings : {};
  return {
    isSubtitleOverlayEnabled: typeof settings.isSubtitleOverlayEnabled === 'boolean' ? settings.isSubtitleOverlayEnabled : DEFAULT_SETTINGS.isSubtitleOverlayEnabled,
    fontSize: (typeof settings.fontSize === 'number' && Number.isFinite(settings.fontSize)) ? clamp(settings.fontSize, SETTINGS_LIMITS.fontSize.min, SETTINGS_LIMITS.fontSize.max) : DEFAULT_SETTINGS.fontSize,
    theaterFontSize: (typeof settings.theaterFontSize === 'number' && Number.isFinite(settings.theaterFontSize))
      ? clamp(Math.round(settings.theaterFontSize), SETTINGS_LIMITS.fontSize.min, SETTINGS_LIMITS.fontSize.max)
      : null,
    fullscreenFontSize: (typeof settings.fullscreenFontSize === 'number' && Number.isFinite(settings.fullscreenFontSize))
      ? clamp(Math.round(settings.fullscreenFontSize), SETTINGS_LIMITS.fontSize.min, SETTINGS_LIMITS.fontSize.max)
      : null,
    shortsFontSize: (typeof settings.shortsFontSize === 'number' && Number.isFinite(settings.shortsFontSize))
      ? clamp(Math.round(settings.shortsFontSize), SETTINGS_LIMITS.fontSize.min, SETTINGS_LIMITS.fontSize.max)
      : DEFAULT_SETTINGS.shortsFontSize,
    bgOpacity: (typeof settings.bgOpacity === 'number' && Number.isFinite(settings.bgOpacity)) ? clamp(settings.bgOpacity, SETTINGS_LIMITS.bgOpacity.min, SETTINGS_LIMITS.bgOpacity.max) : DEFAULT_SETTINGS.bgOpacity,
    bgBlur: (typeof settings.bgBlur === 'number' && Number.isFinite(settings.bgBlur)) ? clamp(settings.bgBlur, SETTINGS_LIMITS.bgBlur.min, SETTINGS_LIMITS.bgBlur.max) : DEFAULT_SETTINGS.bgBlur,
    fontColor: typeof settings.fontColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(settings.fontColor) ? settings.fontColor : DEFAULT_SETTINGS.fontColor,
    textGradient: (typeof settings.textGradient === 'string' && settings.textGradient in TEXT_GRADIENTS) ? settings.textGradient : DEFAULT_SETTINGS.textGradient,
    fontFamily: FONT_FAMILIES.includes(settings.fontFamily) ? settings.fontFamily : DEFAULT_SETTINGS.fontFamily,
    customFontName: sanitizeCustomFontName(settings.customFontName),
    fontWeight: (typeof settings.fontWeight === 'number' && Number.isFinite(settings.fontWeight)) ? clamp(Math.round(settings.fontWeight / 100) * 100, SETTINGS_LIMITS.fontWeight.min, SETTINGS_LIMITS.fontWeight.max) : DEFAULT_SETTINGS.fontWeight,
    letterSpacing: (typeof settings.letterSpacing === 'number' && Number.isFinite(settings.letterSpacing)) ? clamp(Math.round(settings.letterSpacing * 2) / 2, SETTINGS_LIMITS.letterSpacing.min, SETTINGS_LIMITS.letterSpacing.max) : DEFAULT_SETTINGS.letterSpacing,
    speakerColorEnabled: typeof settings.speakerColorEnabled === 'boolean' ? settings.speakerColorEnabled : DEFAULT_SETTINGS.speakerColorEnabled,
    subtitleTheme: typeof settings.subtitleTheme === 'string' ? settings.subtitleTheme : DEFAULT_SETTINGS.subtitleTheme,
    subtitleAlign: SUBTITLE_ALIGNS.includes(settings.subtitleAlign) ? settings.subtitleAlign : DEFAULT_SETTINGS.subtitleAlign,
    subtitleMaxWidth: typeof settings.subtitleMaxWidth === 'number' && Number.isFinite(settings.subtitleMaxWidth)
      ? clamp(Math.round(settings.subtitleMaxWidth), SETTINGS_LIMITS.subtitleMaxWidth.min, SETTINGS_LIMITS.subtitleMaxWidth.max)
      : DEFAULT_SETTINGS.subtitleMaxWidth,
    subtitleMaxLines: SUBTITLE_MAX_LINES.includes(String(settings.subtitleMaxLines))
      ? String(settings.subtitleMaxLines)
      : DEFAULT_SETTINGS.subtitleMaxLines,
    subtitleRadius: SUBTITLE_RADII.includes(settings.subtitleRadius) ? settings.subtitleRadius : DEFAULT_SETTINGS.subtitleRadius,
    subtitleTexture: SUBTITLE_TEXTURES.includes(settings.subtitleTexture) ? settings.subtitleTexture : DEFAULT_SETTINGS.subtitleTexture,
    translateMode: typeof settings.translateMode === 'string' ? settings.translateMode : DEFAULT_SETTINGS.translateMode,
    shortsTranslateMode: (settings.shortsTranslateMode === 'default' || settings.shortsTranslateMode === 'dual')
      ? settings.shortsTranslateMode
      : DEFAULT_SETTINGS.shortsTranslateMode,
    translationQuality: ['balanced', 'fast', 'accurate'].includes(settings.translationQuality) ? settings.translationQuality : DEFAULT_SETTINGS.translationQuality,
    subtitleDelayMs: ['0', '250', '500', '1000'].includes(String(settings.subtitleDelayMs)) ? String(settings.subtitleDelayMs) : DEFAULT_SETTINGS.subtitleDelayMs,
    disabledChannels: Array.isArray(settings.disabledChannels)
      ? Array.from(new Set(settings.disabledChannels.filter(c => typeof c === 'string' && c.trim()).map(c => c.trim().toLowerCase()))).slice(0, 200)
      : [],
    dualTopTrack: DUAL_TOP_TRACKS.includes(settings.dualTopTrack) ? settings.dualTopTrack : DEFAULT_SETTINGS.dualTopTrack,
    dualSwapOrder: typeof settings.dualSwapOrder === 'boolean' ? settings.dualSwapOrder : DEFAULT_SETTINGS.dualSwapOrder,
    dualBlurTranslation: typeof settings.dualBlurTranslation === 'boolean' ? settings.dualBlurTranslation : DEFAULT_SETTINGS.dualBlurTranslation,
    dualRefScale: typeof settings.dualRefScale === 'number' && Number.isFinite(settings.dualRefScale)
      ? clamp(Math.round(settings.dualRefScale), SETTINGS_LIMITS.dualRefScale.min, SETTINGS_LIMITS.dualRefScale.max)
      : DEFAULT_SETTINGS.dualRefScale,
    dualRefColor: (typeof settings.dualRefColor === 'string' && settings.dualRefColor in DUAL_REF_COLORS)
      ? settings.dualRefColor
      : DEFAULT_SETTINGS.dualRefColor,
    animationLevel: ['full', 'subtle', 'slide-up', 'expand', 'slice', 'bounce', 'burn', 'ripple', 'flip', 'blur-focus', 'word-pop', 'elastic-wave', 'drop-in', 'zoom-fade', 'type-snap', 'glow-reveal', 'typewriter', 'off'].includes(settings.animationLevel) ? settings.animationLevel : DEFAULT_SETTINGS.animationLevel,
    showHistory: typeof settings.showHistory === 'boolean' ? settings.showHistory : DEFAULT_SETTINGS.showHistory,
    showHoverToolbar: typeof settings.showHoverToolbar === 'boolean' ? settings.showHoverToolbar : DEFAULT_SETTINGS.showHoverToolbar,
    isFreeFloating: typeof settings.isFreeFloating === 'boolean' ? settings.isFreeFloating : DEFAULT_SETTINGS.isFreeFloating,
    isPositionLocked: typeof settings.isPositionLocked === 'boolean' ? settings.isPositionLocked : DEFAULT_SETTINGS.isPositionLocked,
    isShortsPositionLocked: typeof settings.isShortsPositionLocked === 'boolean' ? settings.isShortsPositionLocked : DEFAULT_SETTINGS.isShortsPositionLocked,
    wordGlowEnabled: typeof settings.wordGlowEnabled === 'boolean' ? settings.wordGlowEnabled : DEFAULT_SETTINGS.wordGlowEnabled,
    ambientGlowEnabled: typeof settings.ambientGlowEnabled === 'boolean' ? settings.ambientGlowEnabled : DEFAULT_SETTINGS.ambientGlowEnabled,
    autoEmojiEnabled: typeof settings.autoEmojiEnabled === 'boolean' ? settings.autoEmojiEnabled : DEFAULT_SETTINGS.autoEmojiEnabled,
    typewriterEffect: typeof settings.typewriterEffect === 'boolean' ? settings.typewriterEffect : DEFAULT_SETTINGS.typewriterEffect,
    emotionDetection: typeof settings.emotionDetection === 'boolean' ? settings.emotionDetection : DEFAULT_SETTINGS.emotionDetection,
    mangaSfxEnabled: typeof settings.mangaSfxEnabled === 'boolean' ? settings.mangaSfxEnabled : DEFAULT_SETTINGS.mangaSfxEnabled,
    useNativeTranslation: typeof settings.useNativeTranslation === 'boolean' ? settings.useNativeTranslation : DEFAULT_SETTINGS.useNativeTranslation,
    minHoldTime: ['off', '1500', '2500'].includes(settings.minHoldTime) ? settings.minHoldTime : DEFAULT_SETTINGS.minHoldTime,
    glossaryEnabled: typeof settings.glossaryEnabled === 'boolean' ? settings.glossaryEnabled : DEFAULT_SETTINGS.glossaryEnabled,
    autoDetectGlossaryPack: typeof settings.autoDetectGlossaryPack === 'boolean' ? settings.autoDetectGlossaryPack : DEFAULT_SETTINGS.autoDetectGlossaryPack,
    wuwaGlossaryEnabled: typeof settings.wuwaGlossaryEnabled === 'boolean' ? settings.wuwaGlossaryEnabled : DEFAULT_SETTINGS.wuwaGlossaryEnabled,
    genshinGlossaryEnabled: typeof settings.genshinGlossaryEnabled === 'boolean' ? settings.genshinGlossaryEnabled : DEFAULT_SETTINGS.genshinGlossaryEnabled,
    hsrGlossaryEnabled: typeof settings.hsrGlossaryEnabled === 'boolean' ? settings.hsrGlossaryEnabled : DEFAULT_SETTINGS.hsrGlossaryEnabled,
    zzzGlossaryEnabled: typeof settings.zzzGlossaryEnabled === 'boolean' ? settings.zzzGlossaryEnabled : DEFAULT_SETTINGS.zzzGlossaryEnabled,
    arknightsGlossaryEnabled: typeof settings.arknightsGlossaryEnabled === 'boolean' ? settings.arknightsGlossaryEnabled : DEFAULT_SETTINGS.arknightsGlossaryEnabled,
    customGlossary: Array.isArray(settings.customGlossary) ? validateGlossaryEntries(settings.customGlossary) : DEFAULT_SETTINGS.customGlossary,
    channelProfiles: (settings.channelProfiles && typeof settings.channelProfiles === 'object') ? validateChannelProfiles(settings.channelProfiles) : DEFAULT_SETTINGS.channelProfiles,
    lastGlobalProfile: (settings.lastGlobalProfile && typeof settings.lastGlobalProfile === 'object' && !Array.isArray(settings.lastGlobalProfile)) ? pickChannelProfileSettings(settings.lastGlobalProfile) : null,
    uiLang: ['en', 'id', 'ja', 'ko', 'zh-CN'].includes(settings.uiLang) ? settings.uiLang : DEFAULT_SETTINGS.uiLang,
    uiAccent: UI_ACCENTS.includes(settings.uiAccent) ? settings.uiAccent : DEFAULT_SETTINGS.uiAccent,
    targetLang: typeof settings.targetLang === 'string' ? settings.targetLang : DEFAULT_SETTINGS.targetLang,
    activePreset: typeof settings.activePreset === 'string' ? settings.activePreset : DEFAULT_SETTINGS.activePreset,
    customPresets: (typeof settings.customPresets === 'object' && settings.customPresets !== null && !Array.isArray(settings.customPresets)) ? settings.customPresets : DEFAULT_SETTINGS.customPresets,
    dragX: (typeof settings.dragX === 'number' && Number.isFinite(settings.dragX)) ? settings.dragX : DEFAULT_SETTINGS.dragX,
    dragY: (typeof settings.dragY === 'number' && Number.isFinite(settings.dragY)) ? settings.dragY : DEFAULT_SETTINGS.dragY,
    fullscreenDragX: (typeof settings.fullscreenDragX === 'number' && Number.isFinite(settings.fullscreenDragX)) ? settings.fullscreenDragX : DEFAULT_SETTINGS.fullscreenDragX,
    fullscreenDragY: (typeof settings.fullscreenDragY === 'number' && Number.isFinite(settings.fullscreenDragY)) ? settings.fullscreenDragY : DEFAULT_SETTINGS.fullscreenDragY,
    shortsDragX: (typeof settings.shortsDragX === 'number' && Number.isFinite(settings.shortsDragX)) ? settings.shortsDragX : DEFAULT_SETTINGS.shortsDragX,
    shortsDragY: (typeof settings.shortsDragY === 'number' && Number.isFinite(settings.shortsDragY)) ? settings.shortsDragY : DEFAULT_SETTINGS.shortsDragY,
    historyDragX: (typeof settings.historyDragX === 'number' && Number.isFinite(settings.historyDragX)) ? settings.historyDragX : DEFAULT_SETTINGS.historyDragX,
    historyDragY: (typeof settings.historyDragY === 'number' && Number.isFinite(settings.historyDragY)) ? settings.historyDragY : DEFAULT_SETTINGS.historyDragY,
    invisibleFxEnabled: typeof settings.invisibleFxEnabled === 'boolean' ? settings.invisibleFxEnabled : DEFAULT_SETTINGS.invisibleFxEnabled,
    invisibleFxStyle: INVISIBLE_FX_STYLES.includes(settings.invisibleFxStyle) ? settings.invisibleFxStyle : DEFAULT_SETTINGS.invisibleFxStyle,
    invisibleOutlineColor: typeof settings.invisibleOutlineColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(settings.invisibleOutlineColor) ? settings.invisibleOutlineColor : DEFAULT_SETTINGS.invisibleOutlineColor,
    invisibleShadowColor: typeof settings.invisibleShadowColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(settings.invisibleShadowColor) ? settings.invisibleShadowColor : DEFAULT_SETTINGS.invisibleShadowColor,
    ...Object.fromEntries(Object.entries(INVISIBLE_FX_LIMITS).map(([key, lim]) => [
      key,
      typeof settings[key] === 'number' && Number.isFinite(settings[key]) ? clamp(Math.round(settings[key]), lim.min, lim.max) : DEFAULT_SETTINGS[key]
    ]))
  };
}

const ImmerseTL_Common = {
  PRESETS,
  THEME_TOKENS,
  DEFAULT_SETTINGS,
  SETTINGS_LIMITS,
  INVISIBLE_FX_LIMITS,
  INVISIBLE_FX_KEYS,
  INVISIBLE_FX_STYLES,
  UI_ACCENTS,
  SUBTITLE_ALIGNS,
  SUBTITLE_MAX_LINES,
  SUBTITLE_RADII,
  SUBTITLE_TEXTURES,
  DUAL_TOP_TRACKS,
  DUAL_REF_COLORS,
  GLOSSARY_MAX_ENTRIES,
  BUILTIN_GENERAL_GLOSSARY,
  BUILTIN_WUWA_GLOSSARY,
  BUILTIN_GENSHIN_GLOSSARY,
  BUILTIN_HSR_GLOSSARY,
  BUILTIN_ZZZ_GLOSSARY,
  BUILTIN_ARKNIGHTS_GLOSSARY,
  GLOSSARY_PACK_REGISTRY,
  BUILTIN_GLOSSARY_ENTRIES,
  detectGlossaryPacksFromText,
  resolveGlossaryPackOptions,
  clampLiveSubtitleLines,
  getMergedGlossaryEntries,
  CHANNEL_PROFILE_KEYS,
  CHANNEL_PROFILE_MAX,
  pickChannelProfileSettings,
  validateChannelProfiles,
  buildBackupPayload,
  parseBackupPayload,
  FONT_FAMILIES,
  TEXT_GRADIENTS,
  sanitizeCustomFontName,
  resolveFontFamilyStack,
  getSpeakerColor,
  encodeShareCode,
  decodeShareCode,
  validateGlossaryEntries,
  mergeGlossaryEntries,
  isSafeDirectProperNoun,
  applyGlossaryPreTranslate,
  applyGlossaryPostTranslate,
  restoreGlossaryRomaji,
  isSameSubtitleTrack,
  resolveDualReferenceTrack,
  buildInvisibleTextFx,
  hexToRgba,
  validateSettings,
  clamp
};

// Support for both ES modules, CommonJS, and global script loading
if (typeof window !== 'undefined') {
  window.ImmerseTL_Common = ImmerseTL_Common;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = ImmerseTL_Common;
}
