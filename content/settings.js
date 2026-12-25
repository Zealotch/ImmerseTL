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
        fontSize: 18,
        bgOpacity: 80,
        bgBlur: 2,
        fontColor: '#ffffff',
        textGradient: 'none',
        fontFamily: 'vtuber',
        customFontName: '',
        fontWeight: 800,
        letterSpacing: 0,
        subtitleLineHeight: 1.4,
        speakerColorEnabled: true,
        subtitleTheme: 'invisible',
        subtitleAlign: 'center',
        subtitlePositionAnchor: 'bottom',
        subtitleMaxWidth: 75,
        subtitleMaxLines: 'auto',
        subtitleRadius: 'theme',
        subtitleTexture: 'none',
        cinemaScrimEnabled: true,
        pendingPulseEnabled: false,
        uiLang: 'en',
        uiAccent: 'red',
        targetLang: 'en',
        translateMode: 'default',
        shortsTranslateMode: null,
        minHoldTime: '2500',
        translationQuality: 'accurate',
        subtitleDelayMs: '0',
        dualTopTrack: 'auto',
        dualSwapOrder: false,
        dualBlurTranslation: false,
        dualRefScale: 80,
        dualRefColor: 'auto',
        animationLevel: 'subtle',
        showHistory: false,
        showHoverToolbar: false,
        isFreeFloating: false,
        isPositionLocked: true,
        isShortsPositionLocked: true,
        fullscreenFontSize: null,
        theaterFontSize: null,
        shortsFontSize: 16,
        wordGlowEnabled: false,
        ambientGlowEnabled: false,
        autoEmojiEnabled: false,
        typewriterEffect: false,
        emotionDetection: false,
        mangaSfxEnabled: false,
        useNativeTranslation: false,
        voiceSyncExtension: true,
        voiceSyncYtInstant: true,
        glossaryEnabled: true,
        autoDetectGlossaryPack: true,
        wuwaGlossaryEnabled: false,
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
        historyDragY: 0,
        invisibleFxEnabled: true,
        invisibleFxStyle: 'both',
        invisibleOutlineWidth: 2,
        invisibleOutlineColor: '#000000',
        invisibleOutlineOpacity: 80,
        invisibleShadowBlur: 0,
        invisibleShadowOffsetX: 2,
        invisibleShadowOffsetY: 2,
        invisibleShadowStrength: 2,
        invisibleShadowColor: '#000000',
        invisibleShadowOpacity: 100
      };

  let trackBridgeLoading = false;
  let pendingTrackSyncDetail = null;
  let bridgeReadySignaled = false;

  function dispatchYouTubeTrackSync(detail) {
    try {
      if (typeof window === 'undefined' || typeof CustomEvent !== 'function') return;
      if (trackBridgeLoading) {
        pendingTrackSyncDetail = detail;
        return;
      }
      const bridgeAlreadyLoaded = Boolean(typeof document !== 'undefined' && document.documentElement && document.documentElement.dataset && document.documentElement.dataset.itlTrackBridge === '1');
      if (bridgeAlreadyLoaded) {
        window.__itlTrackBridgeInjected = true;
        if (!bridgeReadySignaled) {
          bridgeReadySignaled = true;
          window.dispatchEvent(new CustomEvent('itl-yt-bridge-ready'));
        }
      }
      if (!window.__itlTrackBridgeInjected && !bridgeAlreadyLoaded && typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function' && typeof document !== 'undefined' && document.documentElement) {
        window.__itlTrackBridgeInjected = true;
        trackBridgeLoading = true;
        pendingTrackSyncDetail = detail;
        const s = document.createElement('script');
        s.src = chrome.runtime.getURL('content/yt-track-bridge.js');
        s.onload = () => {
          trackBridgeLoading = false;
          try { s.remove(); } catch (e) {}
          if (!bridgeReadySignaled) {
            bridgeReadySignaled = true;
            window.dispatchEvent(new CustomEvent('itl-yt-bridge-ready'));
          }
          const nextDetail = pendingTrackSyncDetail || detail;
          pendingTrackSyncDetail = null;
          window.dispatchEvent(new CustomEvent('itl-set-yt-track', { detail: serializeBridgeDetail(nextDetail) }));
        };
        s.onerror = () => {
          trackBridgeLoading = false;
          window.__itlTrackBridgeInjected = false;
          pendingTrackSyncDetail = null;
          try { s.remove(); } catch (e) {}
        };
        document.documentElement.appendChild(s);
      } else {
        window.dispatchEvent(new CustomEvent('itl-set-yt-track', { detail: serializeBridgeDetail(detail) }));
      }
    } catch (e) {}
  }

  let suppressTrackSyncBroadcast = false;

  function parseBridgeDetail(raw) {
    if (typeof raw === 'string') {
      try { return JSON.parse(raw); } catch (e) { return null; }
    }
    return (raw && typeof raw === 'object') ? raw : null;
  }

  const isGeckoBridge = typeof navigator !== 'undefined' && /Firefox\//i.test(navigator.userAgent || '');

  function serializeBridgeDetail(detail) {
    if (!isGeckoBridge) return detail;
    return typeof detail === 'string' ? detail : JSON.stringify(detail);
  }
  let hasHydratedSettings = false;
  let settingsPatchEpoch = 0;
  const preHydrationPatchedKeys = new Set();

  function getActiveDisplayModeForBridge() {
    const s = ITL.settings || {};
    const isShorts = Boolean(typeof location !== 'undefined' && typeof location.pathname === 'string' && location.pathname.startsWith('/shorts/'));
    if (isShorts && (s.shortsTranslateMode === 'default' || s.shortsTranslateMode === 'dual')) {
      return s.shortsTranslateMode;
    }
    return s.translateMode || 'default';
  }

  function writeSmartTrackConfigToDom(cfg) {
    try {
      if (typeof document !== 'undefined' && document.documentElement && document.documentElement.dataset) {
        document.documentElement.dataset.itlSmartTrackConfig = JSON.stringify(cfg);
      }
    } catch (e) {}
  }

  function syncYouTubeCaptionTrack(force = false, opts = {}) {
    if (suppressTrackSyncBroadcast) return;
    if (!ITL.settings || ITL.settings.isSubtitleOverlayEnabled === false || ITL.isChannelMuted) return;
    const displayMode = getActiveDisplayModeForBridge();
    const dualRefMode = ITL.settings.dualTopTrack || 'auto';
    const targetLang = ITL.settings.targetLang || 'en';
    const userModeChange = Boolean(opts && opts.userModeChange === true);
    writeSmartTrackConfigToDom({
      type: 'SET_CAPTION_TRACK',
      targetLang,
      displayMode,
      dualRefMode,
      userModeChange,
      ts: Date.now()
    });
    if (ITL.settings.useNativeTranslation === true) {
      const payload = { mode: 'translate', targetLang: ITL.settings.targetLang || 'id' };
      if (force) payload.force = true;
      dispatchYouTubeTrackSync(payload);
    } else {
      dispatchYouTubeTrackSync({ mode: 'original' });
    }
  }

  function syncActiveModeRateLimitBanner() {
    try {
      if (!isExtensionValid() || !chrome.runtime || typeof chrome.runtime.sendMessage !== 'function') return;
      chrome.runtime.sendMessage({ action: 'getRateLimitStatus' }, (res) => {
        if (chrome.runtime && chrome.runtime.lastError) return;
        const statusObj = (res && res.status && typeof res.status === 'object') ? res.status : res;
        if (!statusObj || !ITL.overlay || typeof ITL.overlay.setRateLimitBanner !== 'function') return;
        const isNative = Boolean(ITL.settings && ITL.settings.useNativeTranslation === true);
        const source = isNative ? 'yt-instant' : 'extension';
        const info = isNative ? statusObj.ytInstant : statusObj.extension;
        if (info && info.limited === true && typeof info.cooldownUntil === 'number' && info.cooldownUntil > Date.now()) {
          ITL.overlay.setRateLimitBanner(true, {
            source,
            cooldownUntil: info.cooldownUntil,
            estimated: info.estimated === true,
            status: info.status || 429
          });
        }
      });
    } catch (e) {}
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('itl-yt-track-changed', (ev) => {
      const detail = parseBridgeDetail(ev && ev.detail);
      if (!detail || !ITL.settings || ITL.settings.isSubtitleOverlayEnabled === false || ITL.isChannelMuted) return;

      if (detail.isAutoTranslated === false && detail.fromAutoTranslated === true) {
        if (ITL.settings.useNativeTranslation !== true) return;
        const offPatch = { useNativeTranslation: false };
        suppressTrackSyncBroadcast = true;
        try {
          applySettingsPatch(offPatch);
        } finally {
          suppressTrackSyncBroadcast = false;
        }
        try {
          if (isExtensionValid() && chrome.storage && chrome.storage.local) {
            chrome.storage.local.set(offPatch);
          }
        } catch (e) {}
        return;
      }

      if (detail.isAutoTranslated !== true || !detail.targetLang) return;
      const nextLang = String(detail.targetLang).trim();
      if (!nextLang) return;

      const isShorts = Boolean(typeof location !== 'undefined' && typeof location.pathname === 'string' && location.pathname.startsWith('/shorts/'));
      const patch = {};
      if (ITL.settings.useNativeTranslation !== true) patch.useNativeTranslation = true;
      if (ITL.settings.targetLang !== nextLang) patch.targetLang = nextLang;
      if (ITL.settings.translateMode === 'dual') patch.translateMode = 'default';
      if (isShorts && ITL.settings.shortsTranslateMode === 'dual') patch.shortsTranslateMode = 'default';
      if (Object.keys(patch).length === 0) return;

      const langWillSync = Boolean(patch.targetLang);
      suppressTrackSyncBroadcast = true;
      try {
        applySettingsPatch(patch);
      } finally {
        suppressTrackSyncBroadcast = false;
      }
      if (!patch.useNativeTranslation && ITL.translationTrigger && typeof ITL.translationTrigger.cancelPendingTranslation === 'function') {
        ITL.translationTrigger.cancelPendingTranslation();
      }
      if (!langWillSync && ITL.captionSource && typeof ITL.captionSource.syncCurrentCaption === 'function') {
        ITL.captionSource.syncCurrentCaption();
      }
      try {
        if (isExtensionValid() && chrome.storage && chrome.storage.local) {
          chrome.storage.local.set(patch);
        }
      } catch (e) {}
    });

    window.addEventListener('itl-yt-instant-limit', (ev) => {
      const detail = parseBridgeDetail(ev && ev.detail);
      if (!detail) return;
      try {
        if (isExtensionValid() && chrome.runtime && typeof chrome.runtime.sendMessage === 'function') {
          chrome.runtime.sendMessage({
            action: 'reportYtInstantLimit',
            limited: detail.limited === true,
            status: detail.status || 0,
            cooldownUntil: detail.cooldownUntil || 0,
            estimated: detail.estimated !== false
          }, () => {
            if (chrome.runtime && chrome.runtime.lastError) { /* ignore transient worker sleep */ }
          });
        }
      } catch (e) {}
      if (ITL.overlay && typeof ITL.overlay.setRateLimitBanner === 'function') {
        ITL.overlay.setRateLimitBanner(detail.limited === true, {
          source: 'yt-instant',
          status: detail.status || 0,
          cooldownUntil: detail.cooldownUntil || 0,
          estimated: detail.estimated !== false
        });
      }
    });

    window.addEventListener('itl-yt-track-untranslatable', (ev) => {
      const detail = parseBridgeDetail(ev && ev.detail);
      if (!detail) return;
      if (ITL.overlay && typeof ITL.overlay.setTrackUntranslatable === 'function') {
        ITL.overlay.setTrackUntranslatable(detail.untranslatable === true, detail);
      }
    });

    window.addEventListener('itl-yt-track-lang', (ev) => {
      const detail = parseBridgeDetail(ev && ev.detail);
      if (!detail) return;
      if (ITL.translator && typeof ITL.translator.setTrackSourceLang === 'function') {
        ITL.translator.setTrackSourceLang(detail.lang || '');
      }
    });

    window.addEventListener('itl-yt-track-switched', (ev) => {
      const detail = parseBridgeDetail(ev && ev.detail);
      if (!detail) return;
      if (ITL.voiceSync && typeof ITL.voiceSync.resetCuesForTrackSwitch === 'function') {
        ITL.voiceSync.resetCuesForTrackSwitch(detail.videoId || '');
      }
      if (ITL.translationTrigger && typeof ITL.translationTrigger.invalidateCurrentRequest === 'function') {
        ITL.translationTrigger.invalidateCurrentRequest();
      }
      if (ITL.overlay && typeof ITL.overlay.bumpTrackEpoch === 'function') {
        ITL.overlay.bumpTrackEpoch();
      }
      if (ITL.cueStabilizer && typeof ITL.cueStabilizer.cleanup === 'function') {
        ITL.cueStabilizer.cleanup();
      }
      if (ITL.translator) {
        if (typeof ITL.translator.cancelVodPrefetch === 'function') ITL.translator.cancelVodPrefetch();
        if (typeof ITL.translator.resetContext === 'function') ITL.translator.resetContext();
        if (typeof ITL.translator.clearCache === 'function') ITL.translator.clearCache();
        if (typeof ITL.translator.setTrackSourceLang === 'function') ITL.translator.setTrackSourceLang(detail.lang || '');
      }
    });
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
    const knownKeys = Object.keys(patch).filter((k) => patch[k] !== undefined && Object.prototype.hasOwnProperty.call(ITL.settings, k));
    if (knownKeys.length === 0 && !patch.resetPos) return false;
    settingsPatchEpoch++;
    if (!hasHydratedSettings) {
      for (const k of knownKeys) {
        preHydrationPatchedKeys.add(k);
      }
    }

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
        if (ITL.captionSource && typeof ITL.captionSource.restoreNativeCaptionGlossary === 'function') {
          ITL.captionSource.restoreNativeCaptionGlossary();
        }
        if (ITL.captionSource && typeof ITL.captionSource.checkObserver === 'function') {
          ITL.captionSource.checkObserver();
        }
        if (ITL.captionSource && typeof ITL.captionSource.syncCurrentCaption === 'function') {
          ITL.captionSource.syncCurrentCaption();
        }
        syncYouTubeCaptionTrack();
      } else {
        if (ITL.captionSource && typeof ITL.captionSource.resetTrackingState === 'function') {
          ITL.captionSource.resetTrackingState();
        }
        if (ITL.translationTrigger && typeof ITL.translationTrigger.cancelPendingTranslation === 'function') {
          ITL.translationTrigger.cancelPendingTranslation();
        }
        if (ITL.cueStabilizer && typeof ITL.cueStabilizer.cleanup === 'function') {
          ITL.cueStabilizer.cleanup();
        }
        if (ITL.captionSource && typeof ITL.captionSource.syncNativeCaptionGlossary === 'function') {
          ITL.captionSource.syncNativeCaptionGlossary(false);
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
    updateField('subtitleLineHeight', patch.subtitleLineHeight);
    updateField('speakerColorEnabled', patch.speakerColorEnabled);
    updateField('subtitleTheme', patch.subtitleTheme, 'default');
    updateField('subtitleAlign', patch.subtitleAlign, 'center');
    const anchorChanged = updateField('subtitlePositionAnchor', patch.subtitlePositionAnchor, 'bottom');
    updateField('subtitleMaxWidth', patch.subtitleMaxWidth);
    updateField('subtitleMaxLines', patch.subtitleMaxLines, 'auto');
    updateField('subtitleRadius', patch.subtitleRadius, 'theme');
    updateField('subtitleTexture', patch.subtitleTexture, 'none');
    updateField('cinemaScrimEnabled', patch.cinemaScrimEnabled);
    updateField('pendingPulseEnabled', patch.pendingPulseEnabled, undefined, false);
    if (anchorChanged && ITL.overlay) {
      if (patch.dragY === undefined && patch.fullscreenDragY === undefined && patch.shortsDragY === undefined) {
        ITL.settings.dragY = 0;
        ITL.settings.fullscreenDragY = 0;
        ITL.settings.shortsDragY = 0;
        if (ITL.overlay.element && ITL.overlay.element.style && typeof ITL.overlay.element.style.setProperty === 'function') {
          ITL.overlay.element.style.setProperty('--drag-y', '0px');
        }
      }
      setTimeout(() => {
        if (ITL.overlay) {
          if (typeof ITL.overlay.clampDragInBounds === 'function') {
            ITL.overlay.clampDragInBounds();
          }
          if (typeof ITL.overlay.updateControlsAvoidance === 'function') {
            ITL.overlay.updateControlsAvoidance();
          }
        }
      }, 0);
    }
    const modeChanged = updateField('translateMode', patch.translateMode, 'default');
    const shortsModeChanged = updateField('shortsTranslateMode', patch.shortsTranslateMode);
    let autoDisabledNative = false;
    // Selecting Dual mode automatically disables raw Bypass Google so Romaji + Translation works in 1 click
    if ((modeChanged && ITL.settings.translateMode === 'dual' || shortsModeChanged && ITL.settings.shortsTranslateMode === 'dual') && patch.useNativeTranslation === undefined) {
      autoDisabledNative = updateField('useNativeTranslation', false);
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
    const nativeChanged = updateField('useNativeTranslation', patch.useNativeTranslation) || autoDisabledNative;
    const voiceSyncExtChanged = updateField('voiceSyncExtension', patch.voiceSyncExtension, undefined, false);
    const voiceSyncYtChanged = updateField('voiceSyncYtInstant', patch.voiceSyncYtInstant, undefined, false);
    if ((nativeChanged || voiceSyncExtChanged || voiceSyncYtChanged) && ITL.voiceSync && typeof ITL.voiceSync.cancelReveal === 'function') {
      ITL.voiceSync.cancelReveal();
    }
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
      if (ITL.settings.isSubtitleOverlayEnabled === false) {
        if (ITL.captionSource && typeof ITL.captionSource.syncNativeCaptionGlossary === 'function') {
          ITL.captionSource.syncNativeCaptionGlossary(true);
        }
      } else {
        const retranslated = Boolean(ITL.cueStabilizer && typeof ITL.cueStabilizer.retranslateCurrentCue === 'function' && ITL.cueStabilizer.retranslateCurrentCue());
        if (!retranslated && ITL.captionSource && typeof ITL.captionSource.syncCurrentCaption === 'function') {
          ITL.captionSource.syncCurrentCaption();
        }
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

    const qualityChanged = updateField('translationQuality', patch.translationQuality, 'accurate', false);
    if (qualityChanged) {
      if (ITL.translator && typeof ITL.translator.cancelVodPrefetch === 'function') {
        ITL.translator.cancelVodPrefetch();
      }
      if (ITL.voiceSync && typeof ITL.voiceSync.clearActiveStitch === 'function') {
        ITL.voiceSync.clearActiveStitch();
      }
      if (ITL.translationTrigger && typeof ITL.translationTrigger.invalidateCurrentRequest === 'function') {
        ITL.translationTrigger.invalidateCurrentRequest();
      }
    }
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
      const retranslated = Boolean(ITL.cueStabilizer && typeof ITL.cueStabilizer.retranslateCurrentCue === 'function' && ITL.cueStabilizer.retranslateCurrentCue());
      if (!retranslated && ITL.captionSource && typeof ITL.captionSource.syncCurrentCaption === 'function') {
        ITL.captionSource.syncCurrentCaption();
      }
    }

    if (nativeChanged) {
      if (ITL.translationTrigger && typeof ITL.translationTrigger.cancelPendingTranslation === 'function') {
        ITL.translationTrigger.cancelPendingTranslation();
      }
      if (ITL.overlay && typeof ITL.overlay.setRateLimitBanner === 'function') {
        const prevSource = ITL.settings.useNativeTranslation === true ? 'extension' : 'yt-instant';
        ITL.overlay.setRateLimitBanner(false, { source: prevSource });
      }
      syncActiveModeRateLimitBanner();
    }

    const canSyncTrack = ITL.settings.isSubtitleOverlayEnabled !== false && !ITL.isChannelMuted;
    const anyDisplayOrModeChanged = Boolean(modeChanged || shortsModeChanged || dualTrackChanged);
    if (anyDisplayOrModeChanged || targetLangChanged || nativeChanged) {
      if (ITL.overlay && typeof ITL.overlay.bumpTrackEpoch === 'function') {
        ITL.overlay.bumpTrackEpoch();
      }
    }
    if (!suppressTrackSyncBroadcast && canSyncTrack) {
      if (ITL.settings.useNativeTranslation === true && (nativeChanged || targetLangChanged)) {
        syncYouTubeCaptionTrack(false, { userModeChange: true });
      } else if (!ITL.settings.useNativeTranslation && (needsDualRetranslate || anyDisplayOrModeChanged || targetLangChanged || nativeChanged)) {
        syncYouTubeCaptionTrack(false, { userModeChange: anyDisplayOrModeChanged || targetLangChanged || nativeChanged });
      }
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
      const inShorts = Boolean(ITL.overlay && ITL.overlay.element && ITL.overlay.element.classList && ITL.overlay.element.classList.contains('itl-shorts-mode'));
      const inFs = Boolean(typeof document !== 'undefined' && document.fullscreenElement);
      if (inFs && !inShorts && ITL.overlay && ITL.overlay.element) {
        ITL.overlay.element.style.setProperty('--drag-x', ITL.settings.fullscreenDragX + 'px');
      }
    }
    if (updateField('fullscreenDragY', patch.fullscreenDragY, undefined, false)) {
      const inShorts = Boolean(ITL.overlay && ITL.overlay.element && ITL.overlay.element.classList && ITL.overlay.element.classList.contains('itl-shorts-mode'));
      const inFs = Boolean(typeof document !== 'undefined' && document.fullscreenElement);
      if (inFs && !inShorts && ITL.overlay && ITL.overlay.element) {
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
    if (updateField('uiAccent', patch.uiAccent, undefined, false)) {
      if (ITL.history && typeof ITL.history.syncAccent === 'function') {
        ITL.history.syncAccent();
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

    if (needsDualRetranslate || anyDisplayOrModeChanged) {
      if (ITL.cueStabilizer && typeof ITL.cueStabilizer.retranslateCurrentCue === 'function' && ITL.cueStabilizer.currentText) {
        ITL.cueStabilizer.retranslateCurrentCue();
      } else if (ITL.overlay && typeof ITL.overlay.renderCurrentVodCue === 'function' && ITL.overlay.renderCurrentVodCue()) {
        // Rendered active VOD cue immediately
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
    if (isExtensionValid() && chrome.storage && chrome.storage.local) {
      try { chrome.storage.local.set({ isSubtitleOverlayEnabled: nextState }); } catch (err) {}
    }
    applySettingsPatch({ isSubtitleOverlayEnabled: nextState });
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

      const startEpoch = settingsPatchEpoch;
      chrome.storage.local.get(defaultState, (items) => {
        if (!isExtensionValid() || (chrome.runtime && chrome.runtime.lastError)) return;
        const hadPreHydrationPatch = !hasHydratedSettings && settingsPatchEpoch !== startEpoch;
        if (!hadPreHydrationPatch) {
          if (settingsPatchEpoch !== startEpoch) return;
        }
        hasHydratedSettings = true;

        const validItems = (typeof window !== 'undefined' && window.ImmerseTL_Common && typeof window.ImmerseTL_Common.validateSettings === 'function')
          ? window.ImmerseTL_Common.validateSettings(items)
          : items;

        if (hadPreHydrationPatch) {
          for (const [k, v] of Object.entries(validItems || {})) {
            if (!preHydrationPatchedKeys.has(k)) ITL.settings[k] = v;
          }
        } else {
          ITL.settings = Object.assign({}, ITL.settings, validItems);
        }
        preHydrationPatchedKeys.clear();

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
        if (ITL.overlay && typeof ITL.overlay.updatePositioningMode === 'function') {
          ITL.overlay.updatePositioningMode();
        }
        if (ITL.overlay && typeof ITL.overlay.updateVisibility === 'function') {
          ITL.overlay.updateVisibility();
        }
        if (ITL.ambientGlow && typeof ITL.ambientGlow.syncState === 'function') {
          ITL.ambientGlow.syncState();
        }
        if (ITL.channelProfile && typeof ITL.channelProfile.syncForCurrentChannel === 'function') {
          ITL.channelProfile.syncForCurrentChannel(0, true);
        }
        if (ITL.settings.isSubtitleOverlayEnabled !== false && !ITL.isChannelMuted) {
          syncYouTubeCaptionTrack();
          syncActiveModeRateLimitBanner();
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
            sendResponse({ channel: info, autoDetectedPacks, asrMismatch: ITL.asrMismatchState || { mismatch: false, activeLang: '', audioLang: '' } });
          }
        } else if (request.action === 'getAsrMismatchStatus') {
          if (typeof sendResponse === 'function') {
            sendResponse({ asrMismatch: ITL.asrMismatchState || { mismatch: false, activeLang: '', audioLang: '' } });
          }
        } else if (request.action === 'dismissAutoPack' && request.packId) {
          const remaining = (ITL.channelProfile && typeof ITL.channelProfile.dismissAutoPack === 'function')
            ? ITL.channelProfile.dismissAutoPack(request.packId)
            : [];
          if (typeof sendResponse === 'function') {
            sendResponse({ success: true, autoDetectedPacks: remaining });
          }
        } else if (request.action === 'getSessionTiming') {
          const ctrl = ITL.sessionTiming;
          const offsetMs = (ctrl && typeof ctrl.getOffsetMs === 'function') ? ctrl.getOffsetMs() : 0;
          const formatted = (ctrl && typeof ctrl.formatOffset === 'function') ? ctrl.formatOffset(offsetMs) : '0.00s';
          if (typeof sendResponse === 'function') {
            sendResponse({ offsetMs, formatted });
          }
        } else if (request.action === 'adjustSessionTiming') {
          const ctrl = ITL.sessionTiming;
          let offsetMs = 0;
          let formatted = '0.00s';
          if (ctrl) {
            if (request.reset) {
              offsetMs = ctrl.reset();
            } else if (typeof request.deltaMs === 'number') {
              offsetMs = ctrl.step(request.deltaMs);
            }
            formatted = typeof ctrl.formatOffset === 'function' ? ctrl.formatOffset(offsetMs) : '0.00s';
            showSessionTimingToast(formatted);
          }
          if (typeof sendResponse === 'function') {
            sendResponse({ success: true, offsetMs, formatted });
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

  ITL.asrMismatchState = {
    mismatch: false,
    activeLang: '',
    audioLang: '',
    onlyAutoEn: false,
    hasJaTrack: false,
    romajiAvailable: false,
    activeSourceLang: ''
  };
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('itl-yt-asr-mismatch', (ev) => {
      const d = parseBridgeDetail(ev && ev.detail);
      ITL.asrMismatchState = d
        ? {
            mismatch: Boolean(d.mismatch && !d.hasJaTrack),
            activeLang: String(d.activeLang || ''),
            audioLang: String(d.audioLang || ''),
            onlyAutoEn: Boolean(d.onlyAutoEn),
            hasJaTrack: Boolean(d.hasJaTrack),
            romajiAvailable: Boolean(d.romajiAvailable || d.hasJaTrack),
            activeSourceLang: String(d.activeSourceLang || '')
          }
        : { mismatch: false, activeLang: '', audioLang: '', onlyAutoEn: false, hasJaTrack: false, romajiAvailable: false, activeSourceLang: '' };
    });
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('yt-navigate-finish', () => {
      ITL.asrMismatchState = { mismatch: false, activeLang: '', audioLang: '', onlyAutoEn: false, hasJaTrack: false, romajiAvailable: false, activeSourceLang: '' };
    });
  }

  let timingToastTimer = null;
  function showSessionTimingToast(formatted) {
    try {
      if (typeof document === 'undefined' || !document.body || typeof document.createElement !== 'function') return;
      const host = document.querySelector('#movie_player, #shorts-player') || document.body;
      let el = document.getElementById('itl-session-timing-toast');
      if (!el) {
        el = document.createElement('div');
        el.id = 'itl-session-timing-toast';
        el.style.cssText = 'position:absolute;top:14px;right:14px;z-index:2147483640;padding:3px 8px;border-radius:6px;background:rgba(15,23,42,0.82);color:#f8fafc;font:600 11px/1.3 system-ui,sans-serif;pointer-events:none;border:1px solid rgba(255,255,255,0.16);';
        host.appendChild(el);
      }
      el.textContent = `Timing: ${formatted}`;
      if (timingToastTimer) clearTimeout(timingToastTimer);
      timingToastTimer = setTimeout(() => {
        timingToastTimer = null;
        if (el && typeof el.remove === 'function') el.remove();
      }, 1200);
    } catch (e) {}
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('keydown', (e) => {
      const ctrl = ITL.sessionTiming;
      if (!ctrl || typeof ctrl.handleKeydown !== 'function') return;
      const res = ctrl.handleKeydown(e);
      if (res && res.handled) {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        showSessionTimingToast(res.formatted);
      }
    }, true);
  }

  ITL.applySettings = applySettings;
  ITL.applySettingsPatch = applySettingsPatch;
  ITL.syncYouTubeCaptionTrack = syncYouTubeCaptionTrack;
  ITL.hasHydratedSettings = () => hasHydratedSettings;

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
