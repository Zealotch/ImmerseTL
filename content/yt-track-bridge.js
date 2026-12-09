// content/yt-track-bridge.js - MAIN-world bridge for 2-way YouTube CC track sync
(function () {
  if (window.__itlTrackBridgeLoaded) return;
  window.__itlTrackBridgeLoaded = true;

  function mapYouTubeLangCode(code) {
    if (!code) return '';
    var lc = String(code).trim();
    if (lc === 'zh-CN') return 'zh-Hans';
    if (lc === 'zh-TW') return 'zh-Hant';
    return lc;
  }

  var retryTimerId = null;

  function findActivePlayer() {
    try {
      if (typeof location !== 'undefined' && location.pathname && location.pathname.indexOf('/shorts/') === 0) {
        return document.querySelector('#shorts-player') || document.querySelector('#movie_player');
      }
    } catch (e) {}
    return document.querySelector('#movie_player') || document.querySelector('#shorts-player');
  }

  function applyTrackSync(detail, attempt) {
    try {
      var tries = attempt || 0;
      if (retryTimerId) {
        clearTimeout(retryTimerId);
        retryTimerId = null;
      }

      var mode = (detail && detail.mode) || 'original';
      var player = findActivePlayer();
      if (!player || typeof player.getOption !== 'function' || typeof player.setOption !== 'function') {
        if (tries < 2) {
          retryTimerId = setTimeout(function () { applyTrackSync(detail, tries + 1); }, 600);
        }
        return;
      }

      var track = player.getOption('captions', 'track');
      var tracklist = player.getOption('captions', 'tracklist');
      if ((!track || !track.languageCode) && (!Array.isArray(tracklist) || tracklist.length === 0)) {
        if (typeof player.loadModule === 'function') {
          try { player.loadModule('captions'); } catch (e) {}
        }
        if (tries < 2) {
          retryTimerId = setTimeout(function () { applyTrackSync(detail, tries + 1); }, 600);
        }
        return;
      }
      if ((!track || !track.languageCode) && Array.isArray(tracklist) && tracklist.length > 0) {
        track = tracklist[0];
      }
      if (!track || !track.languageCode) return;

      var baseTrack = null;
      if (Array.isArray(tracklist)) {
        for (var i = 0; i < tracklist.length; i++) {
          var t = tracklist[i];
          if (t && t.languageCode === track.languageCode && !t.translationLanguage) {
            baseTrack = t;
            break;
          }
        }
      }
      if (!baseTrack) {
        baseTrack = { languageCode: track.languageCode };
        if (track.vssId) baseTrack.vssId = track.vssId;
        if (track.kind) baseTrack.kind = track.kind;
      }

      if (mode === 'original') {
        if (track.translationLanguage) {
          player.setOption('captions', 'track', baseTrack);
        }
        return;
      }

      if (mode === 'translate') {
        var normTarget = mapYouTubeLangCode(detail && detail.targetLang);
        if (!normTarget) return;
        var normLower = normTarget.toLowerCase();
        var baseLower = normLower.split('-')[0];

        if (String(baseTrack.languageCode || '').toLowerCase().split('-')[0] === baseLower) {
          if (track.translationLanguage) {
            player.setOption('captions', 'track', baseTrack);
          }
          return;
        }

        // Already auto-translating to the requested target language
        if (track.translationLanguage && track.translationLanguage.languageCode) {
          var curTlang = String(track.translationLanguage.languageCode).toLowerCase();
          if (curTlang === normLower || curTlang.split('-')[0] === baseLower) return;
        }

        var transLangs = player.getOption('captions', 'translationLanguages');
        var matchedLang = null;
        if (Array.isArray(transLangs)) {
          for (var j = 0; j < transLangs.length; j++) {
            var item = transLangs[j];
            if (!item || !item.languageCode) continue;
            var itemLower = String(item.languageCode).toLowerCase();
            if (itemLower === normLower) {
              matchedLang = item;
              break;
            }
            if (!matchedLang && itemLower.split('-')[0] === baseLower) {
              matchedLang = item;
            }
          }
        }
        if (!matchedLang) {
          matchedLang = { languageCode: normTarget };
        }

        var nextTrack = Object.assign({}, baseTrack, { translationLanguage: matchedLang });
        player.setOption('captions', 'track', nextTrack);
      }
    } catch (e) {}
  }

  window.addEventListener('itl-set-yt-track', function (ev) {
    applyTrackSync((ev && ev.detail) || { mode: 'original' });
  });
  window.addEventListener('itl-reset-yt-track', function () {
    applyTrackSync({ mode: 'original' });
  });
})();
