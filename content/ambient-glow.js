// content/ambient-glow.js - Lightweight 8x4 offscreen video color sampler for subtitle ambient aura

if (typeof window === 'undefined') {
  global.window = {};
}
window.ImmerseTL = window.ImmerseTL || {};

(function (ITL) {
  const SAMPLE_INTERVAL_MS = 400;
  const SAMPLE_W = 8;
  const SAMPLE_H = 4;

  let samplerIntervalId = null;
  let offscreenCanvas = null;
  let offscreenCtx = null;
  let securityBlocked = false;
  let lastAppliedRgb = '';
  let boundVideoEl = null;
  let visibilityBound = false;

  function stopSamplerInterval() {
    if (samplerIntervalId) {
      clearInterval(samplerIntervalId);
      samplerIntervalId = null;
    }
  }

  function handleVideoPauseOrEnded() {
    stopSamplerInterval();
  }

  function handleVideoPlay() {
    if (isAmbientEnabled() && (typeof document === 'undefined' || document.visibilityState !== 'hidden')) {
      if (!samplerIntervalId) {
        samplerIntervalId = setInterval(sampleOnce, SAMPLE_INTERVAL_MS);
      }
      sampleOnce();
    }
  }

  function handleVisibilityChange() {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      stopSamplerInterval();
      return;
    }
    syncState();
  }

  function unbindVideoListeners() {
    if (boundVideoEl && typeof boundVideoEl.removeEventListener === 'function') {
      boundVideoEl.removeEventListener('pause', handleVideoPauseOrEnded);
      boundVideoEl.removeEventListener('ended', handleVideoPauseOrEnded);
      boundVideoEl.removeEventListener('play', handleVideoPlay);
    }
    boundVideoEl = null;
  }

  function bindVideoListeners(video) {
    if (video === boundVideoEl) return;
    unbindVideoListeners();
    if (video && typeof video.addEventListener === 'function') {
      boundVideoEl = video;
      video.addEventListener('pause', handleVideoPauseOrEnded);
      video.addEventListener('ended', handleVideoPauseOrEnded);
      video.addEventListener('play', handleVideoPlay);
    }
  }

  function ensureVisibilityListener() {
    if (visibilityBound) return;
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
      visibilityBound = true;
    }
  }

  function removeVisibilityListener() {
    if (!visibilityBound) return;
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }
    visibilityBound = false;
  }

  function rgbToHsl(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;

    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case rn:
          h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
          break;
        case gn:
          h = ((bn - rn) / d + 2) / 6;
          break;
        default:
          h = ((rn - gn) / d + 4) / 6;
          break;
      }
    }
    return [h, s, l];
  }

  function hslToRgb(h, s, l) {
    if (s === 0) {
      const gray = Math.round(l * 255);
      return [gray, gray, gray];
    }
    const hue2rgb = (p, q, t) => {
      let tn = t;
      if (tn < 0) tn += 1;
      if (tn > 1) tn -= 1;
      if (tn < 1 / 6) return p + (q - p) * 6 * tn;
      if (tn < 1 / 2) return q;
      if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return [
      Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
      Math.round(hue2rgb(p, q, h) * 255),
      Math.round(hue2rgb(p, q, h - 1 / 3) * 255)
    ];
  }

  /**
   * Computes a normalized, vibrant "R, G, B" string from an RGBA Uint8ClampedArray.
   * Returns null if the sampled region is near-pitch-black so dark fades stay neutral.
   */
  function computeVibrantAmbientRgb(rgbaData) {
    if (!rgbaData || rgbaData.length < 4) return null;

    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let count = 0;

    for (let i = 0; i + 3 < rgbaData.length; i += 4) {
      const alpha = rgbaData[i + 3];
      if (alpha < 32) continue;
      sumR += rgbaData[i];
      sumG += rgbaData[i + 1];
      sumB += rgbaData[i + 2];
      count++;
    }

    if (count === 0) return null;

    const avgR = sumR / count;
    const avgG = sumG / count;
    const avgB = sumB / count;
    const luminance = 0.2126 * avgR + 0.7152 * avgG + 0.0722 * avgB;

    // Fade off ambient tint on near-pitch-black frames
    if (luminance < 12) return null;

    let [h, s, l] = rgbToHsl(avgR, avgG, avgB);

    // Boost subtle chromatic colors while keeping pure grayscale neutral
    if (s >= 0.08) {
      s = Math.max(0.38, Math.min(0.92, s * 1.25));
    }
    // Clamp lightness so glow aura is always visible yet never harsh white
    l = Math.max(0.48, Math.min(0.68, l));

    const [outR, outG, outB] = hslToRgb(h, s, l);
    return `${outR}, ${outG}, ${outB}`;
  }

  function getOverlayElement() {
    if (ITL.overlay && ITL.overlay.element) return ITL.overlay.element;
    if (typeof document !== 'undefined' && typeof document.getElementById === 'function') {
      return document.getElementById('yt-smart-translate-overlay');
    }
    return null;
  }

  function clearGlowStyle() {
    lastAppliedRgb = '';
    const overlayEl = getOverlayElement();
    if (overlayEl) {
      if (overlayEl.classList) overlayEl.classList.remove('ambient-glow-active');
      if (overlayEl.style && typeof overlayEl.style.removeProperty === 'function') {
        overlayEl.style.removeProperty('--ambient-rgb');
      } else if (overlayEl.style && typeof overlayEl.style.setProperty === 'function') {
        overlayEl.style.setProperty('--ambient-rgb', '');
      }
    }
  }

  function isAmbientEnabled() {
    return Boolean(
      ITL.settings &&
      ITL.settings.ambientGlowEnabled === true &&
      ITL.settings.isSubtitleOverlayEnabled !== false &&
      !ITL.isChannelMuted
    );
  }

  function ensureCanvas() {
    if (offscreenCanvas && offscreenCtx) return true;
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return false;
    const cvs = document.createElement('canvas');
    if (!cvs || typeof cvs.getContext !== 'function') return false;
    cvs.width = SAMPLE_W;
    cvs.height = SAMPLE_H;
    const ctx = cvs.getContext('2d', { willReadFrequently: true });
    if (!ctx) return false;
    offscreenCanvas = cvs;
    offscreenCtx = ctx;
    return true;
  }

  function isUsableVideo(v) {
    if (!v || v.isConnected === false) return false;
    if (typeof v.closest === 'function' && v.closest('[hidden]')) return false;
    if (typeof v.offsetWidth === 'number' && v.offsetWidth === 0 && typeof v.offsetHeight === 'number' && v.offsetHeight === 0) return false;
    return true;
  }

  function resolveActiveVideo() {
    if (typeof document === 'undefined') return null;
    if (typeof document.querySelector === 'function') {
      const isWatch = typeof location !== 'undefined' && typeof location.pathname === 'string' && location.pathname.startsWith('/watch');
      const prioritySelectors = [
        'ytd-reel-video-renderer[is-active] video',
        'ytd-miniplayer[active] video',
        isWatch ? '.html5-video-player.playing-mode:not(#inline-preview-player) video' : '.html5-video-player.playing-mode video',
        '#movie_player video'
      ];
      for (const sel of prioritySelectors) {
        const cand = document.querySelector(sel);
        if (isUsableVideo(cand) && !cand.paused && !cand.ended && cand.readyState >= 2 && (cand.videoWidth || 0) > 0) {
          return cand;
        }
      }
    }
    if (typeof document.querySelectorAll === 'function') {
      const videos = document.querySelectorAll('video');
      for (const v of videos) {
        if (isUsableVideo(v) && !v.paused && !v.ended && v.readyState >= 2 && (v.videoWidth || 0) > 0) {
          return v;
        }
      }
    }
    return typeof document.querySelector === 'function' ? document.querySelector('video') : null;
  }

  let lastSampledVideoEl = null;
  let lastSampledVideoSrc = '';

  function sampleOnce() {
    if (!isAmbientEnabled()) return null;
    if (typeof document === 'undefined' || document.hidden) return null;
    if (ITL.captionSource && typeof ITL.captionSource.isAdShowing === 'function' && ITL.captionSource.isAdShowing()) return null;

    const video = resolveActiveVideo();
    if (!video || video.paused || video.ended || video.readyState < 2) return null;

    const curSrc = video.currentSrc || video.src || '';
    if (video !== lastSampledVideoEl || curSrc !== lastSampledVideoSrc) {
      lastSampledVideoEl = video;
      lastSampledVideoSrc = curSrc;
      securityBlocked = false;
    }
    if (securityBlocked) return null;

    const vw = video.videoWidth || 0;
    const vh = video.videoHeight || 0;
    if (vw <= 0 || vh <= 0) return null;

    const overlayEl = getOverlayElement();
    if (!overlayEl) return null;
    const textEl = (ITL.overlay && ITL.overlay.currentTextElement)
      || (typeof overlayEl.querySelector === 'function' ? overlayEl.querySelector('.yt-smart-translate-text') : null);
    const hasCaptionText = Boolean(textEl ? textEl.textContent : overlayEl.textContent);
    if (overlayEl.classList && typeof overlayEl.classList.contains === 'function' && !overlayEl.classList.contains('itl-has-caption') && !hasCaptionText) {
      return null;
    }
    if (!ensureCanvas()) return null;

    let imageData = null;
    try {
      const isTopAnchor = ITL.settings && ITL.settings.subtitlePositionAnchor === 'top';
      const sy = isTopAnchor ? 0 : Math.floor(vh * 0.65);
      const sh = isTopAnchor ? Math.max(1, Math.floor(vh * 0.35)) : Math.max(1, vh - sy);
      offscreenCtx.drawImage(video, 0, sy, vw, sh, 0, 0, SAMPLE_W, SAMPLE_H);
      imageData = offscreenCtx.getImageData(0, 0, SAMPLE_W, SAMPLE_H);
    } catch (e) {
      if (e && e.name === 'SecurityError') {
        securityBlocked = true;
        offscreenCanvas = null;
        offscreenCtx = null;
        if (samplerIntervalId) {
          clearInterval(samplerIntervalId);
          samplerIntervalId = null;
        }
      }
      clearGlowStyle();
      return null;
    }

    const rgbStr = computeVibrantAmbientRgb(imageData && imageData.data);
    if (!rgbStr) {
      clearGlowStyle();
      return null;
    }

    const needsApply = rgbStr !== lastAppliedRgb || (overlayEl.classList && !overlayEl.classList.contains('ambient-glow-active'));
    if (needsApply) {
      lastAppliedRgb = rgbStr;
      if (overlayEl.style && typeof overlayEl.style.setProperty === 'function') {
        overlayEl.style.setProperty('--ambient-rgb', rgbStr);
      }
      if (overlayEl.classList) {
        overlayEl.classList.add('ambient-glow-active');
      }
    }
    return rgbStr;
  }

  function syncState() {
    if (isAmbientEnabled()) {
      ensureVisibilityListener();
      const curVideo = resolveActiveVideo();
      bindVideoListeners(curVideo);
      if (securityBlocked) {
        const curSrc = curVideo ? (curVideo.currentSrc || curVideo.src || '') : '';
        if (!curVideo || (curVideo === lastSampledVideoEl && curSrc === lastSampledVideoSrc)) {
          return;
        }
        lastSampledVideoEl = curVideo;
        lastSampledVideoSrc = curSrc;
        securityBlocked = false;
      }
      if ((typeof document !== 'undefined' && document.visibilityState === 'hidden') || (curVideo && (curVideo.paused || curVideo.ended))) {
        stopSamplerInterval();
        return;
      }
      if (!samplerIntervalId) {
        samplerIntervalId = setInterval(sampleOnce, SAMPLE_INTERVAL_MS);
      }
      sampleOnce();
    } else {
      stopSamplerInterval();
      unbindVideoListeners();
      removeVisibilityListener();
      securityBlocked = false;
      lastSampledVideoEl = null;
      lastSampledVideoSrc = '';
      clearGlowStyle();
    }
  }

  function cleanup() {
    stopSamplerInterval();
    unbindVideoListeners();
    removeVisibilityListener();
    securityBlocked = false;
    offscreenCanvas = null;
    offscreenCtx = null;
    lastSampledVideoEl = null;
    lastSampledVideoSrc = '';
    clearGlowStyle();
  }

  ITL.ambientGlow = {
    computeVibrantAmbientRgb,
    sampleOnce,
    syncState,
    cleanup,
    SAMPLE_W,
    SAMPLE_H,
    SAMPLE_INTERVAL_MS,
    get isRunning() { return samplerIntervalId !== null; },
    get lastAppliedRgb() { return lastAppliedRgb; },
    get isSecurityBlocked() { return securityBlocked; }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ITL.ambientGlow;
  }
})(window.ImmerseTL);
