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

  function chunkCaptionText(text, options) {
    if (!text || !text.trim()) return "";
    const maxLatinChars = (options && typeof options.maxLatinChars === 'number' && options.maxLatinChars >= 80)
      ? options.maxLatinChars
      : 120;
    const maxWords = (options && typeof options.maxWords === 'number' && options.maxWords >= 12)
      ? options.maxWords
      : 22;
    const maxCjkChars = (options && typeof options.maxCjkChars === 'number' && options.maxCjkChars >= 24)
      ? options.maxCjkChars
      : MAX_CJK_CHARS;
    
    // Smart sentence grouping (~22 words or ~120 Latin chars by default; relaxed for YT Instant bursts)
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
      const hasCjk = CJK_GLOBAL_REGEX.test(sentence);
      CJK_GLOBAL_REGEX.lastIndex = 0;
      if (displayText !== "" && (wordCount + sentenceWordCount > maxWords || (!hasCjk && (displayText.length + sentence.length) > maxLatinChars))) {
        break;
      }
      displayText = sentence + displayText;
      wordCount += sentenceWordCount;
    }
    
    displayText = displayText.trim();
    if (displayText.includes('\n')) {
      const lines = displayText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (estimateWordCount(displayText) > maxWords) {
        const kept = [];
        let accWords = 0;
        for (let i = lines.length - 1; i >= 0; i--) {
          const wCount = estimateWordCount(lines[i]);
          if (kept.length > 0 && accWords + wCount > maxWords) break;
          kept.unshift(lines[i]);
          accWords += wCount;
        }
        displayText = kept.join('\n');
      }
      return displayText;
    }
    let finalWords = displayText.split(/\s+/);
    if (finalWords.length > maxWords) {
      displayText = finalWords.slice(-maxWords).join(' ');
    } else if (((displayText.match(CJK_GLOBAL_REGEX) || []).length > 12) && estimateWordCount(displayText) > maxWords && displayText.length > maxCjkChars) {
      const codePoints = Array.from(displayText);
      if (codePoints.length > maxCjkChars) {
        displayText = codePoints.slice(-maxCjkChars).join('').trim();
      }
    }
    
    return displayText;
  }

  const INVISIBLE_CHEVRON_CHARS_RE = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;
  const HTML_DOUBLE_GT_RE = /(?<!&gt;)&gt;\s*&gt;(?!\s*&gt;|=)/gi;
  const LEADING_SPEAKER_CHEVRON_RE = /^\s*(?:([-–—])\s+)?>>(?![>=])(?:\s+|(?=[\p{L}\p{N}\p{P}\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af"'“‘「『(（\[【])|\s*$)/u;
  const MID_SPEAKER_CHEVRON_RE = /(?:(?<=[\s.?!。？！,，、;；:：…\])）】"'”’」』~～—–])|(?<=[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]))(?<!>)>>(?![>=])(?=\s|[\p{L}\p{N}\p{P}\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af"'“‘「『(（\[【]|$)/gu;
  const TRAILING_SPEAKER_CHEVRON_RE = /(?:[\s]+|(?<=[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af.?!。？！,，、;；:：…\])）】"'”’」』~～—–]))(?<!>)>>(?![>=])\s*$/;
  const BITWISE_SPACE_SHIFT_RE = /\b([A-Za-z0-9_]{1,8})\s+>>\s+(\d+)\b(?![%％])/g;

  function normalizeInlineSpaces(str) {
    return String(str || '').replace(/[ \t\u3000]{2,}/g, ' ').trim();
  }

  function stripLeadingChevrons(line) {
    let out = String(line || '');
    while (LEADING_SPEAKER_CHEVRON_RE.test(out)) {
      out = out.replace(LEADING_SPEAKER_CHEVRON_RE, (_, dash) => (dash ? `${dash} ` : '')).trimStart();
    }
    return out;
  }

  function sanitizeSpeakerMarkers(text) {
    if (!text || typeof text !== 'string') return '';
    let working = text.replace(INVISIBLE_CHEVRON_CHARS_RE, '').replace(/\u00A0/g, ' ');
    if (!working.includes('>>') && !working.includes('＞＞') && !/&gt;\s*&gt;/i.test(working)) {
      return text;
    }

    working = working
      .replace(HTML_DOUBLE_GT_RE, '>>')
      .replace(/＞＞/g, '>>')
      .replace(/\r\n?/g, '\n')
      .trim();

    if (working.includes('\n')) {
      working = working
        .split('\n')
        .map(line => stripLeadingChevrons(line))
        .filter(Boolean)
        .join('\n');
    } else {
      working = stripLeadingChevrons(working);
    }
    working = working.replace(TRAILING_SPEAKER_CHEVRON_RE, '').trimEnd();

    if (!working) return '';

    const maskedShifts = [];
    const shiftSafe = working.replace(BITWISE_SPACE_SHIFT_RE, (m) => {
      const idx = maskedShifts.length;
      maskedShifts.push(m);
      return `\uE010${idx}\uE011`;
    });

    const restoreShifts = (str) => {
      if (maskedShifts.length === 0) return str;
      return str.replace(/\uE010(\d+)\uE011/g, (_, idx) => maskedShifts[Number(idx)] || '');
    };

    MID_SPEAKER_CHEVRON_RE.lastIndex = 0;
    const rawParts = shiftSafe.split(MID_SPEAKER_CHEVRON_RE);
    if (rawParts.length >= 2) {
      const segments = [];
      for (let i = 0; i < rawParts.length; i++) {
        let seg = stripLeadingChevrons(rawParts[i]);
        seg = seg
          .split('\n')
          .map(normalizeInlineSpaces)
          .filter(Boolean)
          .join(' ')
          .replace(/^[-–—]\s+/, '')
          .trim();
        seg = restoreShifts(seg);
        if (seg) segments.push(seg);
      }
      if (segments.length >= 2) {
        return segments.map(seg => `- ${seg}`).join('\n');
      }
      if (segments.length === 1) {
        return segments[0];
      }
      return '';
    }

    const restored = restoreShifts(shiftSafe);
    if (restored.includes('\n')) {
      return restored
        .split('\n')
        .map(normalizeInlineSpaces)
        .filter(Boolean)
        .join('\n');
    }
    return normalizeInlineSpaces(restored);
  }

  const AUDIO_TAG_REGEX = /\[\s*(?:music|applause|laughter|cheers|cheering|singing|foreign|foreign\s+language|speaking\s+foreign\s+language|inaudible|indistinct|indistinct\s+chatter|unintelligible|sigh|sighs|sighing|gasp|gasps|gasping|cough|coughs|coughing|groan|groans|groaning|moan|moans|moaning|grunt|grunts|grunting|snicker|snickers|snickering|snort|snorts|snorting|sniffling|silence|scream|screams|screaming|shriek|shrieks|shrieking|crying|weeping|sobbing|sobs|whimpering|whisper|whispers|whispering|pant|pants|panting|heavy\s+breathing|deep\s+breath|breathing(?:\s+heavily)?|inhales?|inhaling|exhales?|exhaling|giggle|giggles|giggling|chuckle|chuckles|chuckling|laugh|laughs|laughing|sneeze|sneezes|sneezing|yawn|yawns|yawning|snore|snores|snoring|hum|hums|humming|whistle|whistles|whistling|clap|claps|clapping|booing|mumble|mumbles|mumbling|mutter|mutters|muttering|footsteps|knocking|ringing|beeping|beep|bleep|static|crosstalk|background\s+noise|clears?\s+throat|applause\s+and\s+cheers|laughter\s+and\s+applause|(?:upbeat|dramatic|instrumental|soft|sad|loud|intense|gentle|eerie|tense|background|epic|calm|suspenseful|ominous|cheerful|melancholic)?\s*music(?:\s+playing)?|musik(?:\s+latar)?|tepuk\s+tangan|tawa|tertawa|terkekeh|sorakan|hening|menangis|terisak|batuk|bersin|menguap|jeritan|berbisik|mendengus|terengah-engah|tersengal(?:-sengal)?|tersentak|helaan\s+napas|menghela\s+napas|napas\s+berat|__+)\s*\]|\(\s*(?:music|applause|laughter|cheers|cheering|singing|sigh|sighs|sighing|gasp|gasps|gasping|cough|coughs|coughing|groan|groans|groaning|snicker|snickers|snickering|silence|weeping|sobbing|crying|sniffling|panting|heavy\s+breathing|deep\s+breath|inhales?|exhales?|chuckles?|giggles?|laughs?|laughing|whispering|clears?\s+throat|footsteps|musik|tepuk\s+tangan|tawa|tertawa|terengah-engah|tersentak|helaan\s+napas)\s*\)|[（［(\[]\s*(?:拍手|笑い声?|笑|音楽|BGM|歓声|ため息|吐息|息をのむ音?|息を呑む音?|足音|咳払い|鼻歌|せき|咳|沈黙|拍手と歓声|歌唱|音楽が流れる|泣き声|叫び声|음악|박수|웃음소리?|환호|한숨|숨소리|발소리|기침|노래|배경음악|침묵|박수와\s*환호|울음|흐느낌|비명|속삭임|音乐|音樂|掌声|掌聲|笑声|笑聲|欢呼声?|歡呼|叹气声?|嘆氣|呼吸声|脚步声|歌声|歌聲|背景音乐|哭泣|咳嗽|尖叫)\s*[）］)\]]|[♪♫♬♩]+/gi;

  const DESCRIPTIVE_SFX_BRACKET_REGEX = /\[\s*(?:sounds?\s+of|noises?\s+of|audio\s+of|suara|bunyi|efek\s+suara|terdengar(?:\s+suara)?)\s+[^\]]{1,45}\s*\]|\(\s*(?:sounds?\s+of|noises?\s+of|audio\s+of|suara|bunyi|efek\s+suara)\s+[^)]{1,45}\s*\)/gi;

  const LOWERCASE_SFX_BRACKET_REGEX = /\[\s*(?!(?:note|tip|supplement|info|update|warning|example|summary|spoiler|catatan|contoh)\b)[a-z][a-z\s,'’\-]{1,40}\s*\]/g;
  const LOWERCASE_SFX_PAREN_REGEX = /\(\s*(?:music|applause|laughter|laughs?|laughing|cheers?|cheering|singing|sighs?|sighing|gasps?|gasping|coughs?|coughing|groans?|groaning|snickers?|snickering|sniffling|silence|screams?|screaming|cries|crying|weeps?|weeping|sobs?|sobbing|whispers?|whispering|pants?|panting|giggles?|giggling|chuckles?|chuckling|sneezes?|sneezing|yawns?|yawning|snores?|snoring|hums?|humming|whistles?|whistling|claps?|clapping|boos?|booing|mumbles?|mumbling|footsteps|inaudible|indistinct|unintelligible|foreign)\s*\)/g;

  const YT_SETTINGS_BANNER_REGEX = /(?:[^\n]*?(?:click\s+for\s+settings|klik\s+untuk\s+(?:setelan|pengaturan)|設定[^\n]*クリック|설정을\s*보려면\s*클릭|点击[^\n]*设置|點擊[^\n]*設定)[^\n]*|[^\n]*auto-generated\)\s*>>[^\n]*)/gi;

  function filterAudioTags(text) {
    if (!text) return "";
    return text
      .replace(YT_SETTINGS_BANNER_REGEX, '')
      .replace(DESCRIPTIVE_SFX_BRACKET_REGEX, '')
      .replace(AUDIO_TAG_REGEX, '')
      .replace(LOWERCASE_SFX_BRACKET_REGEX, '')
      .replace(LOWERCASE_SFX_PAREN_REGEX, '')
      .replace(/[\s\u3000]{2,}/g, ' ')
      .trim();
  }

  const NO_SPACE_CJK_REGEX = /[\u3000-\u303f\u3040-\u309f\u30a0-\u30ff\uff00-\uff9f\u4e00-\u9faf\u3400-\u4dbf]/;
  const LEADING_PUNCT_REGEX = /^[.,!?;:)\]}。、！？）」』】]/;
  const CLOSING_QUOTE_ONLY_REGEX = /^["'’]+$/;
  const CONTRACTION_SUFFIX_REGEX = /^['’][a-z]{1,3}\b/i;

  function dedupeRollingPhraseOverlap(text) {
    if (!text || typeof text !== 'string') return text || '';
    if (text.includes('\n')) {
      return text
        .split(/\r?\n/)
        .map(line => dedupeRollingPhraseOverlap(line))
        .filter(Boolean)
        .join('\n');
    }
    const trimmed = text.trim();
    if (trimmed.length < 10) return trimmed;
    const cjkCount = (trimmed.match(CJK_GLOBAL_REGEX) || []).length;
    if (cjkCount >= 8) {
      const maxLen = Math.min(18, Math.floor(trimmed.length / 2));
      for (let i = 0; i <= trimmed.length - 8; i++) {
        for (let len = maxLen; len >= 4; len--) {
          if (i + len > trimmed.length) continue;
          const chunk = trimmed.slice(i, i + len);
          if ((chunk.match(CJK_GLOBAL_REGEX) || []).length < 4) continue;
          const searchStart = i + len;
          const searchEnd = Math.min(trimmed.length, searchStart + 8 + len);
          const idx = trimmed.indexOf(chunk, searchStart);
          if (idx !== -1 && idx < searchEnd) {
            return (trimmed.slice(0, idx) + trimmed.slice(idx + len)).replace(/[\s\u3000]{2,}/g, ' ').trim();
          }
        }
      }
    }
    if (trimmed.length < 18) return trimmed;
    const words = trimmed.split(/\s+/);
    if (words.length < 6) return trimmed;
    const normWord = (w) => w.toLowerCase().replace(/^[^a-z0-9'\u3040-\u9fff]+|[^a-z0-9'\u3040-\u9fff]+$/gi, '');
    const normWords = words.map(normWord);
    for (let i = 0; i < words.length - 3; i++) {
      for (let len = Math.min(8, Math.floor((words.length - i) / 2)); len >= 3; len--) {
        const jMax = Math.min(words.length - len, i + len + 4);
        for (let j = i + len; j <= jMax; j++) {
          let match = true;
          for (let k = 0; k < len; k++) {
            if (!normWords[i + k] || normWords[i + k] !== normWords[j + k]) {
              match = false;
              break;
            }
          }
          if (match) {
            const phraseLen = words.slice(i, i + len).join(' ').length;
            if (phraseLen >= 12) {
              const out = words.slice(0, j).concat(words.slice(j + len));
              return out.join(' ').replace(/\s+([,.;!?])/g, '$1').trim();
            }
          }
        }
      }
    }
    return trimmed;
  }

  function extractRollingDelta(prevText, nextText) {
    const prev = String(prevText || '').trim();
    const next = String(nextText || '').trim();
    if (!prev || !next) return next;
    if (next.startsWith(prev)) {
      const tail = next.slice(prev.length).trim();
      return tail.length >= 2 ? tail : next;
    }
    const maxChar = Math.min(prev.length, next.length, 24);
    for (let c = maxChar; c >= 4; c--) {
      const slice = next.slice(0, c);
      if (prev.endsWith(slice) && (CJK_GLOBAL_REGEX.test(slice) || slice.includes(' '))) {
        CJK_GLOBAL_REGEX.lastIndex = 0;
        const tail = next.slice(c).trim();
        return tail.length >= 2 ? tail : next;
      }
    }
    CJK_GLOBAL_REGEX.lastIndex = 0;
    const pWords = prev.split(/\s+/);
    const nWords = next.split(/\s+/);
    if (pWords.length >= 2 && nWords.length >= 2) {
      const norm = (w) => w.toLowerCase().replace(/[^a-z0-9'\u3040-\u9fff]+/gi, '');
      const maxW = Math.min(pWords.length, nWords.length, 8);
      for (let k = maxW; k >= 2; k--) {
        let ok = true;
        for (let i = 0; i < k; i++) {
          const a = norm(pWords[pWords.length - k + i]);
          const b = norm(nWords[i]);
          if (!a || a !== b) { ok = false; break; }
        }
        if (ok) {
          const tail = nWords.slice(k).join(' ').trim();
          return tail.length >= 2 ? tail : next;
        }
      }
    }
    return next;
  }

  function joinCaptionSegments(segments) {
    if (!Array.isArray(segments) || segments.length === 0) return "";
    const parts = segments.map(s => (s || "").trim()).filter(Boolean);
    if (parts.length === 0) return "";

    let result = parts[0];
    for (let i = 1; i < parts.length; i++) {
      const part = parts[i];
      const prevChar = result.slice(-1);
      const nextChar = part.slice(0, 1);

      if (
        (NO_SPACE_CJK_REGEX.test(prevChar) && NO_SPACE_CJK_REGEX.test(nextChar)) ||
        LEADING_PUNCT_REGEX.test(part) ||
        CLOSING_QUOTE_ONLY_REGEX.test(part) ||
        CONTRACTION_SUFFIX_REGEX.test(part)
      ) {
        result += part;
      } else {
        result += ' ' + part;
      }
    }
    return result;
  }

  const SAFE_SINGLE_WORDS = new Set([
    'cantata', 'overdone', 'forgoing', 'therefor', 'myspace', 'checkout', 'andover', 'backdrop', 'bandwagon',
    'blackout', 'breakout', 'carryover', 'crossover', 'handover', 'hangover', 'layover', 'makeover',
    'passover', 'pullover', 'rollover', 'stopover', 'walkover',
    'everything', 'everybody', 'everyone', 'everywhere', 'someone', 'somebody', 'something', 'somewhere',
    'anyone', 'anybody', 'anything', 'anywhere', 'nobody', 'nothing', 'nowhere', 'whatever', 'whenever',
    'wherever', 'whoever', 'however', 'forever', 'myself', 'yourself', 'himself', 'herself', 'itself',
    'ourselves', 'themselves', 'without', 'within', 'cannot', 'maybe', 'already', 'always', 'almost',
    'although', 'altogether', 'another', 'together', 'today', 'tomorrow', 'tonight', 'inside', 'outside',
    'beside', 'besides', 'behind', 'beyond', 'between', 'before', 'because', 'become', 'becomes', 'became',
    'becoming', 'understand', 'understanding', 'international', 'congratulations', 'entertainment',
    'announcement', 'unbelievable', 'unfortunately', 'performance', 'celebration', 'presentation',
    'extraordinary', 'responsibility', 'disappointed', 'automatically', 'specifically', 'immediately',
    'definitely', 'completely', 'especially', 'background', 'playthrough', 'livestream', 'screenshot',
    'multiplayer', 'singleplayer', 'soundtrack', 'masterpiece', 'experience', 'production', 'generation',
    'collection', 'information', 'environment', 'development', 'interesting', 'different', 'important',
    'available', 'community', 'adventure', 'character', 'characters', 'beautiful', 'wonderful',
    'incredible', 'challenge', 'translate', 'translation', 'subtitle', 'subtitles', 'streaming',
    'subscribe', 'indonesia', 'indonesian', 'gameplay', 'playlist', 'username', 'homepage', 'overtime',
    'headline', 'timeline', 'backpack', 'showcase', 'password', 'deadline', 'lifetime', 'outbreak',
    'upcoming', 'sidewalk', 'feedback', 'keyboard', 'notebook', 'software', 'hardware', 'download',
    'offline', 'online', 'update', 'upgrade', 'runtime', 'standby', 'crossover', 'voiceover',
    'overdrive', 'overkill', 'overlord', 'superstar', 'superhero', 'bloodline', 'storyline', 'guideline',
    'highlight', 'spotlight', 'sunlight', 'moonlight', 'midnight', 'daylight', 'starlight', 'flashback',
    'comeback', 'throwback', 'fallback', 'drawback', 'payback', 'rollback', 'callback', 'worldwide',
    'meanwhile', 'worthwhile', 'otherwise', 'likewise', 'downside', 'upside', 'handheld', 'household',
    'stronghold', 'threshold', 'milestone', 'flagship', 'friendship', 'hardship', 'leadership',
    'membership', 'ownership', 'partnership', 'relationship', 'spaceship', 'warship', 'worship',
    'workshop', 'waterfall', 'downfall', 'nightfall', 'overhaul', 'takeover', 'makeover', 'leftover',
    'turnover', 'cutscene', 'endgame', 'midgame', 'postgame', 'pregame', 'minigame', 'metagame',
    'freeplay', 'roleplay', 'autoplay', 'gunplay', 'wordplay', 'cosplay', 'display', 'replay',
    'outplay', 'downplay', 'overplay', 'playtime', 'daytime', 'nighttime', 'showtime', 'halftime',
    'fulltime', 'parttime', 'anytime', 'sometime', 'meantime', 'pastime', 'downtime', 'uptime',
    'website', 'youtube', 'battlefield', 'battleground', 'checkpoint', 'waypoint', 'viewpoint',
    'nevertheless', 'nonetheless', 'whatsoever', 'whosoever', 'hereafter', 'thereafter',
    'thereabout', 'thereabouts', 'whereabout', 'whereabouts', 'inasmuch', 'moreover',
    'thereupon', 'whereupon', 'hereupon', 'throughout', 'somewhat', 'evermore', 'overtake',
    'undertake', 'outgoing', 'whichever', 'nevermore', 'outdoors', 'forgiven', 'foremost',
    'overlook', 'overseen', 'overhear', 'overmuch', 'overcome', 'withhold', 'withstand',
    'withdraw', 'withdrawn', 'downstairs', 'downtown', 'upstairs', 'uptown', 'upfront',
    'uphold', 'upkeep', 'uplift', 'upright', 'uproar', 'uproot', 'upshot', 'upstage',
    'upstart', 'upstream', 'upswing', 'uptight', 'upturn', 'backward', 'backwards',
    'forward', 'forwards', 'outward', 'outwards', 'inward', 'inwards', 'onward', 'onwards',
    'downward', 'downwards', 'upward', 'upwards', 'sideways', 'clockwise', 'crosswise',
    'lengthwise', 'stepwise', 'afterward', 'afterwards', 'beforehand', 'alongside',
    'nevermind', 'therefore', 'furthermore', 'nowadays',
    'ohno', 'justice', 'justify', 'thanksgiving', 'theater', 'theatre', 'theory', 'therapy',
    'thermal', 'thesis', 'theorem', 'theology', 'android', 'butter', 'butler', 'button',
    'butcher', 'mystery', 'myriad', 'mythic', 'myopic', 'myrtle', 'young', 'yours',
    'somehow', 'forgive', 'forget', 'income', 'inform', 'outcome', 'outline', 'outlook',
    'output', 'overall', 'oversee', 'overrun', 'overuse', 'sometimes', 'underline',
    'upload', 'belong', 'anyway'
  ]);

  const GLUE_FUNCTION_WORDS = new Set((
    'am an as at be by do go he if im in is it me my no of oh ok on or so to up us we ' +
    'all and any are but can did for get got had has her hes him his how its ive let may not now off one our out she the too two was way who why you ' +
    'also been cant does done dont down even ever from give goes good have here into isnt just keep know like make many more most much must need next only over real really said same seem shes some such sure take than that them then they this thus very want well went were weve what when will with wont your ' +
    'about after again arent could didnt doesnt going gonna gotta hadnt hasnt havent heres might never other right should still thank thanks thats their there theres these theyve theyre thing things think those three through today under until wasnt werent where wheres which while would youre youve couldnt shouldnt wouldnt'
  ).split(' '));

  const COMMON_EN_WORDS = new Set((
    'am an as at be by do go he if im in is it me my no of oh ok on or so to up us we ' +
    'all and any are big but can day did end far few for fun get got had has her hes hey him his how its ive let lot man may new not now off old one our out own put run saw say see set she the too top try two use was way who why win yes yet you ' +
    'able also area away back best call came cant care case come cool dark dead deep does done dont door down each easy else even ever face fact fall fast feel felt find fine fire five form four free from full game gave girl give glad goes good grew grow half hand hard have head hear held hell help here hero high hold home hope hour huge idea into isnt just keep kept kill kind knew know land last late lead left less life like line list live long look lose lost love made main make many mean meet mind mine miss mode more most move much must name near need next nice nine none note once only open over pack page paid pair part pass past path pick plan play plus poor pull push quit race rain rank rare rate read real rest rich ride ring rise road rock role room rule safe said same save says seat seem seen self sell send sent shes ship shop show shut side sign size skin slow soft some song soon sort soul spot star stay step stop such sure take talk tall team tell term test text than that them then they this thus till time told tone took town tree trip true turn type unit upon used user uses very view wait wake walk wall want warm warn wash wear week well went were west weve what when whom wide wife wild will wind wing wipe wish with wont wood word work yeah year your zero zone ' +
    'about above action actions after again ahead alone along already always among another anyone anything arent around asked award awards awesome amazing bad battle became because become before began begin behind being believe better between beyond bigger black blood board body boss boy break bring bro broke build built burst called cannot catch cause chance change chat check choice choose chosen class clean clear close closer coming could couldnt course cover crazy create crowd damage death delay developer didnt doesnt doing double doubt dream drive dude ears early earth either enemy enjoy enough enter equal error event every everybody everyone exact exclusive exist extra eyes family fan fans fight final first flash floor focus folks force found frame fresh friend friends front funny future games getting given giving glass god going gonna gotta grand great green ground group guess guide guy guys hadnt happy hasnt havent heard heart heavy hello hence heres house human ideal image inner input insane issue itself jedi joined judge keeps kinds knife knock known knows large later laugh layer learn least leave level light likely limit lines links lived lives local logic looks loose lower luck lucky magic major makes making map march match maybe means meant media metal might minor minus model money month moral mouse mouth moved moves movie music named names needs never newer newly night noise nominee nominees north noted notes nothing novel offer official often older omg order other outer owner paint panel paper parts party patch pause peace people person phase phone photo piece pitch place plain plane plant plate played player players playing please point power premiere press price pride prime print prior prize proof proud prove quick quiet quite radio raise range rapid reach react ready really reason refer reveal right river robot rough round route royal rules scale scene scope score sense serve seven shade shake shall shape share sharp sheet shelf shell shift shine shirt shock shoot short shots shout shown shows shouldnt sides sight silly since skill sleep slice slide small smart smile smoke solid solve sorry sound south space spare speak speed spend spent split spoke sport squad staff stage stand start state stays steal steam steel steep stick still stock stone stood store storm story stream strip stuck studio study stuff style sugar suite super survivor sweet swing sword table taken takes taking talks taste teach teams teeth tells terms thank thanks thats theme there theres these theyre theyve thick thing things think thinking third those three threw throw tight times tired title today together tomorrow tonight topic total touch tough tower track trade trail trailer train treat trend trial tribe trick tried tries troop truck truly trust truth trying turns twice under union unity until upper upset urban usage using usual valid value video views virus visit vital voice voted votes waits walks walls wants wasnt waste watch watching water waves wears weeks weird welcome werent whats wheel where wheres which while white whole whose wider widow width wilds winds wings winner winter wires witch wives woman women woods words works working world worry worse worst worth would wouldnt wound wow write wrong wrote yards years youre youve youth'
  ).split(' '));

  const NON_COMPOUND_GLUE_PREFIXES = new Set([
    'the', 'this', 'that', 'and', 'but', 'you', 'your', 'my', 'our', 'they', 'their',
    'thank', 'thanks', 'very', 'really', 'just', 'dont', 'cant', 'wont', 'didnt', 'doesnt',
    'isnt', 'wasnt', 'werent', 'couldnt', 'shouldnt', 'wouldnt', 'youre', 'theyre',
    'weve', 'youve', 'theyve', 'heres', 'theres', 'thats', 'whats', 'wheres'
  ]);

  const EN_INFLECTION_SUFFIX_RE = /^([a-z]{3,})(ing|ings|ed|er|ers|est|ly|ment|ments|tion|tions|sion|sions|ness|able|ible|ful|less|ous|ive|ity|ies|ied|ize|ise|ized|ised|izing|ising|al|ally|ist|ism|ship|hood)$/;

  function looksLikeSingleInflectedEnglishWord(word) {
    const m = EN_INFLECTION_SUFFIX_RE.exec(word);
    if (!m) return false;
    const stem = m[1];
    if (COMMON_EN_WORDS.has(stem) || COMMON_EN_WORDS.has(stem + 'e')) return true;
    if (stem.length >= 4 && stem[stem.length - 1] === stem[stem.length - 2] && COMMON_EN_WORDS.has(stem.slice(0, -1))) {
      return true;
    }
    if (stem.endsWith('i') && COMMON_EN_WORDS.has(stem.slice(0, -1) + 'y')) return true;
    return false;
  }

  function segmentGluedEnglishToken(token) {
    const isTitleCase = /^[A-Z][a-z]{4,47}$/.test(token);
    if (!isTitleCase && !/^[a-z]{5,48}$/.test(token)) return token;
    const lower = token.toLowerCase();
    const n = lower.length;
    if (COMMON_EN_WORDS.has(lower) || SAFE_SINGLE_WORDS.has(lower) || looksLikeSingleInflectedEnglishWord(lower)) {
      return token;
    }

    const dp = new Array(n + 1).fill(null);
    dp[0] = { score: 0, matchedChars: 0, dictWords: 0, glueWords: 0, maxWord: 0, skips: 0, parts: [] };

    for (let i = 0; i < n; i++) {
      const cur = dp[i];
      if (!cur) continue;
      for (let len = 2; len <= 12 && i + len <= n; len++) {
        const sub = lower.slice(i, i + len);
        if (!COMMON_EN_WORDS.has(sub)) continue;
        const isGlue = GLUE_FUNCTION_WORDS.has(sub);
        const nextScore = cur.score + (len * len) + (len >= 3 ? 2 : 0) + (isGlue ? 2 : 0);
        const existing = dp[i + len];
        if (!existing || nextScore > existing.score) {
          dp[i + len] = {
            score: nextScore,
            matchedChars: cur.matchedChars + len,
            dictWords: cur.dictWords + 1,
            glueWords: cur.glueWords + (isGlue ? 1 : 0),
            maxWord: Math.max(cur.maxWord, len),
            skips: cur.skips,
            parts: cur.parts.concat(sub)
          };
        }
      }
      // Allow single-letter 'a' / 'i' only between real multi-char dictionary words (e.g. "whatagreatgame")
      if (n >= 9 && cur.dictWords >= 1 && cur.parts.length > 0 && cur.parts[cur.parts.length - 1].length >= 3 && (n - (i + 1)) >= 3 && (lower[i] === 'a' || lower[i] === 'i')) {
        const ch = lower[i];
        const nextScore = cur.score + 1;
        const existing = dp[i + 1];
        if (!existing || nextScore > existing.score) {
          dp[i + 1] = {
            score: nextScore,
            matchedChars: cur.matchedChars + 1,
            dictWords: cur.dictWords + 1,
            glueWords: cur.glueWords + 1,
            maxWord: cur.maxWord,
            skips: cur.skips,
            parts: cur.parts.concat(ch)
          };
        }
      }
      // Allow at most 1 short (2-4 char) unmatched prefix/suffix fragment on long tokens (>=11 chars)
      if (n >= 11 && cur.skips === 0 && (cur.parts.length === 0 || i + 4 >= n)) {
        for (let skip = 2; skip <= 4 && i + skip <= n; skip++) {
          const frag = lower.slice(i, i + skip);
          const nextScore = cur.score - (skip * 2);
          const existing = dp[i + skip];
          if (!existing || nextScore > existing.score) {
            dp[i + skip] = {
              score: nextScore,
              matchedChars: cur.matchedChars,
              dictWords: cur.dictWords,
              glueWords: cur.glueWords,
              maxWord: cur.maxWord,
              skips: cur.skips + 1,
              parts: cur.parts.concat(frag)
            };
          }
        }
      }
    }

    const best = dp[n];
    if (!best || best.parts.length < 2 || best.dictWords < 2 || best.maxWord < 3) return token;
    if (n < 11) {
      if (best.skips > 0 || best.matchedChars < n) return token;
      const safePrefixSplit = NON_COMPOUND_GLUE_PREFIXES.has(best.parts[0]) && best.parts[1] && best.parts[1].length >= 3;
      if (best.dictWords < 3 && !(n >= 8 && best.glueWords >= 2) && !safePrefixSplit) return token;
    } else {
      const minCoverage = best.dictWords >= 3 ? 0.72 : 0.78;
      if ((best.matchedChars / n) < minCoverage) return token;
      if (best.glueWords < 1 && best.dictWords < 3) return token;
    }
    const joined = best.parts.join(' ');
    return isTitleCase ? (joined[0].toUpperCase() + joined.slice(1)) : joined;
  }

  const SAFE_CAMELCASE_BRANDS = new Set([
    'youtube', 'playstation', 'tiktok', 'github', 'javascript', 'typescript',
    'mihoyo', 'hoyoverse', 'capcut', 'deepseek', 'geforce', 'whatsapp',
    'linkedin', 'soundcloud', 'wordpress', 'powershell', 'onedrive', 'airpods',
    'macbook', 'paypal', 'wechat', 'bilibili', 'fromsoftware', 'bioware',
    'powerpoint', 'dreamworks'
  ]);

  const SAFE_SHORT_GLUED_MAP = Object.freeze({
    ohmy: 'oh my', ohgod: 'oh god', ohman: 'oh man', ohboy: 'oh boy', ohyeah: 'oh yeah', ohwow: 'oh wow',
    mygod: 'my god', ohmygod: 'oh my god', mybad: 'my bad', myown: 'my own', myway: 'my way',
    inthe: 'in the', ofthe: 'of the', tothe: 'to the', onthe: 'on the',
    atthe: 'at the', forthe: 'for the', andthe: 'and the', butthe: 'but the',
    withthe: 'with the', fromthe: 'from the', bythe: 'by the', isthe: 'is the',
    wasthe: 'was the', arethe: 'are the', allthe: 'all the', thisis: 'this is',
    thatis: 'that is', whatis: 'what is', whois: 'who is', itwas: 'it was',
    thatwas: 'that was', thiswas: 'this was', whatwas: 'what was', whowas: 'who was',
    thereis: 'there is', therewas: 'there was', thereare: 'there are', hereis: 'here is', whereis: 'where is',
    weare: 'we are', youare: 'you are', theyare: 'they are', wehave: 'we have',
    youhave: 'you have', ihave: 'i have', willbe: 'will be', canbe: 'can be',
    hasbeen: 'has been', hadbeen: 'had been', ofthis: 'of this', inthis: 'in this',
    onthis: 'on this', forthis: 'for this', toyou: 'to you', foryou: 'for you',
    withyou: 'with you', thankyou: 'thank you', thankyouall: 'thank you all',
    thegame: 'the game', thisyear: 'this year', nextyear: 'next year', lastyear: 'last year',
    sogood: 'so good', sobad: 'so bad', somuch: 'so much', somany: 'so many', socool: 'so cool',
    toobad: 'too bad', toogood: 'too good', toomuch: 'too much', notbad: 'not bad', notyet: 'not yet',
    kindof: 'kind of', sortof: 'sort of', alotof: 'a lot of', outof: 'out of', allof: 'all of',
    oneof: 'one of', partof: 'part of', mostof: 'most of', someof: 'some of', noneof: 'none of', bothof: 'both of',
    aswell: 'as well', atleast: 'at least', atall: 'at all', letsgo: 'lets go', comeon: 'come on',
    holdon: 'hold on', hangon: 'hang on', iknow: 'i know', ithink: 'i think', imean: 'i mean',
    ilove: 'i love', iwant: 'i want', ineed: 'i need', ifeel: 'i feel', ihope: 'i hope', iguess: 'i guess',
    idont: 'i dont', icant: 'i cant', ican: 'i can', iwill: 'i will', ijust: 'i just',
    youknow: 'you know', wecan: 'we can', youcan: 'you can', theycan: 'they can',
    wewill: 'we will', youwill: 'you will', wejust: 'we just', youjust: 'you just',
    wewant: 'we want', youwant: 'you want', weneed: 'we need', youneed: 'you need',
    welove: 'we love', youlove: 'you love', goingto: 'going to', wantto: 'want to',
    needto: 'need to', haveto: 'have to', hadto: 'had to', usedto: 'used to', ableto: 'able to',
    letme: 'let me', tellme: 'tell me', giveme: 'give me', showme: 'show me',
    helpme: 'help me', trustme: 'trust me', watchme: 'watch me', tome: 'to me',
    forme: 'for me', withme: 'with me', forus: 'for us', withus: 'with us',
    tous: 'to us', fromus: 'from us', ofcourse: 'of course', goodluck: 'good luck',
    becauseof: 'because of', bytheway: 'by the way', noway: 'no way',
    ifwe: 'if we', ifyou: 'if you', ifit: 'if it', ifthey: 'if they',
    andwe: 'and we', andyou: 'and you', andit: 'and it', andthey: 'and they',
    andthen: 'and then', andso: 'and so', andnow: 'and now', andall: 'and all', andthis: 'and this', andthat: 'and that',
    butwe: 'but we', butyou: 'but you', butit: 'but it', butthey: 'but they',
    butnow: 'but now', butthis: 'but this', butthat: 'but that', butalso: 'but also',
    sowe: 'so we', soyou: 'so you', sothey: 'so they', sothis: 'so this', sothat: 'so that', sonow: 'so now',
    whenwe: 'when we', whenyou: 'when you', whenit: 'when it', whilewe: 'while we'
  });

  const URL_LIKE_PROTECT_REGEX = /https?:\/\/\S+|www\.\S+|\b[A-Za-z0-9-]+\.(?:com|org|net|io|gg|tv|jp|co|me|be|edu|gov)(?:\/\S*)?/gi;

  function withProtectedUrls(text, fn) {
    if (!text || (!/https?:\/\//i.test(text) && !/www\./i.test(text) && !/\.(?:com|org|net|io|gg|tv|jp|co|me|be|edu|gov)(?:\/|$|\s)/i.test(text))) {
      return fn(text);
    }
    const saved = [];
    const masked = text.replace(URL_LIKE_PROTECT_REGEX, (m) => {
      const idx = saved.length;
      saved.push(m);
      return `\uE000${idx}\uE001`;
    });
    const out = fn(masked);
    if (saved.length === 0) return out;
    return out.replace(/\uE000(\d+)\uE001/g, (_, idx) => saved[Number(idx)] || '');
  }

  function repairGluedPunctuationAndCamelCase(text) {
    return withProtectedUrls(text, (safeText) => safeText
      .replace(/([A-Za-zÀ-ÿ]{2})\.(?=[A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ]|I(?:\b|['’]))/g, '$1. ')
      .replace(/,([A-Za-zÀ-ÿ])/g, ', $1')
      .replace(/([!?])(?![A-Za-z0-9_]+=)([A-Za-zÀ-ÿ])/g, '$1 $2')
      .replace(/\b(i['’](?:m|ve|ll|d)|(?:you|we|they)['’](?:re|ve|ll|d)|(?:he|she|it|that|what|who|there|here|let)['’]s|(?:don|can|won|didn|doesn|isn|aren|wasn|weren|haven|hasn|hadn|couldn|shouldn|wouldn)['’]t)(?=[A-Za-z]{2,})/gi, '$1 ')
      .replace(/(^|[\s.,!?;:([{"'“‘\u3000-\u30ff\u4e00-\u9faf\uac00-\ud7af])([A-Za-z][a-z]{1,}[A-Z][A-Za-z]{2,44})(?=$|[\s.,!?;:)\]}"'”’\u3000-\u30ff\u4e00-\u9faf\uac00-\ud7af])/g, (full, lead, tok) => {
        if (SAFE_CAMELCASE_BRANDS.has(tok.toLowerCase())) return full;
        return lead + tok.replace(/([a-z]{2,})(?=[A-Z][a-z]{2,})/g, '$1 ');
      }));
  }

  function repairUnspacedEnglishTokens(text) {
    if (!text || typeof text !== 'string') return text || '';
    if (!/[A-Za-z][a-z]{3,}|[A-Za-zÀ-ÿ]{2}\.[A-ZÀ-ÖØ-Þ]|[,!?][A-Za-zÀ-ÿ]|['’][A-Za-z]{3,}/.test(text)) return text;
    return withProtectedUrls(text, (safeText) => {
      const prep = repairGluedPunctuationAndCamelCase(safeText);
      return prep.replace(/(^|[\s.,!?;:([{"'“‘\u3000-\u30ff\u4e00-\u9faf\uac00-\ud7af])([A-Za-z][a-z]{3,47})(?=$|[\s.,!?;:)\]}"'”’\u3000-\u30ff\u4e00-\u9faf\uac00-\ud7af])/g, (full, lead, tok) => {
        const shortSplit = SAFE_SHORT_GLUED_MAP[tok.toLowerCase()];
        if (shortSplit) {
          const cased = (tok[0] >= 'A' && tok[0] <= 'Z') ? (shortSplit[0].toUpperCase() + shortSplit.slice(1)) : shortSplit;
          return lead + cased;
        }
        if (tok.length >= 5) return lead + segmentGluedEnglishToken(tok);
        return full;
      });
    });
  }

  function cleanCaptionPunctuation(text) {
    if (!text) return "";
    const sanitized = sanitizeSpeakerMarkers(text);
    const cleanLine = (line) => repairUnspacedEnglishTokens(line)
      .replace(/[ \t\u3000]+([.,!?;:。、！？）」』】])/g, '$1')
      .replace(/[ \t\u3000]{2,}/g, ' ')
      .trim();
    if (sanitized.includes('\n')) {
      return sanitized
        .split(/\r?\n/)
        .map(cleanLine)
        .filter(Boolean)
        .join('\n');
    }
    return cleanLine(sanitized);
  }

  ITL.captionProcessor = {
    dedupeRollingPhraseOverlap,
    extractRollingDelta,
    isNewDialogueCue: isNewDialogueCue,
    chunkCaptionText: chunkCaptionText,
    estimateWordCount: estimateWordCount,
    filterAudioTags: filterAudioTags,
    sanitizeSpeakerMarkers: sanitizeSpeakerMarkers,
    joinCaptionSegments: joinCaptionSegments,
    repairUnspacedEnglishTokens: repairUnspacedEnglishTokens,
    cleanCaptionPunctuation: cleanCaptionPunctuation
  };
  
  // Export for testing
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      isNewDialogueCue,
      chunkCaptionText,
      estimateWordCount,
      filterAudioTags,
      sanitizeSpeakerMarkers,
      joinCaptionSegments,
      dedupeRollingPhraseOverlap,
      extractRollingDelta,
      repairUnspacedEnglishTokens,
      cleanCaptionPunctuation
    };
  }
})(window.ImmerseTL);
