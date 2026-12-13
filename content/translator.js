// content/translator.js - Translation proxy fetcher, speaker preservation, guarded context window, cache, and text highlighting

if (typeof window === 'undefined') {
  global.window = {};
}
window.ImmerseTL = window.ImmerseTL || {};

(function (ITL) {
  const MAX_CACHE_SIZE = 1000;
  const CONTEXT_MAX_AGE_MS = 8000;
  const CONTEXT_ACCURATE_MAX_AGE_MS = 15000;
  const CONTEXT_MAX_WORDS = 6;
  const CONTEXT_ACCURATE_MAX_WORDS = 14;
  const CONTEXT_MAX_ANCHOR_CHARS = 140;

  const translationCache = new Map();
  const inFlightRequests = new Map();
  let globalRequestCount = 0;

  // Sliding context buffer (1 cue in balanced mode, up to 2 cues in accurate VOD mode)
  let contextHistory = [];
  let lastContextSource = "";
  let lastContextRomaji = "";
  let lastContextTimestamp = 0;

  // Session source-language lock (remembers dominant video language for short / pure-Kanji cues)
  const SESSION_LANG_WINDOW = 5;
  let recentSourceLangs = [];

  const ASR_NOISE_TAG_REGEX = /[\[\(（［]\s*(?:(?:upbeat|dramatic|instrumental|soft|sad|loud|intense|background)?\s*music(?:\s+playing)?|applause|laughter|cheering|clapping|singing|foreign|sighs?|gasps?|coughs?|clears?\s+throat|inaudible|musik|tepuk\s+tangan|tawa|tertawa|音楽|拍手|笑い|歓声|음악|박수|웃음|환호|노래|배경음악|音乐|音樂|掌声|笑声)\s*[\]\)）］]/gi;
  const ASR_MUSIC_NOTE_REGEX = /[♪♫♬]+/g;
  const ASR_STUTTER_FILLER_REGEX = /\b(the|a|an|to|of|in|is|it|i|we|you|he|she|they|and|but|or|um|uh|er|ah)(?:\s+\1)+\b/gi;
  const ASR_STUTTER_TRIPLE_REGEX = /\b([A-Za-z']{2,15})(?:\s+\1){2,}\b/gi;
  const ASR_KR_FILLER_STUTTER_REGEX = /(^|\s)(아|어|음|그|뭐|약간|진짜|아니|일단|막|좀)(?:\s+\2)+(?=\s|$)/g;
  const ASR_JP_FILLER_STUTTER_REGEX = /(^|[\s、])(あの|えっと|えーと|なんか|まあ|その|ちょっと)(?:[\s、]+\2)+(?=[\s、]|$)/g;

  // High-confidence in-language paraphrases for KR/JP livestream/gaming slang that Google NMT mistranslates literally.
  // Paraphrasing into standard KR/JP ensures accurate translation into EVERY target language (EN, ID, ES, etc.).
  const KR_STREAM_SLANG_RULES = [
    [/억까/g, '억지 불운'],
    [/개떡상/g, '대폭 상승'],
    [/떡상/g, '크게 상승'],
    [/떡락/g, '크게 하락'],
    [/뇌절/g, '무리한 반복'],
    [/물몸/g, '방어력이 매우 약한'],
    [/딜찍누/g, '압도적 화력으로 밀어붙이기'],
    [/폭사/g, '가챠 대실패'],
    [/반천장/g, '소프트 천장'],
    [/확천/g, '확정 천장'],
    [/비틱/g, '가챠 운 자랑'],
    [/지렸다/g, '엄청 대단하다'],
    [/지린다/g, '엄청 대단하다'],
    [/지리네/g, '엄청 대단하네'],
    [/개사기/g, '엄청 사기급'],
    [/개꿀/g, '엄청 이득'],
    [/노답/g, '답이 없다'],
    [/킹받/g, '엄청 짜증나'],
    [/고인물/g, '베테랑 고수'],
    [/핵과금/g, '대규모 과금'],
    [/소과금/g, '소액 과금'],
    [/무과금/g, '무료 플레이'],
    [/현질/g, '과금'],
    [/존버/g, '끝까지 아끼기'],
    [/뇌피셜/g, '개인적인 추측'],
    [/갓겜/g, '명작 게임'],
    [/망겜/g, '망한 게임']
  ];

  const JP_STREAM_SLANG_RULES = [
    [/人権キャラ/g, '必須級の最強キャラ'],
    [/ぶっ壊れ/g, '圧倒的に最強'],
    [/大草原/g, '大爆笑'],
    [/草生える/g, '爆笑する'],
    [/草すぎる/g, '面白すぎる'],
    [/爆死/g, 'ガチャ大失敗'],
    [/神引き/g, '奇跡の大当たり'],
    [/すり抜け/g, 'ピックアップ外れ'],
    [/沼った/g, '連続で外れた'],
    [/沼る/g, '連続で外れる'],
    [/初見殺し/g, '初見では避けられない罠'],
    [/ガチ勢/g, '本気のやり込みプレイヤー'],
    [/エンジョイ勢/g, '気軽に楽しむプレイヤー'],
    [/フラグ回収/g, '予想通りのオチになった'],
    [/廃課金/g, '超重課金'],
    [/無課金/g, '無料でプレイ'],
    [/てぇてぇ/g, 'とても尊くて可愛い'],
    [/ワンパン/g, '一撃で倒す'],
    [/完凸/g, '最大まで限界突破'],
    [/無凸/g, '初期状態の未強化'],
    [/プレミ/g, 'プレイミス']
  ];

  const KR_CLAUSE_BOUNDARY_RE = /([가-힣](?:는데|거든|거든요|잖아|잖아요|네요|어요|아요|해요|했어|했죠|였어|야|요|다|지|네))\s+(근데|그런데|그래서|하지만|그래도|그러면|아니면|왜냐하면|게다가)(?=[\s,]|$)/g;
  const JP_CLAUSE_BOUNDARY_RE = /(んだけどさ|だけどさ|んだけど|だけど|だから|よね|ますね|ですね|ですよ|ますよ|なんだ|かな)(でもさ|でも|ただ|それで|しかも|やっぱり|やっぱ)/g;

  // Editorial / non-speaker bracket or label words that SHOULD be translated normally
  const NON_SPEAKER_JP_REGEX = /^(?:速報|悲報|朗報|注意|警告|お知らせ|解説|質問|回答|要約|まとめ|字幕|翻訳|次回|前回|実況|切り抜き|ネタバレ|注|例|問|答)$/;
  const NON_SPEAKER_LATIN_REGEX = /^(?:note|warning|caution|info|update|tip|example|summary|question|answer|chapter|part|episode|scene|sfx|music|applause|laughter|sigh|sighs|gasp|gasps|catatan|peringatan|contoh|pertanyaan|jawaban)$/i;
  const CJK_CHAR_REGEX = /[\u3040-\u309f\u30a0-\u30ff\uff66-\uff9f\u4e00-\u9faf\u3400-\u4dbf]/;
  const CJK_GLOBAL_REGEX = /[\u3040-\u309f\u30a0-\u30ff\uff66-\uff9f\u4e00-\u9faf\u3400-\u4dbf]/g;

  function debugLog(...args) {
    if (ITL.DEBUG === true) {
      console.log(...args);
    }
  }

  function setCacheEntry(key, value) {
    if (translationCache.size >= MAX_CACHE_SIZE && !translationCache.has(key)) {
      const firstKey = translationCache.keys().next().value;
      translationCache.delete(firstKey);
    }
    translationCache.set(key, value);
  }

  function normalizeSourceLangCode(lang) {
    if (!lang || typeof lang !== 'string') return '';
    const lower = lang.trim().toLowerCase();
    if (!lower || lower === 'auto') return '';
    if (lower === 'zh' || lower.startsWith('zh-')) return 'zh-CN';
    if (lower.startsWith('ja')) return 'ja';
    if (lower.startsWith('ko')) return 'ko';
    return lower.split('-')[0];
  }

  function recordSessionSourceLang(lang) {
    const norm = normalizeSourceLangCode(lang);
    if (!norm) return;
    recentSourceLangs.push(norm);
    if (recentSourceLangs.length > SESSION_LANG_WINDOW) {
      recentSourceLangs.shift();
    }
  }

  function getSessionSourceLang() {
    if (recentSourceLangs.length === 0) return '';
    if (recentSourceLangs.length === 1) {
      const only = recentSourceLangs[0];
      return (only === 'ja' || only === 'ko' || only === 'zh-CN') ? only : '';
    }
    const counts = new Map();
    for (let i = 0; i < recentSourceLangs.length; i++) {
      const code = recentSourceLangs[i];
      counts.set(code, (counts.get(code) || 0) + 1);
    }
    let bestCode = '';
    let bestCount = 0;
    for (let i = recentSourceLangs.length - 1; i >= 0; i--) {
      const code = recentSourceLangs[i];
      const cnt = counts.get(code) || 0;
      if (cnt > bestCount) {
        bestCount = cnt;
        bestCode = code;
      }
    }
    return bestCount >= 2 ? bestCode : '';
  }

  function resetContext() {
    contextHistory = [];
    lastContextSource = "";
    lastContextRomaji = "";
    lastContextTimestamp = 0;
    recentSourceLangs = [];
  }

  /**
   * Cleans common YouTube ASR noise tags ([Music], [Applause], ♪) and adjacent Latin
   * stutter repetitions when meaningful dialogue remains. Preserves pure-noise cues.
   */
  function cleanAsrNoise(text) {
    if (!text || typeof text !== 'string') return "";
    const trimmed = text.trim();
    if (!trimmed) return "";
    const cleaned = trimmed
      .replace(ASR_NOISE_TAG_REGEX, ' ')
      .replace(ASR_MUSIC_NOTE_REGEX, ' ')
      .replace(ASR_STUTTER_FILLER_REGEX, '$1')
      .replace(ASR_STUTTER_TRIPLE_REGEX, '$1')
      .replace(ASR_KR_FILLER_STUTTER_REGEX, '$1$2')
      .replace(ASR_JP_FILLER_STUTTER_REGEX, '$1$2')
      .replace(/\s{2,}/g, ' ')
      .trim();
    return cleaned.length > 0 ? cleaned : trimmed;
  }

  /**
   * Paraphrases unambiguous KR/JP livestream/gaming slang into standard in-language
   * expressions before Google Translate so any target language (EN/ID/etc.) translates accurately.
   */
  function normalizeStreamSlang(text, sourceLang = 'auto') {
    if (!text || typeof text !== 'string') return text || '';
    let out = text;
    const hasKr = sourceLang === 'ko' || /[\uac00-\ud7af]/.test(out);
    const hasJp = sourceLang === 'ja' || /[\u3040-\u30ff]/.test(out);

    if (hasKr) {
      for (let i = 0; i < KR_STREAM_SLANG_RULES.length; i++) {
        out = out.replace(KR_STREAM_SLANG_RULES[i][0], KR_STREAM_SLANG_RULES[i][1]);
      }
    }
    if (hasJp) {
      for (let i = 0; i < JP_STREAM_SLANG_RULES.length; i++) {
        out = out.replace(JP_STREAM_SLANG_RULES[i][0], JP_STREAM_SLANG_RULES[i][1]);
      }
    }
    return out;
  }

  /**
   * Inserts light clause commas into long unpunctuated KR/JP live ASR strings before
   * explicit transition conjunctions so Google NMT does not merge unrelated clauses.
   */
  function injectClauseBoundariesSingleLine(line, sourceLang = 'auto') {
    const trimmed = line.trim();
    if (trimmed.length < 16) return line;
    if (/[.!?。！？]/.test(trimmed.slice(0, -1))) return line;

    let out = line;
    if (sourceLang === 'ko' || /[\uac00-\ud7af]/.test(out)) {
      out = out.replace(KR_CLAUSE_BOUNDARY_RE, '$1, $2');
    }
    if (sourceLang === 'ja' || /[\u3040-\u30ff]/.test(out)) {
      out = out.replace(JP_CLAUSE_BOUNDARY_RE, '$1、$2');
    }
    return out;
  }

  function injectClauseBoundaries(text, sourceLang = 'auto') {
    if (!text || typeof text !== 'string') return text || '';
    if (text.includes('\n')) {
      return text.split('\n').map(line => injectClauseBoundariesSingleLine(line, sourceLang)).join('\n');
    }
    return injectClauseBoundariesSingleLine(text, sourceLang);
  }

  function detectScriptFamily(text) {
    if (!text || typeof text !== 'string') return 'other';
    if (/[\u3040-\u309f\u30a0-\u30ff\u4e00-\u9faf\u3400-\u4dbf]/.test(text)) return 'cjk';
    if (/[\uac00-\ud7af\u1100-\u11ff]/.test(text)) return 'hangul';
    if (/[\u0400-\u04ff]/.test(text)) return 'cyrillic';
    if (/[A-Za-z]/.test(text)) return 'latin';
    return 'other';
  }

  function getTranslationQualityMode() {
    const mode = ITL.settings && ITL.settings.translationQuality;
    if (mode === 'fast' || mode === 'accurate') return mode;
    return 'balanced';
  }

  function countWordsApprox(str) {
    if (!str || !str.trim()) return 0;
    if (ITL.captionProcessor && typeof ITL.captionProcessor.estimateWordCount === 'function') {
      return ITL.captionProcessor.estimateWordCount(str);
    }
    const cjkMatches = str.match(CJK_GLOBAL_REGEX);
    const cjkCount = cjkMatches ? cjkMatches.length : 0;
    const nonCjk = str.replace(CJK_GLOBAL_REGEX, ' ').trim();
    const latinWords = nonCjk ? nonCjk.split(/\s+/).filter(Boolean).length : 0;
    return latinWords + Math.ceil(cjkCount / 2.5);
  }

  function isExcludedSpeakerToken(token) {
    const clean = (token || "").trim();
    if (!clean) return true;
    return NON_SPEAKER_JP_REGEX.test(clean) || NON_SPEAKER_LATIN_REGEX.test(clean);
  }

  /**
   * Separates high-confidence speaker tags from dialogue before sending to Google Translate
   * so character/VTuber names are not mistranslated (e.g. 【さくら】 -> [Cherry Blossom]).
   */
  function separateSpeakerPrefix(text) {
    if (!text || !text.trim()) {
      return { prefix: "", speaker: "", dialogue: "" };
    }
    const trimmed = text.trim();

    // 1. Japanese lenticular brackets: 【ぺこら】こんにちは or 【Peko】: Hello
    let m = trimmed.match(/^【([^】]{1,20})】\s*([:：\-]?)\s*(.+)$/s);
    if (m && m[3].trim() && !isExcludedSpeakerToken(m[1])) {
      const speaker = m[1].trim();
      const sep = m[2] || "";
      return {
        prefix: `【${speaker}】${sep ? sep + " " : " "}`,
        speaker,
        dialogue: m[3].trim()
      };
    }

    // 2. Square brackets with explicit separator: [Anya]: Waku waku!
    m = trimmed.match(/^\[([^\]]{1,20})\]\s*([:：\-])\s*(.+)$/s);
    if (m && m[3].trim() && !isExcludedSpeakerToken(m[1])) {
      const speaker = m[1].trim();
      const sep = m[2];
      return {
        prefix: `[${speaker}]${sep} `,
        speaker,
        dialogue: m[3].trim()
      };
    }

    // 3. Title-Case proper name inside square brackets without colon: [Ryuji] For real?!
    // Excludes ALL-CAPS SFX like [CRASH] and lowercase actions like [sighs]
    m = trimmed.match(/^\[([A-Z][a-z]{1,14}(?:\s+[A-Z][a-z]{1,14})?)\]\s+(.+)$/s);
    if (m && m[2].trim() && !isExcludedSpeakerToken(m[1])) {
      const speaker = m[1].trim();
      return {
        prefix: `[${speaker}] `,
        speaker,
        dialogue: m[2].trim()
      };
    }

    // 4. Title-Case speaker + ASCII colon + space: "Kirito: Stay cool!"
    m = trimmed.match(/^([A-Z][a-z]{1,14}(?:\s+[A-Z][a-z]{1,14})?):\s+(.+)$/s);
    if (m && m[2].trim() && !isExcludedSpeakerToken(m[1])) {
      const speaker = m[1].trim();
      return {
        prefix: `${speaker}: `,
        speaker,
        dialogue: m[2].trim()
      };
    }

    // 5. CJK / non-digit speaker + full-width colon: "ぺこら：はい！"
    m = trimmed.match(/^([^\s:：\[\]【】0-9]{1,12})：\s*(.+)$/s);
    if (m && m[2].trim() && !isExcludedSpeakerToken(m[1])) {
      const speaker = m[1].trim();
      return {
        prefix: `${speaker}：`,
        speaker,
        dialogue: m[2].trim()
      };
    }

    return { prefix: "", speaker: "", dialogue: trimmed };
  }

  function reattachSpeakerPrefix(prefix, translatedDialogue) {
    if (!prefix) return translatedDialogue;
    if (!translatedDialogue) return prefix.trim();
    return prefix.endsWith('：')
      ? `${prefix}${translatedDialogue}`
      : `${prefix.trimEnd()} ${translatedDialogue}`;
  }

  const NMT_DUP_FUNCTION_WORD_RE = /\b(the|a|an|i|you|we|they|he|she|it|is|are|was|were|to|of|in|on|at|for|with|that|this|and|but|or|not|yang|di|ke|dari|dan|atau|tetapi|tapi|dengan|untuk|pada|oleh|sebagai|karena|bahwa|saya|aku|kamu|dia|mereka|kita|kami|ini|itu|adalah|akan|sudah|telah|sedang|sangat|hanya)(?:\s+\1)+\b/gi;

  /**
   * Post-processor & NMT Naturalizer for Google Translate output:
   * - Removes zero-width characters & redundant spaces
   * - Fixes stray spaces & punctuation collisions (preserving "..." ellipses and "3.14" decimals)
   * - Deduplicates NMT double function-word stutters (safe for Indonesian reduplication like "sama sama")
   * - Repairs English lowercase pronoun contractions ("i'm" -> "I'm")
   */
  function postProcessTranslation(text) {
    if (!text) return "";
    return String(text)
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/\r?\n+/g, ' ')
      .replace(/[ \t\u3000]{2,}/g, ' ')
      .replace(/\.\s+\.\s+\./g, '...')
      .replace(/\s+([,!?;:。、！？）」』】])/g, '$1')
      .replace(/\s+\.(?!\.)/g, '.')
      .replace(/\(\s+/g, '(')
      .replace(/\s+\)/g, ')')
      .replace(/\[\s+/g, '[')
      .replace(/\s+\]/g, ']')
      .replace(/「\s+/g, '「')
      .replace(/\s+」/g, '」')
      .replace(/“\s+/g, '“')
      .replace(/\s+”/g, '”')
      .replace(/,\s*,+/g, ',')
      .replace(/(?<!\.),\.|(?<!\.)\.,/g, '.')
      .replace(/([?!])\.(?!\.)/g, '$1')
      .replace(/,\s*([?!])/g, '$1')
      .replace(/,([A-Za-zÀ-ÿ])/g, ', $1')
      .replace(/([!?])([A-Za-zÀ-ÿ])/g, '$1 $2')
      .replace(/^\s*(?:[-|]+|[,;]+)\s*/, '')
      .replace(/\[[a-z][a-z\s,'’\-]{1,30}\]/g, '')
      .replace(NMT_DUP_FUNCTION_WORD_RE, '$1')
      .replace(/\bi('(m|ve|ll|d))\b/g, 'I$1')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }

  function buildAnchorSentence(prevDialogue) {
    const trimmed = (prevDialogue || "").trim();
    if (!trimmed) return "";
    if (/[.!?。！？…]$/.test(trimmed)) return trimmed;
    return CJK_CHAR_REGEX.test(trimmed) ? `${trimmed}。` : `${trimmed}.`;
  }

  function getContextAnchors(now = Date.now()) {
    const mode = getTranslationQualityMode();
    if (mode === 'fast') return [];
    const maxAge = mode === 'accurate' ? CONTEXT_ACCURATE_MAX_AGE_MS : CONTEXT_MAX_AGE_MS;
    const maxCount = mode === 'accurate' ? 2 : 1;
    const valid = contextHistory.filter(entry => entry && entry.source && (now - entry.timestamp <= maxAge));
    return valid.slice(-maxCount);
  }

  function isActiveDualMode() {
    const s = ITL.settings;
    if (!s || s.useNativeTranslation === true) return false;
    let inShorts = false;
    try {
      inShorts = Boolean(typeof location !== 'undefined' && typeof location.pathname === 'string' && location.pathname.startsWith('/shorts/'));
    } catch (e) {}
    if (inShorts && (s.shortsTranslateMode === 'default' || s.shortsTranslateMode === 'dual')) {
      return s.shortsTranslateMode === 'dual';
    }
    return s.translateMode === 'dual';
  }

  function isDualRomajiNeededForDialogue(dialogue) {
    const s = ITL.settings;
    if (!s || !isActiveDualMode()) return false;
    if (s.dualTopTrack === 'original') return false;
    // Only Japanese cues rely on Google's Romaji track; Korean/Chinese/Latin Dual mode shows original CC on top
    const script = detectScriptFamily(dialogue);
    if (script === 'hangul' || script === 'latin' || script === 'cyrillic') return false;
    if (/[\u3040-\u30ff]/.test(dialogue)) return true;
    if (script === 'cjk') {
      return getSessionSourceLang() !== 'zh-CN';
    }
    return false;
  }

  function canUseContextForDialogue(dialogue, now = Date.now()) {
    // Only keep Japanese Dual-Romaji cues standalone so Romaji stays 100% single-cue;
    // Korean / Chinese / Original-Top Dual mode unlocks full Context Window accuracy!
    if (isDualRomajiNeededForDialogue(dialogue)) return false;
    const mode = getTranslationQualityMode();
    if (mode === 'fast') return false;
    const anchors = getContextAnchors(now);
    if (!anchors.length || !dialogue) return false;
    const lastEntry = anchors[anchors.length - 1];
    const prevNorm = lastEntry.source.trim().toLowerCase();
    const currNorm = dialogue.trim().toLowerCase();
    if (!prevNorm || !currNorm || prevNorm === currNorm) return false;
    if (currNorm.startsWith(prevNorm) || prevNorm.startsWith(currNorm)) return false;

    // Script-Switch Guard: never mix different writing systems (e.g. Latin/ID <-> CJK/ZH in react videos)
    const prevScript = detectScriptFamily(lastEntry.source);
    const currScript = detectScriptFamily(dialogue);
    if (prevScript !== 'other' && currScript !== 'other' && prevScript !== currScript) return false;

    const words = countWordsApprox(dialogue);
    const maxWords = mode === 'accurate' ? CONTEXT_ACCURATE_MAX_WORDS : CONTEXT_MAX_WORDS;
    const maxChars = mode === 'accurate' ? 95 : 45;
    return words >= 1 && words <= maxWords && dialogue.length <= maxChars;
  }

  function recordContextDialogue(dialogue, romaji = "") {
    if (!dialogue || !dialogue.trim()) return;
    const clean = dialogue.trim();
    if (clean.length <= CONTEXT_MAX_ANCHOR_CHARS) {
      const now = Date.now();
      const prev = contextHistory[contextHistory.length - 1];
      if (!prev || prev.source.toLowerCase() !== clean.toLowerCase()) {
        contextHistory.push({ source: clean, romaji: (romaji || "").trim(), timestamp: now });
        if (contextHistory.length > 2) contextHistory = contextHistory.slice(-2);
      } else {
        prev.timestamp = now;
        if (romaji) prev.romaji = romaji.trim();
      }
      lastContextSource = clean;
      lastContextRomaji = (romaji || "").trim();
      lastContextTimestamp = now;
    } else {
      contextHistory = [];
      lastContextSource = "";
      lastContextRomaji = "";
      lastContextTimestamp = 0;
    }
  }

  function getCachedTranslation(text, targetLang) {
    if (!text || !text.trim()) return null;
    const { prefix, dialogue: rawDialogue } = separateSpeakerPrefix(text);
    const dialogue = cleanAsrNoise(rawDialogue);

    if (canUseContextForDialogue(dialogue)) {
      const anchors = getContextAnchors();
      const anchorBlock = anchors.map(a => buildAnchorSentence(a.source)).join('\n');
      const ctxDialogueKey = `ctx:${targetLang}:${anchorBlock}\n${dialogue}`;
      if (translationCache.has(ctxDialogueKey)) {
        const cachedDlg = translationCache.get(ctxDialogueKey);
        return prefix
          ? { ...cachedDlg, translation: reattachSpeakerPrefix(prefix, cachedDlg.translation) }
          : cachedDlg;
      }
    }

    const fullCacheKey = `${targetLang}:${text}`;
    if (translationCache.has(fullCacheKey)) {
      return translationCache.get(fullCacheKey);
    }

    if (dialogue !== text) {
      const dlgCacheKey = `${targetLang}:${dialogue}`;
      if (translationCache.has(dlgCacheKey)) {
        const cachedDlg = translationCache.get(dlgCacheKey);
        return prefix
          ? { ...cachedDlg, translation: reattachSpeakerPrefix(prefix, cachedDlg.translation) }
          : cachedDlg;
      }
    }

    return null;
  }

  function getActiveGlossaryEntries(sampleText = '') {
    if (!ITL.settings || ITL.settings.glossaryEnabled === false) return [];
    if (sampleText && ITL.channelProfile && typeof ITL.channelProfile.observeCaptionForAutoPack === 'function') {
      ITL.channelProfile.observeCaptionForAutoPack(sampleText, { silent: true });
    }
    const custom = Array.isArray(ITL.settings.customGlossary) ? ITL.settings.customGlossary : [];
    const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
    if (commonApi && typeof commonApi.getMergedGlossaryEntries === 'function') {
      const packOpts = typeof commonApi.resolveGlossaryPackOptions === 'function'
        ? commonApi.resolveGlossaryPackOptions(ITL.settings, ITL.autoDetectedPacks)
        : {
            includeWuwa: ITL.settings.wuwaGlossaryEnabled !== false,
            includeGenshin: ITL.settings.genshinGlossaryEnabled === true,
            includeHsr: ITL.settings.hsrGlossaryEnabled === true,
            includeZzz: ITL.settings.zzzGlossaryEnabled === true,
            includeArknights: ITL.settings.arknightsGlossaryEnabled === true
          };
      return commonApi.getMergedGlossaryEntries(custom, packOpts);
    }
    return custom;
  }

  const localTranslatorCache = new Map();

  function detectRoughSourceLang(text) {
    if (!text) return 'en';
    if (/[\u3040-\u309F\u30A0-\u30FF]/.test(text)) return 'ja';
    if (/[\uAC00-\uD7AF]/.test(text)) return 'ko';
    if (/[\u4E00-\u9FFF]/.test(text)) return getSessionSourceLang() === 'zh-CN' ? 'zh' : 'ja';
    return 'en';
  }

  async function tryChromeLocalFallback(dialogue, targetLang) {
    try {
      const api = (typeof globalThis !== 'undefined' && globalThis.Translator)
        ? globalThis.Translator
        : ((typeof self !== 'undefined' && self.Translator) ? self.Translator : null);
      if (!api || typeof api.availability !== 'function' || typeof api.create !== 'function') {
        return null;
      }

      const sourceLanguage = detectRoughSourceLang(dialogue);
      const targetLanguage = String(targetLang || 'en').split('-')[0];
      if (!targetLanguage || sourceLanguage === targetLanguage) return null;

      const pairKey = `${sourceLanguage}->${targetLanguage}`;
      let instance = localTranslatorCache.get(pairKey);
      if (instance && typeof instance.then === 'function') {
        instance = await instance;
      } else if (!instance) {
        const createPromise = (async () => {
          const status = await api.availability({ sourceLanguage, targetLanguage });
          if (status !== 'available' && status !== 'readily') return null;
          const created = await api.create({ sourceLanguage, targetLanguage });
          return (created && typeof created.translate === 'function') ? created : null;
        })();
        localTranslatorCache.set(pairKey, createPromise);
        instance = await createPromise;
        if (instance) {
          localTranslatorCache.set(pairKey, instance);
        } else {
          localTranslatorCache.delete(pairKey);
        }
      }
      if (!instance) return null;

      const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
      const glossaryEntries = getActiveGlossaryEntries(dialogue);
      const preMasked = (glossaryEntries.length > 0 && commonApi && typeof commonApi.applyGlossaryPreTranslate === 'function')
        ? commonApi.applyGlossaryPreTranslate(dialogue, glossaryEntries, { pass: 'pre', naturalNouns: false, targetLang })
        : { maskedText: dialogue, tokens: [] };

      const translated = await instance.translate(preMasked.maskedText);
      if (!translated || typeof translated !== 'string') return null;

      const finalTrans = (glossaryEntries.length > 0 && commonApi && typeof commonApi.applyGlossaryPostTranslate === 'function')
        ? commonApi.applyGlossaryPostTranslate(translated, glossaryEntries, preMasked.tokens)
        : translated;

      return {
        translation: postProcessTranslation(finalTrans),
        romaji: '',
        sourceLang: sourceLanguage,
        isLocalFallback: true
      };
    } catch (e) {
      return null;
    }
  }

  function sendTranslationRequest(queryText, targetLang, reqId, timestamp, forcedSourceLang = 'auto', reqOptions = {}) {
    const isDualMode = isActiveDualMode();
    const wantOriginalTop = Boolean(ITL.settings && ITL.settings.dualTopTrack === 'original');
    const needRomaji = isDualMode && !wantOriginalTop && !reqOptions.isRescue && (
      forcedSourceLang === 'ja' ||
      (forcedSourceLang === 'auto' && !/[\uac00-\ud7af]/.test(queryText))
    );
    const inFlightKey = `${forcedSourceLang}:${targetLang}:${needRomaji ? '1' : '0'}:${queryText}`;
    if (inFlightRequests.has(inFlightKey)) {
      return inFlightRequests.get(inFlightKey);
    }

    const reqPromise = new Promise((resolve) => {
      try {
        const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
        const glossaryEntries = getActiveGlossaryEntries(queryText);
        const useNaturalNouns = forcedSourceLang === 'ko' || forcedSourceLang === 'ja' || /[\uac00-\ud7af\u3040-\u30ff]/.test(queryText);
        const preMasked = (glossaryEntries.length > 0 && commonApi && typeof commonApi.applyGlossaryPreTranslate === 'function')
          ? commonApi.applyGlossaryPreTranslate(queryText, glossaryEntries, { pass: 'pre', naturalNouns: useNaturalNouns, targetLang })
          : { maskedText: queryText, tokens: [] };

        let outgoingText = preMasked.maskedText;
        // Apply KR/JP slang paraphrase & unpunctuated live-ASR clause splitting after glossary masking
        // (so user Custom Glossary always wins, and Japanese Dual Romaji stays faithful to spoken audio).
        if (!needRomaji) {
          outgoingText = normalizeStreamSlang(outgoingText, forcedSourceLang);
          outgoingText = injectClauseBoundaries(outgoingText, forcedSourceLang);
        }

        let isResolved = false;
        const fallbackTimeout = setTimeout(() => {
          if (!isResolved) {
            debugLog(`[ImmerseTL-DEBUG] sendMessage 8000ms timeout - reqId: ${reqId}`);
            isResolved = true;
            resolve(null);
          }
        }, 8000);

        if (!chrome.runtime || !chrome.runtime.sendMessage) {
          clearTimeout(fallbackTimeout);
          throw new Error("Extension context invalidated");
        }

        chrome.runtime.sendMessage(
          { action: 'fetchTranslation', text: outgoingText, targetLang: targetLang, needRomaji: needRomaji, sourceLang: forcedSourceLang },
          (response) => {
            if (isResolved) return;
            isResolved = true;
            clearTimeout(fallbackTimeout);

            const finishTs = Date.now();
            debugLog(`[ImmerseTL-DEBUG] Translation request FINISH - reqId: ${reqId}, duration: ${finishTs - timestamp}ms`);

            if (chrome.runtime.lastError || !response || !response.success) {
              const errMsg = chrome.runtime.lastError?.message || response?.error || 'unknown';
              if (response && response.rateLimited === true && ITL.overlay && typeof ITL.overlay.setRateLimitBanner === 'function') {
                ITL.overlay.setRateLimitBanner(true);
              }
              if (!String(errMsg).toLowerCase().includes('abort')) {
                debugLog(`[ImmerseTL-DEBUG] Proxy API Translation Error - reqId: ${reqId}, msg: ${errMsg}`);
              }
              resolve(null);
              return;
            }

            if (ITL.overlay && typeof ITL.overlay.setRateLimitBanner === 'function') {
              ITL.overlay.setRateLimitBanner(false);
            }

            const rawTrans = response.translation || "";
            const rawRomaji = response.romaji || "";
            const finalTrans = (glossaryEntries.length > 0 && commonApi && typeof commonApi.applyGlossaryPostTranslate === 'function')
              ? commonApi.applyGlossaryPostTranslate(rawTrans, glossaryEntries, preMasked.tokens, { pass: 'post' })
              : rawTrans;
            const finalRomaji = (preMasked.tokens.length > 0 && commonApi && typeof commonApi.restoreGlossaryRomaji === 'function')
              ? commonApi.restoreGlossaryRomaji(rawRomaji, preMasked.tokens)
              : rawRomaji;

            const baseTgtForRecord = String(targetLang || '').toLowerCase().split('-')[0];
            const echoedRaw = LATIN_TARGET_LANGS.has(baseTgtForRecord) && countForeignChars(queryText) >= 2 && countForeignChars(finalTrans) >= countForeignChars(queryText);
            if (response.sourceLang && !reqOptions.skipSessionRecord && !echoedRaw) {
              recordSessionSourceLang(response.sourceLang);
            }

            resolve({
              translation: finalTrans,
              romaji: finalRomaji,
              sourceLang: response.sourceLang || ""
            });
          }
        );
      } catch (e) {
        if (e.message && e.message.includes("Extension context invalidated")) {
          debugLog(`[ImmerseTL] Extension context disconnected. Shutting down UI to prevent error flood. Please refresh the page.`);
          if (ITL.captionSource && typeof ITL.captionSource.cleanup === 'function') {
            ITL.captionSource.cleanup();
          }
          if (ITL.overlay && typeof ITL.overlay.clear === 'function') {
            ITL.overlay.clear();
          }
        } else {
          console.warn(`[ImmerseTL-DEBUG] Error in fetchTranslation - reqId: ${reqId}`, e);
        }
        resolve(null);
      }
    });

    inFlightRequests.set(inFlightKey, reqPromise);
    reqPromise.finally(() => {
      if (inFlightRequests.get(inFlightKey) === reqPromise) {
        inFlightRequests.delete(inFlightKey);
      }
    });
    return reqPromise;
  }

  const LATIN_TARGET_LANGS = new Set(['en', 'id', 'ms', 'es', 'fr', 'de', 'pt', 'it', 'vi', 'tl', 'nl', 'pl', 'tr']);
  // Surgical contiguous foreign-script run matcher (does NOT swallow already-translated English phrases between two CJK chunks)
  const UNTRANSLATED_FOREIGN_RUN_REGEX = /([\u3040-\u30ff\u4e00-\u9fff\u3400-\u4dbf\uac00-\ud7af](?:[\u3040-\u30ff\u4e00-\u9fff\u3400-\u4dbf\uac00-\ud7af\u3000-\u303f\uff00-\uffef]|(?:\s+(?=[\u3040-\u30ff\u4e00-\u9fff\u3400-\u4dbf\uac00-\ud7af])))*[\u3040-\u30ff\u4e00-\u9fff\u3400-\u4dbf\uac00-\ud7af])/g;
  // Strictly Chinese-exclusive Simplified & Traditional chars (0% overlap with modern Japanese Jōyō Kanji!)
  const CHINESE_EXCLUSIVE_CHAR_RE = /[们这为让说给还吗么从对关欢实听现样应种总个边过车长门问时进经东两书买亲們這讓嗎麼沒裡從對關歡實體聽樣應總經邊說會來與將兩學國點發覺戰氣廣當號圖變傳轉處條區寶萬樂聲畫數戲壞]/;
  const BILINGUAL_CN_SPAN_RE = /([\u4e00-\u9fff\u3400-\u4dbf]{6,}|[\u4e00-\u9fff\u3400-\u4dbf]*[们这为让说给还吗么从对关欢实听现样应种总个边过车长门问时进经东两书买亲們這讓嗎麼沒裡從對關歡實體聽樣應總經邊說會來與將兩學國點發覺戰氣廣當號圖變傳轉處條區寶萬樂聲畫數戲壞][\u4e00-\u9fff\u3400-\u4dbf]*)/g;
  const BILINGUAL_HANGUL_SPAN_RE = /([\uac00-\ud7af](?:[\uac00-\ud7af\s0-9,.!?~'’\-]*[\uac00-\ud7af])?)/g;
  const FOREIGN_SCRIPT_CHAR_RE = /[\u3040-\u30ff\u4e00-\u9fff\u3400-\u4dbf\uac00-\ud7af]/g;

  /**
   * Detects genuinely bilingual cues (e.g., JP VTuber + CN livestream, or KR streamer + CN/JP clip
   * merged into one YouTube Live CC line) and segments them into 2-4 clean language-tagged chunks
   * so fetchTranslation can translate all languages in parallel in a single round-trip.
   * Returns null for normal single-language cues (O(1) fast path).
   */
  function splitBilingualCue(text, targetLang) {
    if (!text || typeof text !== 'string') return null;
    const baseTarget = String(targetLang || '').toLowerCase().split('-')[0];
    if (!LATIN_TARGET_LANGS.has(baseTarget)) return null;
    if (isDualRomajiNeededForDialogue(text)) return null;

    const trimmed = text.trim();
    if (trimmed.length < 6) return null;

    const hangulCount = (trimmed.match(/[\uac00-\ud7af]/g) || []).length;
    const kanaCount = (trimmed.match(/[\u3040-\u30ff]/g) || []).length;
    const hanCount = (trimmed.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
    const hasCnExclusive = CHINESE_EXCLUSIVE_CHAR_RE.test(trimmed);

    const hasKrAndCjk = hangulCount >= 2 && (kanaCount >= 2 || hanCount >= 4 || (hanCount >= 2 && hasCnExclusive));
    const hasJpAndCn = kanaCount >= 2 && ((hasCnExclusive && hanCount >= 3) || /[\u4e00-\u9fff\u3400-\u4dbf]{6,}/.test(trimmed));
    if (!hasKrAndCjk && !hasJpAndCn) return null;

    // Step 1: Partition into coarse raw pieces with tentative source language tags
    const rawTokens = [];
    const pushWithCnSplit = (subStr) => {
      if (!subStr) return;
      if (!/[\u3040-\u30ff]/.test(subStr)) {
        const subHan = (subStr.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
        if (subHan >= 2) {
          const isShortJpKanji = subHan <= 4 && !CHINESE_EXCLUSIVE_CHAR_RE.test(subStr) && getSessionSourceLang() === 'ja';
          rawTokens.push({ text: subStr, sl: isShortJpKanji ? 'ja' : 'zh-CN' });
        } else {
          rawTokens.push({ text: subStr, sl: 'neutral' });
        }
        return;
      }
      BILINGUAL_CN_SPAN_RE.lastIndex = 0;
      let cursor = 0;
      let m;
      while ((m = BILINGUAL_CN_SPAN_RE.exec(subStr)) !== null) {
        const span = m[0];
        const spanHan = (span.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
        if (spanHan < 3) continue;
        if (m.index > cursor) {
          const before = subStr.slice(cursor, m.index);
          const tailAscii = before.match(/^(.+?[.!?。！？])\s*([A-Za-z0-9\-'’\s]+)$/);
          if (tailAscii && /[\u3040-\u30ff]/.test(tailAscii[1])) {
            rawTokens.push({ text: tailAscii[1], sl: 'ja' });
            rawTokens.push({ text: tailAscii[2], sl: 'neutral' });
          } else {
            rawTokens.push({ text: before, sl: /[\u3040-\u30ff]/.test(before) ? 'ja' : 'neutral' });
          }
        }
        rawTokens.push({ text: span, sl: 'zh-CN' });
        cursor = m.index + span.length;
      }
      if (cursor < subStr.length) {
        const rest = subStr.slice(cursor);
        rawTokens.push({ text: rest, sl: /[\u3040-\u30ff]/.test(rest) ? 'ja' : 'neutral' });
      }
    };

    if (hasKrAndCjk) {
      BILINGUAL_HANGUL_SPAN_RE.lastIndex = 0;
      let cursor = 0;
      let m;
      while ((m = BILINGUAL_HANGUL_SPAN_RE.exec(trimmed)) !== null) {
        if (m.index > cursor) {
          pushWithCnSplit(trimmed.slice(cursor, m.index));
        }
        rawTokens.push({ text: m[0], sl: 'ko' });
        cursor = m.index + m[0].length;
      }
      if (cursor < trimmed.length) {
        pushWithCnSplit(trimmed.slice(cursor));
      }
    } else {
      pushWithCnSplit(trimmed);
    }

    // Step 2: Attach neutral punctuation/ASCII chunks to adjacent language segment & merge same-lang neighbors
    const merged = [];
    let pendingNeutral = '';
    for (let i = 0; i < rawTokens.length; i++) {
      const tk = rawTokens[i];
      if (!tk.text) continue;
      if (tk.sl === 'neutral') {
        const isPurePunct = /^[\s,.!?。！？、…~]+$/.test(tk.text);
        const prevEndedSentence = merged.length > 0 && /[.!?。！？]\s*$/.test(merged[merged.length - 1].text);
        if (merged.length > 0 && (isPurePunct || !prevEndedSentence)) {
          merged[merged.length - 1].text += tk.text;
        } else {
          pendingNeutral += tk.text;
        }
        continue;
      }
      const chunkText = (pendingNeutral ? pendingNeutral + tk.text : tk.text);
      pendingNeutral = '';
      if (merged.length > 0 && merged[merged.length - 1].sl === tk.sl) {
        merged[merged.length - 1].text += chunkText;
      } else {
        merged.push({ text: chunkText, sl: tk.sl });
      }
    }
    if (pendingNeutral && merged.length > 0) {
      merged[merged.length - 1].text += pendingNeutral;
    }

    const cleaned = merged
      .map(s => ({ text: s.text.trim(), sl: s.sl }))
      .filter(s => s.text && countForeignChars(s.text) >= 2);

    const uniqueLangs = new Set(cleaned.map(s => s.sl));
    if (cleaned.length < 2 || cleaned.length > 4 || uniqueLangs.size < 2) {
      return null;
    }
    return cleaned;
  }

  function countForeignChars(str) {
    if (!str) return 0;
    const m = String(str).match(FOREIGN_SCRIPT_CHAR_RE);
    return m ? m.length : 0;
  }

  function detectDominantSourceLang(text, targetLang) {
    if (!text) return 'auto';
    const baseTarget = String(targetLang || '').toLowerCase().split('-')[0];
    const hangulCount = (text.match(/[\uac00-\ud7af]/g) || []).length;
    const kanaCount = (text.match(/[\u3040-\u30ff]/g) || []).length;
    const hanCount = (text.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
    const latinCount = (text.match(/[A-Za-z]/g) || []).length;
    const hasCnExclusive = CHINESE_EXCLUSIVE_CHAR_RE.test(text);

    // Unmistakable Korean Hangul (including short 1-syllable cues like "왜", "뭐", without hijacking long English cues)
    if (kanaCount === 0 && baseTarget !== 'ko' && (hangulCount >= 2 || (hangulCount === 1 && latinCount < 4))) {
      if (hangulCount >= 2 && hangulCount * 2 >= latinCount && !hasCnExclusive) recordSessionSourceLang('ko');
      return 'ko';
    }
    // Mixed JP Kana + Chinese-exclusive sentence in react streams: route to dominant side without polluting session lock
    if (kanaCount >= 1 && hasCnExclusive && hanCount >= kanaCount * 2 && baseTarget !== 'zh') {
      return 'zh-CN';
    }
    // Unmistakable Japanese Kana (including Kanji+1-Kana cues like "見て", "行く", "好き")
    if (hangulCount === 0 && baseTarget !== 'ja' && (kanaCount >= 2 || (kanaCount === 1 && (hanCount >= 1 || latinCount < 4)))) {
      if (!hasCnExclusive && (kanaCount >= 2 || (kanaCount === 1 && hanCount >= 1)) && (kanaCount + hanCount) * 2 >= latinCount) {
        recordSessionSourceLang('ja');
      }
      return 'ja';
    }
    // Mixed Hangul + Kana: pick dominant script
    if (hangulCount > 0 && kanaCount > 0) {
      if (hangulCount >= kanaCount && baseTarget !== 'ko') return 'ko';
      if (kanaCount > hangulCount && baseTarget !== 'ja') return 'ja';
    }
    // Pure Han/Kanji cues: distinguish Chinese sentences (>=6 Han or CN-exclusive chars) from short JP Kanji ("大丈夫", "了解")
    if (hanCount >= 1 && hangulCount === 0 && kanaCount === 0) {
      if ((hasCnExclusive || hanCount >= 6) && baseTarget !== 'zh') {
        return 'zh-CN';
      }
      const sessionLang = getSessionSourceLang();
      if (sessionLang === 'ja' && hanCount <= 4 && baseTarget !== 'ja') return 'ja';
      if (sessionLang === 'zh-CN' && baseTarget !== 'zh') return 'zh-CN';
      if (hanCount >= 5 && baseTarget !== 'zh') return 'zh-CN';
    }
    return 'auto';
  }

  async function rescueMixedScriptTranslation(translatedText, targetLang, reqId, timestamp, failedSourceLang = '') {
    const baseTarget = String(targetLang || '').toLowerCase().split('-')[0];
    if (!LATIN_TARGET_LANGS.has(baseTarget) || !translatedText) return translatedText;
    const matches = translatedText.match(UNTRANSLATED_FOREIGN_RUN_REGEX);
    if (!matches || matches.length === 0) return translatedText;

    let result = translatedText;
    const hasLatin = /[A-Za-z]/.test(translatedText);
    const sessionLang = getSessionSourceLang();
    const normFailed = normalizeSourceLangCode(failedSourceLang);

    const uniqueChunks = Array.from(new Set(matches.slice(0, 4)));
    const settled = await Promise.all(uniqueChunks.map(async (chunk) => {
      const cjkCount = countForeignChars(chunk);
      if (cjkCount < (hasLatin ? 2 : 3)) return null;

      let primarySl = 'zh-CN';
      if (/[\u3040-\u30ff]/.test(chunk)) {
        primarySl = 'ja';
      } else if (/[\uac00-\ud7af]/.test(chunk)) {
        primarySl = 'ko';
      } else if (normFailed === 'ja' || CHINESE_EXCLUSIVE_CHAR_RE.test(chunk) || cjkCount >= 5) {
        // Pure Han chunk that survived a Japanese translation pass (or has >=5 Han / CN chars) is almost certainly Chinese!
        primarySl = 'zh-CN';
      } else if (normFailed === 'zh-CN') {
        primarySl = 'ja';
      } else {
        primarySl = (sessionLang === 'ja') ? 'ja' : 'zh-CN';
      }

      let rescued = await sendTranslationRequest(chunk, targetLang, reqId, timestamp, primarySl, { isRescue: true, skipSessionRecord: true });
      let rescuedText = (rescued && rescued.translation) ? rescued.translation.trim() : '';

      // 2nd-chance fallback: if the primary rescue language echoed back untranslated foreign text,
      // automatically retry once with the complementary CJK language (zh-CN <-> ja) or auto.
      const stillForeign = !rescuedText || countForeignChars(rescuedText) >= Math.max(2, Math.ceil(cjkCount * 0.5));
      if (stillForeign) {
        const altSl = primarySl === 'ja' ? 'zh-CN' : (primarySl === 'zh-CN' ? 'ja' : 'auto');
        if (altSl !== primarySl) {
          const retryRes = await sendTranslationRequest(chunk, targetLang, reqId, timestamp, altSl, { isRescue: true, skipSessionRecord: true });
          const retryText = (retryRes && retryRes.translation) ? retryRes.translation.trim() : '';
          if (retryText && countForeignChars(retryText) < countForeignChars(rescuedText || chunk)) {
            rescuedText = retryText;
          }
        }
      }

      if (rescuedText && countForeignChars(rescuedText) < cjkCount) {
        return { chunk, rescuedText };
      }
      return null;
    }));

    for (const item of settled) {
      if (item) {
        result = result.split(item.chunk).join(' ' + item.rescuedText + ' ');
      }
    }
    return postProcessTranslation(result);
  }

  async function fetchTranslation(text, targetLang, options = {}) {
    if (!text || !text.trim()) return null;

    const useContext = options && options.useContext === true;
    const { prefix, dialogue: rawDialogue } = separateSpeakerPrefix(text);
    const dialogue = cleanAsrNoise(rawDialogue);
    const fullCacheKey = `${targetLang}:${text}`;
    const dlgCacheKey = `${targetLang}:${dialogue}`;

    globalRequestCount++;
    const reqId = globalRequestCount;
    const timestamp = Date.now();
    const inferredSl = detectDominantSourceLang(dialogue, targetLang);
    const bilingualSegments = splitBilingualCue(dialogue, targetLang);

    // 1. Guarded Short-Cue / VOD Context Path (only when opted in, not bilingual, and guards pass)
    if (useContext && !bilingualSegments && canUseContextForDialogue(dialogue, timestamp)) {
      const anchors = getContextAnchors(timestamp);
      const anchorBlock = anchors.map(a => buildAnchorSentence(a.source)).join('\n');
      const expectedLineCount = anchors.length + 1;
      const ctxCacheKey = `ctx:${targetLang}:${anchorBlock}\n${dialogue}`;

      if (translationCache.has(ctxCacheKey)) {
        debugLog(`[ImmerseTL-DEBUG] CONTEXT CACHE HIT - reqId: ${reqId}`);
        const cachedDlg = translationCache.get(ctxCacheKey);
        recordContextDialogue(dialogue, cachedDlg.romaji);
        return prefix
          ? { ...cachedDlg, translation: reattachSpeakerPrefix(prefix, cachedDlg.translation) }
          : cachedDlg;
      }

      const combinedQuery = `${anchorBlock}\n${dialogue}`;
      const ctxRaw = await sendTranslationRequest(combinedQuery, targetLang, reqId, timestamp, inferredSl);
      if (ctxRaw && ctxRaw.translation) {
        const transLines = ctxRaw.translation.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        if (transLines.length === expectedLineCount) {
          let extractedRomaji = "";
          let romajiValid = true;

          if (ctxRaw.sourceLang === 'ja' && ctxRaw.romaji) {
            const romajiLines = ctxRaw.romaji.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
            if (romajiLines.length === expectedLineCount) {
              extractedRomaji = romajiLines[expectedLineCount - 1];
            } else if (anchors.length === 1 && lastContextRomaji && ctxRaw.romaji.toLowerCase().startsWith(lastContextRomaji.toLowerCase())) {
              extractedRomaji = ctxRaw.romaji.slice(lastContextRomaji.length).replace(/^[.。、\s]+/, '').trim();
            } else if (isActiveDualMode()) {
              romajiValid = false; // Fall back to standalone so Dual Romaji never mixes two cues
            }
          }

          if (romajiValid) {
            const cleanDialogueTrans = await rescueMixedScriptTranslation(
              postProcessTranslation(transLines[expectedLineCount - 1]),
              targetLang,
              reqId,
              timestamp,
              (inferredSl && inferredSl !== 'auto') ? inferredSl : ctxRaw.sourceLang
            );
            const dlgResult = {
              translation: cleanDialogueTrans,
              romaji: extractedRomaji,
              sourceLang: ctxRaw.sourceLang
            };
            const baseTgt = String(targetLang || '').toLowerCase().split('-')[0];
            const isUntranslatedEcho = LATIN_TARGET_LANGS.has(baseTgt) && countForeignChars(dialogue) >= 2 && countForeignChars(cleanDialogueTrans) >= countForeignChars(dialogue);
            if (!isUntranslatedEcho) {
              setCacheEntry(ctxCacheKey, dlgResult);
            }
            recordContextDialogue(dialogue, extractedRomaji);
            return prefix
              ? { ...dlgResult, translation: reattachSpeakerPrefix(prefix, cleanDialogueTrans) }
              : dlgResult;
          }
        }
        debugLog(`[ImmerseTL-DEBUG] Context line-split mismatch, falling back to standalone - reqId: ${reqId}`);
      }
    }

    // 2. Standard Cache Check
    if (translationCache.has(fullCacheKey)) {
      debugLog(`[ImmerseTL-DEBUG] CACHE HIT - reqId: ${reqId}, textLen: ${text.length}`);
      const hit = translationCache.get(fullCacheKey);
      if (useContext) recordContextDialogue(dialogue, hit.romaji);
      return hit;
    }
    if (dialogue !== text && translationCache.has(dlgCacheKey)) {
      debugLog(`[ImmerseTL-DEBUG] DIALOGUE CACHE HIT - reqId: ${reqId}, textLen: ${dialogue.length}`);
      const dlgHit = translationCache.get(dlgCacheKey);
      const fullResult = prefix
        ? { ...dlgHit, translation: reattachSpeakerPrefix(prefix, dlgHit.translation) }
        : dlgHit;
      setCacheEntry(fullCacheKey, fullResult);
      if (useContext) recordContextDialogue(dialogue, dlgHit.romaji);
      return fullResult;
    }

    // 3. Parallel Bilingual Pre-Segmenter (translates JP+CN / KR+CN / KR+JP react cues in 1 parallel round-trip)
    if (bilingualSegments && bilingualSegments.length >= 2) {
      debugLog(`[ImmerseTL-DEBUG] Parallel bilingual split (${bilingualSegments.length} segments) - reqId: ${reqId}`);
      const segResults = await Promise.all(
        bilingualSegments.map(seg =>
          sendTranslationRequest(seg.text, targetLang, reqId, timestamp, seg.sl, { isRescue: true, skipSessionRecord: true })
        )
      );
      if (segResults.some(r => r && r.translation)) {
        const joined = segResults
          .map((r, idx) => (r && r.translation && r.translation.trim()) ? r.translation.trim() : bilingualSegments[idx].text)
          .join(' ');
        const cleanDialogueTrans = await rescueMixedScriptTranslation(
          postProcessTranslation(joined),
          targetLang,
          reqId,
          timestamp,
          bilingualSegments[0].sl
        );
        const dlgResult = {
          translation: cleanDialogueTrans,
          romaji: '',
          sourceLang: bilingualSegments[0].sl
        };
        const baseTgtBi = String(targetLang || '').toLowerCase().split('-')[0];
        const isUntranslatedBi = LATIN_TARGET_LANGS.has(baseTgtBi) && countForeignChars(dialogue) >= 2 && countForeignChars(cleanDialogueTrans) >= countForeignChars(dialogue);
        if (!isUntranslatedBi) {
          setCacheEntry(dlgCacheKey, dlgResult);
        }
        if (prefix) {
          const fullResult = { ...dlgResult, translation: reattachSpeakerPrefix(prefix, cleanDialogueTrans) };
          if (!isUntranslatedBi) setCacheEntry(fullCacheKey, fullResult);
          return fullResult;
        }
        return dlgResult;
      }
    }

    // 4. Standalone Translation Fetch (on clean dialogue without speaker prefix)
    debugLog(`[ImmerseTL-DEBUG] CACHE MISS - reqId: ${reqId}, textLen: ${dialogue.length}`);
    debugLog(`[ImmerseTL-DEBUG] Translation request START - reqId: ${reqId}, target: ${targetLang}, ts: ${timestamp}`);

    const rawRes = await sendTranslationRequest(dialogue, targetLang, reqId, timestamp, inferredSl);
    if (!rawRes) {
      const localRes = await tryChromeLocalFallback(dialogue, targetLang);
      if (!localRes) return null;
      return prefix
        ? { ...localRes, translation: reattachSpeakerPrefix(prefix, localRes.translation) }
        : localRes;
    }

    const cleanDialogueTrans = await rescueMixedScriptTranslation(
      postProcessTranslation(rawRes.translation),
      targetLang,
      reqId,
      timestamp,
      (inferredSl && inferredSl !== 'auto') ? inferredSl : rawRes.sourceLang
    );
    const dlgResult = {
      translation: cleanDialogueTrans,
      romaji: rawRes.romaji,
      sourceLang: rawRes.sourceLang
    };

    const baseTgt = String(targetLang || '').toLowerCase().split('-')[0];
    const isUntranslatedEcho = LATIN_TARGET_LANGS.has(baseTgt) && countForeignChars(dialogue) >= 2 && countForeignChars(cleanDialogueTrans) >= countForeignChars(dialogue);
    if (!isUntranslatedEcho) {
      setCacheEntry(dlgCacheKey, dlgResult);
    }
    if (useContext) {
      recordContextDialogue(dialogue, rawRes.romaji);
    }

    if (prefix) {
      const fullResult = {
        translation: reattachSpeakerPrefix(prefix, cleanDialogueTrans),
        romaji: rawRes.romaji,
        sourceLang: rawRes.sourceLang
      };
      if (!isUntranslatedEcho) {
        setCacheEntry(fullCacheKey, fullResult);
      }
      return fullResult;
    }

    return dlgResult;
  }

  const HIGHLIGHT_EMOJI_DICT = [
    { regex: /(?<!-)\b(wkwk+|haha+|hehe+|lol+|lmao|rofl|xixi+)\b(?!-)/gi, emoji: '🤣' },
    { regex: /(?<!-)\b(sugoi|keren|mantap|gila|wow|omg|astaga)\b(?!-)/gi, emoji: '✨' },
    { regex: /(?<!-)\b(sedih|nangis|sad|hiks)\b(?!-)/gi, emoji: '😭' },
    { regex: /(?<!-)\b(marah|kesel|angry|baka|yamete|stop)\b(?!-)/gi, emoji: '💢' },
    { regex: /(?<!-)\b(kawaii|cute|lucu|gemes)\b(?!-)/gi, emoji: '🥰' },
    { regex: /(?<!-)\b(terima kasih|makasih|arigatou|thanks|maaf|sorry|gomen)\b(?!-)/gi, emoji: '🙏' },
    { regex: /(?<!-)\b(capek|lelah|tired)\b(?!-)/gi, emoji: '😩' },
    { regex: /(?<!-)\b(lapar|makan|food|hungry)\b(?!-)/gi, emoji: '🤤' },
    { regex: /(?<!-)\b(gg|menang|yatta|hore|win)\b(?!-)/gi, emoji: '🎉' },
    { regex: /(?<!-)\b(anjir+|anjay+|bjir+|jir+|njir+)\b(?!-)/gi, emoji: '💀' },
    { regex: /(?<!-)\b(bro|bang|cuy|bg|ges)\b(?!-)/gi, emoji: '🗿' },
    { regex: /(?<!-)\b(uang|money|duit|pay|bayar|beli)\b(?!-)/gi, emoji: '💸' },
    { regex: /(?<!-)\b(nani|arara|oops)\b(?!-)/gi, emoji: '' }
  ];

  function escapeHtml(str) {
    if (!str) return "";
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function highlightSafeText(text, glowEnabled, allowEmoji = true) {
    if (!text) return "";

    const isGlowActive = glowEnabled !== undefined
      ? Boolean(glowEnabled)
      : (ITL.settings ? ITL.settings.wordGlowEnabled !== false : true);
    const autoEmoji = allowEmoji && (ITL.settings ? (ITL.settings.autoEmojiEnabled === true) : false);

    // 1. Initial Strict HTML Entity Sanitization
    let safe = escapeHtml(text);

    // Fast path: neither semantic word glow nor auto-emoji is enabled
    if (!isGlowActive && !autoEmoji) {
      return safe;
    }

    const tags = [];
    function pushTag(html) {
      const placeholder = `\x01TAG_${tags.length}\x02`;
      tags.push(html);
      return placeholder;
    }

    if (isGlowActive) {
      // 2. Quoted Dialogue & Expressions FIRST (before quotes are added by any span class)
      safe = safe.replace(/(["“][^"“”]+["”])/g, (m) => {
        return pushTag(`<span class="yt-highlight-quote">${m}</span>`);
      });

      // 3. Brackets, SFX & Stage Directions (e.g. [Applause], (laughter), 【Notice】)
      safe = safe.replace(/(\[.*?\]|\(.*?\)|【.*?】|（.*?）)/g, (m) => {
        return pushTag(`<span class="yt-highlight-bracket">${m}</span>`);
      });

      // 4. Musical & Special Aesthetic Symbols (♪, ♬, ♥, ✨, etc.)
      safe = safe.replace(/([♪♬♥❤⭐✨✦★]+)/g, (m) => {
        return pushTag(`<span class="yt-highlight-symbol">${m}</span>`);
      });

      // 5. Japanese Honorifics & Name Suffixes (-san, -kun, -chan, -sama, -senpai, -sensei)
      safe = safe.replace(/(-san|-kun|-chan|-sama|-senpai|-sensei|-dono|-tan)\b/gi, (m) => {
        return pushTag(`<span class="yt-highlight-proper">${m}</span>`);
      });

      // 6. Numbers, Percentages & Quantities (e.g., 100%, 50px, 2026, 4.5km, 500円)
      safe = safe.replace(/\b(\d+(?:[\.,]\d+)*(?:\s*(?:(?:px|kg|km|cm|mm|min|fps|[kmshb])\b|[%円¥$€£]))?)/gi, (m) => {
        return pushTag(`<span class="yt-highlight-number">${m}</span>`);
      });
    }

    // 7. Auto Emoji (CapCut Style) & Reaction Expressions
    // Negative hyphen lookbehind/lookahead prevents splitting compound words like "pay-to-play"
    for (let i = 0; i < HIGHLIGHT_EMOJI_DICT.length; i++) {
      const mapping = HIGHLIGHT_EMOJI_DICT[i];
      if (!isGlowActive && !mapping.emoji) continue;
      safe = safe.replace(mapping.regex, (m) => {
        if (!isGlowActive) {
          return pushTag(`${m} <span class="yt-auto-emoji">${mapping.emoji}</span>`);
        }
        let replacement = `<span class="yt-highlight-word">${m}</span>`;
        if (autoEmoji && mapping.emoji) {
          replacement += ` <span class="yt-auto-emoji">${mapping.emoji}</span>`;
        }
        return pushTag(replacement);
      });
    }

    // 8. Restore all tags safely (bounded loop handles nested quotes inside brackets)
    for (let p = 0; p < 3 && safe.includes('\x01TAG_'); p++) {
      safe = safe.replace(/\x01TAG_(\d+)\x02/g, (_, index) => {
        const idx = parseInt(index, 10);
        return tags[idx] !== undefined ? tags[idx] : '';
      });
    }

    return safe;
  }

  ITL.translator = {
    getCachedTranslation: getCachedTranslation,
    fetchTranslation: fetchTranslation,
    highlightSafeText: highlightSafeText,
    separateSpeakerPrefix: separateSpeakerPrefix,
    cleanAsrNoise: cleanAsrNoise,
    normalizeStreamSlang: normalizeStreamSlang,
    injectClauseBoundaries: injectClauseBoundaries,
    detectScriptFamily: detectScriptFamily,
    detectDominantSourceLang: detectDominantSourceLang,
    splitBilingualCue: splitBilingualCue,
    getSessionSourceLang: getSessionSourceLang,
    recordSessionSourceLang: recordSessionSourceLang,
    canUseContextForDialogue: canUseContextForDialogue,
    postProcessTranslation: postProcessTranslation,
    resetContext: resetContext,
    get cacheSize() { return translationCache.size; },
    get maxCacheSize() { return MAX_CACHE_SIZE; },
    clearCache: () => {
      translationCache.clear();
      resetContext();
    }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      getCachedTranslation,
      fetchTranslation,
      highlightSafeText,
      separateSpeakerPrefix,
      cleanAsrNoise,
      normalizeStreamSlang,
      injectClauseBoundaries,
      detectScriptFamily,
      detectDominantSourceLang,
      splitBilingualCue,
      getSessionSourceLang,
      recordSessionSourceLang,
      canUseContextForDialogue,
      postProcessTranslation,
      resetContext,
      get cacheSize() { return translationCache.size; },
      get maxCacheSize() { return MAX_CACHE_SIZE; },
      clearCache: () => {
        translationCache.clear();
        resetContext();
      }
    };
  }
})(window.ImmerseTL);
