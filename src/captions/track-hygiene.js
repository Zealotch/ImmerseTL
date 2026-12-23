(function (root) {
  'use strict';

  function normalizeBaseLang(code) {
    if (!code || typeof code !== 'string') return '';
    return code.trim().toLowerCase().split(/[-_]/)[0];
  }

  function isAsrTrack(track) {
    if (!track || typeof track !== 'object') return false;
    if (track.kind === 'asr') return true;
    if (typeof track.vssId === 'string' && track.vssId.startsWith('a.')) return true;
    return false;
  }

  function pickNativeTargetTrack(tracklist, targetLang) {
    if (!Array.isArray(tracklist) || !targetLang) return null;
    const normTarget = String(targetLang).trim().toLowerCase();
    const baseTarget = normalizeBaseLang(normTarget);
    if (!baseTarget) return null;

    let exactManual = null;
    let baseManual = null;
    let exactAsr = null;
    let baseAsr = null;

    for (let i = 0; i < tracklist.length; i++) {
      const t = tracklist[i];
      if (!t || !t.languageCode || t.translationLanguage) continue;
      const tNorm = String(t.languageCode).trim().toLowerCase();
      const tBase = normalizeBaseLang(tNorm);
      if (tBase !== baseTarget) continue;

      const isAsr = isAsrTrack(t);
      const isExact = tNorm === normTarget;
      if (!isAsr) {
        if (isExact && !exactManual) exactManual = t;
        else if (!baseManual) baseManual = t;
      } else {
        if (isExact && !exactAsr) exactAsr = t;
        else if (!baseAsr) baseAsr = t;
      }
    }

    if (baseTarget === 'zh') {
      return exactManual || exactAsr || null;
    }
    return exactManual || baseManual || exactAsr || baseAsr || null;
  }

  function rankSourceTrack(tracklist, defaultAudioLanguage, options = {}) {
    if (!Array.isArray(tracklist) || tracklist.length === 0) return null;
    const audioBase = normalizeBaseLang(defaultAudioLanguage);
    const requireTranslatable = Boolean(options && options.requireTranslatable);

    let bestTrack = null;
    let bestTier = 99;

    for (let i = 0; i < tracklist.length; i++) {
      const t = tracklist[i];
      if (!t || !t.languageCode || t.translationLanguage) continue;
      if (requireTranslatable && t.isTranslatable === false) continue;

      const isAsr = isAsrTrack(t);
      const matchesAudio = Boolean(audioBase && normalizeBaseLang(t.languageCode) === audioBase);

      let tier = 4;
      if (!isAsr && matchesAudio) tier = 1;
      else if (!isAsr) tier = 2;
      else if (isAsr && matchesAudio) tier = 3;

      if (tier < bestTier) {
        bestTier = tier;
        bestTrack = t;
        if (bestTier === 1) break;
      }
    }

    return bestTrack;
  }

  function isSameLangCode(a, b) {
    const na = String(a || '').trim().toLowerCase();
    const nb = String(b || '').trim().toLowerCase();
    if (!na || !nb) return false;
    const ba = normalizeBaseLang(na);
    const bb = normalizeBaseLang(nb);
    if (!ba || ba !== bb) return false;
    if (ba === 'zh') {
      const normZh = (x) => {
        if (x === 'zh-cn' || x === 'zh-hans') return 'zh-hans';
        if (x === 'zh-tw' || x === 'zh-hant' || x === 'zh-hk') return 'zh-hant';
        return x;
      };
      return normZh(na) === normZh(nb);
    }
    return true;
  }

  function tracksMatch(a, b) {
    if (!a || !b || !a.languageCode || !b.languageCode) return false;
    if (!isSameLangCode(a.languageCode, b.languageCode)) return false;
    if (isAsrTrack(a) !== isAsrTrack(b)) return false;
    if (a.vssId && b.vssId && a.vssId !== b.vssId) return false;
    return true;
  }

  function findMatchingTrack(tracks, refTrack) {
    if (!Array.isArray(tracks) || !refTrack || !refTrack.languageCode) return null;
    for (let i = 0; i < tracks.length; i++) {
      if (tracksMatch(tracks[i], refTrack)) return tracks[i];
    }
    for (let i = 0; i < tracks.length; i++) {
      const t = tracks[i];
      if (t && isSameLangCode(t.languageCode, refTrack.languageCode) && isAsrTrack(t) === isAsrTrack(refTrack)) {
        return t;
      }
    }
    return null;
  }

  function findPreferredLangTrack(tracks, baseLang) {
    if (!Array.isArray(tracks) || !baseLang) return null;
    const targetBase = normalizeBaseLang(baseLang);
    let manual = null;
    let asr = null;
    for (let i = 0; i < tracks.length; i++) {
      const t = tracks[i];
      if (!t || !t.languageCode || t.translationLanguage) continue;
      if (normalizeBaseLang(t.languageCode) !== targetBase) continue;
      if (!isAsrTrack(t)) {
        if (!manual) manual = t;
      } else if (!asr) {
        asr = t;
      }
    }
    return manual || asr || null;
  }

  function findManualTargetTrack(tracks, targetLang) {
    if (!Array.isArray(tracks) || !targetLang) return null;
    const normTarget = String(targetLang).trim().toLowerCase();
    const baseTarget = normalizeBaseLang(normTarget);
    if (!baseTarget) return null;
    let exact = null;
    let baseMatch = null;
    for (let i = 0; i < tracks.length; i++) {
      const t = tracks[i];
      if (!t || !t.languageCode || t.translationLanguage || isAsrTrack(t)) continue;
      const tNorm = String(t.languageCode).trim().toLowerCase();
      if (baseTarget === 'zh') {
        if (isSameLangCode(tNorm, normTarget)) return t;
        continue;
      }
      if (normalizeBaseLang(tNorm) !== baseTarget) continue;
      if (tNorm === normTarget && !exact) exact = t;
      else if (!baseMatch) baseMatch = t;
    }
    return exact || baseMatch || null;
  }

  function findBestNonTargetOriginalTrack(tracks, targetLang, defaultAudioLanguage) {
    if (!Array.isArray(tracks) || tracks.length === 0) return null;
    const normTarget = String(targetLang || '').trim().toLowerCase();
    const audioBase = normalizeBaseLang(defaultAudioLanguage);
    let bestTrack = null;
    let bestTier = 99;
    for (let i = 0; i < tracks.length; i++) {
      const t = tracks[i];
      if (!t || !t.languageCode || t.translationLanguage) continue;
      if (normTarget && isSameLangCode(t.languageCode, normTarget)) continue;
      const tBase = normalizeBaseLang(t.languageCode);
      const isAsr = isAsrTrack(t);
      const matchesAudio = Boolean(audioBase && tBase === audioBase);
      const isJaBoost = !audioBase && tBase === 'ja';
      let tier = 8;
      if (!isAsr && matchesAudio) tier = 1;
      else if (!isAsr && isJaBoost) tier = 2;
      else if (!isAsr) tier = 3;
      else if (isAsr && matchesAudio) tier = 4;
      else if (isAsr && isJaBoost) tier = 5;
      else tier = 6;
      if (tier < bestTier) {
        bestTier = tier;
        bestTrack = t;
        if (bestTier === 1) break;
      }
    }
    return bestTrack;
  }

  function resolveSmartTrack({
    captionTracks = [],
    activeTrack = null,
    targetLang = 'en',
    displayMode = 'default',
    dualRefMode = 'auto',
    defaultAudioLanguage = '',
    autoSwitchedFromTrack = null,
    userManualOverride = false
  } = {}) {
    const tracks = (Array.isArray(captionTracks) ? captionTracks : [])
      .filter((t) => t && t.languageCode && !t.translationLanguage);
    const normTarget = String(targetLang || 'en').trim().toLowerCase();
    const isDual = displayMode === 'dual';
    const wantsJaRomaji = isDual && (dualRefMode === 'romaji' || dualRefMode === 'auto' || !dualRefMode);

    const jaTrack = findPreferredLangTrack(tracks, 'ja');
    const hasJaTrack = Boolean(jaTrack);
    const romajiAvailable = hasJaTrack;

    let hasAsrEn = false;
    let hasManualEn = false;
    let hasNonEn = false;
    for (let i = 0; i < tracks.length; i++) {
      const base = normalizeBaseLang(tracks[i].languageCode);
      if (base === 'en') {
        if (isAsrTrack(tracks[i])) hasAsrEn = true;
        else hasManualEn = true;
      } else if (base) {
        hasNonEn = true;
      }
    }
    const onlyAutoEn = Boolean(tracks.length > 0 && hasAsrEn && !hasManualEn && !hasNonEn);

    const makeResult = (desiredTrack, nextAutoSwitchedFromTrack, forceNoSwitch) => {
      const needsSwitch = forceNoSwitch
        ? false
        : Boolean(
            desiredTrack && (
              !activeTrack ||
              !tracksMatch(activeTrack, desiredTrack) ||
              Boolean(activeTrack.translationLanguage)
            )
          );
      return {
        desiredTrack: desiredTrack || null,
        shouldSwitchPlayerTrack: needsSwitch,
        nextAutoSwitchedFromTrack: nextAutoSwitchedFromTrack || null,
        onlyAutoEn,
        hasJaTrack,
        romajiAvailable
      };
    };

    if (userManualOverride === true) {
      return makeResult(activeTrack, null, true);
    }

    if (tracks.length === 0) {
      return makeResult(activeTrack, autoSwitchedFromTrack || null, true);
    }

    const matchedActive = findMatchingTrack(tracks, activeTrack) || activeTrack;

    if (isDual) {
      if (wantsJaRomaji && jaTrack) {
        let nextFrom = autoSwitchedFromTrack || null;
        if (
          !nextFrom &&
          matchedActive &&
          !tracksMatch(matchedActive, jaTrack) &&
          !isAsrTrack(matchedActive) &&
          isSameLangCode(matchedActive.languageCode, normTarget)
        ) {
          nextFrom = matchedActive;
        }
        return makeResult(jaTrack, nextFrom, false);
      }
      if (activeTrack && isAsrTrack(activeTrack) && isSameLangCode(activeTrack.languageCode, normTarget)) {
        const altOriginal = findBestNonTargetOriginalTrack(tracks, normTarget, defaultAudioLanguage);
        if (altOriginal) {
          return makeResult(altOriginal, autoSwitchedFromTrack || null, false);
        }
      }
      return makeResult(matchedActive || tracks[0], autoSwitchedFromTrack || null, false);
    }

    // Display Mode = Translation Only (Normal)
    if (autoSwitchedFromTrack && !isAsrTrack(autoSwitchedFromTrack)) {
      const restored = findMatchingTrack(tracks, autoSwitchedFromTrack);
      if (restored && isSameLangCode(restored.languageCode, normTarget)) {
        return makeResult(restored, null, false);
      }
    }

    const manualTarget = findManualTargetTrack(tracks, normTarget);
    if (manualTarget) {
      return makeResult(manualTarget, null, false);
    }

    const activeIsTargetAsr = Boolean(
      activeTrack &&
      isAsrTrack(activeTrack) &&
      isSameLangCode(activeTrack.languageCode, normTarget)
    );
    if (activeIsTargetAsr || !activeTrack) {
      const nonTargetOriginal = findBestNonTargetOriginalTrack(tracks, normTarget, defaultAudioLanguage);
      if (nonTargetOriginal) {
        return makeResult(nonTargetOriginal, null, false);
      }
    }

    return makeResult(matchedActive || tracks[0], null, false);
  }

  function detectAsrLanguageMismatch({ activeTrack, defaultAudioLanguage, captionTracks } = {}) {
    const empty = { mismatch: false, activeLang: '', audioLang: '', onlyAutoEn: false, hasJaTrack: false };
    const tracks = Array.isArray(captionTracks)
      ? captionTracks.filter((t) => t && t.languageCode && !t.translationLanguage)
      : null;
    let onlyAutoEn = false;
    let hasJaTrack = false;
    if (tracks && tracks.length > 0) {
      let hasAsrEn = false;
      let hasManualEn = false;
      let hasNonEn = false;
      for (let i = 0; i < tracks.length; i++) {
        const b = normalizeBaseLang(tracks[i].languageCode);
        if (b === 'ja') hasJaTrack = true;
        if (b === 'en') {
          if (isAsrTrack(tracks[i])) hasAsrEn = true;
          else hasManualEn = true;
        } else if (b) {
          hasNonEn = true;
        }
      }
      onlyAutoEn = Boolean(hasAsrEn && !hasManualEn && !hasNonEn);
    }
    if (!activeTrack || !activeTrack.languageCode || !isAsrTrack(activeTrack)) {
      return tracks ? { mismatch: false, activeLang: '', audioLang: '', onlyAutoEn, hasJaTrack } : { mismatch: false, activeLang: '', audioLang: '' };
    }
    const audioBase = normalizeBaseLang(defaultAudioLanguage);
    const activeBase = normalizeBaseLang(activeTrack.languageCode);
    if (tracks && tracks.length > 0) {
      const hasOtherLang = tracks.some((t) => normalizeBaseLang(t.languageCode) !== activeBase);
      if (hasOtherLang) {
        return { mismatch: false, activeLang: '', audioLang: '', onlyAutoEn, hasJaTrack };
      }
      if (activeBase === 'en' && !onlyAutoEn) {
        return { mismatch: false, activeLang: '', audioLang: '', onlyAutoEn, hasJaTrack };
      }
    }
    if (!audioBase || !activeBase) {
      return tracks ? { mismatch: false, activeLang: '', audioLang: '', onlyAutoEn, hasJaTrack } : { mismatch: false, activeLang: '', audioLang: '' };
    }
    if (audioBase === activeBase) {
      return tracks ? { mismatch: false, activeLang: '', audioLang: '', onlyAutoEn, hasJaTrack } : { mismatch: false, activeLang: '', audioLang: '' };
    }
    if (tracks) {
      return { mismatch: true, activeLang: activeBase, audioLang: audioBase, onlyAutoEn, hasJaTrack };
    }
    return { mismatch: true, activeLang: activeBase, audioLang: audioBase };
  }

  const exported = {
    normalizeBaseLang,
    isAsrTrack,
    pickNativeTargetTrack,
    rankSourceTrack,
    resolveSmartTrack,
    detectAsrLanguageMismatch
  };

  if (typeof window !== 'undefined') {
    window.ImmerseTL_TrackHygiene = exported;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
