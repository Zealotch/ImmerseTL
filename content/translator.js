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
  let cacheEpoch = 0;
  let globalRequestCount = 0;

  // Sliding context buffer (1 cue in balanced mode, up to 2 cues in accurate VOD mode)
  let contextHistory = [];
  let lastContextSource = "";
  let lastContextRomaji = "";
  let lastContextTimestamp = 0;

  // Session source-language lock (remembers dominant video language for short / pure-Kanji cues)
  const SESSION_LANG_WINDOW = 5;
  let recentSourceLangs = [];

  const ASR_NOISE_TAG_REGEX = /[\[\(（［]\s*(?:(?:sounds?\s+of|noises?\s+of|audio\s+of|suara|bunyi|efek\s+suara|terdengar(?:\s+suara)?)\s+[^\]\)）］]{1,45}|(?:upbeat|dramatic|instrumental|soft|sad|loud|intense|background)?\s*music(?:\s+playing)?|applause|laughter|laughs?|laughing|cheering|cheers|clapping|singing|foreign|sighs?|sighing|gasps?|gasping|panting|heavy\s+breathing|deep\s+breath|inhales?|exhales?|coughs?|coughing|clears?\s+throat|chuckles?|giggles?|inaudible|musik(?:\s+latar)?|tepuk\s+tangan|tawa|tertawa|terengah-engah|tersentak|helaan\s+napas|音楽|拍手|笑い声?|歓声|ため息|息をのむ音?|息を呑む音?|음악|박수|웃음소리?|환호|한숨|숨소리|노래|배경음악|音乐|音樂|掌声|笑声)\s*[\]\)）］]/gi;
  const ASR_MUSIC_NOTE_REGEX = /[♪♫♬]+/g;
  const ASR_STUTTER_FILLER_REGEX = /\b(the|a|an|to|of|in|is|it|i|we|you|he|she|they|and|but|or|um|uh|er|ah)(?:\s+\1)+\b/gi;
  const ASR_STUTTER_TRIPLE_REGEX = /\b([A-Za-z']{2,15})(?:\s+\1){2,}\b/gi;
  const ASR_KR_FILLER_STUTTER_REGEX = /(^|\s)(아|어|음|그|뭐|약간|진짜|아니|일단|막|좀)(?:\s+\2)+(?=\s|$)/g;
  const ASR_JP_FILLER_STUTTER_REGEX = /(^|[\s、])(あの|えっと|えーと|なんか|まあ|その|ちょっと)(?:[\s、]+\2)+(?=[\s、]|$)/g;

  // High-confidence in-language paraphrases for KR/JP livestream/gaming slang that Google NMT mistranslates literally.
  // Paraphrasing into standard KR/JP ensures accurate translation into EVERY target language (EN, ID, ES, etc.).
  const KR_STREAM_SLANG_MAP = new Map([
    ['억까', '억지 불운'],
    ['개떡상', '대폭 상승'],
    ['떡상', '크게 상승'],
    ['떡락', '크게 하락'],
    ['뇌절', '무리한 반복'],
    ['물몸', '방어력이 매우 약한'],
    ['딜찍누', '압도적 화력으로 밀어붙이기'],
    ['폭사', '가챠 대실패'],
    ['반천장', '소프트 천장'],
    ['확천', '확정 천장'],
    ['비틱', '가챠 운 자랑'],
    ['지렸다', '엄청 대단하다'],
    ['지린다', '엄청 대단하다'],
    ['지리네', '엄청 대단하네'],
    ['개사기', '엄청 사기급'],
    ['개꿀', '엄청 이득'],
    ['노답', '답이 없다'],
    ['킹받', '엄청 짜증나'],
    ['고인물', '베테랑 고수'],
    ['핵과금', '대규모 과금'],
    ['소과금', '소액 과금'],
    ['무과금', '무료 플레이'],
    ['현질', '과금'],
    ['존버', '끝까지 아끼기'],
    ['뇌피셜', '개인적인 추측'],
    ['갓겜', '명작 게임'],
    ['망겜', '망한 게임']
  ]);

  const JP_STREAM_SLANG_MAP = new Map([
    ['人権キャラ', '必須級の最強キャラ'],
    ['ぶっ壊れ', '圧倒的に最強'],
    ['大草原', '大爆笑'],
    ['草生える', '爆笑する'],
    ['草すぎる', '面白すぎる'],
    ['爆死', 'ガチャ大失敗'],
    ['神引き', '奇跡の大当たり'],
    ['すり抜け', 'ピックアップ外れ'],
    ['沼った', '連続で外れた'],
    ['沼る', '連続で外れる'],
    ['初見殺し', '初見では避けられない罠'],
    ['ガチ勢', '本気のやり込みプレイヤー'],
    ['エンジョイ勢', '気軽に楽しむプレイヤー'],
    ['フラグ回収', '予想通りのオチになった'],
    ['廃課金', '超重課金'],
    ['無課金', '無料でプレイ'],
    ['てぇてぇ', 'とても尊くて可愛い'],
    ['ワンパン', '一撃で倒す'],
    ['完凸', '最大まで限界突破'],
    ['無凸', '初期状態の未強化'],
    ['プレミ', 'プレイミス']
  ]);

  function buildSinglePassMapRegex(map) {
    const keys = Array.from(map.keys())
      .sort((a, b) => b.length - a.length)
      .map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return new RegExp(keys.join('|'), 'g');
  }

  const KR_STREAM_SLANG_RE = buildSinglePassMapRegex(KR_STREAM_SLANG_MAP);
  const JP_STREAM_SLANG_RE = buildSinglePassMapRegex(JP_STREAM_SLANG_MAP);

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

  function getCacheEntryLru(key) {
    if (!translationCache.has(key)) return undefined;
    const val = translationCache.get(key);
    translationCache.delete(key);
    translationCache.set(key, val);
    return val;
  }

  function setCacheEntry(key, value) {
    let nextVal = value;
    if (translationCache.has(key)) {
      const existing = translationCache.get(key);
      if (existing && existing.romaji && value && !value.romaji && existing.translation === value.translation) {
        nextVal = { ...value, romaji: existing.romaji };
      }
      translationCache.delete(key);
    } else if (translationCache.size >= MAX_CACHE_SIZE) {
      const firstKey = translationCache.keys().next().value;
      translationCache.delete(firstKey);
    }
    translationCache.set(key, nextVal);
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

  let lastRecordedContextReqId = 0;

  let contextEpoch = 0;
  let lastContextCacheLookup = null;
  let trackSourceLang = '';
  let contextSplitCooldownUntil = 0;
  let contextSplitMismatchStreak = 0;
  let lastContextSplitMismatchTs = 0;

  function setTrackSourceLang(lang) {
    trackSourceLang = lang ? (normalizeSourceLangCode(lang) || String(lang).trim()) : '';
  }

  function getActiveVideoIdForCache() {
    try {
      if (typeof location !== 'undefined' && location.search) {
        const m = location.search.match(/[?&]v=([^&]+)/);
        if (m && m[1]) return m[1];
      }
      if (typeof location !== 'undefined' && location.pathname) {
        const s = location.pathname.match(/\/shorts\/([^/?#]+)/);
        if (s && s[1]) return `shorts:${s[1]}`;
      }
    } catch (e) {}
    return '';
  }

  function getActiveGamePackIds() {
    const s = ITL.settings || {};
    const packs = new Set();
    if (s.wuwaGlossaryEnabled || s.glossaryPackWuwa) packs.add('wuwa');
    if (s.genshinGlossaryEnabled || s.glossaryPackGenshin) packs.add('genshin');
    if (s.hsrGlossaryEnabled || s.glossaryPackHsr) packs.add('hsr');
    if (s.zzzGlossaryEnabled || s.glossaryPackZzz) packs.add('zzz');
    if (s.arknightsGlossaryEnabled || s.glossaryPackArknights) packs.add('arknights');
    if (Array.isArray(ITL.autoDetectedPacks)) {
      for (let i = 0; i < ITL.autoDetectedPacks.length; i++) {
        if (ITL.autoDetectedPacks[i]) packs.add(ITL.autoDetectedPacks[i]);
      }
    }
    return Array.from(packs);
  }

  function getActiveGlossaryHash() {
    const cacheApi = (typeof globalThis !== 'undefined' && globalThis.ImmerseTL_TranslationCache)
      || (typeof window !== 'undefined' ? window.ImmerseTL_TranslationCache : null);
    if (!cacheApi || typeof cacheApi.computeGlossaryHash !== 'function') return '';
    const s = ITL.settings || {};
    if (s.glossaryEnabled === false) return 'off';
    const packs = getActiveGamePackIds();
    return cacheApi.computeGlossaryHash(Array.isArray(s.customGlossary) ? s.customGlossary : [], packs);
  }

  const phoneticRescueMod = (typeof window !== 'undefined' && window.ImmerseTL_PhoneticRescue)
    || (typeof globalThis !== 'undefined' && globalThis.ImmerseTL_PhoneticRescue)
    || null;
  const sessionAsrCache = (phoneticRescueMod && typeof phoneticRescueMod.createSessionAsrCache === 'function')
    ? phoneticRescueMod.createSessionAsrCache()
    : null;

  function buildVodCacheMeta(segmentText, targetLang, sourceLang, needRomaji) {
    const cacheApi = (typeof globalThis !== 'undefined' && globalThis.ImmerseTL_TranslationCache)
      || (typeof window !== 'undefined' ? window.ImmerseTL_TranslationCache : null);
    if (!cacheApi || typeof cacheApi.buildCacheKey !== 'function') return null;
    const videoId = getActiveVideoIdForCache();
    if (!videoId || !segmentText) return null;
    const cacheKey = cacheApi.buildCacheKey({
      videoId,
      targetLang: targetLang || '',
      sourceLang: sourceLang || 'auto',
      qualityMode: (ITL.settings && ITL.settings.translationQuality) || 'balanced',
      dualRomajiFlag: Boolean(needRomaji),
      activeGlossaryHash: getActiveGlossaryHash()
    });
    return { videoId, cacheKey, segmentKey: String(segmentText).trim() };
  }

  let vodBatcherInstance = null;
  let lastVodPrefetchKey = '';

  function getVodBatcher() {
    if (vodBatcherInstance) return vodBatcherInstance;
    const batcherApi = (typeof globalThis !== 'undefined' && globalThis.ImmerseTL_VodPrefetchBatcher)
      || (typeof window !== 'undefined' ? window.ImmerseTL_VodPrefetchBatcher : null);
    if (!batcherApi || typeof batcherApi.createVodPrefetchBatcher !== 'function') return null;
    vodBatcherInstance = batcherApi.createVodPrefetchBatcher({
      maxBatchCues: 12,
      maxBatchChars: 2200,
      cache: {
        get: (cacheKey, segmentKey) => new Promise((resolve) => {
          if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
            resolve(null);
            return;
          }
          chrome.runtime.sendMessage(
            { action: 'cacheGet', cacheKey, segmentKey },
            (resp) => {
              if (chrome.runtime.lastError || !resp || !resp.success) {
                resolve(null);
                return;
              }
              resolve(resp.entry || null);
            }
          );
        }),
        setMany: (cacheKey, videoId, entries) => new Promise((resolve) => {
          if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
            resolve(false);
            return;
          }
          chrome.runtime.sendMessage(
            { action: 'cacheSetMany', cacheKey, videoId, entries },
            (resp) => {
              if (chrome.runtime.lastError || !resp) {
                resolve(false);
                return;
              }
              resolve(Boolean(resp.success));
            }
          );
        })
      },
      translateFn: (joined, opts) => new Promise((resolve) => {
        if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
          resolve({ success: false });
          return;
        }
        chrome.runtime.sendMessage(
          {
            action: 'fetchTranslation',
            text: joined,
            targetLang: opts.targetLang,
            needRomaji: Boolean(opts.needRomaji),
            sourceLang: opts.sourceLang || 'auto'
          },
          (resp) => {
            if (chrome.runtime.lastError || !resp || !resp.success) {
              resolve({ success: false });
              return;
            }
            resolve(resp);
          }
        );
      })
    });
    return vodBatcherInstance;
  }

  function cancelVodPrefetch() {
    lastVodPrefetchKey = '';
    if (vodBatcherInstance && typeof vodBatcherInstance.cancel === 'function') {
      vodBatcherInstance.cancel();
    }
  }

  function triggerVodPrefetch(targetLang, nowVideoMs = null) {
    if (!ITL.voiceSync || typeof ITL.voiceSync.getUpcomingVodCues !== 'function') return;
    const batcher = getVodBatcher();
    if (!batcher) return;
    const cues = ITL.voiceSync.getUpcomingVodCues(12, nowVideoMs);
    if (!cues || cues.length < 2) return;
    const meta = buildVodCacheMeta(cues[0].text, targetLang, trackSourceLang || 'auto', false);
    if (!meta) return;
    const prefetchSignature = `${meta.cacheKey}::${cues[0].segmentKey}`;
    if (prefetchSignature === lastVodPrefetchKey) return;
    lastVodPrefetchKey = prefetchSignature;
    batcher.prefetch(cues, {
      cacheKey: meta.cacheKey,
      videoId: meta.videoId,
      targetLang,
      sourceLang: trackSourceLang || 'auto',
      needRomaji: false
    }).catch(() => {});
  }

  function resetContext() {
    contextEpoch++;
    lastContextCacheLookup = null;
    trackSourceLang = '';
    contextSplitCooldownUntil = 0;
    contextSplitMismatchStreak = 0;
    lastContextSplitMismatchTs = 0;
    contextHistory = [];
    lastContextSource = "";
    lastContextRomaji = "";
    lastContextTimestamp = 0;
    lastRecordedContextReqId = 0;
    recentSourceLangs = [];
    if (sessionAsrCache) sessionAsrCache.clear();
    cancelVodPrefetch();
  }

  const INVISIBLE_CHEVRON_FALLBACK_RE = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;
  const HTML_DOUBLE_GT_FALLBACK_RE = /(?<!&gt;)&gt;\s*&gt;(?!\s*&gt;|=)/gi;
  const LEADING_CHEVRON_FALLBACK_RE = /^\s*(?:([-–—])\s+)?>>(?![>=])(?:\s+|(?=[\p{L}\p{N}\p{P}\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af"'“‘「『(（\[【])|\s*$)/u;
  const MID_CHEVRON_FALLBACK_RE = /(?:(?<=[\s.?!。？！,，、;；:：…\])）】"'”’」』~～—–])|(?<=[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]))(?<!>)>>(?![>=])(?=\s|[\p{L}\p{N}\p{P}\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af"'“‘「『(（\[【]|$)/gu;
  const TRAILING_CHEVRON_FALLBACK_RE = /(?:[\s]+|(?<=[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af.?!。？！,，、;；:：…\])）】"'”’」』~～—–]))(?<!>)>>(?![>=])\s*$/;
  const BITWISE_SPACE_SHIFT_FALLBACK_RE = /\b([A-Za-z0-9_]{1,8})\s+>>\s+(\d+)\b(?![%％])/g;

  function stripFallbackLeadingChevrons(line) {
    let out = String(line || '');
    while (LEADING_CHEVRON_FALLBACK_RE.test(out)) {
      out = out.replace(LEADING_CHEVRON_FALLBACK_RE, (_, dash) => (dash ? `${dash} ` : '')).trimStart();
    }
    return out;
  }

  function sanitizeSpeakerInput(text) {
    if (!text || typeof text !== 'string') return '';
    if (ITL.captionProcessor && typeof ITL.captionProcessor.sanitizeSpeakerMarkers === 'function') {
      return ITL.captionProcessor.sanitizeSpeakerMarkers(text);
    }
    let working = text.replace(INVISIBLE_CHEVRON_FALLBACK_RE, '').replace(/\u00A0/g, ' ');
    if (!working.includes('>>') && !working.includes('＞＞') && !/&gt;\s*&gt;/i.test(working)) return text;
    working = working.replace(HTML_DOUBLE_GT_FALLBACK_RE, '>>').replace(/＞＞/g, '>>').replace(/\r\n?/g, '\n').trim();
    if (working.includes('\n')) {
      working = working.split('\n').map(stripFallbackLeadingChevrons).filter(Boolean).join('\n');
    } else {
      working = stripFallbackLeadingChevrons(working);
    }
    working = working.replace(TRAILING_CHEVRON_FALLBACK_RE, '').trimEnd();
    if (!working) return '';
    const maskedShifts = [];
    const shiftSafe = working.replace(BITWISE_SPACE_SHIFT_FALLBACK_RE, (m) => {
      const idx = maskedShifts.length;
      maskedShifts.push(m);
      return `\uE010${idx}\uE011`;
    });
    const restoreShifts = (str) => (maskedShifts.length === 0 ? str : str.replace(/\uE010(\d+)\uE011/g, (_, idx) => maskedShifts[Number(idx)] || ''));
    MID_CHEVRON_FALLBACK_RE.lastIndex = 0;
    const parts = shiftSafe.split(MID_CHEVRON_FALLBACK_RE);
    if (parts.length >= 2) {
      const segs = [];
      for (let i = 0; i < parts.length; i++) {
        let seg = stripFallbackLeadingChevrons(parts[i]);
        seg = restoreShifts(seg.split('\n').map(l => l.replace(/[ \t\u3000]{2,}/g, ' ').trim()).filter(Boolean).join(' ').replace(/^[-–—]\s+/, '').trim());
        if (seg) segs.push(seg);
      }
      if (segs.length >= 2) return segs.map(s => `- ${s}`).join('\n');
      return segs[0] || '';
    }
    return restoreShifts(shiftSafe).split('\n').map(l => l.replace(/[ \t\u3000]{2,}/g, ' ').trim()).filter(Boolean).join('\n');
  }

  function splitDialogueSpeakerLines(text) {
    if (!text || !text.includes('\n')) return null;
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length < 2) return null;
    if (!lines.every(l => /^[-–—]\s+\S/.test(l))) return null;
    const bodies = lines.map(l => l.replace(/^[-–—]\s+/, '').trim()).filter(Boolean);
    return bodies.length >= 2 ? bodies : null;
  }

  /**
   * Cleans common YouTube ASR noise tags ([Music], [Applause], ♪) and adjacent Latin
   * stutter repetitions when meaningful dialogue remains. Preserves pure-noise cues.
   */
  function cleanAsrNoise(text) {
    if (!text || typeof text !== 'string') return "";
    const trimmed = text.trim();
    if (!trimmed) return "";
    const cleanLine = (line) => line
      .replace(ASR_NOISE_TAG_REGEX, ' ')
      .replace(ASR_MUSIC_NOTE_REGEX, ' ')
      .replace(ASR_STUTTER_FILLER_REGEX, '$1')
      .replace(ASR_STUTTER_TRIPLE_REGEX, '$1')
      .replace(ASR_KR_FILLER_STUTTER_REGEX, '$1$2')
      .replace(ASR_JP_FILLER_STUTTER_REGEX, '$1$2')
      .replace(/[ \t\u3000]{2,}/g, ' ')
      .trim();
    if (trimmed.includes('\n')) {
      const cleanedLines = trimmed.split(/\r?\n/).map(cleanLine).filter(Boolean);
      return cleanedLines.length > 0 ? cleanedLines.join('\n') : trimmed;
    }
    const cleaned = cleanLine(trimmed);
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
      out = out.replace(KR_STREAM_SLANG_RE, (m) => KR_STREAM_SLANG_MAP.get(m) || m);
    }
    if (hasJp) {
      out = out.replace(JP_STREAM_SLANG_RE, (m) => JP_STREAM_SLANG_MAP.get(m) || m);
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

    // 6. Japanese/Korean quote-style speaker: "ぺこら「おはよう！」" (guards against JP particles, adverbs & verb forms)
    const JP_QUOTE_NON_SPEAKER_EXACT_RE = /^(?:例えば|たとえば|つまり|いわゆる|実は|特に|まさに|まず|もし|なぜ|ただ|しかも|さらに|または|および|なお|しかし|だから|それで|そして|でも|けど|だって|なんか|やっぱ|やっぱり|本当に|ほんとに|マジで|急に|突然|最後に|最初に)$/;
    const JP_QUOTE_NON_SPEAKER_END_RE = /(?:[はがをにでとのもへや、。！？てばず]|から|まで|より|って|ので|のに|けど|だけ|ほど|など|ながら|たり|たら|なら|として|について|により|によって|して|った|んだ|した|ない|ます|です|いる|ある|する|なる)$/;
    const JP_KANJI_VERB_ADJ_RE = /^[\u4E00-\u9FFF][うくすつぬぶむるい]$/;
    m = trimmed.match(/^([^\s:：\[\]【】「」『』0-9.!?。！？]{1,10})(「[^」]+」|『[^』]+』)$/);
    if (
      m &&
      m[1] &&
      !JP_QUOTE_NON_SPEAKER_EXACT_RE.test(m[1]) &&
      !JP_QUOTE_NON_SPEAKER_END_RE.test(m[1]) &&
      !JP_KANJI_VERB_ADJ_RE.test(m[1]) &&
      !isExcludedSpeakerToken(m[1])
    ) {
      const speaker = m[1].trim();
      return {
        prefix: `${speaker}: `,
        speaker,
        dialogue: m[2].trim()
      };
    }

    return { prefix: "", speaker: "", dialogue: trimmed };
  }

  function applyGlossaryToSpeakerPrefix(prefix, speaker) {
    if (!prefix || !speaker || !ITL.settings || ITL.settings.glossaryEnabled === false) {
      return prefix;
    }
    const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
    if (!commonApi || typeof commonApi.applyGlossaryPostTranslate !== 'function') {
      return prefix;
    }
    const entries = getActiveGlossaryEntries(speaker);
    if (!entries || entries.length === 0) return prefix;
    const translatedSpeaker = commonApi.applyGlossaryPostTranslate(speaker, entries, [], { pass: 'post' });
    if (translatedSpeaker && translatedSpeaker !== speaker) {
      return prefix.replace(speaker, translatedSpeaker);
    }
    return prefix;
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
  const TWO_SPEAKER_DASH_RE = /^\s*[-–—]\s+(.{3,}?)\s+[-–—]\s+(.{2,})$/;

  function cleanSingleLineTranslation(rawLine) {
    let cleaned = String(rawLine)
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
      .replace(/([A-Za-zÀ-ÿ]{2})\.(?=[A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ]|I(?:\b|['’]))/g, '$1. ')
      .replace(/^\s*(?:-(?!\d)-*|\|+|[,;]+)\s*/, '')
      .replace(/\[\s*(?:sounds?\s+of|noises?\s+of|audio\s+of|suara|bunyi|efek\s+suara|terdengar(?:\s+suara)?)\s+[^\]]{1,45}\s*\]/gi, '')
      .replace(/\[\s*(?:(?:(?:upbeat|dramatic|instrumental|soft|sad|loud|intense|gentle|eerie|tense|background|epic|calm)\s+)?music|applause|laughter|laughs?|laughing|chuckles?|chuckling|giggles?|giggling|snickers?|snickering|gasps?|gasping|gaspiong|sighs?|sighing|coughs?|coughing|breath|breathing|heavy\s+breathing|pants?|panting|screams?|screaming|yells?|yelling|cries|cry|crying|sobs?|sobbing|whispers?|whispering|cheers?|cheering|claps?|clapping|sings?|singing|groans?|groaning|moans?|moaning|grunts?|grunting|sniffs?|sniffing|sniffles?|sniffling|yawns?|yawning|sneezes?|sneezing|snores?|snoring|hums?|humming|whistles?|whistling|mumbles?|mumbling|mutters?|muttering|footsteps|inaudible|indistinct|crosstalk|bleep|static|silence|clears?\s+throat|throat\s+clearing|background\s+(?:noise|chatter)|chewing|gulping|slurping|crunching|clicking|tapping|knocking|ringing|beeping|buzzing|hissing|rustling|shuffling|splashing|thud|bang|crash|boom|pop|whoosh|musik|tepuk\s+tangan|tertawa|tawa|desahan|batuk|napas|napas\s+berat|terengah(?:-engah)?|teriak|menangis|bisikan|sorakan|bernyanyi|erangan|dengkuran|langkah\s+kaki|tidak\s+terdengar|hening)(?:\s+[a-z,'’\-]{1,20}){0,3}\s*\]/gi, '')
      .replace(NMT_DUP_FUNCTION_WORD_RE, '$1')
      .replace(/\bi('(m|ve|ll|d))\b/g, 'I$1')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
    if (ITL.captionProcessor && typeof ITL.captionProcessor.repairUnspacedEnglishTokens === 'function') {
      cleaned = ITL.captionProcessor.repairUnspacedEnglishTokens(cleaned);
    }
    return cleaned;
  }

  function postProcessTranslation(text) {
    if (!text) return "";
    const rawStr = sanitizeSpeakerInput(String(text).replace(/[\u200B-\u200D\uFEFF]/g, ''));
    if (rawStr.includes('\n')) {
      const splitLines = rawStr.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (splitLines.length >= 2 && splitLines.every(l => /^\s*[-–—]\s+/.test(l))) {
        const useHyphen = splitLines.every(l => /^\s*-\s+/.test(l));
        const dashChar = useHyphen ? '-' : '—';
        const cleanedLines = splitLines
          .map(l => cleanSingleLineTranslation(l.replace(/^\s*[-–—]\s+/, '')))
          .filter(Boolean);
        if (cleanedLines.length >= 2) {
          return cleanedLines.map(l => `${dashChar} ${l}`).join('\n');
        }
      }
    }
    const flat = rawStr.replace(/\r?\n+/g, ' ').trim();
    const twoSpeaker = flat.match(TWO_SPEAKER_DASH_RE);
    if (twoSpeaker && !/\s[-–—]\s/.test(twoSpeaker[2])) {
      const p1 = cleanSingleLineTranslation(twoSpeaker[1]);
      const p2 = cleanSingleLineTranslation(twoSpeaker[2]);
      const p1HasBoundary = /[.!?。！？…"'”’」』]$/.test(p1);
      const p2StartsDialogue = /^(?:["'“‘「『(]*)(?:[A-ZÀ-ÖØ-Þ]|[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0400-\u04FF])/.test(p2);
      if (p1 && p2 && p1HasBoundary && p2StartsDialogue) {
        return `— ${p1}\n— ${p2}`;
      }
    }
    return cleanSingleLineTranslation(flat);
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
    const commonApiRef = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
    if (commonApiRef && typeof commonApiRef.kanaToRomaji === 'function' && commonApiRef.kanaToRomaji(dialogue)) {
      return false;
    }
    if (/[\u3040-\u30ff]/.test(dialogue)) return true;
    if (script === 'cjk') {
      if (CHINESE_EXCLUSIVE_CHAR_RE.test(dialogue)) return false;
      return getSessionSourceLang() !== 'zh-CN';
    }
    return false;
  }

  function canUseContextForDialogue(dialogue, now = Date.now()) {
    // Only keep Japanese Dual-Romaji cues standalone so Romaji stays 100% single-cue;
    // Korean / Chinese / Original-Top Dual mode unlocks full Context Window accuracy!
    if (isDualRomajiNeededForDialogue(dialogue)) return false;
    if (dialogue && dialogue.includes('\n')) return false;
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
    const activeLangHint = trackSourceLang || getSessionSourceLang();
    const isProDrop = /[\u3040-\u30ff\uac00-\ud7af]/.test(dialogue) || activeLangHint === 'ja' || activeLangHint === 'ko';
    const maxWords = mode === 'accurate' ? CONTEXT_ACCURATE_MAX_WORDS : (isProDrop ? 9 : CONTEXT_MAX_WORDS);
    const maxChars = mode === 'accurate' ? 95 : (isProDrop ? 65 : 45);
    return words >= 1 && words <= maxWords && dialogue.length <= maxChars;
  }

  function recordContextDialogue(dialogue, romaji = "", reqId) {
    if (typeof reqId === 'number' && reqId < lastRecordedContextReqId) return;
    if (!dialogue || !dialogue.trim()) return;
    const clean = dialogue.trim();
    if (clean.length <= CONTEXT_MAX_ANCHOR_CHARS) {
      if (typeof reqId === 'number') {
        lastRecordedContextReqId = reqId;
      }
      const now = Date.now();
      const prev = contextHistory[contextHistory.length - 1];
      if (!prev || prev.source.toLowerCase() !== clean.toLowerCase()) {
        contextHistory.push({ source: clean, romaji: (romaji || "").trim(), timestamp: now });
        if (contextHistory.length > 2) contextHistory = contextHistory.slice(-2);
        if (lastContextCacheLookup && lastContextCacheLookup.dialogueLower !== clean.toLowerCase()) {
          lastContextCacheLookup = null;
        }
      } else {
        prev.timestamp = now;
        if (romaji) prev.romaji = romaji.trim();
      }
      lastContextSource = clean;
      lastContextRomaji = (romaji || "").trim();
      lastContextTimestamp = now;
    } else {
      contextHistory = [];
      lastContextCacheLookup = null;
      lastContextSource = "";
      lastContextRomaji = "";
      lastContextTimestamp = 0;
    }
  }

  function getCachedTranslation(text, targetLang) {
    if (!text || !text.trim()) return null;
    text = sanitizeSpeakerInput(text);
    if (!text || !text.trim()) return null;
    const { prefix: rawPrefix, speaker, dialogue: rawDialogue } = separateSpeakerPrefix(text);
    const prefix = applyGlossaryToSpeakerPrefix(rawPrefix, speaker);
    const dialogue = cleanAsrNoise(rawDialogue);
    const needRomaji = isDualRomajiNeededForDialogue(dialogue);
    const isCacheUsable = (entry) => entry !== undefined && (
      !needRomaji || Boolean(entry && ((entry.romaji && entry.romaji.trim()) || (entry.sourceLang && entry.sourceLang !== 'ja')))
    );

    if (canUseContextForDialogue(dialogue)) {
      const anchors = getContextAnchors();
      const anchorBlock = anchors.map(a => buildAnchorSentence(a.source)).join('\n');
      const ctxDialogueKey = `ctx:${targetLang}:${anchorBlock}\n${dialogue}`;
      const cachedDlg = getCacheEntryLru(ctxDialogueKey);
      if (isCacheUsable(cachedDlg)) {
        return prefix
          ? { ...cachedDlg, translation: reattachSpeakerPrefix(prefix, cachedDlg.translation) }
          : cachedDlg;
      }
    } else if (lastContextCacheLookup) {
      const dlgLower = dialogue.trim().toLowerCase();
      const lastEntry = contextHistory.length > 0 ? contextHistory[contextHistory.length - 1] : null;
      if (
        lastContextCacheLookup.epoch === cacheEpoch &&
        lastContextCacheLookup.contextEpoch === contextEpoch &&
        lastContextCacheLookup.targetLang === targetLang &&
        lastContextCacheLookup.dialogueLower === dlgLower &&
        lastEntry && lastEntry.source.toLowerCase() === dlgLower
      ) {
        const cachedCtx = getCacheEntryLru(lastContextCacheLookup.ctxKey);
        if (isCacheUsable(cachedCtx)) {
          return prefix
            ? { ...cachedCtx, translation: reattachSpeakerPrefix(prefix, cachedCtx.translation) }
            : cachedCtx;
        }
      }
    }

    const fullCacheKey = `${targetLang}:${text}`;
    const cachedFull = getCacheEntryLru(fullCacheKey);
    if (isCacheUsable(cachedFull)) {
      return cachedFull;
    }

    if (dialogue !== text) {
      const dlgCacheKey = `${targetLang}:${dialogue}`;
      const cachedDlg = getCacheEntryLru(dlgCacheKey);
      if (isCacheUsable(cachedDlg)) {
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
            includeWuwa: ITL.settings.wuwaGlossaryEnabled === true,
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
    if (/[\u4E00-\u9FFF]/.test(text)) return (getSessionSourceLang() === 'zh-CN' || CHINESE_EXCLUSIVE_CHAR_RE.test(text)) ? 'zh' : 'ja';
    if (/[\u0400-\u04FF]/.test(text)) return 'ru';
    const sessionSl = getSessionSourceLang();
    if (sessionSl) {
      const baseSl = sessionSl.split('-')[0];
      if (LATIN_TARGET_LANGS.has(baseSl)) return baseSl;
    }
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
        const pendingPromise = instance;
        try {
          instance = await pendingPromise;
        } catch (err) {
          if (localTranslatorCache.get(pairKey) === pendingPromise) {
            localTranslatorCache.delete(pairKey);
          }
          return null;
        }
      } else if (!instance) {
        const createPromise = (async () => {
          const status = await api.availability({ sourceLanguage, targetLanguage });
          if (status !== 'available' && status !== 'readily') return null;
          const created = await api.create({ sourceLanguage, targetLanguage });
          return (created && typeof created.translate === 'function') ? created : null;
        })();
        localTranslatorCache.set(pairKey, createPromise);
        try {
          instance = await createPromise;
        } catch (err) {
          if (localTranslatorCache.get(pairKey) === createPromise) {
            localTranslatorCache.delete(pairKey);
          }
          return null;
        }
        if (instance) {
          localTranslatorCache.set(pairKey, instance);
        } else if (localTranslatorCache.get(pairKey) === createPromise) {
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
    const commonApiRef = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
    const localKanaRomaji = (!reqOptions.skipLocalRomaji && isDualMode && !wantOriginalTop && !reqOptions.isRescue && commonApiRef && typeof commonApiRef.kanaToRomaji === 'function')
      ? commonApiRef.kanaToRomaji(queryText)
      : '';
    const needRomaji = !reqOptions.forceNoRomaji && !reqOptions.isRescue && !localKanaRomaji && (
      forcedSourceLang === 'ja'
        ? (isDualMode && !wantOriginalTop)
        : isDualRomajiNeededForDialogue(queryText)
    );
    const inFlightKey = `${forcedSourceLang}:${targetLang}:${needRomaji ? '1' : '0'}:${queryText}`;
    if (inFlightRequests.has(inFlightKey)) {
      return inFlightRequests.get(inFlightKey);
    }

    const reqPromise = new Promise((resolve) => {
      try {
        const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
        const glossaryEntries = getActiveGlossaryEntries(queryText);
        const activePackIds = getActiveGamePackIds();
        const hasActiveGamePack = activePackIds.length > 0 && (!ITL.settings || ITL.settings.glossaryEnabled !== false);
        const preAsr = (sessionAsrCache && hasActiveGamePack) ? sessionAsrCache.applyPrePass(queryText) : { text: queryText, applied: false };
        const effectiveQueryText = preAsr.text;
        const useNaturalNouns = forcedSourceLang === 'ko' || forcedSourceLang === 'ja' || /[\uac00-\ud7af\u3040-\u30ff]/.test(effectiveQueryText);
        const baseTgtForSynth = String(targetLang || '').toLowerCase().split('-')[0];
        const useSyntheticPlaceholders = !needRomaji && LATIN_TARGET_LANGS.has(baseTgtForSynth);
        const preMasked = (glossaryEntries.length > 0 && commonApi && typeof commonApi.applyGlossaryPreTranslate === 'function')
          ? commonApi.applyGlossaryPreTranslate(effectiveQueryText, glossaryEntries, { pass: 'pre', naturalNouns: useNaturalNouns, syntheticPlaceholders: useSyntheticPlaceholders, targetLang })
          : { maskedText: effectiveQueryText, tokens: [] };

        let outgoingText = preMasked.maskedText;
        // Apply KR/JP slang paraphrase & unpunctuated live-ASR clause splitting after glossary masking
        // (so user Custom Glossary always wins, and Japanese Dual Romaji stays faithful to spoken audio).
        if (!needRomaji) {
          outgoingText = normalizeStreamSlang(outgoingText, forcedSourceLang);
        }
        outgoingText = injectClauseBoundaries(outgoingText, forcedSourceLang);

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

        const fetchRomaji = needRomaji || (
          hasActiveGamePack &&
          !reqOptions.isRescue &&
          !reqOptions.forceNoRomaji &&
          (forcedSourceLang === 'ja' || forcedSourceLang === 'auto') &&
          /[\u3040-\u30ff\u4e00-\u9fff]/.test(effectiveQueryText)
        );
        const cacheMeta = reqOptions.skipPersistentCache
          ? null
          : buildVodCacheMeta(outgoingText, targetLang, forcedSourceLang, needRomaji);
        const msgPayload = { action: 'fetchTranslation', text: outgoingText, targetLang: targetLang, needRomaji: fetchRomaji, sourceLang: forcedSourceLang };
        if (cacheMeta) msgPayload.cacheMeta = cacheMeta;
        chrome.runtime.sendMessage(
          msgPayload,
          (response) => {
            if (isResolved) return;
            isResolved = true;
            clearTimeout(fallbackTimeout);

            const finishTs = Date.now();
            debugLog(`[ImmerseTL-DEBUG] Translation request FINISH - reqId: ${reqId}, duration: ${finishTs - timestamp}ms`);

            if (chrome.runtime.lastError || !response || !response.success) {
              const errMsg = chrome.runtime.lastError?.message || response?.error || 'unknown';
              if (response && response.rateLimited === true && ITL.overlay && typeof ITL.overlay.setRateLimitBanner === 'function') {
                ITL.overlay.setRateLimitBanner(true, {
                  source: 'extension',
                  cooldownUntil: response.cooldownUntil || 0
                });
              }
              if (!String(errMsg).toLowerCase().includes('abort')) {
                debugLog(`[ImmerseTL-DEBUG] Proxy API Translation Error - reqId: ${reqId}, msg: ${errMsg}`);
              }
              resolve(null);
              return;
            }

            if (ITL.overlay && typeof ITL.overlay.setRateLimitBanner === 'function') {
              ITL.overlay.setRateLimitBanner(false, { source: 'extension' });
            }

            const rawTrans = response.translation || "";
            const rawRomaji = response.romaji || "";
            const finalTrans = (glossaryEntries.length > 0 && commonApi && typeof commonApi.applyGlossaryPostTranslate === 'function')
              ? commonApi.applyGlossaryPostTranslate(rawTrans, glossaryEntries, preMasked.tokens, { pass: 'post' })
              : rawTrans;
            const isPiggybackRomaji = !needRomaji && fetchRomaji;
            const finalRomaji = isPiggybackRomaji
              ? localKanaRomaji
              : (((preMasked.tokens.length > 0 && commonApi && typeof commonApi.restoreGlossaryRomaji === 'function')
                ? commonApi.restoreGlossaryRomaji(rawRomaji, preMasked.tokens)
                : rawRomaji) || localKanaRomaji);

            const baseTgtForRecord = String(targetLang || '').toLowerCase().split('-')[0];
            const echoedRaw = LATIN_TARGET_LANGS.has(baseTgtForRecord) && countForeignChars(queryText) >= 2 && countForeignChars(finalTrans) >= countForeignChars(queryText);
            if (response.sourceLang && !reqOptions.skipSessionRecord && !echoedRaw) {
              recordSessionSourceLang(response.sourceLang);
            }

            if (!reqOptions.isRescue && hasActiveGamePack && rawRomaji && phoneticRescueMod && typeof phoneticRescueMod.findPhoneticLoreMatches === 'function') {
              const glossariesApi = (typeof window !== 'undefined' && window.ImmerseTL_Glossaries)
                || (typeof globalThis !== 'undefined' && globalThis.ImmerseTL_Glossaries)
                || null;
              const registry = (glossariesApi && Array.isArray(glossariesApi.GLOSSARY_PACK_REGISTRY)) ? glossariesApi.GLOSSARY_PACK_REGISTRY : [];
              const phoneticMatches = phoneticRescueMod.findPhoneticLoreMatches(rawRomaji, activePackIds, registry)
                .filter((m) => m && m.target && !finalTrans.toLowerCase().includes(m.target.toLowerCase()));
              if (phoneticMatches.length > 0) {
                const topMatch = phoneticMatches[0];
                if (!topMatch.source || !effectiveQueryText.includes(topMatch.source)) {
                  // Never append raw "(Term)" hints when source segment cannot be cleanly isolated
                } else {
                  const rescueQuery = effectiveQueryText.split(topMatch.source).join(topMatch.target);
                  sendTranslationRequest(rescueQuery, targetLang, reqId, timestamp, forcedSourceLang, {
                    ...reqOptions,
                    isRescue: true,
                    forceNoRomaji: true,
                    skipPersistentCache: true,
                    skipSessionRecord: true
                  }).then((rescued) => {
                    if (rescued && rescued.translation) {
                      resolve({
                        translation: rescued.translation,
                        romaji: finalRomaji,
                        sourceLang: rescued.sourceLang || response.sourceLang || "",
                        mirror: rescued.mirror || response.mirror || "",
                        rescuedTerm: topMatch.target
                      });
                    } else {
                      resolve({
                        translation: finalTrans,
                        romaji: finalRomaji,
                        sourceLang: response.sourceLang || "",
                        mirror: response.mirror || ""
                      });
                    }
                  });
                  return;
                }
              }
            }

            resolve({
              translation: finalTrans,
              romaji: finalRomaji,
              sourceLang: response.sourceLang || "",
              mirror: response.mirror || ""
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
  const BILINGUAL_CN_SPAN_RE = /([\u4e00-\u9fff\u3400-\u4dbf]*[们这为让说给还吗么从对关欢实听现样应种总个边过车长门问时进经东两书买亲們這讓嗎麼沒裡從對關歡實體聽樣應總經邊說會來與將兩學國點發覺戰氣廣當號圖變傳轉處條區寶萬樂聲畫數戲壞][\u4e00-\u9fff\u3400-\u4dbf]*)/g;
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
    const hasJpAndCn = kanaCount >= 2 && hasCnExclusive && hanCount >= 3;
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

    const folded = [];
    let pendingSmall = '';
    for (let i = 0; i < merged.length; i++) {
      const segText = (merged[i].text || '').trim();
      if (!segText) continue;
      if (countForeignChars(segText) < 2) {
        if (folded.length > 0) {
          folded[folded.length - 1].text = `${folded[folded.length - 1].text} ${segText}`.trim();
        } else {
          pendingSmall = pendingSmall ? `${pendingSmall} ${segText}` : segText;
        }
        continue;
      }
      const combined = pendingSmall ? `${pendingSmall} ${segText}` : segText;
      pendingSmall = '';
      if (folded.length > 0 && folded[folded.length - 1].sl === merged[i].sl) {
        folded[folded.length - 1].text = `${folded[folded.length - 1].text} ${combined}`.trim();
      } else {
        folded.push({ text: combined, sl: merged[i].sl });
      }
    }
    if (pendingSmall && folded.length > 0) {
      folded[folded.length - 1].text = `${folded[folded.length - 1].text} ${pendingSmall}`.trim();
    }

    const uniqueLangs = new Set(folded.map(s => s.sl));
    if (folded.length < 2 || folded.length > 4 || uniqueLangs.size < 2) {
      return null;
    }
    return folded;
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
      if (hasCnExclusive && baseTarget !== 'zh') {
        return 'zh-CN';
      }
      if (trackSourceLang === 'ja' && hanCount <= 5 && baseTarget !== 'ja') return 'ja';
      if ((trackSourceLang === 'zh-CN' || trackSourceLang === 'zh-TW') && baseTarget !== 'zh') return trackSourceLang;
      if (hanCount >= 6 && baseTarget !== 'zh') {
        return 'zh-CN';
      }
      const sessionLang = getSessionSourceLang();
      if (sessionLang === 'ja' && hanCount <= 4 && baseTarget !== 'ja') return 'ja';
      if (sessionLang === 'zh-CN' && baseTarget !== 'zh') return 'zh-CN';
      if (hanCount >= 5 && baseTarget !== 'zh') return 'zh-CN';
    }
    if (hanCount === 0 && hangulCount === 0 && kanaCount === 0 && trackSourceLang) {
      const cyrillicCount = (text.match(/[\u0400-\u04ff]/g) || []).length;
      const trackBase = trackSourceLang.toLowerCase().split('-')[0];
      if (trackBase && trackBase !== baseTarget) {
        if (cyrillicCount >= 1 && latinCount === 0 && /^(?:ru|uk|bg|sr|be|kk|mn|mk)$/.test(trackBase)) {
          return trackSourceLang;
        }
        if (latinCount >= 1 && cyrillicCount === 0 && text.trim().length <= 45 && !/^(?:ja|ko|zh|ru|uk|bg|sr|be|kk|mn|mk|ar|he|th|hi)$/.test(trackBase)) {
          return trackSourceLang;
        }
      }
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
      if (rescued && stillForeign) {
        const altSl = primarySl === 'ja' ? 'zh-CN' : (primarySl === 'zh-CN' ? 'ja' : 'auto');
        if (altSl !== primarySl && (!normFailed || altSl !== normFailed)) {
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

    const sortedSettled = settled
      .filter(Boolean)
      .sort((a, b) => b.chunk.length - a.chunk.length);
    for (const item of sortedSettled) {
      result = result.split(item.chunk).join(' ' + item.rescuedText + ' ');
    }
    return postProcessTranslation(result);
  }

  async function fetchTranslation(text, targetLang, options = {}) {
    if (!text || !text.trim()) return null;
    text = sanitizeSpeakerInput(text);
    if (!text || !text.trim()) return null;

    const useContext = options && options.useContext === true;
    const { prefix: rawPrefix, speaker, dialogue: rawDialogue } = separateSpeakerPrefix(text);
    const prefix = applyGlossaryToSpeakerPrefix(rawPrefix, speaker);
    const dialogue = cleanAsrNoise(rawDialogue);
    if (dialogue && ITL.channelProfile && typeof ITL.channelProfile.observeCaptionForAutoPack === 'function') {
      ITL.channelProfile.observeCaptionForAutoPack(dialogue, { silent: true });
    }
    const fullCacheKey = `${targetLang}:${text}`;
    const dlgCacheKey = `${targetLang}:${dialogue}`;

    globalRequestCount++;
    const reqId = globalRequestCount;
    const startEpoch = cacheEpoch;
    const startContextEpoch = contextEpoch;
    const timestamp = Date.now();

    // Multi-speaker dialogue lines ("- Speaker A\n- Speaker B") translated independently
    // so speaker contexts never bleed together and dialogue separation is always preserved.
    const multiSpeakerLines = splitDialogueSpeakerLines(dialogue);
    if (multiSpeakerLines) {
      const needRomajiMulti = isDualRomajiNeededForDialogue(dialogue);
      const isMultiCacheUsable = (entry) => entry !== undefined && (
        !needRomajiMulti || Boolean(entry && ((entry.romaji && entry.romaji.trim()) || (entry.sourceLang && entry.sourceLang !== 'ja')))
      );
      const cachedFullMulti = getCacheEntryLru(fullCacheKey);
      if (isMultiCacheUsable(cachedFullMulti)) {
        return cachedFullMulti;
      }
      const cachedDlgMulti = dialogue !== text ? getCacheEntryLru(dlgCacheKey) : undefined;
      if (isMultiCacheUsable(cachedDlgMulti)) {
        return prefix
          ? { ...cachedDlgMulti, translation: reattachSpeakerPrefix(prefix, cachedDlgMulti.translation) }
          : cachedDlgMulti;
      }

      const segSettled = await Promise.all(multiSpeakerLines.map(async (segLine) => {
        const { prefix: segRawPref, speaker: segSpk, dialogue: segRawDlg } = separateSpeakerPrefix(segLine);
        const segPref = applyGlossaryToSpeakerPrefix(segRawPref, segSpk);
        const segDlg = cleanAsrNoise(segRawDlg);
        if (!segDlg) return null;
        const segSl = detectDominantSourceLang(segDlg, targetLang);
        let segRaw = await sendTranslationRequest(segDlg, targetLang, reqId, timestamp, segSl);
        if (!segRaw) {
          segRaw = await tryChromeLocalFallback(segDlg, targetLang);
        }
        if (!segRaw || !segRaw.translation) return null;
        const cleanSegTrans = await rescueMixedScriptTranslation(
          postProcessTranslation(segRaw.translation),
          targetLang,
          reqId,
          timestamp,
          (segSl && segSl !== 'auto') ? segSl : segRaw.sourceLang
        );
        return {
          translation: segPref ? reattachSpeakerPrefix(segPref, cleanSegTrans) : cleanSegTrans,
          romaji: (segRaw.romaji || '').trim(),
          sourceLang: segRaw.sourceLang || '',
          sourceText: segDlg
        };
      }));

      if (!segSettled.some(r => r && r.translation)) {
        return null;
      }

      const combinedTrans = segSettled
        .map((r, idx) => `- ${(r && r.translation && r.translation.trim()) ? r.translation.trim() : multiSpeakerLines[idx]}`)
        .join('\n');
      const hasAnyRomaji = segSettled.some(r => r && r.romaji);
      const combinedRomaji = hasAnyRomaji
        ? segSettled.map((r, idx) => `- ${(r && r.romaji) ? r.romaji : multiSpeakerLines[idx]}`).join('\n')
        : '';
      const firstLang = (segSettled.find(r => r && r.sourceLang) || {}).sourceLang || '';
      const allSegsOk = segSettled.every(r => r && r.translation && r.translation.trim());
      const multiResult = {
        translation: combinedTrans,
        romaji: combinedRomaji,
        sourceLang: firstLang
      };
      const baseTgtMulti = String(targetLang || '').toLowerCase().split('-')[0];
      const isEchoMulti = LATIN_TARGET_LANGS.has(baseTgtMulti) && countForeignChars(dialogue) >= 2 && countForeignChars(combinedTrans) >= countForeignChars(dialogue);
      if (startEpoch === cacheEpoch && allSegsOk && !isEchoMulti) {
        setCacheEntry(dlgCacheKey, multiResult);
        if (fullCacheKey !== dlgCacheKey) {
          setCacheEntry(fullCacheKey, prefix ? { ...multiResult, translation: reattachSpeakerPrefix(prefix, combinedTrans) } : multiResult);
        }
      }
      if (useContext && startContextEpoch === contextEpoch) {
        const lastSeg = segSettled[segSettled.length - 1];
        if (lastSeg && lastSeg.sourceText) {
          recordContextDialogue(lastSeg.sourceText, lastSeg.romaji, reqId);
        }
      }
      return prefix
        ? { ...multiResult, translation: reattachSpeakerPrefix(prefix, combinedTrans) }
        : multiResult;
    }

    const inferredSl = detectDominantSourceLang(dialogue, targetLang);
    const bilingualSegments = splitBilingualCue(dialogue, targetLang);

    // 1. Guarded Short-Cue / VOD Context Path (only when opted in, not bilingual, and guards pass)
    if (useContext && timestamp >= contextSplitCooldownUntil && !bilingualSegments && canUseContextForDialogue(dialogue, timestamp)) {
      const anchors = getContextAnchors(timestamp);
      const anchorBlock = anchors.map(a => buildAnchorSentence(a.source)).join('\n');
      const expectedLineCount = anchors.length + 1;
      const ctxCacheKey = `ctx:${targetLang}:${anchorBlock}\n${dialogue}`;

      const cachedDlg = getCacheEntryLru(ctxCacheKey);
      if (cachedDlg !== undefined) {
        debugLog(`[ImmerseTL-DEBUG] CONTEXT CACHE HIT - reqId: ${reqId}`);
        if (startContextEpoch === contextEpoch) {
          lastContextCacheLookup = {
            epoch: startEpoch,
            contextEpoch: startContextEpoch,
            targetLang,
            dialogueLower: dialogue.trim().toLowerCase(),
            ctxKey: ctxCacheKey
          };
          recordContextDialogue(dialogue, cachedDlg.romaji, reqId);
        }
        return prefix
          ? { ...cachedDlg, translation: reattachSpeakerPrefix(prefix, cachedDlg.translation) }
          : cachedDlg;
      }

      const combinedQuery = `${anchorBlock}\n${dialogue}`;
      const commonApiRef = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
      const localDlgRomaji = (isActiveDualMode() && ITL.settings && ITL.settings.dualTopTrack !== 'original' && commonApiRef && typeof commonApiRef.kanaToRomaji === 'function')
        ? commonApiRef.kanaToRomaji(dialogue)
        : '';
      const ctxRaw = await sendTranslationRequest(
        combinedQuery,
        targetLang,
        reqId,
        timestamp,
        inferredSl,
        { skipLocalRomaji: Boolean(localDlgRomaji), forceNoRomaji: Boolean(localDlgRomaji) }
      );
      if (ctxRaw && ctxRaw.translation) {
        const transLines = ctxRaw.translation.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        if (transLines.length === expectedLineCount) {
          contextSplitMismatchStreak = 0;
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
          extractedRomaji = extractedRomaji || localDlgRomaji;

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
            if (startEpoch === cacheEpoch && !isUntranslatedEcho) {
              setCacheEntry(ctxCacheKey, dlgResult);
            }
            if (startContextEpoch === contextEpoch) {
              lastContextCacheLookup = {
                epoch: startEpoch,
                contextEpoch: startContextEpoch,
                targetLang,
                dialogueLower: dialogue.trim().toLowerCase(),
                ctxKey: ctxCacheKey
              };
              recordContextDialogue(dialogue, extractedRomaji, reqId);
            }
            return prefix
              ? { ...dlgResult, translation: reattachSpeakerPrefix(prefix, cleanDialogueTrans) }
              : dlgResult;
          }
        }
        const mismatchNow = Date.now();
        if (ctxRaw.mirror === 'clients5-dict') {
          contextSplitCooldownUntil = mismatchNow + 60000;
          contextSplitMismatchStreak = 0;
        } else {
          contextSplitMismatchStreak = (lastContextSplitMismatchTs > 0 && (mismatchNow - lastContextSplitMismatchTs) <= 15000)
            ? (contextSplitMismatchStreak + 1)
            : 1;
          lastContextSplitMismatchTs = mismatchNow;
          if (contextSplitMismatchStreak >= 2) {
            contextSplitCooldownUntil = mismatchNow + 60000;
            contextSplitMismatchStreak = 0;
          }
        }
        debugLog(`[ImmerseTL-DEBUG] Context line-split mismatch, falling back to standalone - reqId: ${reqId}`);
      }
    }

    // 2. Standard Cache Check
    const needRomaji = isDualRomajiNeededForDialogue(dialogue);
    const isCacheUsable = (entry) => entry !== undefined && (
      !needRomaji || Boolean(entry && ((entry.romaji && entry.romaji.trim()) || (entry.sourceLang && entry.sourceLang !== 'ja')))
    );
    const hit = getCacheEntryLru(fullCacheKey);
    if (isCacheUsable(hit)) {
      debugLog(`[ImmerseTL-DEBUG] CACHE HIT - reqId: ${reqId}, textLen: ${text.length}`);
      if (useContext && startContextEpoch === contextEpoch) recordContextDialogue(dialogue, hit.romaji, reqId);
      return hit;
    }
    if (dialogue !== text) {
      const dlgHit = getCacheEntryLru(dlgCacheKey);
      if (isCacheUsable(dlgHit)) {
        debugLog(`[ImmerseTL-DEBUG] DIALOGUE CACHE HIT - reqId: ${reqId}, textLen: ${dialogue.length}`);
        const fullResult = prefix
          ? { ...dlgHit, translation: reattachSpeakerPrefix(prefix, dlgHit.translation) }
          : dlgHit;
        setCacheEntry(fullCacheKey, fullResult);
        if (useContext && startContextEpoch === contextEpoch) recordContextDialogue(dialogue, dlgHit.romaji, reqId);
        return fullResult;
      }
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
        const allSegsTranslated = segResults.every(r => r && r.translation && r.translation.trim());
        const baseTgtBi = String(targetLang || '').toLowerCase().split('-')[0];
        const isUntranslatedBi = LATIN_TARGET_LANGS.has(baseTgtBi) && countForeignChars(dialogue) >= 2 && countForeignChars(cleanDialogueTrans) >= countForeignChars(dialogue);
        if (startEpoch === cacheEpoch && allSegsTranslated && !isUntranslatedBi) {
          setCacheEntry(dlgCacheKey, dlgResult);
        }
        if (prefix) {
          const fullResult = { ...dlgResult, translation: reattachSpeakerPrefix(prefix, cleanDialogueTrans) };
          if (startEpoch === cacheEpoch && allSegsTranslated && !isUntranslatedBi) setCacheEntry(fullCacheKey, fullResult);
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
    if (startEpoch === cacheEpoch && !isUntranslatedEcho) {
      setCacheEntry(dlgCacheKey, dlgResult);
    }
    if (useContext) {
      if (startContextEpoch === contextEpoch) recordContextDialogue(dialogue, rawRes.romaji, reqId);
    }

    if (prefix) {
      const fullResult = {
        translation: reattachSpeakerPrefix(prefix, cleanDialogueTrans),
        romaji: rawRes.romaji,
        sourceLang: rawRes.sourceLang
      };
      if (startEpoch === cacheEpoch && !isUntranslatedEcho) {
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

  function clearCacheInternal() {
    cacheEpoch++;
    lastContextCacheLookup = null;
    contextSplitCooldownUntil = 0;
    contextSplitMismatchStreak = 0;
    lastContextSplitMismatchTs = 0;
    translationCache.clear();
    inFlightRequests.clear();
    if (sessionAsrCache) sessionAsrCache.clear();
    resetContext();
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
    setTrackSourceLang: setTrackSourceLang,
    splitBilingualCue: splitBilingualCue,
    getSessionSourceLang: getSessionSourceLang,
    recordSessionSourceLang: recordSessionSourceLang,
    canUseContextForDialogue: canUseContextForDialogue,
    postProcessTranslation: postProcessTranslation,
    resetContext: resetContext,
    triggerVodPrefetch: triggerVodPrefetch,
    cancelVodPrefetch: cancelVodPrefetch,
    getActiveGlossaryHash: getActiveGlossaryHash,
    get cacheSize() { return translationCache.size; },
    get maxCacheSize() { return MAX_CACHE_SIZE; },
    clearCache: clearCacheInternal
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
      setTrackSourceLang,
      splitBilingualCue,
      getSessionSourceLang,
      recordSessionSourceLang,
      canUseContextForDialogue,
      postProcessTranslation,
      resetContext,
      triggerVodPrefetch,
      cancelVodPrefetch,
      getActiveGlossaryHash,
      get cacheSize() { return translationCache.size; },
      get maxCacheSize() { return MAX_CACHE_SIZE; },
      clearCache: clearCacheInternal
    };
  }
})(window.ImmerseTL);
