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
  bgOpacity: 60,
  bgBlur: 8,
  fontColor: '#ffffff',
  subtitleTheme: 'default',
  uiLang: 'en',
  targetLang: 'id',
  translateMode: 'default',
  dualTopTrack: 'auto', // 'auto' | 'romaji' | 'original'
  dualSwapOrder: false,
  dualBlurTranslation: false,
  animationLevel: 'full', // 'full' | 'subtle' | 'off'
  showHistory: false,
  isFreeFloating: false,
  isPositionLocked: false,
  wordGlowEnabled: true,
  ambientGlowEnabled: false,
  autoEmojiEnabled: false,
  typewriterEffect: false,
  emotionDetection: false,
  mangaSfxEnabled: false,
  useNativeTranslation: false,
  glossaryEnabled: true,
  customGlossary: [],
  channelProfiles: {},
  lastGlobalProfile: null,
  activePreset: 'custom',
  customPresets: {},
  dragX: 0,
  dragY: 0,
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
const DUAL_TOP_TRACKS = Object.freeze(['auto', 'romaji', 'original']);
const GLOSSARY_MAX_ENTRIES = 500;
const CHANNEL_PROFILE_MAX = 200;
const CHANNEL_PROFILE_KEYS = Object.freeze([
  'subtitleTheme',
  'translateMode',
  'dualTopTrack',
  'dualSwapOrder',
  'dualBlurTranslation',
  'targetLang',
  'useNativeTranslation',
  'fontColor',
  'bgOpacity',
  'bgBlur',
  'glossaryEnabled'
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

function validateGlossaryEntries(entries) {
  if (!Array.isArray(entries)) return [];
  const map = new Map();
  for (const item of entries) {
    if (!item || typeof item !== 'object') continue;
    const source = typeof item.source === 'string' ? item.source.trim() : '';
    const target = typeof item.target === 'string' ? item.target.trim() : '';
    if (!source || !target) continue;
    const key = source.toLowerCase();
    if (map.has(key)) map.delete(key);
    map.set(key, { source, target });
    if (map.size >= GLOSSARY_MAX_ENTRIES) break;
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

function buildGlossaryPattern(entries) {
  const valid = validateGlossaryEntries(entries);
  if (valid.length === 0) return null;
  const sorted = [...valid].sort((a, b) => b.source.length - a.source.length);
  const parts = sorted.map((entry) => {
    const escaped = escapeGlossaryRegex(entry.source);
    const isAsciiWord = /^[A-Za-z0-9][A-Za-z0-9\s\-']*$/.test(entry.source);
    return isAsciiWord ? `\\b${escaped}\\b` : escaped;
  });
  return {
    regex: new RegExp(`(${parts.join('|')})`, 'gi'),
    lookup: new Map(sorted.map((e) => [e.source.toLowerCase(), e]))
  };
}

function applyGlossaryPreTranslate(text, entries) {
  if (!text || typeof text !== 'string') return { maskedText: text || '', tokens: [] };
  const matcher = buildGlossaryPattern(entries);
  if (!matcher) return { maskedText: text, tokens: [] };

  const tokens = [];
  const maskedText = text.replace(matcher.regex, (matched) => {
    const entry = matcher.lookup.get(matched.toLowerCase());
    if (!entry) return matched;
    const token = `ZXQ${tokens.length}QXZ`;
    tokens.push({ token, source: matched, target: entry.target });
    return token;
  });
  return { maskedText, tokens };
}

function applyGlossaryPostTranslate(translatedText, entries, tokens = []) {
  if (!translatedText || typeof translatedText !== 'string') return translatedText || '';
  let out = translatedText;

  // Pass 2A: single-pass replacement for post-translation terms (e.g. bleacher -> Rover)
  const matcher = buildGlossaryPattern(entries);
  if (matcher) {
    out = out.replace(matcher.regex, (matched) => {
      const entry = matcher.lookup.get(matched.toLowerCase());
      return entry ? entry.target : matched;
    });
  }

  // Pass 2B: restore pre-translate tokens (ZXQ0QXZ -> target)
  if (Array.isArray(tokens) && tokens.length > 0) {
    for (const t of tokens) {
      if (!t || !t.token) continue;
      const tokenRe = new RegExp(escapeGlossaryRegex(t.token), 'gi');
      out = out.replace(tokenRe, t.target);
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
    const tokenRe = new RegExp(escapeGlossaryRegex(t.token), 'gi');
    out = out.replace(tokenRe, t.source);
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
  bgBlur: Object.freeze({ min: 0, max: 50 })
});

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function validateSettings(settings) {
  return {
    isSubtitleOverlayEnabled: typeof settings.isSubtitleOverlayEnabled === 'boolean' ? settings.isSubtitleOverlayEnabled : DEFAULT_SETTINGS.isSubtitleOverlayEnabled,
    fontSize: typeof settings.fontSize === 'number' ? clamp(settings.fontSize, SETTINGS_LIMITS.fontSize.min, SETTINGS_LIMITS.fontSize.max) : DEFAULT_SETTINGS.fontSize,
    bgOpacity: typeof settings.bgOpacity === 'number' ? clamp(settings.bgOpacity, SETTINGS_LIMITS.bgOpacity.min, SETTINGS_LIMITS.bgOpacity.max) : DEFAULT_SETTINGS.bgOpacity,
    bgBlur: typeof settings.bgBlur === 'number' ? clamp(settings.bgBlur, SETTINGS_LIMITS.bgBlur.min, SETTINGS_LIMITS.bgBlur.max) : DEFAULT_SETTINGS.bgBlur,
    fontColor: typeof settings.fontColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(settings.fontColor) ? settings.fontColor : DEFAULT_SETTINGS.fontColor,
    subtitleTheme: typeof settings.subtitleTheme === 'string' ? settings.subtitleTheme : DEFAULT_SETTINGS.subtitleTheme,
    translateMode: typeof settings.translateMode === 'string' ? settings.translateMode : DEFAULT_SETTINGS.translateMode,
    dualTopTrack: DUAL_TOP_TRACKS.includes(settings.dualTopTrack) ? settings.dualTopTrack : DEFAULT_SETTINGS.dualTopTrack,
    dualSwapOrder: typeof settings.dualSwapOrder === 'boolean' ? settings.dualSwapOrder : DEFAULT_SETTINGS.dualSwapOrder,
    dualBlurTranslation: typeof settings.dualBlurTranslation === 'boolean' ? settings.dualBlurTranslation : DEFAULT_SETTINGS.dualBlurTranslation,
    animationLevel: ['full', 'subtle', 'slide-up', 'expand', 'slice', 'bounce', 'burn', 'ripple', 'flip', 'off'].includes(settings.animationLevel) ? settings.animationLevel : DEFAULT_SETTINGS.animationLevel,
    showHistory: typeof settings.showHistory === 'boolean' ? settings.showHistory : DEFAULT_SETTINGS.showHistory,
    isFreeFloating: typeof settings.isFreeFloating === 'boolean' ? settings.isFreeFloating : DEFAULT_SETTINGS.isFreeFloating,
    isPositionLocked: typeof settings.isPositionLocked === 'boolean' ? settings.isPositionLocked : DEFAULT_SETTINGS.isPositionLocked,
    wordGlowEnabled: typeof settings.wordGlowEnabled === 'boolean' ? settings.wordGlowEnabled : DEFAULT_SETTINGS.wordGlowEnabled,
    ambientGlowEnabled: typeof settings.ambientGlowEnabled === 'boolean' ? settings.ambientGlowEnabled : DEFAULT_SETTINGS.ambientGlowEnabled,
    autoEmojiEnabled: typeof settings.autoEmojiEnabled === 'boolean' ? settings.autoEmojiEnabled : DEFAULT_SETTINGS.autoEmojiEnabled,
    typewriterEffect: typeof settings.typewriterEffect === 'boolean' ? settings.typewriterEffect : DEFAULT_SETTINGS.typewriterEffect,
    emotionDetection: typeof settings.emotionDetection === 'boolean' ? settings.emotionDetection : DEFAULT_SETTINGS.emotionDetection,
    mangaSfxEnabled: typeof settings.mangaSfxEnabled === 'boolean' ? settings.mangaSfxEnabled : DEFAULT_SETTINGS.mangaSfxEnabled,
    useNativeTranslation: typeof settings.useNativeTranslation === 'boolean' ? settings.useNativeTranslation : DEFAULT_SETTINGS.useNativeTranslation,
    glossaryEnabled: typeof settings.glossaryEnabled === 'boolean' ? settings.glossaryEnabled : DEFAULT_SETTINGS.glossaryEnabled,
    customGlossary: Array.isArray(settings.customGlossary) ? validateGlossaryEntries(settings.customGlossary) : DEFAULT_SETTINGS.customGlossary,
    channelProfiles: (settings.channelProfiles && typeof settings.channelProfiles === 'object') ? validateChannelProfiles(settings.channelProfiles) : DEFAULT_SETTINGS.channelProfiles,
    lastGlobalProfile: (settings.lastGlobalProfile && typeof settings.lastGlobalProfile === 'object' && !Array.isArray(settings.lastGlobalProfile)) ? pickChannelProfileSettings(settings.lastGlobalProfile) : null,
    uiLang: ['en', 'id', 'ja', 'ko', 'zh-CN'].includes(settings.uiLang) ? settings.uiLang : DEFAULT_SETTINGS.uiLang,
    targetLang: typeof settings.targetLang === 'string' ? settings.targetLang : DEFAULT_SETTINGS.targetLang,
    activePreset: typeof settings.activePreset === 'string' ? settings.activePreset : DEFAULT_SETTINGS.activePreset,
    customPresets: typeof settings.customPresets === 'object' && settings.customPresets !== null ? settings.customPresets : DEFAULT_SETTINGS.customPresets,
    dragX: typeof settings.dragX === 'number' ? settings.dragX : DEFAULT_SETTINGS.dragX,
    dragY: typeof settings.dragY === 'number' ? settings.dragY : DEFAULT_SETTINGS.dragY,
    historyDragX: typeof settings.historyDragX === 'number' ? settings.historyDragX : DEFAULT_SETTINGS.historyDragX,
    historyDragY: typeof settings.historyDragY === 'number' ? settings.historyDragY : DEFAULT_SETTINGS.historyDragY,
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
  DUAL_TOP_TRACKS,
  GLOSSARY_MAX_ENTRIES,
  CHANNEL_PROFILE_KEYS,
  CHANNEL_PROFILE_MAX,
  pickChannelProfileSettings,
  validateChannelProfiles,
  buildBackupPayload,
  parseBackupPayload,
  validateGlossaryEntries,
  mergeGlossaryEntries,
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
