// content/settings.js - Settings management, persistence, shortcuts, and live sync

if (typeof window === 'undefined') {
  global.window = {};
}
window.ImmerseTL = window.ImmerseTL || {};

(function (ITL) {
  const SHORTCUT_DEDUP_MS = 1000;
  let lastSubToggleTs = 0;
  let lastHistToggleTs = 0;
  let lastResetPosTs = 0;

  // Default Settings State (Using shared common.js if available)
  ITL.settings = (typeof window !== 'undefined' && window.ImmerseTL_Common)
    ? Object.assign({}, window.ImmerseTL_Common.DEFAULT_SETTINGS)
    : {
        isSubtitleOverlayEnabled: true,
        fontSize: 28,
        bgOpacity: 60,
        bgBlur: 8,
        fontColor: '#ffffff',
        textGradient: 'none',
        fontFamily: 'default',
        customFontName: '',
        fontWeight: 600,
        letterSpacing: 0,
        speakerColorEnabled: true,
        subtitleTheme: 'default',
        subtitleAlign: 'center',
        subtitleMaxWidth: 80,
        subtitleMaxLines: 'auto',
        subtitleRadius: 'theme',
        subtitleTexture: 'none',
        uiLang: 'en',
        targetLang: 'id',
        translateMode: 'default',
        shortsTranslateMode: 'default',
        minHoldTime: 'off',
        translationQuality: 'balanced',
        subtitleDelayMs: '0',
        dualTopTrack: 'auto',
        dualSwapOrder: false,
        dualBlurTranslation: false,
        dualRefScale: 82,
        dualRefColor: 'auto',
        animationLevel: 'full',
        showHistory: false,
        showHoverToolbar: true,
        isFreeFloating: false,
        isPositionLocked: false,
        isShortsPositionLocked: false,
        fullscreenFontSize: null,
        theaterFontSize: null,
        shortsFontSize: 18,
        wordGlowEnabled: true,
        ambientGlowEnabled: false,
        autoEmojiEnabled: false,
        typewriterEffect: false,
        emotionDetection: false,
        mangaSfxEnabled: false,
        useNativeTranslation: false,
        glossaryEnabled: true,
        autoDetectGlossaryPack: true,
        wuwaGlossaryEnabled: true,
        genshinGlossaryEnabled: false,
        hsrGlossaryEnabled: false,
        zzzGlossaryEnabled: false,
        arknightsGlossaryEnabled: false,
        customGlossary: [],
        channelProfiles: {},
        disabledChannels: [],
        lastGlobalProfile: null,
        activePreset: 'custom',
        customPresets: {},
        dragX: 0,
        dragY: 0,
        fullscreenDragX: 0,
        fullscreenDragY: 0,
        shortsDragX: 0,
        shortsDragY: 0,
        historyDragX: 0,
        historyDragY: 0
      };

  let trackBridgeLoading = false;
  let pendingTrackSyncDetail = null;

  function dispatchYouTubeTrackSync(detail) {
    try {
      if (typeof window === 'undefined' || typeof CustomEvent !== 'function') return;
      if (trackBridgeLoading) {
        pendingTrackSyncDetail = detail;
        return;
      }
      if (!window.__itlTrackBridgeInjected && typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function' && typeof document !== 'undefined' && document.documentElement) {
        window.__itlTrackBridgeInjected = true;
        trackBridgeLoading = true;
        pendingTrackSyncDetail = detail;
        const s = document.createElement('script');
        s.src = chrome.runtime.getURL('content/yt-track-bridge.js');
        s.onload = () => {
          trackBridgeLoading = false;
          try { s.remove(); } catch (e) {}
          const nextDetail = pendingTrackSyncDetail || detail;
          pendingTrackSyncDetail = null;
          window.dispatchEvent(new CustomEvent('itl-set-yt-track', { detail: nextDetail }));
        };
        s.onerror = () => {
          trackBridgeLoading = false;
          window.__itlTrackBridgeInjected = false;
          pendingTrackSyncDetail = null;
          try { s.remove(); } catch (e) {}
        };
        document.documentElement.appendChild(s);
      } else {
        window.dispatchEvent(new CustomEvent('itl-set-yt-track', { detail }));
      }
    } catch (e) {}
  }

  function syncYouTubeCaptionTrack(force = false) {
    if (!ITL.settings || ITL.settings.isSubtitleOverlayEnabled === false) return;
    if (ITL.settings.useNativeTranslation === true) {
      dispatchYouTubeTrackSync({ mode: 'translate', targetLang: ITL.settings.targetLang || 'id', force: Boolean(force) });
    } else {
      dispatchYouTubeTrackSync({ mode: 'original' });
    }
  }

  function isExtensionValid() {
    try {
      return typeof chrome !== 'undefined' && chrome.runtime && !!chrome.runtime.id;
    } catch (e) {
      return false;
    }
  }

  /**
   * Unified live patch applier used by both chrome.storage.onChanged and
   * chrome.runtime.onMessage to eliminate duplicate code and prevent redundant
   * double DOM re-renders when both channels report the same values.
   */
  function applySettingsPatch(patch) {
    if (!patch || typeof patch !== 'object') return false;

    let changed = false;
    let needsThemeRerender = false;

    const updateField = (key, rawVal, fallbackVal, triggersRerender = true) => {
      if (rawVal === undefined) return false;
      const nextVal = fallbackVal !== undefined ? (rawVal || fallbackVal) : rawVal;
      if (ITL.settings[key] === nextVal) return false;
      ITL.settings[key] = nextVal;
      changed = true;
      if (triggersRerender) needsThemeRerender = true;
      return true;
    };

    if (updateField('isSubtitleOverlayEnabled', patch.isSubtitleOverlayEnabled, undefined, false)) {
      if (ITL.settings.isSubtitleOverlayEnabled && ITL.overlay && (!ITL.overlay.element || !ITL.overlay.element.isConnected) && typeof ITL.overlay.create === 'function') {
        ITL.overlay.create();
      }
      if (ITL.overlay && typeof ITL.overlay.updateVisibility === 'function') {
        ITL.overlay.updateVisibility();
      }
      if (ITL.settings.isSubtitleOverlayEnabled) {
        if (ITL.captionSource && typeof ITL.captionSource.checkObserver === 'function') {
          ITL.captionSource.checkObserver();
        }
        if (ITL.captionSource && typeof ITL.captionSource.syncCurrentCaption === 'function') {
          ITL.captionSource.syncCurrentCaption();
        }
      } else {
        if (ITL.translationTrigger && typeof ITL.translationTrigger.cancelPendingTranslation === 'function') {
          ITL.translationTrigger.cancelPendingTranslation();
        }
        if (ITL.cueStabilizer && typeof ITL.cueStabilizer.cleanup === 'function') {
          ITL.cueStabilizer.cleanup();
        }
      }
      if (ITL.ambientGlow && typeof ITL.ambientGlow.syncState === 'function') {
        ITL.ambientGlow.syncState();
      }
    }

    updateField('fontSize', patch.fontSize);
    updateField('theaterFontSize', patch.theaterFontSize);
    updateField('fullscreenFontSize', patch.fullscreenFontSize);
    updateField('shortsFontSize', patch.shortsFontSize);
    updateField('bgOpacity', patch.bgOpacity);
    updateField('bgBlur', patch.bgBlur);
    updateField('fontColor', patch.fontColor, '#ffffff');
    updateField('textGradient', patch.textGradient, 'none');
    updateField('fontFamily', patch.fontFamily, 'default');
    updateField('customFontName', patch.customFontName, '');
    updateField('fontWeight', patch.fontWeight);
    updateField('letterSpacing', patch.letterSpacing);
    updateField('speakerColorEnabled', patch.speakerColorEnabled);
    updateField('subtitleTheme', patch.subtitleTheme, 'default');
    updateField('subtitleAlign', patch.subtitleAlign, 'center');
    updateField('subtitleMaxWidth', patch.subtitleMaxWidth);
    updateField('subtitleMaxLines', patch.subtitleMaxLines, 'auto');
    updateField('subtitleRadius', patch.subtitleRadius, 'theme');
    updateField('subtitleTexture', patch.subtitleTexture, 'none');
    const modeChanged = updateField('translateMode', patch.translateMode, 'default');
    const shortsModeChanged = updateField('shortsTranslateMode', patch.shortsTranslateMode);
    // Selecting Dual mode automatically disables raw Bypass Google so Romaji + Translation works in 1 click
    if ((modeChanged && ITL.settings.translateMode === 'dual' || shortsModeChanged && ITL.settings.shortsTranslateMode === 'dual') && patch.useNativeTranslation === undefined) {
      updateField('useNativeTranslation', false);
    }
    const dualTrackChanged = updateField('dualTopTrack', patch.dualTopTrack, 'auto');
    updateField('dualSwapOrder', patch.dualSwapOrder);
    updateField('dualBlurTranslation', patch.dualBlurTranslation);
    updateField('dualRefScale', patch.dualRefScale);
    updateField('dualRefColor', patch.dualRefColor, 'auto');
    const animLevelChanged = updateField('animationLevel', patch.animationLevel, 'full');
    if (animLevelChanged && ITL.settings.animationLevel !== 'typewriter' && patch.typewriterEffect === undefined && ITL.settings.typewriterEffect === true) {
      updateField('typewriterEffect', false);
    }
    updateField('minHoldTime', patch.minHoldTime, 'off');
    updateField('wordGlowEnabled', patch.wordGlowEnabled);
    if (updateField('ambientGlowEnabled', patch.ambientGlowEnabled, undefined, false)) {
      if (ITL.ambientGlow && typeof ITL.ambientGlow.syncState === 'function') {
        ITL.ambientGlow.syncState();
      }
    }
    updateField('autoEmojiEnabled', patch.autoEmojiEnabled);
    const nativeChanged = updateField('useNativeTranslation', patch.useNativeTranslation);
    const needsDualRetranslate = (
      (modeChanged && ITL.settings.translateMode === 'dual') ||
      (shortsModeChanged && ITL.settings.shortsTranslateMode === 'dual') ||
      (nativeChanged && ITL.settings.useNativeTranslation === false) ||
      (dualTrackChanged && (ITL.settings.translateMode === 'dual' || ITL.settings.shortsTranslateMode === 'dual'))
    );
    updateField('typewriterEffect', patch.typewriterEffect);
    updateField('emotionDetection', patch.emotionDetection);
    updateField('mangaSfxEnabled', patch.mangaSfxEnabled);
    const fxKeys = (typeof window !== 'undefined' && window.ImmerseTL_Common && window.ImmerseTL_Common.INVISIBLE_FX_KEYS) || [];
    fxKeys.forEach((key) => updateField(key, patch[key]));
    updateField('activePreset', patch.activePreset, undefined, false);

    const autoDetectChanged = updateField('autoDetectGlossaryPack', patch.autoDetectGlossaryPack, undefined, false);
    const wuwaChanged = updateField('wuwaGlossaryEnabled', patch.wuwaGlossaryEnabled, undefined, false);
    const genshinChanged = updateField('genshinGlossaryEnabled', patch.genshinGlossaryEnabled, undefined, false);
    const hsrChanged = updateField('hsrGlossaryEnabled', patch.hsrGlossaryEnabled, undefined, false);
    const zzzChanged = updateField('zzzGlossaryEnabled', patch.zzzGlossaryEnabled, undefined, false);
    const arknightsChanged = updateField('arknightsGlossaryEnabled', patch.arknightsGlossaryEnabled, undefined, false);
    const glossaryPackChanged = autoDetectChanged || wuwaChanged || genshinChanged || hsrChanged || zzzChanged || arknightsChanged;

    if (autoDetectChanged && ITL.channelProfile && typeof ITL.channelProfile.syncAutoGlossaryPacks === 'function') {
      ITL.channelProfile.syncAutoGlossaryPacks();
    }

    const glossaryToggleChanged = updateField('glossaryEnabled', patch.glossaryEnabled, undefined, false);
    let glossaryChanged = glossaryToggleChanged || glossaryPackChanged;

    if (patch.customGlossary !== undefined) {
      const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
      const nextCustomGlossary = (commonApi && typeof commonApi.validateGlossaryEntries === 'function')
        ? commonApi.validateGlossaryEntries(patch.customGlossary)
        : (Array.isArray(patch.customGlossary) ? patch.customGlossary : []);
      if (JSON.stringify(ITL.settings.customGlossary) !== JSON.stringify(nextCustomGlossary)) {
        ITL.settings.customGlossary = nextCustomGlossary;
        glossaryChanged = true;
        changed = true;
      }
    }

    if (glossaryChanged) {
      if (ITL.translator && typeof ITL.translator.clearCache === 'function') {
        ITL.translator.clearCache();
      }
      if (ITL.translationTrigger && typeof ITL.translationTrigger.invalidateCurrentRequest === 'function') {
        ITL.translationTrigger.invalidateCurrentRequest();
      }
      if (ITL.cueStabilizer && typeof ITL.cueStabilizer.retranslateCurrentCue === 'function') {
        ITL.cueStabilizer.retranslateCurrentCue();
      } else if (ITL.captionSource && typeof ITL.captionSource.syncCurrentCaption === 'function') {
        ITL.captionSource.syncCurrentCaption();
      }
    }

    if (patch.channelProfiles !== undefined) {
      const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
      ITL.settings.channelProfiles = (commonApi && typeof commonApi.validateChannelProfiles === 'function')
        ? commonApi.validateChannelProfiles(patch.channelProfiles)
        : (patch.channelProfiles || {});
      changed = true;
      if (ITL.channelProfile && typeof ITL.channelProfile.syncForCurrentChannel === 'function') {
        ITL.channelProfile.syncForCurrentChannel(0, true);
      }
    }
    if (patch.lastGlobalProfile !== undefined) {
      ITL.settings.lastGlobalProfile = patch.lastGlobalProfile || null;
      changed = true;
    }

    if (updateField('uiLang', patch.uiLang, 'en', true)) {
      if (ITL.history && typeof ITL.history.updateLocaleStrings === 'function') {
        ITL.history.updateLocaleStrings();
      }
    }

    updateField('translationQuality', patch.translationQuality, 'balanced', false);
    updateField('subtitleDelayMs', patch.subtitleDelayMs, '0', false);
    if (updateField('disabledChannels', patch.disabledChannels, undefined, false)) {
      if (ITL.channelProfile && typeof ITL.channelProfile.syncForCurrentChannel === 'function') {
        ITL.channelProfile.syncForCurrentChannel(0, true);
      }
    }
    const targetLangChanged = updateField('targetLang', patch.targetLang, 'id', true);
    if (targetLangChanged) {
      if (ITL.translator && typeof ITL.translator.resetContext === 'function') {
        ITL.translator.resetContext();
      }
      if (ITL.translationTrigger && typeof ITL.translationTrigger.invalidateCurrentRequest === 'function') {
        ITL.translationTrigger.invalidateCurrentRequest();
      }
      if (ITL.cueStabilizer && typeof ITL.cueStabilizer.retranslateCurrentCue === 'function') {
        ITL.cueStabilizer.retranslateCurrentCue();
      }
    }

    if (ITL.settings.useNativeTranslation === true && (nativeChanged || targetLangChanged)) {
      dispatchYouTubeTrackSync({ mode: 'translate', targetLang: ITL.settings.targetLang || 'id' });
      if (ITL.overlay && typeof ITL.overlay.setRateLimitBanner === 'function') {
        ITL.overlay.setRateLimitBanner(false);
      }
    } else if (!ITL.settings.useNativeTranslation && (needsDualRetranslate || targetLangChanged)) {
      dispatchYouTubeTrackSync({ mode: 'original' });
    }

    if (updateField('dragX', patch.dragX, undefined, false)) {
      const inShorts = Boolean(ITL.overlay && ITL.overlay.element && ITL.overlay.element.classList && ITL.overlay.element.classList.contains('itl-shorts-mode'));
      const inFs = Boolean(typeof document !== 'undefined' && document.fullscreenElement);
      if (!inShorts && !inFs && ITL.overlay && ITL.overlay.element) {
        ITL.overlay.element.style.setProperty('--drag-x', ITL.settings.dragX + 'px');
      }
    }
    if (updateField('dragY', patch.dragY, undefined, false)) {
      const inShorts = Boolean(ITL.overlay && ITL.overlay.element && ITL.overlay.element.classList && ITL.overlay.element.classList.contains('itl-shorts-mode'));
      const inFs = Boolean(typeof document !== 'undefined' && document.fullscreenElement);
      if (!inShorts && !inFs && ITL.overlay && ITL.overlay.element) {
        ITL.overlay.element.style.setProperty('--drag-y', ITL.settings.dragY + 'px');
      }
    }
    if (updateField('fullscreenDragX', patch.fullscreenDragX, undefined, false)) {
      const inFs = Boolean(typeof document !== 'undefined' && document.fullscreenElement);
      if (inFs && ITL.overlay && ITL.overlay.element) {
        ITL.overlay.element.style.setProperty('--drag-x', ITL.settings.fullscreenDragX + 'px');
      }
    }
    if (updateField('fullscreenDragY', patch.fullscreenDragY, undefined, false)) {
      const inFs = Boolean(typeof document !== 'undefined' && document.fullscreenElement);
      if (inFs && ITL.overlay && ITL.overlay.element) {
        ITL.overlay.element.style.setProperty('--drag-y', ITL.settings.fullscreenDragY + 'px');
      }
    }
    if (updateField('shortsDragX', patch.shortsDragX, undefined, false)) {
      const inShorts = Boolean(ITL.overlay && ITL.overlay.element && ITL.overlay.element.classList && ITL.overlay.element.classList.contains('itl-shorts-mode'));
      if (inShorts && ITL.overlay && ITL.overlay.element) {
        ITL.overlay.element.style.setProperty('--drag-x', ITL.settings.shortsDragX + 'px');
      }
    }
    if (updateField('shortsDragY', patch.shortsDragY, undefined, false)) {
      const inShorts = Boolean(ITL.overlay && ITL.overlay.element && ITL.overlay.element.classList && ITL.overlay.element.classList.contains('itl-shorts-mode'));
      if (inShorts && ITL.overlay && ITL.overlay.element) {
        ITL.overlay.element.style.setProperty('--drag-y', ITL.settings.shortsDragY + 'px');
      }
    }
    if (updateField('historyDragX', patch.historyDragX, undefined, false)) {
      if (ITL.history && ITL.history.overlay) {
        ITL.history.overlay.style.setProperty('--drag-x', ITL.settings.historyDragX + 'px');
      }
    }
    if (updateField('historyDragY', patch.historyDragY, undefined, false)) {
      if (ITL.history && ITL.history.overlay) {
        ITL.history.overlay.style.setProperty('--drag-y', ITL.settings.historyDragY + 'px');
      }
    }

    if (patch.resetPos) {
      ITL.settings.dragX = 0;
      ITL.settings.dragY = 0;
      ITL.settings.fullscreenDragX = 0;
      ITL.settings.fullscreenDragY = 0;
      ITL.settings.shortsDragX = 0;
      ITL.settings.shortsDragY = 0;
      ITL.settings.historyDragX = 0;
      ITL.settings.historyDragY = 0;
      changed = true;
      if (ITL.overlay && ITL.overlay.element) {
        ITL.overlay.element.style.setProperty('--drag-x', '0px');
        ITL.overlay.element.style.setProperty('--drag-y', '0px');
      }
      if (ITL.history && ITL.history.overlay) {
        ITL.history.overlay.style.setProperty('--drag-x', '0px');
        ITL.history.overlay.style.setProperty('--drag-y', '0px');
      }
    }

    if (updateField('showHistory', patch.showHistory, undefined, false)) {
      if (ITL.history && typeof ITL.history.ensureOverlay === 'function') {
        ITL.history.ensureOverlay();
        if (ITL.history.overlay) {
          ITL.history.overlay.style.display = ITL.settings.showHistory ? 'flex' : 'none';
          if (ITL.settings.showHistory && typeof ITL.history.ensureInBounds === 'function') {
            ITL.history.ensureInBounds();
          }
          if (typeof ITL.history.render === 'function') {
            ITL.history.render();
          }
        }
      }
    }

    if (updateField('showHoverToolbar', patch.showHoverToolbar, undefined, false)) {
      if (ITL.overlay && typeof ITL.overlay.syncMiniToolbar === 'function') {
        ITL.overlay.syncMiniToolbar();
      }
    }
    if (updateField('isPositionLocked', patch.isPositionLocked, undefined, false)) {
      if (ITL.overlay && typeof ITL.overlay.syncMiniToolbar === 'function') {
        ITL.overlay.syncMiniToolbar();
      }
    }
    if (updateField('isShortsPositionLocked', patch.isShortsPositionLocked, undefined, false)) {
      if (ITL.overlay && typeof ITL.overlay.syncMiniToolbar === 'function') {
        ITL.overlay.syncMiniToolbar();
      }
    }

    if (updateField('isFreeFloating', patch.isFreeFloating, undefined, true)) {
      if (ITL.overlay && typeof ITL.overlay.updatePositioningMode === 'function') {
        ITL.overlay.updatePositioningMode();
      }
      if (ITL.history && typeof ITL.history.updatePositioningMode === 'function') {
        ITL.history.updatePositioningMode();
      }
    }

    if (needsDualRetranslate) {
      if (ITL.translationTrigger && typeof ITL.translationTrigger.invalidateCurrentRequest === 'function') {
        ITL.translationTrigger.invalidateCurrentRequest();
      }
      const isAnyDual = ITL.settings.translateMode === 'dual' || ITL.settings.shortsTranslateMode === 'dual';
      if (isAnyDual && ITL.settings.dualTopTrack !== 'original' && ITL.translator && typeof ITL.translator.clearCache === 'function') {
        ITL.translator.clearCache();
      }
    }

    if (needsThemeRerender && ITL.overlay && typeof ITL.overlay.applyThemeAndStyles === 'function') {
      // A settings change may rebuild the visual layout, but must never be
      // treated as a fresh caption cue (which would replay the entrance).
      ITL.overlay.applyThemeAndStyles(true, false);
    }

    if (needsDualRetranslate) {
      if (ITL.cueStabilizer && typeof ITL.cueStabilizer.retranslateCurrentCue === 'function' && ITL.cueStabilizer.currentText) {
        ITL.cueStabilizer.retranslateCurrentCue();
      } else if (ITL.captionSource && typeof ITL.captionSource.syncCurrentCaption === 'function') {
        ITL.captionSource.syncCurrentCaption();
      }
    }

    return changed;
  }

  function toggleSubtitle() {
    const now = Date.now();
    if (now - lastSubToggleTs < SHORTCUT_DEDUP_MS) return false;
    lastSubToggleTs = now;

    const nextState = !(ITL.settings && ITL.settings.isSubtitleOverlayEnabled !== false);
    if (ITL.settings) {
      ITL.settings.isSubtitleOverlayEnabled = nextState;
    }
    if (ITL.overlay && typeof ITL.overlay.updateVisibility === 'function') {
      ITL.overlay.updateVisibility();
    }
    if (nextState) {
      if (ITL.captionSource && typeof ITL.captionSource.syncCurrentCaption === 'function') {
        ITL.captionSource.syncCurrentCaption();
      }
    } else {
      if (ITL.translationTrigger && typeof ITL.translationTrigger.cancelPendingTranslation === 'function') {
        ITL.translationTrigger.cancelPendingTranslation();
      }
      if (ITL.cueStabilizer && typeof ITL.cueStabilizer.cleanup === 'function') {
        ITL.cueStabilizer.cleanup();
      }
    }
    if (ITL.ambientGlow && typeof ITL.ambientGlow.syncState === 'function') {
      ITL.ambientGlow.syncState();
    }
    if (isExtensionValid() && chrome.storage && chrome.storage.local) {
      try { chrome.storage.local.set({ isSubtitleOverlayEnabled: nextState }); } catch (err) {}
    }
    return true;
  }

  function toggleHistory() {
    const now = Date.now();
    if (now - lastHistToggleTs < SHORTCUT_DEDUP_MS) return false;
    lastHistToggleTs = now;

    const nextState = !(ITL.settings && ITL.settings.showHistory === true);
    if (ITL.settings) {
      ITL.settings.showHistory = nextState;
    }
    if (ITL.history && typeof ITL.history.ensureOverlay === 'function') {
      ITL.history.ensureOverlay();
      if (ITL.history.overlay) {
        ITL.history.overlay.style.display = nextState ? 'flex' : 'none';
        if (nextState) {
          if (typeof ITL.history.render === 'function') ITL.history.render();
          if (typeof ITL.history.ensureInBounds === 'function') ITL.history.ensureInBounds();
        }
      }
    }
    if (isExtensionValid() && chrome.storage && chrome.storage.local) {
      try { chrome.storage.local.set({ showHistory: nextState }); } catch (err) {}
    }
    return true;
  }

  function resetPositions() {
    const now = Date.now();
    if (now - lastResetPosTs < SHORTCUT_DEDUP_MS) return false;
    lastResetPosTs = now;

    if (ITL.settings) {
      ITL.settings.dragX = 0;
      ITL.settings.dragY = 0;
      ITL.settings.fullscreenDragX = 0;
      ITL.settings.fullscreenDragY = 0;
      ITL.settings.shortsDragX = 0;
      ITL.settings.shortsDragY = 0;
      ITL.settings.historyDragX = 0;
      ITL.settings.historyDragY = 0;
    }
    const overlay = (ITL.overlay && ITL.overlay.element) ||
      (typeof document !== 'undefined' && typeof document.getElementById === 'function' ? document.getElementById('yt-smart-translate-overlay') : null);
    const history = (ITL.history && ITL.history.overlay) ||
      (typeof document !== 'undefined' && typeof document.getElementById === 'function' ? document.getElementById('yt-smart-translate-history') : null);

    if (overlay && overlay.style && typeof overlay.style.setProperty === 'function') {
      overlay.style.setProperty('--drag-x', '0px');
      overlay.style.setProperty('--drag-y', '0px');
    }
    if (history && history.style && typeof history.style.setProperty === 'function') {
      history.style.setProperty('--drag-x', '0px');
      history.style.setProperty('--drag-y', '0px');
    }
    if (isExtensionValid() && chrome.storage && chrome.storage.local) {
      try {
        chrome.storage.local.set({
          dragX: 0, dragY: 0,
          fullscreenDragX: 0, fullscreenDragY: 0,
          shortsDragX: 0, shortsDragY: 0,
          historyDragX: 0, historyDragY: 0
        });
      } catch (err) {}
    }
    return true;
  }

  function applySettings() {
    if (!isExtensionValid() || !chrome.storage || !chrome.storage.local) return;
    try {
      const defaultState = (typeof window !== 'undefined' && window.ImmerseTL_Common)
        ? window.ImmerseTL_Common.DEFAULT_SETTINGS
        : ITL.settings;

      chrome.storage.local.get(defaultState, (items) => {
        if (!isExtensionValid() || (chrome.runtime && chrome.runtime.lastError)) return;

        const validItems = (typeof window !== 'undefined' && window.ImmerseTL_Common && typeof window.ImmerseTL_Common.validateSettings === 'function')
          ? window.ImmerseTL_Common.validateSettings(items)
          : items;

        ITL.settings = Object.assign({}, ITL.settings, validItems);

        if (ITL.overlay && ITL.overlay.element) {
          const inShorts = Boolean(ITL.overlay.element.classList && ITL.overlay.element.classList.contains('itl-shorts-mode'));
          const inFs = Boolean(typeof document !== 'undefined' && document.fullscreenElement);
          const dx = inShorts ? (ITL.settings.shortsDragX || 0) : (inFs ? (ITL.settings.fullscreenDragX || 0) : (ITL.settings.dragX || 0));
          const dy = inShorts ? (ITL.settings.shortsDragY || 0) : (inFs ? (ITL.settings.fullscreenDragY || 0) : (ITL.settings.dragY || 0));
          ITL.overlay.element.style.setProperty('--drag-x', dx + 'px');
          ITL.overlay.element.style.setProperty('--drag-y', dy + 'px');
        }

        if (ITL.overlay && typeof ITL.overlay.applyThemeAndStyles === 'function') {
          ITL.overlay.applyThemeAndStyles(true, false);
        }
        if (ITL.overlay && typeof ITL.overlay.updateVisibility === 'function') {
          ITL.overlay.updateVisibility();
        }
        if (ITL.ambientGlow && typeof ITL.ambientGlow.syncState === 'function') {
          ITL.ambientGlow.syncState();
        }
        if (ITL.settings.isSubtitleOverlayEnabled !== false && ITL.settings.useNativeTranslation === true) {
          syncYouTubeCaptionTrack();
        }

        if (ITL.history && typeof ITL.history.ensureOverlay === 'function') {
          ITL.history.ensureOverlay();
          if (typeof ITL.history.updateLocaleStrings === 'function') {
            ITL.history.updateLocaleStrings();
          }
          if (ITL.history.overlay) {
            ITL.history.overlay.style.display = ITL.settings.showHistory ? 'flex' : 'none';
            ITL.history.overlay.style.setProperty('--drag-x', ITL.settings.historyDragX + 'px');
            ITL.history.overlay.style.setProperty('--drag-y', ITL.settings.historyDragY + 'px');
            if (typeof ITL.history.render === 'function') {
              ITL.history.render();
            }
          }
        }
        if (ITL.channelProfile && typeof ITL.channelProfile.syncForCurrentChannel === 'function') {
          ITL.channelProfile.syncForCurrentChannel(0, true);
        }
      });
    } catch (e) {
      if (e && e.message && e.message.includes('Extension context invalidated')) {
        return;
      }
      console.warn("[ImmerseTL] applySettings failed:", e);
    }
  }

  // Real-time Storage Listener
  try {
    if (isExtensionValid() && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, namespace) => {
        if (!isExtensionValid() || namespace !== 'local' || !changes) return;
        const patch = {};
        for (const [key, changeObj] of Object.entries(changes)) {
          if (changeObj && 'newValue' in changeObj) {
            patch[key] = changeObj.newValue;
          }
        }
        applySettingsPatch(patch);
      });
    }
  } catch (e) {
    if (!e || !e.message || !e.message.includes('Extension context invalidated')) {
      console.warn("[ImmerseTL] storage.onChanged listener failed:", e);
    }
  }

  // Real-time messages from popup & shortcuts
  try {
    if (isExtensionValid() && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (!isExtensionValid() || !request) return;
        if ((request.action === 'updateLiveSettings' || request.action === 'applyPreset') && (request.settings || request.preset)) {
          applySettingsPatch(request.settings || request.preset);
          if (typeof sendResponse === 'function') {
            sendResponse({ success: true });
          }
        } else if (request.action === 'getActiveChannelInfo') {
          const info = (ITL.channelProfile && typeof ITL.channelProfile.extractChannelInfo === 'function')
            ? ITL.channelProfile.extractChannelInfo()
            : null;
          const autoDetectedPacks = (ITL.channelProfile && typeof ITL.channelProfile.getAutoDetectedPacks === 'function')
            ? ITL.channelProfile.getAutoDetectedPacks()
            : (Array.isArray(ITL.autoDetectedPacks) ? ITL.autoDetectedPacks : []);
          if (typeof sendResponse === 'function') {
            sendResponse({ channel: info, autoDetectedPacks });
          }
        } else if (request.command === 'toggle_subtitle') {
          toggleSubtitle();
        }
      });
    }
  } catch (e) {
    if (!e || !e.message || !e.message.includes('Extension context invalidated')) {
      console.warn("[ImmerseTL] onMessage listener failed:", e);
    }
  }

  ITL.applySettings = applySettings;
  ITL.applySettingsPatch = applySettingsPatch;
  ITL.syncYouTubeCaptionTrack = syncYouTubeCaptionTrack;

  // Hydrate persisted settings immediately at script load in browser context
  if (typeof module === 'undefined') {
    applySettings();
  }
  ITL.shortcuts = {
    toggleSubtitle,
    toggleHistory,
    resetPositions,
    _resetDedupForTest: () => {
      lastSubToggleTs = 0;
      lastHistToggleTs = 0;
      lastResetPosTs = 0;
    }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      applySettings,
      applySettingsPatch,
      syncYouTubeCaptionTrack,
      shortcuts: ITL.shortcuts
    };
  }
})(window.ImmerseTL);
