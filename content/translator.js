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

  const ASR_NOISE_TAG_REGEX = /[\[\(（［]\s*(?:(?:upbeat|dramatic|instrumental|soft|sad|loud|intense|background)?\s*music(?:\s+playing)?|applause|laughter|cheering|clapping|singing|foreign|sighs?|gasps?|coughs?|clears?\s+throat|inaudible|musik|tepuk\s+tangan|tawa|tertawa|音楽|拍手|笑い|歓声|음악|박수|웃음|환호|노래|배경음악|音乐|音樂|掌声|笑声)\s*[\]\)）］]/gi;
  const ASR_MUSIC_NOTE_REGEX = /[♪♫♬]+/g;
  const ASR_STUTTER_FILLER_REGEX = /\b(the|a|an|to|of|in|is|it|i|we|you|he|she|they|and|but|or|um|uh|er|ah)(?:\s+\1)+\b/gi;
  const ASR_STUTTER_TRIPLE_REGEX = /\b([A-Za-z']{2,15})(?:\s+\1){2,}\b/gi;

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

  function resetContext() {
    contextHistory = [];
    lastContextSource = "";
    lastContextRomaji = "";
    lastContextTimestamp = 0;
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
      .replace(/\s{2,}/g, ' ')
      .trim();
    return cleaned.length > 0 ? cleaned : trimmed;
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

  /**
   * Conservative post-processor for Google Translate NMT output:
   * - Removes zero-width characters & redundant spaces
   * - Fixes stray spaces before punctuation (preserving "..." ellipses and "3.14" decimals)
   * - Trims stray spaces inside parentheses/brackets
   * - Adds missing space after comma/!/? before Latin letters (without touching numbers or URLs)
   */
  function postProcessTranslation(text) {
    if (!text) return "";
    return String(text)
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/[ \t\u3000]{2,}/g, ' ')
      .replace(/\s+([,!?;:。、！？）」』】])/g, '$1')
      .replace(/\s+\.(?!\.)/g, '.')
      .replace(/\(\s+/g, '(')
      .replace(/\s+\)/g, ')')
      .replace(/\[\s+/g, '[')
      .replace(/\s+\]/g, ']')
      .replace(/「\s+/g, '「')
      .replace(/\s+」/g, '」')
      .replace(/,\s*,+/g, ',')
      .replace(/,([A-Za-zÀ-ÿ])/g, ', $1')
      .replace(/([!?])([A-Za-zÀ-ÿ])/g, '$1 $2')
      .replace(/^\s*[-|]+\s*/, '')
      .replace(/\[[a-z][a-z\s,'’\-]{1,30}\]/g, '')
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

  function canUseContextForDialogue(dialogue, now = Date.now()) {
    // In Dual mode, always translate each cue standalone so Google returns 100% pure single-cue Romaji
    if (ITL.settings && ITL.settings.translateMode === 'dual') return false;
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
      resetContext();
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

    if (prefix) {
      const dlgCacheKey = `${targetLang}:${dialogue}`;
      if (translationCache.has(dlgCacheKey)) {
        const cachedDlg = translationCache.get(dlgCacheKey);
        return { ...cachedDlg, translation: reattachSpeakerPrefix(prefix, cachedDlg.translation) };
      }
    }

    return null;
  }

  function getActiveGlossaryEntries() {
    if (!ITL.settings || ITL.settings.glossaryEnabled === false) return [];
    const custom = Array.isArray(ITL.settings.customGlossary) ? ITL.settings.customGlossary : [];
    const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
    if (commonApi && typeof commonApi.getMergedGlossaryEntries === 'function') {
      return commonApi.getMergedGlossaryEntries(custom, {
        includeWuwa: ITL.settings.wuwaGlossaryEnabled !== false,
        includeGenshin: ITL.settings.genshinGlossaryEnabled !== false,
        includeHsr: ITL.settings.hsrGlossaryEnabled !== false,
        includeZzz: ITL.settings.zzzGlossaryEnabled !== false,
        includeArknights: ITL.settings.arknightsGlossaryEnabled !== false
      });
    }
    return custom;
  }

  const localTranslatorCache = new Map();

  function detectRoughSourceLang(text) {
    if (!text) return 'en';
    if (/[\u3040-\u309F\u30A0-\u30FF]/.test(text)) return 'ja';
    if (/[\uAC00-\uD7AF]/.test(text)) return 'ko';
    if (/[\u4E00-\u9FFF]/.test(text)) return 'ja';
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
      if (!instance) {
        const status = await api.availability({ sourceLanguage, targetLanguage });
        if (status !== 'available' && status !== 'readily') return null;
        instance = await api.create({ sourceLanguage, targetLanguage });
        if (!instance || typeof instance.translate !== 'function') return null;
        localTranslatorCache.set(pairKey, instance);
      }

      const translated = await instance.translate(dialogue);
      if (!translated || typeof translated !== 'string') return null;

      const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
      const glossaryEntries = getActiveGlossaryEntries();
      const finalTrans = (glossaryEntries.length > 0 && commonApi && typeof commonApi.applyGlossaryPostTranslate === 'function')
        ? commonApi.applyGlossaryPostTranslate(translated, glossaryEntries, [])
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

  function sendTranslationRequest(queryText, targetLang, reqId, timestamp, forcedSourceLang = 'auto') {
    const isDualMode = Boolean(ITL.settings && (ITL.settings.translateMode === 'dual' || ITL.settings.shortsTranslateMode === 'dual'));
    const inFlightKey = `${forcedSourceLang}:${targetLang}:${isDualMode ? '1' : '0'}:${queryText}`;
    if (inFlightRequests.has(inFlightKey)) {
      return inFlightRequests.get(inFlightKey);
    }

    const reqPromise = new Promise((resolve) => {
      try {
        const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
        const glossaryEntries = getActiveGlossaryEntries();
        const preMasked = (glossaryEntries.length > 0 && commonApi && typeof commonApi.applyGlossaryPreTranslate === 'function')
          ? commonApi.applyGlossaryPreTranslate(queryText, glossaryEntries)
          : { maskedText: queryText, tokens: [] };

        let isResolved = false;
        const fallbackTimeout = setTimeout(() => {
          if (!isResolved) {
            debugLog(`[ImmerseTL-DEBUG] sendMessage 6000ms timeout - reqId: ${reqId}`);
            isResolved = true;
            resolve(null);
          }
        }, 6000);

        if (!chrome.runtime || !chrome.runtime.sendMessage) {
          clearTimeout(fallbackTimeout);
          throw new Error("Extension context invalidated");
        }

        chrome.runtime.sendMessage(
          { action: 'fetchTranslation', text: preMasked.maskedText, targetLang: targetLang, needRomaji: isDualMode, sourceLang: forcedSourceLang },
          (response) => {
            if (isResolved) return;
            isResolved = true;
            clearTimeout(fallbackTimeout);

            const finishTs = Date.now();
            debugLog(`[ImmerseTL-DEBUG] Translation request FINISH - reqId: ${reqId}, duration: ${finishTs - timestamp}ms`);

            if (chrome.runtime.lastError || !response || !response.success) {
              const errMsg = chrome.runtime.lastError?.message || response?.error || 'unknown';
              if (!String(errMsg).toLowerCase().includes('abort')) {
                debugLog(`[ImmerseTL-DEBUG] Proxy API Translation Error - reqId: ${reqId}, msg: ${errMsg}`);
              }
              resolve(null);
              return;
            }

            const rawTrans = response.translation || "";
            const rawRomaji = response.romaji || "";
            const finalTrans = (glossaryEntries.length > 0 && commonApi && typeof commonApi.applyGlossaryPostTranslate === 'function')
              ? commonApi.applyGlossaryPostTranslate(rawTrans, glossaryEntries, preMasked.tokens)
              : rawTrans;
            const finalRomaji = (preMasked.tokens.length > 0 && commonApi && typeof commonApi.restoreGlossaryRomaji === 'function')
              ? commonApi.restoreGlossaryRomaji(rawRomaji, preMasked.tokens)
              : rawRomaji;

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
  const UNTRANSLATED_FOREIGN_RUN_REGEX = /([\u3040-\u30ff\u4e00-\u9fff\u3400-\u4dbf\uac00-\ud7af][\u3040-\u30ff\u4e00-\u9fff\u3400-\u4dbf\uac00-\ud7af\s\u3000-\u303f\uff00-\uffefA-Za-z0-9\-']*[\u3040-\u30ff\u4e00-\u9fff\u3400-\u4dbf\uac00-\ud7af])/g;

  function detectDominantSourceLang(text, targetLang) {
    if (!text) return 'auto';
    const baseTarget = String(targetLang || '').toLowerCase().split('-')[0];
    const hangulCount = (text.match(/[\uac00-\ud7af]/g) || []).length;
    if (hangulCount >= 2 && baseTarget !== 'ko') return 'ko';
    const kanaCount = (text.match(/[\u3040-\u30ff]/g) || []).length;
    if (kanaCount >= 2 && baseTarget !== 'ja') return 'ja';
    const hanCount = (text.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
    if (hanCount >= 3 && hangulCount === 0 && kanaCount === 0 && baseTarget !== 'zh') return 'zh-CN';
    return 'auto';
  }

  async function rescueMixedScriptTranslation(translatedText, targetLang, reqId, timestamp) {
    const baseTarget = String(targetLang || '').toLowerCase().split('-')[0];
    if (!LATIN_TARGET_LANGS.has(baseTarget) || !translatedText) return translatedText;
    const matches = translatedText.match(UNTRANSLATED_FOREIGN_RUN_REGEX);
    if (!matches || matches.length === 0) return translatedText;

    let result = translatedText;
    const hasLatin = /[A-Za-z]/.test(translatedText);
    for (const chunk of matches.slice(0, 3)) {
      const cjkCount = (chunk.match(/[\u3040-\u30ff\u4e00-\u9fff\u3400-\u4dbf\uac00-\ud7af]/g) || []).length;
      if (cjkCount < (hasLatin ? 2 : 3)) continue;
      let forcedSl = 'zh-CN';
      if (/[\u3040-\u30ff]/.test(chunk)) forcedSl = 'ja';
      else if (/[\uac00-\ud7af]/.test(chunk)) forcedSl = 'ko';
      const rescued = await sendTranslationRequest(chunk, targetLang, reqId, timestamp, forcedSl);
      if (rescued && rescued.translation && rescued.translation.trim()) {
        result = result.replace(chunk, ' ' + rescued.translation.trim() + ' ');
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

    // 1. Guarded Short-Cue / VOD Context Path (only when opted in and guards pass)
    if (useContext && canUseContextForDialogue(dialogue, timestamp)) {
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
            } else if (ITL.settings && ITL.settings.translateMode === 'dual') {
              romajiValid = false; // Fall back to standalone so Dual Romaji never mixes two cues
            }
          }

          if (romajiValid) {
            const cleanDialogueTrans = await rescueMixedScriptTranslation(postProcessTranslation(transLines[expectedLineCount - 1]), targetLang, reqId, timestamp);
            const dlgResult = {
              translation: cleanDialogueTrans,
              romaji: extractedRomaji,
              sourceLang: ctxRaw.sourceLang
            };
            setCacheEntry(ctxCacheKey, dlgResult);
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
    if (prefix && translationCache.has(dlgCacheKey)) {
      debugLog(`[ImmerseTL-DEBUG] DIALOGUE CACHE HIT - reqId: ${reqId}, textLen: ${dialogue.length}`);
      const dlgHit = translationCache.get(dlgCacheKey);
      const fullResult = { ...dlgHit, translation: reattachSpeakerPrefix(prefix, dlgHit.translation) };
      setCacheEntry(fullCacheKey, fullResult);
      if (useContext) recordContextDialogue(dialogue, dlgHit.romaji);
      return fullResult;
    }

    // 3. Standalone Translation Fetch (on clean dialogue without speaker prefix)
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

    const cleanDialogueTrans = await rescueMixedScriptTranslation(postProcessTranslation(rawRes.translation), targetLang, reqId, timestamp);
    const dlgResult = {
      translation: cleanDialogueTrans,
      romaji: rawRes.romaji,
      sourceLang: rawRes.sourceLang
    };

    setCacheEntry(dlgCacheKey, dlgResult);
    if (useContext) {
      recordContextDialogue(dialogue, rawRes.romaji);
    }

    if (prefix) {
      const fullResult = {
        translation: reattachSpeakerPrefix(prefix, cleanDialogueTrans),
        romaji: rawRes.romaji,
        sourceLang: rawRes.sourceLang
      };
      setCacheEntry(fullCacheKey, fullResult);
      return fullResult;
    }

    return dlgResult;
  }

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
      safe = safe.replace(/\b(\d+(?:[\.,]\d+)*(?:\s*(?:%|px|kg|km|m|cm|mm|s|min|h|fps|k|m|b|円|¥|\$|€|£))?)\b/gi, (m) => {
        return pushTag(`<span class="yt-highlight-number">${m}</span>`);
      });
    }

    // 7. Auto Emoji (CapCut Style) & Reaction Expressions
    // Negative hyphen lookbehind/lookahead prevents splitting compound words like "pay-to-play"
    const emojiDict = [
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

    emojiDict.forEach(mapping => {
      safe = safe.replace(mapping.regex, (m) => {
        if (!isGlowActive) {
          if (autoEmoji && mapping.emoji) {
            return pushTag(`${m} <span class="yt-auto-emoji">${mapping.emoji}</span>`);
          }
          return m;
        }
        let replacement = `<span class="yt-highlight-word">${m}</span>`;
        if (autoEmoji && mapping.emoji) {
          replacement += ` <span class="yt-auto-emoji">${mapping.emoji}</span>`;
        }
        return pushTag(replacement);
      });
    });

    // 8. Restore all tags safely
    safe = safe.replace(/\x01TAG_(\d+)\x02/g, (_, index) => {
      return tags[parseInt(index, 10)];
    });

    return safe;
  }

  ITL.translator = {
    getCachedTranslation: getCachedTranslation,
    fetchTranslation: fetchTranslation,
    highlightSafeText: highlightSafeText,
    separateSpeakerPrefix: separateSpeakerPrefix,
    cleanAsrNoise: cleanAsrNoise,
    detectScriptFamily: detectScriptFamily,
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
      detectScriptFamily,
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
