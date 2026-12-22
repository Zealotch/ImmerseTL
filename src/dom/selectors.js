(function (root) {
  'use strict';

  const YOUTUBE_SELECTORS = Object.freeze({
    player: Object.freeze(['#movie_player', '.html5-video-player:not(#inline-preview-player)', '#shorts-player']),
    captionContainer: Object.freeze(['.ytp-caption-window-container', '.caption-window']),
    captionSegment: Object.freeze(['.ytp-caption-segment', '.captions-text span']),
    activeVideo: Object.freeze([
      'ytd-reel-video-renderer[is-active] video',
      'ytd-miniplayer[active] video',
      '.html5-video-player.playing-mode:not(#inline-preview-player) video',
      '#movie_player video',
      'video.html5-main-video',
      'video'
    ])
  });

  function getDoc(rootDoc) {
    if (rootDoc && typeof rootDoc.querySelector === 'function') return rootDoc;
    return (typeof document !== 'undefined' && typeof document.querySelector === 'function') ? document : null;
  }

  function queryFirst(key, rootDoc) {
    const doc = getDoc(rootDoc);
    const list = YOUTUBE_SELECTORS[key];
    if (!doc || !Array.isArray(list)) return null;
    for (let i = 0; i < list.length; i++) {
      try {
        const el = doc.querySelector(list[i]);
        if (el) return el;
      } catch (e) {}
    }
    return null;
  }

  function queryAll(key, rootDoc) {
    const doc = getDoc(rootDoc);
    const list = YOUTUBE_SELECTORS[key];
    if (!doc || typeof doc.querySelectorAll !== 'function' || !Array.isArray(list)) return [];
    for (let i = 0; i < list.length; i++) {
      try {
        const nodes = doc.querySelectorAll(list[i]);
        if (nodes && nodes.length > 0) return Array.from(nodes);
      } catch (e) {}
    }
    return [];
  }

  const exported = {
    YOUTUBE_SELECTORS,
    queryFirst,
    queryAll
  };

  if (typeof window !== 'undefined') {
    window.ImmerseTL_Selectors = exported;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
