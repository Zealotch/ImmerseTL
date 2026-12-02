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
  let isOverlayHovered = false;
  let clearTimeoutId = null;
  let currentText = "";
  let lastCueText = "";
  let lastCueTime = 0;
  let lastDetectedSourceLang = null;
  let lastTransData = null;
  let controlsObserver = null;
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

  function syncMiniToolbar() {
    const s = ITL.settings || {};
    const limits = getFontLimits();
    const rawSize = typeof s.fontSize === 'number' ? s.fontSize : 28;
    const fontSize = Math.min(Math.max(rawSize, limits.min), limits.max);
    const isDual = (s.translateMode === 'dual' && !s.useNativeTranslation);
    const isLocked = Boolean(s.isPositionLocked);

    if (overlayElement) {
      if (isLocked) {
        overlayElement.classList.add('itl-position-locked');
      } else {
        overlayElement.classList.remove('itl-position-locked');
      }
    }

    if (!miniToolbarEl) return;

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
            const cur = (ITL.settings && typeof ITL.settings.fontSize === 'number') ? ITL.settings.fontSize : 28;
            const next = Math.max(limits.min, cur - FONT_STEP_PX);
            if (next !== cur) {
              persistToolbarPatch({ fontSize: next, activePreset: 'custom' });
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
            const cur = (ITL.settings && typeof ITL.settings.fontSize === 'number') ? ITL.settings.fontSize : 28;
            const next = Math.min(limits.max, cur + FONT_STEP_PX);
            if (next !== cur) {
              persistToolbarPatch({ fontSize: next, activePreset: 'custom' });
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
            const curIsDual = Boolean(ITL.settings && ITL.settings.translateMode === 'dual' && !ITL.settings.useNativeTranslation);
            if (curIsDual) {
              persistToolbarPatch({ translateMode: 'default', activePreset: 'custom' });
            } else {
              persistToolbarPatch({ translateMode: 'dual', useNativeTranslation: false, activePreset: 'custom' });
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
            const nextLocked = !(ITL.settings && ITL.settings.isPositionLocked);
            persistToolbarPatch({ isPositionLocked: nextLocked });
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

  function updateControlsAvoidance() {
    if (!overlayElement || typeof document === 'undefined') return;
    const player = document.querySelector('.html5-video-player') || document.querySelector('#movie_player');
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

    overlayElement.style.setProperty('--controls-offset-y', nextOffset + 'px');
  }

  function attachControlsObserver() {
    if (controlsObserver || typeof MutationObserver === 'undefined' || typeof document === 'undefined') return;
    const player = document.querySelector('.html5-video-player') || document.querySelector('#movie_player');
    if (!player) return;

    controlsObserver = new MutationObserver(() => {
      updateControlsAvoidance();
    });
    controlsObserver.observe(player, { attributes: true, attributeFilter: ['class'] });
    updateControlsAvoidance();
  }

  function isDetached(el) {
    return Boolean(el && el.isConnected === false);
  }

  function updateVisibility() {
    const isEnabled = ITL.settings ? ITL.settings.isSubtitleOverlayEnabled : true;

    if (!overlayElement || isDetached(overlayElement)) {
      overlayElement = document.getElementById('yt-smart-translate-overlay');
    }
    if (overlayElement) {
      overlayElement.style.display = isEnabled ? 'flex' : 'none';
    }

    if (isEnabled) {
      document.documentElement.classList.remove('immerselt-custom-subtitles-disabled');
      document.documentElement.classList.add('immerselt-custom-subtitles-enabled');
    } else {
      currentText = "";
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
    motionTarget.classList.remove('anim-cue-in', 'anim-cue-in-subtle', 'anim-slide-up', 'anim-expand', 'anim-slice', 'anim-bounce', 'anim-burn', 'anim-ripple', 'anim-flip');
    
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
    } else {
      // default 'full'
      motionTarget.classList.add('anim-cue-in');
    }
  }

  function applyEmotionClasses(text) {
    if (!currentTextElement) return;
    if (!ITL.settings || !ITL.settings.emotionDetection) {
      currentTextElement.classList.remove('emotion-shout', 'emotion-sad', 'emotion-sing', 'emotion-flirt');
      return;
    }
    
    // Clear previous
    currentTextElement.classList.remove('emotion-shout', 'emotion-sad', 'emotion-sing', 'emotion-flirt');
    
    const rawHint = (ITL.captionSource && ITL.captionSource.lastRawCaptionHint) || '';
    const combined = rawHint ? `${text} ${rawHint}` : text;

    // Re-trigger animation by doing a small reflow hack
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
    
    if (newClass) {
      // Force reflow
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
    const ignoredMusicRegex = /^(?:music(?:\s+playing)?|upbeat\s+music|dramatic\s+music|instrumental\s+music|音楽)$/i;

    // Match text inside brackets [], (), （）, or **
    const regex = /\[([^\]]+)\]|\*([^*]+)\*|\(([^)]+)\)|（([^）]+)）/g;
    let match;
    while ((match = regex.exec(combined)) !== null) {
      const sfxText = (match[1] || match[2] || match[3] || match[4] || '').trim();
      if (sfxText && sfxText.length > 0 && (sfxText.length > 1 || /[\u3040-\u9faf]/.test(sfxText)) && !ignoredMusicRegex.test(sfxText)) {
        const upperKey = sfxText.toUpperCase();
        if (seenSfx.has(upperKey)) continue;
        seenSfx.add(upperKey);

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
    const fontSize = s.fontSize || 28;
    const bgOpacity = (s.bgOpacity !== undefined ? s.bgOpacity : 60) / 100;
    const bgBlur = s.bgBlur !== undefined ? s.bgBlur : 8;
    const fontColor = s.fontColor || '#ffffff';
    const subtitleTheme = s.subtitleTheme || 'default';
    const effectiveFontColor = (subtitleTheme === 'medieval' && fontColor.toLowerCase() === '#ffffff')
      ? '#2c1e16'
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

      // Set animation level class on overlay wrapper
      overlayElement.classList.remove('anim-level-full', 'anim-level-subtle', 'anim-level-slide-up', 'anim-level-expand', 'anim-level-slice', 'anim-level-bounce', 'anim-level-burn', 'anim-level-ripple', 'anim-level-flip', 'anim-level-off');
      overlayElement.classList.add('anim-level-' + animationLevel);

      if (s.wordGlowEnabled !== false) {
        overlayElement.classList.add('word-glow-active');
      } else {
        overlayElement.classList.remove('word-glow-active');
      }

      if (s.translateMode === 'dual' && s.dualBlurTranslation === true && !s.useNativeTranslation) {
        overlayElement.classList.add('itl-dual-blur-translation');
      } else {
        overlayElement.classList.remove('itl-dual-blur-translation');
      }
    }

    syncMiniToolbar();
    
    if (currentTextElement) {
      const themeClass = (subtitleTheme && subtitleTheme !== 'default') ? ' theme-' + subtitleTheme : '';
      const glowClass = (s.wordGlowEnabled !== false) ? ' word-glow-active' : '';
      // Settings updates are not new subtitle cues, so never attach the
      // entrance class here. It is only attached by triggerCueAnimation().
      currentTextElement.className = 'yt-smart-translate-text' + themeClass + glowClass;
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

  function getTargetContainer() {
    const isFree = ITL.settings ? (ITL.settings.isFreeFloating === true) : false;
    return isFree ? document.body : (document.querySelector('.html5-video-player') || document.querySelector('#movie_player') || document.body);
  }

  function updatePositioningMode() {
    if (overlayElement) {
      const container = getTargetContainer();
      if (overlayElement.parentElement !== container) {
        container.appendChild(overlayElement);
      }
      const isFree = ITL.settings ? (ITL.settings.isFreeFloating === true) : false;
      overlayElement.style.position = isFree ? 'fixed' : 'absolute';
    }
  }

  function applyTypewriterEffect(element) {
    if (element._typewriterInterval) clearInterval(element._typewriterInterval);
    if (typeof document.createTreeWalker !== 'function') return;
    
    // Find all text nodes excluding script/style tags
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
      acceptNode: function(node) {
        if (node.parentNode.nodeName === 'SCRIPT' || node.parentNode.nodeName === 'STYLE') return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    }, false);
    
    const textNodes = [];
    let node;
    while(node = walker.nextNode()) {
      if (node.nodeValue.trim() !== '') textNodes.push(node);
    }
    
    const chars = [];
    textNodes.forEach(textNode => {
      const text = textNode.nodeValue;
      const fragment = document.createDocumentFragment();
      for (const char of text) {
        if (char.trim() === '') {
          fragment.appendChild(document.createTextNode(char));
        } else {
          const span = document.createElement('span');
          span.textContent = char;
          span.style.opacity = '0';
          // Ensure fast transition if user skips
          span.style.transition = 'opacity 0.05s ease'; 
          chars.push(span);
          fragment.appendChild(span);
        }
      }
      textNode.parentNode.replaceChild(fragment, textNode);
    });
    
    if (chars.length === 0) return;
    
    let i = 0;
    element._typewriterInterval = setInterval(() => {
      if (i < chars.length) {
        // Reveal 1 char at a time for a more relaxed reading pace (half speed)
        chars[i].style.opacity = '1';
        i += 1;
      } else {
        clearInterval(element._typewriterInterval);
      }
    }, 15);
  }

  function createOverlay() {
    let container = getTargetContainer();
    if (!container) return;

    let existingOverlay = document.getElementById('yt-smart-translate-overlay');
    if (existingOverlay) {
      overlayElement = existingOverlay;
      currentTextElement = overlayElement.querySelector('.yt-smart-translate-text');
    } else {
      overlayElement = document.createElement('div');
      overlayElement.id = 'yt-smart-translate-overlay';
      container.appendChild(overlayElement);
      if (ITL.makeDraggable) {
        ITL.makeDraggable(overlayElement, overlayElement, 'dragX', 'dragY');
      }
    }

    if (ITL.settings && overlayElement && overlayElement.style && typeof overlayElement.style.setProperty === 'function') {
      overlayElement.style.setProperty('--drag-x', (ITL.settings.dragX || 0) + 'px');
      overlayElement.style.setProperty('--drag-y', (ITL.settings.dragY || 0) + 'px');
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
    if (overlayElement && overlayElement.classList) {
      overlayElement.classList.add('itl-has-caption');
    }
  }

  async function updateCustomSubtitle(text, forceRerender = false, animate = true, bypassSchedule = false) {
    if (!overlayElement || isDetached(overlayElement)) createOverlay();
    if (!overlayElement) return;
    
    const isEnabled = ITL.settings ? ITL.settings.isSubtitleOverlayEnabled : true;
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
    if (isNewCue) {
      lastCueTime = Date.now();
    }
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
    
    const translateMode = ITL.settings ? ITL.settings.translateMode : 'default';
    const rawFontColor = (ITL.settings && ITL.settings.fontColor) ? ITL.settings.fontColor : '#ffffff';
    const highlightFn = (ITL.translator && ITL.translator.highlightSafeText) ? ITL.translator.highlightSafeText : (t => t);

    const theme = ITL.settings ? ITL.settings.subtitleTheme : 'default';
    const fontColor = (theme === 'medieval' && rawFontColor.toLowerCase() === '#ffffff')
      ? '#2c1e16'
      : rawFontColor;
    const wordGlow = ITL.settings ? (ITL.settings.wordGlowEnabled !== false) : true;

    // Guarantee theme class on currentTextElement always matches active theme before rendering HTML
    const activeThemeClass = (theme && theme !== 'default') ? ' theme-' + theme : '';
    const activeGlowClass = wordGlow ? ' word-glow-active' : '';
    currentTextElement.className = 'yt-smart-translate-text' + activeThemeClass + activeGlowClass;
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

    const renderTransData = (transData) => {
      if (transData && transData.isFallback) {
        const fallbackTarget = `${safeRaw} ${FALLBACK_BADGE_HTML}`;
        const initialHtml = renderModeInitial('default', safeRaw, fallbackTarget);
        if (ITL.themeRenderer && typeof ITL.themeRenderer.renderFinalSubtitle === 'function') {
          return ITL.themeRenderer.renderFinalSubtitle(initialHtml, displayText, theme, { fontColor });
        }
        return initialHtml;
      }

      let finalHtml = "";
      const safeTrans = highlightFn(transData.translation, wordGlow, true);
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
          const safeRef = highlightFn(resolved.text, wordGlow, false);
          finalHtml = renderModeInitial('dual', safeRef, safeTrans);
        } else {
          // Source & target are identical (e.g. EN -> EN): render 1 clean line instead of twin duplicates
          finalHtml = renderModeInitial('default', safeRaw, safeTrans);
        }
      } else {
        finalHtml = renderModeInitial('default', safeRaw, safeTrans);
      }
      
      if (ITL.themeRenderer && typeof ITL.themeRenderer.renderFinalSubtitle === 'function') {
        return ITL.themeRenderer.renderFinalSubtitle(finalHtml, displayText, theme, { fontColor });
      }
      return finalHtml;
    };

    if (ITL.settings && ITL.settings.useNativeTranslation) {
      // Bypass Google Translate: always render 1 clean line (never duplicate raw text twice)
      const initialHtml = renderModeInitial('default', safeRaw, safeRaw);
      
      if (ITL.themeRenderer && typeof ITL.themeRenderer.renderFinalSubtitle === 'function') {
        currentTextElement.innerHTML = ITL.themeRenderer.renderFinalSubtitle(initialHtml, displayText, theme, { fontColor });
      } else {
        currentTextElement.innerHTML = initialHtml;
      }
      
      applyEmotionClasses(displayText);
      if (isNewCue) {
        triggerCueAnimation();
        spawnMangaSFX(displayText);
        if (ITL.settings && ITL.settings.typewriterEffect) applyTypewriterEffect(currentTextElement);
      }
      currentTextElement.style.opacity = '1';
      currentTextElement.style.transform = 'translateY(0)';
      markCaptionVisible();
      if (ITL.history) ITL.history.update(displayText);
      return;
    }

    const hasValidLastTrans = !!(lastTransData && lastTransData.text === displayText && lastTransData.targetLang === targetLang);

    if (cachedTrans) {
      lastTransData = { ...cachedTrans, text: displayText, targetLang: targetLang };
      currentTextElement.innerHTML = renderTransData(cachedTrans);
      const renderedText = cachedTrans.translation || displayText;
      applyEmotionClasses(renderedText);
      if (isNewCue) {
        triggerCueAnimation();
        spawnMangaSFX(renderedText);
        if (ITL.settings && ITL.settings.typewriterEffect) applyTypewriterEffect(currentTextElement);
      }
      currentTextElement.style.opacity = '1';
      currentTextElement.style.transform = 'translateY(0)';
      markCaptionVisible();
      if (ITL.history) ITL.history.update(displayText, cachedTrans);
    } else if (hasValidLastTrans && forceRerender) {
      currentTextElement.innerHTML = renderTransData(lastTransData);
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
      ITL.translationTrigger.scheduleTranslation({
        text: displayText,
        targetLang: targetLang,
        delay: 0,
        onResult: (transData) => {
          if (text !== currentText) return;
          lastTransData = { ...transData, text: displayText, targetLang: targetLang };
          currentTextElement.innerHTML = renderTransData(transData);
          const renderedText = transData.translation || displayText;
          applyEmotionClasses(renderedText);
          if (isNewCue) triggerCueAnimation();
          spawnMangaSFX(renderedText);
          if (ITL.settings && ITL.settings.typewriterEffect) applyTypewriterEffect(currentTextElement);
          
          currentTextElement.style.opacity = '1';
          currentTextElement.style.transform = 'translateY(0)';
          markCaptionVisible();
          
          if (ITL.history) ITL.history.update(displayText, transData);
        },
        onError: () => {
          if (text === currentText) {
            // Smart Fallback: Store plain text + isFallback flag so subsequent re-renders never double-escape badge HTML
            lastTransData = { translation: displayText, sourceLang: 'auto', romaji: '', text: displayText, targetLang: targetLang, isFallback: true };
            currentTextElement.innerHTML = renderTransData(lastTransData);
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
    }
    currentText = "";
    lastCueText = "";
    lastCueTime = 0;
    lastTransData = null;
    isOverlayHovered = false;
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
  }

  ITL.overlay = {
    create: createOverlay,
    updateVisibility: updateVisibility,
    updatePositioningMode: updatePositioningMode,
    applyThemeAndStyles: applyThemeAndStyles,
    syncMiniToolbar: syncMiniToolbar,
    isHovered: isHovered,
    updateCustomSubtitle: updateCustomSubtitle,
    updateControlsAvoidance: updateControlsAvoidance,
    calculateControlsOffset: calculateControlsOffset,
    clear: clearOverlay,
    get element() { return overlayElement; },
    get currentTextElement() { return currentTextElement; },
    get miniToolbarElement() { return miniToolbarEl; },
    get clearTimeoutId() { return clearTimeoutId; },
    set clearTimeoutId(t) { clearTimeoutId = t; }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ITL.overlay;
  }
})(window.ImmerseTL);
