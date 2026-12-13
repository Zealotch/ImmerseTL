// content/caption-processor.js - Pure functions for caption processing

if (typeof window === 'undefined') {
  global.window = {};
}
window.ImmerseTL = window.ImmerseTL || {};

(function (ITL) {
  function isNewDialogueCue(previousText, newText, lastCueTime, now) {
    if (!previousText || previousText.trim() === "") return true;
    
    // If it's been more than 1.5s since the last change, treat as new cue
    if (now - lastCueTime > 1500) return true;

    const prev = previousText.trim().toLowerCase();
    const next = newText.trim().toLowerCase();

    // Incremental streaming typing check: if new text is simply extending the old text
    if (next.startsWith(prev) && ((next.length - prev.length) < 15 || prev.length >= 6)) {
      return false; // incremental update, avoid re-triggering full pop animation
    }

    // Word similarity check for sentence continuity
    if (next.length > 5 && prev.length > 5) {
      const prevWords = prev.split(/\s+/);
      const nextWords = next.split(/\s+/);
      if (prevWords.length >= 2 && nextWords.length >= 2) {
        if (prevWords[0] === nextWords[0] && prevWords[1] === nextWords[1]) {
          return false;
        }

        // Rolling caption check (YouTube Live rolling ASR window):
        // In live streams, words roll off from the left as new words are added on the right.
        // If the end of prevWords matches the beginning of nextWords (overlap >= 2 words),
        // it is a rolling continuation of the same dialogue, not a brand new cue.
        const cleanWord = w => w.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?"'’]/g, '');
        const maxOverlap = Math.min(prevWords.length, nextWords.length, 6);
        for (let k = maxOverlap; k >= 2; k--) {
          const prevSlice = prevWords.slice(-k).map(cleanWord).filter(Boolean).join(' ');
          const nextSlice = nextWords.slice(0, k).map(cleanWord).filter(Boolean).join(' ');
          if (prevSlice && prevSlice === nextSlice) {
            return false;
          }
        }
      }

      // Character suffix-to-prefix check for non-spaced languages (e.g. Japanese, Chinese)
      const minCharOverlap = 4;
      const maxCharOverlap = Math.min(prev.length, next.length, 20);
      for (let c = maxCharOverlap; c >= minCharOverlap; c--) {
        if (prev.endsWith(next.slice(0, c))) {
          return false;
        }
      }
    }

    return true;
  }

  const CJK_GLOBAL_REGEX = /[\u3040-\u309f\u30a0-\u30ff\uff66-\uff9f\u4e00-\u9faf\u3400-\u4dbf]/g;
  const MAX_CJK_CHARS = 56;

  function estimateWordCount(str) {
    if (!str || !str.trim()) return 0;
    const cjkMatches = str.match(CJK_GLOBAL_REGEX);
    const cjkCount = cjkMatches ? cjkMatches.length : 0;
    const nonCjk = str.replace(CJK_GLOBAL_REGEX, ' ').trim();
    const latinWords = nonCjk ? nonCjk.split(/\s+/).filter(Boolean).length : 0;
    return latinWords + Math.ceil(cjkCount / 2.5);
  }

  function chunkCaptionText(text) {
    if (!text || !text.trim()) return "";
    
    // Smart sentence grouping (~25 words or ~62 CJK chars)
    let rawSentences = text.match(/[^.!?。！？]+[.!?。！？]*/g) || [text];
    let sentences = [];
    for (let i = 0; i < rawSentences.length; i++) {
      if (i === 0 || rawSentences[i].trim() !== rawSentences[i-1].trim()) {
        sentences.push(rawSentences[i]);
      }
    }
    
    let displayText = "";
    let wordCount = 0;
    
    for (let i = sentences.length - 1; i >= 0; i--) {
      let sentence = sentences[i];
      let sentenceWordCount = estimateWordCount(sentence);
      if (wordCount + sentenceWordCount > 25 && displayText !== "") {
        break;
      }
      displayText = sentence + displayText;
      wordCount += sentenceWordCount;
    }
    
    displayText = displayText.trim();
    let finalWords = displayText.split(/\s+/);
    if (finalWords.length > 30) {
      displayText = finalWords.slice(-30).join(' ');
    } else if (((displayText.match(CJK_GLOBAL_REGEX) || []).length > 12) && estimateWordCount(displayText) > 22 && displayText.length > MAX_CJK_CHARS) {
      displayText = displayText.slice(-MAX_CJK_CHARS).trim();
    }
    
    return displayText;
  }

  const AUDIO_TAG_REGEX = /\[\s*(?:music|applause|laughter|cheers|cheering|singing|foreign|inaudible|indistinct|unintelligible|sigh|sighs|gasp|gasps|cough|coughs|coughing|groan|groans|groaning|snicker|snickers|sniffling|silence|screaming|crying|weeping|sobbing|whispering|panting|giggling|chuckling|sneezing|yawning|snoring|humming|whistling|clapping|booing|mumbling|footsteps|clears?\s+throat|applause\s+and\s+cheers|laughter\s+and\s+applause|(?:upbeat|dramatic|instrumental|soft|sad|loud|intense|gentle|eerie|tense|background|epic|calm|suspenseful|ominous|cheerful|melancholic)?\s*music(?:\s+playing)?|musik|tepuk\s+tangan|tawa|tertawa|sorakan|hening|menangis|terisak|batuk|jeritan|__+)\s*\]|\(\s*(?:music|applause|laughter|cheers|cheering|singing|sigh|sighs|gasp|gasps|cough|coughs|groan|groans|snicker|snickers|silence|weeping|sobbing|crying|sniffling|musik|tepuk\s+tangan|tawa)\s*\)|[（［(\[]\s*(?:拍手|笑い|笑|音楽|歓声|ため息|せき|咳|沈黙|拍手と歓声|歌唱|音楽が流れる|泣き声|叫び声|음악|박수|웃음|환호|한숨|기침|노래|배경음악|침묵|박수와\s*환호|울음|흐느낌|비명|속삭임|音乐|音樂|掌声|掌聲|笑声|笑聲|欢呼|歡呼|叹气|嘆氣|歌声|歌聲|背景音乐|哭泣|咳嗽|尖叫)\s*[）］)\]]|[♪♫♬♩]+/gi;

  const LOWERCASE_SFX_BRACKET_REGEX = /\[[a-z][a-z\s,'’\-]{1,30}\]/g;
  const LOWERCASE_SFX_PAREN_REGEX = /\(\s*(?:music|applause|laughter|laughs?|laughing|cheers?|cheering|singing|sighs?|sighing|gasps?|gasping|coughs?|coughing|groans?|groaning|snickers?|snickering|sniffling|silence|screams?|screaming|cries|crying|weeps?|weeping|sobs?|sobbing|whispers?|whispering|pants?|panting|giggles?|giggling|chuckles?|chuckling|sneezes?|sneezing|yawns?|yawning|snores?|snoring|hums?|humming|whistles?|whistling|claps?|clapping|boos?|booing|mumbles?|mumbling|footsteps|inaudible|indistinct|unintelligible|foreign)\s*\)/g;

  const YT_SETTINGS_BANNER_REGEX = /(?:[^\n]*?(?:click\s+for\s+settings|klik\s+untuk\s+(?:setelan|pengaturan)|設定[^\n]*クリック|설정을\s*보려면\s*클릭|点击[^\n]*设置|點擊[^\n]*設定)[^\n]*|[^\n]*auto-generated\)\s*>>[^\n]*)/gi;

  function filterAudioTags(text) {
    if (!text) return "";
    return text
      .replace(YT_SETTINGS_BANNER_REGEX, '')
      .replace(AUDIO_TAG_REGEX, '')
      .replace(LOWERCASE_SFX_BRACKET_REGEX, '')
      .replace(LOWERCASE_SFX_PAREN_REGEX, '')
      .replace(/[\s\u3000]{2,}/g, ' ')
      .trim();
  }

  const NO_SPACE_CJK_REGEX = /[\u3000-\u303f\u3040-\u309f\u30a0-\u30ff\uff00-\uff9f\u4e00-\u9faf\u3400-\u4dbf]/;
  const LEADING_PUNCT_REGEX = /^[.,!?;:)\]}"'’。、！？）」』】]/;

  function joinCaptionSegments(segments) {
    if (!Array.isArray(segments) || segments.length === 0) return "";
    const parts = segments.map(s => (s || "").trim()).filter(Boolean);
    if (parts.length === 0) return "";

    let result = parts[0];
    for (let i = 1; i < parts.length; i++) {
      const part = parts[i];
      const prevChar = result.slice(-1);
      const nextChar = part.slice(0, 1);

      if ((NO_SPACE_CJK_REGEX.test(prevChar) && NO_SPACE_CJK_REGEX.test(nextChar)) || LEADING_PUNCT_REGEX.test(part)) {
        result += part;
      } else {
        result += ' ' + part;
      }
    }
    return result;
  }

  function cleanCaptionPunctuation(text) {
    if (!text) return "";
    return text
      .replace(/\s+([.,!?;:。、！？）」』】])/g, '$1')
      .replace(/[\s\u3000]{2,}/g, ' ')
      .trim();
  }

  ITL.captionProcessor = {
    isNewDialogueCue: isNewDialogueCue,
    chunkCaptionText: chunkCaptionText,
    estimateWordCount: estimateWordCount,
    filterAudioTags: filterAudioTags,
    joinCaptionSegments: joinCaptionSegments,
    cleanCaptionPunctuation: cleanCaptionPunctuation
  };
  
  // Export for testing
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      isNewDialogueCue,
      chunkCaptionText,
      estimateWordCount,
      filterAudioTags,
      joinCaptionSegments,
      cleanCaptionPunctuation
    };
  }
})(window.ImmerseTL);
