// content/overlay.js - Subtitle overlay UI rendering, theme styling, and visual updates

window.ImmerseTL = window.ImmerseTL || {};

(function (ITL) {
  let overlayElement = null;
  let currentTextElement = null;
  let miniToolbarEl = null;
  let tbBtnFontDec = null;
  let tbFontValEl = null;
  let tbBtnFontInc = null;
  let tbBtnMode = null;
  let tbBtnLock = null;
  let rateLimitPillEl = null;
  let rateLimitDismissedUntil = 0;
  let isOverlayHovered = false;
  let clearTimeoutId = null;
  let currentText = "";
  let lastCueText = "";
  let lastCueTime = 0;
  let lastDetectedSourceLang = null;
  let lastTransData = null;
  let cueScheduleSeq = 0;
  let lastRenderedSeq = 0;
  let lastRenderedHtml = "";
  let lastAppliedThemeClass = "";
  let rollingHeightHoldTimer = null;
  let nativeCoalesceTimer = null;
  let lastNativeRenderTs = 0;
  const NATIVE_LIVE_COALESCE_MS = 110;
  let consecutivePureForeignLeaks = 0;
  let lastLeakedNativeText = "";
  let lastNativeTrackHealTs = 0;
  const NATIVE_TRACK_HEAL_COOLDOWN_MS = 15000;
  let controlsObserver = null;

  function syncTextElementBaseClasses(theme, wordGlow) {
    if (!currentTextElement) return;
    const nextThemeClass = (theme && theme !== 'default') ? ('theme-' + theme) : '';
    if (currentTextElement.classList && typeof currentTextElement.classList.add === 'function') {
      currentTextElement.classList.add('yt-smart-translate-text');
      const existingClasses = (typeof currentTextElement.classList[Symbol.iterator] === 'function')
        ? Array.from(currentTextElement.classList)
        : String(currentTextElement.className || '').split(/\s+/).filter(Boolean);
      for (const cls of existingClasses) {
        if (cls.startsWith('theme-') && cls !== nextThemeClass) {
          currentTextElement.classList.remove(cls);
        }
      }
      if (lastAppliedThemeClass && lastAppliedThemeClass !== nextThemeClass) {
        currentTextElement.classList.remove(lastAppliedThemeClass);
      }
      if (nextThemeClass) currentTextElement.classList.add(nextThemeClass);
      lastAppliedThemeClass = nextThemeClass;
      if (wordGlow) currentTextElement.classList.add('word-glow-active');
      else currentTextElement.classList.remove('word-glow-active');
    } else {
      currentTextElement.className = 'yt-smart-translate-text' + (nextThemeClass ? ' ' + nextThemeClass : '') + (wordGlow ? ' word-glow-active' : '');
      lastAppliedThemeClass = nextThemeClass;
    }
  }

  function setSubtitleHtmlIfChanged(html) {
    if (!currentTextElement) return false;
    if (lastRenderedHtml === html && Boolean(currentTextElement.innerHTML)) {
      return false;
    }
    if (currentTextElement._typewriterInterval) {
      clearInterval(currentTextElement._typewriterInterval);
      currentTextElement._typewriterInterval = null;
    }
    currentTextElement.innerHTML = html;
    lastRenderedHtml = html;
    return true;
  }

  function stabilizeRollingHeight(isRollingUpdate) {
    if (!isRollingUpdate || !overlayElement || !overlayElement.style) return;
    try {
      const rect = typeof overlayElement.getBoundingClientRect === 'function'
        ? overlayElement.getBoundingClientRect()
        : null;
      const h = rect && Number.isFinite(rect.height) ? Math.round(rect.height) : 0;
      if (h > 24 && h <= 160) {
        overlayElement.style.minHeight = `${h}px`;
        if (rollingHeightHoldTimer) clearTimeout(rollingHeightHoldTimer);
        rollingHeightHoldTimer = setTimeout(() => {
          rollingHeightHoldTimer = null;
          if (overlayElement && overlayElement.style) {
            overlayElement.style.minHeight = '';
          }
        }, 1200);
      }
    } catch (e) {}
  }

  function clearRollingHeightHold() {
    if (rollingHeightHoldTimer) {
      clearTimeout(rollingHeightHoldTimer);
      rollingHeightHoldTimer = null;
    }
    if (nativeCoalesceTimer) {
      clearTimeout(nativeCoalesceTimer);
      nativeCoalesceTimer = null;
    }
    if (overlayElement && overlayElement.style) {
      overlayElement.style.minHeight = '';
    }
    lastRenderedHtml = "";
  }
  const CONTROLS_AVOIDANCE_MARGIN_PX = 12;
  const DEFAULT_CONTROLS_HEIGHT_PX = 52;
  const FONT_STEP_PX = 2;
  const DEFAULT_FONT_MIN = 10;
  const DEFAULT_FONT_MAX = 72;

  const UNLOCKED_ICON_SVG = '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7.5" width="10" height="7" rx="1.8"/><path d="M5.2 7.5V5a2.8 2.8 0 0 1 5.3-1.2"/></svg>';
  const LOCKED_ICON_SVG = '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7.5" width="10" height="7" rx="1.8"/><path d="M5.2 7.5V5a2.8 2.8 0 0 1 5.6 0v2.5"/></svg>';

  function getFontLimits() {
    if (typeof window !== 'undefined' && window.ImmerseTL_Common && window.ImmerseTL_Common.SETTINGS_LIMITS && window.ImmerseTL_Common.SETTINGS_LIMITS.fontSize) {
      return window.ImmerseTL_Common.SETTINGS_LIMITS.fontSize;
    }
    return { min: DEFAULT_FONT_MIN, max: DEFAULT_FONT_MAX };
  }

  function getUiText(key, fallback) {
    const lang = (ITL.settings && ITL.settings.uiLang) || 'en';
    if (typeof window !== 'undefined' && window.ImmerseTL_Locales && typeof window.ImmerseTL_Locales.t === 'function') {
      const val = window.ImmerseTL_Locales.t(key, lang);
      if (val) return val;
    }
    return fallback;
  }

  function persistToolbarPatch(patch) {
    if (!patch) return;
    if (typeof ITL.applySettingsPatch === 'function') {
      ITL.applySettingsPatch(patch);
    } else if (ITL.settings) {
      Object.assign(ITL.settings, patch);
      applyThemeAndStyles(true, false);
    }
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set(patch);
      }
    } catch (e) {}
  }

  function setRateLimitBanner(visible) {
    if (!visible || (ITL.settings && ITL.settings.useNativeTranslation === true)) {
      if (rateLimitPillEl && typeof rateLimitPillEl.remove === 'function') {
        rateLimitPillEl.remove();
      }
      rateLimitPillEl = null;
      return;
    }
    if (Date.now() < rateLimitDismissedUntil) return;
    if (!overlayElement || typeof document === 'undefined' || typeof document.createElement !== 'function') return;

    if (!rateLimitPillEl || (rateLimitPillEl.isConnected === false)) {
      const existing = overlayElement.querySelector ? overlayElement.querySelector('.itl-rate-limit-pill') : null;
      if (existing && typeof existing.remove === 'function') existing.remove();

      const pill = document.createElement('div');
      pill.id = 'itl-rate-limit-pill';
      pill.className = 'itl-rate-limit-pill';
      if (typeof pill.addEventListener === 'function') {
        ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick'].forEach((evName) => {
          pill.addEventListener(evName, (e) => {
            if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
          });
        });
      }

      const labelSpan = document.createElement('span');
      labelSpan.className = 'itl-rl-text';
      labelSpan.textContent = getUiText('rateLimitPill', '⚠️ Translate limited');

      const switchBtn = document.createElement('button');
      switchBtn.type = 'button';
      switchBtn.className = 'itl-rl-switch';
      switchBtn.textContent = getUiText('rateLimitSwitchBtn', 'Switch to YT Instant');
      if (typeof switchBtn.addEventListener === 'function') {
        switchBtn.addEventListener('click', (e) => {
          if (e && typeof e.preventDefault === 'function') e.preventDefault();
          if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
          persistToolbarPatch({ useNativeTranslation: true });
          setRateLimitBanner(false);
        });
      }

      const dismissBtn = document.createElement('button');
      dismissBtn.type = 'button';
      dismissBtn.className = 'itl-rl-dismiss';
      dismissBtn.textContent = '✕';
      if (typeof dismissBtn.addEventListener === 'function') {
        dismissBtn.addEventListener('click', (e) => {
          if (e && typeof e.preventDefault === 'function') e.preventDefault();
          if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
          rateLimitDismissedUntil = Date.now() + (3 * 60 * 1000);
          setRateLimitBanner(false);
        });
      }

      pill.appendChild(labelSpan);
      pill.appendChild(switchBtn);
      pill.appendChild(dismissBtn);
      overlayElement.appendChild(pill);
      rateLimitPillEl = pill;
    }
  }

  function updateMiniToolbarPlacement() {
    if (!overlayElement || !miniToolbarEl || typeof overlayElement.getBoundingClientRect !== 'function') return;
    const container = getTargetContainer();
    const containerTop = (container && container !== document.body && typeof container.getBoundingClientRect === 'function')
      ? container.getBoundingClientRect().top
      : 0;
    const overlayTop = overlayElement.getBoundingClientRect().top;
    if (overlayTop - containerTop < 44) {
      miniToolbarEl.classList.add('toolbar-below');
    } else {
      miniToolbarEl.classList.remove('toolbar-below');
    }
  }

  function isOverlayInShortsMode() {
    return Boolean(overlayElement && overlayElement.classList && overlayElement.classList.contains('itl-shorts-mode'));
  }

  function isOverlayInFullscreen() {
    return Boolean(typeof document !== 'undefined' && document.fullscreenElement);
  }

  function isOverlayInTheaterMode() {
    if (isOverlayInFullscreen() || isOverlayInShortsMode()) return false;
    return Boolean(typeof document !== 'undefined' && typeof document.querySelector === 'function' && document.querySelector('ytd-watch-flexy[theater]'));
  }

  function getActivePlayerMode() {
    if (isOverlayInShortsMode()) return 'shorts';
    if (isOverlayInFullscreen()) return 'fullscreen';
    if (isOverlayInTheaterMode()) return 'theater';
    return 'default';
  }

  function getActiveFontSize(s) {
    const cfg = s || ITL.settings || {};
    const base = typeof cfg.fontSize === 'number' ? cfg.fontSize : 28;
    const mode = getActivePlayerMode();
    if (mode === 'shorts') {
      return typeof cfg.shortsFontSize === 'number' ? cfg.shortsFontSize : 18;
    }
    if (mode === 'fullscreen') {
      return (typeof cfg.fullscreenFontSize === 'number' && Number.isFinite(cfg.fullscreenFontSize))
        ? cfg.fullscreenFontSize
        : Math.min(72, Math.round(base * 1.25));
    }
    if (mode === 'theater') {
      return (typeof cfg.theaterFontSize === 'number' && Number.isFinite(cfg.theaterFontSize))
        ? cfg.theaterFontSize
        : base;
    }
    return base;
  }

  function getActiveDragOffset(s) {
    const cfg = s || ITL.settings || {};
    const mode = getActivePlayerMode();
    if (mode === 'shorts') return { x: cfg.shortsDragX || 0, y: cfg.shortsDragY || 0 };
    if (mode === 'fullscreen') return { x: cfg.fullscreenDragX || 0, y: cfg.fullscreenDragY || 0 };
    return { x: cfg.dragX || 0, y: cfg.dragY || 0 };
  }

  function getActiveTranslateMode(s) {
    const cfg = s || ITL.settings || {};
    if (isOverlayInShortsMode() && (cfg.shortsTranslateMode === 'default' || cfg.shortsTranslateMode === 'dual')) {
      return cfg.shortsTranslateMode;
    }
    return cfg.translateMode || 'default';
  }

  let lastToolbarStateKey = '';

  function syncMiniToolbar() {
    const s = ITL.settings || {};
    const limits = getFontLimits();
    const rawSize = getActiveFontSize(s);
    const fontSize = Math.min(Math.max(rawSize, limits.min), limits.max);
    const activeMode = getActiveTranslateMode(s);
    const isDual = (activeMode === 'dual' && !s.useNativeTranslation);
    const inShortsMode = isOverlayInShortsMode();
    const isLocked = inShortsMode ? Boolean(s.isShortsPositionLocked) : Boolean(s.isPositionLocked);
    const toolbarEnabled = s.showHoverToolbar !== false;
    const uiLang = s.uiLang || 'en';
    const nextStateKey = `${fontSize}|${limits.min}|${limits.max}|${isDual ? 1 : 0}|${isLocked ? 1 : 0}|${toolbarEnabled ? 1 : 0}|${uiLang}`;

    if (overlayElement) {
      if (isLocked) {
        overlayElement.classList.add('itl-position-locked');
      } else {
        overlayElement.classList.remove('itl-position-locked');
      }
    }

    if (!miniToolbarEl || nextStateKey === lastToolbarStateKey) return;
    lastToolbarStateKey = nextStateKey;
    if (miniToolbarEl.style) {
      miniToolbarEl.style.display = toolbarEnabled ? '' : 'none';
    }

    if (tbFontValEl) {
      tbFontValEl.textContent = `${fontSize}px`;
    }
    if (tbBtnFontDec) {
      tbBtnFontDec.disabled = fontSize <= limits.min;
      tbBtnFontDec.title = getUiText('tbFontDec', 'Decrease font size');
    }
    if (tbBtnFontInc) {
      tbBtnFontInc.disabled = fontSize >= limits.max;
      tbBtnFontInc.title = getUiText('tbFontInc', 'Increase font size');
    }
    if (tbBtnMode) {
      tbBtnMode.textContent = isDual
        ? getUiText('tbModeDual', 'Dual')
        : getUiText('tbModeSingle', 'Single');
      tbBtnMode.title = getUiText('tbTipMode', 'Switch Single ↔ Dual (Romaji + Translation)');
      if (isDual) {
        tbBtnMode.classList.add('is-active');
      } else {
        tbBtnMode.classList.remove('is-active');
      }
    }
    if (tbBtnLock) {
      tbBtnLock.innerHTML = isLocked ? LOCKED_ICON_SVG : UNLOCKED_ICON_SVG;
      tbBtnLock.title = isLocked
        ? getUiText('tbTipUnlock', 'Unlock subtitle position')
        : getUiText('tbTipLock', 'Lock subtitle position');
      if (isLocked) {
        tbBtnLock.classList.add('is-locked');
      } else {
        tbBtnLock.classList.remove('is-locked');
      }
    }
  }

  function bindHoverTracking(el) {
    if (!el || el._itlHoverBound || typeof el.addEventListener !== 'function') return;
    el._itlHoverBound = true;
    el.addEventListener('mouseenter', () => {
      isOverlayHovered = true;
      updateMiniToolbarPlacement();
    });
    el.addEventListener('mouseleave', () => {
      isOverlayHovered = false;
    });
  }

  function ensureMiniToolbar() {
    if (!overlayElement || typeof document === 'undefined' || typeof document.createElement !== 'function') return;

    if (!miniToolbarEl || isDetached(miniToolbarEl)) {
      const existingTb = overlayElement.querySelector ? overlayElement.querySelector('.itl-mini-toolbar') : null;
      if (existingTb && tbBtnFontDec && tbBtnFontInc && tbBtnMode && tbBtnLock) {
        miniToolbarEl = existingTb;
      } else {
        if (existingTb && typeof existingTb.remove === 'function') {
          existingTb.remove();
        }
        lastToolbarStateKey = '';
        miniToolbarEl = document.createElement('div');
        miniToolbarEl.id = 'itl-mini-toolbar';
        miniToolbarEl.className = 'itl-mini-toolbar';

        if (typeof miniToolbarEl.addEventListener === 'function') {
          ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick'].forEach((evName) => {
            miniToolbarEl.addEventListener(evName, (e) => {
              if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
            });
          });
        }
        bindHoverTracking(miniToolbarEl);

        tbBtnFontDec = document.createElement('button');
        tbBtnFontDec.type = 'button';
        tbBtnFontDec.className = 'itl-tb-btn itl-tb-font-dec';
        tbBtnFontDec.textContent = 'A−';
        if (typeof tbBtnFontDec.addEventListener === 'function') {
          tbBtnFontDec.addEventListener('click', (e) => {
            if (e && typeof e.preventDefault === 'function') e.preventDefault();
            if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
            const limits = getFontLimits();
            const cur = getActiveFontSize();
            const next = Math.max(limits.min, cur - FONT_STEP_PX);
            if (next !== cur) {
              const mode = getActivePlayerMode();
              const patch = mode === 'shorts'
                ? { shortsFontSize: next }
                : mode === 'fullscreen'
                  ? { fullscreenFontSize: next }
                  : mode === 'theater'
                    ? { theaterFontSize: next }
                    : { fontSize: next, activePreset: 'custom' };
              persistToolbarPatch(patch);
              updateControlsAvoidance();
            }
          });
        }

        tbFontValEl = document.createElement('span');
        tbFontValEl.className = 'itl-tb-fontsize-val';

        tbBtnFontInc = document.createElement('button');
        tbBtnFontInc.type = 'button';
        tbBtnFontInc.className = 'itl-tb-btn itl-tb-font-inc';
        tbBtnFontInc.textContent = 'A+';
        if (typeof tbBtnFontInc.addEventListener === 'function') {
          tbBtnFontInc.addEventListener('click', (e) => {
            if (e && typeof e.preventDefault === 'function') e.preventDefault();
            if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
            const limits = getFontLimits();
            const cur = getActiveFontSize();
            const next = Math.min(limits.max, cur + FONT_STEP_PX);
            if (next !== cur) {
              const mode = getActivePlayerMode();
              const patch = mode === 'shorts'
                ? { shortsFontSize: next }
                : mode === 'fullscreen'
                  ? { fullscreenFontSize: next }
                  : mode === 'theater'
                    ? { theaterFontSize: next }
                    : { fontSize: next, activePreset: 'custom' };
              persistToolbarPatch(patch);
              updateControlsAvoidance();
            }
          });
        }

        const sep1 = document.createElement('span');
        sep1.className = 'itl-tb-sep';

        tbBtnMode = document.createElement('button');
        tbBtnMode.type = 'button';
        tbBtnMode.className = 'itl-tb-btn itl-tb-mode-btn';
        if (typeof tbBtnMode.addEventListener === 'function') {
          tbBtnMode.addEventListener('click', (e) => {
            if (e && typeof e.preventDefault === 'function') e.preventDefault();
            if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
            const inShorts = isOverlayInShortsMode();
            const wasNative = Boolean(ITL.settings && ITL.settings.useNativeTranslation);
            const curIsDual = Boolean(getActiveTranslateMode() === 'dual' && !wasNative);
            if (curIsDual) {
              persistToolbarPatch(inShorts ? { shortsTranslateMode: 'default' } : { translateMode: 'default', activePreset: 'custom' });
            } else {
              const needsFreshRomaji = Boolean(
                !wasNative &&
                currentText &&
                (!lastTransData || (ITL.settings && ITL.settings.dualTopTrack !== 'original' && !lastTransData.romaji))
              );
              if (wasNative || needsFreshRomaji) {
                lastTransData = null;
                if (wasNative && !/[\u3040-\u30ff\u4e00-\u9fff\u3400-\u4dbf\uac00-\ud7af]/.test(currentText || '')) {
                  currentText = "";
                  lastCueText = "";
                }
                if (ITL.translator && typeof ITL.translator.clearCache === 'function') {
                  ITL.translator.clearCache();
                }
              }
              persistToolbarPatch(inShorts
                ? { shortsTranslateMode: 'dual', useNativeTranslation: false }
                : { translateMode: 'dual', useNativeTranslation: false, activePreset: 'custom' });
              if (needsFreshRomaji && currentText) {
                updateCustomSubtitle(currentText, true, false, false);
              }
            }
            updateControlsAvoidance();
          });
        }

        const sep2 = document.createElement('span');
        sep2.className = 'itl-tb-sep';

        tbBtnLock = document.createElement('button');
        tbBtnLock.type = 'button';
        tbBtnLock.className = 'itl-tb-btn itl-tb-lock-btn';
        if (typeof tbBtnLock.addEventListener === 'function') {
          tbBtnLock.addEventListener('click', (e) => {
            if (e && typeof e.preventDefault === 'function') e.preventDefault();
            if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
            const inShortsMode = Boolean(overlayElement && overlayElement.classList && overlayElement.classList.contains('itl-shorts-mode'));
            if (inShortsMode) {
              const nextLocked = !(ITL.settings && ITL.settings.isShortsPositionLocked);
              persistToolbarPatch({ isShortsPositionLocked: nextLocked });
            } else {
              const nextLocked = !(ITL.settings && ITL.settings.isPositionLocked);
              persistToolbarPatch({ isPositionLocked: nextLocked });
            }
          });
        }

        miniToolbarEl.appendChild(tbBtnFontDec);
        miniToolbarEl.appendChild(tbFontValEl);
        miniToolbarEl.appendChild(tbBtnFontInc);
        miniToolbarEl.appendChild(sep1);
        miniToolbarEl.appendChild(tbBtnMode);
        miniToolbarEl.appendChild(sep2);
        miniToolbarEl.appendChild(tbBtnLock);
      }
    }

    if (currentTextElement) {
      bindHoverTracking(currentTextElement);
    }

    if (miniToolbarEl.parentElement !== overlayElement ||
        (Array.isArray(overlayElement.children) && overlayElement.children[overlayElement.children.length - 1] !== miniToolbarEl)) {
      overlayElement.appendChild(miniToolbarEl);
    }

    syncMiniToolbar();
  }

  function isHovered() {
    if (isOverlayHovered) return true;
    if (overlayElement && typeof overlayElement.matches === 'function') {
      try {
        if (overlayElement.matches(':hover')) return true;
      } catch (e) {}
    }
    return false;
  }

  function calculateControlsOffset({ controlsVisible, playerBottom, controlsHeight, overlayBottom, currentOffsetY = 0 }) {
    if (!controlsVisible) return 0;
    const effectiveControlsHeight = (controlsHeight && controlsHeight > 0) ? controlsHeight : DEFAULT_CONTROLS_HEIGHT_PX;
    const safeBottom = playerBottom - effectiveControlsHeight - CONTROLS_AVOIDANCE_MARGIN_PX;
    const baseOverlayBottom = overlayBottom - currentOffsetY;
    if (baseOverlayBottom <= safeBottom) return 0;
    return -Math.ceil(baseOverlayBottom - safeBottom);
  }

  let observedControlsPlayer = null;

  function resolveControlsPlayer() {
    const container = getTargetContainer();
    if (container && container !== document.body) return container;
    return (document.querySelector && (document.querySelector('.html5-video-player') || document.querySelector('#movie_player'))) || null;
  }

  function updateControlsAvoidance() {
    if (!overlayElement || typeof document === 'undefined') return;
    if ((overlayElement.classList && overlayElement.classList.contains('itl-shorts-mode')) || (ITL.settings && ITL.settings.isFreeFloating === true)) {
      overlayElement.style.setProperty('--controls-offset-y', '0px');
      return;
    }
    const player = resolveControlsPlayer();
    if (!player || typeof player.getBoundingClientRect !== 'function' || typeof overlayElement.getBoundingClientRect !== 'function') {
      overlayElement.style.setProperty('--controls-offset-y', '0px');
      return;
    }

    const controlsVisible = !player.classList.contains('ytp-autohide') && !player.classList.contains('unstarted-mode');
    if (!controlsVisible) {
      overlayElement.style.setProperty('--controls-offset-y', '0px');
      return;
    }

    const playerRect = player.getBoundingClientRect();
    const overlayRect = overlayElement.getBoundingClientRect();
    const chromeBottom = player.querySelector ? player.querySelector('.ytp-chrome-bottom') : null;
    const controlsHeight = chromeBottom ? (chromeBottom.offsetHeight || (typeof chromeBottom.getBoundingClientRect === 'function' ? chromeBottom.getBoundingClientRect().height : 0)) : 0;
    const currentOffsetY = parseFloat(overlayElement.style.getPropertyValue('--controls-offset-y')) || 0;

    const nextOffset = calculateControlsOffset({
      controlsVisible,
      playerBottom: playerRect.bottom,
      controlsHeight,
      overlayBottom: overlayRect.bottom,
      currentOffsetY
    });

    if (nextOffset !== currentOffsetY) {
      overlayElement.style.setProperty('--controls-offset-y', nextOffset + 'px');
    }
  }

  let controlsAvoidanceRaf = null;
  function scheduleControlsAvoidance() {
    if (typeof requestAnimationFrame !== 'function') {
      updateControlsAvoidance();
      return;
    }
    if (controlsAvoidanceRaf) return;
    controlsAvoidanceRaf = requestAnimationFrame(() => {
      controlsAvoidanceRaf = null;
      updateControlsAvoidance();
    });
  }

  function attachControlsObserver() {
    if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') return;
    const player = resolveControlsPlayer();
    if (!player) return;
    if (controlsObserver && observedControlsPlayer === player) return;
    if (controlsObserver) {
      controlsObserver.disconnect();
      controlsObserver = null;
      observedControlsPlayer = null;
    }
    observedControlsPlayer = player;
    controlsObserver = new MutationObserver(() => {
      scheduleControlsAvoidance();
    });
    controlsObserver.observe(player, { attributes: true, attributeFilter: ['class'] });
    updateControlsAvoidance();
  }

  function isDetached(el) {
    return Boolean(el && el.isConnected === false);
  }

  function updateVisibility() {
    const isEnabled = (ITL.settings ? ITL.settings.isSubtitleOverlayEnabled : true) && !ITL.isChannelMuted;

    if (!overlayElement || isDetached(overlayElement)) {
      overlayElement = document.getElementById('yt-smart-translate-overlay');
      if ((!overlayElement || isDetached(overlayElement)) && isEnabled) {
        createOverlay();
      }
    }
    if (overlayElement) {
      overlayElement.style.display = isEnabled ? 'flex' : 'none';
    }

    if (isEnabled) {
      document.documentElement.classList.remove('immerselt-custom-subtitles-disabled');
      document.documentElement.classList.add('immerselt-custom-subtitles-enabled');
    } else {
      if (currentTextElement && currentTextElement._typewriterInterval) {
        clearInterval(currentTextElement._typewriterInterval);
        currentTextElement._typewriterInterval = null;
      }
      currentText = "";
      lastCueText = "";
      lastCueTime = 0;
      lastTransData = null;
      lastNativeRenderTs = 0;
      lastRenderedSeq = cueScheduleSeq;
      clearRollingHeightHold();
      isOverlayHovered = false;
      if (overlayElement) {
        overlayElement.classList.remove('itl-has-caption');
      }
      if (currentTextElement) {
        currentTextElement.innerHTML = "";
      }
      document.documentElement.classList.remove('immerselt-custom-subtitles-enabled');
      document.documentElement.classList.add('immerselt-custom-subtitles-disabled');
    }
  }



  function triggerCueAnimation() {
    if (!currentTextElement) return;
    const animLevel = (ITL.settings && ITL.settings.animationLevel) || 'full';
    if (animLevel === 'off') return;

    // The Comic Heist shell has its own visual transforms. Animate its motion
    // wrapper so entering dialogue never distorts the traced frame itself.
    const motionTarget = currentTextElement.querySelector('.itl-p5-motion') || currentTextElement;
    
    // Remove all possible animation classes first
    motionTarget.classList.remove(
      'anim-cue-in', 'anim-cue-in-subtle', 'anim-slide-up', 'anim-expand',
      'anim-slice', 'anim-bounce', 'anim-burn', 'anim-ripple', 'anim-flip',
      'anim-blur-focus', 'anim-word-pop', 'anim-elastic-wave',
      'anim-drop-in', 'anim-zoom-fade', 'anim-type-snap', 'anim-glow-reveal', 'anim-typewriter'
    );
    
    // Force a reflow to ensure the animation can restart
    void motionTarget.offsetWidth;
    
    // Add the appropriate animation class
    const animType = ITL.settings?.animationLevel || 'full';
    
    if (animType === 'off') {
      // Do nothing
    } else if (animType === 'subtle') {
      motionTarget.classList.add('anim-cue-in');
    } else if (animType === 'slide-up') {
      motionTarget.classList.add('anim-slide-up');
    } else if (animType === 'expand') {
      motionTarget.classList.add('anim-expand');
    } else if (animType === 'slice') {
      motionTarget.classList.add('anim-slice');
    } else if (animType === 'bounce') {
      motionTarget.classList.add('anim-bounce');
    } else if (animType === 'burn') {
      motionTarget.classList.add('anim-burn');
    } else if (animType === 'ripple') {
      motionTarget.classList.add('anim-ripple');
    } else if (animType === 'flip') {
      motionTarget.classList.add('anim-flip');
    } else if (animType === 'blur-focus') {
      motionTarget.classList.add('anim-blur-focus');
    } else if (animType === 'elastic-wave') {
      motionTarget.classList.add('anim-elastic-wave');
    } else if (animType === 'drop-in') {
      motionTarget.classList.add('anim-drop-in');
    } else if (animType === 'zoom-fade') {
      motionTarget.classList.add('anim-zoom-fade');
    } else if (animType === 'type-snap') {
      motionTarget.classList.add('anim-type-snap');
    } else if (animType === 'typewriter') {
      motionTarget.classList.add('anim-typewriter');
    } else if (animType === 'glow-reveal') {
      motionTarget.classList.add('anim-glow-reveal');
    } else if (animType === 'word-pop') {
      // Anti-conflict guard: if Typewriter is ON or text is > 35 words, fall back to smooth fade
      const plainWords = (currentTextElement.textContent || '').trim().split(/\s+/).filter(Boolean);
      if (ITL.settings?.typewriterEffect || ITL.settings?.animationLevel === 'typewriter' || plainWords.length === 0 || plainWords.length > 35) {
        motionTarget.classList.add('anim-cue-in');
      } else {
        applyWordPopStagger(currentTextElement);
        motionTarget.classList.add('anim-word-pop');
      }
    } else {
      // default 'full'
      motionTarget.classList.add('anim-cue-in');
    }
  }

  function applyWordPopStagger(rootEl) {
    if (!rootEl || typeof document === 'undefined' || !document.createTreeWalker) return;
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null);
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeValue && node.nodeValue.trim().length > 0) {
        textNodes.push(node);
      }
    }
    let wordIdx = 0;
    for (const tNode of textNodes) {
      const parts = tNode.nodeValue.split(/(\s+)/);
      const frag = document.createDocumentFragment();
      for (const part of parts) {
        if (!part) continue;
        if (/^\s+$/.test(part)) {
          frag.appendChild(document.createTextNode(part));
        } else {
          const span = document.createElement('span');
          span.className = 'itl-word-pop';
          span.style.setProperty('--word-idx', String(wordIdx++));
          span.textContent = part;
          frag.appendChild(span);
        }
      }
      if (tNode.parentNode) tNode.parentNode.replaceChild(frag, tNode);
    }
  }

  function applyEmotionClasses(text, isRollingUpdate = false) {
    if (!currentTextElement) return;
    const EMO_CLASSES = ['emotion-shout', 'emotion-sad', 'emotion-sing', 'emotion-flirt'];
    if (!ITL.settings || !ITL.settings.emotionDetection) {
      currentTextElement.classList.remove('emotion-shout', 'emotion-sad', 'emotion-sing', 'emotion-flirt');
      return;
    }

    const rawHint = (ITL.captionSource && ITL.captionSource.lastRawCaptionHint) || '';
    const combined = rawHint ? `${text} ${rawHint}` : text;

    let newClass = '';
    if (/[♪♫♬♩]/.test(combined)) {
      newClass = 'emotion-sing';
    } else if (/[?!]{2,}|!/.test(text)) {
      newClass = 'emotion-shout';
    } else if (/\.{3,}/.test(text) || /\bsighs?\b|ため息/i.test(combined)) {
      newClass = 'emotion-sad';
    } else if (/~/.test(text)) {
      newClass = 'emotion-flirt';
    }

    // Smooth rolling continuity: if the exact same emotion class is already active during a
    // rolling continuation, keep it undisturbed without tearing it down or forcing layout reflow.
    if (isRollingUpdate && newClass && currentTextElement.classList.contains(newClass)) {
      for (const cls of EMO_CLASSES) {
        if (cls !== newClass) currentTextElement.classList.remove(cls);
      }
      return;
    }

    currentTextElement.classList.remove('emotion-shout', 'emotion-sad', 'emotion-sing', 'emotion-flirt');

    if (newClass) {
      // Force reflow only when entering a new cue or switching emotion class
      void currentTextElement.offsetWidth;
      currentTextElement.classList.add(newClass);
    }
  }

  function spawnMangaSFX(text) {
    if (!overlayElement) return;
    if (!ITL.settings || !ITL.settings.mangaSfxEnabled) return;
    
    // Create layer if it doesn't exist
    let sfxLayer = document.getElementById('itl-manga-sfx-layer');
    if (!sfxLayer) {
      sfxLayer = document.createElement('div');
      sfxLayer.id = 'itl-manga-sfx-layer';
      // Insert as first child so it sits behind the text
      overlayElement.insertBefore(sfxLayer, overlayElement.firstChild);
    }
    
    const rawHint = (ITL.captionSource && ITL.captionSource.lastRawCaptionHint) || '';
    const combined = rawHint ? `${text} ${rawHint}` : text;
    const seenSfx = new Set();
    const MAX_ACTIVE_SFX = 3;
    const ignoredMusicRegex = /^(?:(?:upbeat|dramatic|instrumental|background|soft|loud|gentle)?\s*music(?:\s+playing)?|singing|foreign|speaking\s+foreign\s+language|音楽|BGM|음악|배경\s*음악|박수|웃음|환호|노래|효과음|musik|tepuk\s+tangan|tertawa)$/i;

    // Match text inside brackets [], (), （）, or **
    const regex = /\[([^\]]+)\]|\*([^*]+)\*|\(([^)]+)\)|（([^）]+)）/g;
    let match;
    while ((match = regex.exec(combined)) !== null) {
      const sfxText = (match[1] || match[2] || match[3] || match[4] || '').trim();
      if (sfxText && sfxText.length > 0 && (sfxText.length > 1 || /[\u3040-\u9faf]/.test(sfxText)) && !ignoredMusicRegex.test(sfxText)) {
        const upperKey = sfxText.toUpperCase();
        if (seenSfx.has(upperKey)) continue;
        seenSfx.add(upperKey);

        while (sfxLayer.children && sfxLayer.children.length >= MAX_ACTIVE_SFX && sfxLayer.firstChild) {
          sfxLayer.removeChild(sfxLayer.firstChild);
        }

        const sfxEl = document.createElement('div');
        sfxEl.className = 'manga-sfx-text';
        sfxEl.textContent = upperKey;
        
        // Randomize slight positioning/rotation for variety
        const randomX = (Math.random() - 0.5) * 50;
        const randomY = (Math.random() - 0.5) * 20;
        sfxEl.style.marginLeft = `${randomX}px`;
        sfxEl.style.marginTop = `${randomY}px`;
        
        sfxLayer.appendChild(sfxEl);
        
        // Remove after animation finishes (2.5s)
        setTimeout(() => {
          if (sfxEl.parentNode) sfxEl.parentNode.removeChild(sfxEl);
        }, 2500);
      }
    }
  }

  function applyThemeAndStyles(forceRerender = false, animateRerender = false) {
    if (!overlayElement || isDetached(overlayElement)) {
      overlayElement = document.getElementById('yt-smart-translate-overlay');
      if (!overlayElement && currentText) {
        createOverlay();
      }
    }
    if (overlayElement && (!currentTextElement || isDetached(currentTextElement))) {
      currentTextElement = overlayElement.querySelector('.yt-smart-translate-text');
    }

    const s = ITL.settings || {};
    const fontSize = getActiveFontSize(s);
    const bgOpacity = (s.bgOpacity !== undefined ? s.bgOpacity : 60) / 100;
    const bgBlur = s.bgBlur !== undefined ? s.bgBlur : 8;
    const fontColor = s.fontColor || '#ffffff';
    const subtitleTheme = s.subtitleTheme || 'default';
    const isLightParchmentTheme = subtitleTheme === 'medieval' || subtitleTheme === 'mangaBubble';
    const effectiveFontColor = (isLightParchmentTheme && fontColor.toLowerCase() === '#ffffff')
      ? (subtitleTheme === 'mangaBubble' ? '#111111' : '#2c1e16')
      : fontColor;
    const animationLevel = s.animationLevel || 'full';

    if (overlayElement) {
      overlayElement.style.setProperty('--font-size', fontSize + 'px');
      overlayElement.style.setProperty('--bg-opacity', bgOpacity);
      overlayElement.style.setProperty('--bg-blur', bgBlur + 'px');
      overlayElement.style.setProperty('--font-color', effectiveFontColor);

      // Invisible theme: advanced Text Outline & Shadow (CSS only consumes these under .theme-invisible)
      const common = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
      if (common && typeof common.buildInvisibleTextFx === 'function') {
        const fx = common.buildInvisibleTextFx(s);
        overlayElement.style.setProperty('--itl-invis-shadow', fx.textShadow);
        overlayElement.style.setProperty('--itl-invis-stroke-width', fx.strokeWidth);
        overlayElement.style.setProperty('--itl-invis-stroke-color', fx.strokeColor);
      }

      // Typography Studio & Text Gradient
      if (common && typeof common.resolveFontFamilyStack === 'function') {
        overlayElement.style.setProperty('--itl-font-family', common.resolveFontFamilyStack(s.fontFamily || 'default', s.customFontName || ''));
      }
      overlayElement.style.setProperty('--itl-font-weight', String(s.fontWeight || 600));
      overlayElement.style.setProperty('--itl-letter-spacing', `${s.letterSpacing || 0}px`);

      const gradCss = (common && common.TEXT_GRADIENTS && s.textGradient && common.TEXT_GRADIENTS[s.textGradient])
        ? common.TEXT_GRADIENTS[s.textGradient]
        : '';
      if (gradCss) {
        overlayElement.style.setProperty('--itl-text-gradient', gradCss);
        overlayElement.classList.add('itl-text-gradient');
      } else {
        if (typeof overlayElement.style.removeProperty === 'function') {
          overlayElement.style.removeProperty('--itl-text-gradient');
        }
        overlayElement.classList.remove('itl-text-gradient');
      }

      // Layout & Box Geometry (Alignment, Max Width, Corner Radius)
      const subAlign = (s.subtitleAlign === 'left' || s.subtitleAlign === 'right') ? s.subtitleAlign : 'center';
      const subMaxWidth = (typeof s.subtitleMaxWidth === 'number' && Number.isFinite(s.subtitleMaxWidth))
        ? Math.max(50, Math.min(95, Math.round(s.subtitleMaxWidth)))
        : 80;
      const subRadius = (s.subtitleRadius === 'sharp' || s.subtitleRadius === 'rounded' || s.subtitleRadius === 'pill')
        ? s.subtitleRadius
        : 'theme';

      overlayElement.style.setProperty('--itl-sub-max-width', `${subMaxWidth}%`);
      const subMaxLines = (s.subtitleMaxLines === '2' || s.subtitleMaxLines === '3') ? s.subtitleMaxLines : 'auto';
      overlayElement.classList.remove('itl-clamp-2', 'itl-clamp-3');
      if (subMaxLines !== 'auto') {
        overlayElement.classList.add('itl-clamp-' + subMaxLines);
      }
      overlayElement.classList.remove('itl-align-left', 'itl-align-center', 'itl-align-right');
      overlayElement.classList.add('itl-align-' + subAlign);
      overlayElement.classList.remove('itl-radius-sharp', 'itl-radius-rounded', 'itl-radius-pill');
      if (subRadius !== 'theme') {
        overlayElement.classList.add('itl-radius-' + subRadius);
      }

      const subTexture = (s.subtitleTexture === 'grain' || s.subtitleTexture === 'scanline' || s.subtitleTexture === 'paper' || s.subtitleTexture === 'grid')
        ? s.subtitleTexture
        : 'none';
      overlayElement.classList.remove('itl-tex-grain', 'itl-tex-scanline', 'itl-tex-paper', 'itl-tex-grid');
      if (subTexture !== 'none') {
        overlayElement.classList.add('itl-tex-' + subTexture);
      }

      // Dual-Subtitle Visual Hierarchy (Reference Scale & Color)
      const refScalePct = (typeof s.dualRefScale === 'number' && Number.isFinite(s.dualRefScale))
        ? Math.max(65, Math.min(100, Math.round(s.dualRefScale)))
        : 82;
      overlayElement.style.setProperty('--itl-dual-ref-scale', String(refScalePct / 100));
      const refColorHex = (common && common.DUAL_REF_COLORS && s.dualRefColor && common.DUAL_REF_COLORS[s.dualRefColor])
        ? common.DUAL_REF_COLORS[s.dualRefColor]
        : '';
      if (refColorHex) {
        overlayElement.style.setProperty('--itl-dual-ref-color', refColorHex);
        overlayElement.classList.add('itl-dual-ref-custom-color');
      } else {
        if (typeof overlayElement.style.removeProperty === 'function') {
          overlayElement.style.removeProperty('--itl-dual-ref-color');
        }
        overlayElement.classList.remove('itl-dual-ref-custom-color');
      }

      // Set animation level class on overlay wrapper
      overlayElement.classList.remove(
        'anim-level-full', 'anim-level-subtle', 'anim-level-slide-up', 'anim-level-expand',
        'anim-level-slice', 'anim-level-bounce', 'anim-level-burn', 'anim-level-ripple',
        'anim-level-flip', 'anim-level-blur-focus', 'anim-level-word-pop',
        'anim-level-elastic-wave', 'anim-level-drop-in', 'anim-level-zoom-fade',
        'anim-level-type-snap', 'anim-level-glow-reveal', 'anim-level-typewriter', 'anim-level-off'
      );
      overlayElement.classList.add('anim-level-' + animationLevel);

      if (s.wordGlowEnabled !== false) {
        overlayElement.classList.add('word-glow-active');
      } else {
        overlayElement.classList.remove('word-glow-active');
      }

      if (getActiveTranslateMode(s) === 'dual' && s.dualBlurTranslation === true && !s.useNativeTranslation) {
        overlayElement.classList.add('itl-dual-blur-translation');
      } else {
        overlayElement.classList.remove('itl-dual-blur-translation');
      }
    }

    syncMiniToolbar();
    
    if (currentTextElement) {
      // Settings updates are not new subtitle cues, so update base theme/glow
      // classes non-destructively without wiping active emotions or animations.
      syncTextElementBaseClasses(subtitleTheme, s.wordGlowEnabled !== false);
      currentTextElement.style.setProperty('color', effectiveFontColor, 'important');
      
      const dualTrans = currentTextElement.querySelector('.yt-dual-translation');
      if (dualTrans) {
        dualTrans.style.setProperty('color', effectiveFontColor, 'important');
      }
      const p5Text = currentTextElement.querySelector('.itl-p5-text');
      if (p5Text) {
        p5Text.style.setProperty('color', effectiveFontColor, 'important');
      }
    }

    if (forceRerender && currentText) {
      updateCustomSubtitle(currentText, true, animateRerender);
    }
  }

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    if (typeof el.offsetWidth === 'number' && typeof el.offsetHeight === 'number') {
      return el.offsetWidth > 0 && el.offsetHeight > 0;
    }
    return true;
  }

  function isShortsPage() {
    try {
      return typeof location !== 'undefined' && typeof location.pathname === 'string' && location.pathname.startsWith('/shorts/');
    } catch (e) {
      return false;
    }
  }

  function getTargetContainer() {
    const isFree = ITL.settings ? (ITL.settings.isFreeFloating === true) : false;
    const fsEl = (typeof document !== 'undefined' && document.fullscreenElement) ? document.fullscreenElement : null;

    // 0. Fullscreen top-layer guarantee: Chrome ONLY renders descendants of document.fullscreenElement
    if (fsEl && fsEl.isConnected !== false) {
      if (isFree) return fsEl;
      if (typeof fsEl.matches === 'function' && fsEl.matches('.html5-video-player, #movie_player, #shorts-player')) {
        return fsEl;
      }
      if (typeof fsEl.querySelector === 'function') {
        const fsPlayer = fsEl.querySelector('#movie_player, #shorts-player, .html5-video-player');
        if (isElementVisible(fsPlayer)) return fsPlayer;
      }
      return fsEl;
    }

    if (isFree) return document.body;

    // 1. Exact player element that owns the currently active caption stream (Watch, Shorts, Inline Preview, or Miniplayer)
    const captionOwner = ITL.captionSource && ITL.captionSource.activePlayerElement;
    if (isElementVisible(captionOwner)) return captionOwner;

    // 2. YouTube Shorts active reel player (iterate all matches to skip hidden inactive reels)
    if (isShortsPage() && document.querySelectorAll) {
      const shortsCandidates = document.querySelectorAll('ytd-reel-video-renderer[is-active] #shorts-player, ytd-reel-video-renderer[is-active] .html5-video-player, #shorts-player');
      for (const el of shortsCandidates) {
        if (isElementVisible(el)) return el;
      }
    }

    // 3. Fallback player detection
    const isWatchPage = (typeof location !== 'undefined' && typeof location.pathname === 'string' && location.pathname.startsWith('/watch'));
    if (!isWatchPage) {
      const inlinePreview = document.getElementById ? document.getElementById('inline-preview-player') : null;
      if (isElementVisible(inlinePreview)) return inlinePreview;
    }

    const miniplayer = document.querySelector ? document.querySelector('.html5-video-player.ytp-miniplayer-active, .ytp-miniplayer-active') : null;
    if (isElementVisible(miniplayer)) return miniplayer;

    const moviePlayer = document.querySelector ? document.querySelector('#movie_player') : null;
    if (isElementVisible(moviePlayer)) return moviePlayer;

    const anyPlayer = document.querySelector ? document.querySelector('.html5-video-player') : null;
    return anyPlayer || document.body;
  }

  let compactResizeObserver = null;
  let observedCompactContainer = null;

  function syncCompactPlayerState(container) {
    if (!overlayElement || !overlayElement.classList) return;
    const isFree = ITL.settings ? (ITL.settings.isFreeFloating === true) : false;
    const isShorts = !isFree && (isShortsPage() || (container && container.id === 'shorts-player'));
    if (isShorts) overlayElement.classList.add('itl-shorts-mode');
    else overlayElement.classList.remove('itl-shorts-mode');

    const width = (container && typeof container.offsetWidth === 'number') ? container.offsetWidth : 0;
    const isCompact = !isFree && !isShorts && container && container !== document.body && width > 0 && width < 520;
    if (isCompact) overlayElement.classList.add('itl-compact-player');
    else overlayElement.classList.remove('itl-compact-player');

    if (ITL.settings && overlayElement.style && typeof overlayElement.style.setProperty === 'function') {
      const offset = getActiveDragOffset(ITL.settings);
      overlayElement.style.setProperty('--drag-x', offset.x + 'px');
      overlayElement.style.setProperty('--drag-y', offset.y + 'px');
      overlayElement.style.setProperty('--font-size', getActiveFontSize() + 'px');
    }
    syncMiniToolbar();
  }

  function observeCompactContainer(container) {
    if (typeof ResizeObserver !== 'function' || !container || container === document.body) {
      if (compactResizeObserver) {
        compactResizeObserver.disconnect();
        compactResizeObserver = null;
      }
      observedCompactContainer = null;
      return;
    }
    if (observedCompactContainer === container) return;
    if (compactResizeObserver) {
      compactResizeObserver.disconnect();
      compactResizeObserver = null;
    }
    observedCompactContainer = container;
    compactResizeObserver = new ResizeObserver(() => {
      syncCompactPlayerState(container);
    });
    compactResizeObserver.observe(container);
  }

  function updatePositioningMode() {
    if (overlayElement) {
      const container = getTargetContainer();
      if (overlayElement.parentElement !== container) {
        container.appendChild(overlayElement);
      }
      const isFree = ITL.settings ? (ITL.settings.isFreeFloating === true) : false;
      overlayElement.style.position = isFree ? 'fixed' : 'absolute';
      syncCompactPlayerState(container);
      observeCompactContainer(container);
      attachControlsObserver();
    }
  }

  function applyTypewriterEffect(element) {
    if (!element) return;
    if (element._typewriterInterval) {
      clearInterval(element._typewriterInterval);
      element._typewriterInterval = null;
    }
    if (typeof document.createTreeWalker !== 'function') return;

    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
      acceptNode: function(node) {
        const p = node.parentNode;
        if (!p || p.nodeName === 'SCRIPT' || p.nodeName === 'STYLE') return NodeFilter.FILTER_REJECT;
        if (typeof p.closest === 'function' && p.closest('.itl-mini-toolbar, .itl-rate-limit-pill, .itl-speaker-badge, .yt-auto-emoji')) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    }, false);

    const textNodes = [];
    let node;
    while (node = walker.nextNode()) {
      if (node.nodeValue && node.nodeValue.trim() !== '') textNodes.push(node);
    }

    const graphemeSegmenter = (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function')
      ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
      : null;

    const chars = [];
    textNodes.forEach(textNode => {
      const text = textNode.nodeValue;
      const fragment = document.createDocumentFragment();
      const units = graphemeSegmenter
        ? Array.from(graphemeSegmenter.segment(text), (seg) => seg.segment)
        : Array.from(text);
      for (const char of units) {
        if (char.trim() === '') {
          fragment.appendChild(document.createTextNode(char));
        } else {
          const span = document.createElement('span');
          span.textContent = char;
          span.style.opacity = '0';
          span.style.transition = 'opacity 0.04s ease';
          chars.push(span);
          fragment.appendChild(span);
        }
      }
      if (textNode.parentNode) textNode.parentNode.replaceChild(fragment, textNode);
    });

    if (chars.length === 0) return;

    const step = Math.max(1, Math.ceil(chars.length / 22));
    let i = 0;
    element._typewriterInterval = setInterval(() => {
      if (element.isConnected === false || i >= chars.length) {
        clearInterval(element._typewriterInterval);
        element._typewriterInterval = null;
        return;
      }
      const end = Math.min(chars.length, i + step);
      for (; i < end; i++) {
        chars[i].style.opacity = '1';
      }
    }, 16);
  }

  function createOverlay() {
    let container = getTargetContainer();
    if (!container) return;

    let existingOverlay = document.getElementById('yt-smart-translate-overlay');
    if (existingOverlay) {
      overlayElement = existingOverlay;
      currentTextElement = overlayElement.querySelector('.yt-smart-translate-text');
    } else {
      lastAppliedThemeClass = "";
      overlayElement = document.createElement('div');
      overlayElement.id = 'yt-smart-translate-overlay';
      container.appendChild(overlayElement);
      if (ITL.makeDraggable) {
        ITL.makeDraggable(overlayElement, overlayElement, 'dragX', 'dragY');
      }
    }

    if (ITL.settings && overlayElement && overlayElement.style && typeof overlayElement.style.setProperty === 'function') {
      const offset = getActiveDragOffset(ITL.settings);
      overlayElement.style.setProperty('--drag-x', offset.x + 'px');
      overlayElement.style.setProperty('--drag-y', offset.y + 'px');
    }
    syncMiniToolbar();

    updatePositioningMode();
    attachControlsObserver();

    if (ITL.history && typeof ITL.history.ensureOverlay === 'function') {
      ITL.history.ensureOverlay(container);
    }
    if (ITL.applySettings) {
      ITL.applySettings();
    }
    updateVisibility();
    if (ITL.ambientGlow && typeof ITL.ambientGlow.syncState === 'function') {
      ITL.ambientGlow.syncState();
    }
  }

  function markCaptionVisible() {
    if (clearTimeoutId) {
      clearTimeout(clearTimeoutId);
      clearTimeoutId = null;
    }
    if (ITL.overlay && ITL.overlay.hideGraceTimeoutId) {
      clearTimeout(ITL.overlay.hideGraceTimeoutId);
      ITL.overlay.hideGraceTimeoutId = null;
    }
    if (ITL.overlay && ITL.overlay.ghostTimeoutId) {
      clearTimeout(ITL.overlay.ghostTimeoutId);
      ITL.overlay.ghostTimeoutId = null;
    }
    if (overlayElement && overlayElement.classList) {
      overlayElement.classList.add('itl-has-caption');
    }
  }

  async function updateCustomSubtitle(text, forceRerender = false, animate = true, bypassSchedule = false) {
    if (!overlayElement || isDetached(overlayElement)) createOverlay();
    if (!overlayElement) return;

    const activeContainer = getTargetContainer();
    if (activeContainer && overlayElement.parentElement !== activeContainer) {
      updatePositioningMode();
    }
    
    const isEnabled = (ITL.settings ? ITL.settings.isSubtitleOverlayEnabled : true) && !ITL.isChannelMuted;
    if (!isEnabled) {
      if (overlayElement) overlayElement.style.display = 'none';
      return;
    }
    if (!text || !text.trim()) return;

    let isNewCue = animate;
    if (animate && ITL.captionProcessor && typeof ITL.captionProcessor.isNewDialogueCue === 'function') {
      isNewCue = ITL.captionProcessor.isNewDialogueCue(lastCueText, text, lastCueTime, Date.now());
    }

    // If text is unchanged and not forcing rerender, ensure visibility and return
    if (!forceRerender && currentTextElement && currentText === text) {
      currentTextElement.style.opacity = '1';
      markCaptionVisible();
      return;
    }

    currentText = text;
    // Always advance lastCueTime on incoming speech updates so continuous rolling speech
    // does not falsely trigger isNewCue every 1.5s while the speaker is still talking.
    lastCueTime = Date.now();
    lastCueText = text;

    if (!currentTextElement || isDetached(currentTextElement)) {
      currentTextElement = overlayElement.querySelector ? overlayElement.querySelector('.yt-smart-translate-text') : null;
      if (!currentTextElement) {
        currentTextElement = document.createElement('div');
        if (miniToolbarEl && miniToolbarEl.parentElement === overlayElement && typeof overlayElement.insertBefore === 'function') {
          overlayElement.insertBefore(currentTextElement, miniToolbarEl);
        } else {
          overlayElement.appendChild(currentTextElement);
        }
      }
      applyThemeAndStyles();
    }
    ensureMiniToolbar();
    
    if (isEnabled) {
      overlayElement.style.display = 'flex';
    }

    let displayText = text;
    if (ITL.captionProcessor && typeof ITL.captionProcessor.chunkCaptionText === 'function') {
      displayText = ITL.captionProcessor.chunkCaptionText(text);
    }
    
    const translateMode = getActiveTranslateMode();
    const rawFontColor = (ITL.settings && ITL.settings.fontColor) ? ITL.settings.fontColor : '#ffffff';
    const highlightFn = (ITL.translator && ITL.translator.highlightSafeText) ? ITL.translator.highlightSafeText : (t => t);

    const theme = ITL.settings ? ITL.settings.subtitleTheme : 'default';
    const isLightTheme = theme === 'medieval' || theme === 'mangaBubble';
    const fontColor = (isLightTheme && rawFontColor.toLowerCase() === '#ffffff')
      ? (theme === 'mangaBubble' ? '#111111' : '#2c1e16')
      : rawFontColor;
    const wordGlow = ITL.settings ? (ITL.settings.wordGlowEnabled !== false) : true;

    // Update theme & glow classes non-destructively (never wipe running animations or emotions via className=)
    syncTextElementBaseClasses(theme, wordGlow);
    currentTextElement.style.setProperty('color', fontColor, 'important');

    const targetLang = ITL.settings ? ITL.settings.targetLang : 'id';
    const dualTopTrack = (ITL.settings && ITL.settings.dualTopTrack) ? ITL.settings.dualTopTrack : 'auto';
    const dualSwapOrder = Boolean(ITL.settings && ITL.settings.dualSwapOrder);
    
    // Helper to render dual vs single mode
    const renderModeInitial = (mode, safeRaw, safeTarget) => {
      if (ITL.themeRenderer && typeof ITL.themeRenderer.renderModeInitial === 'function') {
        return ITL.themeRenderer.renderModeInitial(mode, safeRaw, safeTarget, fontColor, dualSwapOrder);
      }
      if (mode === 'dual') {
        if (dualSwapOrder) {
          return `<div class="yt-dual-translation yt-dual-swapped-top" style="color: ${fontColor} !important;">${safeTarget}</div><div class="yt-dual-romaji yt-dual-swapped-bottom" style="font-size: 0.7em; color: #aaa;">${safeRaw}</div>`;
        }
        return `<div class="yt-dual-romaji" style="font-size: 0.7em; color: #aaa;">${safeRaw}</div><div class="yt-dual-translation" style="color: ${fontColor} !important;">${safeTarget}</div>`;
      }
      return `<div class="yt-single-translation" style="color: ${fontColor} !important;">${safeTarget}</div>`;
    };

    const safeRaw = highlightFn(displayText, wordGlow);
    const activeUiLang = (ITL.settings && ITL.settings.uiLang) ? ITL.settings.uiLang : null;
    const badgeLabel = (typeof window !== 'undefined' && window.ImmerseTL_Locales && activeUiLang)
      ? window.ImmerseTL_Locales.t('fallbackBadge', activeUiLang)
      : '[Asli]';
    const badgeTip = (typeof window !== 'undefined' && window.ImmerseTL_Locales && activeUiLang)
      ? window.ImmerseTL_Locales.t('tipFallbackBadge', activeUiLang)
      : 'Koneksi terjemahan sedang limit/rehat, menampilkan teks asli';
    const FALLBACK_BADGE_HTML = `<span class="itl-fallback-badge" style="display:inline-block; margin-left:6px; font-size:0.75em; opacity:0.65; vertical-align:middle;" title="${badgeTip}">${badgeLabel}</span>`;
    
    // Synchronous cache check to eliminate pause flicker
    let cachedTrans = null;
    if (ITL.translator && typeof ITL.translator.getCachedTranslation === 'function') {
      cachedTrans = ITL.translator.getCachedTranslation(displayText, targetLang);
    }
    
    const isSameSubtitleTrack = (a, b) => {
      if (!a || !b) return false;
      const norm = (s) => String(s).replace(/[\s.,!?;:。、！？'"“”‘’\-]/g, '').toLowerCase();
      const na = norm(a);
      const nb = norm(b);
      return Boolean(na && na === nb);
    };

    const getLiveClampCharsPerLine = () => {
      const s = ITL.settings || {};
      const maxWidthPct = (typeof s.subtitleMaxWidth === 'number' && Number.isFinite(s.subtitleMaxWidth)) ? s.subtitleMaxWidth : 80;
      const fontSizePx = getActiveFontSize() || 28;
      const fontWeight = Number(s.fontWeight) || 700;
      const letterSpacingPx = Math.max(0, Number(s.letterSpacing) || 0);
      let containerWidthPx = 960;
      try {
        const container = getTargetContainer();
        if (container && typeof container.getBoundingClientRect === 'function') {
          const rect = container.getBoundingClientRect();
          if (rect && rect.width > 200) containerWidthPx = rect.width;
        }
      } catch (e) {}
      const cssMaxWidthPx = Math.min(containerWidthPx * (maxWidthPct / 100), containerWidthPx * 0.95, 980);
      const boxWidthPx = Math.max(240, cssMaxWidthPx - 52);
      const avgCharPx = (fontSizePx * (fontWeight >= 700 ? 0.62 : 0.57)) + letterSpacingPx;
      return Math.max(20, Math.min(82, Math.floor(boxWidthPx / avgCharPx)));
    };

    const applyLiveLineClamp = (txt, limitOverride) => {
      const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
      const maxLines = limitOverride !== undefined
        ? limitOverride
        : (ITL.settings && ITL.settings.subtitleMaxLines ? ITL.settings.subtitleMaxLines : 'auto');
      if (maxLines !== '2' && maxLines !== '3' && maxLines !== 2 && maxLines !== 3) return txt;
      if (commonApi && typeof commonApi.clampLiveSubtitleLines === 'function') {
        return commonApi.clampLiveSubtitleLines(txt, maxLines, getLiveClampCharsPerLine());
      }
      return txt;
    };

    const renderTransData = (transData) => {
      if (transData && transData.isFallback) {
        const clampedFallback = applyLiveLineClamp(displayText);
        const safeClampedFallback = highlightFn(clampedFallback, wordGlow);
        const fallbackTarget = `${safeClampedFallback} ${FALLBACK_BADGE_HTML}`;
        const initialHtml = renderModeInitial('default', safeClampedFallback, fallbackTarget);
        if (ITL.themeRenderer && typeof ITL.themeRenderer.renderFinalSubtitle === 'function') {
          return ITL.themeRenderer.renderFinalSubtitle(initialHtml, displayText, theme, { fontColor });
        }
        return initialHtml;
      }

      let finalHtml = "";
      const clampedTransText = applyLiveLineClamp(transData.translation);
      const safeTrans = highlightFn(clampedTransText, wordGlow, true);
      const localBadgeHtml = (transData && transData.isLocalFallback)
        ? `<span class="itl-fallback-badge" style="display:inline-block; margin-left:6px; font-size:0.7em; opacity:0.65; vertical-align:middle;" title="${(typeof window !== 'undefined' && window.ImmerseTL_Locales && activeUiLang) ? window.ImmerseTL_Locales.t('tipLocalBadge', activeUiLang) : 'Translated locally via Chrome'}">${(typeof window !== 'undefined' && window.ImmerseTL_Locales && activeUiLang) ? window.ImmerseTL_Locales.t('localBadge', activeUiLang) : '[Local]'}</span>`
        : '';
      const safeTransWithBadge = localBadgeHtml ? `${safeTrans} ${localBadgeHtml}` : safeTrans;
      if (translateMode === 'dual') {
        const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
        const resolved = (commonApi && typeof commonApi.resolveDualReferenceTrack === 'function')
          ? commonApi.resolveDualReferenceTrack({
              rawText: displayText,
              translation: transData.translation,
              romaji: transData.romaji,
              dualTopTrack
            })
          : (
              dualTopTrack !== 'original' && transData.romaji && transData.romaji.trim()
                ? { text: transData.romaji.trim(), kind: 'romaji' }
                : (!isSameSubtitleTrack(displayText, transData.translation) ? { text: displayText, kind: 'original' } : null)
            );

        if (resolved && resolved.text) {
          const clampedRefText = applyLiveLineClamp(resolved.text);
          const safeRef = highlightFn(clampedRefText, wordGlow, false);
          finalHtml = renderModeInitial('dual', safeRef, safeTransWithBadge);
        } else {
          // Source & target are identical (e.g. EN -> EN): render 1 clean line instead of twin duplicates
          finalHtml = renderModeInitial('default', safeRaw, safeTransWithBadge);
        }
      } else {
        finalHtml = renderModeInitial('default', safeRaw, safeTransWithBadge);
      }
      
      if (ITL.themeRenderer && typeof ITL.themeRenderer.renderFinalSubtitle === 'function') {
        return ITL.themeRenderer.renderFinalSubtitle(finalHtml, displayText, theme, { fontColor });
      }
      return finalHtml;
    };

    const isRollingOverlayMatch = (sentText, liveText) => {
      if (!sentText || !liveText) return false;
      if (sentText === liveText) return true;
      if (sentText.length >= 6 && liveText.startsWith(sentText)) return true;
      // Suffix-to-prefix rolling window match (YouTube Live drops words from the left while translation is in flight)
      const a = sentText.trim().toLowerCase();
      const b = liveText.trim().toLowerCase();
      if (a.length >= 6 && b.length >= 6) {
        const maxChar = Math.min(a.length, b.length, 20);
        for (let c = maxChar; c >= 4; c--) {
          if (a.endsWith(b.slice(0, c))) return true;
        }
      }
      return false;
    };

    if (ITL.settings && ITL.settings.useNativeTranslation) {
      let nativeDisplayText = String(displayText || '').replace(/\s*>>\s*/g, ' ').trim();
      if (ITL.translator && typeof ITL.translator.postProcessTranslation === 'function') {
        const cleanedNative = ITL.translator.postProcessTranslation(nativeDisplayText);
        if (cleanedNative) nativeDisplayText = cleanedNative;
      }
      if (ITL.channelProfile && typeof ITL.channelProfile.observeCaptionForAutoPack === 'function') {
        ITL.channelProfile.observeCaptionForAutoPack(nativeDisplayText, { silent: true });
      }
      const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
      if (ITL.settings.glossaryEnabled !== false && commonApi && typeof commonApi.applyGlossaryPostTranslate === 'function') {
        const packOpts = typeof commonApi.resolveGlossaryPackOptions === 'function'
          ? commonApi.resolveGlossaryPackOptions(ITL.settings, ITL.autoDetectedPacks)
          : {
              includeWuwa: ITL.settings.wuwaGlossaryEnabled !== false,
              includeGenshin: ITL.settings.genshinGlossaryEnabled === true,
              includeHsr: ITL.settings.hsrGlossaryEnabled === true,
              includeZzz: ITL.settings.zzzGlossaryEnabled === true,
              includeArknights: ITL.settings.arknightsGlossaryEnabled === true
            };
        const mergedGlossary = typeof commonApi.getMergedGlossaryEntries === 'function'
          ? commonApi.getMergedGlossaryEntries(ITL.settings.customGlossary, packOpts)
          : (ITL.settings.customGlossary || []);
        if (mergedGlossary.length > 0) {
          nativeDisplayText = commonApi.applyGlossaryPostTranslate(nativeDisplayText, mergedGlossary, [], { pass: 'post' });
        }
      }

      const renderNativeClean = (finalNativeText, animateCue, isRollingUpdate = false) => {
        const clampedNativeText = applyLiveLineClamp(finalNativeText);
        const nativeSafeRaw = highlightFn(clampedNativeText, wordGlow);
        // Bypass Google Translate: always render 1 clean line (never duplicate raw text twice)
        const initialHtml = renderModeInitial('default', nativeSafeRaw, nativeSafeRaw);

        const nextHtml = (ITL.themeRenderer && typeof ITL.themeRenderer.renderFinalSubtitle === 'function')
          ? ITL.themeRenderer.renderFinalSubtitle(initialHtml, clampedNativeText, theme, { fontColor })
          : initialHtml;
        if (isRollingUpdate && nextHtml !== lastRenderedHtml) stabilizeRollingHeight(true);
        const htmlChanged = setSubtitleHtmlIfChanged(nextHtml);

        applyEmotionClasses(clampedNativeText, isRollingUpdate);
        if (animateCue && htmlChanged && !isRollingUpdate) {
          triggerCueAnimation();
          spawnMangaSFX(clampedNativeText);
          if (ITL.settings && (ITL.settings.typewriterEffect || ITL.settings.animationLevel === 'typewriter')) applyTypewriterEffect(currentTextElement);
        }
        currentTextElement.style.opacity = '1';
        currentTextElement.style.transform = 'translateY(0)';
        markCaptionVisible();
        lastNativeRenderTs = Date.now();
        if (htmlChanged && ITL.history) ITL.history.update(finalNativeText);
      };

      // Smart Foreign-Leak Auto-Rescue + Self-Healing Track Guard in YT Instant mode:
      // 1) Rescues leaked raw CJK/Hangul chunks when YouTube Auto-Translate hiccups on react streams (0 calls on normal EN/ID cues).
      // 2) If 3 consecutive distinct cues are 100% pure foreign (0-1 Latin chars), auto-heals YouTube's CC Auto-Translate track once per 15s cooldown.
      const baseTarget = String(targetLang || '').toLowerCase().split('-')[0];
      const isLatinTarget = /^(?:en|id|ms|es|fr|de|pt|it|vi|tl|nl|pl|tr)$/.test(baseTarget);
      const foreignLeakMatches = isLatinTarget ? nativeDisplayText.match(/[\u3040-\u30ff\u4e00-\u9fff\u3400-\u4dbf\uac00-\ud7af]/g) : null;
      const hasForeignLeak = Boolean(foreignLeakMatches && foreignLeakMatches.length >= 2 && ITL.translator && ITL.translationTrigger);

      if (!hasForeignLeak) {
        consecutivePureForeignLeaks = 0;
        lastLeakedNativeText = "";
      } else if (!bypassSchedule) {
        const latinCount = (nativeDisplayText.match(/[A-Za-z]/g) || []).length;
        if (foreignLeakMatches.length >= 3 && latinCount < 2) {
          if (nativeDisplayText !== lastLeakedNativeText) {
            lastLeakedNativeText = nativeDisplayText;
            consecutivePureForeignLeaks++;
            const nowTs = Date.now();
            if (consecutivePureForeignLeaks >= 3 && (nowTs - lastNativeTrackHealTs) >= NATIVE_TRACK_HEAL_COOLDOWN_MS) {
              lastNativeTrackHealTs = nowTs;
              consecutivePureForeignLeaks = 0;
              if (typeof ITL.syncYouTubeCaptionTrack === 'function') {
                ITL.syncYouTubeCaptionTrack(true);
              }
            }
          }
        } else {
          consecutivePureForeignLeaks = 0;
          lastLeakedNativeText = "";
        }
      }

      if (hasForeignLeak) {
        if (nativeCoalesceTimer) {
          clearTimeout(nativeCoalesceTimer);
          nativeCoalesceTimer = null;
        }
        const cachedRescue = (typeof ITL.translator.getCachedTranslation === 'function')
          ? ITL.translator.getCachedTranslation(nativeDisplayText, targetLang)
          : null;
        if (cachedRescue && cachedRescue.translation) {
          lastRenderedSeq = ++cueScheduleSeq;
          renderNativeClean(cachedRescue.translation, isNewCue, !isNewCue);
          return;
        }
        if (!bypassSchedule) {
          if (!currentTextElement.innerHTML) {
            renderNativeClean(nativeDisplayText, isNewCue, false);
          }
          const reqSeq = ++cueScheduleSeq;
          ITL.translationTrigger.scheduleTranslation({
            text: nativeDisplayText,
            targetLang: targetLang,
            delay: 0,
            onResult: (transData) => {
              if (!currentText || !currentTextElement || (ITL.settings && ITL.settings.isSubtitleOverlayEnabled === false) || ITL.isChannelMuted) return;
              const isRolling = isRollingOverlayMatch(text, currentText) && text !== currentText;
              if (!isRollingOverlayMatch(text, currentText) && reqSeq <= lastRenderedSeq) return;
              lastRenderedSeq = Math.max(lastRenderedSeq, reqSeq);
              const rescuedText = (transData && transData.translation) ? transData.translation : nativeDisplayText;
              renderNativeClean(rescuedText, isNewCue || !isRolling, isRolling);
            },
            onError: () => {
              if (!currentText || !currentTextElement || (ITL.settings && ITL.settings.isSubtitleOverlayEnabled === false) || ITL.isChannelMuted) return;
              if (isRollingOverlayMatch(text, currentText)) {
                renderNativeClean(nativeDisplayText, isNewCue, false);
              }
            }
          });
        }
        return;
      }

      lastRenderedSeq = ++cueScheduleSeq;
      const nowNativeTs = Date.now();
      const sinceNativePaint = nowNativeTs - lastNativeRenderTs;
      // Micro-coalesce rapid mid-sentence YT Instant live revisions (<110ms) so text glides smoothly
      // instead of jittering 6-8x/sec, while new cues and forced rerenders paint at 0ms immediately.
      if (!isNewCue && !forceRerender && lastNativeRenderTs > 0 && sinceNativePaint < NATIVE_LIVE_COALESCE_MS) {
        if (nativeCoalesceTimer) clearTimeout(nativeCoalesceTimer);
        const queuedText = nativeDisplayText;
        const waitMs = Math.max(16, NATIVE_LIVE_COALESCE_MS - sinceNativePaint);
        nativeCoalesceTimer = setTimeout(() => {
          nativeCoalesceTimer = null;
          if (!ITL.settings || !ITL.settings.useNativeTranslation || !currentTextElement) return;
          renderNativeClean(queuedText, false, true);
        }, waitMs);
        return;
      }
      if (nativeCoalesceTimer) {
        clearTimeout(nativeCoalesceTimer);
        nativeCoalesceTimer = null;
      }
      renderNativeClean(nativeDisplayText, isNewCue, !isNewCue);
      return;
    }

    if (nativeCoalesceTimer) {
      clearTimeout(nativeCoalesceTimer);
      nativeCoalesceTimer = null;
    }
    const hasValidLastTrans = !!(lastTransData && lastTransData.text === displayText && lastTransData.targetLang === targetLang);

    if (cachedTrans) {
      lastRenderedSeq = ++cueScheduleSeq;
      lastTransData = { ...cachedTrans, text: displayText, targetLang: targetLang };
      const nextCachedHtml = renderTransData(cachedTrans);
      if (!isNewCue && nextCachedHtml !== lastRenderedHtml) stabilizeRollingHeight(true);
      const htmlChanged = setSubtitleHtmlIfChanged(nextCachedHtml);
      const renderedText = cachedTrans.translation || displayText;
      applyEmotionClasses(renderedText, !isNewCue);
      if (isNewCue && htmlChanged) {
        triggerCueAnimation();
        spawnMangaSFX(renderedText);
        if (ITL.settings && (ITL.settings.typewriterEffect || ITL.settings.animationLevel === 'typewriter')) applyTypewriterEffect(currentTextElement);
      }
      currentTextElement.style.opacity = '1';
      currentTextElement.style.transform = 'translateY(0)';
      markCaptionVisible();
      if (ITL.history) ITL.history.update(displayText, cachedTrans);
    } else if (hasValidLastTrans && forceRerender) {
      setSubtitleHtmlIfChanged(renderTransData(lastTransData));
      applyEmotionClasses(lastTransData.translation || displayText);
      currentTextElement.style.opacity = '1';
      currentTextElement.style.transform = 'translateY(0)';
      markCaptionVisible();
    } else {
      // If we don't have it cached, wait silently.
      // This leaves the OLD translated text on screen during the 400ms debounce
      // and subsequent API fetch, keeping the experience seamless.
      // However, if the screen is completely empty (no old text), we must ensure the container exists but remains hidden.
      if (!currentTextElement.innerHTML) {
         currentTextElement.innerHTML = "";
         currentTextElement.style.opacity = '0';
         if (overlayElement && overlayElement.classList) {
           overlayElement.classList.remove('itl-has-caption');
         }
      }
    }

    // 2. Debounce the translation fetch (400ms)
    if (!bypassSchedule && ITL.translationTrigger && !cachedTrans && !hasValidLastTrans) {
      const reqSeq = ++cueScheduleSeq;
      ITL.translationTrigger.scheduleTranslation({
        text: displayText,
        targetLang: targetLang,
        delay: 0,
        onResult: (transData) => {
          const isCompactPreview = Boolean(overlayElement && overlayElement.classList && overlayElement.classList.contains('itl-compact-player'));
          const isRollingContinuation = isRollingOverlayMatch(text, currentText);
          const isCompactContinuation = Boolean(isCompactPreview && currentText && text && text.startsWith(currentText));
          const isFresherUnrendered = Boolean(currentText && reqSeq > lastRenderedSeq);
          if (text !== currentText && !isRollingContinuation && !isCompactContinuation && !isFresherUnrendered) return;
          // Do not overwrite an already-rendered longer continuation of the same rolling sentence
          if (isRollingContinuation && lastTransData && lastTransData.text && lastTransData.text.startsWith(displayText) && lastTransData.text.length > displayText.length) {
            return;
          }
          lastRenderedSeq = Math.max(lastRenderedSeq, reqSeq);
          lastTransData = { ...transData, text: displayText, targetLang: targetLang };
          const isRollingUpdate = isRollingContinuation && text !== currentText;
          if (isRollingUpdate) stabilizeRollingHeight(true);
          const htmlChanged = setSubtitleHtmlIfChanged(renderTransData(transData));
          const renderedText = transData.translation || displayText;
          applyEmotionClasses(renderedText, isRollingUpdate);
          if (isNewCue && htmlChanged && !isRollingUpdate) triggerCueAnimation();
          if (htmlChanged && !isRollingUpdate) spawnMangaSFX(renderedText);
          if (htmlChanged && !isRollingUpdate && ITL.settings && (ITL.settings.typewriterEffect || ITL.settings.animationLevel === 'typewriter')) applyTypewriterEffect(currentTextElement);
          
          currentTextElement.style.opacity = '1';
          currentTextElement.style.transform = 'translateY(0)';
          markCaptionVisible();
          
          if (ITL.history) ITL.history.update(displayText, transData);
        },
        onError: () => {
          if (isRollingOverlayMatch(text, currentText) || (currentText && reqSeq > lastRenderedSeq)) {
            lastRenderedSeq = Math.max(lastRenderedSeq, reqSeq);
            // Smart Fallback: Store plain text + isFallback flag so subsequent re-renders never double-escape badge HTML
            lastTransData = { translation: displayText, sourceLang: 'auto', romaji: '', text: displayText, targetLang: targetLang, isFallback: true };
            setSubtitleHtmlIfChanged(renderTransData(lastTransData));
            applyEmotionClasses(displayText);
            if (isNewCue) triggerCueAnimation();
            spawnMangaSFX(displayText);
            currentTextElement.style.opacity = '1';
            currentTextElement.style.transform = 'translateY(0)';
            markCaptionVisible();
            if (ITL.history) ITL.history.update(displayText);
          }
        }
      });
    }
  }

  function softHideOverlay() {
    if (currentTextElement && currentTextElement._typewriterInterval) {
      clearInterval(currentTextElement._typewriterInterval);
      currentTextElement._typewriterInterval = null;
    }
    currentText = "";
    lastCueText = "";
    lastCueTime = 0;
    lastTransData = null;
    lastRenderedSeq = cueScheduleSeq;
    consecutivePureForeignLeaks = 0;
    lastLeakedNativeText = "";
    lastNativeRenderTs = 0;
    clearRollingHeightHold();
    if (currentTextElement) {
      currentTextElement.style.opacity = '0';
      currentTextElement.innerHTML = '';
    }
    if (overlayElement && overlayElement.classList) {
      overlayElement.classList.remove('itl-has-caption');
    }
    const sfxLayer = (typeof document !== 'undefined' && typeof document.getElementById === 'function')
      ? document.getElementById('itl-manga-sfx-layer')
      : null;
    if (sfxLayer) {
      sfxLayer.innerHTML = '';
    }
  }

  function clearOverlay() {
    if (clearTimeoutId) {
      clearTimeout(clearTimeoutId);
      clearTimeoutId = null;
    }
    if (ITL.overlay && ITL.overlay.hideGraceTimeoutId) {
      clearTimeout(ITL.overlay.hideGraceTimeoutId);
      ITL.overlay.hideGraceTimeoutId = null;
    }
    if (ITL.overlay && ITL.overlay.ghostTimeoutId) {
      clearTimeout(ITL.overlay.ghostTimeoutId);
      ITL.overlay.ghostTimeoutId = null;
    }
    if (currentTextElement && currentTextElement._typewriterInterval) {
      clearInterval(currentTextElement._typewriterInterval);
      currentTextElement._typewriterInterval = null;
    }
    if (controlsObserver) {
      controlsObserver.disconnect();
      controlsObserver = null;
      observedControlsPlayer = null;
    }
    if (compactResizeObserver) {
      compactResizeObserver.disconnect();
      compactResizeObserver = null;
      observedCompactContainer = null;
    }
    currentText = "";
    lastCueText = "";
    lastCueTime = 0;
    lastTransData = null;
    lastRenderedSeq = cueScheduleSeq;
    consecutivePureForeignLeaks = 0;
    lastLeakedNativeText = "";
    lastNativeRenderTs = 0;
    clearRollingHeightHold();
    isOverlayHovered = false;
    lastAppliedThemeClass = "";
    let existingOverlay = document.getElementById('yt-smart-translate-overlay');
    if (existingOverlay) {
      existingOverlay.remove();
    }
    overlayElement = null;
    currentTextElement = null;
    miniToolbarEl = null;
    tbBtnFontDec = null;
    tbFontValEl = null;
    tbBtnFontInc = null;
    tbBtnMode = null;
    tbBtnLock = null;
    rateLimitPillEl = null;
  }

  ITL.overlay = {
    create: createOverlay,
    updateVisibility: updateVisibility,
    updatePositioningMode: updatePositioningMode,
    applyThemeAndStyles: applyThemeAndStyles,
    syncMiniToolbar: syncMiniToolbar,
    setRateLimitBanner: setRateLimitBanner,
    _resetRateLimitDismissForTest: () => { rateLimitDismissedUntil = 0; },
    _resetNativeHealForTest: () => { consecutivePureForeignLeaks = 0; lastLeakedNativeText = ""; lastNativeTrackHealTs = 0; },
    isHovered: isHovered,
    updateCustomSubtitle: updateCustomSubtitle,
    updateControlsAvoidance: updateControlsAvoidance,
    syncPlayerState: () => { if (overlayElement) syncCompactPlayerState(getTargetContainer()); },
    calculateControlsOffset: calculateControlsOffset,
    softHide: softHideOverlay,
    clear: clearOverlay,
    get element() { return overlayElement; },
    get currentText() { return currentText; },
    get currentTextElement() { return currentTextElement; },
    get miniToolbarElement() { return miniToolbarEl; },
    get clearTimeoutId() { return clearTimeoutId; },
    set clearTimeoutId(t) { clearTimeoutId = t; }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ITL.overlay;
  }
})(window.ImmerseTL);
