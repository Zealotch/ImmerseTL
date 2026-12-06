// content/channel-profile.js - Per-Channel Auto Profile detection, apply, and global restore

if (typeof window === 'undefined') {
  global.window = {};
}
window.ImmerseTL = window.ImmerseTL || {};

(function (ITL) {
  let retryTimerId = null;
  let lastAppliedChannelKey = null;
  const MAX_RETRIES = 4;
  const RETRY_DELAY_MS = 700;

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

    const selectors = [
      'ytd-watch-metadata ytd-video-owner-renderer ytd-channel-name a',
      '#owner ytd-channel-name a',
      'ytd-video-owner-renderer a[href^="/@"]',
      'ytd-video-owner-renderer a[href^="/channel/"]',
      'ytd-reel-video-renderer[is-active] a[href^="/@"]',
      'ytd-reel-video-renderer[is-active] a[href^="/channel/"]',
      'ytd-reel-player-header-renderer a[href^="/@"]',
      'ytd-channel-name a[href^="/@"]',
      'ytd-channel-name a[href^="/channel/"]'
    ];

    for (const sel of selectors) {
      const el = root.querySelector(sel);
      if (!el) continue;
      const href = (typeof el.getAttribute === 'function' ? el.getAttribute('href') : el.href) || '';
      const key = normalizeChannelKeyFromHref(href);
      if (!key) continue;
      const rawName = (el.textContent || '').trim();
      const name = rawName || key;
      return { key, name };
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

  function applyProfileForChannel(channelInfo) {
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
      if (ITL.translationTrigger && typeof ITL.translationTrigger.cancelPendingTranslation === 'function') {
        ITL.translationTrigger.cancelPendingTranslation();
      }
      if (ITL.cueStabilizer && typeof ITL.cueStabilizer.cleanup === 'function') {
        ITL.cueStabilizer.cleanup();
      }
      if (ITL.overlay && typeof ITL.overlay.updateVisibility === 'function') {
        ITL.overlay.updateVisibility();
      }
      return true;
    } else if (wasMuted && ITL.overlay && typeof ITL.overlay.updateVisibility === 'function') {
      ITL.overlay.updateVisibility();
    }

    if (channelKey && profiles[channelKey] && profiles[channelKey].settings) {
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

  function syncForCurrentChannel(retryCount = 0) {
    if (retryTimerId) {
      clearTimeout(retryTimerId);
      retryTimerId = null;
    }

    const info = extractChannelInfo();
    if (!info) {
      if (retryCount < MAX_RETRIES) {
        retryTimerId = setTimeout(() => syncForCurrentChannel(retryCount + 1), RETRY_DELAY_MS);
      }
      return null;
    }

    if (lastAppliedChannelKey !== info.key) {
      applyProfileForChannel(info);
    }
    return info;
  }

  function cleanup() {
    if (retryTimerId) {
      clearTimeout(retryTimerId);
      retryTimerId = null;
    }
    lastAppliedChannelKey = null;
  }

  ITL.channelProfile = {
    extractChannelInfo,
    normalizeChannelKeyFromHref,
    applyProfileForChannel,
    syncForCurrentChannel,
    cleanup,
    get lastAppliedChannelKey() { return lastAppliedChannelKey; }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ITL.channelProfile;
  }
})(window.ImmerseTL);
