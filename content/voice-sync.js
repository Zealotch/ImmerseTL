// content/voice-sync.js - Adaptive Voice Sync (Option 1: passive YouTube timedtext timing, separated per mode)

if (typeof window === 'undefined') {
  global.window = {};
}
window.ImmerseTL = window.ImmerseTL || {};

(function (ITL) {
  const MAX_CUES_PER_STORE = 6000;
  const REVEAL_TICK_MS = 120;
  const CJK_CHAR_RE = /[\u3040-\u309f\u30a0-\u30ff\uff66-\uff9f\u4e00-\u9faf\u3400-\u4dbf\uac00-\ud7af]/;
  const CJK_GLOBAL_RE = /[\u3040-\u309f\u30a0-\u30ff\uff66-\uff9f\u4e00-\u9faf\u3400-\u4dbf\uac00-\ud7af]/g;
  const CJK_PUNCT_END_RE = /[\u3040-\u309f\u30a0-\u30ff\uff66-\uff9f\u4e00-\u9faf\u3400-\u4dbf\uac00-\ud7af。、！？，；：）」』】]$/;
  const CJK_PUNCT_START_RE = /^[\u3040-\u309f\u30a0-\u30ff\uff66-\uff9f\u4e00-\u9faf\u3400-\u4dbf\uac00-\ud7af。、！？，；：（「『【]/;

  function joinFragments(a, b) {
    const left = String(a || '').trim();
    const right = String(b || '').trim();
    if (!left) return right;
    if (!right) return left;
    if (CJK_PUNCT_END_RE.test(left) || CJK_PUNCT_START_RE.test(right)) {
      return `${left}${right}`;
    }
    return `${left} ${right}`.replace(/\s{2,}/g, ' ').trim();
  }

  let originalCues = [];
  let translatedCues = [];
  let activeVideoId = '';
  let originalIsLive = false;
  let translatedIsLive = false;
  let revealTimerId = null;
  let revealToken = 0;
  let activeStitchWindow = null;

  const TERMINAL_PUNCT_RE = /[.!?。！？…]$/;
  const SPEAKER_TAG_START_RE = /^(?:【|\[|[-–—]\s+|[A-Z][a-zA-Z0-9\s]{0,16}:\s+|[^\s:：]{1,10}：)/;
  const RAW_INVISIBLE_CHEVRON_CHARS_RE = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;
  const RAW_HTML_DOUBLE_GT_RE = /(?<!&gt;)&gt;\s*&gt;(?!\s*&gt;|=)/gi;
  const RAW_LEADING_CHEVRON_RE = /^\s*(?:([-–—])\s+)?>>(?![>=])(?:\s+|(?=[\p{L}\p{N}\p{P}\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af"'“‘「『(（\[【])|\s*$)/u;
  const RAW_MID_CHEVRON_RE = /(?:(?<=[\s.?!。？！,，、;；:：…\])）】"'”’」』~～—–])|(?<=[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]))(?<!>)>>(?![>=])(?=\s|[\p{L}\p{N}\p{P}\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af"'“‘「『(（\[【]|$)/gu;
  const RAW_TRAILING_CHEVRON_RE = /(?:[\s]+|(?<=[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af.?!。？！,，、;；:：…\])）】"'”’」』~～—–]))(?<!>)>>(?![>=])\s*$/;
  const RAW_BITWISE_SPACE_SHIFT_RE = /\b([A-Za-z0-9_]{1,8})\s+>>\s+(\d+)\b(?![%％])/g;

  function stripRawLeadingChevrons(line) {
    let out = String(line || '');
    while (RAW_LEADING_CHEVRON_RE.test(out)) {
      out = out.replace(RAW_LEADING_CHEVRON_RE, (_, dash) => (dash ? `${dash} ` : '')).trimStart();
    }
    return out;
  }

  function fallbackSanitizeSpeakerMarkers(text) {
    if (!text || typeof text !== 'string') return '';
    let working = text.replace(RAW_INVISIBLE_CHEVRON_CHARS_RE, '').replace(/\u00A0/g, ' ');
    if (!working.includes('>>') && !working.includes('＞＞') && !/&gt;\s*&gt;/i.test(working)) return text;
    working = working.replace(RAW_HTML_DOUBLE_GT_RE, '>>').replace(/＞＞/g, '>>').replace(/\r\n?/g, '\n').trim();
    if (working.includes('\n')) {
      working = working.split('\n').map(stripRawLeadingChevrons).filter(Boolean).join('\n');
    } else {
      working = stripRawLeadingChevrons(working);
    }
    working = working.replace(RAW_TRAILING_CHEVRON_RE, '').trimEnd();
    if (!working) return '';
    const maskedShifts = [];
    const shiftSafe = working.replace(RAW_BITWISE_SPACE_SHIFT_RE, (m) => {
      const idx = maskedShifts.length;
      maskedShifts.push(m);
      return `\uE010${idx}\uE011`;
    });
    const restoreShifts = (str) => (maskedShifts.length === 0 ? str : str.replace(/\uE010(\d+)\uE011/g, (_, idx) => maskedShifts[Number(idx)] || ''));
    RAW_MID_CHEVRON_RE.lastIndex = 0;
    const parts = shiftSafe.split(RAW_MID_CHEVRON_RE);
    if (parts.length >= 2) {
      const segs = [];
      for (let i = 0; i < parts.length; i++) {
        let seg = stripRawLeadingChevrons(parts[i]);
        seg = restoreShifts(seg.split('\n').map(l => l.replace(/[ \t\u3000]{2,}/g, ' ').trim()).filter(Boolean).join(' ').replace(/^[-–—]\s+/, '').trim());
        if (seg) segs.push(seg);
      }
      if (segs.length >= 2) return segs.map(s => `- ${s}`).join('\n');
      return segs[0] || '';
    }
    return restoreShifts(shiftSafe).split('\n').map(l => l.replace(/[ \t\u3000]{2,}/g, ' ').trim()).filter(Boolean).join('\n');
  }

  function sanitizeCueText(text) {
    if (ITL.captionProcessor && typeof ITL.captionProcessor.sanitizeSpeakerMarkers === 'function') {
      return ITL.captionProcessor.sanitizeSpeakerMarkers(text);
    }
    return fallbackSanitizeSpeakerMarkers(text);
  }

  function hasRawSpeakerBoundary(text) {
    if (!text || typeof text !== 'string') return false;
    if (RAW_LEADING_CHEVRON_RE.test(text) || SPEAKER_TAG_START_RE.test(text)) return true;
    RAW_MID_CHEVRON_RE.lastIndex = 0;
    return RAW_MID_CHEVRON_RE.test(text);
  }

  function isDialogueBlock(str) {
    if (!str || !str.includes('\n')) return false;
    const lines = str.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    return lines.length >= 2 && lines.every(l => /^[-–—]\s+\S/.test(l));
  }

  function clearActiveStitch() {
    activeStitchWindow = null;
  }

  function clamp(val, min, max) {
    return Math.min(Math.max(val, min), max);
  }

  function normalizeForMatch(text) {
    if (!text) return '';
    return String(text)
      .toLowerCase()
      .replace(/([\u3040-\u30ff\u4e00-\u9faf\u3400-\u4dbf])\s+(?=[\u3040-\u30ff\u4e00-\u9faf\u3400-\u4dbf])/g, '$1')
      .replace(/[\s\u3000.,!?;:。、！？'"“”‘’()[\]{}\-—…♪♫]+/g, ' ')
      .trim();
  }

  function estimateUnits(text) {
    const str = String(text || '').trim();
    if (!str) return 0;
    const cjkMatches = str.match(CJK_GLOBAL_RE);
    const cjkCount = cjkMatches ? cjkMatches.length : 0;
    const nonCjk = str.replace(CJK_GLOBAL_RE, ' ').trim();
    const latinWords = nonCjk ? nonCjk.split(/\s+/).filter(Boolean).length : 0;
    return latinWords + Math.ceil(cjkCount / 2.5);
  }

  function computeFallbackReadingHoldMs(text) {
    const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
    if (commonApi && typeof commonApi.computeReadingPaceHoldMs === 'function') {
      return commonApi.computeReadingPaceHoldMs(text);
    }
    const units = estimateUnits(text);
    return clamp(units * 220, 800, 2800);
  }

  function isEnabledForMode(mode) {
    const s = ITL.settings || {};
    if (mode === 'yt-instant') {
      return s.voiceSyncYtInstant !== false;
    }
    return s.voiceSyncExtension !== false;
  }

  function getActiveVideoElement(videoOverride) {
    if (videoOverride) return videoOverride;
    try {
      if (ITL.captionSource && typeof ITL.captionSource.getActiveVideoElement === 'function') {
        const v = ITL.captionSource.getActiveVideoElement();
        if (v) return v;
      }
      if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
        const curPath = (typeof location !== 'undefined' && typeof location.pathname === 'string') ? location.pathname : '';
        const isShorts = curPath.startsWith('/shorts/');
        const candidates = [];
        if (isShorts) candidates.push(document.querySelector('ytd-reel-video-renderer[is-active] video'));
        candidates.push(document.querySelector('ytd-miniplayer[active] video'));
        candidates.push(document.querySelector('.ytp-miniplayer-active video'));
        candidates.push(document.querySelector(curPath.startsWith('/watch')
          ? '.html5-video-player.playing-mode:not(#inline-preview-player) video'
          : '.html5-video-player.playing-mode video'));
        candidates.push(document.querySelector('#movie_player video'));
        candidates.push(document.querySelector('video'));
        for (let i = 0; i < candidates.length; i++) {
          const v = candidates[i];
          if (!v || v.isConnected === false) continue;
          if (typeof v.closest === 'function' && v.closest('[hidden]')) continue;
          if (typeof v.offsetWidth === 'number' && v.offsetWidth === 0 && typeof v.offsetHeight === 'number' && v.offsetHeight === 0) continue;
          return v;
        }
      }
    } catch (e) {}
    return null;
  }

  const sessionTimingMod = (typeof window !== 'undefined' && window.ImmerseTL_SessionTiming)
    || (typeof globalThis !== 'undefined' && globalThis.ImmerseTL_SessionTiming)
    || null;
  if (!ITL.sessionTiming && sessionTimingMod && typeof sessionTimingMod.createSessionTimingController === 'function') {
    ITL.sessionTiming = sessionTimingMod.createSessionTimingController();
  }

  function getVideoPlaybackState(videoOverride) {
    const video = getActiveVideoElement(videoOverride);
    if (!video || typeof video.currentTime !== 'number' || !Number.isFinite(video.currentTime)) {
      return null;
    }
    const rateRaw = (typeof video.playbackRate === 'number' && Number.isFinite(video.playbackRate)) ? video.playbackRate : 1;
    const rate = clamp(rateRaw, 0.5, 2.5);
    const isLive = Boolean(video.readyState >= 1 && video.duration === Infinity);
    const rawTimeMs = Math.max(0, Math.round(video.currentTime * 1000));
    const adjustedTimeMs = (!isLive && ITL.sessionTiming && typeof ITL.sessionTiming.applyVodTimeMs === 'function')
      ? ITL.sessionTiming.applyVodTimeMs(rawTimeMs)
      : rawTimeMs;
    return {
      video,
      timeMs: adjustedTimeMs,
      paused: Boolean(video.paused),
      ended: Boolean(video.ended),
      rate,
      isLive
    };
  }

  function resetCues(videoId = '') {
    const nextVid = videoId ? String(videoId) : '';
    if (nextVid && activeVideoId && nextVid === activeVideoId) {
      activeStitchWindow = null;
      cancelReveal();
      return;
    }
    originalCues = [];
    translatedCues = [];
    originalIsLive = false;
    translatedIsLive = false;
    activeVideoId = nextVid;
    activeStitchWindow = null;
    if (ITL.sessionTiming && typeof ITL.sessionTiming.reset === 'function') {
      ITL.sessionTiming.reset();
    }
    cancelReveal();
  }

  function resetCuesForTrackSwitch(videoId = '') {
    originalCues = [];
    originalIsLive = false;
    activeStitchWindow = null;
    if (videoId) activeVideoId = String(videoId);
    cancelReveal();
  }

  function mergeCues(existing, incoming) {
    const map = new Map();
    for (let i = 0; i < existing.length; i++) {
      const c = existing[i];
      if (c && typeof c.s === 'number') map.set(c.s, c);
    }
    for (let i = 0; i < incoming.length; i++) {
      const raw = incoming[i];
      if (!raw || typeof raw.s !== 'number' || raw.s < 0 || !raw.t) continue;
      const d = (typeof raw.d === 'number' && raw.d > 0) ? Math.min(Math.round(raw.d), 30000) : 0;
      const w = Array.isArray(raw.w)
        ? raw.w.filter(item => item && typeof item.o === 'number' && item.o >= 0).slice(0, 48).map(item => ({
            o: Math.round(item.o),
            l: typeof item.l === 'number' && item.l > 0 ? Math.round(item.l) : 1
          }))
        : [];
      const rawStr = String(raw.t);
      const isSpeakerBoundary = Boolean(raw.sb || hasRawSpeakerBoundary(rawStr));
      const cleanText = sanitizeCueText(rawStr).slice(0, 280);
      if (!cleanText) continue;
      map.set(Math.round(raw.s), {
        s: Math.round(raw.s),
        d,
        t: cleanText,
        nt: normalizeForMatch(cleanText),
        sb: isSpeakerBoundary,
        w
      });
    }
    const merged = Array.from(map.values()).sort((a, b) => a.s - b.s);
    if (merged.length > MAX_CUES_PER_STORE) {
      return merged.slice(merged.length - MAX_CUES_PER_STORE);
    }
    return merged;
  }

  function ingestTimedtextCues(detail) {
    if (!detail || !Array.isArray(detail.cues) || detail.cues.length === 0) return false;
    const incomingVid = detail.videoId ? String(detail.videoId) : '';
    if (incomingVid && activeVideoId && incomingVid !== activeVideoId) {
      resetCues(incomingVid);
    } else if (incomingVid && !activeVideoId) {
      activeVideoId = incomingVid;
    }

    if (detail.isTranslated) {
      translatedIsLive = Boolean(detail.isLive);
      translatedCues = detail.replace ? mergeCues([], detail.cues) : mergeCues(translatedCues, detail.cues);
    } else {
      originalIsLive = Boolean(detail.isLive);
      if (detail.replace) {
        activeStitchWindow = null;
        cancelReveal();
        originalCues = mergeCues([], detail.cues);
      } else {
        originalCues = mergeCues(originalCues, detail.cues);
      }
    }
    return true;
  }

  function computeCueTextScore(cueNorm, capNorm) {
    if (!cueNorm || !capNorm) return 0;
    if (cueNorm === capNorm) return 1.0;
    if (cueNorm.includes(capNorm) || capNorm.includes(cueNorm)) {
      const ratio = Math.min(cueNorm.length, capNorm.length) / Math.max(cueNorm.length, capNorm.length);
      return 0.65 + (ratio * 0.35);
    }
    const capWords = capNorm.split(' ').filter(Boolean);
    const cueWords = cueNorm.split(' ').filter(Boolean);
    if (capWords.length >= 2 && cueWords.length >= 2) {
      const cueSet = new Set(cueWords);
      let hits = 0;
      for (let i = 0; i < capWords.length; i++) {
        if (cueSet.has(capWords[i])) hits++;
      }
      const overlap = hits / Math.min(capWords.length, cueWords.length);
      return overlap >= 0.45 ? overlap * 0.75 : 0;
    }
    return 0;
  }

  function resolveCueEndTimes(cue, mode) {
    const startMs = cue.s;
    const fallbackDur = cue.d > 0 ? cue.d : Math.max(1200, estimateUnits(cue.t) * 320);
    const endMs = startMs + fallbackDur;
    let spokenEndMs = endMs;
    if (mode !== 'yt-instant' && Array.isArray(cue.w) && cue.w.length >= 2) {
      const lastWordOffset = cue.w[cue.w.length - 1].o;
      if (typeof lastWordOffset === 'number' && lastWordOffset >= 0) {
        const wordEnd = startMs + lastWordOffset + 350;
        spokenEndMs = Math.max(startMs + 800, Math.min(endMs + 400, wordEnd));
      }
    }
    return { startMs, endMs, spokenEndMs, durationMs: Math.max(800, endMs - startMs) };
  }

  function findActiveCueWithIndex(mode, captionText, nowVideoMs) {
    const list = mode === 'yt-instant' ? translatedCues : originalCues;
    if (!Array.isArray(list) || list.length === 0) return null;
    if (typeof nowVideoMs !== 'number' || !Number.isFinite(nowVideoMs)) return null;

    const capNorm = normalizeForMatch(captionText);
    let bestCue = null;
    let bestScore = -1;

    const searchStartMs = nowVideoMs - 32000;
    let lo = 0;
    let hi = list.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (list[mid].s < searchStartMs) lo = mid + 1;
      else hi = mid;
    }

    for (let i = lo; i < list.length; i++) {
      const cue = list[i];
      const times = resolveCueEndTimes(cue, mode);
      if (nowVideoMs < times.startMs - 2500) break;
      if (nowVideoMs > times.endMs + 2000) continue;

      const cueNorm = typeof cue.nt === 'string' ? cue.nt : normalizeForMatch(cue.t);
      const textScore = capNorm ? computeCueTextScore(cueNorm, capNorm) : 0;
      const inWindow = nowVideoMs >= times.startMs - 400 && nowVideoMs <= times.endMs + 400;
      const timeBonus = inWindow ? 0.35 : 0.1;
      const distPenalty = Math.min(0.25, Math.abs(nowVideoMs - times.startMs) / 20000);
      const total = textScore + timeBonus - distPenalty;

      if (textScore === 0 && !inWindow) continue;
      if (total > bestScore) {
        bestScore = total;
        bestCue = {
          idx: i,
          cue,
          startMs: times.startMs,
          endMs: times.endMs,
          spokenEndMs: times.spokenEndMs,
          durationMs: times.durationMs,
          textScore
        };
      }
    }

    if (bestCue && capNorm && bestCue.textScore === 0 && bestCue.endMs - nowVideoMs < 0) {
      return null;
    }
    return bestCue;
  }

  function findActiveCue(mode, captionText, nowVideoMs) {
    const matched = findActiveCueWithIndex(mode, captionText, nowVideoMs);
    if (!matched) return null;
    return {
      cue: matched.cue,
      startMs: matched.startMs,
      endMs: matched.endMs,
      spokenEndMs: matched.spokenEndMs,
      durationMs: matched.durationMs,
      textScore: matched.textScore
    };
  }

  function clearActiveStitch() {
    activeStitchWindow = null;
  }

  function findSplitPoint(str, limit) {
    const len = str.length;
    const mid = Math.floor(len / 2);
    const minPos = Math.max(1, Math.floor(len * 0.25));
    const maxPos = Math.min(len - 1, Math.ceil(len * 0.78));

    let best = -1;
    let bestDist = Infinity;

    // 1. Sentence boundary near midpoint
    const sentRe = /[.!?。！？](?:\s+|$)/g;
    let m;
    while ((m = sentRe.exec(str)) !== null) {
      const pos = m.index + m[0].length;
      if (pos >= minPos && pos <= maxPos && pos <= limit + 12) {
        const d = Math.abs(pos - mid);
        if (d < bestDist) { bestDist = d; best = pos; }
      }
    }
    if (best > 0) return best;

    // 2. Clause punctuation or natural conjunction near midpoint
    const clauseRe = /(?:[,;:—、]\s*|\s+(?:and|but|because|which|while|so|that|dan|tetapi|karena|namun)\s+)/gi;
    while ((m = clauseRe.exec(str)) !== null) {
      const isPunct = /[,;:—、]/.test(m[0]);
      const pos = isPunct ? (m.index + m[0].length) : m.index;
      if (pos >= minPos && pos <= maxPos) {
        const d = Math.abs(pos - mid);
        if (d < bestDist) { bestDist = d; best = pos; }
      }
    }
    if (best > 0) return best;

    // 3. Nearest space boundary to midpoint
    let leftSpace = -1;
    let rightSpace = -1;
    for (let i = mid; i >= minPos; i--) {
      if (str[i] === ' ') { leftSpace = i; break; }
    }
    for (let i = mid; i <= maxPos; i++) {
      if (str[i] === ' ') { rightSpace = i; break; }
    }
    if (leftSpace > 0 && rightSpace > 0) {
      return (mid - leftSpace) <= (rightSpace - mid) ? leftSpace : rightSpace;
    }
    if (leftSpace > 0) return leftSpace;
    if (rightSpace > 0) return rightSpace;

    return Math.min(limit, mid > 0 ? mid : len);
  }

  function buildTimedPagesFromParts(parts, startMs, endMs, minPageMs, lineRanges = null) {
    if (parts.length === 1) {
      const page = { text: parts[0], startMs, endMs };
      if (lineRanges && lineRanges[0]) page.lineRange = lineRanges[0];
      return [page];
    }

    const totalMs = Math.max(0, endMs - startMs);
    const totalWeight = parts.reduce((sum, p) => sum + Math.max(1, p.length), 0);
    const rawDurs = parts.map((p) => (Math.max(1, p.length) / totalWeight) * totalMs);

    if (totalMs >= minPageMs * parts.length) {
      let deficit = 0;
      let surplusWeight = 0;
      for (let i = 0; i < rawDurs.length; i++) {
        if (rawDurs[i] < minPageMs) {
          deficit += (minPageMs - rawDurs[i]);
          rawDurs[i] = minPageMs;
        } else {
          surplusWeight += (rawDurs[i] - minPageMs);
        }
      }
      if (deficit > 0 && surplusWeight > 0) {
        for (let i = 0; i < rawDurs.length; i++) {
          if (rawDurs[i] > minPageMs) {
            const take = deficit * ((rawDurs[i] - minPageMs) / surplusWeight);
            rawDurs[i] -= take;
          }
        }
      }
    }

    const pages = [];
    let cursor = startMs;
    for (let i = 0; i < parts.length; i++) {
      const nextEnd = (i === parts.length - 1) ? endMs : Math.round(cursor + rawDurs[i]);
      const page = {
        text: parts[i],
        startMs: Math.round(cursor),
        endMs: Math.max(Math.round(cursor), nextEnd)
      };
      if (lineRanges && lineRanges[i]) page.lineRange = lineRanges[i];
      pages.push(page);
      cursor = pages[i].endMs;
    }
    return pages;
  }

  function splitIntoTimedPages(text, startTimeMs, endTimeMs, options = {}) {
    const clean = String(text || '').trim();
    const startMs = Number.isFinite(startTimeMs) ? startTimeMs : 0;
    const endMs = Number.isFinite(endTimeMs) ? Math.max(startMs, endTimeMs) : startMs;
    if (!clean) return [];

    const maxLatinChars = options.maxLatinChars || 88;
    const maxCjkChars = options.maxCjkChars || 38;
    const minPageMs = options.minPageMs || 900;
    const maxPages = options.maxPages || 4;
    const isDual = Boolean(options.isDual);

    if (isDialogueBlock(clean)) {
      const speakerLines = clean.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      const pageEntries = [];
      for (let idx = 0; idx < speakerLines.length; idx++) {
        const line = speakerLines[idx];
        const lineCjkCount = (line.match(CJK_GLOBAL_RE) || []).length;
        const lineIsCjk = lineCjkCount >= Math.ceil(line.length * 0.35);
        const twoLineBudget = lineIsCjk ? maxCjkChars : maxLatinChars;
        const baseOneLineBudget = Math.max(10, Math.floor(twoLineBudget / 2));
        const oneLineBudget = isDual ? Math.max(10, Math.floor(baseOneLineBudget * 0.8)) : baseOneLineBudget;
        const estLines = Math.max(1, Math.ceil(line.length / oneLineBudget));

        if (line.length > twoLineBudget) {
          const prefixMatch = line.match(/^([-–—]\s+)/);
          const dashPrefix = prefixMatch ? prefixMatch[1] : '- ';
          const body = prefixMatch ? line.slice(dashPrefix.length).trim() : line;
          const subParts = [body];
          const subBudget = Math.max(14, twoLineBudget - dashPrefix.length);
          while (subParts.length < maxPages) {
            let splitIdx = -1;
            for (let si = 0; si < subParts.length; si++) {
              if (subParts[si].length > subBudget) { splitIdx = si; break; }
            }
            if (splitIdx < 0) break;
            const target = subParts[splitIdx];
            const cut = findSplitPoint(target, subBudget);
            const a = target.slice(0, cut).trim();
            const b = target.slice(cut).trim();
            if (!a || !b) break;
            subParts.splice(splitIdx, 1, a, b);
          }
          for (let si = 0; si < subParts.length; si++) {
            const formatted = si === 0 ? `${dashPrefix}${subParts[si]}` : subParts[si];
            pageEntries.push({ text: formatted, lineCount: 2, speakers: 1, lineRange: [idx, idx] });
          }
          continue;
        }

        const prev = pageEntries.length > 0 ? pageEntries[pageEntries.length - 1] : null;
        const canPairOnTwoLines = Boolean(
          prev &&
          prev.speakers === 1 &&
          prev.lineCount === 1 &&
          estLines === 1 &&
          (!isDual || (prev.text.length + line.length) <= Math.floor(twoLineBudget * 0.8))
        );
        if (canPairOnTwoLines) {
          prev.text = `${prev.text}\n${line}`;
          prev.lineCount = 2;
          prev.speakers = 2;
          prev.lineRange = [prev.lineRange[0], idx];
        } else {
          pageEntries.push({ text: line, lineCount: estLines, speakers: 1, lineRange: [idx, idx] });
        }
      }

      if (pageEntries.length === 0) return [];
      const capped = pageEntries.slice(0, Math.max(maxPages, speakerLines.length));
      return buildTimedPagesFromParts(
        capped.map(e => e.text),
        startMs,
        endMs,
        minPageMs,
        capped.map(e => e.lineRange)
      );
    }

    const cjkCount = (clean.match(CJK_GLOBAL_RE) || []).length;
    const isCjkDominant = cjkCount >= Math.ceil(clean.length * 0.35);
    const limit = isCjkDominant ? maxCjkChars : maxLatinChars;
    const hasMultiSentence = /[.!?。！？]\s+\S/.test(clean);

    if (clean.length <= limit && !hasMultiSentence) {
      return [{ text: clean, startMs, endMs }];
    }

    const parts = [clean];
    while (parts.length < maxPages) {
      let splitIdx = -1;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const multi = /[.!?。！？]\s+\S/.test(p);
        if (p.length > limit || multi) {
          splitIdx = i;
          break;
        }
      }
      if (splitIdx < 0) break;

      const target = parts[splitIdx];
      const cut = findSplitPoint(target, limit);
      const a = target.slice(0, cut).trim();
      const b = target.slice(cut).trim();
      if (!a || !b) break;
      parts.splice(splitIdx, 1, a, b);
    }

    return buildTimedPagesFromParts(parts, startMs, endMs, minPageMs);
  }

  function resolveStitchedVodCue({ mode = 'extension', captionText = '', isLive = false, isDual = false, video = null } = {}) {
    if (mode !== 'extension' || isLive === true || originalIsLive === true || originalCues.length < 2) {
      return null;
    }
    const quality = (ITL.settings && ITL.settings.translationQuality) || 'accurate';
    if (quality === 'fast') return null;

    const playback = getVideoPlaybackState(video);
    if (!playback || playback.isLive) return null;

    const matched = findActiveCueWithIndex('extension', captionText, playback.timeMs);
    if (!matched || matched.textScore < 0.65) return null;

    const idx = matched.idx;
    if (activeStitchWindow && activeStitchWindow.videoId === activeVideoId && idx >= activeStitchWindow.startIdx && idx <= activeStitchWindow.endIdx) {
      return {
        ...activeStitchWindow,
        cueCount: (activeStitchWindow.endIdx - activeStitchWindow.startIdx + 1),
        isContinuation: idx > activeStitchWindow.startIdx
      };
    }

    const firstText = String(originalCues[idx].t || '').trim();
    if (!firstText || firstText.includes('\n') || TERMINAL_PUNCT_RE.test(firstText)) return null;

    const isBalanced = quality === 'balanced';
    const maxCues = isBalanced ? 2 : (isDual ? 2 : 3);
    const maxLatinChars = isBalanced ? (isDual ? 105 : 135) : (isDual ? 125 : 175);
    const maxCjkChars = isBalanced ? (isDual ? 36 : 48) : (isDual ? 42 : 60);
    const maxDurationMs = isBalanced ? 5000 : 6500;
    const maxGapMs = 650;

    const firstTimes = resolveCueEndTimes(originalCues[idx], 'extension');
    let accText = firstText;
    let endIdx = idx;
    let lastTimes = firstTimes;
    const cueTexts = [firstText];

    const lastCandidate = Math.min(originalCues.length - 1, idx + maxCues - 1);
    for (let nextIdx = idx + 1; nextIdx <= lastCandidate; nextIdx++) {
      const prevCue = originalCues[nextIdx - 1];
      const nextCue = originalCues[nextIdx];
      const prevEndMs = resolveCueEndTimes(prevCue, 'extension').endMs;
      if ((nextCue.s - prevEndMs) > maxGapMs || nextCue.s < prevEndMs - 500) break;

      const nextText = String(nextCue.t || '').trim();
      if (!nextText || nextCue.sb === true || nextText.includes('\n') || SPEAKER_TAG_START_RE.test(nextText)) break;

      const joined = joinFragments(accText, nextText);
      const nextTimes = resolveCueEndTimes(nextCue, 'extension');
      const cjkCount = (joined.match(CJK_GLOBAL_RE) || []).length;
      const isCjkDominant = cjkCount >= Math.ceil(joined.length * 0.35);
      if ((isCjkDominant ? joined.length > maxCjkChars : joined.length > maxLatinChars) || (nextTimes.endMs - firstTimes.startMs) > maxDurationMs) {
        break;
      }

      accText = joined;
      endIdx = nextIdx;
      lastTimes = nextTimes;
      cueTexts.push(nextText);
      if (TERMINAL_PUNCT_RE.test(nextText)) break;
    }

    if (endIdx === idx) return null;

    activeStitchWindow = {
      stitchId: `${activeVideoId || 'vod'}:${idx}-${endIdx}`,
      videoId: activeVideoId,
      startIdx: idx,
      endIdx,
      startMs: firstTimes.startMs,
      endMs: lastTimes.endMs,
      spokenEndMs: lastTimes.spokenEndMs,
      stitchedText: accText,
      stitchedNorm: normalizeForMatch(accText),
      cueTexts,
      cueNorms: cueTexts.map(normalizeForMatch)
    };

    return {
      ...activeStitchWindow,
      cueCount: endIdx - idx + 1,
      isContinuation: false
    };
  }

  function getActiveStitchTiming(mode, text, nowVideoMs) {
    if (mode !== 'extension' || !activeStitchWindow || activeStitchWindow.videoId !== activeVideoId) {
      return null;
    }
    if (typeof nowVideoMs !== 'number' || !Number.isFinite(nowVideoMs)) return null;
    if (nowVideoMs < activeStitchWindow.startMs - 500 || nowVideoMs > activeStitchWindow.endMs + 500) {
      return null;
    }
    if (!text) return activeStitchWindow;
    const norm = normalizeForMatch(text);
    if (!norm) return null;
    if (computeCueTextScore(activeStitchWindow.stitchedNorm, norm) >= 0.65) {
      return activeStitchWindow;
    }
    for (let i = 0; i < activeStitchWindow.cueNorms.length; i++) {
      if (computeCueTextScore(activeStitchWindow.cueNorms[i], norm) >= 0.65) {
        return activeStitchWindow;
      }
    }
    return null;
  }

  function splitByBalancedUnits(text, targetParts) {
    const trimmed = String(text || '').trim();
    if (!trimmed || targetParts < 2) return [trimmed];
    const hasSpaces = /\s/.test(trimmed);
    const hasCjk = CJK_CHAR_RE.test(trimmed);
    if (!hasSpaces && hasCjk) {
      const chars = Array.from(trimmed);
      if (chars.length < 18) return [trimmed];
      const step = Math.ceil(chars.length / targetParts);
      const out = [];
      for (let i = 0; i < chars.length; i += step) {
        const piece = chars.slice(i, i + step).join('').trim();
        if (piece) out.push(piece);
      }
      return out.length >= 2 ? out : [trimmed];
    }
    const words = trimmed.split(/\s+/).filter(Boolean);
    if (words.length < 10) return [trimmed];
    const perPart = Math.ceil(words.length / targetParts);
    const out = [];
    for (let i = 0; i < words.length; i += perPart) {
      const piece = words.slice(i, i + perPart).join(' ').trim();
      if (piece) out.push(piece);
    }
    return out.length >= 2 ? out : [trimmed];
  }

  function splitIntoReadableSegments(text, maxSegments = 3) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return [];
    const safeMax = clamp(maxSegments, 2, 4);

    // 1. Prefer natural sentence breaks (allow optional space after CJK terminators)
    const sentences = trimmed.split(/(?<=[.!?])\s+|(?<=[。！？])\s*/).map(s => s.trim()).filter(Boolean);
    let parts = sentences.length >= 2 ? sentences : null;

    // 2. Otherwise split at clause punctuation
    if (!parts) {
      const clauses = trimmed.split(/(?<=[,;:、，；—])\s+|(?<=[、，；])/).map(s => s.trim()).filter(Boolean);
      if (clauses.length >= 2) parts = clauses;
    }

    // 3. Otherwise balanced word/character chunks
    if (!parts) {
      const units = estimateUnits(trimmed);
      const desired = units >= 20 ? Math.min(safeMax, 3) : 2;
      parts = splitByBalancedUnits(trimmed, desired);
    }

    // Merge tiny leading/trailing fragments so each chunk feels comfortable to read
    const merged = [];
    for (let i = 0; i < parts.length; i++) {
      const cur = parts[i];
      if (merged.length > 0 && estimateUnits(merged[merged.length - 1]) < 4) {
        merged[merged.length - 1] = joinFragments(merged[merged.length - 1], cur);
      } else {
        merged.push(cur);
      }
    }
    if (merged.length >= 2 && estimateUnits(merged[merged.length - 1]) < 4) {
      const last = merged.pop();
      merged[merged.length - 1] = joinFragments(merged[merged.length - 1], last);
    }

    // Cap to safeMax by folding trailing parts together
    while (merged.length > safeMax) {
      const last = merged.pop();
      merged[merged.length - 1] = joinFragments(merged[merged.length - 1], last);
    }
    return merged;
  }

  function computeReadingTimeHoldMs(text) {
    const clean = String(text || '').trim();
    if (!clean) return 1500;
    const cjkCount = (clean.match(CJK_GLOBAL_RE) || []).length;
    const isCjkDominant = cjkCount >= Math.ceil(clean.length * 0.35);
    const ms = isCjkDominant
      ? (1100 + clean.length * 130)
      : (1100 + clean.length * 55);
    return clamp(Math.round(ms), 1500, 6000);
  }

  function computeSpilloverCapMs(text, elapsedMs = 0) {
    const neededMs = computeReadingTimeHoldMs(text);
    const maxSpillover = Math.min(1000, Math.round(neededMs * 0.25));
    const safeElapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
    return clamp(Math.round(maxSpillover - safeElapsed), 0, 1000);
  }

  function computeAdaptiveHoldMs({ mode = 'extension', text = '', baseGraceMs = 500, minHoldTime = 'auto', isLive = false, playbackRate = 1, video = null } = {}) {
    if (!isEnabledForMode(mode)) return baseGraceMs;
    const isHoldOff = minHoldTime === 'off';
    const rate = clamp(Number(playbackRate) || 1, 0.5, 2.5);
    const words = estimateUnits(text);
    const readingPaceMs = computeReadingTimeHoldMs(text);
    const modeIsLive = Boolean(isLive || (mode === 'yt-instant' ? translatedIsLive : originalIsLive));

    if (mode === 'yt-instant') {
      if (!modeIsLive) {
        const playback = getVideoPlaybackState(video);
        const matched = playback ? findActiveCue('yt-instant', text, playback.timeMs) : null;
        if (matched && playback && !playback.paused && !playback.ended) {
          const remainingCueMs = Math.max(0, (matched.endMs - playback.timeMs) / playback.rate);
          if (isHoldOff) {
            return remainingCueMs > 0
              ? Math.max(baseGraceMs, Math.min(4200, Math.round(remainingCueMs + baseGraceMs)))
              : baseGraceMs;
          }
          const gentleTailMs = clamp(320 + words * 22, 350, 850) / playback.rate;
          const readingFloorMs = Math.min(5500, readingPaceMs / playback.rate);
          return Math.max(baseGraceMs, Math.min(6000, Math.round(Math.max(remainingCueMs + gentleTailMs, readingFloorMs))));
        }
      }
      if (isHoldOff) return baseGraceMs;
      const fallbackYt = Math.round(Math.max(modeIsLive ? 1350 : 1000, readingPaceMs * 0.9) / rate);
      return Math.max(baseGraceMs, Math.min(5500, fallbackYt));
    }

    // TL Extension mode (word-level spoken end + adaptive reading tail)
    if (!modeIsLive) {
      const playback = getVideoPlaybackState(video);
      const stitchTiming = playback ? getActiveStitchTiming('extension', text, playback.timeMs) : null;
      const matched = stitchTiming || (playback ? findActiveCue('extension', text, playback.timeMs) : null);
      if (matched && playback && !playback.paused && !playback.ended) {
        const remainingVoiceMs = Math.max(0, (matched.spokenEndMs - playback.timeMs) / playback.rate);
        if (isHoldOff) {
          return remainingVoiceMs > 0
            ? Math.max(baseGraceMs, Math.min(4800, Math.round(remainingVoiceMs + baseGraceMs)))
            : baseGraceMs;
        }
        const adaptiveTailMs = clamp(380 + words * 28, 420, 1050) / playback.rate;
        const readingFloorMs = clamp(readingPaceMs, 1500, 6000) / playback.rate;
        return Math.max(baseGraceMs, Math.min(6000, Math.round(Math.max(remainingVoiceMs + adaptiveTailMs, readingFloorMs))));
      }
    }
    if (isHoldOff) return baseGraceMs;
    const fallbackExt = Math.round((readingPaceMs * (modeIsLive ? 1.0 : 0.95)) / rate);
    return Math.max(baseGraceMs, Math.min(6000, fallbackExt));
  }

  function getRemainingVoiceMs(mode = 'extension', text = '', videoOverride = null) {
    if (!isEnabledForMode(mode)) return 0;
    const modeIsLive = mode === 'yt-instant' ? translatedIsLive : originalIsLive;
    if (modeIsLive) return 0;
    const playback = getVideoPlaybackState(videoOverride);
    if (!playback || playback.isLive || playback.paused || playback.ended) return 0;
    const stitchTiming = getActiveStitchTiming(mode, text, playback.timeMs);
    const matched = stitchTiming || findActiveCue(mode, text, playback.timeMs);
    if (!matched) return 0;
    const targetEnd = mode === 'yt-instant' ? matched.endMs : matched.spokenEndMs;
    const rem = Math.round((targetEnd - playback.timeMs) / playback.rate);
    return rem > 250 ? rem : 0;
  }

  function createVoiceSyncPlan({ mode = 'extension', rawText = '', displayText = '', isLive = false, isDual = false, video = null } = {}) {
    if (!isEnabledForMode(mode)) return null;
    const s = ITL.settings || {};
    if (s.typewriterEffect === true || s.animationLevel === 'typewriter') return null;

    const modeIsLive = Boolean(isLive || (mode === 'yt-instant' ? translatedIsLive : originalIsLive));
    if (modeIsLive) return null;

    const text = String(displayText || '').trim();
    if (!text) return null;
    const dialogueBlock = isDialogueBlock(text);
    const minUnits = mode === 'yt-instant' ? 13 : 11;
    if (!dialogueBlock && estimateUnits(text) < minUnits) return null;

    const playback = getVideoPlaybackState(video);
    if (!playback || playback.isLive) return null;

    const stitchTiming = getActiveStitchTiming(mode, rawText || text, playback.timeMs);
    const matched = stitchTiming || findActiveCue(mode, rawText || text, playback.timeMs);
    if (!matched) return null;

    const targetEndMs = mode === 'yt-instant' ? matched.endMs : matched.spokenEndMs;
    const remainingMs = targetEndMs - playback.timeMs;

    if (dialogueBlock) {
      const pages = splitIntoTimedPages(text, playback.timeMs, targetEndMs, {
        maxLatinChars: 88,
        maxCjkChars: 38,
        minPageMs: 900,
        isDual
      });
      if (pages.length >= 2 && remainingMs >= 1200) {
        const hasWordOffsetsForPaged = !stitchTiming && mode === 'extension' && matched.cue && Array.isArray(matched.cue.w) && matched.cue.w.length >= 4;
        return {
          mode,
          startVideoMs: playback.timeMs,
          endVideoMs: targetEndMs,
          fullText: text,
          usedWordOffsets: hasWordOffsetsForPaged,
          isPaged: true,
          steps: pages.map((p) => ({ text: p.text, targetVideoMs: p.startMs, endVideoMs: p.endMs, lineRange: p.lineRange }))
        };
      }
      return null;
    }

    // Non-cumulative Smart Paged Chunking for long 2-3 line blocks
    const cjkCount = (text.match(CJK_GLOBAL_RE) || []).length;
    const isCjkDominant = cjkCount >= Math.ceil(text.length * 0.35);
    const isLongBlock = isCjkDominant ? text.length > 40 : (text.length > 92 || /[.!?。！？]\s+\S/.test(text));
    if (isLongBlock && remainingMs >= 1600) {
      const pages = splitIntoTimedPages(text, playback.timeMs, targetEndMs, {
        maxLatinChars: 88,
        maxCjkChars: 38,
        minPageMs: 900,
        isDual
      });
      if (pages.length >= 2) {
        const hasWordOffsetsForPaged = !stitchTiming && mode === 'extension' && matched.cue && Array.isArray(matched.cue.w) && matched.cue.w.length >= 4;
        return {
          mode,
          startVideoMs: playback.timeMs,
          endVideoMs: targetEndMs,
          fullText: text,
          usedWordOffsets: hasWordOffsetsForPaged,
          isPaged: true,
          steps: pages.map((p) => ({ text: p.text, targetVideoMs: p.startMs, endVideoMs: p.endMs, lineRange: p.lineRange }))
        };
      }
    }

    const minRemainingMs = mode === 'yt-instant' ? 2400 : 2000;
    if (remainingMs < minRemainingMs) return null;

    const segments = splitIntoReadableSegments(text, 3);
    if (segments.length < 2) return null;

    const totalLen = Math.max(1, text.length);
    const hasWordOffsets = !stitchTiming && mode === 'extension' && matched.cue && Array.isArray(matched.cue.w) && matched.cue.w.length >= 4;

    const steps = [];
    let cumulativeText = '';
    let prevTargetMs = playback.timeMs;

    for (let i = 0; i < segments.length; i++) {
      cumulativeText = i === 0 ? segments[0] : joinFragments(cumulativeText, segments[i]);
      if (i === segments.length - 1) {
        cumulativeText = text;
      }
      if (i === 0) {
        steps.push({ text: cumulativeText, targetVideoMs: playback.timeMs });
        continue;
      }

      const ratio = clamp(cumulativeText.length / totalLen, 0.25, 0.92);
      let targetMs;
      if (hasWordOffsets) {
        const wList = matched.cue.w;
        const wIdx = clamp(Math.floor(ratio * (wList.length - 1)), 1, wList.length - 1);
        targetMs = matched.startMs + wList[wIdx].o - 120;
      } else {
        const spanFactor = mode === 'yt-instant' ? 0.75 : 0.78;
        const leadIn = mode === 'yt-instant' ? 150 : 120;
        targetMs = playback.timeMs + Math.round(remainingMs * spanFactor * ratio) - leadIn;
      }
      const remainingSteps = segments.length - 1 - i;
      const availableSpan = Math.max(0, (targetEndMs - 300) - prevTargetMs);
      const minGap = remainingSteps > 0 ? Math.min(350, Math.floor(availableSpan / (remainingSteps + 1))) : Math.min(350, availableSpan);
      const minStepMs = prevTargetMs + Math.max(120, minGap);
      const maxStepMs = Math.max(minStepMs, (targetEndMs - 300) - (remainingSteps * Math.max(120, minGap)));
      targetMs = clamp(Math.round(targetMs), minStepMs, maxStepMs);
      prevTargetMs = targetMs;
      steps.push({ text: cumulativeText, targetVideoMs: targetMs });
    }

    return {
      mode,
      startVideoMs: playback.timeMs,
      endVideoMs: targetEndMs,
      fullText: text,
      usedWordOffsets: hasWordOffsets,
      steps
    };
  }

  function cancelReveal() {
    revealToken++;
    if (revealTimerId) {
      clearInterval(revealTimerId);
      revealTimerId = null;
    }
  }

  function startReveal({ plan, video = null, onStep = null, onComplete = null } = {}) {
    cancelReveal();
    if (!plan || !Array.isArray(plan.steps) || plan.steps.length < 2 || typeof onStep !== 'function') {
      return false;
    }
    const token = revealToken;
    let currentStepIdx = 0;

    const localTimerId = setInterval(() => {
      if (token !== revealToken) {
        clearInterval(localTimerId);
        return;
      }
      const activeVid = getActiveVideoElement(video);
      if (!activeVid || activeVid.isConnected === false) {
        cancelReveal();
        return;
      }
      if (activeVid.paused) return;
      const nowVideoMs = (typeof activeVid.currentTime === 'number' && Number.isFinite(activeVid.currentTime))
        ? Math.round(activeVid.currentTime * 1000)
        : 0;
      if (activeVid.ended) {
        const lastStep = plan.steps[plan.steps.length - 1];
        cancelReveal();
        try {
          if (currentStepIdx < plan.steps.length - 1 && lastStep) {
            onStep(lastStep.text, plan.steps.length - 1, true);
          }
          if (typeof onComplete === 'function') onComplete();
        } catch (e) {}
        return;
      }
      if (nowVideoMs < plan.startVideoMs - 800) {
        cancelReveal();
        return;
      }

      let nextIdx = currentStepIdx;
      while (nextIdx + 1 < plan.steps.length && plan.steps[nextIdx + 1].targetVideoMs <= nowVideoMs) {
        nextIdx++;
      }
      if (nextIdx > currentStepIdx) {
        currentStepIdx = nextIdx;
        const isLast = currentStepIdx >= plan.steps.length - 1;
        const stepText = plan.steps[currentStepIdx].text;
        if (isLast) {
          cancelReveal();
        }
        try {
          onStep(stepText, currentStepIdx, isLast);
          if (isLast && typeof onComplete === 'function') onComplete();
        } catch (e) {}
      }
    }, REVEAL_TICK_MS);
    revealTimerId = localTimerId;
    if (revealTimerId && typeof revealTimerId.unref === 'function') {
      revealTimerId.unref();
    }
    return true;
  }

  function cleanup() {
    resetCues('');
  }

  function parseBridgeDetail(raw) {
    if (typeof raw === 'string') {
      try { return JSON.parse(raw); } catch (e) { return null; }
    }
    return (raw && typeof raw === 'object') ? raw : null;
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('itl-yt-timedtext-cues', (ev) => {
      const detail = parseBridgeDetail(ev && ev.detail);
      if (detail) {
        ingestTimedtextCues(detail);
        if (detail.replace && !detail.isTranslated && ITL.overlay && typeof ITL.overlay.renderCurrentVodCue === 'function') {
          ITL.overlay.renderCurrentVodCue();
        }
      }
    });
    window.addEventListener('itl-yt-timedtext-reset', (ev) => {
      const detail = parseBridgeDetail(ev && ev.detail);
      resetCues((detail && detail.videoId) || '');
    });
  }

  function getCueAtCurrentTime(mode = 'extension', video = null) {
    const list = mode === 'yt-instant' ? translatedCues : originalCues;
    if (!Array.isArray(list) || list.length === 0) return null;
    const playback = getVideoPlaybackState(video);
    if (!playback || typeof playback.timeMs !== 'number' || !Number.isFinite(playback.timeMs)) return null;
    const nowMs = playback.timeMs;
    const searchStartMs = nowMs - 32000;
    let lo = 0;
    let hi = list.length - 1;
    let startIdx = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid].s < searchStartMs) {
        lo = mid + 1;
      } else {
        startIdx = mid;
        hi = mid - 1;
      }
    }
    let best = null;
    for (let i = startIdx; i < list.length; i++) {
      const cue = list[i];
      if (!cue || !cue.t) continue;
      if (cue.s > nowMs + 600) break;
      const times = resolveCueEndTimes(cue, mode);
      if (nowMs >= cue.s - 300 && nowMs <= times.endMs + 400) {
        best = cue;
      }
    }
    return best;
  }

  function getUpcomingVodCues(maxCount = 15, nowVideoMs = null) {
    if (originalIsLive || originalCues.length === 0) return [];
    const limit = Math.min(Math.max(Number(maxCount) || 15, 1), 15);
    const refMs = (typeof nowVideoMs === 'number' && !Number.isNaN(nowVideoMs)) ? nowVideoMs : 0;
    let startIdx = 0;
    let lo = 0;
    let hi = originalCues.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (originalCues[mid].s < refMs - 500) {
        lo = mid + 1;
      } else {
        startIdx = mid;
        hi = mid - 1;
      }
    }
    const out = [];
    for (let i = startIdx; i < originalCues.length && out.length < limit; i++) {
      const c = originalCues[i];
      if (!c || !c.t) continue;
      out.push({ segmentKey: `${activeVideoId || 'vod'}:${c.s}`, text: c.t, startMs: c.s });
    }
    return out;
  }

  function hasHealthyVodCues(videoId) {
    return Boolean(
      !originalIsLive &&
      originalCues.length >= 2 &&
      (!videoId || !activeVideoId || String(videoId) === activeVideoId)
    );
  }

  function createPostTranslationPagePlan(displayText, options = {}) {
    const clean = String(displayText || '').trim();
    if (!clean) return null;
    const dialogueBlock = isDialogueBlock(clean);
    const cjkCount = (clean.match(CJK_GLOBAL_RE) || []).length;
    const isCjkDominant = cjkCount >= Math.ceil(clean.length * 0.35);
    const isLongBlock = dialogueBlock || (isCjkDominant
      ? clean.length > 40
      : (clean.length > 90 || /[.!?。！？]\s+\S/.test(clean)));
    if (!isLongBlock) return null;
    const totalDurationMs = clamp(computeReadingTimeHoldMs(clean), 2400, 5600);
    const pages = splitIntoTimedPages(clean, 0, totalDurationMs, {
      maxLatinChars: options.maxLatinChars || 88,
      maxCjkChars: options.maxCjkChars || 38,
      minPageMs: options.minPageMs || 1100,
      maxPages: options.maxPages || (dialogueBlock ? 4 : 3),
      isDual: Boolean(options.isDual)
    });
    if (!Array.isArray(pages) || pages.length < 2) return null;
    return {
      isPaged: true,
      isWallClock: true,
      fullText: clean,
      steps: pages.map((p) => ({ text: p.text, startMs: p.startMs, endMs: p.endMs, lineRange: p.lineRange }))
    };
  }

  ITL.voiceSync = {
    isEnabledForMode,
    ingestTimedtextCues,
    resetCues,
    resetCuesForTrackSwitch,
    getCueAtCurrentTime,
    hasHealthyVodCues,
    findActiveCue,
    resolveStitchedVodCue,
    splitIntoTimedPages,
    createPostTranslationPagePlan,
    clearActiveStitch,
    getUpcomingVodCues,
    splitIntoReadableSegments,
    computeReadingTimeHoldMs,
    computeSpilloverCapMs,
    computeAdaptiveHoldMs,
    getRemainingVoiceMs,
    createVoiceSyncPlan,
    startReveal,
    cancelReveal,
    cleanup,
    getCueCounts: () => ({ original: originalCues.length, translated: translatedCues.length })
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ITL.voiceSync;
  }
})(window.ImmerseTL);
