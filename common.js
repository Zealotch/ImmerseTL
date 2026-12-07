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
  wuwaGlossaryEnabled: true,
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
const BUILTIN_GENERAL_GLOSSARY = Object.freeze([
  { source: '原神', target: 'Genshin Impact' },
  { source: '崩壊スターレイル', target: 'Honkai: Star Rail' },
  { source: 'スタレ', target: 'Honkai: Star Rail' },
  { source: '崩坏：星穹铁道', target: 'Honkai: Star Rail' },
  { source: 'ゼンレスゾーンゼロ', target: 'Zenless Zone Zero' },
  { source: 'ゼンゼロ', target: 'Zenless Zone Zero' },
  { source: '绝区零', target: 'Zenless Zone Zero' },
  { source: 'ブルーアーカイブ', target: 'Blue Archive' },
  { source: 'ブルアカ', target: 'Blue Archive' },
  { source: 'アークナイツ', target: 'Arknights' },
  { source: '明日方舟', target: 'Arknights' },
  { source: 'エンドフィールド', target: 'Arknights: Endfield' },
  { source: '配信', target: 'livestream' },
  { source: '切り抜き', target: 'clip' },
  { source: 'スパチャ', target: 'Super Chat' },
  { source: 'てぇてぇ', target: 'precious' }
]);

