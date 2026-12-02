// content/history.js - Interactive timestamped subtitle transcript history, search & multi-format export

if (typeof window === 'undefined') {
  global.window = {};
}
window.ImmerseTL = window.ImmerseTL || {};

(function (ITL) {
  let subtitleHistory = [];
  const MAX_HISTORY = 3000;
  let historyOverlay = null;
  let historyContent = null;
  let searchInputEl = null;
  let searchClearBtnEl = null;
  let exportMenuEl = null;
  let isHistoryMinimized = false;
  let searchQuery = '';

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

  function getCurrentVideoTimeSec() {
    if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return null;
    const video = document.querySelector('video');
    if (!video || !Number.isFinite(video.currentTime) || video.currentTime < 0) return null;
    // Skip non-DVR live streams where duration is Infinity and seekable range is tiny
    if (!Number.isFinite(video.duration) && (!video.seekable || video.seekable.length === 0)) return null;
    return Math.floor(video.currentTime);
  }

  function seekToVideoTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return false;
    if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return false;
    const video = document.querySelector('video');
    if (!video) return false;
    try {
      // Discard any in-flight cue timers from the previous playback position
      // so stale captions cannot be stamped with the newly seeked timestamp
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
    URL.revokeObjectURL(url);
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

    if (searchInputEl) {
      searchInputEl.placeholder = getLocaleText('logSearchPlaceholder', '🔍 Search transcript...');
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

  function getTargetContainer() {
    const isFree = ITL.settings ? (ITL.settings.isFreeFloating === true) : false;
    return isFree ? document.body : (document.querySelector('.html5-video-player') || document.querySelector('#movie_player') || document.body);
  }

  function updatePositioningMode() {
    if (historyOverlay) {
      const container = getTargetContainer();
      if (historyOverlay.parentElement !== container) {
        container.appendChild(historyOverlay);
      }
      const isFree = ITL.settings ? (ITL.settings.isFreeFloating === true) : false;
      historyOverlay.style.position = isFree ? 'fixed' : 'absolute';
    }
  }

  function isDetached(el) {
    return Boolean(el && el.isConnected === false);
  }

  function ensureInBounds() {
    if (!historyOverlay || typeof historyOverlay.getBoundingClientRect !== 'function') return;
    const isFree = ITL.settings ? (ITL.settings.isFreeFloating === true) : false;
    let boundsRect = null;
    if (isFree) {
      if (typeof window !== 'undefined' && window.innerWidth && window.innerHeight) {
        boundsRect = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight, width: window.innerWidth, height: window.innerHeight };
      }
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
      return historyOverlay;
    }

    if (isDetached(historyOverlay)) {
      historyOverlay = null;
      historyContent = null;
    }

    let existing = document.getElementById('yt-smart-translate-history');
    if (existing) {
      historyOverlay = existing;
      historyContent = document.getElementById('yt-history-content');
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

  function createHistoryOverlay(container) {
    let existing = document.getElementById('yt-smart-translate-history');
    if (existing) {
      historyOverlay = existing;
      historyContent = document.getElementById('yt-history-content');
      return historyOverlay;
    }

    historyOverlay = document.createElement('div');
    historyOverlay.id = 'yt-smart-translate-history';
    historyOverlay.style.display = (ITL.settings && ITL.settings.showHistory) ? 'flex' : 'none';
    historyOverlay.style.setProperty('--drag-x', (ITL.settings ? ITL.settings.historyDragX : 0) + 'px');
    historyOverlay.style.setProperty('--drag-y', (ITL.settings ? ITL.settings.historyDragY : 0) + 'px');

    updatePositioningMode();

    // Header Container
    const headerContainer = document.createElement('div');
    headerContainer.className = 'yt-history-header-container';

    const headerLeft = document.createElement('div');
    headerLeft.style.display = 'flex';
    headerLeft.style.alignItems = 'center';
    headerLeft.style.gap = '6px';

    const headerIcon = document.createElement('span');
    headerIcon.textContent = '📜';
    headerIcon.style.fontSize = '12px';

    const headerTitle = document.createElement('div');
    headerTitle.className = 'yt-history-header-title';
    headerTitle.textContent = getLocaleText('logTitle', 'SUBTITLE HISTORY');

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
    exportBtn.textContent = '💾';
    exportBtn.title = getLocaleText('btnHistoryExport', 'Export History');
    exportBtn.onclick = (e) => {
      if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
      if (subtitleHistory.length === 0) return;
      exportMenuEl.style.display = exportMenuEl.style.display === 'none' ? 'flex' : 'none';
    };

    // Clear Button
    const clearBtn = document.createElement('button');
    clearBtn.className = 'yt-history-btn yt-history-clear-btn';
    clearBtn.textContent = '🗑️';
    clearBtn.title = getLocaleText('btnHistoryClear', 'Clear History');
    clearBtn.onclick = (e) => {
      if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
      subtitleHistory = [];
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
    };

    // Close Button (X)
    const closeBtn = document.createElement('button');
    closeBtn.className = 'yt-history-btn yt-history-close-btn';
    closeBtn.innerHTML = '&times;';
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

    searchInputEl = document.createElement('input');
    searchInputEl.type = 'text';
    searchInputEl.className = 'yt-history-search-input';
    searchInputEl.placeholder = getLocaleText('logSearchPlaceholder', '🔍 Search transcript...');
    searchInputEl.value = searchQuery;

    // Prevent YouTube single-key shortcuts (k, f, m, j, l, space) while typing in search
    searchInputEl.onkeydown = stopPlayerKeys;
    searchInputEl.onkeyup = stopPlayerKeys;
    searchInputEl.onkeypress = stopPlayerKeys;
    if (typeof searchInputEl.addEventListener === 'function') {
      searchInputEl.addEventListener('keydown', stopPlayerKeys);
      searchInputEl.addEventListener('keyup', stopPlayerKeys);
      searchInputEl.addEventListener('keypress', stopPlayerKeys);
    }

    searchClearBtnEl = document.createElement('button');
    searchClearBtnEl.className = 'yt-history-search-clear';
    searchClearBtnEl.textContent = '×';
    searchClearBtnEl.style.display = searchQuery ? 'flex' : 'none';

    const onSearchChange = () => {
      searchQuery = searchInputEl.value || '';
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
      if (searchInputEl) searchInputEl.value = '';
      searchClearBtnEl.style.display = 'none';
      renderHistory();
    };

    searchWrap.appendChild(searchInputEl);
    searchWrap.appendChild(searchClearBtnEl);
    historyOverlay.appendChild(searchWrap);

    // Content Container
    historyContent = document.createElement('div');
    historyContent.id = 'yt-history-content';

    // Single delegated listener for timestamp jump pills & Quick-Add Glossary (+📖)
    const handleContentClick = (e) => {
      if (!e || !e.target) return;
      const target = e.target;
      const timeBtn = (target.classList && target.classList.contains('yt-history-time-btn'))
        ? target
        : (typeof target.closest === 'function' ? target.closest('.yt-history-time-btn') : null);
      if (timeBtn && timeBtn.dataset && timeBtn.dataset.time !== undefined) {
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
        seekToVideoTime(Number(timeBtn.dataset.time));
        return;
      }

      const glossaryBtn = (target.classList && target.classList.contains('yt-history-glossary-btn'))
        ? target
        : (typeof target.closest === 'function' ? target.closest('.yt-history-glossary-btn') : null);
      if (glossaryBtn) {
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
        const lineEl = (typeof glossaryBtn.closest === 'function') ? glossaryBtn.closest('.yt-history-line') : null;
        openQuickGlossaryForm(lineEl, glossaryBtn.dataset ? glossaryBtn.dataset.raw : '');
      }
    };
    historyContent.onclick = handleContentClick;
    if (typeof historyContent.addEventListener === 'function') {
      historyContent.addEventListener('click', handleContentClick);
    }

    historyOverlay.appendChild(historyContent);

    container.appendChild(historyOverlay);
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
    return a.startsWith(b) || b.startsWith(a) || a.includes(b) || b.includes(a);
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

    const distanceFromBottom = historyContent.scrollHeight - historyContent.scrollTop - historyContent.clientHeight;
    const isAtBottom = distanceFromBottom < 35;

    const normalizedQuery = searchQuery.trim().toLowerCase();
    const visibleItems = normalizedQuery
      ? subtitleHistory.filter(item => matchesSearchQuery(item, normalizedQuery))
      : subtitleHistory;

    const removeFirstChildSafe = (parent) => {
      if (typeof parent.removeChild === 'function') {
        parent.removeChild(parent.children[0]);
      } else if (Array.isArray(parent.children)) {
        parent.children.shift();
      }
    };

    const emptyDiv = historyContent.querySelector ? historyContent.querySelector('.yt-history-empty') : null;
    if (emptyDiv && typeof emptyDiv.remove === 'function') emptyDiv.remove();
    while (historyContent.children && historyContent.children.length > 0 && historyContent.children[0].className === 'yt-history-empty') {
      removeFirstChildSafe(historyContent);
    }

    if (visibleItems.length === 0) {
      while (historyContent.children && historyContent.children.length > 0) {
        removeFirstChildSafe(historyContent);
      }
      historyContent.innerHTML = '';
      const emptyDivNew = document.createElement('div');
      emptyDivNew.className = 'yt-history-empty';
      emptyDivNew.textContent = normalizedQuery
        ? getLocaleText('logNoMatch', 'No matching subtitles found.')
        : getLocaleText('logEmpty', 'Waiting for video subtitles...');
      historyContent.appendChild(emptyDivNew);
      return;
    }

    const highlightFn = (ITL.translator && ITL.translator.highlightSafeText) ? ITL.translator.highlightSafeText : (t => t);
    const jumpTipPrefix = getLocaleText('tipHistoryJump', 'Jump to');
    const quickGlossaryTip = getLocaleText('tipHistoryGlossary', 'Add word to Custom Glossary');

    // Sync DOM node count with visibleItems length
    while (historyContent.children.length > visibleItems.length) {
      removeFirstChildSafe(historyContent);
    }

    for (let i = 0; i < visibleItems.length; i++) {
      const item = visibleItems[i];
      let child = historyContent.children[i];

      const timeBadgeHtml = (item.formattedTime && Number.isFinite(item.timeSec))
        ? `<button type="button" class="yt-history-time-btn" data-time="${item.timeSec}" title="${jumpTipPrefix} ${item.formattedTime}">▶ ${item.formattedTime}</button>`
        : '';
      const safeRawAttr = String(item.raw || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const glossaryBtnHtml = `<button type="button" class="yt-history-glossary-btn" data-raw="${safeRawAttr}" title="${quickGlossaryTip}">+📖</button>`;

      let bodyHtml = '';
      if (item.translation) {
        const romajiHtml = item.romaji ? `<div class="yt-history-romaji">${highlightFn(item.romaji)}</div>` : '';
        bodyHtml = `${romajiHtml}<div class="yt-history-trans">${highlightFn(item.translation)}</div>`;
      } else {
        bodyHtml = `<div class="yt-history-trans">${highlightFn(item.raw)}</div>`;
      }

      const htmlContent = `<div class="yt-history-meta">${timeBadgeHtml}${glossaryBtnHtml}</div><div class="yt-history-body">${bodyHtml}</div>`;

      if (!child) {
        child = document.createElement('div');
        historyContent.appendChild(child);
      }

      const isLatestOverall = (!normalizedQuery && i === visibleItems.length - 1);
      child.className = 'yt-history-line' + (isLatestOverall ? ' latest' : '');

      if (child.dataset.cachedHtml !== htmlContent) {
        child.innerHTML = htmlContent;
        child.dataset.cachedHtml = htmlContent;
      }
    }

    // Pause auto-scroll while user is actively filtering search results
    if (!isHistoryMinimized && !normalizedQuery && isAtBottom) {
      historyContent.scrollTop = historyContent.scrollHeight;
    }
  }

  function openQuickGlossaryForm(lineEl, fallbackRaw) {
    if (!lineEl || typeof document === 'undefined' || typeof document.createElement !== 'function') return;

    // Remove any existing inline form in history panel
    if (historyContent && typeof historyContent.querySelectorAll === 'function') {
      historyContent.querySelectorAll('.yt-history-glossary-form').forEach((f) => {
        if (typeof f.remove === 'function') f.remove();
      });
    }

    let initialSource = fallbackRaw || '';
    try {
      if (typeof window !== 'undefined' && typeof window.getSelection === 'function') {
        const sel = window.getSelection();
        const selected = sel ? String(sel.toString() || '').trim() : '';
        if (selected && selected.length <= 80) {
          initialSource = selected;
        }
      }
    } catch (e) {}

    const form = document.createElement('div');
    form.className = 'yt-history-glossary-form';
    form.onclick = (e) => { if (e && typeof e.stopPropagation === 'function') e.stopPropagation(); };

    const srcInput = document.createElement('input');
    srcInput.type = 'text';
    srcInput.className = 'yt-hg-input yt-hg-source';
    srcInput.value = initialSource;
    srcInput.placeholder = getLocaleText('phGlossarySource', 'Source word...');

    const arrow = document.createElement('span');
    arrow.className = 'yt-hg-arrow';
    arrow.textContent = '→';

    const tgtInput = document.createElement('input');
    tgtInput.type = 'text';
    tgtInput.className = 'yt-hg-input yt-hg-target';
    tgtInput.placeholder = getLocaleText('phGlossaryTarget', 'Replacement...');

    [srcInput, tgtInput].forEach((inp) => {
      if (typeof inp.addEventListener === 'function') {
        inp.addEventListener('keydown', stopPlayerKeys);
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
      const source = (srcInput.value || '').trim();
      const target = (tgtInput.value || '').trim();
      if (!source || !target) return;

      const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
      const existing = (ITL.settings && Array.isArray(ITL.settings.customGlossary)) ? ITL.settings.customGlossary : [];
      const nextGlossary = (commonApi && typeof commonApi.mergeGlossaryEntries === 'function')
        ? commonApi.mergeGlossaryEntries(existing, [{ source, target }])
        : [...existing, { source, target }];

      const patch = { glossaryEnabled: true, customGlossary: nextGlossary };
      if (typeof ITL.applySettingsPatch === 'function') {
        ITL.applySettingsPatch(patch);
      }
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id && chrome.storage && chrome.storage.local) {
        try { chrome.storage.local.set(patch); } catch (err) {}
      }
      if (typeof form.remove === 'function') form.remove();
    };

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'yt-hg-btn yt-hg-cancel';
    cancelBtn.textContent = '✕';
    cancelBtn.onclick = (e) => {
      if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
      if (typeof form.remove === 'function') form.remove();
    };

    form.appendChild(srcInput);
    form.appendChild(arrow);
    form.appendChild(tgtInput);
    form.appendChild(saveBtn);
    form.appendChild(cancelBtn);
    lineEl.appendChild(form);
    if (typeof tgtInput.focus === 'function') tgtInput.focus();
  }

  function setSearchQuery(q) {
    searchQuery = String(q || '');
    if (searchInputEl) searchInputEl.value = searchQuery;
    if (searchClearBtnEl) searchClearBtnEl.style.display = searchQuery ? 'flex' : 'none';
    renderHistory();
  }

  function clearHistory() {
    subtitleHistory = [];
    searchQuery = '';
    let existingOverlay = document.getElementById('yt-smart-translate-history');
    if (existingOverlay) {
      existingOverlay.remove();
    }
    historyOverlay = null;
    historyContent = null;
    searchInputEl = null;
    searchClearBtnEl = null;
    exportMenuEl = null;
  }

  ITL.history = {
    ensureOverlay: ensureHistoryOverlay,
    ensureInBounds: ensureInBounds,
    updatePositioningMode: updatePositioningMode,
    updateLocaleStrings: updateLocaleStrings,
    update: updateHistory,
    render: renderHistory,
    clear: clearHistory,
    setSearchQuery: setSearchQuery,
    seekToVideoTime: seekToVideoTime,
    formatTimestamp: formatTimestamp,
    formatHistoryExport: formatHistoryExport,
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
      setSearchQuery,
      seekToVideoTime,
      formatTimestamp,
      formatHistoryExport,
      get list() { return subtitleHistory; },
      get overlay() { return historyOverlay; },
      get content() { return historyContent; },
      get searchQuery() { return searchQuery; }
    };
  }
})(window.ImmerseTL);
