// content/history.js - Interactive timestamped subtitle transcript history, search & multi-format export

if (typeof window === 'undefined') {
  global.window = {};
}
window.ImmerseTL = window.ImmerseTL || {};

(function (ITL) {
  let subtitleHistory = [];
  const MAX_HISTORY = 5000;
  const DEFAULT_RENDER_WINDOW = 60;
  let historyRenderWindow = DEFAULT_RENDER_WINDOW;
  let historyOverlay = null;
  let historyContent = null;
  let searchInputEl = null;
  let searchClearBtnEl = null;
  let exportMenuEl = null;
  let latestBtnEl = null;
  let isHistoryMinimized = false;
  let searchQuery = '';
  let historyEntrySeq = 0;

  const ACCENT_PALETTE = {
    red: { accent: '#ff3333', rgb: '255, 51, 51', contrast: '#ffffff' },
    blue: { accent: '#3b82f6', rgb: '59, 130, 246', contrast: '#ffffff' },
    pink: { accent: '#ec4899', rgb: '236, 72, 153', contrast: '#ffffff' },
    yellow: { accent: '#f59e0b', rgb: '245, 158, 11', contrast: '#111114' },
    emerald: { accent: '#10b981', rgb: '16, 185, 129', contrast: '#111114' },
    violet: { accent: '#8b5cf6', rgb: '139, 92, 246', contrast: '#ffffff' },
    cyan: { accent: '#06b6d4', rgb: '6, 182, 212', contrast: '#111114' },
    mono: { accent: '#e4e4e7', rgb: '228, 228, 231', contrast: '#111114' }
  };

  const SVG_HIST_DOC = '<svg class="yt-history-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>';
  const SVG_HIST_EXPORT = '<svg class="yt-history-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
  const SVG_HIST_TRASH = '<svg class="yt-history-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>';
  const SVG_HIST_SEARCH = '<svg class="yt-history-search-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';
  const SVG_HIST_COPY = '<svg class="yt-history-row-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  const SVG_HIST_GLOSSARY = '<svg class="yt-history-row-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><line x1="12" y1="8" x2="12" y2="14"/><line x1="9" y1="11" x2="15" y2="11"/></svg>';

  function syncAccent() {
    if (!historyOverlay || !historyOverlay.style || typeof historyOverlay.style.setProperty !== 'function') return;
    const key = (ITL.settings && ITL.settings.uiAccent && ACCENT_PALETTE[ITL.settings.uiAccent]) ? ITL.settings.uiAccent : 'red';
    const pal = ACCENT_PALETTE[key];
    historyOverlay.style.setProperty('--itl-accent', pal.accent);
    historyOverlay.style.setProperty('--itl-accent-rgb', pal.rgb);
    historyOverlay.style.setProperty('--itl-accent-contrast', pal.contrast);
  }

  function getLocaleText(key, fallback) {
    const activeUiLang = (ITL.settings && ITL.settings.uiLang) ? ITL.settings.uiLang : null;
    if (typeof window !== 'undefined' && window.ImmerseTL_Locales && typeof window.ImmerseTL_Locales.t === 'function') {
      const val = window.ImmerseTL_Locales.t(key, activeUiLang || 'en');
      if (val) return val;
    }
    try {
      if (typeof chrome !== 'undefined' && chrome.i18n && typeof chrome.i18n.getMessage === 'function') {
        const msg = chrome.i18n.getMessage(key);
        if (msg) return msg;
      }
    } catch (e) {}
    return fallback;
  }

  function formatTimestamp(sec) {
    if (sec === null || sec === undefined || !Number.isFinite(sec) || sec < 0) return '';
    const total = Math.floor(sec);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h > 0) {
      return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function formatSrtTimestamp(sec) {
    const safeSec = (Number.isFinite(sec) && sec >= 0) ? Math.floor(sec) : 0;
    const h = Math.floor(safeSec / 3600);
    const m = Math.floor((safeSec % 3600) / 60);
    const s = safeSec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},000`;
  }

  function formatHistoryExport(items, format = 'json') {
    if (!Array.isArray(items) || items.length === 0) return '';

    if (format === 'txt') {
      return items.map((item) => {
        const prefix = item.formattedTime ? `[${item.formattedTime}] ` : '';
        const mainLine = item.translation || item.raw || '';
        if (item.translation && item.raw && item.translation !== item.raw) {
          const subLine = item.romaji ? `${item.raw} (${item.romaji})` : item.raw;
          return `${prefix}${mainLine}\n  ${subLine}`;
        }
        return `${prefix}${mainLine}`;
      }).join('\n\n');
    }

    if (format === 'srt') {
      return items.map((item, idx) => {
        const startSec = Number.isFinite(item.timeSec) ? item.timeSec : (idx * 4);
        const nextItem = items[idx + 1];
        const endSec = (nextItem && Number.isFinite(nextItem.timeSec) && nextItem.timeSec > startSec)
          ? Math.min(nextItem.timeSec, startSec + 6)
          : (startSec + 4);
        const body = item.translation
          ? (item.romaji ? `${item.romaji}\n${item.translation}` : item.translation)
          : (item.raw || '');
        return `${idx + 1}\n${formatSrtTimestamp(startSec)} --> ${formatSrtTimestamp(endSec)}\n${body}`;
      }).join('\n\n') + '\n';
    }

    return JSON.stringify(items, null, 2);
  }

  function resolveActiveVideo() {
    if (typeof document === 'undefined') return null;
    const isVisibleVideo = (cand) => {
      if (!cand || !Number.isFinite(cand.currentTime)) return false;
      if (typeof cand.closest === 'function' && cand.closest('[hidden]')) return false;
      if (typeof cand.offsetWidth === 'number' && cand.offsetWidth <= 0) return false;
      return true;
    };
    const prioritySelectors = isShortsPage()
      ? [
          'ytd-reel-video-renderer[is-active] video',
          'ytd-miniplayer[active] video',
          '.ytp-miniplayer-active video',
          '.html5-video-player.playing-mode video',
          '#movie_player video'
        ]
      : [
          'ytd-miniplayer[active] video',
          '.ytp-miniplayer-active video',
          '.html5-video-player.playing-mode video',
          '#movie_player video'
        ];
    if (typeof document.querySelectorAll === 'function') {
      for (const sel of prioritySelectors) {
        const list = document.querySelectorAll(sel);
        for (const cand of list) {
          if (isVisibleVideo(cand)) return cand;
        }
      }
      const videos = document.querySelectorAll('video');
      for (const v of videos) {
        if (isVisibleVideo(v) && !v.paused && !v.ended) return v;
      }
    } else if (typeof document.querySelector === 'function') {
      for (const sel of prioritySelectors) {
        const cand = document.querySelector(sel);
        if (isVisibleVideo(cand)) return cand;
      }
    }
    return typeof document.querySelector === 'function' ? document.querySelector('video') : null;
  }

  function getCurrentVideoTimeSec() {
    const video = resolveActiveVideo();
    if (!video || !Number.isFinite(video.currentTime) || video.currentTime < 0) return null;
    // Skip non-DVR live streams where duration is Infinity and seekable range is tiny
    if (!Number.isFinite(video.duration) && (!video.seekable || video.seekable.length === 0)) return null;
    return Math.floor(video.currentTime);
  }

  function seekToVideoTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return false;
    const video = resolveActiveVideo();
    if (!video) return false;
    try {
      // Discard any in-flight cue timers from the previous playback position
      // so stale captions cannot be stamped with the newly seeked timestamp
      if (ITL.captionSource && typeof ITL.captionSource.clearDelayQueue === 'function') {
        ITL.captionSource.clearDelayQueue();
      }
      if (ITL.cueStabilizer && typeof ITL.cueStabilizer.cleanup === 'function') {
        ITL.cueStabilizer.cleanup();
      }
      if (ITL.translationTrigger && typeof ITL.translationTrigger.cancelPendingTranslation === 'function') {
        ITL.translationTrigger.cancelPendingTranslation();
      }
      if (ITL.translator && typeof ITL.translator.resetContext === 'function') {
        ITL.translator.resetContext();
      }
      video.currentTime = sec;
      return true;
    } catch (e) {
      return false;
    }
  }

  function triggerDownload(content, ext, mimeType) {
    if (!content || typeof Blob === 'undefined' || typeof URL === 'undefined') return;
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ImmerseTL_History_${new Date().toISOString().replace(/[:.]/g, '-')}.${ext}`;
    document.body.appendChild(a);
    if (typeof a.click === 'function') a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function updateLocaleStrings() {
    if (!historyOverlay || typeof historyOverlay.querySelector !== 'function') return;

    const titleEl = historyOverlay.querySelector('.yt-history-header-title');
    if (titleEl) titleEl.textContent = getLocaleText('logTitle', 'SUBTITLE HISTORY');

    const exportBtn = historyOverlay.querySelector('.yt-history-export-btn');
    if (exportBtn) exportBtn.title = getLocaleText('btnHistoryExport', 'Export History');

    const clearBtn = historyOverlay.querySelector('.yt-history-clear-btn');
    if (clearBtn) clearBtn.title = getLocaleText('btnHistoryClear', 'Clear History');

    const minBtn = historyOverlay.querySelector('.yt-history-min-btn');
    if (minBtn) {
      minBtn.title = isHistoryMinimized
        ? getLocaleText('btnHistoryExp', 'Expand')
        : getLocaleText('btnHistoryMin', 'Minimize');
    }

    const closeBtn = historyOverlay.querySelector('.yt-history-close-btn');
    if (closeBtn) closeBtn.title = getLocaleText('btnHistoryClose', 'Close');

    if (latestBtnEl) {
      latestBtnEl.textContent = '▼ ' + getLocaleText('btnHistoryLatest', 'Latest');
      latestBtnEl.title = getLocaleText('tipHistoryLatest', 'Jump to latest subtitle');
    }

    if (searchInputEl) {
      searchInputEl.placeholder = getLocaleText('logSearchPlaceholder', 'Search transcript...');
    }

    if (historyContent && typeof historyContent.querySelector === 'function') {
      const emptyEl = historyContent.querySelector('.yt-history-empty');
      if (emptyEl) {
        emptyEl.textContent = searchQuery.trim()
          ? getLocaleText('logNoMatch', 'No matching subtitles found.')
          : getLocaleText('logEmpty', 'Waiting for video subtitles...');
      }
    }
  }

  function isShortsPage() {
    try {
      return typeof location !== 'undefined' && typeof location.pathname === 'string' && location.pathname.startsWith('/shorts/');
    } catch (e) {
      return false;
    }
  }

  function isVisibleContainer(el) {
    return Boolean(el && (typeof el.offsetWidth !== 'number' || (el.offsetWidth > 0 && (typeof el.offsetHeight !== 'number' || el.offsetHeight > 0))));
  }

  function getTargetContainer() {
    const isFree = ITL.settings ? (ITL.settings.isFreeFloating === true) : false;
    const fsEl = (typeof document !== 'undefined' && document.fullscreenElement) ? document.fullscreenElement : null;
    if (fsEl && fsEl.isConnected !== false) {
      if (isFree) return fsEl;
      if (typeof fsEl.matches === 'function' && fsEl.matches('.html5-video-player, #movie_player, #shorts-player')) {
        return fsEl;
      }
      if (typeof fsEl.querySelectorAll === 'function') {
        const fsPlayers = fsEl.querySelectorAll('#movie_player, #shorts-player, .html5-video-player');
        for (const p of fsPlayers) {
          if (isVisibleContainer(p)) return p;
        }
      } else if (typeof fsEl.querySelector === 'function') {
        const fsPlayer = fsEl.querySelector('#movie_player, #shorts-player, .html5-video-player');
        if (fsPlayer && isVisibleContainer(fsPlayer)) return fsPlayer;
      }
      return fsEl;
    }
    if (isFree || isShortsPage()) return document.body;
    const selectorsApi = (typeof window !== 'undefined') ? window.ImmerseTL_Selectors : null;
    if (selectorsApi && typeof selectorsApi.queryFirst === 'function') {
      const selPlayer = selectorsApi.queryFirst('player', document);
      if (selPlayer && isVisibleContainer(selPlayer)) return selPlayer;
    }
    const moviePlayer = document.querySelector('#movie_player');
    if (moviePlayer && isVisibleContainer(moviePlayer)) return moviePlayer;
    const anyPlayer = document.querySelector('.html5-video-player');
    if (anyPlayer && anyPlayer.id !== 'inline-preview-player' && isVisibleContainer(anyPlayer)) return anyPlayer;
    return document.body;
  }

  function updatePositioningMode() {
    if (historyOverlay) {
      const container = getTargetContainer();
      if (historyOverlay.parentElement !== container) {
        container.appendChild(historyOverlay);
      }
      const isFree = ITL.settings ? (ITL.settings.isFreeFloating === true) : false;
      historyOverlay.style.position = (isFree || isShortsPage() || container === document.body) ? 'fixed' : 'absolute';
    }
  }

  function isDetached(el) {
    return Boolean(el && el.isConnected === false);
  }

  function ensureInBounds() {
    if (!historyOverlay || typeof historyOverlay.getBoundingClientRect !== 'function') return;
    const isFree = ITL.settings ? (ITL.settings.isFreeFloating === true) : false;
    const fsEl = (typeof document !== 'undefined' && document.fullscreenElement) ? document.fullscreenElement : null;
    let boundsRect = null;
    if (fsEl && typeof fsEl.getBoundingClientRect === 'function') {
      boundsRect = fsEl.getBoundingClientRect();
    } else if (isFree || isShortsPage()) {
      if (typeof window !== 'undefined' && window.innerWidth && window.innerHeight) {
        boundsRect = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight, width: window.innerWidth, height: window.innerHeight };
      }
    } else if (historyOverlay.parentElement && historyOverlay.parentElement !== document.body && typeof historyOverlay.parentElement.getBoundingClientRect === 'function') {
      boundsRect = historyOverlay.parentElement.getBoundingClientRect();
    } else if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
      const player = document.querySelector('.html5-video-player') || document.querySelector('#movie_player');
      if (player && typeof player.getBoundingClientRect === 'function') {
        boundsRect = player.getBoundingClientRect();
      }
    }
    if (!boundsRect || boundsRect.width <= 0 || boundsRect.height <= 0) return;

    const rect = historyOverlay.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const outHoriz = (rect.right < boundsRect.left + 40) || (rect.left > boundsRect.right - 40);
    const outVert = (rect.bottom < boundsRect.top + 30) || (rect.top > boundsRect.bottom - 30);

    if (outHoriz || outVert) {
      if (ITL.settings) {
        ITL.settings.historyDragX = 0;
        ITL.settings.historyDragY = 0;
      }
      historyOverlay.style.setProperty('--drag-x', '0px');
      historyOverlay.style.setProperty('--drag-y', '0px');
      try {
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id && chrome.storage && chrome.storage.local) {
          chrome.storage.local.set({ historyDragX: 0, historyDragY: 0 });
        }
      } catch (e) {}
    }
  }

  function ensureHistoryOverlay(targetContainer) {
    let container = targetContainer || getTargetContainer();
    if (!container) return null;

    if (historyOverlay && historyContent && !isDetached(historyOverlay)) {
      if (historyOverlay.parentElement !== container) {
        container.appendChild(historyOverlay);
      }
      updatePositioningMode();
      syncAccent();
      return historyOverlay;
    }

    if (isDetached(historyOverlay)) {
      historyOverlay = null;
      historyContent = null;
      searchInputEl = null;
      searchClearBtnEl = null;
      exportMenuEl = null;
      latestBtnEl = null;
    }

    let existing = document.getElementById('yt-smart-translate-history');
    if (existing) {
      historyOverlay = existing;
      historyContent = document.getElementById('yt-history-content');
      searchInputEl = historyOverlay.querySelector ? historyOverlay.querySelector('.yt-history-search-input') : null;
      searchClearBtnEl = historyOverlay.querySelector ? historyOverlay.querySelector('.yt-history-search-clear') : null;
      exportMenuEl = historyOverlay.querySelector ? historyOverlay.querySelector('.yt-history-export-menu') : null;
      latestBtnEl = historyOverlay.querySelector ? historyOverlay.querySelector('.yt-history-latest-btn') : null;
      if (historyOverlay.parentElement !== container) {
        container.appendChild(historyOverlay);
      }
      updatePositioningMode();
      return historyOverlay;
    }

    return createHistoryOverlay(container);
  }

  function stopPlayerKeys(e) {
    if (e && typeof e.stopPropagation === 'function') {
      e.stopPropagation();
    }
  }

  function isHistoryAtBottom() {
    if (!historyContent) return true;
    const scrollHeight = Number(historyContent.scrollHeight) || 0;
    const clientHeight = Number(historyContent.clientHeight) || 0;
    if (scrollHeight <= clientHeight) return true;
    const scrollTop = Number(historyContent.scrollTop) || 0;
    return (scrollHeight - scrollTop - clientHeight) < 35;
  }

  function updateLatestButtonVisibility() {
    if (!latestBtnEl) return;
    const shouldShow = !isHistoryMinimized && !searchQuery.trim() && subtitleHistory.length > 0 && !isHistoryAtBottom();
    latestBtnEl.style.display = shouldShow ? 'inline-flex' : 'none';
  }

  function formatHistoryRowCopyText(item) {
    if (!item) return '';
    if (item.translation) {
      return item.romaji ? `${item.romaji}\n${item.translation}` : item.translation;
    }
    return item.raw || '';
  }

  function fallbackCopyWithTextarea(text) {
    try {
      if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
        const mountTarget = (document.fullscreenElement && typeof document.fullscreenElement.appendChild === 'function')
          ? document.fullscreenElement
          : document.body;
        if (!mountTarget || typeof mountTarget.appendChild !== 'function') return false;
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        ta.style.pointerEvents = 'none';
        mountTarget.appendChild(ta);
        if (typeof ta.select === 'function') ta.select();
        const ok = typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
        if (typeof mountTarget.removeChild === 'function') mountTarget.removeChild(ta);
        return Boolean(ok);
      }
    } catch (e) {}
    return false;
  }

  function copyTextToClipboard(text) {
    if (!text) return Promise.resolve(false);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        return navigator.clipboard.writeText(text).then(() => true).catch(() => fallbackCopyWithTextarea(text));
      }
    } catch (e) {}
    return Promise.resolve(fallbackCopyWithTextarea(text));
  }

  function createHistoryOverlay(container) {
    let existing = document.getElementById('yt-smart-translate-history');
    if (existing) {
      historyOverlay = existing;
      historyContent = document.getElementById('yt-history-content');
      latestBtnEl = historyOverlay.querySelector ? historyOverlay.querySelector('.yt-history-latest-btn') : null;
      return historyOverlay;
    }

    historyOverlay = document.createElement('div');
    historyOverlay.id = 'yt-smart-translate-history';
    if (isHistoryMinimized && historyOverlay.classList) {
      historyOverlay.classList.add('minimized');
    }
    historyOverlay.style.display = (ITL.settings && ITL.settings.showHistory) ? 'flex' : 'none';
    historyOverlay.style.setProperty('--drag-x', (ITL.settings ? ITL.settings.historyDragX : 0) + 'px');
    historyOverlay.style.setProperty('--drag-y', (ITL.settings ? ITL.settings.historyDragY : 0) + 'px');
    const isFreeInit = ITL.settings ? (ITL.settings.isFreeFloating === true) : false;
    historyOverlay.style.position = (isFreeInit || isShortsPage() || container === document.body) ? 'fixed' : 'absolute';

    // Header Container
    const headerContainer = document.createElement('div');
    headerContainer.className = 'yt-history-header-container';

    const headerLeft = document.createElement('div');
    headerLeft.style.display = 'flex';
    headerLeft.style.alignItems = 'center';
    headerLeft.style.gap = '6px';

    const headerDot = document.createElement('span');
    headerDot.className = 'yt-history-accent-dot';

    const headerIcon = document.createElement('span');
    headerIcon.className = 'yt-history-header-ico';
    if (window.ImmerseTL_Common && typeof window.ImmerseTL_Common.renderSafeNodes === 'function') {
      window.ImmerseTL_Common.renderSafeNodes(headerIcon, SVG_HIST_DOC);
    }

    const headerTitle = document.createElement('div');
    headerTitle.className = 'yt-history-header-title';
    headerTitle.textContent = getLocaleText('logTitle', 'SUBTITLE HISTORY');

    headerLeft.appendChild(headerDot);
    headerLeft.appendChild(headerIcon);
    headerLeft.appendChild(headerTitle);

    // Right side: Action Buttons
    const headerActions = document.createElement('div');
    headerActions.style.display = 'flex';
    headerActions.style.alignItems = 'center';
    headerActions.style.gap = '4px';

    // Export Menu Bar (TXT / SRT / JSON)
    exportMenuEl = document.createElement('div');
    exportMenuEl.className = 'yt-history-export-menu';
    exportMenuEl.style.display = 'none';

    const makeExportOpt = (label, fmt, ext, mime) => {
      const btn = document.createElement('button');
      btn.className = 'yt-history-export-opt';
      btn.textContent = label;
      btn.onclick = (e) => {
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
        exportMenuEl.style.display = 'none';
        if (subtitleHistory.length === 0) return;
        const output = formatHistoryExport(subtitleHistory, fmt);
        triggerDownload(output, ext, mime);
      };
      return btn;
    };
    exportMenuEl.appendChild(makeExportOpt('.TXT', 'txt', 'txt', 'text/plain;charset=utf-8'));
    exportMenuEl.appendChild(makeExportOpt('.SRT', 'srt', 'srt', 'text/plain;charset=utf-8'));
    exportMenuEl.appendChild(makeExportOpt('.JSON', 'json', 'json', 'application/json;charset=utf-8'));

    // Export Button (toggles format chooser)
    const exportBtn = document.createElement('button');
    exportBtn.className = 'yt-history-btn yt-history-export-btn';
    if (window.ImmerseTL_Common && typeof window.ImmerseTL_Common.renderSafeNodes === 'function') {
      window.ImmerseTL_Common.renderSafeNodes(exportBtn, SVG_HIST_EXPORT);
    }
    exportBtn.title = getLocaleText('btnHistoryExport', 'Export History');
    exportBtn.onclick = (e) => {
      if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
      if (subtitleHistory.length === 0) return;
      if (isHistoryMinimized) {
        isHistoryMinimized = false;
        if (historyOverlay && historyOverlay.classList) historyOverlay.classList.remove('minimized');
        minBtn.textContent = '−';
        minBtn.title = getLocaleText('btnHistoryMin', 'Minimize');
      }
      exportMenuEl.style.display = exportMenuEl.style.display === 'none' ? 'flex' : 'none';
    };

    // Clear Button
    const clearBtn = document.createElement('button');
    clearBtn.className = 'yt-history-btn yt-history-clear-btn';
    if (window.ImmerseTL_Common && typeof window.ImmerseTL_Common.renderSafeNodes === 'function') {
      window.ImmerseTL_Common.renderSafeNodes(clearBtn, SVG_HIST_TRASH);
    }
    clearBtn.title = getLocaleText('btnHistoryClear', 'Clear History');
    clearBtn.onclick = (e) => {
      if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
      subtitleHistory = [];
      searchQuery = '';
      if (searchInputEl) searchInputEl.value = '';
      if (searchClearBtnEl) searchClearBtnEl.style.display = 'none';
      historyRenderWindow = DEFAULT_RENDER_WINDOW;
      if (exportMenuEl) exportMenuEl.style.display = 'none';
      renderHistory();
    };

    // Minimize/Expand Button
    const minBtn = document.createElement('button');
    minBtn.className = 'yt-history-btn yt-history-min-btn';
    minBtn.textContent = isHistoryMinimized ? '+' : '−';
    minBtn.title = isHistoryMinimized
      ? getLocaleText('btnHistoryExp', 'Expand')
      : getLocaleText('btnHistoryMin', 'Minimize');
    minBtn.onclick = (e) => {
      if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
      isHistoryMinimized = !isHistoryMinimized;
      if (isHistoryMinimized) {
        historyOverlay.classList.add('minimized');
        if (exportMenuEl) exportMenuEl.style.display = 'none';
        minBtn.textContent = '+';
        minBtn.title = getLocaleText('btnHistoryExp', 'Expand');
      } else {
        historyOverlay.classList.remove('minimized');
        minBtn.textContent = '−';
        minBtn.title = getLocaleText('btnHistoryMin', 'Minimize');
        if (historyContent) historyContent.scrollTop = historyContent.scrollHeight;
      }
      updateLatestButtonVisibility();
    };

    // Close Button (X)
    const closeBtn = document.createElement('button');
    closeBtn.className = 'yt-history-btn yt-history-close-btn';
    closeBtn.textContent = '×';
    closeBtn.title = getLocaleText('btnHistoryClose', 'Close');
    closeBtn.onclick = (e) => {
      if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
      if (ITL.settings) ITL.settings.showHistory = false;
      if (historyOverlay) historyOverlay.style.display = 'none';
      try {
        chrome.storage.local.set({ showHistory: false });
      } catch (err) {}
    };

    headerActions.appendChild(exportBtn);
    headerActions.appendChild(clearBtn);
    headerActions.appendChild(minBtn);
    headerActions.appendChild(closeBtn);

    headerContainer.appendChild(headerLeft);
    headerContainer.appendChild(headerActions);
    historyOverlay.appendChild(headerContainer);
    historyOverlay.appendChild(exportMenuEl);

    // Search Bar Container
    const searchWrap = document.createElement('div');
    searchWrap.className = 'yt-history-search-wrap';

    const searchIconEl = document.createElement('span');
    searchIconEl.className = 'yt-history-search-ico-wrap';
    if (window.ImmerseTL_Common && typeof window.ImmerseTL_Common.renderSafeNodes === 'function') {
      window.ImmerseTL_Common.renderSafeNodes(searchIconEl, SVG_HIST_SEARCH);
    }

    searchInputEl = document.createElement('input');
    searchInputEl.type = 'text';
    searchInputEl.className = 'yt-history-search-input';
    searchInputEl.placeholder = getLocaleText('logSearchPlaceholder', 'Search transcript...');
    searchInputEl.value = searchQuery;

    // Prevent YouTube single-key shortcuts (k, f, m, j, l, space) while typing in search
    searchInputEl.onkeydown = stopPlayerKeys;
    searchInputEl.onkeyup = stopPlayerKeys;
    searchInputEl.onkeypress = stopPlayerKeys;

    searchClearBtnEl = document.createElement('button');
    searchClearBtnEl.className = 'yt-history-search-clear';
    searchClearBtnEl.textContent = '×';
    searchClearBtnEl.style.display = searchQuery ? 'flex' : 'none';

    const onSearchChange = (e) => {
      if (e && e._itlHandled) return;
      if (e && typeof e === 'object') e._itlHandled = true;
      searchQuery = searchInputEl.value || '';
      historyRenderWindow = DEFAULT_RENDER_WINDOW;
      if (searchClearBtnEl) {
        searchClearBtnEl.style.display = searchQuery ? 'flex' : 'none';
      }
      renderHistory();
    };
    searchInputEl.oninput = onSearchChange;
    if (typeof searchInputEl.addEventListener === 'function') {
      searchInputEl.addEventListener('input', onSearchChange);
    }

    searchClearBtnEl.onclick = (e) => {
      if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
      searchQuery = '';
      historyRenderWindow = DEFAULT_RENDER_WINDOW;
      if (searchInputEl) searchInputEl.value = '';
      searchClearBtnEl.style.display = 'none';
      renderHistory();
    };

    searchWrap.appendChild(searchIconEl);
    searchWrap.appendChild(searchInputEl);
    searchWrap.appendChild(searchClearBtnEl);
    historyOverlay.appendChild(searchWrap);

    // Content Container
    historyContent = document.createElement('div');
    historyContent.id = 'yt-history-content';

    // Single delegated listener for timestamp jump pills & Quick-Add Glossary (+📖)
    const handleContentClick = (e) => {
      if (!e || !e.target) return;
      if (e._itlHandled) return;
      e._itlHandled = true;
      const target = e.target;
      const timeBtn = (target.classList && target.classList.contains('yt-history-time-btn'))
        ? target
        : (typeof target.closest === 'function' ? target.closest('.yt-history-time-btn') : null);
      if (timeBtn && timeBtn.dataset && timeBtn.dataset.time !== undefined) {
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
        seekToVideoTime(Number(timeBtn.dataset.time));
        return;
      }

      const loadMoreBtn = (target.classList && target.classList.contains('yt-history-load-more-btn'))
        ? target
        : (typeof target.closest === 'function' ? target.closest('.yt-history-load-more-btn') : null);
      if (loadMoreBtn) {
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
        historyRenderWindow += DEFAULT_RENDER_WINDOW;
        renderHistory();
        return;
      }

      const copyBtn = (target.classList && target.classList.contains('yt-history-copy-btn'))
        ? target
        : (typeof target.closest === 'function' ? target.closest('.yt-history-copy-btn') : null);
      if (copyBtn) {
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
        const text = copyBtn.dataset ? copyBtn.dataset.copy : '';
        Promise.resolve(copyTextToClipboard(text)).then((ok) => {
          if (!ok) return;
          if (copyBtn._copyTimer) clearTimeout(copyBtn._copyTimer);
          copyBtn.textContent = '✓';
          copyBtn.title = getLocaleText('tipHistoryCopied', 'Copied!');
          if (copyBtn.classList) copyBtn.classList.add('copied');
          copyBtn._copyTimer = setTimeout(() => {
            if (window.ImmerseTL_Common && typeof window.ImmerseTL_Common.renderSafeNodes === 'function') {
              window.ImmerseTL_Common.renderSafeNodes(copyBtn, SVG_HIST_COPY);
            }
            copyBtn.title = getLocaleText('tipHistoryCopy', 'Copy line');
            if (copyBtn.classList) copyBtn.classList.remove('copied');
            copyBtn._copyTimer = null;
          }, 1400);
        });
        return;
      }

      const glossaryBtn = (target.classList && target.classList.contains('yt-history-glossary-btn'))
        ? target
        : (typeof target.closest === 'function' ? target.closest('.yt-history-glossary-btn') : null);
      if (glossaryBtn) {
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
        const lineEl = (typeof glossaryBtn.closest === 'function') ? glossaryBtn.closest('.yt-history-line') : null;
        openQuickGlossaryForm(
          lineEl,
          glossaryBtn.dataset ? glossaryBtn.dataset.raw : '',
          glossaryBtn.dataset ? glossaryBtn.dataset.trans : ''
        );
      }
    };
    if (typeof historyContent.addEventListener === 'function') {
      historyContent.addEventListener('click', handleContentClick);
      historyContent.addEventListener('scroll', updateLatestButtonVisibility, { passive: true });
    } else {
      historyContent.onclick = handleContentClick;
      historyContent.onscroll = updateLatestButtonVisibility;
    }

    historyOverlay.appendChild(historyContent);

    latestBtnEl = document.createElement('button');
    latestBtnEl.type = 'button';
    latestBtnEl.className = 'yt-history-latest-btn';
    latestBtnEl.textContent = '▼ ' + getLocaleText('btnHistoryLatest', 'Latest');
    latestBtnEl.title = getLocaleText('tipHistoryLatest', 'Jump to latest subtitle');
    latestBtnEl.style.display = 'none';
    latestBtnEl.onclick = (e) => {
      if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
      if (historyContent) historyContent.scrollTop = historyContent.scrollHeight;
      updateLatestButtonVisibility();
    };
    historyOverlay.appendChild(latestBtnEl);

    container.appendChild(historyOverlay);
    syncAccent();
    if (ITL.makeDraggable) {
      ITL.makeDraggable(historyOverlay, headerContainer, 'historyDragX', 'historyDragY');
    }

    return historyOverlay;
  }

  function matchesSearchQuery(item, normalizedQuery) {
    if (!normalizedQuery) return true;
    if (item.raw && item.raw.toLowerCase().includes(normalizedQuery)) return true;
    if (item.romaji && item.romaji.toLowerCase().includes(normalizedQuery)) return true;
    if (item.translation && item.translation.toLowerCase().includes(normalizedQuery)) return true;
    if (item.formattedTime && item.formattedTime.includes(normalizedQuery)) return true;
    return false;
  }

  const TIMELINE_DEDUP_WINDOW_SEC = 8;

  function isRelatedCueText(existingRaw, incomingRaw) {
    if (!existingRaw || !incomingRaw) return false;
    const a = existingRaw.trim().toLowerCase();
    const b = incomingRaw.trim().toLowerCase();
    if (!a || !b) return false;
    if (a === b) return true;
    const shorter = a.length <= b.length ? a : b;
    const longer = a.length <= b.length ? b : a;
    const hasCjk = /[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/.test(shorter);
    if (longer.startsWith(shorter)) {
      const minPrefix = hasCjk ? 2 : 4;
      if (shorter.length < minPrefix) return false;
      if (hasCjk) return true;
      const nextChar = longer[shorter.length];
      return !nextChar || /[\s.,!?;:'"’)\]\-—]/.test(nextChar);
    }
    const minSub = hasCjk ? 4 : 8;
    if (shorter.length < minSub || (shorter.length / longer.length) < 0.45) return false;
    const idx = longer.indexOf(shorter);
    if (idx === -1) return false;
    if (hasCjk) return true;
    const prevChar = idx > 0 ? longer[idx - 1] : '';
    const endChar = longer[idx + shorter.length] || '';
    const leftOk = !prevChar || /[\s.,!?;:'"‘(\[\-—]/.test(prevChar);
    const rightOk = !endChar || /[\s.,!?;:'"’)\]\-—]/.test(endChar);
    return leftOk && rightOk;
  }

  function mergeHistoryEntry(existingEntry, incomingRaw, transData) {
    const keepLongerExisting = existingEntry.raw.length > incomingRaw.length;
    const mergedRaw = keepLongerExisting ? existingEntry.raw : incomingRaw;
    const incomingTrans = transData?.translation || null;
    const incomingRomaji = transData?.romaji || null;

    // Only replace an existing longer cue's translation if it had none or incoming text is >= existing length
    const mergedTrans = keepLongerExisting
      ? (existingEntry.translation || incomingTrans)
      : (incomingTrans || existingEntry.translation || null);
    const mergedRomaji = keepLongerExisting
      ? (existingEntry.romaji || incomingRomaji)
      : (incomingRomaji || existingEntry.romaji || null);

    return {
      id: existingEntry.id,
      raw: mergedRaw,
      romaji: mergedRomaji,
      translation: mergedTrans,
      timeSec: existingEntry.timeSec,
      formattedTime: existingEntry.formattedTime
    };
  }

  function updateHistory(text, transData = null, explicitTimeSec = undefined) {
    if (!text || !text.trim()) return;
    const trimmed = text.trim();
    const capturedSec = explicitTimeSec !== undefined ? explicitTimeSec : getCurrentVideoTimeSec();

    const makeEntry = (sec) => ({
      id: ++historyEntrySeq,
      raw: trimmed,
      romaji: transData?.romaji || null,
      translation: transData?.translation || null,
      timeSec: sec,
      formattedTime: formatTimestamp(sec)
    });

    if (subtitleHistory.length === 0) {
      subtitleHistory.push(makeEntry(capturedSec));
      renderHistory();
      return;
    }

    // 1. Timeline-aware deduplication for VOD/DVR (prevents duplicates on timestamp click or rewind)
    if (Number.isFinite(capturedSec)) {
      for (let i = subtitleHistory.length - 1; i >= 0; i--) {
        const entry = subtitleHistory[i];
        if (Number.isFinite(entry.timeSec) && Math.abs(entry.timeSec - capturedSec) <= TIMELINE_DEDUP_WINDOW_SEC) {
          if (isRelatedCueText(entry.raw, trimmed)) {
            subtitleHistory[i] = mergeHistoryEntry(entry, trimmed, transData);
            renderHistory();
            return;
          }
        }
      }
    }

    // 2. Fallback check against the immediate last entry (for non-timestamped/live streams or >8s slow rolling cues)
    const lastIndex = subtitleHistory.length - 1;
    const lastEntry = subtitleHistory[lastIndex];
    const lastWithinWindow = !Number.isFinite(capturedSec) ||
      !Number.isFinite(lastEntry.timeSec) ||
      Math.abs(lastEntry.timeSec - capturedSec) <= 15;

    if (lastWithinWindow && isRelatedCueText(lastEntry.raw, trimmed)) {
      const preservedSec = (lastEntry.timeSec !== null && lastEntry.timeSec !== undefined)
        ? lastEntry.timeSec
        : capturedSec;
      subtitleHistory[lastIndex] = mergeHistoryEntry(
        { ...lastEntry, timeSec: preservedSec, formattedTime: formatTimestamp(preservedSec) },
        trimmed,
        transData
      );
      renderHistory();
      return;
    }

    // 3. Genuinely new dialogue line
    subtitleHistory.push(makeEntry(capturedSec));
    if (subtitleHistory.length > MAX_HISTORY) {
      subtitleHistory.shift();
    }

    renderHistory();
  }

  function renderHistory() {
    const isVisible = (ITL.settings && ITL.settings.showHistory === true);
    if (!isVisible) {
      return;
    }

    ensureHistoryOverlay();
    if (!historyOverlay || !historyContent) return;

    const isAtBottom = isHistoryAtBottom();

    const normalizedQuery = searchQuery.trim().toLowerCase();
    const visibleItems = normalizedQuery
      ? subtitleHistory.filter(item => matchesSearchQuery(item, normalizedQuery))
      : subtitleHistory;

    const removeChildAtSafe = (parent, idx) => {
      if (!parent || !parent.children || idx < 0 || idx >= parent.children.length) return;
      if (typeof parent.removeChild === 'function') {
        parent.removeChild(parent.children[idx]);
      } else if (Array.isArray(parent.children)) {
        parent.children.splice(idx, 1);
      }
    };
    const removeFirstChildSafe = (parent) => removeChildAtSafe(parent, 0);

    const emptyDiv = historyContent.querySelector ? historyContent.querySelector('.yt-history-empty') : null;
    if (emptyDiv && typeof emptyDiv.remove === 'function') emptyDiv.remove();
    while (historyContent.children && historyContent.children.length > 0 && historyContent.children[0].className === 'yt-history-empty') {
      removeFirstChildSafe(historyContent);
    }

    if (visibleItems.length === 0) {
      while (historyContent.children && historyContent.children.length > 0) {
        removeFirstChildSafe(historyContent);
      }
      historyContent.textContent = '';
      const emptyDivNew = document.createElement('div');
      emptyDivNew.className = 'yt-history-empty';
      emptyDivNew.textContent = normalizedQuery
        ? getLocaleText('logNoMatch', 'No matching subtitles found.')
        : getLocaleText('logEmpty', 'Waiting for video subtitles...');
      historyContent.appendChild(emptyDivNew);
      updateLatestButtonVisibility();
      return;
    }

    const highlightFn = (ITL.translator && ITL.translator.highlightSafeText)
      ? ITL.translator.highlightSafeText
      : (t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
    const jumpTipPrefix = getLocaleText('tipHistoryJump', 'Jump to');
    const quickGlossaryTip = getLocaleText('tipHistoryGlossary', 'Add word to Custom Glossary');
    const copyRowTip = getLocaleText('tipHistoryCopy', 'Copy line');
    const rowCacheKey = `${(ITL.settings && ITL.settings.uiLang) || 'en'}|${ITL.settings && ITL.settings.wordGlowEnabled ? 1 : 0}|${ITL.settings && ITL.settings.autoEmojiEnabled ? 1 : 0}`;

    const getRowHtml = (item) => {
      if (item._rowCacheKey === rowCacheKey && item._rowHtml) return item._rowHtml;
      const timeBadgeHtml = (item.formattedTime && Number.isFinite(item.timeSec))
        ? `<button type="button" class="yt-history-time-btn" data-time="${item.timeSec}" title="${jumpTipPrefix} ${item.formattedTime}">▶ ${item.formattedTime}</button>`
        : '';
      const safeRawAttr = String(item.raw || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const safeTransAttr = String(item.translation || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const safeCopyAttr = formatHistoryRowCopyText(item).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '&#10;');
      const copyBtnHtml = `<button type="button" class="yt-history-copy-btn" data-copy="${safeCopyAttr}" title="${copyRowTip}">${SVG_HIST_COPY}</button>`;
      const glossaryBtnHtml = `<button type="button" class="yt-history-glossary-btn" data-raw="${safeRawAttr}" data-trans="${safeTransAttr}" title="${quickGlossaryTip}">${SVG_HIST_GLOSSARY}</button>`;

      let bodyHtml = '';
      if (item.translation) {
        const romajiHtml = item.romaji ? `<div class="yt-history-romaji">${highlightFn(item.romaji)}</div>` : '';
        bodyHtml = `${romajiHtml}<div class="yt-history-trans">${highlightFn(item.translation)}</div>`;
      } else {
        bodyHtml = `<div class="yt-history-trans">${highlightFn(item.raw)}</div>`;
      }

      const htmlContent = `<div class="yt-history-meta">${timeBadgeHtml}<div class="yt-history-row-actions">${copyBtnHtml}${glossaryBtnHtml}</div></div><div class="yt-history-body">${bodyHtml}</div>`;
      Object.defineProperty(item, '_rowHtml', { value: htmlContent, writable: true, enumerable: false, configurable: true });
      Object.defineProperty(item, '_rowCacheKey', { value: rowCacheKey, writable: true, enumerable: false, configurable: true });
      return htmlContent;
    };

    const hiddenOlderCount = Math.max(0, visibleItems.length - historyRenderWindow);
    const renderItems = hiddenOlderCount > 0 ? visibleItems.slice(hiddenOlderCount) : visibleItems;
    const expectedChildren = renderItems.length + (hiddenOlderCount > 0 ? 1 : 0);

    let domOffset = 0;
    if (hiddenOlderCount > 0) {
      let moreEl = historyContent.children[0];
      if (!moreEl || moreEl.className !== 'yt-history-load-more') {
        moreEl = document.createElement('div');
        if (historyContent.children.length > 0 && typeof historyContent.insertBefore === 'function') {
          historyContent.insertBefore(moreEl, historyContent.children[0]);
        } else if (Array.isArray(historyContent.children) && historyContent.children.length > 0) {
          historyContent.children.unshift(moreEl);
        } else {
          historyContent.appendChild(moreEl);
        }
      }
      const moreHtml = `<button type="button" class="yt-history-load-more-btn">▲ +${Math.min(hiddenOlderCount, DEFAULT_RENDER_WINDOW)} / ${hiddenOlderCount}</button>`;
      moreEl.className = 'yt-history-load-more';
      if (!moreEl.dataset) moreEl.dataset = {};
      if (moreEl.dataset.cachedHtml !== moreHtml) {
        moreEl.textContent = '';
        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'yt-history-load-more-btn';
        moreBtn.textContent = `▲ +${Math.min(hiddenOlderCount, DEFAULT_RENDER_WINDOW)} / ${hiddenOlderCount}`;
        moreEl.appendChild(moreBtn);
        moreEl.dataset.cachedHtml = moreHtml;
      }
      domOffset = 1;
    } else if (historyContent.children.length > 0 && historyContent.children[0].className === 'yt-history-load-more') {
      removeFirstChildSafe(historyContent);
    }

    // Preserve O(1) DOM stability when >200 rows slide forward by dropping only evicted head row(s)
    if (renderItems.length > 0 && historyContent.children.length > domOffset + 1) {
      const firstExpectedHtml = getRowHtml(renderItems[0]);
      const headEl = historyContent.children[domOffset];
      if (headEl && (!headEl.dataset || headEl.dataset.cachedHtml !== firstExpectedHtml)) {
        const maxShift = Math.min(4, historyContent.children.length - domOffset - 1);
        for (let shift = 1; shift <= maxShift; shift++) {
          const probe = historyContent.children[domOffset + shift];
          if (probe && probe.dataset && probe.dataset.cachedHtml === firstExpectedHtml) {
            for (let r = 0; r < shift; r++) {
              removeChildAtSafe(historyContent, domOffset);
            }
            break;
          }
        }
      }
    }

    // Sync DOM node count with rendered window length
    while (historyContent.children.length > expectedChildren) {
      removeChildAtSafe(historyContent, historyContent.children.length - 1);
    }

    for (let i = 0; i < renderItems.length; i++) {
      const item = renderItems[i];
      let child = historyContent.children[i + domOffset];
      const htmlContent = getRowHtml(item);

      if (!child) {
        child = document.createElement('div');
        historyContent.appendChild(child);
      }

      const isLatestOverall = (!normalizedQuery && i === renderItems.length - 1);
      child.className = 'yt-history-line' + (isLatestOverall ? ' latest' : '');
      if (!child.dataset) child.dataset = {};
      const entryIdStr = item.id !== undefined && item.id !== null ? String(item.id) : '';
      child.dataset.entryId = entryIdStr;

      if (child.dataset.cachedHtml !== htmlContent) {
        const activeForm = (typeof child.querySelector === 'function') ? child.querySelector('.yt-history-glossary-form') : null;
        const formEntryId = (activeForm && activeForm.dataset && activeForm.dataset.entryId) ? activeForm.dataset.entryId : '';
        const shouldKeepForm = Boolean(activeForm && (!formEntryId || !entryIdStr || formEntryId === entryIdStr));
        const activeFocus = (shouldKeepForm && typeof document !== 'undefined') ? document.activeElement : null;
        if (activeForm && typeof activeForm.remove === 'function') {
          activeForm.remove();
        }
        const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
        if (commonApi && typeof commonApi.renderSafeNodes === 'function') {
          commonApi.renderSafeNodes(child, htmlContent);
        } else {
          child.textContent = String(htmlContent == null ? '' : htmlContent);
          if (typeof Reflect === 'object' && 'innerHTML' in child) {
            Reflect.set(child, 'innerHTML', String(htmlContent == null ? '' : htmlContent));
          }
        }
        child.dataset.cachedHtml = htmlContent;
        if (shouldKeepForm && typeof child.appendChild === 'function') {
          child.appendChild(activeForm);
          if (activeFocus && typeof activeForm.contains === 'function' && activeForm.contains(activeFocus) && typeof activeFocus.focus === 'function') {
            activeFocus.focus();
          }
        }
      }
    }

    // Pause auto-scroll while user is actively filtering search results
    if (!isHistoryMinimized && !normalizedQuery && isAtBottom) {
      historyContent.scrollTop = historyContent.scrollHeight;
    }
    updateLatestButtonVisibility();
  }

  function extractWordChips(text) {
    if (!text || typeof text !== 'string') return [];
    const tokens = text.trim().split(/\s+/);
    const chips = [];
    for (let i = 0; i < tokens.length; i++) {
      let cleaned = tokens[i]
        .replace(/^[.,!?"'()[\]:;“”‘’]+/g, '')
        .replace(/[.,!?"'()[\]:;“”‘’]+$/g, '')
        .replace(/['’]s$/i, '')
        .replace(/[.,!?"'()[\]:;“”‘’]+$/g, '');
      if (cleaned) chips.push(cleaned);
    }
    return chips;
  }

  function inferPassFallback(sourceText, explicitPass) {
    const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
    if (commonApi && typeof commonApi.inferGlossaryPass === 'function') {
      return commonApi.inferGlossaryPass(sourceText, explicitPass);
    }
    if (explicitPass === 'pre') return 'pre';
    if (explicitPass === 'post') return 'post';
    return /[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/.test(String(sourceText || '')) ? 'pre' : 'post';
  }

  function saveQuickFixGlossaryEntry({ source, target, pass = 'auto' } = {}) {
    const cleanSrc = String(source || '').trim();
    const cleanTgt = String(target || '').trim();
    if (!cleanSrc || !cleanTgt) {
      return { ok: false, reason: 'empty' };
    }
    const cleanPass = (pass === 'pre' || pass === 'post' || pass === 'auto') ? pass : 'auto';
    const existing = (ITL.settings && Array.isArray(ITL.settings.customGlossary)) ? ITL.settings.customGlossary : [];
    const srcLower = cleanSrc.toLowerCase();
    const tgtLower = cleanTgt.toLowerCase();
    if (existing.some((e) => e && String(e.source || '').trim().toLowerCase() === srcLower && String(e.target || '').trim().toLowerCase() === tgtLower && (e.pass || 'auto') === cleanPass)) {
      return { ok: false, reason: 'duplicate' };
    }
    const entry = { source: cleanSrc, target: cleanTgt, pass: cleanPass };
    const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
    const nextGlossary = (commonApi && typeof commonApi.mergeGlossaryEntries === 'function')
      ? commonApi.mergeGlossaryEntries(existing, [entry])
      : [...existing, entry];

    const patch = { glossaryEnabled: true, customGlossary: nextGlossary };
    if (typeof ITL.applySettingsPatch === 'function') {
      ITL.applySettingsPatch(patch);
    } else if (ITL.settings) {
      ITL.settings.glossaryEnabled = true;
      ITL.settings.customGlossary = nextGlossary;
    }
    if (ITL.translator && typeof ITL.translator.clearCache === 'function') {
      ITL.translator.clearCache();
    }
    if (ITL.translator && typeof ITL.translator.cancelVodPrefetch === 'function') {
      ITL.translator.cancelVodPrefetch();
    }
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id && chrome.storage && chrome.storage.local) {
      try { chrome.storage.local.set(patch); } catch (err) {}
    }
    return {
      ok: true,
      entry,
      effectivePass: inferPassFallback(cleanSrc, cleanPass),
      warning: cleanSrc.length > 30 ? 'long_source' : ''
    };
  }

  function openQuickGlossaryForm(lineEl, fallbackRaw, fallbackTrans = '') {
    if (!lineEl || typeof document === 'undefined' || typeof document.createElement !== 'function') return;

    if (historyContent && typeof historyContent.querySelectorAll === 'function') {
      historyContent.querySelectorAll('.yt-history-glossary-form').forEach((f) => {
        if (typeof f.remove === 'function') f.remove();
      });
    }

    const rawText = String(fallbackRaw || '');
    const transText = String(fallbackTrans || '');
    const chips = extractWordChips(transText);
    const hasTransChips = chips.length > 0;
    let sourceMode = hasTransChips ? 'trans' : 'orig';

    let selectedText = '';
    try {
      if (typeof window !== 'undefined' && typeof window.getSelection === 'function') {
        const sel = window.getSelection();
        const selected = sel ? String(sel.toString() || '').trim() : '';
        if (selected && selected.length <= 80) {
          selectedText = selected;
        }
      }
    } catch (e) {}

    const form = document.createElement('div');
    form.className = 'yt-history-glossary-form';
    if (form.dataset) form.dataset.entryId = (lineEl.dataset && lineEl.dataset.entryId) ? lineEl.dataset.entryId : '';
    form.onclick = (e) => { if (e && typeof e.stopPropagation === 'function') e.stopPropagation(); };

    const topRow = document.createElement('div');
    topRow.className = 'yt-hg-top-row';

    const stageHintEl = document.createElement('span');
    stageHintEl.className = 'yt-hg-stage-hint';

    const sourceToggle = document.createElement('div');
    sourceToggle.className = 'yt-hg-source-toggle';

    const btnSrcTrans = document.createElement('button');
    btnSrcTrans.type = 'button';
    btnSrcTrans.className = 'yt-hg-src-btn' + (sourceMode === 'trans' ? ' is-active' : '');
    btnSrcTrans.textContent = getLocaleText('lblHistorySourceTrans', 'Translated');

    const btnSrcOrig = document.createElement('button');
    btnSrcOrig.type = 'button';
    btnSrcOrig.className = 'yt-hg-src-btn' + (sourceMode === 'orig' ? ' is-active' : '');
    btnSrcOrig.textContent = getLocaleText('lblHistorySourceOrig', 'Original');

    sourceToggle.appendChild(btnSrcTrans);
    sourceToggle.appendChild(btnSrcOrig);
    topRow.appendChild(stageHintEl);
    topRow.appendChild(sourceToggle);

    const chipsWrap = document.createElement('div');
    chipsWrap.className = 'yt-hg-chips-wrap';
    chipsWrap.style.display = (hasTransChips && sourceMode === 'trans') ? 'flex' : 'none';

    const inputsRow = document.createElement('div');
    inputsRow.className = 'yt-hg-inputs-row';

    const srcInput = document.createElement('input');
    srcInput.type = 'text';
    srcInput.className = 'yt-hg-input yt-hg-source';
    srcInput.value = selectedText || (sourceMode === 'orig' ? rawText : '');
    srcInput.placeholder = getLocaleText('phGlossarySource', 'Source word...');

    const arrow = document.createElement('span');
    arrow.className = 'yt-hg-arrow';
    arrow.textContent = '→';

    const tgtInput = document.createElement('input');
    tgtInput.type = 'text';
    tgtInput.className = 'yt-hg-input yt-hg-target';
    tgtInput.placeholder = getLocaleText('phGlossaryTarget', 'Replacement...');

    const passSelect = document.createElement('select');
    passSelect.className = 'yt-hg-pass';
    const optAuto = document.createElement('option');
    optAuto.value = 'auto';
    optAuto.textContent = getLocaleText('lblPassAuto', 'Auto');
    const optPost = document.createElement('option');
    optPost.value = 'post';
    optPost.textContent = getLocaleText('lblPassAfterTl', 'After TL');
    const optPre = document.createElement('option');
    optPre.value = 'pre';
    optPre.textContent = getLocaleText('lblPassBeforeTl', 'Before TL');
    passSelect.appendChild(optAuto);
    passSelect.appendChild(optPost);
    passSelect.appendChild(optPre);
    passSelect.value = 'auto';

    const hintEl = document.createElement('div');
    hintEl.className = 'yt-history-fix-hint';

    const updateStageHint = () => {
      const mode = passSelect.value || 'auto';
      const eff = inferPassFallback(srcInput.value, mode);
      const effLabel = eff === 'pre'
        ? getLocaleText('lblPassBeforeTl', 'Before TL')
        : getLocaleText('lblPassAfterTl', 'After TL');
      stageHintEl.textContent = mode === 'auto'
        ? `${getLocaleText('lblPassAuto', 'Auto')} · ${effLabel}`
        : effLabel;
    };

    const updateHint = () => {
      const len = (srcInput.value || '').trim().length;
      if (len > 30) {
        hintEl.textContent = getLocaleText('hintFixLoreLong', 'Tip: trim to the key phrase (<=30 chars)');
        hintEl.style.display = 'block';
      } else {
        hintEl.textContent = '';
        hintEl.style.display = 'none';
      }
      updateStageHint();
    };

    let selStart = -1;
    let selEnd = -1;
    const chipButtons = [];

    const syncChipVisuals = () => {
      for (let i = 0; i < chipButtons.length; i++) {
        const b = chipButtons[i];
        const active = (selStart !== -1 && i >= selStart && i <= selEnd);
        if (b.classList) b.classList.toggle('is-active', active);
      }
    };

    chips.forEach((chipText, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'yt-hg-chip';
      btn.textContent = chipText;
      btn.onclick = (e) => {
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
        if (selStart === -1) {
          selStart = idx;
          selEnd = idx;
        } else if (idx === selStart && idx === selEnd) {
          selStart = -1;
          selEnd = -1;
        } else if (idx === selStart) {
          selStart = idx + 1;
        } else if (idx === selEnd) {
          selEnd = idx - 1;
        } else if (idx === selStart - 1) {
          selStart = idx;
        } else if (idx === selEnd + 1) {
          selEnd = idx;
        } else {
          selStart = idx;
          selEnd = idx;
        }
        syncChipVisuals();
        if (selStart !== -1) {
          srcInput.value = chips.slice(selStart, selEnd + 1).join(' ');
          passSelect.value = 'auto';
          updateHint();
          if (typeof tgtInput.focus === 'function') tgtInput.focus();
        } else {
          srcInput.value = '';
          updateHint();
        }
      };
      chipButtons.push(btn);
      chipsWrap.appendChild(btn);
    });

    btnSrcTrans.onclick = (e) => {
      if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
      sourceMode = 'trans';
      if (btnSrcTrans.classList) btnSrcTrans.classList.add('is-active');
      if (btnSrcOrig.classList) btnSrcOrig.classList.remove('is-active');
      if (hasTransChips) chipsWrap.style.display = 'flex';
      srcInput.value = selStart !== -1 ? chips.slice(selStart, selEnd + 1).join(' ') : '';
      passSelect.value = 'auto';
      updateHint();
    };

    btnSrcOrig.onclick = (e) => {
      if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
      sourceMode = 'orig';
      if (btnSrcOrig.classList) btnSrcOrig.classList.add('is-active');
      if (btnSrcTrans.classList) btnSrcTrans.classList.remove('is-active');
      chipsWrap.style.display = 'none';
      srcInput.value = rawText;
      passSelect.value = 'pre';
      updateHint();
    };

    if (typeof srcInput.addEventListener === 'function') {
      srcInput.addEventListener('input', updateHint);
    }
    if (typeof passSelect.addEventListener === 'function') {
      passSelect.addEventListener('change', updateStageHint);
    }
    updateHint();

    const doSave = () => {
      const res = saveQuickFixGlossaryEntry({
        source: srcInput.value,
        target: tgtInput.value,
        pass: passSelect.value || 'auto'
      });
      if (!res.ok) return;
      const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
      if (res.effectivePass === 'post' && commonApi && typeof commonApi.applyGlossaryPostTranslate === 'function') {
        const transEl = (typeof lineEl.querySelector === 'function') ? lineEl.querySelector('.yt-history-trans') : null;
        if (transEl && typeof transEl.textContent === 'string' && transEl.textContent) {
          transEl.textContent = commonApi.applyGlossaryPostTranslate(transEl.textContent, [res.entry], []);
        }
      }
      if (typeof form.remove === 'function') form.remove();
      const savedBadge = document.createElement('span');
      savedBadge.className = 'yt-history-fix-saved';
      savedBadge.textContent = getLocaleText('lblFixLoreSaved', 'Saved');
      lineEl.appendChild(savedBadge);
      setTimeout(() => {
        if (typeof savedBadge.remove === 'function') savedBadge.remove();
      }, 1500);
    };

    const handleFormKey = (e) => {
      stopPlayerKeys(e);
      if (e && e.key === 'Escape') {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        if (typeof form.remove === 'function') form.remove();
      } else if (e && e.key === 'Enter' && e.target === tgtInput) {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        doSave();
      }
    };

    [srcInput, tgtInput, passSelect].forEach((inp) => {
      if (typeof inp.addEventListener === 'function') {
        inp.addEventListener('keydown', handleFormKey);
        inp.addEventListener('keyup', stopPlayerKeys);
        inp.addEventListener('keypress', stopPlayerKeys);
      }
    });

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'yt-hg-btn yt-hg-save';
    saveBtn.textContent = getLocaleText('btnSaveShort', 'Save');
    saveBtn.onclick = (e) => {
      if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
      doSave();
    };

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'yt-hg-btn yt-hg-cancel';
    cancelBtn.textContent = '✕';
    cancelBtn.onclick = (e) => {
      if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
      if (typeof form.remove === 'function') form.remove();
    };

    inputsRow.appendChild(srcInput);
    inputsRow.appendChild(arrow);
    inputsRow.appendChild(tgtInput);
    inputsRow.appendChild(passSelect);
    inputsRow.appendChild(saveBtn);
    inputsRow.appendChild(cancelBtn);

    form.appendChild(topRow);
    form.appendChild(chipsWrap);
    form.appendChild(inputsRow);
    form.appendChild(hintEl);
    lineEl.appendChild(form);
    if ((srcInput.value || '').trim()) {
      if (typeof tgtInput.focus === 'function') tgtInput.focus();
    } else if (typeof srcInput.focus === 'function') {
      srcInput.focus();
    }
  }

  function setSearchQuery(q) {
    searchQuery = String(q || '');
    if (searchInputEl) searchInputEl.value = searchQuery;
    if (searchClearBtnEl) searchClearBtnEl.style.display = searchQuery ? 'flex' : 'none';
    if (historyContent && typeof historyContent.querySelectorAll === 'function') {
      historyContent.querySelectorAll('.yt-history-glossary-form').forEach((f) => {
        if (typeof f.remove === 'function') f.remove();
      });
    }
    renderHistory();
  }

  function resetEntries() {
    subtitleHistory = [];
    searchQuery = '';
    historyRenderWindow = DEFAULT_RENDER_WINDOW;
    if (searchInputEl) searchInputEl.value = '';
    if (searchClearBtnEl) searchClearBtnEl.style.display = 'none';
    if (exportMenuEl) exportMenuEl.style.display = 'none';
    if (historyOverlay && historyContent) {
      renderHistory();
    }
  }

  function clearHistory() {
    subtitleHistory = [];
    searchQuery = '';
    historyRenderWindow = DEFAULT_RENDER_WINDOW;
    let existingOverlay = document.getElementById('yt-smart-translate-history');
    if (existingOverlay) {
      existingOverlay.remove();
    }
    historyOverlay = null;
    historyContent = null;
    searchInputEl = null;
    searchClearBtnEl = null;
    exportMenuEl = null;
    latestBtnEl = null;
  }

  ITL.history = {
    ensureOverlay: ensureHistoryOverlay,
    ensureInBounds: ensureInBounds,
    updatePositioningMode: updatePositioningMode,
    updateLocaleStrings: updateLocaleStrings,
    syncAccent: syncAccent,
    update: updateHistory,
    render: renderHistory,
    clear: clearHistory,
    resetEntries: resetEntries,
    setSearchQuery: setSearchQuery,
    seekToVideoTime: seekToVideoTime,
    formatTimestamp: formatTimestamp,
    formatHistoryExport: formatHistoryExport,
    formatHistoryRowCopyText: formatHistoryRowCopyText,
    saveQuickFixGlossaryEntry: saveQuickFixGlossaryEntry,
    extractWordChips: extractWordChips,
    openQuickGlossaryForm: openQuickGlossaryForm,
    get overlay() { return historyOverlay; },
    get content() { return historyContent; },
    get list() { return subtitleHistory; },
    get searchQuery() { return searchQuery; }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      ensureOverlay: ensureHistoryOverlay,
      ensureHistoryOverlay,
      ensureInBounds,
      updatePositioningMode,
      updateLocaleStrings,
      update: updateHistory,
      updateHistory,
      render: renderHistory,
      renderHistory,
      clear: clearHistory,
      clearHistory,
      resetEntries,
      setSearchQuery,
      seekToVideoTime,
      formatTimestamp,
      formatHistoryExport,
      formatHistoryRowCopyText,
      extractWordChips,
      saveQuickFixGlossaryEntry,
      openQuickGlossaryForm,
      get list() { return subtitleHistory; },
      get overlay() { return historyOverlay; },
      get content() { return historyContent; },
      get searchQuery() { return searchQuery; }
    };
  }
})(window.ImmerseTL);