const BUILTIN_WUWA_GLOSSARY = Object.freeze([
  { source: '鳴潮', target: 'Wuthering Waves' },
  { source: 'めいちょう', target: 'Wuthering Waves' },
  { source: 'メイチョウ', target: 'Wuthering Waves' },
  { source: '鸣潮', target: 'Wuthering Waves' },
  { source: 'meichou', target: 'Wuthering Waves' },
  // Wuthering Waves (WuWa) Lore & Combat Terms
  { source: '漂泊者', target: 'Rover' },
  { source: '音骸', target: 'Echo' },
  { source: '共鳴者', target: 'Resonator' },
  { source: '共鸣者', target: 'Resonator' },
  { source: '共鳴解放', target: 'Resonance Liberation' },
  { source: '共鸣解放', target: 'Resonance Liberation' },
  { source: '共鳴スキル', target: 'Resonance Skill' },
  { source: '共鳴回路', target: 'Forte Circuit' },
  { source: '変奏スキル', target: 'Intro Skill' },
  { source: '終奏スキル', target: 'Outro Skill' },
  { source: '残像', target: 'Tacet Discord' },
  { source: '黒海岸', target: 'Black Shores' },
  { source: 'ブラックショア', target: 'Black Shores' },
  { source: '今州', target: 'Jinzhou' },
  { source: 'リナシータ', target: 'Rinascita' },
  { source: '黎那汐塔', target: 'Rinascita' },
  { source: 'ラグーナ', target: 'Ragunna' },
  { source: 'ソラリス', target: 'Solaris-3' },
  { source: '歳主', target: 'Sentinel' },
  { source: '鳴式', target: 'Threnodian' },
  // Wuthering Waves (WuWa) Characters
  { source: '今汐', target: 'Jinhsi' },
  { source: 'コンシ', target: 'Jinhsi' },
  { source: '長離', target: 'Changli' },
  { source: '长离', target: 'Changli' },
  { source: '忌炎', target: 'Jiyan' },
  { source: '吟霖', target: 'Yinlin' },
  { source: 'インリン', target: 'Yinlin' },
  { source: '相里要', target: 'Xiangli Yao' },
  { source: '折枝', target: 'Zhezhi' },
  { source: 'ショアキーパー', target: 'Shorekeeper' },
  { source: '守岸人', target: 'Shorekeeper' },
  { source: 'カルロッタ', target: 'Carlotta' },
  { source: '珂莱塔', target: 'Carlotta' },
  { source: 'カンタレラ', target: 'Cantarella' },
  { source: '坎特蕾拉', target: 'Cantarella' },
  { source: 'ザンニー', target: 'Zani' },
  { source: '赞妮', target: 'Zani' },
  { source: 'カルテジア', target: 'Cartethyia' },
  { source: '卡提希娅', target: 'Cartethyia' },
  { source: 'フルールドリス', target: 'Fleurdelys' },
  { source: 'シャコンヌ', target: 'Ciaccona' },
  { source: '夏空', target: 'Ciaccona' },
  { source: 'フィービー', target: 'Phoebe' },
  { source: '菲比', target: 'Phoebe' },
  { source: 'ブラント', target: 'Brant' },
  { source: '布兰特', target: 'Brant' },
  { source: 'ロココ', target: 'Roccia' },
  { source: '洛可可', target: 'Roccia' },
  // Wuthering Waves (WuWa) World, Regions, Factions & Mechanics
  { source: '瑝瓏', target: 'Huanglong' },
  { source: '瑝珑', target: 'Huanglong' },
  { source: '乗霄山', target: 'Mt. Firmament' },
  { source: '乘霄山', target: 'Mt. Firmament' },
  { source: 'セブンヒルズ', target: 'Septimont' },
  { source: '七丘', target: 'Septimont' },
  { source: 'アヴィノレーム', target: 'Avinoleum' },
  { source: '阿维纽林', target: 'Avinoleum' },
  { source: '残星組織', target: 'Fractsidus' },
  { source: '残星会', target: 'Fractsidus' },
  { source: 'モンテリ', target: 'Montelli' },
  { source: '莫塔里', target: 'Montelli' },
  { source: 'フィサリア', target: 'Fisalia' },
  { source: '翡萨烈', target: 'Fisalia' },
  { source: '愚者の劇団', target: 'Troupe of Fools' },
  { source: '愚人剧团', target: 'Troupe of Fools' },
  { source: '音匣', target: 'Sonance Casket' },
  { source: '無音区', target: 'Tacet Field' },
  { source: '无音区', target: 'Tacet Field' },
  { source: 'ソノラ', target: 'Sonoro Sphere' },
  { source: '索诺拉', target: 'Sonoro Sphere' },
  { source: '海蝕現象', target: 'Waveworn Phenomenon' },
  { source: 'オーバークロック', target: 'Overclock' },
  { source: '星声', target: 'Astrite' },
  { source: '逆境深塔', target: 'Tower of Adversity' },
  { source: 'ホロタクティクス', target: 'Tactical Hologram' },
  { source: 'アブ', target: 'Abby' },
  { source: '歳主・角', target: 'Sentinel Jué' },
  { source: 'インペラトル', target: 'Imperator' },
  { source: '英白拉多', target: 'Imperator' },
  { source: '無妄者', target: 'Dreamless' },
  { source: '无妄者', target: 'Dreamless' },
  { source: 'レビヤタン', target: 'Leviathan' },
  { source: '利维亚坦', target: 'Leviathan' },
  // Wuthering Waves (WuWa) 1.0 - 1.4 Characters
  { source: 'ヤンヤン', target: 'Yangyang' },
  { source: '秧秧', target: 'Yangyang' },
  { source: '熾霞', target: 'Chixia' },
  { source: '炽霞', target: 'Chixia' },
  { source: '白芷', target: 'Baizhi' },
  { source: '散華', target: 'Sanhua' },
  { source: '散华', target: 'Sanhua' },
  { source: 'カカロ', target: 'Calcharo' },
  { source: '卡卡罗', target: 'Calcharo' },
  { source: 'ヴェリーナ', target: 'Verina' },
  { source: '维里奈', target: 'Verina' },
  { source: 'アンコ', target: 'Encore' },
  { source: '安可', target: 'Encore' },
  { source: '鑑心', target: 'Jianxin' },
  { source: '鉴心', target: 'Jianxin' },
  { source: '凌陽', target: 'Lingyang' },
  { source: '凌阳', target: 'Lingyang' },
  { source: '丹瑾', target: 'Danjin' },
  { source: 'モルトフィー', target: 'Mortefi' },
  { source: '莫特斐', target: 'Mortefi' },
  { source: 'アールト', target: 'Aalto' },
  { source: '秋水', target: 'Aalto' },
  { source: '淵武', target: 'Yuanwu' },
  { source: '渊武', target: 'Yuanwu' },
  { source: '桃祈', target: 'Taoqi' },
  { source: '釉瑚', target: 'Youhu' },
  { source: '灯灯', target: 'Lumi' },
  { source: 'スカー', target: 'Scar' },
  { source: '伤痕', target: 'Scar' },
  { source: 'クリストフォロ', target: 'Cristoforo' },
  { source: '克里斯托弗', target: 'Cristoforo' },
  // Wuthering Waves (WuWa) 2.4 - 3.x Characters (Latest)
  { source: 'ルパ', target: 'Lupa' },
  { source: '露帕', target: 'Lupa' },
  { source: 'フローヴァ', target: 'Phrolova' },
  { source: '弗洛洛', target: 'Phrolova' },
  { source: 'オーガスタ', target: 'Augusta' },
  { source: '奥古斯塔', target: 'Augusta' },
  { source: 'ユーノ', target: 'Iuno' },
  { source: '尤诺', target: 'Iuno' },
  { source: 'ガルブレーナ', target: 'Galbrena' },
  { source: '嘉贝莉娜', target: 'Galbrena' },
  { source: 'モーニエ', target: 'Mornye' },
  { source: '莫宁', target: 'Mornye' },
  { source: 'リンナイ', target: 'Lynae' },
  { source: '琳奈', target: 'Lynae' },
  { source: '朽叶千咲', target: 'Chisa' },
  { source: '千咲', target: 'Chisa' },
  { source: '仇遠', target: 'Qiuyuan' },
  { source: '仇远', target: 'Qiuyuan' },
  // Wuthering Waves (WuWa) 3.1 - 3.4+ Lahai-Roi & Startorch Academy
  { source: 'ラハイロイ', target: 'Lahai-Roi' },
  { source: '拉海洛', target: 'Lahai-Roi' },
  { source: 'スタートーチ学園', target: 'Startorch Academy' },
  { source: '星炬学院', target: 'Startorch Academy' },
  { source: 'スペーストレック', target: 'Spacetrek Collective' },
  { source: '星际远航', target: 'Spacetrek Collective' },
  { source: 'エメス', target: 'Aemeath' },
  { source: 'アメト', target: 'Aemeath' },
  { source: '艾米斯', target: 'Aemeath' },
  { source: 'リューク・ヘルセン', target: 'Luuk Herssen' },
  { source: 'リューク', target: 'Luuk Herssen' },
  { source: '卢克·赫森', target: 'Luuk Herssen' },
  { source: 'シグリカ', target: 'Sigrika' },
  { source: '西格莉卡', target: 'Sigrika' },
  { source: '緋雪', target: 'Hiyuki' },
  { source: 'ひゆき', target: 'Hiyuki' },
  { source: '绯雪', target: 'Hiyuki' },
  { source: 'デニア', target: 'Denia' },
  { source: '达妮娅', target: 'Denia' },
  { source: 'ルセラ', target: 'Lucilla' },
  { source: 'ロセラ', target: 'Lucilla' },
  { source: '洛丝拉', target: 'Lucilla' },
  { source: '卢茜拉', target: 'Lucilla' },
  { source: 'リリー', target: 'Lily' },
  { source: '莉莉', target: 'Lily' },
  { source: 'ルーシー', target: 'Lucy' },
  { source: '露西', target: 'Lucy' },
  { source: 'レベッカ', target: 'Rebecca' },
  { source: '瑞贝卡', target: 'Rebecca' },
  // Wuthering Waves (WuWa) Mengzhou & Xuanfang Arc (3.5+)
  { source: '梦州', target: 'Mengzhou' },
  { source: '夢州', target: 'Mengzhou' },
  { source: '玄方地界', target: 'Xuanfang' },
  { source: '玄方', target: 'Xuanfang' },
  { source: '秧秧·玄翎', target: 'Yangyang: Xuanling' },
  { source: '秧秧・玄翎', target: 'Yangyang: Xuanling' },
  { source: '玄翎', target: 'Xuanling' },
  { source: '穂穂', target: 'Suisui' },
  { source: '穗穗', target: 'Suisui' },
  { source: '鎖暝', target: 'Suoming' },
  { source: '锁暝', target: 'Suoming' },
  { source: '清宵', target: 'Qingxiao' },
  { source: '景燃', target: 'Jingran' },
  { source: '闻默', target: 'Wenmo' },
  { source: '聞黙', target: 'Wenmo' },
  // Wuthering Waves (WuWa) Korean (KR) Characters & Lore
  { source: '명조', target: 'Wuthering Waves' },
  { source: '방랑자', target: 'Rover' },
  { source: '공명자', target: 'Resonator' },
  { source: '공명 해방', target: 'Resonance Liberation' },
  { source: '공명 스킬', target: 'Resonance Skill' },
  { source: '공명 회로', target: 'Forte Circuit' },
  { source: '변주 스킬', target: 'Intro Skill' },
  { source: '반주 스킬', target: 'Outro Skill' },
  { source: '잔상', target: 'Tacet Discord' },
  { source: '검은 해안', target: 'Black Shores' },
  { source: '리나시타', target: 'Rinascita' },
  { source: '일곱 언덕', target: 'Septimont' },
  { source: '라하이로이', target: 'Lahai-Roi' },
  { source: '잔성회', target: 'Fractsidus' },
  { source: '파수인', target: 'Shorekeeper' },
  { source: '아우구스타', target: 'Augusta' },
  { source: '플로로', target: 'Phrolova' },
  { source: '크리스토포로', target: 'Cristoforo' },
  { source: '카를로타', target: 'Carlotta' },
  { source: '카르티시아', target: 'Cartethyia' },
  { source: '플뢰르드리스', target: 'Fleurdelys' },
  { source: '금희', target: 'Jinhsi' },
  { source: '장리', target: 'Changli' },
  { source: '기염', target: 'Jiyan' },
  { source: '음림', target: 'Yinlin' },
  { source: '상리요', target: 'Xiangli Yao' },
  { source: '절지', target: 'Zhezhi' },
  { source: '젠니', target: 'Zani' },
  { source: '칸타렐라', target: 'Cantarella' },
  { source: '페비', target: 'Phoebe' },
  { source: '브렌트', target: 'Brant' },
  { source: '로코코', target: 'Roccia' },
  { source: '샤콘', target: 'Ciaccona' },
  { source: '루파', target: 'Lupa' },
  { source: '유노', target: 'Iuno' },
  { source: '갈브레나', target: 'Galbrena' },
  { source: '모니에', target: 'Mornye' },
  { source: '린나이', target: 'Lynae' },
  { source: '치사', target: 'Chisa' },
  // Wuthering Waves (WuWa) Korean (KR) Extended Characters (1.0 - 3.5+)
  { source: '워더링 웨이브', target: 'Wuthering Waves' },
  { source: '카멜리아', target: 'Camellya' },
  { source: '카카루', target: 'Calcharo' },
  { source: '벨리나', target: 'Verina' },
  { source: '앙코', target: 'Encore' },
  { source: '감심', target: 'Jianxin' },
  { source: '능양', target: 'Lingyang' },
  { source: '단근', target: 'Danjin' },
  { source: '모르테피', target: 'Mortefi' },
  { source: '알토', target: 'Aalto' },
  { source: '연무', target: 'Yuanwu' },
  { source: '백설지', target: 'Baizhi' },
  { source: '양양', target: 'Yangyang' },
  { source: '치샤', target: 'Chixia' },
  { source: '유호', target: 'Youhu' },
  { source: '루미', target: 'Lumi' },
  { source: '스카', target: 'Scar' },
  { source: '포포', target: 'Abby' },
  { source: '아비', target: 'Abby' },
  { source: '가슈린', target: 'Geshu Lin' },
  { source: '에이메스', target: 'Aemeath' },
  { source: '루크 헤르센', target: 'Luuk Herssen' },
  { source: '시그리카', target: 'Sigrika' },
  { source: '히유키', target: 'Hiyuki' },
  { source: '데니아', target: 'Denia' },
  { source: '루실라', target: 'Lucilla' },
  { source: '릴리', target: 'Lily' },
  { source: '수이수이', target: 'Suisui' },
  { source: '경연', target: 'Jingran' },
  { source: '문묵', target: 'Wenmo' },
  // Wuthering Waves (WuWa) Korean (KR) World, Regions & Landmarks
  { source: '솔라리스', target: 'Solaris-3' },
  { source: '황룡', target: 'Huanglong' },
  { source: '금주성', target: 'Jinzhou' },
  { source: '승소산', target: 'Mt. Firmament' },
  { source: '명정', target: 'Mingting' },
  { source: '맹주', target: 'Mengzhou' },
  { source: '현방', target: 'Xuanfang' },
  { source: '라군나 성', target: 'Ragunna City' },
  { source: '라군나', target: 'Ragunna' },
  { source: '아비놀륨', target: 'Avinoleum' },
  { source: '세프티몬트', target: 'Septimont' },
  { source: '테티스 시스템', target: 'Tethys System' },
  { source: '테티스', target: 'Tethys' },
  { source: '아베랄도 금고', target: 'Averardo Vault' },
  { source: '속삭임의 바다', target: 'Whisperwind Haven' },
  { source: '원망의 고개', target: 'Desorock Highland' },
  { source: '암흑 밀림', target: 'Dim Forest' },
  { source: '운릉협곡', target: 'Gorges of Spirits' },
  { source: '귀허항시', target: 'Port City of Guixu' },
  { source: '중부 평원', target: 'Central Plains' },
  { source: '북락 광야', target: 'Norfall Barrens' },
  { source: '호파 마을', target: 'Taoyuan Vale' },
  { source: '스타토치 아카데미', target: 'Startorch Academy' },
  { source: '스페이스트렉', target: 'Spacetrek Collective' },
  // Wuthering Waves (WuWa) Korean (KR) Factions & Organizations
  { source: '몬텔리 가문', target: 'Montelli Family' },
  { source: '몬텔리', target: 'Montelli' },
  { source: '피살리아 가문', target: 'Fisalia Family' },
  { source: '피살리아', target: 'Fisalia' },
  { source: '우인 극단', target: 'Troupe of Fools' },
  { source: '심해의 수도회', target: 'Order of the Deep' },
  { source: '수도회', target: 'Order of the Deep' },
  { source: '화서 연구원', target: 'Huaxu Academy' },
  { source: '금주 순찰대', target: 'Jinzhou Patrollers' },
  { source: '야귀군', target: 'Midnight Rangers' },
  { source: '천공의 기사단', target: 'Order of the Sky' },
  { source: '영윤', target: 'Magistrate' },
  // Wuthering Waves (WuWa) Korean (KR) Sentinels, Threnodians & Bosses
  { source: '수호신 용의 별자리', target: 'Sentinel Jué' },
  { source: '용의 별자리', target: 'Jué' },
  { source: '수호신', target: 'Sentinel' },
  { source: '명식', target: 'Threnodian' },
  { source: '임페라토르', target: 'Imperator' },
  { source: '레비아탄', target: 'Leviathan' },
  { source: '오바트락스', target: 'Ovathrax' },
  { source: '무망자', target: 'Dreamless' },
  { source: '크라운리스', target: 'Crownless' },
  { source: '지옥불 기사', target: 'Inferno Rider' },
  { source: '애곡하는 아익스', target: 'Mourning Aix' },
  { source: '뇌운의 비늘', target: 'Tempest Mephis' },
  { source: '천둥의 비늘', target: 'Thundering Mephis' },
  { source: '반디의 군세', target: 'Lampylumen Myriad' },
  { source: '타종 거북이', target: 'Bell-Borne Geochelone' },
  { source: '헤카테', target: 'Hecate' },
  { source: '로렐라이', target: 'Lorelei' },
  { source: '센트리 컨스트럭트', target: 'Sentry Construct' },
  { source: '비탄의 용', target: 'Dragon of Dirge' },
  { source: '아르시노사', target: 'Arsinosa' },
  { source: '켈피', target: 'Kelpie' },
  { source: '영광의 사자', target: 'Lioness of Glory' },
  { source: '가짜 신왕', target: 'False Sovereign' },
  // Wuthering Waves (WuWa) Korean (KR) Combat, Elements, Weapons & Mechanics
  { source: '에코 스킬', target: 'Echo Skill' },
  { source: '에코 어빌리티', target: 'Echo Ability' },
  { source: '에코', target: 'Echo' },
  { source: '무음 구역', target: 'Tacet Field' },
  { source: '잔상 조수', target: 'Tacetite Tide' },
  { source: '소노라 영역', target: 'Sonoro Sphere' },
  { source: '소노라', target: 'Sonoro Sphere' },
  { source: '해식 현상', target: 'Waveworn Phenomenon' },
  { source: '오버클럭', target: 'Overclock' },
  { source: '성흔', target: 'Tacet Mark' },
  { source: '음갑', target: 'Sonance Casket' },
  { source: '별의 소리', target: 'Astrite' },
  { source: '조수 임무', target: 'Main Quest' },
  { source: '얽힌 별 임무', target: 'Companion Story' },
  { source: '역경의 탑', target: 'Tower of Adversity' },
  { source: '홀로그램 전략', target: 'Tactical Hologram' },
  { source: '심층 꿈세계', target: 'Depths of Illusive Realm' },
  { source: '폐허의 바다', target: 'Whimpering Wastes' },
  { source: '데이터 스테이션', target: 'Data Bank' },
  { source: '튜너', target: 'Tuner' },
  { source: '공명 체인', target: 'Resonance Chain' },
  { source: '협주 에너지', target: 'Concerto Energy' },
  { source: '공명 효율', target: 'Energy Regen' },
  { source: '협동 공격', target: 'Coordinated Attack' },
  { source: '광학 효과', target: 'Spectro Frazzle' },
  { source: '풍식 효과', target: 'Aero Erosion' },
  { source: '인멸 효과', target: 'Havoc Bane' },
  { source: '용융 효과', target: 'Fusion Burst' },
  { source: '응결 효과', target: 'Glacio Chafe' },
  { source: '전도 효과', target: 'Electro Flare' },
  { source: '이상 효과', target: 'Negative Status' },
  { source: '회절', target: 'Spectro' },
  { source: '인멸', target: 'Havoc' },
  { source: '응결', target: 'Glacio' },
  { source: '용융', target: 'Fusion' },
  { source: '전도', target: 'Electro' },
  { source: '기류', target: 'Aero' },
  { source: '증폭기', target: 'Rectifier' },
  { source: '권갑', target: 'Gauntlets' },
  { source: '직검', target: 'Sword' },
  { source: '대검', target: 'Broadblade' },
  { source: '권총', target: 'Pistols' },
  { source: '해일급', target: 'Calamity Class' },
  { source: '노도급', target: 'Overlord Class' },
  { source: '거랑급', target: 'Elite Class' },
  { source: '경파급', target: 'Common Class' },
  { source: '공백인', target: 'Rover' },
  { source: '주파수', target: 'Frequency' },
  { source: '잔향', target: 'Reverberation' },
  { source: '불협화음', target: 'Discord' },
  { source: '파동', target: 'Wavelength' },
  { source: '각성자', target: 'Awakened' },
  { source: '초공명', target: 'Second Awakening' },
  { source: '공명 어빌리티', target: 'Forte' },
  { source: '일반 공격', target: 'Basic Attack' },
  { source: '강공격', target: 'Heavy Attack' },
  { source: '공중 공격', target: 'Mid-Air Attack' },
  { source: '회피 반격', target: 'Dodge Counter' },
  { source: '패링', target: 'Parry' },
  { source: '공진 수치', target: 'Vibration Strength' },
  { source: '무력화', target: 'Immobilized' },
  { source: '속성 피해', target: 'Elemental DMG' },
  { source: '크리티컬 피해', target: 'Crit. DMG' },
  { source: '크리티컬', target: 'Crit. Rate' },
  // Wuthering Waves (WuWa) Japanese (JP) Extended World, Regions & Landmarks
  { source: '今州城', target: 'Jinzhou' },
  { source: '明庭', target: 'Mingting' },
  { source: 'ラグーナ城', target: 'Ragunna City' },
  { source: 'テティスシステム', target: 'Tethys System' },
  { source: 'テティス', target: 'Tethys' },
  { source: 'アヴェラルド金庫', target: 'Averardo Vault' },
  { source: 'ペニテントの終焉', target: "Penitent's End" },
  { source: '囁きの海', target: 'Whisperwind Haven' },
  { source: '怨鳥の沼', target: 'Whining Aix Mire' },
  { source: '無明の湾岸', target: 'Wuming Bay' },
  { source: '帰墟港市', target: 'Port City of Guixu' },
  { source: '光なき森', target: 'Dim Forest' },
  { source: '雲陵谷', target: 'Gorges of Spirits' },
  { source: '中部台地', target: 'Central Plains' },
  { source: '北落野原', target: 'Norfall Barrens' },
  { source: '虎口の山脈', target: 'Tiger Maw' },
  { source: '荒石の高地', target: 'Desorock Highland' },
  { source: '桃源郷', target: 'Taoyuan Vale' },
  // Wuthering Waves (WuWa) Japanese (JP) Factions, Titles & NPCs
  { source: 'モンテリファミリー', target: 'Montelli Family' },
  { source: 'フィサリアファミリー', target: 'Fisalia Family' },
  { source: '深海の修道会', target: 'Order of the Deep' },
  { source: '修道会', target: 'Order of the Deep' },
  { source: '華胥研究院', target: 'Huaxu Academy' },
  { source: '夜帰軍', target: 'Midnight Rangers' },
  { source: '夜帰', target: 'Midnight Rangers' },
  { source: '今州令尹', target: 'Magistrate of Jinzhou' },
  { source: '令尹', target: 'Magistrate' },
  { source: '哥舒臨', target: 'Geshu Lin' },
  { source: 'カシュリン', target: 'Geshu Lin' },
  { source: 'ツバキちゃん', target: 'Camellya' },
  // Wuthering Waves (WuWa) Japanese (JP) Sentinels, Threnodians & Bosses
  { source: 'オヴァトラクス', target: 'Ovathrax' },
  { source: 'クラウンレス', target: 'Crownless' },
  { source: '燎原の炎騎', target: 'Inferno Rider' },
  { source: '哀切の凶鳥', target: 'Mourning Aix' },
  { source: '雷刹のウロコ', target: 'Tempest Mephis' },
  { source: '雲閃のウロコ', target: 'Thundering Mephis' },
  { source: '輝き蛍の軍勢', target: 'Lampylumen Myriad' },
  { source: '鳴鐘の亀', target: 'Bell-Borne Geochelone' },
  { source: 'フェイタルエラー', target: 'Fallacy of No Return' },
  { source: '無帰の謬誤', target: 'Fallacy of No Return' },
  { source: 'ヘカテー', target: 'Hecate' },
  { source: 'ローレライ', target: 'Lorelei' },
  { source: 'ゼノコロッサス', target: 'Sentry Construct' },
  { source: '嘆きのドレイク', target: 'Dragon of Dirge' },
  { source: 'アルシノサ', target: 'Arsinosa' },
  { source: 'ケルピー', target: 'Kelpie' },
  { source: '栄光のライオネス', target: 'Lioness of Glory' },
  { source: '偽りの神王', target: 'False Sovereign' },
  // Wuthering Waves (WuWa) Japanese (JP) Combat, Elements, Weapons & Mechanics
  { source: '音骸スキル', target: 'Echo Skill' },
  { source: '音骸アビリティ', target: 'Echo Ability' },
  { source: '残像潮', target: 'Tacetite Tide' },
  { source: '音痕', target: 'Tacet Mark' },
  { source: 'データドック', target: 'Data Bank' },
  { source: 'チュナ', target: 'Tuner' },
  { source: '共鳴チェーン', target: 'Resonance Chain' },
  { source: '協奏エネルギー', target: 'Concerto Energy' },
  { source: '共鳴効率', target: 'Energy Regen' },
  { source: '協同攻撃', target: 'Coordinated Attack' },
  { source: '騒光効果', target: 'Spectro Frazzle' },
  { source: '風蝕効果', target: 'Aero Erosion' },
  { source: '消滅効果', target: 'Havoc Bane' },
  { source: '焦熱効果', target: 'Fusion Burst' },
  { source: '凝縮効果', target: 'Glacio Chafe' },
  { source: '電導効果', target: 'Electro Flare' },
  { source: '異常効果', target: 'Negative Status' },
  { source: '回折', target: 'Spectro' },
  { source: '消滅属性', target: 'Havoc' },
  { source: '凝縮属性', target: 'Glacio' },
  { source: '焦熱属性', target: 'Fusion' },
  { source: '電導属性', target: 'Electro' },
  { source: '気動属性', target: 'Aero' },
  { source: '気動', target: 'Aero' },
  { source: '増幅器', target: 'Rectifier' },
  { source: '手甲', target: 'Gauntlets' },
  { source: '迅刀', target: 'Sword' },
  { source: '長刃', target: 'Broadblade' },
  { source: '拳銃', target: 'Pistols' },
  { source: '津波級', target: 'Calamity Class' },
  { source: '怒涛級', target: 'Overlord Class' },
  { source: '巨浪級', target: 'Elite Class' },
  { source: '軽波級', target: 'Common Class' },
  { source: '潮汐任務', target: 'Main Quest' },
  { source: '連星任務', target: 'Companion Story' },
  { source: '深層空想秘境', target: 'Depths of Illusive Realm' },
  { source: '死の歌が纏う海の廃墟', target: 'Whimpering Wastes' },
  { source: '廃墟の海', target: 'Whimpering Wastes' },
  { source: '共振度', target: 'Vibration Strength' },
  { source: 'パリィ', target: 'Parry' },
  { source: 'ジャスト回避', target: 'Perfect Dodge' },
  { source: '回避反撃', target: 'Dodge Counter' },
  { source: '重撃', target: 'Heavy Attack' },
  { source: '空中攻撃', target: 'Mid-Air Attack' },
  { source: '通常攻撃', target: 'Basic Attack' },
  { source: '二次共鳴', target: 'Second Awakening' },
  { source: '周波数', target: 'Frequency' },
  { source: '残響', target: 'Reverberation' },
  { source: '不協和音', target: 'Discord' },
  { source: 'クリティカルダメージ', target: 'Crit. DMG' },
  { source: 'クリティカル率', target: 'Crit. Rate' },
  { source: 'ラジオチャンネル', target: 'Pioneer Podcast' },
  { source: '先駆ラジオ', target: 'Pioneer Podcast' },
  { source: '結晶波長板', target: 'Waveplate' },
  { source: '波長板', target: 'Waveplate' },
  { source: '唱喚の渦模様', target: 'Lustrous Tide' },
  { source: '金髄の波模様', target: 'Radiant Tide' },
  { source: '鍛潮の波模様', target: 'Forging Tide' },
  { source: 'シェルコイン', target: 'Shell Credit' },
  { source: 'ユニオンレベル', target: 'Union Level' },
  { source: 'ソラランク', target: 'SOL3 Phase' },
  // Wuthering Waves (WuWa) Chinese (CN) Extended World, Regions & Landmarks
  { source: '今州城', target: 'Jinzhou' },
  { source: '明庭', target: 'Mingting' },
  { source: '黑海岸', target: 'Black Shores' },
  { source: '泰缇斯系统', target: 'Tethys System' },
  { source: '泰缇斯', target: 'Tethys' },
  { source: '拉古那城', target: 'Ragunna City' },
  { source: '拉古那', target: 'Ragunna' },
  { source: '阿维纽林神学院', target: 'Avinoleum' },
  { source: '艾弗拉德金库', target: 'Averardo Vault' },
  { source: '忏悔者之终', target: "Penitent's End" },
  { source: '拂风水畔', target: 'Whisperwind Haven' },
  { source: '怨鸟泽', target: 'Whining Aix Mire' },
  { source: '无明湾', target: 'Wuming Bay' },
  { source: '归墟港市', target: 'Port City of Guixu' },
  { source: '无光之森', target: 'Dim Forest' },
  { source: '云陵谷', target: 'Gorges of Spirits' },
  { source: '中曲台地', target: 'Central Plains' },
  { source: '北落野', target: 'Norfall Barrens' },
  { source: '虎口山脉', target: 'Tiger Maw' },
  { source: '荒石高地', target: 'Desorock Highland' },
  { source: '桃源乡', target: 'Taoyuan Vale' },
  { source: '索拉里斯', target: 'Solaris-3' },
  { source: '贝奥海域', target: 'Beohr Waters' },
  { source: '塞萨莱奥丘陵', target: 'Thessaleo Fells' },
  { source: '黎乔利群岛', target: 'Riccioli Islands' },
  { source: '狂欢节', target: 'Carnevale' },
  // Wuthering Waves (WuWa) Chinese (CN) Factions, Titles & NPCs
  { source: '莫塔里家族', target: 'Montelli Family' },
  { source: '翡萨烈家族', target: 'Fisalia Family' },
  { source: '深海修会', target: 'Order of the Deep' },
  { source: '华胥研究院', target: 'Huaxu Academy' },
  { source: '夜归军', target: 'Midnight Rangers' },
  { source: '今州令尹', target: 'Magistrate of Jinzhou' },
  { source: '岁主·角', target: 'Sentinel Jué' },
  { source: '岁主', target: 'Sentinel' },
  { source: '鸣式', target: 'Threnodian' },
  { source: '哥舒临', target: 'Geshu Lin' },
  { source: '阿布', target: 'Abby' },
  // Wuthering Waves (WuWa) Chinese (CN) Bosses & Threnodians
  { source: '奥瓦特拉克斯', target: 'Ovathrax' },
  { source: '无冠者', target: 'Crownless' },
  { source: '燎照之骑', target: 'Inferno Rider' },
  { source: '哀声鸷', target: 'Mourning Aix' },
  { source: '朔雷之鳞', target: 'Tempest Mephis' },
  { source: '云闪之鳞', target: 'Thundering Mephis' },
  { source: '辉萤军势', target: 'Lampylumen Myriad' },
  { source: '鸣钟之龟', target: 'Bell-Borne Geochelone' },
  { source: '无归的谬误', target: 'Fallacy of No Return' },
  { source: '赫卡忒', target: 'Hecate' },
  { source: '罗蕾莱', target: 'Lorelei' },
  { source: '异构武装', target: 'Sentry Construct' },
  { source: '叹息古龙', target: 'Dragon of Dirge' },
  { source: '阿西诺萨', target: 'Arsinosa' },
  { source: '凯尔皮', target: 'Kelpie' },
  { source: '荣耀狮像', target: 'Lioness of Glory' },
  { source: '伪作的神王', target: 'False Sovereign' },
  // Wuthering Waves (WuWa) Chinese (CN) Combat, Elements, Weapons & Mechanics
  { source: '声骸技能', target: 'Echo Skill' },
  { source: '声骸', target: 'Echo' },
  { source: '共鸣技能', target: 'Resonance Skill' },
  { source: '共鸣回路', target: 'Forte Circuit' },
  { source: '变奏技能', target: 'Intro Skill' },
  { source: '延奏技能', target: 'Outro Skill' },
  { source: '残象潮', target: 'Tacetite Tide' },
  { source: '残象', target: 'Tacet Discord' },
  { source: '声痕', target: 'Tacet Mark' },
  { source: '海蚀现象', target: 'Waveworn Phenomenon' },
  { source: '悲鸣现象', target: 'Lament' },
  { source: '数据坞', target: 'Data Bank' },
  { source: '调谐器', target: 'Tuner' },
  { source: '共鸣链', target: 'Resonance Chain' },
  { source: '协奏能量', target: 'Concerto Energy' },
  { source: '共鸣效率', target: 'Energy Regen' },
  { source: '协同攻击', target: 'Coordinated Attack' },
  { source: '光噪效应', target: 'Spectro Frazzle' },
  { source: '风蚀效应', target: 'Aero Erosion' },
  { source: '湮灭效应', target: 'Havoc Bane' },
  { source: '聚爆效应', target: 'Fusion Burst' },
  { source: '霜渐效应', target: 'Glacio Chafe' },
  { source: '电磁效应', target: 'Electro Flare' },
  { source: '异常效应', target: 'Negative Status' },
  { source: '衍射属性', target: 'Spectro' },
  { source: '湮灭属性', target: 'Havoc' },
  { source: '冷凝属性', target: 'Glacio' },
  { source: '热熔属性', target: 'Fusion' },
  { source: '导电属性', target: 'Electro' },
  { source: '气动属性', target: 'Aero' },
  { source: '音感仪', target: 'Rectifier' },
  { source: '臂铠', target: 'Gauntlets' },
  { source: '佩枪', target: 'Pistols' },
  { source: '海啸级', target: 'Calamity Class' },
  { source: '怒涛级', target: 'Overlord Class' },
  { source: '巨浪级', target: 'Elite Class' },
  { source: '轻波级', target: 'Common Class' },
  { source: '潮汐任务', target: 'Main Quest' },
  { source: '伴星任务', target: 'Companion Story' },
  { source: '深坠异想奇境', target: 'Depths of Illusive Realm' },
  { source: '冥歌海墟', target: 'Whimpering Wastes' },
  { source: '全息战略', target: 'Tactical Hologram' },
  { source: '结晶波片', target: 'Waveplate' },
  { source: '唤声涡纹', target: 'Lustrous Tide' },
  { source: '浮金波纹', target: 'Radiant Tide' },
  { source: '铸潮波纹', target: 'Forging Tide' },
  { source: '贝币', target: 'Shell Credit' },
  { source: '联觉等级', target: 'Union Level' },
  { source: '索拉等级', target: 'SOL3 Phase' },
  { source: '二次共鸣', target: 'Second Awakening' },
  { source: '先约电台', target: 'Pioneer Podcast' },
  { source: '合鸣效果', target: 'Sonata Effect' },
  // Wuthering Waves (WuWa) Japanese (JP) Deeper Lore & System Terms
  { source: 'カルネヴァーレ', target: 'Carnevale' },
  { source: 'ベオ海域', target: 'Beohr Waters' },
  { source: 'テッサレオの丘', target: 'Thessaleo Fells' },
  { source: 'リチョーリ群島', target: 'Riccioli Islands' },
  { source: '悲鳴現象', target: 'Lament' },
  { source: 'テティスの底', target: "Tethys' Deep" },
  { source: 'ブラックショア諸島', target: 'Black Shores Archipelago' },
  { source: '歳主インペラトル', target: 'Sentinel Imperator' },
  { source: '鳴式レビヤタン', target: 'Threnodian Leviathan' },
  { source: 'ソノラ空間', target: 'Sonoro Sphere' },
  { source: 'ハーモニー効果', target: 'Sonata Effect' },
  { source: '潮汐の遺産', target: 'Tidal Heritage' },
  { source: '音骸融合', target: 'Data Merge' },
  { source: 'オーバードライブゾーン', target: 'Overdrive Zone' },
  // Wuthering Waves (WuWa) Korean (KR) Deeper Lore & System Terms
  { source: '카르네발레', target: 'Carnevale' },
  { source: '베오르 해역', target: 'Beohr Waters' },
  { source: '테살레오 구릉', target: 'Thessaleo Fells' },
  { source: '리치올리 군도', target: 'Riccioli Islands' },
  { source: '참회자의 종착지', target: "Penitent's End" },
  { source: '비명 현상', target: 'Lament' },
  { source: '테티스의 심연', target: "Tethys' Deep" },
  { source: '수호신 임페라토르', target: 'Sentinel Imperator' },
  { source: '명식 레비아탄', target: 'Threnodian Leviathan' },
  { source: '무귀의 오류', target: 'Fallacy of No Return' },
  { source: '화음 이펙트', target: 'Sonata Effect' },
  { source: '결정의 파동', target: 'Waveplate' },
  { source: '회오리의 무늬', target: 'Lustrous Tide' },
  { source: '금빛 파도의 무늬', target: 'Radiant Tide' },
  { source: '단조의 파도의 무늬', target: 'Forging Tide' },
  { source: '클램 코인', target: 'Shell Credit' },
  { source: '연각 레벨', target: 'Union Level' },
  { source: '솔라 랭크', target: 'SOL3 Phase' },
  { source: '선약 방송국', target: 'Pioneer Podcast' },
  { source: '데이터 융합', target: 'Data Merge' },
  { source: '조수의 유산', target: 'Tidal Heritage' },
  { source: '오버드라이브 구역', target: 'Overdrive Zone' }
]);

