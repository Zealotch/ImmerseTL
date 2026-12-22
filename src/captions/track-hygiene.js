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

  function detectAsrLanguageMismatch({ activeTrack, defaultAudioLanguage } = {}) {
    const empty = { mismatch: false, activeLang: '', audioLang: '' };
    if (!activeTrack || !activeTrack.languageCode || !isAsrTrack(activeTrack)) return empty;
    const audioBase = normalizeBaseLang(defaultAudioLanguage);
    const activeBase = normalizeBaseLang(activeTrack.languageCode);
    if (!audioBase || !activeBase) return empty;
    if (audioBase === activeBase) return empty;
    return { mismatch: true, activeLang: activeBase, audioLang: audioBase };
  }

  const exported = {
    normalizeBaseLang,
    isAsrTrack,
    pickNativeTargetTrack,
    rankSourceTrack,
    detectAsrLanguageMismatch
  };

  if (typeof window !== 'undefined') {
    window.ImmerseTL_TrackHygiene = exported;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
