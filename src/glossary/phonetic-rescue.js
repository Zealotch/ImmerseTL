(function (root) {
  'use strict';

  const MIN_PHONETIC_LEN = 6;
  const MIN_SIMILARITY = 0.82;

  function normalizeJpRomaji(str) {
    if (!str || typeof str !== 'string') return '';
    return str
      .toLowerCase()
      .replace(/[\s\-'’`.,!?;:()\[\]{}"/\\]+/g, '')
      .replace(/[ā]/g, 'a')
      .replace(/[ī]/g, 'i')
      .replace(/[ū]/g, 'u')
      .replace(/[ē]/g, 'e')
      .replace(/[ō]/g, 'o')
      .replace(/ou/g, 'o')
      .replace(/oo/g, 'o')
      .replace(/uu/g, 'u')
      .replace(/aa/g, 'a')
      .replace(/ii/g, 'i')
      .replace(/ee/g, 'e')
      .replace(/ei/g, 'e')
      .replace(/si/g, 'shi')
      .replace(/ti/g, 'chi')
      .replace(/tu/g, 'tsu')
      .replace(/hu/g, 'fu')
      .replace(/zi/g, 'ji')
      .replace(/di/g, 'ji')
      .replace(/du/g, 'zu')
      .replace(/[^a-z0-9]/g, '');
  }

  function levenshteinBounded(a, b, maxDist) {
    if (a === b) return 0;
    const lenA = a.length;
    const lenB = b.length;
    if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;

    const prev = new Int16Array(lenB + 1);
    const curr = new Int16Array(lenB + 1);
    for (let j = 0; j <= lenB; j++) prev[j] = j;

    for (let i = 1; i <= lenA; i++) {
      curr[0] = i;
      let rowMin = curr[0];
      const ca = a.charCodeAt(i - 1);
      for (let j = 1; j <= lenB; j++) {
        const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
        const del = prev[j] + 1;
        const ins = curr[j - 1] + 1;
        const sub = prev[j - 1] + cost;
        const val = del < ins ? (del < sub ? del : sub) : (ins < sub ? ins : sub);
        curr[j] = val;
        if (val < rowMin) rowMin = val;
      }
      if (rowMin > maxDist) return maxDist + 1;
      for (let j = 0; j <= lenB; j++) prev[j] = curr[j];
    }
    return prev[lenB];
  }

  function findPhoneticLoreMatches(romajiText, activePackIds, registry) {
    if (!romajiText || !Array.isArray(activePackIds) || activePackIds.length === 0 || !Array.isArray(registry)) {
      return [];
    }
    const normInput = normalizeJpRomaji(romajiText);
    if (normInput.length < MIN_PHONETIC_LEN) return [];

    const activeSet = new Set(activePackIds);
    const matches = [];
    const seenTargets = new Set();

    for (let p = 0; p < registry.length; p++) {
      const pack = registry[p];
      if (!pack || !activeSet.has(pack.id) || !Array.isArray(pack.phoneticTerms)) continue;

      for (let t = 0; t < pack.phoneticTerms.length; t++) {
        const term = pack.phoneticTerms[t];
        if (!term || !term.romaji || !term.target) continue;
        const targetKey = term.target.toLowerCase();
        if (seenTargets.has(targetKey)) continue;

        const normTerm = normalizeJpRomaji(term.romaji);
        const termLen = normTerm.length;
        if (termLen < MIN_PHONETIC_LEN) continue;

        const maxDist = termLen >= 9 ? 2 : 1;
        let bestDist = maxDist + 1;
        let bestSlice = '';

        const minWin = Math.max(MIN_PHONETIC_LEN - 1, termLen - maxDist);
        const maxWin = termLen + maxDist;

        for (let win = minWin; win <= maxWin; win++) {
          if (win > normInput.length) continue;
          for (let start = 0; start <= normInput.length - win; start++) {
            const slice = normInput.slice(start, start + win);
            const dist = levenshteinBounded(slice, normTerm, Math.min(maxDist, bestDist - 1));
            if (dist < bestDist) {
              const maxLen = win > termLen ? win : termLen;
              if ((1 - dist / maxLen) >= MIN_SIMILARITY) {
                bestDist = dist;
                bestSlice = slice;
                if (bestDist === 0) break;
              }
            }
          }
          if (bestDist === 0) break;
        }

        if (bestDist <= maxDist) {
          seenTargets.add(targetKey);
          matches.push({
            target: term.target,
            source: term.source || '',
            matchedRomaji: bestSlice,
            dist: bestDist
          });
        }
      }
    }

    return matches;
  }

  function createSessionAsrCache() {
    const map = new Map();

    function learn(misheardSource, target) {
      const src = (misheardSource || '').trim();
      const tgt = (target || '').trim();
      if (!src || !tgt || src.length < 2) return false;
      map.set(src, tgt);
      return true;
    }

    function applyPrePass(text) {
      if (!text || map.size === 0) return { text, applied: false };
      let out = text;
      let applied = false;
      for (const [src, tgt] of map.entries()) {
        if (out.includes(src)) {
          out = out.split(src).join(tgt);
          applied = true;
        }
      }
      return { text: out, applied };
    }

    function getEntries() {
      return Array.from(map.entries()).map(([source, target]) => ({ source, target }));
    }

    function clear() {
      map.clear();
    }

    function size() {
      return map.size;
    }

    return {
      learn,
      applyPrePass,
      getEntries,
      clear,
      size
    };
  }

  const exported = {
    MIN_PHONETIC_LEN,
    MIN_SIMILARITY,
    normalizeJpRomaji,
    levenshteinBounded,
    findPhoneticLoreMatches,
    createSessionAsrCache
  };

  if (typeof window !== 'undefined') {
    window.ImmerseTL_PhoneticRescue = exported;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
