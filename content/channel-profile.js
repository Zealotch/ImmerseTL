// content/channel-profile.js - Per-Channel Auto Profile detection, apply, and global restore

if (typeof window === 'undefined') {
  global.window = {};
}
window.ImmerseTL = window.ImmerseTL || {};

(function (ITL) {
  let retryTimerId = null;
  let autoPackDelayTimerId = null;
  let lastAppliedChannelKey = null;
  let metaDetectedPackSet = new Set();
  let captionDetectedPackSet = new Set();
  let autoDetectedPackSet = new Set();
  const silentAutoDetectMod = (typeof window !== 'undefined' && window.ImmerseTL_SilentAutoDetect)
    || (typeof globalThis !== 'undefined' && globalThis.ImmerseTL_SilentAutoDetect)
    || null;
  const silentAutoDetector = (silentAutoDetectMod && typeof silentAutoDetectMod.createSilentAutoDetector === 'function')
    ? silentAutoDetectMod.createSilentAutoDetector({
        registry: (typeof window !== 'undefined' && window.ImmerseTL_Glossaries && Array.isArray(window.ImmerseTL_Glossaries.GLOSSARY_PACK_REGISTRY))
          ? window.ImmerseTL_Glossaries.GLOSSARY_PACK_REGISTRY
          : []
      })
    : null;
  const MAX_RETRIES = 4;
  const RETRY_DELAY_MS = 700;

  function isShortsPage() {
    try {
      return typeof location !== 'undefined' && typeof location.pathname === 'string' && location.pathname.startsWith('/shorts/');
    } catch (e) {
      return false;
    }
  }

  function extractVideoMetadataText(doc) {
    const root = doc || (typeof document !== 'undefined' ? document : null);
    if (!root) return '';
    const chunks = [];
    const onShorts = isShortsPage();
    try {
      if (typeof root.querySelector === 'function') {
        const titleSelectors = onShorts
          ? [
              'ytd-reel-video-renderer[is-active] h2',
              '.ytShortsVideoTitleViewModelShortsVideoTitle',
              'ytd-reel-video-renderer[is-active] #title'
            ]
          : [
              'ytd-watch-metadata h1 yt-formatted-string',
              'ytd-watch-metadata h1',
              '#title h1 yt-formatted-string'
            ];
        for (const sel of titleSelectors) {
          const el = root.querySelector(sel);
          const txt = el && el.textContent ? el.textContent.trim() : '';
          if (txt) {
            chunks.push(txt);
            break;
          }
        }
        if (!onShorts) {
          const descEl = root.querySelector('#description-inline-expander, ytd-text-inline-expander, #description');
          if (descEl && descEl.textContent) {
            chunks.push(descEl.textContent.trim().slice(0, 800));
          }
        }
      }
      if (!onShorts && typeof root.querySelectorAll === 'function') {
        const tags = root.querySelectorAll('ytd-watch-metadata a[href*="/hashtag/"]');
        if (tags && tags.length > 0) {
          const tagTexts = [];
          for (let i = 0; i < Math.min(tags.length, 12); i++) {
            const t = tags[i] && tags[i].textContent ? tags[i].textContent.trim() : '';
            if (t) tagTexts.push(t);
          }
          if (tagTexts.length > 0) chunks.push(tagTexts.join(' '));
        }
      }
      if (typeof root.title === 'string' && root.title.trim()) {
        chunks.push(root.title.replace(/\s*-\s*YouTube\s*$/i, '').trim());
      }
      const chInfo = extractChannelInfo(root);
      if (chInfo && chInfo.name) chunks.push(chInfo.name);
    } catch (e) {}
    return chunks.join(' \n ');
  }

  function applyDetectedPacks(foundIds, options = false) {
    const isObj = options && typeof options === 'object';
    const additive = isObj ? Boolean(options.additive) : Boolean(options);
    const silent = isObj ? Boolean(options.silent) : false;
    const source = (isObj && options.source) ? options.source : (additive ? 'caption' : 'reset');
    const prevKey = Array.from(autoDetectedPackSet).sort().join(',');
    if (source === 'meta') {
      metaDetectedPackSet = new Set(foundIds);
      autoDetectedPackSet = new Set([...metaDetectedPackSet, ...captionDetectedPackSet]);
    } else if (source === 'caption') {
      for (const id of foundIds) captionDetectedPackSet.add(id);
      autoDetectedPackSet = new Set([...metaDetectedPackSet, ...captionDetectedPackSet]);
    } else if (!additive) {
      metaDetectedPackSet = new Set(foundIds);
      captionDetectedPackSet = new Set();
      autoDetectedPackSet = new Set(foundIds);
    } else {
      for (const id of foundIds) autoDetectedPackSet.add(id);
    }
    const nextArr = Array.from(autoDetectedPackSet);
    ITL.autoDetectedPacks = nextArr;
    const nextKey = nextArr.slice().sort().join(',');
    if (prevKey !== nextKey) {
      if (ITL.translator && typeof ITL.translator.clearCache === 'function') {
        ITL.translator.clearCache();
      }
      if (ITL.translator && typeof ITL.translator.cancelVodPrefetch === 'function') {
        ITL.translator.cancelVodPrefetch();
      }
      if (!silent) {
        if (ITL.translationTrigger && typeof ITL.translationTrigger.invalidateCurrentRequest === 'function') {
          ITL.translationTrigger.invalidateCurrentRequest();
        }
        if (ITL.cueStabilizer && typeof ITL.cueStabilizer.retranslateCurrentCue === 'function') {
          ITL.cueStabilizer.retranslateCurrentCue();
        }
      }
    }
    return nextArr;
  }

  function syncAutoGlossaryPacks(doc) {
    if (ITL.settings && ITL.settings.autoDetectGlossaryPack === false) {
      return applyDetectedPacks([], { additive: false, silent: true, source: 'reset' });
    }
    const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
    if (!commonApi || typeof commonApi.detectGlossaryPacksFromText !== 'function') return [];
    const metaText = extractVideoMetadataText(doc);
    const detected = commonApi.detectGlossaryPacksFromText(metaText);
    return applyDetectedPacks(detected, { additive: false, silent: false, source: 'meta' });
  }

  function observeCaptionForAutoPack(rawText, options = {}) {
    if (!rawText || (ITL.settings && ITL.settings.autoDetectGlossaryPack === false)) return [];
    const s = ITL.settings || {};
    const hasManualOrTitlePack = Boolean(
      metaDetectedPackSet.size > 0 ||
      s.wuwaGlossaryEnabled === true ||
      s.genshinGlossaryEnabled === true ||
      s.hsrGlossaryEnabled === true ||
      s.zzzGlossaryEnabled === true ||
      s.arknightsGlossaryEnabled === true
    );
    if (silentAutoDetector) {
      const res = silentAutoDetector.observe(rawText, { hasManualOrTitlePack });
      if (res && res.activated && res.packId) {
        return applyDetectedPacks([res.packId], { additive: true, silent: true, source: 'caption' });
      }
      return Array.from(autoDetectedPackSet);
    }
    const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
    if (!commonApi || typeof commonApi.detectGlossaryPacksFromText !== 'function') return [];
    const detected = commonApi.detectGlossaryPacksFromText(rawText, { mode: 'caption' });
    if (detected.length === 0) return Array.from(autoDetectedPackSet);
    return applyDetectedPacks(detected, { additive: true, silent: Boolean(options && options.silent), source: 'caption' });
  }

  function dismissAutoPack(packId) {
    if (!packId) return Array.from(autoDetectedPackSet);
    if (silentAutoDetector) silentAutoDetector.dismiss(packId);
    metaDetectedPackSet.delete(packId);
    captionDetectedPackSet.delete(packId);
    const removed = autoDetectedPackSet.delete(packId);
    ITL.autoDetectedPacks = Array.from(autoDetectedPackSet);
    if (removed) {
      if (ITL.translator && typeof ITL.translator.clearCache === 'function') {
        ITL.translator.clearCache();
      }
      if (ITL.translator && typeof ITL.translator.cancelVodPrefetch === 'function') {
        ITL.translator.cancelVodPrefetch();
      }
    }
    return Array.from(autoDetectedPackSet);
  }

  function normalizeChannelKeyFromHref(href) {
    if (!href || typeof href !== 'string') return '';
    try {
      const clean = href.replace(/^https?:\/\/[^/]+/i, '').split(/[?#]/)[0].trim();
      const handleMatch = clean.match(/^\/(@[^/]+)/);
      if (handleMatch) return handleMatch[1].toLowerCase();
      const channelMatch = clean.match(/^\/(channel\/[^/]+)/i);
      if (channelMatch) return channelMatch[1];
      const customMatch = clean.match(/^\/(c\/[^/]+|user\/[^/]+)/i);
      if (customMatch) return customMatch[1].toLowerCase();
    } catch (e) {}
    return '';
  }

  function extractChannelInfo(doc) {
    const root = doc || (typeof document !== 'undefined' ? document : null);
    if (!root || typeof root.querySelector !== 'function') return null;

    const onShorts = isShortsPage();
    const shortsSelectors = [
      'ytd-reel-video-renderer[is-active] a[href^="/@"]',
      'ytd-reel-video-renderer[is-active] a[href^="/channel/"]',
      'ytd-reel-video-renderer[is-active] ytd-reel-player-header-renderer a[href^="/@"]',
      'ytd-reel-video-renderer[is-active] ytd-reel-player-header-renderer a[href^="/channel/"]'
    ];
    const watchSelectors = [
      'ytd-watch-metadata ytd-video-owner-renderer ytd-channel-name a',
      '#owner ytd-channel-name a',
      'ytd-video-owner-renderer a[href^="/@"]',
      'ytd-video-owner-renderer a[href^="/channel/"]',
      'ytd-miniplayer[active] ytd-channel-name a',
      'ytd-channel-name a[href^="/channel/"]',
      'ytd-channel-name a[href^="/@"]'
    ];
    const selectors = onShorts ? shortsSelectors : watchSelectors;

    for (const sel of selectors) {
      const list = (typeof root.querySelectorAll === 'function') ? root.querySelectorAll(sel) : null;
      const candidates = (list && list.length > 0)
        ? list
        : (typeof root.querySelector === 'function' ? [root.querySelector(sel)] : []);
      for (const el of candidates) {
        if (!el || (typeof el.closest === 'function' && el.closest('[hidden]'))) continue;
        const href = (typeof el.getAttribute === 'function' ? el.getAttribute('href') : el.href) || '';
        const key = normalizeChannelKeyFromHref(href);
        if (!key) continue;
        const rawName = (el.textContent || '').trim();
        const name = rawName || key;
        return { key, name };
      }
    }

    return null;
  }

  function isExtensionValid() {
    try {
      return typeof chrome !== 'undefined' && chrome.runtime && !!chrome.runtime.id;
    } catch (e) {
      return false;
    }
  }

  function applyProfileForChannel(channelInfo, options = {}) {
    const commonApi = (typeof window !== 'undefined') ? window.ImmerseTL_Common : null;
    if (!ITL.settings) return false;

    const profiles = (ITL.settings.channelProfiles && typeof ITL.settings.channelProfiles === 'object')
      ? ITL.settings.channelProfiles
      : {};
    const channelKey = channelInfo ? channelInfo.key : null;
    const disabledList = Array.isArray(ITL.settings.disabledChannels) ? ITL.settings.disabledChannels : [];
    const normalizedKey = channelKey ? String(channelKey).trim().toLowerCase() : '';
    const isMuted = Boolean(normalizedKey && disabledList.includes(normalizedKey));
    const wasMuted = Boolean(ITL.isChannelMuted);
    ITL.isChannelMuted = isMuted;

    if (isMuted) {
      if (ITL.captionSource && typeof ITL.captionSource.restoreNativeCaptionGlossary === 'function') {
        ITL.captionSource.restoreNativeCaptionGlossary();
      }
      if (ITL.captionSource && typeof ITL.captionSource.resetTrackingState === 'function') {
        ITL.captionSource.resetTrackingState();
      } else if (ITL.captionSource && typeof ITL.captionSource.clearDelayQueue === 'function') {
        ITL.captionSource.clearDelayQueue();
      }
      if (ITL.translationTrigger && typeof ITL.translationTrigger.cancelPendingTranslation === 'function') {
        ITL.translationTrigger.cancelPendingTranslation();
      }
      if (ITL.cueStabilizer && typeof ITL.cueStabilizer.cleanup === 'function') {
        ITL.cueStabilizer.cleanup();
      }
      if (ITL.overlay && typeof ITL.overlay.updateVisibility === 'function') {
        ITL.overlay.updateVisibility();
      }
      if (ITL.ambientGlow && typeof ITL.ambientGlow.syncState === 'function') {
        ITL.ambientGlow.syncState();
      }
      return true;
    } else if (wasMuted) {
      if (ITL.overlay && typeof ITL.overlay.updateVisibility === 'function') {
        ITL.overlay.updateVisibility();
      }
      if (ITL.ambientGlow && typeof ITL.ambientGlow.syncState === 'function') {
        ITL.ambientGlow.syncState();
      }
      if (ITL.settings && ITL.settings.isSubtitleOverlayEnabled === false && ITL.captionSource && typeof ITL.captionSource.syncNativeCaptionGlossary === 'function') {
        ITL.captionSource.syncNativeCaptionGlossary(false);
      }
      if (ITL.captionSource && typeof ITL.captionSource.checkObserver === 'function') {
        ITL.captionSource.checkObserver();
      }
      if (ITL.settings && ITL.settings.isSubtitleOverlayEnabled !== false && typeof ITL.syncYouTubeCaptionTrack === 'function') {
        ITL.syncYouTubeCaptionTrack();
      }
      if (ITL.captionSource && typeof ITL.captionSource.syncCurrentCaption === 'function') {
        ITL.captionSource.syncCurrentCaption();
      }
    }

    if (channelKey && profiles[channelKey] && profiles[channelKey].settings) {
      if (options && options.skipSamePinned && lastAppliedChannelKey === channelKey) {
        return false;
      }
      const targetProfile = profiles[channelKey].settings;
      const storagePatch = {};

      // Snapshot current global settings once before entering a pinned channel
      if (!ITL.settings.lastGlobalProfile && commonApi && typeof commonApi.pickChannelProfileSettings === 'function') {
        const snapshot = commonApi.pickChannelProfileSettings(ITL.settings);
        ITL.settings.lastGlobalProfile = snapshot;
        storagePatch.lastGlobalProfile = snapshot;
      }

      lastAppliedChannelKey = channelKey;
      const patch = Object.assign({}, targetProfile, { activePreset: 'custom' });
      if (typeof ITL.applySettingsPatch === 'function') {
        ITL.applySettingsPatch(patch);
      }
      if (isExtensionValid() && chrome.storage && chrome.storage.local) {
        try {
          chrome.storage.local.set(Object.assign({}, storagePatch, patch));
        } catch (e) {}
      }
      return true;
    }

    // Navigated to an unpinned channel: auto-restore previous global settings if we came from a pinned channel
    if (ITL.settings.lastGlobalProfile && typeof ITL.settings.lastGlobalProfile === 'object') {
      const restoreSettings = Object.assign({}, ITL.settings.lastGlobalProfile);
      ITL.settings.lastGlobalProfile = null;
      lastAppliedChannelKey = null;

      if (typeof ITL.applySettingsPatch === 'function') {
        ITL.applySettingsPatch(restoreSettings);
      }
      if (isExtensionValid() && chrome.storage && chrome.storage.local) {
        try {
          chrome.storage.local.set(Object.assign({}, restoreSettings, { lastGlobalProfile: null }));
        } catch (e) {}
      }
      return true;
    }

    lastAppliedChannelKey = null;
    return false;
  }

  function syncForCurrentChannel(retryCount = 0, force = false) {
    if (retryTimerId) {
      clearTimeout(retryTimerId);
      retryTimerId = null;
    }

    syncAutoGlossaryPacks();
    if (autoPackDelayTimerId) clearTimeout(autoPackDelayTimerId);
    autoPackDelayTimerId = setTimeout(() => {
      autoPackDelayTimerId = null;
      syncAutoGlossaryPacks();
    }, 2500);

    const info = extractChannelInfo();
    if (!info) {
      const curPath = (typeof location !== 'undefined' && typeof location.pathname === 'string') ? location.pathname : '';
      const isVideoPage = curPath.startsWith('/watch') || curPath.startsWith('/shorts/');
      if (isVideoPage && retryCount < MAX_RETRIES) {
        retryTimerId = setTimeout(() => syncForCurrentChannel(retryCount + 1, force), RETRY_DELAY_MS);
      }
      return null;
    }

    if (force || lastAppliedChannelKey !== info.key) {
      applyProfileForChannel(info, { skipSamePinned: Boolean(force) });
    }
    return info;
  }

  function cleanup(options = {}) {
    if (retryTimerId) {
      clearTimeout(retryTimerId);
      retryTimerId = null;
    }
    if (autoPackDelayTimerId) {
      clearTimeout(autoPackDelayTimerId);
      autoPackDelayTimerId = null;
    }
    lastAppliedChannelKey = null;
    if (!options || !options.preserveMuteState) {
      ITL.isChannelMuted = false;
    }
    metaDetectedPackSet = new Set();
    captionDetectedPackSet = new Set();
    autoDetectedPackSet = new Set();
    ITL.autoDetectedPacks = [];
    if (silentAutoDetector) silentAutoDetector.resetSession();
  }

  ITL.channelProfile = {
    extractChannelInfo,
    extractVideoMetadataText,
    normalizeChannelKeyFromHref,
    applyProfileForChannel,
    syncForCurrentChannel,
    syncAutoGlossaryPacks,
    observeCaptionForAutoPack,
    dismissAutoPack,
    getAutoDetectedPacks: () => Array.from(autoDetectedPackSet),
    cleanup,
    get lastAppliedChannelKey() { return lastAppliedChannelKey; }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ITL.channelProfile;
  }
})(window.ImmerseTL);