const BUILTIN_GLOSSARY_ENTRIES = Object.freeze([
  ...BUILTIN_GENERAL_GLOSSARY,
  ...BUILTIN_WUWA_GLOSSARY
]);

function getMergedGlossaryEntries(customEntries, options = {}) {
  const custom = Array.isArray(customEntries) ? customEntries : [];
  const includeWuwa = !options || options.includeWuwa !== false;
  const builtins = includeWuwa ? BUILTIN_GLOSSARY_ENTRIES : BUILTIN_GENERAL_GLOSSARY;
  const seen = new Set(
    custom
      .filter(e => e && typeof e.source === 'string' && e.source.trim())
      .map(e => e.source.trim().toLowerCase())
  );
  const merged = custom.slice();
  for (const entry of builtins) {
    if (!seen.has(entry.source.toLowerCase())) {
      merged.push(entry);
    }
  }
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
  'subtitleRadius',
  'subtitleTexture',
  'minHoldTime',
  'translationQuality',
  'subtitleDelayMs',
  'glossaryEnabled',
  'wuwaGlossaryEnabled'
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

function buildGlossaryPattern(entries) {
  const valid = validateGlossaryEntries(entries, 2000);
  if (valid.length === 0) return null;

  let cacheKey = String(valid.length) + '|';
  for (let i = 0; i < valid.length; i++) {
    cacheKey += valid[i].source + '\x00' + valid[i].target + '\x01';
  }
  if (cacheKey === _glossaryPatternCacheKey && _glossaryPatternCacheVal) {
    _glossaryPatternCacheVal.regex.lastIndex = 0;
    return _glossaryPatternCacheVal;
  }

  const sorted = [...valid].sort((a, b) => b.source.length - a.source.length);
  const parts = sorted.map((entry) => {
    const escaped = escapeGlossaryRegex(entry.source);
    const isAsciiWord = /^[A-Za-z0-9][A-Za-z0-9\s\-']*$/.test(entry.source);
    return isAsciiWord ? `\\b${escaped}\\b` : escaped;
  });
  const matcher = {
    regex: new RegExp(`(${parts.join('|')})`, 'gi'),
    lookup: new Map(sorted.map((e) => [e.source.toLowerCase(), e]))
  };
  _glossaryPatternCacheKey = cacheKey;
  _glossaryPatternCacheVal = matcher;
  return matcher;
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
  bgBlur: Object.freeze({ min: 0, max: 50 }),
  fontWeight: Object.freeze({ min: 400, max: 900 }),
  letterSpacing: Object.freeze({ min: -1, max: 6 }),
  subtitleMaxWidth: Object.freeze({ min: 50, max: 95 }),
  dualRefScale: Object.freeze({ min: 65, max: 100 })
});

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function validateSettings(settings) {
  return {
    isSubtitleOverlayEnabled: typeof settings.isSubtitleOverlayEnabled === 'boolean' ? settings.isSubtitleOverlayEnabled : DEFAULT_SETTINGS.isSubtitleOverlayEnabled,
    fontSize: typeof settings.fontSize === 'number' ? clamp(settings.fontSize, SETTINGS_LIMITS.fontSize.min, SETTINGS_LIMITS.fontSize.max) : DEFAULT_SETTINGS.fontSize,
    theaterFontSize: (typeof settings.theaterFontSize === 'number' && Number.isFinite(settings.theaterFontSize))
      ? clamp(Math.round(settings.theaterFontSize), SETTINGS_LIMITS.fontSize.min, SETTINGS_LIMITS.fontSize.max)
      : null,
    fullscreenFontSize: (typeof settings.fullscreenFontSize === 'number' && Number.isFinite(settings.fullscreenFontSize))
      ? clamp(Math.round(settings.fullscreenFontSize), SETTINGS_LIMITS.fontSize.min, SETTINGS_LIMITS.fontSize.max)
      : null,
    bgOpacity: typeof settings.bgOpacity === 'number' ? clamp(settings.bgOpacity, SETTINGS_LIMITS.bgOpacity.min, SETTINGS_LIMITS.bgOpacity.max) : DEFAULT_SETTINGS.bgOpacity,
    bgBlur: typeof settings.bgBlur === 'number' ? clamp(settings.bgBlur, SETTINGS_LIMITS.bgBlur.min, SETTINGS_LIMITS.bgBlur.max) : DEFAULT_SETTINGS.bgBlur,
    fontColor: typeof settings.fontColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(settings.fontColor) ? settings.fontColor : DEFAULT_SETTINGS.fontColor,
    textGradient: (typeof settings.textGradient === 'string' && settings.textGradient in TEXT_GRADIENTS) ? settings.textGradient : DEFAULT_SETTINGS.textGradient,
    fontFamily: FONT_FAMILIES.includes(settings.fontFamily) ? settings.fontFamily : DEFAULT_SETTINGS.fontFamily,
    customFontName: sanitizeCustomFontName(settings.customFontName),
    fontWeight: typeof settings.fontWeight === 'number' ? clamp(Math.round(settings.fontWeight / 100) * 100, SETTINGS_LIMITS.fontWeight.min, SETTINGS_LIMITS.fontWeight.max) : DEFAULT_SETTINGS.fontWeight,
    letterSpacing: typeof settings.letterSpacing === 'number' ? clamp(Math.round(settings.letterSpacing * 2) / 2, SETTINGS_LIMITS.letterSpacing.min, SETTINGS_LIMITS.letterSpacing.max) : DEFAULT_SETTINGS.letterSpacing,
    speakerColorEnabled: typeof settings.speakerColorEnabled === 'boolean' ? settings.speakerColorEnabled : DEFAULT_SETTINGS.speakerColorEnabled,
    subtitleTheme: typeof settings.subtitleTheme === 'string' ? settings.subtitleTheme : DEFAULT_SETTINGS.subtitleTheme,
    subtitleAlign: SUBTITLE_ALIGNS.includes(settings.subtitleAlign) ? settings.subtitleAlign : DEFAULT_SETTINGS.subtitleAlign,
    subtitleMaxWidth: typeof settings.subtitleMaxWidth === 'number' && Number.isFinite(settings.subtitleMaxWidth)
      ? clamp(Math.round(settings.subtitleMaxWidth), SETTINGS_LIMITS.subtitleMaxWidth.min, SETTINGS_LIMITS.subtitleMaxWidth.max)
      : DEFAULT_SETTINGS.subtitleMaxWidth,
    subtitleRadius: SUBTITLE_RADII.includes(settings.subtitleRadius) ? settings.subtitleRadius : DEFAULT_SETTINGS.subtitleRadius,
    subtitleTexture: SUBTITLE_TEXTURES.includes(settings.subtitleTexture) ? settings.subtitleTexture : DEFAULT_SETTINGS.subtitleTexture,
    translateMode: typeof settings.translateMode === 'string' ? settings.translateMode : DEFAULT_SETTINGS.translateMode,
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
    wordGlowEnabled: typeof settings.wordGlowEnabled === 'boolean' ? settings.wordGlowEnabled : DEFAULT_SETTINGS.wordGlowEnabled,
    ambientGlowEnabled: typeof settings.ambientGlowEnabled === 'boolean' ? settings.ambientGlowEnabled : DEFAULT_SETTINGS.ambientGlowEnabled,
    autoEmojiEnabled: typeof settings.autoEmojiEnabled === 'boolean' ? settings.autoEmojiEnabled : DEFAULT_SETTINGS.autoEmojiEnabled,
    typewriterEffect: typeof settings.typewriterEffect === 'boolean' ? settings.typewriterEffect : DEFAULT_SETTINGS.typewriterEffect,
    emotionDetection: typeof settings.emotionDetection === 'boolean' ? settings.emotionDetection : DEFAULT_SETTINGS.emotionDetection,
    mangaSfxEnabled: typeof settings.mangaSfxEnabled === 'boolean' ? settings.mangaSfxEnabled : DEFAULT_SETTINGS.mangaSfxEnabled,
    useNativeTranslation: typeof settings.useNativeTranslation === 'boolean' ? settings.useNativeTranslation : DEFAULT_SETTINGS.useNativeTranslation,
    minHoldTime: ['off', '1500', '2500'].includes(settings.minHoldTime) ? settings.minHoldTime : DEFAULT_SETTINGS.minHoldTime,
    glossaryEnabled: typeof settings.glossaryEnabled === 'boolean' ? settings.glossaryEnabled : DEFAULT_SETTINGS.glossaryEnabled,
    wuwaGlossaryEnabled: typeof settings.wuwaGlossaryEnabled === 'boolean' ? settings.wuwaGlossaryEnabled : DEFAULT_SETTINGS.wuwaGlossaryEnabled,
    customGlossary: Array.isArray(settings.customGlossary) ? validateGlossaryEntries(settings.customGlossary) : DEFAULT_SETTINGS.customGlossary,
    channelProfiles: (settings.channelProfiles && typeof settings.channelProfiles === 'object') ? validateChannelProfiles(settings.channelProfiles) : DEFAULT_SETTINGS.channelProfiles,
    lastGlobalProfile: (settings.lastGlobalProfile && typeof settings.lastGlobalProfile === 'object' && !Array.isArray(settings.lastGlobalProfile)) ? pickChannelProfileSettings(settings.lastGlobalProfile) : null,
    uiLang: ['en', 'id', 'ja', 'ko', 'zh-CN'].includes(settings.uiLang) ? settings.uiLang : DEFAULT_SETTINGS.uiLang,
    uiAccent: UI_ACCENTS.includes(settings.uiAccent) ? settings.uiAccent : DEFAULT_SETTINGS.uiAccent,
    targetLang: typeof settings.targetLang === 'string' ? settings.targetLang : DEFAULT_SETTINGS.targetLang,
    activePreset: typeof settings.activePreset === 'string' ? settings.activePreset : DEFAULT_SETTINGS.activePreset,
    customPresets: typeof settings.customPresets === 'object' && settings.customPresets !== null ? settings.customPresets : DEFAULT_SETTINGS.customPresets,
    dragX: typeof settings.dragX === 'number' ? settings.dragX : DEFAULT_SETTINGS.dragX,
    dragY: typeof settings.dragY === 'number' ? settings.dragY : DEFAULT_SETTINGS.dragY,
    fullscreenDragX: typeof settings.fullscreenDragX === 'number' ? settings.fullscreenDragX : DEFAULT_SETTINGS.fullscreenDragX,
    fullscreenDragY: typeof settings.fullscreenDragY === 'number' ? settings.fullscreenDragY : DEFAULT_SETTINGS.fullscreenDragY,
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
  UI_ACCENTS,
  SUBTITLE_ALIGNS,
  SUBTITLE_RADII,
  SUBTITLE_TEXTURES,
  DUAL_TOP_TRACKS,
  DUAL_REF_COLORS,
  GLOSSARY_MAX_ENTRIES,
  BUILTIN_GENERAL_GLOSSARY,
  BUILTIN_WUWA_GLOSSARY,
  BUILTIN_GLOSSARY_ENTRIES,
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
