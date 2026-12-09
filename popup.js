// popup.js - ImmerseTL Advanced Settings Controller & Quick Presets

// Node/Test compatibility: auto-load modular popup helpers when required directly
if (typeof require === 'function') {
  try {
    const rootRef = (typeof window !== 'undefined') ? window : globalThis;
    if (!rootRef.ImmerseTL_Popup || !rootRef.ImmerseTL_Popup.core) require('./popup/popup-core.js');
    if (!rootRef.ImmerseTL_Popup || !rootRef.ImmerseTL_Popup.preview) require('./popup/popup-preview.js');
  } catch (e) {}
}

const popupModules = ((typeof window !== 'undefined' && window.ImmerseTL_Popup) || (typeof globalThis !== 'undefined' && globalThis.ImmerseTL_Popup) || {});
const popupCore = popupModules.core || {};
const popupPreview = popupModules.preview || {};

// Anti-flash: apply cached UI accent color synchronously before DOMContentLoaded paint
if (typeof popupCore.applyCachedUiAccent === 'function') {
  popupCore.applyCachedUiAccent();
}

document.addEventListener('DOMContentLoaded', () => {
  let currentUiLang = 'en';

  function tr(key, vars = null) {
    if (typeof window !== 'undefined' && window.ImmerseTL_Locales && typeof window.ImmerseTL_Locales.t === 'function') {
      const val = window.ImmerseTL_Locales.t(key, currentUiLang, vars);
      if (val) return val;
    }
    try {
      if (typeof chrome !== 'undefined' && chrome.i18n && typeof chrome.i18n.getMessage === 'function') {
        const msg = chrome.i18n.getMessage(key);
        if (msg) return msg;
      }
    } catch (e) {}
    return '';
  }

  function applyUiLanguage(lang) {
    currentUiLang = (typeof window !== 'undefined' && window.ImmerseTL_Locales && typeof window.ImmerseTL_Locales.normalizeUiLang === 'function')
      ? window.ImmerseTL_Locales.normalizeUiLang(lang)
      : (lang || 'en');

    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = currentUiLang;
    }

    if (typeof document.querySelectorAll === 'function') {
      document.querySelectorAll('[data-i18n]').forEach(el => {
        const message = tr(el.getAttribute('data-i18n'));
        if (message) {
          el.textContent = message;
        }
      });

      document.querySelectorAll('[data-i18n-title]').forEach(el => {
        const message = tr(el.getAttribute('data-i18n-title'));
        if (message) {
          el.title = message;
        }
      });

      document.querySelectorAll('[data-i18n-label]').forEach(el => {
        const message = tr(el.getAttribute('data-i18n-label'));
        if (message) {
          el.label = message;
        }
      });

      document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
        const message = tr(el.getAttribute('data-i18n-placeholder'));
        if (message) {
          el.placeholder = message;
        }
      });
    }
    if (typeof refreshAllCustomSelects === 'function') {
      refreshAllCustomSelects();
    }
  }

  // --- CUSTOM CRIMSON-GLASS DROPDOWN ENHANCER (delegated to popup-core.js) ---
  const customSelectMgr = typeof popupCore.createCustomSelectManager === 'function'
    ? popupCore.createCustomSelectManager()
    : { init: () => {}, refreshAll: () => {} };
  function refreshAllCustomSelects() {
    customSelectMgr.refreshAll();
  }
  function initCustomSelects() {
    customSelectMgr.init();
  }

  // Initial pass in default English before storage loads
  applyUiLanguage('en');
  initCustomSelects();

  const PRESETS = (typeof window !== 'undefined' && window.ImmerseTL_Common) ? window.ImmerseTL_Common.PRESETS : {};

  // Quick Presets Elements
  const presetDropdown = document.getElementById('presetDropdown');
  const myPresetsGroup = document.getElementById('myPresetsGroup');
  const savePresetBtn = document.getElementById('savePresetBtn');
  const sharePresetBtn = document.getElementById('sharePresetBtn');
  const importShareCodeBtn = document.getElementById('importShareCodeBtn');
  const renamePresetBtn = document.getElementById('renamePresetBtn');
  const deletePresetBtn = document.getElementById('deletePresetBtn');
  let customPresets = {};

  const PRESET_ICONS = ['🔥', '✨', '💎', '🚀', '🔮', '🧩', '⚡', '🌙', '🌊', '🎨', '🌟', '❄️'];

  // Numeric Controls & Sliders
  const fontSizeSlider = document.getElementById('fontSize');
  const fontSizeInput = document.getElementById('fontSizeInput');

  const bgOpacitySlider = document.getElementById('bgOpacity');
  const bgOpacityInput = document.getElementById('bgOpacityInput');

  const bgBlurSlider = document.getElementById('bgBlur');
  const bgBlurInput = document.getElementById('bgBlurInput');

  function updateRangeFill(slider) {
    if (typeof popupCore.updateRangeFill === 'function') popupCore.updateRangeFill(slider);
  }

  // Colors & Themes
  const fontColorSelect = document.getElementById('fontColor');
  const customColorPicker = document.getElementById('customColorPicker');
  const colorPreviewDot = document.getElementById('colorPreviewDot');
  const colorModeSwitch = document.getElementById('colorModeSwitch');
  const solidColorRow = document.getElementById('solidColorRow');
  const gradientColorRow = document.getElementById('gradientColorRow');
  const subtitleThemeSelect = document.getElementById('subtitleTheme');
  const animationLevelSelect = document.getElementById('animationLevel');
  const fontFamilySelect = document.getElementById('fontFamily');
  const customFontNameInput = document.getElementById('customFontName');
  const fontWeightSlider = document.getElementById('fontWeight');
  const fontWeightVal = document.getElementById('fontWeightVal');
  const letterSpacingSlider = document.getElementById('letterSpacing');
  const letterSpacingVal = document.getElementById('letterSpacingVal');
  const textGradientSelect = document.getElementById('textGradient');
  const speakerColorEnabledCheckbox = document.getElementById('speakerColorEnabled');
  const subtitleAlignGroup = document.getElementById('subtitleAlignGroup');
  const subtitleMaxWidthSlider = document.getElementById('subtitleMaxWidth');
  const subtitleMaxWidthVal = document.getElementById('subtitleMaxWidthVal');
  const subtitleRadiusSelect = document.getElementById('subtitleRadius');
  const subtitleTextureSelect = document.getElementById('subtitleTexture');
  const minHoldTimeSelect = document.getElementById('minHoldTime');
  const translationQualitySelect = document.getElementById('translationQuality');
  const subtitleDelayMsSelect = document.getElementById('subtitleDelayMs');
  let currentSubtitleAlign = 'center';
  const themePreview = document.getElementById('themePreview');
  const previewBgToggle = document.getElementById('previewBgToggle');
  const replayPreviewAnimBtn = document.getElementById('replayPreviewAnimBtn');
  let isPreviewLightBg = false;

  // Modes & Toggles
  const uiLangSelect = document.getElementById('ui-lang');
  const uiAccentSelect = document.getElementById('ui-accent');
  const uiAccentSwatches = document.getElementById('uiAccentSwatches');
  const targetLangSelect = document.getElementById('target-lang');
  const translateModeSelect = document.getElementById('translate-mode');
  const dualOptionsGroup = document.getElementById('dualOptionsGroup');
  const dualTopTrackSelect = document.getElementById('dualTopTrack');
  const dualSwapOrderCheckbox = document.getElementById('dualSwapOrder');
  const dualBlurTranslationCheckbox = document.getElementById('dualBlurTranslation');
  const dualRefScaleSlider = document.getElementById('dualRefScale');
  const dualRefScaleVal = document.getElementById('dualRefScaleVal');
  const dualRefColorSelect = document.getElementById('dualRefColor');
  const glossaryEnabledCheckbox = document.getElementById('glossaryEnabled');
  const openGlossaryBtn = document.getElementById('openGlossaryBtn');
  const glossaryCountBadge = document.getElementById('glossaryCountBadge');
  const glossaryDrawer = document.getElementById('glossaryDrawer');
  const glossaryBackBtn = document.getElementById('glossaryBackBtn');
  const glossarySourceInput = document.getElementById('glossarySourceInput');
  const glossaryTargetInput = document.getElementById('glossaryTargetInput');
  const glossaryAddBtn = document.getElementById('glossaryAddBtn');
  const glossarySearchInput = document.getElementById('glossarySearchInput');
  const glossaryListEl = document.getElementById('glossaryList');
  const glossaryShareBtn = document.getElementById('glossaryShareBtn');
  const glossaryExportBtn = document.getElementById('glossaryExportBtn');
  const glossaryImportBtn = document.getElementById('glossaryImportBtn');
  const glossaryImportFile = document.getElementById('glossaryImportFile');
  let customGlossaryList = [];
  let isBuiltinGlossaryOpen = false;
  const openGlossaryPacks = {};
  let wuwaGlossaryEnabled = true;
  let genshinGlossaryEnabled = false;
  let hsrGlossaryEnabled = false;
  let zzzGlossaryEnabled = false;
  let arknightsGlossaryEnabled = false;
  function syncGlossaryPackVars(src) {
    if (!src || typeof src !== 'object') return;
    if (src.wuwaGlossaryEnabled !== undefined) wuwaGlossaryEnabled = src.wuwaGlossaryEnabled !== false;
    if (src.genshinGlossaryEnabled !== undefined) genshinGlossaryEnabled = src.genshinGlossaryEnabled !== false;
    if (src.hsrGlossaryEnabled !== undefined) hsrGlossaryEnabled = src.hsrGlossaryEnabled !== false;
    if (src.zzzGlossaryEnabled !== undefined) zzzGlossaryEnabled = src.zzzGlossaryEnabled !== false;
    if (src.arknightsGlossaryEnabled !== undefined) arknightsGlossaryEnabled = src.arknightsGlossaryEnabled !== false;
  }

  // Per-Channel Auto Profile & Full Backup Elements
  const toggleChannelListBtn = document.getElementById('toggleChannelListBtn');
  const channelCountBadge = document.getElementById('channelCountBadge');
  const activeChannelLabel = document.getElementById('activeChannelLabel');
  const pinChannelBtn = document.getElementById('pinChannelBtn');
  const unpinChannelBtn = document.getElementById('unpinChannelBtn');
  const muteChannelBtn = document.getElementById('muteChannelBtn');
  const channelPinnedList = document.getElementById('channelPinnedList');
  const exportBackupBtn = document.getElementById('exportBackupBtn');
  const importBackupBtn = document.getElementById('importBackupBtn');
  const backupImportFile = document.getElementById('backupImportFile');
  const popupToastEl = document.getElementById('popupToast');
  let toastTimerId = null;

  function showToast(msg) {
    if (!popupToastEl || !msg) return;
    popupToastEl.textContent = msg;
    if (popupToastEl.classList) popupToastEl.classList.add('show');
    if (toastTimerId) clearTimeout(toastTimerId);
    toastTimerId = setTimeout(() => {
      if (popupToastEl.classList) popupToastEl.classList.remove('show');
      toastTimerId = null;
    }, 1800);
  }
  let channelProfilesMap = {};
  let disabledChannelsList = [];
  let activeChannelInfo = null;

  function refreshDualOptionsUI() {
    if (!dualOptionsGroup || !dualOptionsGroup.classList) return;
    const isDual = Boolean(translateModeSelect && translateModeSelect.value === 'dual');
    if (isDual) dualOptionsGroup.classList.add('visible');
    else dualOptionsGroup.classList.remove('visible');
  }
  const enableSubtitleCheckbox = document.getElementById('enableSubtitle');
  const pausedBannerEl = document.getElementById('pausedBanner');

  function updatePausedBannerUI(isEnabled) {
    if (pausedBannerEl && pausedBannerEl.classList) {
      if (isEnabled) pausedBannerEl.classList.remove('show');
      else pausedBannerEl.classList.add('show');
    }
    if (typeof document !== 'undefined' && document.body && document.body.classList) {
      if (isEnabled) document.body.classList.remove('is-paused');
      else document.body.classList.add('is-paused');
    }
  }
  const useNativeTranslationCheckbox = document.getElementById('useNativeTranslation');
  const showHistoryCheckbox = document.getElementById('showHistory');
  const showHoverToolbarCheckbox = document.getElementById('showHoverToolbar');
  const isFreeFloatingCheckbox = document.getElementById('isFreeFloating');
  const ambientGlowEnabledCheckbox = document.getElementById('ambientGlowEnabled');
  const wordGlowEnabledCheckbox = document.getElementById('wordGlowEnabled');
  const autoEmojiEnabledCheckbox = document.getElementById('autoEmojiEnabled');
  const typewriterEffectCheckbox = document.getElementById('typewriterEffect');
  const emotionDetectionCheckbox = document.getElementById('emotionDetection');
  const mangaSfxEnabledCheckbox = document.getElementById('mangaSfxEnabled');
  const openShortcutsBtn = document.getElementById('openShortcutsBtn');
  const resetPosBtn = document.getElementById('resetPosBtn');
  const resetAllBtn = document.getElementById('resetAllBtn');

  // --- INVISIBLE THEME: ADVANCED TEXT OUTLINE & SHADOW ---
  const commonApi = (typeof window !== 'undefined' && window.ImmerseTL_Common) ? window.ImmerseTL_Common : null;
  const IFX_KEYS = commonApi ? commonApi.INVISIBLE_FX_KEYS : [];
  const IFX_RANGE_KEYS = commonApi ? Object.keys(commonApi.INVISIBLE_FX_LIMITS) : [];
  const IFX_COLOR_KEYS = ['invisibleOutlineColor', 'invisibleShadowColor'];
  let invisibleFx = {};

  function pickInvisibleFx(src) {
    const out = {};
    IFX_KEYS.forEach((k) => {
      if (src && src[k] !== undefined) out[k] = src[k];
    });
    return out;
  }

  function currentInvisibleFx() {
    return Object.assign({}, commonApi ? commonApi.DEFAULT_SETTINGS : {}, invisibleFx);
  }

  // Shows the Outline & Shadow card ONLY while the Invisible theme is selected, and mirrors state into its controls
  function refreshInvisibleFxUI() {
    const fx = currentInvisibleFx();
    const group = document.getElementById('invisibleFxGroup');
    if (group && group.classList) {
      if (subtitleThemeSelect && subtitleThemeSelect.value === 'invisible') group.classList.add('visible');
      else group.classList.remove('visible');
    }
    const enabledEl = document.getElementById('invisibleFxEnabled');
    if (enabledEl) enabledEl.checked = fx.invisibleFxEnabled !== false;
    const body = document.getElementById('invisibleFxBody');
    if (body && body.classList) {
      if (fx.invisibleFxEnabled === false) body.classList.add('disabled');
      else body.classList.remove('disabled');
    }
    const styleEl = document.getElementById('invisibleFxStyle');
    if (styleEl) styleEl.value = fx.invisibleFxStyle || 'both';
    const outlineSection = document.getElementById('ifxOutlineSection');
    if (outlineSection) outlineSection.hidden = fx.invisibleFxStyle === 'shadow';
    const shadowSection = document.getElementById('ifxShadowSection');
    if (shadowSection) shadowSection.hidden = fx.invisibleFxStyle === 'outline';
    IFX_RANGE_KEYS.forEach((k) => {
      const el = document.getElementById(k);
      if (el) el.value = fx[k];
    });
    IFX_COLOR_KEYS.forEach((k) => {
      const el = document.getElementById(k);
      if (el) el.value = fx[k];
    });
    if (typeof document.querySelectorAll === 'function') {
      document.querySelectorAll('[data-val-for]').forEach((el) => {
        const key = el.getAttribute('data-val-for');
        el.textContent = `${fx[key]}${el.getAttribute('data-unit') || ''}`;
      });
    }
  }

  function commitInvisibleFx(patch) {
    Object.assign(invisibleFx, patch);
    markAsCustomPreset();
    chrome.storage.local.set(patch);
    notifyActiveTab(patch);
    updateThemePreview(subtitleThemeSelect ? subtitleThemeSelect.value : 'invisible');
  }

  // Helper: Update theme preview appearance, opacity, blur & text color
  function updateThemePreview(themeName, color, bgOpacity, bgBlur) {
    if (!themePreview) return;
    themePreview.className = 'theme-preview-box';
    if (themeName && themeName !== 'default') {
      themePreview.classList.add('preview-' + themeName);
    }
    if (isPreviewLightBg && themeName === 'vtuberPop') {
      themePreview.classList.add('preview-light-bg');
    }
    if (previewBgToggle) {
      previewBgToggle.style.display = (themeName === 'vtuberPop') ? 'inline-flex' : 'none';
    }

    // Reflect live bgOpacity & bgBlur on backdrop-based themes
    const specialThemes = ['invisible', 'comicHeist', 'wuwa', 'metaphor', 'medieval', 'vnClassic', 'scifiTerminal', 'mangaBubble', 'jrpgPixel', 'vtuberPop', 'editorial', 'lofiChalk'];
    if (!specialThemes.includes(themeName || 'default')) {
      const opacityVal = bgOpacity !== undefined ? bgOpacity : (bgOpacitySlider ? Number(bgOpacitySlider.value) : 60);
      const blurVal = bgBlur !== undefined ? bgBlur : (bgBlurSlider ? Number(bgBlurSlider.value) : 8);
      const alpha = Math.max(0, Math.min(1, opacityVal / 100));
      themePreview.style.background = `rgba(0, 0, 0, ${alpha})`;
      themePreview.style.backdropFilter = `blur(${blurVal}px)`;
      themePreview.style.webkitBackdropFilter = `blur(${blurVal}px)`;
    } else {
      themePreview.style.background = '';
      themePreview.style.backdropFilter = '';
      themePreview.style.webkitBackdropFilter = '';
    }

    // Reflect Corner Radius & Box Texture override in Theme Preview
    const radVal = subtitleRadiusSelect ? subtitleRadiusSelect.value : 'theme';
    if (radVal === 'sharp') themePreview.style.borderRadius = '0px';
    else if (radVal === 'rounded') themePreview.style.borderRadius = '14px';
    else if (radVal === 'pill') themePreview.style.borderRadius = '999px';
    else themePreview.style.borderRadius = '';

    const texVal = subtitleTextureSelect ? subtitleTextureSelect.value : 'none';
    if (texVal && texVal !== 'none') {
      themePreview.classList.add('preview-tex-' + texVal);
    }

    const previewText = themePreview.querySelector('.theme-preview-text');
    if (previewText) {
      previewText.style.color = color || (customColorPicker ? customColorPicker.value : '#ffffff');
      previewText.style.textAlign = currentSubtitleAlign || 'center';
      previewText.style.display = 'block';
      previewText.style.width = '100%';
      const isDualPreview = Boolean(translateModeSelect && translateModeSelect.value === 'dual');
      if (isDualPreview) {
        const refScale = dualRefScaleSlider ? Number(dualRefScaleSlider.value) : 82;
        const refColorKey = dualRefColorSelect ? dualRefColorSelect.value : 'auto';
        const refColorHex = (commonApi && commonApi.DUAL_REF_COLORS && commonApi.DUAL_REF_COLORS[refColorKey]) || '';
        const refStyle = `font-size:${Math.round(refScale)}%;${refColorHex ? `color:${refColorHex};` : ''}`;
        const swapped = Boolean(dualSwapOrderCheckbox && dualSwapOrderCheckbox.checked);
        const refSpan = `<span class="preview-dual-romaji" style="${refStyle}">Jimaku sanpuru</span>`;
        const mainText = 'Sample subtitle text 字幕サンプル';
        previewText.innerHTML = swapped ? `${mainText}<br>${refSpan}` : `${refSpan}${mainText}`;
      } else {
        previewText.innerHTML = 'Sample subtitle text 字幕サンプル';
      }
      const activeGradKey = textGradientSelect ? textGradientSelect.value : 'none';
      const activeGradCss = (commonApi && commonApi.TEXT_GRADIENTS && activeGradKey && commonApi.TEXT_GRADIENTS[activeGradKey]) || '';
      if (activeGradCss) {
        previewText.style.backgroundImage = activeGradCss;
        previewText.style.webkitBackgroundClip = 'text';
        previewText.style.backgroundClip = 'text';
        previewText.style.webkitTextFillColor = 'transparent';
        previewText.style.textShadow = 'none';
        previewText.style.webkitTextStroke = '0px transparent';
        previewText.style.filter = 'drop-shadow(0 1px 0 rgba(0,0,0,0.95)) drop-shadow(0 -1px 0 rgba(0,0,0,0.95)) drop-shadow(1px 0 0 rgba(0,0,0,0.95)) drop-shadow(-1px 0 0 rgba(0,0,0,0.95)) drop-shadow(0 2px 4px rgba(0,0,0,0.85))';
      } else {
        previewText.style.backgroundImage = '';
        previewText.style.webkitBackgroundClip = '';
        previewText.style.backgroundClip = '';
        previewText.style.webkitTextFillColor = '';
        previewText.style.filter = '';
        if (themeName === 'invisible' && commonApi) {
          const fx = commonApi.buildInvisibleTextFx(currentInvisibleFx());
          previewText.style.textShadow = fx.textShadow;
          previewText.style.webkitTextStroke = `${fx.strokeWidth} ${fx.strokeColor}`;
          previewText.style.paintOrder = 'stroke fill';
        } else {
          previewText.style.textShadow = '';
          previewText.style.webkitTextStroke = '';
          previewText.style.paintOrder = '';
        }
      }
    }
    refreshInvisibleFxUI();
  }

  function replayPreviewAnimation() {
    if (typeof popupPreview.replayAnimationPreview === 'function') {
      popupPreview.replayAnimationPreview(animationLevelSelect);
    }
  }

  if (replayPreviewAnimBtn) {
    replayPreviewAnimBtn.addEventListener('click', replayPreviewAnimation);
  }
  if (animationLevelSelect) {
    animationLevelSelect.addEventListener('change', replayPreviewAnimation);
  }

  if (previewBgToggle) {
    previewBgToggle.addEventListener('click', () => {
      isPreviewLightBg = !isPreviewLightBg;
      previewBgToggle.textContent = isPreviewLightBg ? '☀️' : '🌙';
      updateThemePreview(subtitleThemeSelect ? subtitleThemeSelect.value : 'default');
    });
  }

  function setColorModeUI(mode) {
    const isGrad = mode === 'gradient';
    if (solidColorRow) solidColorRow.style.display = isGrad ? 'none' : 'flex';
    if (gradientColorRow) gradientColorRow.style.display = isGrad ? 'flex' : 'none';
    if (colorModeSwitch && typeof colorModeSwitch.querySelectorAll === 'function') {
      colorModeSwitch.querySelectorAll('[data-color-mode]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.colorMode === (isGrad ? 'gradient' : 'solid'));
      });
    }
  }

  // Helper: Update color controls (Solid | Gradient mode switcher, swatch, preview)
  function setColorState(color, gradKey) {
    const resolvedGrad = (gradKey !== undefined) ? gradKey : (textGradientSelect ? textGradientSelect.value : 'none');
    if (textGradientSelect) textGradientSelect.value = resolvedGrad || 'none';

    const gradCss = (commonApi && commonApi.TEXT_GRADIENTS && resolvedGrad && resolvedGrad !== 'none' && commonApi.TEXT_GRADIENTS[resolvedGrad]) || '';
    if (gradCss) {
      setColorModeUI('gradient');
      const currentTheme = subtitleThemeSelect ? subtitleThemeSelect.value : 'default';
      updateThemePreview(currentTheme, color || (customColorPicker ? customColorPicker.value : '#ffffff'));
    refreshAllCustomSelects();
      return;
    }

    setColorModeUI('solid');
    if (!color) return;
    if (customColorPicker) customColorPicker.value = color;
    if (colorPreviewDot) {
      colorPreviewDot.style.backgroundImage = '';
      colorPreviewDot.style.backgroundColor = color;
    }

    let matched = false;
    if (fontColorSelect) {
      for (let i = 0; i < fontColorSelect.options.length; i++) {
        if (fontColorSelect.options[i].value.toLowerCase() === color.toLowerCase()) {
          fontColorSelect.selectedIndex = i;
          matched = true;
          break;
        }
      }
      if (!matched) {
        fontColorSelect.value = 'custom';
      }
    }

    const currentTheme = subtitleThemeSelect ? subtitleThemeSelect.value : 'default';
    updateThemePreview(currentTheme, color);
    refreshAllCustomSelects();
  }

  // Helper: Notify active YouTube tab directly for 0ms latency updates
  // Auto-reloads a stale YouTube tab once if its content script was orphaned by an extension reload
  let hasAutoReloadedStaleTab = false;
  function notifyActiveTab(payload, isPreset = false) {
    try {
      chrome.tabs.query({ url: "*://*.youtube.com/*" }, (tabs) => {
        if (tabs && tabs.length > 0) {
          tabs.forEach(tab => {
            if (tab.id) {
              chrome.tabs.sendMessage(tab.id, {
                action: isPreset ? 'applyPreset' : 'updateLiveSettings',
                settings: payload
              }, () => {
                const err = chrome.runtime && chrome.runtime.lastError;
                if (err && tab.active && !hasAutoReloadedStaleTab && err.message && err.message.includes('Receiving end does not exist')) {
                  hasAutoReloadedStaleTab = true;
                  showToast('↻ Refresh YouTube tab to reconnect');
                }
              });
            }
          });
        }
      });
    } catch (e) {}
  }

  // Helper: Populate custom presets in dropdown
  function populateCustomPresetsUI() {
    if (!myPresetsGroup) return;
    myPresetsGroup.innerHTML = '';
    for (const [key, preset] of Object.entries(customPresets)) {
      const option = document.createElement('option');
      option.value = key;
      option.textContent = `${preset.icon || '⭐'} ${preset.name}`;
      myPresetsGroup.appendChild(option);
    }
  }

  // Helper: Update Preset UI Active State
  function updatePresetUI(presetKey) {
    if (presetDropdown) {
      presetDropdown.value = presetKey || 'custom';
    }
    if (deletePresetBtn && renamePresetBtn) {
      if (presetKey && presetKey !== 'custom' && customPresets[presetKey]) {
        deletePresetBtn.style.display = 'inline-flex';
        renamePresetBtn.style.display = 'inline-flex';
      } else {
        deletePresetBtn.style.display = 'none';
        renamePresetBtn.style.display = 'none';
      }
    }
  }

  // Flag user manual changes as 'custom' preset
  function markAsCustomPreset() {
    updatePresetUI('custom');
    chrome.storage.local.set({ activePreset: 'custom' });
    notifyActiveTab({ activePreset: 'custom' });
  }

  // Apply full preset batch in 1 single payload
  function applyPreset(presetKey) {
    let preset = (PRESETS && PRESETS[presetKey]) ? PRESETS[presetKey] : null;
    if (!preset && customPresets && customPresets[presetKey]) {
      preset = customPresets[presetKey];
    }
    if (!preset) return;
    
    // Copy settings so we can safely remove fontSize
    const s = Object.assign({}, preset.settings);
    
    // User requested font size to be preserved across theme/preset changes
    delete s.fontSize;

    // 1. Update UI controls simultaneously without triggering manual change hooks
    if (bgOpacitySlider) { bgOpacitySlider.value = s.bgOpacity; updateRangeFill(bgOpacitySlider); }
    if (bgOpacityInput) bgOpacityInput.value = s.bgOpacity;

    if (bgBlurSlider) { bgBlurSlider.value = s.bgBlur; updateRangeFill(bgBlurSlider); }
    if (bgBlurInput) bgBlurInput.value = s.bgBlur;

    if (subtitleThemeSelect) subtitleThemeSelect.value = s.subtitleTheme;
    setColorState(s.fontColor, s.textGradient || 'none');

    if (enableSubtitleCheckbox) enableSubtitleCheckbox.checked = s.isSubtitleOverlayEnabled;
    if (useNativeTranslationCheckbox && s.useNativeTranslation !== undefined) {
      useNativeTranslationCheckbox.checked = s.useNativeTranslation === true;
    }

    const translateModeEl = document.getElementById('translate-mode');
    if (translateModeEl && s.translateMode !== undefined) translateModeEl.value = s.translateMode;
    if (dualTopTrackSelect && s.dualTopTrack !== undefined) dualTopTrackSelect.value = s.dualTopTrack;
    if (dualSwapOrderCheckbox && s.dualSwapOrder !== undefined) dualSwapOrderCheckbox.checked = s.dualSwapOrder === true;
    if (dualBlurTranslationCheckbox && s.dualBlurTranslation !== undefined) dualBlurTranslationCheckbox.checked = s.dualBlurTranslation === true;
    if (dualRefScaleSlider && s.dualRefScale !== undefined) {
      dualRefScaleSlider.value = s.dualRefScale;
      updateRangeFill(dualRefScaleSlider);
      if (dualRefScaleVal) dualRefScaleVal.textContent = `${s.dualRefScale}%`;
    }
    if (dualRefColorSelect && s.dualRefColor !== undefined) dualRefColorSelect.value = s.dualRefColor;
    refreshDualOptionsUI();
    if (animationLevelSelect && s.animationLevel !== undefined) animationLevelSelect.value = s.animationLevel;
    if (fontFamilySelect && s.fontFamily !== undefined) fontFamilySelect.value = s.fontFamily;
    if (customFontNameInput) {
      customFontNameInput.value = s.customFontName || '';
      customFontNameInput.style.display = (fontFamilySelect && fontFamilySelect.value === 'custom') ? 'block' : 'none';
    }
    if (fontWeightSlider && s.fontWeight !== undefined) { fontWeightSlider.value = s.fontWeight; updateRangeFill(fontWeightSlider); }
    if (fontWeightVal && s.fontWeight !== undefined) fontWeightVal.textContent = String(s.fontWeight);
    if (letterSpacingSlider && s.letterSpacing !== undefined) { letterSpacingSlider.value = s.letterSpacing; updateRangeFill(letterSpacingSlider); }
    if (letterSpacingVal && s.letterSpacing !== undefined) letterSpacingVal.textContent = `${s.letterSpacing}px`;
    if (textGradientSelect && s.textGradient !== undefined) textGradientSelect.value = s.textGradient;
    if (speakerColorEnabledCheckbox && s.speakerColorEnabled !== undefined) speakerColorEnabledCheckbox.checked = s.speakerColorEnabled !== false;
    if (s.subtitleAlign !== undefined) setSubtitleAlignUI(s.subtitleAlign);
    if (subtitleMaxWidthSlider && s.subtitleMaxWidth !== undefined) {
      subtitleMaxWidthSlider.value = s.subtitleMaxWidth;
      updateRangeFill(subtitleMaxWidthSlider);
      if (subtitleMaxWidthVal) subtitleMaxWidthVal.textContent = `${s.subtitleMaxWidth}%`;
    }
    if (subtitleRadiusSelect && s.subtitleRadius !== undefined) subtitleRadiusSelect.value = s.subtitleRadius;
    if (subtitleTextureSelect && s.subtitleTexture !== undefined) subtitleTextureSelect.value = s.subtitleTexture;
    if (minHoldTimeSelect && s.minHoldTime !== undefined) minHoldTimeSelect.value = s.minHoldTime;
    if (translationQualitySelect && s.translationQuality !== undefined) translationQualitySelect.value = s.translationQuality;
    if (subtitleDelayMsSelect && s.subtitleDelayMs !== undefined) subtitleDelayMsSelect.value = String(s.subtitleDelayMs);
    refreshAllCustomSelects();

    // Presets saved from the Invisible theme carry their Outline & Shadow; built-in presets keep the user's current FX
    Object.assign(invisibleFx, pickInvisibleFx(s));

    updateThemePreview(s.subtitleTheme, s.fontColor);
    updatePresetUI(presetKey);

    // 2. Atomically save entire preset payload to storage
    const batchPayload = Object.assign({}, s, { activePreset: presetKey });
    chrome.storage.local.set(batchPayload, () => {
      // 3. Atomically notify tab in 1 message
      notifyActiveTab(batchPayload, true);
    });
  }

  function normalizeUiAccent(accent) {
    return typeof popupCore.normalizeUiAccent === 'function' ? popupCore.normalizeUiAccent(accent) : (accent || 'red');
  }

  function applyUiAccent(accent) {
    const validAccent = normalizeUiAccent(accent);
    if (typeof document !== 'undefined' && document.documentElement) {
      if (document.documentElement.dataset) {
        document.documentElement.dataset.accent = validAccent;
      } else if (typeof document.documentElement.setAttribute === 'function') {
        document.documentElement.setAttribute('data-accent', validAccent);
      }
    }
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('itl_ui_accent', validAccent);
      }
    } catch (e) {}
    if (uiAccentSelect && uiAccentSelect.value !== validAccent) {
      uiAccentSelect.value = validAccent;
    }
    if (uiAccentSwatches && typeof uiAccentSwatches.querySelectorAll === 'function') {
      uiAccentSwatches.querySelectorAll('.accent-swatch').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.accentVal === validAccent);
      });
    }
    if (typeof refreshAllCustomSelects === 'function') {
      refreshAllCustomSelects();
    }
    return validAccent;
  }

  function setSubtitleAlignUI(align) {
    currentSubtitleAlign = (align === 'left' || align === 'right') ? align : 'center';
    if (subtitleAlignGroup && typeof subtitleAlignGroup.querySelectorAll === 'function') {
      subtitleAlignGroup.querySelectorAll('.seg-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.alignVal === currentSubtitleAlign);
      });
    }
  }

  // Helper: Sync all popup UI controls from a settings object
  function syncPopupControls(items) {
    const activeUiLang = items.uiLang || 'en';
    applyUiLanguage(activeUiLang);
    if (uiLangSelect) uiLangSelect.value = activeUiLang;

    applyUiAccent(items.uiAccent || 'red');

    if (fontSizeSlider) { fontSizeSlider.value = items.fontSize; updateRangeFill(fontSizeSlider); }
    if (fontSizeInput) fontSizeInput.value = items.fontSize;

    if (bgOpacitySlider) { bgOpacitySlider.value = items.bgOpacity; updateRangeFill(bgOpacitySlider); }
    if (bgOpacityInput) bgOpacityInput.value = items.bgOpacity;

    if (bgBlurSlider) { bgBlurSlider.value = items.bgBlur; updateRangeFill(bgBlurSlider); }
    if (bgBlurInput) bgBlurInput.value = items.bgBlur;

    if (subtitleThemeSelect) subtitleThemeSelect.value = items.subtitleTheme;
    if (animationLevelSelect) animationLevelSelect.value = items.animationLevel || 'full';
    if (fontFamilySelect) fontFamilySelect.value = items.fontFamily || 'default';
    if (customFontNameInput) {
      customFontNameInput.value = items.customFontName || '';
      customFontNameInput.style.display = (items.fontFamily === 'custom') ? 'block' : 'none';
    }
    if (fontWeightSlider) { fontWeightSlider.value = items.fontWeight || 600; updateRangeFill(fontWeightSlider); }
    if (fontWeightVal) fontWeightVal.textContent = String(items.fontWeight || 600);
    if (letterSpacingSlider) { letterSpacingSlider.value = items.letterSpacing || 0; updateRangeFill(letterSpacingSlider); }
    if (letterSpacingVal) letterSpacingVal.textContent = `${items.letterSpacing || 0}px`;
    if (textGradientSelect) textGradientSelect.value = items.textGradient || 'none';
    if (speakerColorEnabledCheckbox) speakerColorEnabledCheckbox.checked = items.speakerColorEnabled !== false;
    setSubtitleAlignUI(items.subtitleAlign || 'center');
    const maxW = items.subtitleMaxWidth !== undefined ? items.subtitleMaxWidth : 80;
    if (subtitleMaxWidthSlider) { subtitleMaxWidthSlider.value = maxW; updateRangeFill(subtitleMaxWidthSlider); }
    if (subtitleMaxWidthVal) subtitleMaxWidthVal.textContent = `${maxW}%`;
    if (subtitleRadiusSelect) subtitleRadiusSelect.value = items.subtitleRadius || 'theme';
    if (subtitleTextureSelect) subtitleTextureSelect.value = items.subtitleTexture || 'none';
    if (minHoldTimeSelect) minHoldTimeSelect.value = items.minHoldTime || 'off';
    if (translationQualitySelect) translationQualitySelect.value = items.translationQuality || 'balanced';
    if (subtitleDelayMsSelect) subtitleDelayMsSelect.value = String(items.subtitleDelayMs || '0');
    const targetLangEl = document.getElementById('target-lang');
    if (targetLangEl) {
      targetLangEl.value = (items.useNativeTranslation === true)
        ? 'match-yt'
        : (items.targetLang || 'id');
    }
    const translateModeEl = document.getElementById('translate-mode');
    if (translateModeEl) translateModeEl.value = items.translateMode || 'default';
    if (dualTopTrackSelect) dualTopTrackSelect.value = items.dualTopTrack || 'auto';
    if (dualSwapOrderCheckbox) dualSwapOrderCheckbox.checked = items.dualSwapOrder === true;
    if (dualBlurTranslationCheckbox) dualBlurTranslationCheckbox.checked = items.dualBlurTranslation === true;
    const refScale = items.dualRefScale !== undefined ? items.dualRefScale : 82;
    if (dualRefScaleSlider) { dualRefScaleSlider.value = refScale; updateRangeFill(dualRefScaleSlider); }
    if (dualRefScaleVal) dualRefScaleVal.textContent = `${refScale}%`;
    if (dualRefColorSelect) dualRefColorSelect.value = items.dualRefColor || 'auto';
    if (glossaryEnabledCheckbox) glossaryEnabledCheckbox.checked = items.glossaryEnabled !== false;
    customGlossaryList = Array.isArray(items.customGlossary) ? items.customGlossary.slice() : [];
    channelProfilesMap = (items.channelProfiles && typeof items.channelProfiles === 'object') ? Object.assign({}, items.channelProfiles) : {};
    disabledChannelsList = Array.isArray(items.disabledChannels) ? items.disabledChannels.slice() : [];
    syncGlossaryPackVars(items);
    renderGlossaryDrawer();
    renderChannelProfileUI();
    refreshDualOptionsUI();
    setColorState(items.fontColor, items.textGradient || 'none');

    const subEnabled = items.isSubtitleOverlayEnabled !== false;
    if (enableSubtitleCheckbox) enableSubtitleCheckbox.checked = subEnabled;
    updatePausedBannerUI(subEnabled);
    if (useNativeTranslationCheckbox) useNativeTranslationCheckbox.checked = items.useNativeTranslation === true;
    if (showHistoryCheckbox) showHistoryCheckbox.checked = items.showHistory === true;
    if (showHoverToolbarCheckbox) showHoverToolbarCheckbox.checked = items.showHoverToolbar !== false;
    if (isFreeFloatingCheckbox) isFreeFloatingCheckbox.checked = items.isFreeFloating === true;
    if (ambientGlowEnabledCheckbox) ambientGlowEnabledCheckbox.checked = items.ambientGlowEnabled === true;
    if (wordGlowEnabledCheckbox) wordGlowEnabledCheckbox.checked = items.wordGlowEnabled !== false;
    if (autoEmojiEnabledCheckbox) autoEmojiEnabledCheckbox.checked = items.autoEmojiEnabled === true;
    if (typewriterEffectCheckbox) typewriterEffectCheckbox.checked = items.typewriterEffect === true;
    if (emotionDetectionCheckbox) emotionDetectionCheckbox.checked = items.emotionDetection === true;
    if (mangaSfxEnabledCheckbox) mangaSfxEnabledCheckbox.checked = items.mangaSfxEnabled === true;

    invisibleFx = pickInvisibleFx(items);
    updateThemePreview(items.subtitleTheme, items.fontColor, items.bgOpacity, items.bgBlur);
    updatePresetUI(items.activePreset);
    refreshAllCustomSelects();
  }

  // Load initial settings
  chrome.storage.local.get(window.ImmerseTL_Common.DEFAULT_SETTINGS, (items) => {
    customPresets = items.customPresets || {};
    populateCustomPresetsUI();
    syncPopupControls(items);
  });

  // Attach event listeners for preset logic
  if (presetDropdown) {
    presetDropdown.addEventListener('change', (e) => {
      const presetKey = e.target.value;
      if (presetKey !== 'custom') {
        applyPreset(presetKey);
      }
    });
  }

  if (emotionDetectionCheckbox) {
    emotionDetectionCheckbox.addEventListener('change', (e) => {
      const checked = e.target.checked;
      chrome.storage.local.set({ emotionDetection: checked });
      notifyActiveTab({ emotionDetection: checked });
    });
  }

  if (mangaSfxEnabledCheckbox) {
    mangaSfxEnabledCheckbox.addEventListener('change', (e) => {
      const checked = e.target.checked;
      chrome.storage.local.set({ mangaSfxEnabled: checked });
      notifyActiveTab({ mangaSfxEnabled: checked });
    });
  }

  // --- TAB SWITCHING LOGIC ---
  const modalOverlay = document.getElementById('customModalOverlay');
  const modalMessage = document.getElementById('modalMessage');
  const modalInput = document.getElementById('modalInput');
  const modalBtnCancel = document.getElementById('modalBtnCancel');
  const modalBtnConfirm = document.getElementById('modalBtnConfirm');
  
  function showCustomModal(options, callback) {
    modalMessage.textContent = options.message;
    
    if (options.type === 'prompt') {
      modalInput.style.display = 'block';
      modalInput.value = options.defaultValue || '';
      modalInput.placeholder = tr('placeholderInput') || 'Type here...';
    } else {
      modalInput.style.display = 'none';
      modalInput.value = '';
    }
    
    modalOverlay.classList.add('show');
    if (options.type === 'prompt') {
      modalInput.focus();
    }
    
    // Cleanup listeners
    const cleanup = () => {
      modalOverlay.classList.remove('show');
      modalBtnConfirm.removeEventListener('click', onConfirm);
      modalBtnCancel.removeEventListener('click', onCancel);
      if (typeof document.removeEventListener === 'function') {
        document.removeEventListener('keydown', onKeyDown);
      }
    };
    
    const onConfirm = () => {
      cleanup();
      if (options.type === 'prompt') {
        callback(modalInput.value);
      } else {
        callback(true);
      }
    };
    
    const onCancel = () => {
      cleanup();
      if (options.type === 'prompt') {
        callback(null);
      } else {
        callback(false);
      }
    };

    const onKeyDown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        onConfirm();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    
    modalBtnConfirm.addEventListener('click', onConfirm);
    modalBtnCancel.addEventListener('click', onCancel);
    document.addEventListener('keydown', onKeyDown);
  }

  if (savePresetBtn) {
    savePresetBtn.addEventListener('click', () => {
      showCustomModal({
        type: 'prompt',
        message: tr('promptPresetName') || 'Enter a name for the new preset:'
      }, (name) => {
        if (!name || !name.trim()) return;
        
        const key = 'custom_' + Date.now();
        const randomIcon = PRESET_ICONS[Math.floor(Math.random() * PRESET_ICONS.length)];
        const newPreset = {
          key: key,
          name: name.trim(),
          icon: randomIcon,
          settings: {
            subtitleTheme: subtitleThemeSelect.value,
            fontColor: fontColorSelect.value === 'custom' ? customColorPicker.value : fontColorSelect.value,
            bgOpacity: parseInt(bgOpacitySlider.value, 10),
            bgBlur: parseInt(bgBlurSlider.value, 10),
            translateMode: translateModeSelect ? translateModeSelect.value : 'default',
            dualTopTrack: dualTopTrackSelect ? dualTopTrackSelect.value : 'auto',
            dualSwapOrder: dualSwapOrderCheckbox ? dualSwapOrderCheckbox.checked : false,
            dualBlurTranslation: dualBlurTranslationCheckbox ? dualBlurTranslationCheckbox.checked : false,
            dualRefScale: dualRefScaleSlider ? parseInt(dualRefScaleSlider.value, 10) : 82,
            dualRefColor: dualRefColorSelect ? dualRefColorSelect.value : 'auto',
            animationLevel: animationLevelSelect ? animationLevelSelect.value : 'full',
            fontFamily: fontFamilySelect ? fontFamilySelect.value : 'default',
            customFontName: customFontNameInput ? customFontNameInput.value.trim() : '',
            fontWeight: fontWeightSlider ? parseInt(fontWeightSlider.value, 10) : 600,
            letterSpacing: letterSpacingSlider ? parseInt(letterSpacingSlider.value, 10) : 0,
            textGradient: textGradientSelect ? textGradientSelect.value : 'none',
            speakerColorEnabled: speakerColorEnabledCheckbox ? speakerColorEnabledCheckbox.checked : true,
            subtitleAlign: currentSubtitleAlign,
            subtitleMaxWidth: subtitleMaxWidthSlider ? parseInt(subtitleMaxWidthSlider.value, 10) : 80,
            subtitleRadius: subtitleRadiusSelect ? subtitleRadiusSelect.value : 'theme',
            subtitleTexture: subtitleTextureSelect ? subtitleTextureSelect.value : 'none',
      minHoldTime: minHoldTimeSelect ? minHoldTimeSelect.value : 'off',
      translationQuality: translationQualitySelect ? translationQualitySelect.value : 'balanced',
      subtitleDelayMs: subtitleDelayMsSelect ? subtitleDelayMsSelect.value : '0',
            isSubtitleOverlayEnabled: enableSubtitleCheckbox.checked
          }
        };
        if (subtitleThemeSelect.value === 'invisible') {
          Object.assign(newPreset.settings, pickInvisibleFx(currentInvisibleFx()));
        }
        
        customPresets[key] = newPreset;
        chrome.storage.local.set({ customPresets: customPresets }, () => {
          populateCustomPresetsUI();
          applyPreset(key);
        });
      });
    });
  }

  if (sharePresetBtn) {
    sharePresetBtn.addEventListener('click', () => {
      if (!commonApi || typeof commonApi.encodeShareCode !== 'function') return;
      const presetKey = presetDropdown ? presetDropdown.value : 'custom';
      const existing = customPresets[presetKey] || (PRESETS && PRESETS[presetKey]);
      const payload = existing
        ? { name: existing.name || presetKey, icon: existing.icon || '✨', settings: existing.settings || {} }
        : {
            name: 'Shared Style',
            icon: '✨',
            settings: {
              subtitleTheme: subtitleThemeSelect ? subtitleThemeSelect.value : 'default',
              fontColor: (fontColorSelect && fontColorSelect.value === 'custom' && customColorPicker) ? customColorPicker.value : (fontColorSelect ? fontColorSelect.value : '#ffffff'),
              bgOpacity: bgOpacitySlider ? parseInt(bgOpacitySlider.value, 10) : 60,
              bgBlur: bgBlurSlider ? parseInt(bgBlurSlider.value, 10) : 8,
              translateMode: translateModeSelect ? translateModeSelect.value : 'default',
              dualTopTrack: dualTopTrackSelect ? dualTopTrackSelect.value : 'auto',
              dualSwapOrder: dualSwapOrderCheckbox ? dualSwapOrderCheckbox.checked : false,
              dualBlurTranslation: dualBlurTranslationCheckbox ? dualBlurTranslationCheckbox.checked : false,
              dualRefScale: dualRefScaleSlider ? parseInt(dualRefScaleSlider.value, 10) : 82,
              dualRefColor: dualRefColorSelect ? dualRefColorSelect.value : 'auto',
              animationLevel: animationLevelSelect ? animationLevelSelect.value : 'full',
              fontFamily: fontFamilySelect ? fontFamilySelect.value : 'default',
              customFontName: customFontNameInput ? customFontNameInput.value.trim() : '',
              fontWeight: fontWeightSlider ? parseInt(fontWeightSlider.value, 10) : 600,
              letterSpacing: letterSpacingSlider ? parseInt(letterSpacingSlider.value, 10) : 0,
              textGradient: textGradientSelect ? textGradientSelect.value : 'none',
              speakerColorEnabled: speakerColorEnabledCheckbox ? speakerColorEnabledCheckbox.checked : true,
              subtitleAlign: currentSubtitleAlign,
              subtitleMaxWidth: subtitleMaxWidthSlider ? parseInt(subtitleMaxWidthSlider.value, 10) : 80,
              subtitleRadius: subtitleRadiusSelect ? subtitleRadiusSelect.value : 'theme',
              subtitleTexture: subtitleTextureSelect ? subtitleTextureSelect.value : 'none'
            }
          };
      const code = commonApi.encodeShareCode('preset', payload);
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(code).catch(() => {});
      }
      showToast('✓ ' + (tr('msgCodeCopied') || 'Share code copied!'));
    });
  }

  if (importShareCodeBtn) {
    importShareCodeBtn.addEventListener('click', () => {
      showCustomModal({
        type: 'prompt',
        message: tr('promptImportCode') || 'Paste an ImmerseTL Share Code (ITL2-P:... or ITL2-G:...):'
      }, (rawCode) => {
        if (!rawCode || !rawCode.trim() || !commonApi || typeof commonApi.decodeShareCode !== 'function') return;
        const decoded = commonApi.decodeShareCode(rawCode);
        if (!decoded.ok) {
          showCustomModal({ type: 'alert', message: tr('msgCodeInvalid') || 'Invalid ImmerseTL share code.' }, () => {});
          return;
        }
        if (decoded.kind === 'preset') {
          const key = 'custom_' + Date.now();
          customPresets[key] = { key, name: decoded.name, icon: decoded.icon, settings: decoded.settings };
          chrome.storage.local.set({ customPresets }, () => {
            populateCustomPresetsUI();
            applyPreset(key);
            showToast('✓ ' + (tr('msgPresetCodeImported') || 'Preset imported & applied!'));
          });
        } else if (decoded.kind === 'glossary') {
          customGlossaryList = (typeof commonApi.mergeGlossaryEntries === 'function')
            ? commonApi.mergeGlossaryEntries(customGlossaryList, decoded.entries)
            : decoded.entries;
          saveGlossaryList();
          showToast('✓ ' + (tr('msgGlossaryCodeImported') || 'Glossary merged from code!'));
        }
      });
    });
  }

  if (glossaryShareBtn) {
    glossaryShareBtn.addEventListener('click', () => {
      if (!commonApi || typeof commonApi.encodeShareCode !== 'function') return;
      const code = commonApi.encodeShareCode('glossary', customGlossaryList);
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(code).catch(() => {});
      }
      showToast('✓ ' + (tr('msgCodeCopied') || 'Share code copied!'));
    });
  }

  if (renamePresetBtn) {
    renamePresetBtn.addEventListener('click', () => {
      const key = presetDropdown.value;
      if (key && customPresets[key]) {
        showCustomModal({
          type: 'prompt',
          message: tr('promptRenamePreset') || 'Rename this preset:',
          defaultValue: customPresets[key].name
        }, (newName) => {
          if (newName && newName.trim()) {
            customPresets[key].name = newName.trim();
            chrome.storage.local.set({ customPresets: customPresets }, () => {
              populateCustomPresetsUI();
              updatePresetUI(key);
            });
          }
        });
      }
    });
  }

  if (deletePresetBtn) {
    deletePresetBtn.addEventListener('click', () => {
      const key = presetDropdown.value;
      if (key && customPresets[key]) {
        showCustomModal({
          type: 'confirm',
          message: tr('confirmDeletePreset', { name: customPresets[key].name }) || `Delete preset "${customPresets[key].name}"?`
        }, (confirmed) => {
          if (confirmed) {
            delete customPresets[key];
            chrome.storage.local.set({ customPresets: customPresets }, () => {
              populateCustomPresetsUI();
              markAsCustomPreset();
            });
          }
        });
      }
    });
  }

  // --- BIDIRECTIONAL CONTROLS SYNC ---

  // Helper function to bind slider + number input
  function bindNumericControl(slider, input, min, max, storageKey) {
    if (!slider || !input) return;

    // Slider -> Input
    slider.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      input.value = val;
      updateRangeFill(slider);
      markAsCustomPreset();
      if (storageKey === 'bgOpacity' || storageKey === 'bgBlur') {
        updateThemePreview(subtitleThemeSelect ? subtitleThemeSelect.value : 'default');
      }
      chrome.storage.local.set({ [storageKey]: val });
      notifyActiveTab({ [storageKey]: val });
    });

    // Input -> Slider
    const handleInputChange = (e) => {
      let val = parseInt(e.target.value, 10);
      if (isNaN(val)) return;
      if (val < min) val = min;
      if (val > max) val = max;
      
      slider.value = val;
      updateRangeFill(slider);
      markAsCustomPreset();
      if (storageKey === 'bgOpacity' || storageKey === 'bgBlur') {
        updateThemePreview(subtitleThemeSelect ? subtitleThemeSelect.value : 'default');
      }
      chrome.storage.local.set({ [storageKey]: val });
      notifyActiveTab({ [storageKey]: val });
    };

    input.addEventListener('input', handleInputChange);
    input.addEventListener('change', (e) => {
      let val = parseInt(e.target.value, 10);
      if (isNaN(val) || val < min) val = min;
      if (val > max) val = max;
      input.value = val;
      slider.value = val;
      updateRangeFill(slider);
      markAsCustomPreset();
      if (storageKey === 'bgOpacity' || storageKey === 'bgBlur') {
        updateThemePreview(subtitleThemeSelect ? subtitleThemeSelect.value : 'default');
      }
      chrome.storage.local.set({ [storageKey]: val });
      notifyActiveTab({ [storageKey]: val });
    });
  }

  const LIMITS = (typeof window !== 'undefined' && window.ImmerseTL_Common && window.ImmerseTL_Common.SETTINGS_LIMITS)
    ? window.ImmerseTL_Common.SETTINGS_LIMITS
    : { fontSize: { min: 10, max: 72 }, bgOpacity: { min: 0, max: 100 }, bgBlur: { min: 0, max: 50 } };

  // Bind Font Size (10px - 72px)
  bindNumericControl(fontSizeSlider, fontSizeInput, LIMITS.fontSize.min, LIMITS.fontSize.max, 'fontSize');

  // Bind Opacity (0% - 100%)
  bindNumericControl(bgOpacitySlider, bgOpacityInput, LIMITS.bgOpacity.min, LIMITS.bgOpacity.max, 'bgOpacity');

  // Bind Blur (0px - 50px)
  bindNumericControl(bgBlurSlider, bgBlurInput, LIMITS.bgBlur.min, LIMITS.bgBlur.max, 'bgBlur');

  // --- COLOR CONTROLS ---

  // Dropdown select change
  if (fontColorSelect) {
    fontColorSelect.addEventListener('change', (e) => {
      let color = e.target.value;
      if (color && color.startsWith('gradient:')) {
        const gradKey = color.slice('gradient:'.length);
        setColorState(null, gradKey);
        markAsCustomPreset();
        chrome.storage.local.set({ textGradient: gradKey });
        notifyActiveTab({ textGradient: gradKey });
      } else if (color === 'custom') {
        if (customColorPicker) {
          customColorPicker.click();
          color = customColorPicker.value;
        }
      } else {
        setColorState(color, 'none');
        markAsCustomPreset();
        chrome.storage.local.set({ fontColor: color, textGradient: 'none' });
        notifyActiveTab({ fontColor: color, textGradient: 'none' });
      }
    });
  }

  // Custom Color Picker input / change
  if (customColorPicker) {
    const handleCustomColor = (e) => {
      const color = e.target.value;
      setColorState(color, 'none');
      markAsCustomPreset();
      chrome.storage.local.set({ fontColor: color, textGradient: 'none' });
      notifyActiveTab({ fontColor: color, textGradient: 'none' });
    };
    customColorPicker.addEventListener('input', handleCustomColor);
    customColorPicker.addEventListener('change', handleCustomColor);
  }

  // --- THEME SELECT ---
  if (subtitleThemeSelect) {
    subtitleThemeSelect.addEventListener('change', (e) => {
      const theme = e.target.value;
      markAsCustomPreset();
      chrome.storage.local.set({ subtitleTheme: theme });
      updateThemePreview(theme, customColorPicker ? customColorPicker.value : '#ffffff');
      notifyActiveTab({ subtitleTheme: theme });
    });
  }



  // --- TOGGLES & MODES ---
  if (useNativeTranslationCheckbox) {
    useNativeTranslationCheckbox.addEventListener('change', (e) => {
      const checked = e.target.checked;
      const payload = { useNativeTranslation: checked };
      // Raw bypass mode has no Romaji/API translation, so sync Display Mode back to single-line default
      if (checked && translateModeSelect && translateModeSelect.value === 'dual') {
        translateModeSelect.value = 'default';
        payload.translateMode = 'default';
        refreshDualOptionsUI();
      }
      if (targetLangSelect) {
        if (checked) {
          targetLangSelect.value = 'match-yt';
    refreshAllCustomSelects();
        } else {
          chrome.storage.local.get({ targetLang: 'id' }, (res) => {
            targetLangSelect.value = (res && res.targetLang) ? res.targetLang : 'id';
    refreshAllCustomSelects();
          });
        }
      }
      chrome.storage.local.set(payload);
      notifyActiveTab(payload);
    });
  }

  if (enableSubtitleCheckbox) {
    enableSubtitleCheckbox.addEventListener('change', (e) => {
      const checked = e.target.checked;
      updatePausedBannerUI(checked);
      chrome.storage.local.set({ isSubtitleOverlayEnabled: checked });
      notifyActiveTab({ isSubtitleOverlayEnabled: checked });
    });
  }

  if (showHistoryCheckbox) {
    showHistoryCheckbox.addEventListener('change', (e) => {
      const checked = e.target.checked;
      chrome.storage.local.set({ showHistory: checked });
      notifyActiveTab({ showHistory: checked });
    });
  }

  if (showHoverToolbarCheckbox) {
    showHoverToolbarCheckbox.addEventListener('change', (e) => {
      const checked = e.target.checked;
      chrome.storage.local.set({ showHoverToolbar: checked });
      notifyActiveTab({ showHoverToolbar: checked });
    });
  }

  if (isFreeFloatingCheckbox) {
    isFreeFloatingCheckbox.addEventListener('change', (e) => {
      const checked = e.target.checked;
      chrome.storage.local.set({ isFreeFloating: checked });
      notifyActiveTab({ isFreeFloating: checked });
    });
  }

  if (ambientGlowEnabledCheckbox) {
    ambientGlowEnabledCheckbox.addEventListener('change', (e) => {
      const checked = e.target.checked;
      chrome.storage.local.set({ ambientGlowEnabled: checked });
      notifyActiveTab({ ambientGlowEnabled: checked });
    });
  }

  if (wordGlowEnabledCheckbox) {
    wordGlowEnabledCheckbox.addEventListener('change', (e) => {
      const checked = e.target.checked;
      chrome.storage.local.set({ wordGlowEnabled: checked });
      notifyActiveTab({ wordGlowEnabled: checked });
    });
  }

  if (autoEmojiEnabledCheckbox) {
    autoEmojiEnabledCheckbox.addEventListener('change', (e) => {
      const checked = e.target.checked;
      chrome.storage.local.set({ autoEmojiEnabled: checked });
      notifyActiveTab({ autoEmojiEnabled: checked });
    });
  }

  if (typewriterEffectCheckbox) {
    typewriterEffectCheckbox.addEventListener('change', (e) => {
      const checked = e.target.checked;
      chrome.storage.local.set({ typewriterEffect: checked });
      notifyActiveTab({ typewriterEffect: checked });
    });
  }

  // --- GLOBAL TRANSLATION & UI LANGUAGE SETTINGS ---
  if (uiLangSelect) {
    uiLangSelect.addEventListener('change', (e) => {
      const nextUiLang = e.target.value;
      applyUiLanguage(nextUiLang);
      chrome.storage.local.set({ uiLang: nextUiLang });
      notifyActiveTab({ uiLang: nextUiLang });
    });
  }

  if (uiAccentSelect) {
    uiAccentSelect.addEventListener('change', (e) => {
      const nextAccent = applyUiAccent(e.target.value);
      chrome.storage.local.set({ uiAccent: nextAccent });
    });
  }

  if (uiAccentSwatches) {
    uiAccentSwatches.addEventListener('click', (e) => {
      const btn = e.target && typeof e.target.closest === 'function' ? e.target.closest('.accent-swatch[data-accent-val]') : null;
      if (!btn) return;
      const nextAccent = applyUiAccent(btn.dataset.accentVal);
      chrome.storage.local.set({ uiAccent: nextAccent });
    });
  }

  if (targetLangSelect) {
    targetLangSelect.addEventListener('change', (e) => {
      const val = e.target.value;
      if (val === 'match-yt') {
        const payload = { useNativeTranslation: true, translateMode: 'default' };
        if (useNativeTranslationCheckbox) useNativeTranslationCheckbox.checked = true;
        if (translateModeSelect) translateModeSelect.value = 'default';
        refreshDualOptionsUI();
    refreshAllCustomSelects();
        chrome.storage.local.set(payload);
        notifyActiveTab(payload);
      } else {
        // Selecting a target translation language automatically ensures Bypass Google is OFF
        const payload = { targetLang: val, useNativeTranslation: false };
        if (useNativeTranslationCheckbox) useNativeTranslationCheckbox.checked = false;
        chrome.storage.local.set(payload);
        notifyActiveTab(payload);
      }
    });
  }

  if (translateModeSelect) {
    translateModeSelect.addEventListener('change', (e) => {
      const mode = e.target.value;
      const payload = { translateMode: mode };
      // Selecting Dual (Romaji + Translation) automatically disables Bypass Google in 1 click
      // and restores Target Language from 'match-yt' back to the stored real language.
      if (mode === 'dual') {
        payload.useNativeTranslation = false;
        if (useNativeTranslationCheckbox) useNativeTranslationCheckbox.checked = false;
        if (targetLangSelect && targetLangSelect.value === 'match-yt') {
          chrome.storage.local.get({ targetLang: 'id' }, (res) => {
            const realLang = (res && res.targetLang && res.targetLang !== 'match-yt') ? res.targetLang : 'id';
            targetLangSelect.value = realLang;
            payload.targetLang = realLang;
            refreshDualOptionsUI();
    refreshAllCustomSelects();
            chrome.storage.local.set(payload);
            notifyActiveTab(payload);
          });
          return;
        }
      }
      refreshDualOptionsUI();
      chrome.storage.local.set(payload);
      notifyActiveTab(payload);
    });
  }

  if (dualTopTrackSelect) {
    dualTopTrackSelect.addEventListener('change', (e) => {
      const val = e.target.value;
      markAsCustomPreset();
      chrome.storage.local.set({ dualTopTrack: val });
      notifyActiveTab({ dualTopTrack: val });
    });
  }

  if (dualSwapOrderCheckbox) {
    dualSwapOrderCheckbox.addEventListener('change', (e) => {
      const checked = e.target.checked;
      markAsCustomPreset();
      chrome.storage.local.set({ dualSwapOrder: checked });
      notifyActiveTab({ dualSwapOrder: checked });
    });
  }

  if (dualBlurTranslationCheckbox) {
    dualBlurTranslationCheckbox.addEventListener('change', (e) => {
      const checked = e.target.checked;
      markAsCustomPreset();
      chrome.storage.local.set({ dualBlurTranslation: checked });
      notifyActiveTab({ dualBlurTranslation: checked });
    });
  }

  if (dualRefScaleSlider) {
    dualRefScaleSlider.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      updateRangeFill(dualRefScaleSlider);
      if (dualRefScaleVal) dualRefScaleVal.textContent = `${val}%`;
      updateThemePreview(subtitleThemeSelect ? subtitleThemeSelect.value : 'default');
      markAsCustomPreset();
      chrome.storage.local.set({ dualRefScale: val });
      notifyActiveTab({ dualRefScale: val });
    });
  }

  if (dualRefColorSelect) {
    dualRefColorSelect.addEventListener('change', (e) => {
      const val = e.target.value;
      updateThemePreview(subtitleThemeSelect ? subtitleThemeSelect.value : 'default');
      markAsCustomPreset();
      chrome.storage.local.set({ dualRefColor: val });
      notifyActiveTab({ dualRefColor: val });
    });
  }

  // --- CUSTOM GLOSSARY DRAWER ---
  function renderGlossaryDrawer() {
    if (glossaryCountBadge) glossaryCountBadge.textContent = String(customGlossaryList.length);
    if (!glossaryListEl) return;
    glossaryListEl.innerHTML = '';

    const q = glossarySearchInput ? (glossarySearchInput.value || '').trim().toLowerCase() : '';
    const filtered = q
      ? customGlossaryList.filter((it) => it.source.toLowerCase().includes(q) || it.target.toLowerCase().includes(q))
      : customGlossaryList;

    const customSet = new Set(customGlossaryList.map((it) => it.source.toLowerCase()));
    const builtinList = (commonApi && typeof commonApi.getMergedGlossaryEntries === 'function')
      ? commonApi.getMergedGlossaryEntries([], {
          includeWuwa: wuwaGlossaryEnabled,
          includeGenshin: genshinGlossaryEnabled,
          includeHsr: hsrGlossaryEnabled,
          includeZzz: zzzGlossaryEnabled,
          includeArknights: arknightsGlossaryEnabled
        })
      : ((commonApi && Array.isArray(commonApi.BUILTIN_GLOSSARY_ENTRIES)) ? commonApi.BUILTIN_GLOSSARY_ENTRIES : []);
    const filteredBuiltin = builtinList.filter((it) => {
      if (customSet.has(it.source.toLowerCase())) return false;
      if (!q) return true;
      return it.source.toLowerCase().includes(q) || it.target.toLowerCase().includes(q);
    });

    if (filtered.length === 0 && filteredBuiltin.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'gd-empty';
      empty.textContent = tr('glossaryEmpty') || 'No glossary entries yet.';
      glossaryListEl.appendChild(empty);
      return;
    }

    if (filtered.length === 0 && !q) {
      const empty = document.createElement('div');
      empty.className = 'gd-empty';
      empty.style.padding = '8px 4px';
      empty.textContent = tr('glossaryEmpty') || 'No glossary entries yet.';
      glossaryListEl.appendChild(empty);
    }

    filtered.forEach((entry) => {
      const row = document.createElement('div');
      row.className = 'gd-item';

      const textWrap = document.createElement('div');
      textWrap.className = 'gd-item-text';
      const srcSpan = document.createElement('span');
      srcSpan.className = 'gd-src';
      srcSpan.textContent = entry.source;
      const arrSpan = document.createElement('span');
      arrSpan.className = 'gd-arrow';
      arrSpan.textContent = '→';
      const tgtSpan = document.createElement('span');
      tgtSpan.className = 'gd-tgt';
      tgtSpan.textContent = entry.target;

      textWrap.appendChild(srcSpan);
      textWrap.appendChild(arrSpan);
      textWrap.appendChild(tgtSpan);
      textWrap.addEventListener('click', () => {
        if (glossarySourceInput) glossarySourceInput.value = entry.source;
        if (glossaryTargetInput) {
          glossaryTargetInput.value = entry.target;
          if (typeof glossaryTargetInput.focus === 'function') glossaryTargetInput.focus();
        }
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'gd-del';
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', () => {
        customGlossaryList = customGlossaryList.filter((it) => it.source.toLowerCase() !== entry.source.toLowerCase());
        saveGlossaryList();
      });

      row.appendChild(textWrap);
      row.appendChild(delBtn);
      glossaryListEl.appendChild(row);
    });

    if (filteredBuiltin.length > 0) {
      const box = document.createElement('div');
      box.className = 'gd-builtin-box';

      const isExpanded = isBuiltinGlossaryOpen || Boolean(q);
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'gd-builtin-toggle';
      const titleSpan = document.createElement('span');
      titleSpan.textContent = `⚡ Built-in (${filteredBuiltin.length})`;
      const chevSpan = document.createElement('span');
      chevSpan.textContent = isExpanded ? '▾' : '▸';
      toggleBtn.appendChild(titleSpan);
      toggleBtn.appendChild(chevSpan);
      toggleBtn.addEventListener('click', () => {
        isBuiltinGlossaryOpen = !isBuiltinGlossaryOpen;
        renderGlossaryDrawer();
      });
      box.appendChild(toggleBtn);

      if (isExpanded) {
        const body = document.createElement('div');
        body.className = 'gd-builtin-body';

        const packStateMap = {
          wuwaGlossaryEnabled: { get: () => wuwaGlossaryEnabled, set: (v) => { wuwaGlossaryEnabled = v; } },
          genshinGlossaryEnabled: { get: () => genshinGlossaryEnabled, set: (v) => { genshinGlossaryEnabled = v; } },
          hsrGlossaryEnabled: { get: () => hsrGlossaryEnabled, set: (v) => { hsrGlossaryEnabled = v; } },
          zzzGlossaryEnabled: { get: () => zzzGlossaryEnabled, set: (v) => { zzzGlossaryEnabled = v; } },
          arknightsGlossaryEnabled: { get: () => arknightsGlossaryEnabled, set: (v) => { arknightsGlossaryEnabled = v; } }
        };
        const registry = (commonApi && Array.isArray(commonApi.GLOSSARY_PACK_REGISTRY)) ? commonApi.GLOSSARY_PACK_REGISTRY : [];
        const packGroups = registry.map((reg) => ({
          id: reg.id,
          label: reg.label,
          entries: reg.entries || [],
          key: reg.key || null,
          get: reg.key && packStateMap[reg.key] ? packStateMap[reg.key].get : null,
          set: reg.key && packStateMap[reg.key] ? packStateMap[reg.key].set : null
        }));

        packGroups.forEach((p) => {
          const groupEntries = p.entries.filter((it) => {
            if (customSet.has(it.source.toLowerCase())) return false;
            if (!q) return true;
            return it.source.toLowerCase().includes(q) || it.target.toLowerCase().includes(q);
          });
          if (q && groupEntries.length === 0) return;

          const isPackOpen = Boolean(openGlossaryPacks[p.id]) || Boolean(q);
          const packBar = document.createElement('div');
          const isPackOn = !p.key || p.get();
          packBar.className = 'gd-pack-bar' + (isPackOn ? '' : ' is-off');
          packBar.addEventListener('click', () => {
            openGlossaryPacks[p.id] = !openGlossaryPacks[p.id];
            renderGlossaryDrawer();
          });

          const packLabel = document.createElement('span');
          packLabel.textContent = `${isPackOpen ? '▾' : '▸'} ${p.label} (${groupEntries.length})`;
          packBar.appendChild(packLabel);

          if (p.key) {
            const packPill = document.createElement('button');
            packPill.type = 'button';
            const isOn = p.get();
            packPill.className = 'gd-pack-pill' + (isOn ? ' is-on' : '');
            packPill.textContent = isOn ? 'ON' : 'OFF';
            packPill.addEventListener('click', (e) => {
              e.stopPropagation();
              const nextVal = !p.get();
              p.set(nextVal);
              const patch = { [p.key]: nextVal };
              chrome.storage.local.set(patch);
              notifyActiveTab(patch);
              renderGlossaryDrawer();
            });
            packBar.appendChild(packPill);
          }

          body.appendChild(packBar);

          if (isPackOpen && groupEntries.length > 0) {
            const itemsWrap = document.createElement('div');
            itemsWrap.className = 'gd-pack-items';
            const maxVisible = (q || openGlossaryPacks[p.id] === 'all') ? groupEntries.length : 120;
            const visibleEntries = groupEntries.slice(0, maxVisible);
            visibleEntries.forEach((entry) => {
              const row = document.createElement('div');
              row.className = 'gd-item';

              const textWrap = document.createElement('div');
              textWrap.className = 'gd-item-text';
              const srcSpan = document.createElement('span');
              srcSpan.className = 'gd-src';
              srcSpan.textContent = entry.source;
              const arrSpan = document.createElement('span');
              arrSpan.className = 'gd-arrow';
              arrSpan.textContent = '→';
              const tgtSpan = document.createElement('span');
              tgtSpan.className = 'gd-tgt';
              tgtSpan.textContent = entry.target;

              textWrap.appendChild(srcSpan);
              textWrap.appendChild(arrSpan);
              textWrap.appendChild(tgtSpan);
              textWrap.addEventListener('click', () => {
                if (glossarySourceInput) glossarySourceInput.value = entry.source;
                if (glossaryTargetInput) {
                  glossaryTargetInput.value = entry.target;
                  if (typeof glossaryTargetInput.focus === 'function') glossaryTargetInput.focus();
                }
              });

              const badge = document.createElement('span');
              badge.className = 'gd-builtin-badge';
              badge.textContent = 'Built-in';

              row.appendChild(textWrap);
              row.appendChild(badge);
              itemsWrap.appendChild(row);
            });
            if (groupEntries.length > visibleEntries.length) {
              const moreBtn = document.createElement('button');
              moreBtn.type = 'button';
              moreBtn.className = 'gd-pack-bar';
              moreBtn.style.justifyContent = 'center';
              moreBtn.textContent = `+ Show all ${groupEntries.length} items (or use search)`;
              moreBtn.addEventListener('click', () => {
                openGlossaryPacks[p.id] = 'all';
                renderGlossaryDrawer();
              });
              itemsWrap.appendChild(moreBtn);
            }
            body.appendChild(itemsWrap);
          }
        });

        box.appendChild(body);
      }

      glossaryListEl.appendChild(box);
    }
  }

  function saveGlossaryList() {
    if (commonApi && typeof commonApi.validateGlossaryEntries === 'function') {
      customGlossaryList = commonApi.validateGlossaryEntries(customGlossaryList);
    }
    renderGlossaryDrawer();
    chrome.storage.local.set({ customGlossary: customGlossaryList });
    notifyActiveTab({ customGlossary: customGlossaryList });
  }

  if (glossaryEnabledCheckbox) {
    glossaryEnabledCheckbox.addEventListener('change', (e) => {
      const checked = e.target.checked;
      chrome.storage.local.set({ glossaryEnabled: checked });
      notifyActiveTab({ glossaryEnabled: checked });
    });
  }

  if (openGlossaryBtn && glossaryDrawer) {
    openGlossaryBtn.addEventListener('click', () => {
      renderGlossaryDrawer();
      glossaryDrawer.classList.add('open');
    });
  }

  if (glossaryBackBtn && glossaryDrawer) {
    glossaryBackBtn.addEventListener('click', () => {
      glossaryDrawer.classList.remove('open');
    });
  }

  if (glossaryAddBtn) {
    const handleAddGlossary = () => {
      const source = glossarySourceInput ? (glossarySourceInput.value || '').trim() : '';
      const target = glossaryTargetInput ? (glossaryTargetInput.value || '').trim() : '';
      if (!source || !target) return;
      if (commonApi && typeof commonApi.mergeGlossaryEntries === 'function') {
        customGlossaryList = commonApi.mergeGlossaryEntries(customGlossaryList, [{ source, target }]);
      } else {
        customGlossaryList.push({ source, target });
      }
      if (glossarySourceInput) glossarySourceInput.value = '';
      if (glossaryTargetInput) glossaryTargetInput.value = '';
      saveGlossaryList();
      showToast(`✓ ${source} → ${target}`);
    };
    glossaryAddBtn.addEventListener('click', handleAddGlossary);
    if (glossaryTargetInput) {
      glossaryTargetInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleAddGlossary();
        }
      });
    }
  }

  if (glossarySearchInput) {
    glossarySearchInput.addEventListener('input', () => renderGlossaryDrawer());
  }

  if (glossaryExportBtn) {
    glossaryExportBtn.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(customGlossaryList, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `immerselt-glossary-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  if (glossaryImportBtn && glossaryImportFile) {
    glossaryImportBtn.addEventListener('click', () => glossaryImportFile.click());
    glossaryImportFile.addEventListener('change', (e) => {
      const file = e.target && e.target.files ? e.target.files[0] : null;
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || '[]'));
          if (Array.isArray(parsed)) {
            customGlossaryList = (commonApi && typeof commonApi.mergeGlossaryEntries === 'function')
              ? commonApi.mergeGlossaryEntries(customGlossaryList, parsed)
              : parsed;
            saveGlossaryList();
          }
        } catch (err) {}
        glossaryImportFile.value = '';
      };
      reader.readAsText(file);
    });
  }



  if (animationLevelSelect) {
    animationLevelSelect.addEventListener('change', (e) => {
      const lvl = e.target.value;
      chrome.storage.local.set({ animationLevel: lvl });
      notifyActiveTab({ animationLevel: lvl });
    });
  }

  // --- TYPOGRAPHY STUDIO, TEXT GRADIENT & SPEAKER COLOR ---
  if (fontFamilySelect) {
    fontFamilySelect.addEventListener('change', (e) => {
      const val = e.target.value;
      if (customFontNameInput) customFontNameInput.style.display = (val === 'custom') ? 'block' : 'none';
      markAsCustomPreset();
      chrome.storage.local.set({ fontFamily: val });
      notifyActiveTab({ fontFamily: val });
    });
  }
  if (customFontNameInput) {
    customFontNameInput.addEventListener('change', (e) => {
      const clean = (commonApi && typeof commonApi.sanitizeCustomFontName === 'function')
        ? commonApi.sanitizeCustomFontName(e.target.value)
        : e.target.value.trim();
      e.target.value = clean;
      chrome.storage.local.set({ customFontName: clean });
      notifyActiveTab({ customFontName: clean });
    });
  }
  if (fontWeightSlider) {
    fontWeightSlider.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      updateRangeFill(fontWeightSlider);
      if (fontWeightVal) fontWeightVal.textContent = String(val);
      chrome.storage.local.set({ fontWeight: val });
      notifyActiveTab({ fontWeight: val });
    });
  }
  if (letterSpacingSlider) {
    letterSpacingSlider.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      updateRangeFill(letterSpacingSlider);
      if (letterSpacingVal) letterSpacingVal.textContent = `${val}px`;
      chrome.storage.local.set({ letterSpacing: val });
      notifyActiveTab({ letterSpacing: val });
    });
  }
  if (colorModeSwitch) {
    colorModeSwitch.addEventListener('click', (e) => {
      const btn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-color-mode]') : null;
      if (!btn) return;
      const mode = btn.dataset.colorMode;
      if (mode === 'gradient') {
        const nextGrad = (textGradientSelect && textGradientSelect.value && textGradientSelect.value !== 'none') ? textGradientSelect.value : 'gold';
        setColorState(null, nextGrad);
        markAsCustomPreset();
        chrome.storage.local.set({ textGradient: nextGrad });
        notifyActiveTab({ textGradient: nextGrad });
      } else {
        const solidColor = (customColorPicker && customColorPicker.value) || '#ffffff';
        setColorState(solidColor, 'none');
        markAsCustomPreset();
        chrome.storage.local.set({ fontColor: solidColor, textGradient: 'none' });
        notifyActiveTab({ fontColor: solidColor, textGradient: 'none' });
      }
    });
  }

  if (textGradientSelect) {
    textGradientSelect.addEventListener('change', (e) => {
      const val = e.target.value;
      setColorState(null, val);
      markAsCustomPreset();
      chrome.storage.local.set({ textGradient: val });
      notifyActiveTab({ textGradient: val });
    });
  }
  if (speakerColorEnabledCheckbox) {
    speakerColorEnabledCheckbox.addEventListener('change', (e) => {
      const checked = e.target.checked;
      chrome.storage.local.set({ speakerColorEnabled: checked });
      notifyActiveTab({ speakerColorEnabled: checked });
    });
  }

  // --- LAYOUT & BOX GEOMETRY CONTROLS ---
  if (subtitleAlignGroup) {
    subtitleAlignGroup.addEventListener('click', (e) => {
      const btn = e.target && typeof e.target.closest === 'function' ? e.target.closest('.seg-btn[data-align-val]') : null;
      if (!btn) return;
      const val = btn.dataset.alignVal;
      setSubtitleAlignUI(val);
      updateThemePreview(subtitleThemeSelect ? subtitleThemeSelect.value : 'default');
      markAsCustomPreset();
      chrome.storage.local.set({ subtitleAlign: currentSubtitleAlign });
      notifyActiveTab({ subtitleAlign: currentSubtitleAlign });
    });
  }
  if (subtitleMaxWidthSlider) {
    subtitleMaxWidthSlider.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      updateRangeFill(subtitleMaxWidthSlider);
      if (subtitleMaxWidthVal) subtitleMaxWidthVal.textContent = `${val}%`;
      markAsCustomPreset();
      chrome.storage.local.set({ subtitleMaxWidth: val });
      notifyActiveTab({ subtitleMaxWidth: val });
    });
  }
  if (subtitleRadiusSelect) {
    subtitleRadiusSelect.addEventListener('change', (e) => {
      const val = e.target.value;
      updateThemePreview(subtitleThemeSelect ? subtitleThemeSelect.value : 'default');
      markAsCustomPreset();
      chrome.storage.local.set({ subtitleRadius: val });
      notifyActiveTab({ subtitleRadius: val });
    });
  }
  if (subtitleTextureSelect) {
    subtitleTextureSelect.addEventListener('change', (e) => {
      const val = e.target.value;
      updateThemePreview(subtitleThemeSelect ? subtitleThemeSelect.value : 'default');
      markAsCustomPreset();
      chrome.storage.local.set({ subtitleTexture: val });
      notifyActiveTab({ subtitleTexture: val });
    });
  }
  if (minHoldTimeSelect) {
    minHoldTimeSelect.addEventListener('change', (e) => {
      const val = e.target.value;
      chrome.storage.local.set({ minHoldTime: val });
      notifyActiveTab({ minHoldTime: val });
    });
  }
  if (translationQualitySelect) {
    translationQualitySelect.addEventListener('change', (e) => {
      const val = e.target.value;
      chrome.storage.local.set({ translationQuality: val });
      notifyActiveTab({ translationQuality: val });
    });
  }
  if (subtitleDelayMsSelect) {
    subtitleDelayMsSelect.addEventListener('change', (e) => {
      const val = e.target.value;
      chrome.storage.local.set({ subtitleDelayMs: val });
      notifyActiveTab({ subtitleDelayMs: val });
    });
  }

  const collapsedCardsCfg = [
    ['ifxCollapseBtn', 'invisibleFxGroup'],
    ['typoCollapseBtn', 'typographyGroup'],
    ['layoutCollapseBtn', 'layoutShapeGroup']
  ];

  function applyCollapsedCardsState(map) {
    const state = (map && typeof map === 'object') ? map : {};
    collapsedCardsCfg.forEach(([, groupId]) => {
      const grp = document.getElementById(groupId);
      if (grp && grp.classList) {
        if (state[groupId]) grp.classList.add('is-collapsed');
        else grp.classList.remove('is-collapsed');
      }
    });
  }

  try {
    chrome.storage.local.get({ collapsedCards: {} }, (res) => {
      if (res && res.collapsedCards) applyCollapsedCardsState(res.collapsedCards);
    });
  } catch (e) {}

  collapsedCardsCfg.forEach(([btnId, groupId]) => {
    const btn = document.getElementById(btnId);
    const grp = document.getElementById(groupId);
    if (btn && grp && grp.classList) {
      btn.addEventListener('click', () => {
        const nextCollapsed = !grp.classList.contains('is-collapsed');
        if (nextCollapsed) grp.classList.add('is-collapsed');
        else grp.classList.remove('is-collapsed');
        try {
          chrome.storage.local.get({ collapsedCards: {} }, (res) => {
            const nextMap = Object.assign({}, (res && res.collapsedCards) || {}, { [groupId]: nextCollapsed });
            chrome.storage.local.set({ collapsedCards: nextMap });
          });
        } catch (e) {}
      });
    }
  });

  // --- ACTION BUTTONS ---
  if (openShortcutsBtn) {
    openShortcutsBtn.addEventListener('click', () => {
      chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
    });
  }

  const copyDebugInfoBtn = document.getElementById('copyDebugInfoBtn');
  if (copyDebugInfoBtn) {
    copyDebugInfoBtn.addEventListener('click', () => {
      const version = (chrome.runtime && chrome.runtime.getManifest)
        ? (chrome.runtime.getManifest().version || 'unknown')
        : 'unknown';
      const buildAndCopy = (tabUrl) => {
        chrome.storage.local.get(null, (data) => {
          const d = data || {};
          const lines = [
            `ImmerseTL v${version}`,
            `TargetLang: ${d.targetLang || 'auto'} | UILang: ${d.uiLang || 'en'}`,
            `Mode: ${d.translateMode || 'default'} | Quality: ${d.translationQuality || 'balanced'} | MinHold: ${d.minHoldTime || 'off'} | Delay: ${d.subtitleDelayMs || '0'}ms`,
            `Theme: ${d.subtitleTheme || 'default'} | Font: ${d.fontFamily || 'default'} | Anim: ${d.animationLevel || 'full'}`,
            `Features: enabled=${d.isSubtitleOverlayEnabled !== false}, glow=${!!d.wordGlowEnabled}, emotion=${!!d.emotionDetection}, glossary=${d.glossaryEnabled !== false} (${Array.isArray(d.customGlossary) ? d.customGlossary.length : 0})`,
            `Tab: ${tabUrl || 'N/A'}`,
            `UA: ${navigator.userAgent}`
          ];
          const text = lines.join('\n');
          const onCopied = () => {
            const labelEl = copyDebugInfoBtn.querySelector('[data-i18n="btnCopyDebugInfo"]');
            if (labelEl) {
              labelEl.textContent = tr('btnCopyDebugInfoDone') || 'Debug Info Copied!';
              setTimeout(() => {
                labelEl.textContent = tr('btnCopyDebugInfo') || 'Copy Debug Info';
              }, 2000);
            }
          };
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(onCopied).catch(() => {
              const ta = document.createElement('textarea');
              ta.value = text;
              document.body.appendChild(ta);
              ta.select();
              try { document.execCommand('copy'); onCopied(); } catch (e) {}
              document.body.removeChild(ta);
            });
          } else {
            const ta = document.createElement('textarea');
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            try { document.execCommand('copy'); onCopied(); } catch (e) {}
            document.body.removeChild(ta);
          }
        });
      };
      try {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          const rawUrl = (tabs && tabs[0] && tabs[0].url) ? tabs[0].url : '';
          const safeUrl = rawUrl.startsWith('https://www.youtube.com') ? rawUrl.split('&')[0] : (rawUrl ? 'non-youtube' : 'N/A');
          buildAndCopy(safeUrl);
        });
      } catch (e) {
        buildAndCopy('N/A');
      }
    });
  }

  if (resetPosBtn) {
    resetPosBtn.addEventListener('click', () => {
      chrome.storage.local.set({ dragX: 0, dragY: 0, fullscreenDragX: 0, fullscreenDragY: 0, shortsDragX: 0, shortsDragY: 0, historyDragX: 0, historyDragY: 0 }, () => {
        notifyActiveTab({ resetPos: true });
        const labelEl = resetPosBtn.querySelector('[data-i18n="btnResetPos"]');
        if (labelEl) {
          labelEl.textContent = tr('btnResetPosDone') || 'Position Reset!';
          setTimeout(() => {
            labelEl.textContent = tr('btnResetPos') || 'Reset Subtitle Position';
          }, 2000);
        } else {
          resetPosBtn.textContent = tr('btnResetPosDone') || 'Position Reset!';
          setTimeout(() => {
            resetPosBtn.textContent = tr('btnResetPos') || '🔄 Reset Subtitle Position';
          }, 2000);
        }
      });
    });
  }

  if (resetAllBtn) {
    resetAllBtn.addEventListener('click', () => {
      showCustomModal({
        type: 'confirm',
        message: tr('confirmResetAll') || 'Reset all settings to default values? (Your custom presets will be kept)'
      }, (confirmed) => {
        if (!confirmed) return;
        const defaults = (typeof window !== 'undefined' && window.ImmerseTL_Common)
          ? Object.assign({}, window.ImmerseTL_Common.DEFAULT_SETTINGS)
          : {};
        defaults.customPresets = customPresets;
        defaults.customGlossary = customGlossaryList;
        defaults.channelProfiles = channelProfilesMap;
        defaults.disabledChannels = disabledChannelsList;
        chrome.storage.local.set(defaults, () => {
          syncPopupControls(defaults);
          notifyActiveTab(Object.assign({}, defaults, { resetPos: true }), true);
        });
      });
    });
  }

  // --- PER-CHANNEL AUTO PROFILE ---
  function renderChannelProfileUI() {
    const keys = Object.keys(channelProfilesMap);
    if (channelCountBadge) channelCountBadge.textContent = String(keys.length + disabledChannelsList.length);

    if (activeChannelLabel) {
      if (activeChannelInfo && activeChannelInfo.key) {
        activeChannelLabel.textContent = activeChannelInfo.name || activeChannelInfo.key;
        if (activeChannelLabel.classList) activeChannelLabel.classList.add('is-active');
      } else {
        activeChannelLabel.textContent = tr('channelNoneActive') || 'Open a YouTube video to pin its channel';
        if (activeChannelLabel.classList) activeChannelLabel.classList.remove('is-active');
      }
    }

    const isPinned = Boolean(activeChannelInfo && activeChannelInfo.key && channelProfilesMap[activeChannelInfo.key]);
    if (pinChannelBtn) {
      pinChannelBtn.style.display = (activeChannelInfo && activeChannelInfo.key) ? 'inline-flex' : 'none';
      pinChannelBtn.textContent = isPinned
        ? (tr('btnUpdatePin') || '📌 Update')
        : (tr('btnPinChannel') || '📌 Pin');
    }
    if (unpinChannelBtn) {
      unpinChannelBtn.style.display = isPinned ? 'inline-flex' : 'none';
    }
    if (muteChannelBtn) {
      const hasChannel = Boolean(activeChannelInfo && activeChannelInfo.key);
      const normKey = hasChannel ? String(activeChannelInfo.key).trim().toLowerCase() : '';
      const isMuted = Boolean(normKey && disabledChannelsList.includes(normKey));
      muteChannelBtn.style.display = hasChannel ? 'inline-flex' : 'none';
      muteChannelBtn.textContent = isMuted
        ? (tr('btnUnmuteChannel') || '🔊 Unmute')
        : (tr('btnMuteChannel') || '🚫 Mute');
    }

    if (channelPinnedList) {
      channelPinnedList.innerHTML = '';
      if (keys.length === 0 && disabledChannelsList.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'gd-empty';
        empty.style.padding = '8px 4px';
        empty.textContent = tr('channelSavedListEmpty') || 'No pinned channels yet.';
        channelPinnedList.appendChild(empty);
      } else {
        keys.forEach((k) => {
          const entry = channelProfilesMap[k];
          const row = document.createElement('div');
          row.className = 'gd-item';

          const lbl = document.createElement('div');
          lbl.className = 'gd-item-text';
          const nameSpan = document.createElement('span');
          nameSpan.className = 'gd-src';
          nameSpan.textContent = entry.name || k;
          const metaSpan = document.createElement('span');
          metaSpan.className = 'gd-arrow';
          metaSpan.textContent = `(${(entry.settings && entry.settings.translateMode === 'dual') ? 'Dual' : 'Single'} · ${(entry.settings && entry.settings.subtitleTheme) || 'default'})`;
          lbl.appendChild(nameSpan);
          lbl.appendChild(metaSpan);

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'gd-del';
          delBtn.textContent = '✕';
          delBtn.addEventListener('click', () => {
            delete channelProfilesMap[k];
            persistChannelProfiles();
          });

          row.appendChild(lbl);
          row.appendChild(delBtn);
          channelPinnedList.appendChild(row);
        });

        if (disabledChannelsList.length > 0) {
          const hdr = document.createElement('div');
          hdr.className = 'gd-section-header';
          hdr.textContent = `🚫 Muted (${disabledChannelsList.length})`;
          channelPinnedList.appendChild(hdr);

          disabledChannelsList.forEach((mutedKey) => {
            const row = document.createElement('div');
            row.className = 'gd-item';

            const lbl = document.createElement('div');
            lbl.className = 'gd-item-text';
            const nameSpan = document.createElement('span');
            nameSpan.className = 'gd-src';
            nameSpan.textContent = mutedKey;
            lbl.appendChild(nameSpan);

            const unmuteBtn = document.createElement('button');
            unmuteBtn.type = 'button';
            unmuteBtn.className = 'gd-del';
            unmuteBtn.textContent = '✕';
            unmuteBtn.addEventListener('click', () => {
              disabledChannelsList = disabledChannelsList.filter(k => k !== mutedKey);
              chrome.storage.local.set({ disabledChannels: disabledChannelsList });
              notifyActiveTab({ disabledChannels: disabledChannelsList });
              renderChannelProfileUI();
            });

            row.appendChild(lbl);
            row.appendChild(unmuteBtn);
            channelPinnedList.appendChild(row);
          });
        }
      }
    }
  }

  function persistChannelProfiles() {
    renderChannelProfileUI();
    chrome.storage.local.set({ channelProfiles: channelProfilesMap });
    notifyActiveTab({ channelProfiles: channelProfilesMap });
  }

  function queryActiveYouTubeChannel() {
    try {
      if (!chrome || !chrome.tabs || typeof chrome.tabs.query !== 'function') return;
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs && tabs[0];
        if (!tab || !tab.id) return;
        chrome.tabs.sendMessage(tab.id, { action: 'getActiveChannelInfo' }, (resp) => {
          if (chrome.runtime && chrome.runtime.lastError) return;
          if (resp && resp.channel && resp.channel.key) {
            activeChannelInfo = resp.channel;
            renderChannelProfileUI();
          }
        });
      });
    } catch (e) {}
  }

  if (toggleChannelListBtn && channelPinnedList) {
    toggleChannelListBtn.addEventListener('click', () => {
      if (channelPinnedList.classList) {
        if (channelPinnedList.classList.contains('open')) channelPinnedList.classList.remove('open');
        else channelPinnedList.classList.add('open');
      }
    });
  }

  if (pinChannelBtn) {
    pinChannelBtn.addEventListener('click', () => {
      if (!activeChannelInfo || !activeChannelInfo.key) return;
      const snapshot = {
        subtitleTheme: subtitleThemeSelect ? subtitleThemeSelect.value : 'default',
        translateMode: translateModeSelect ? translateModeSelect.value : 'default',
        dualTopTrack: dualTopTrackSelect ? dualTopTrackSelect.value : 'auto',
        dualSwapOrder: dualSwapOrderCheckbox ? dualSwapOrderCheckbox.checked : false,
        dualBlurTranslation: dualBlurTranslationCheckbox ? dualBlurTranslationCheckbox.checked : false,
        dualRefScale: dualRefScaleSlider ? parseInt(dualRefScaleSlider.value, 10) : 82,
        dualRefColor: dualRefColorSelect ? dualRefColorSelect.value : 'auto',
        subtitleAlign: currentSubtitleAlign,
        subtitleMaxWidth: subtitleMaxWidthSlider ? parseInt(subtitleMaxWidthSlider.value, 10) : 80,
        subtitleRadius: subtitleRadiusSelect ? subtitleRadiusSelect.value : 'theme',
        subtitleTexture: subtitleTextureSelect ? subtitleTextureSelect.value : 'none',
      minHoldTime: minHoldTimeSelect ? minHoldTimeSelect.value : 'off',
      translationQuality: translationQualitySelect ? translationQualitySelect.value : 'balanced',
      subtitleDelayMs: subtitleDelayMsSelect ? subtitleDelayMsSelect.value : '0',
        targetLang: (targetLangSelect && targetLangSelect.value && targetLangSelect.value !== 'match-yt')
          ? targetLangSelect.value
          : 'id',
        useNativeTranslation: useNativeTranslationCheckbox ? useNativeTranslationCheckbox.checked : false,
        fontColor: (fontColorSelect && fontColorSelect.value === 'custom' && customColorPicker)
          ? customColorPicker.value
          : (fontColorSelect ? fontColorSelect.value : '#ffffff'),
        bgOpacity: bgOpacitySlider ? parseInt(bgOpacitySlider.value, 10) : 60,
        bgBlur: bgBlurSlider ? parseInt(bgBlurSlider.value, 10) : 8,
        glossaryEnabled: glossaryEnabledCheckbox ? glossaryEnabledCheckbox.checked : true
      };
      channelProfilesMap[activeChannelInfo.key] = {
        key: activeChannelInfo.key,
        name: activeChannelInfo.name || activeChannelInfo.key,
        settings: snapshot,
        updatedAt: Date.now()
      };
      persistChannelProfiles();
      showToast(`✓ ${activeChannelInfo.name || activeChannelInfo.key}`);
    });
  }

  if (unpinChannelBtn) {
    unpinChannelBtn.addEventListener('click', () => {
      if (!activeChannelInfo || !activeChannelInfo.key) return;
      delete channelProfilesMap[activeChannelInfo.key];
      persistChannelProfiles();
      showToast('✓ Unpinned');
    });
  }
  if (muteChannelBtn) {
    muteChannelBtn.addEventListener('click', () => {
      if (!activeChannelInfo || !activeChannelInfo.key) return;
      const normKey = String(activeChannelInfo.key).trim().toLowerCase();
      const idx = disabledChannelsList.indexOf(normKey);
      if (idx >= 0) {
        disabledChannelsList.splice(idx, 1);
        showToast('🔊 Channel Unmuted');
      } else {
        disabledChannelsList.push(normKey);
        showToast('🚫 Channel Muted');
      }
      chrome.storage.local.set({ disabledChannels: disabledChannelsList });
      notifyActiveTab({ disabledChannels: disabledChannelsList });
      renderChannelProfileUI();
    });
  }

  queryActiveYouTubeChannel();

  // --- FULL BACKUP & RESTORE (.JSON) ---
  if (exportBackupBtn) {
    exportBackupBtn.addEventListener('click', () => {
      const defaults = commonApi ? commonApi.DEFAULT_SETTINGS : {};
      chrome.storage.local.get(defaults, (items) => {
        const payload = (commonApi && typeof commonApi.buildBackupPayload === 'function')
          ? commonApi.buildBackupPayload(items)
          : { app: 'ImmerseTL', version: 1, exportedAt: new Date().toISOString(), data: items };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `immerselt-backup-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('✓ Backup exported');
      });
    });
  }

  if (importBackupBtn && backupImportFile) {
    importBackupBtn.addEventListener('click', () => backupImportFile.click());
    backupImportFile.addEventListener('change', (e) => {
      const file = e.target && e.target.files ? e.target.files[0] : null;
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const parsed = (commonApi && typeof commonApi.parseBackupPayload === 'function')
          ? commonApi.parseBackupPayload(String(reader.result || ''))
          : { ok: false };
        backupImportFile.value = '';
        if (!parsed.ok) {
          showCustomModal({
            type: 'alert',
            message: tr('msgBackupInvalid') || 'Invalid ImmerseTL backup file.'
          }, () => {});
          return;
        }
        showCustomModal({
          type: 'confirm',
          message: tr('confirmImportBackup') || 'Restore settings, presets, glossary, and channel profiles from this backup file?'
        }, (confirmed) => {
          if (!confirmed) return;
          const restored = parsed.data;
          customPresets = restored.customPresets || {};
          customGlossaryList = Array.isArray(restored.customGlossary) ? restored.customGlossary.slice() : [];
          channelProfilesMap = restored.channelProfiles || {};
          disabledChannelsList = Array.isArray(restored.disabledChannels) ? restored.disabledChannels.slice() : [];
          chrome.storage.local.set(restored, () => {
            populateCustomPresetsUI();
            syncPopupControls(restored);
            notifyActiveTab(restored, true);
            showToast(tr('msgBackupImported') || '✓ Backup restored!');
          });
        });
      };
      reader.readAsText(file);
    });
  }

  // --- INVISIBLE THEME: Outline & Shadow control bindings ---
  (function bindInvisibleFxControls() {
    const enabledEl = document.getElementById('invisibleFxEnabled');
    if (enabledEl) {
      enabledEl.addEventListener('change', (e) => commitInvisibleFx({ invisibleFxEnabled: e.target.checked }));
    }
    const styleEl = document.getElementById('invisibleFxStyle');
    if (styleEl) {
      styleEl.addEventListener('change', (e) => commitInvisibleFx({ invisibleFxStyle: e.target.value }));
    }
    IFX_RANGE_KEYS.forEach((key) => {
      const el = document.getElementById(key);
      if (!el) return;
      el.addEventListener('input', (e) => {
        const lim = commonApi.INVISIBLE_FX_LIMITS[key];
        const val = commonApi.clamp(Math.round(Number(e.target.value)), lim.min, lim.max);
        commitInvisibleFx({ [key]: val });
      });
    });
    IFX_COLOR_KEYS.forEach((key) => {
      const el = document.getElementById(key);
      if (!el) return;
      const onColor = (e) => commitInvisibleFx({ [key]: e.target.value });
      el.addEventListener('input', onColor);
      el.addEventListener('change', onColor);
    });
    const resetEl = document.getElementById('invisibleFxReset');
    if (resetEl && commonApi) {
      resetEl.addEventListener('click', () => commitInvisibleFx(pickInvisibleFx(commonApi.DEFAULT_SETTINGS)));
    }
  })();

  // --- TAB NAVIGATION SYSTEM ---
  const tabButtons = document.querySelectorAll('.tab-btn');
  const tabPanels = document.querySelectorAll('.tab-panel');

  function switchTab(tabId) {
    tabButtons.forEach(btn => {
      if (btn.getAttribute('data-tab') === tabId) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    tabPanels.forEach(panel => {
      if (panel.id === tabId) {
        panel.classList.add('active');
      } else {
        panel.classList.remove('active');
      }
    });

    try {
      chrome.storage.local.set({ lastActivePopupTab: tabId });
    } catch(e) {}
  }

  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.getAttribute('data-tab');
      if (targetTab) switchTab(targetTab);
    });
  });

  // --- LIVE INTERACTIVE FEATURE PREVIEW STAGE (delegated to popup-preview.js) ---
  if (typeof popupPreview.initFeaturePreviewStage === 'function') {
    popupPreview.initFeaturePreviewStage({
      tr,
      ambientGlowEnabledCheckbox,
      wordGlowEnabledCheckbox,
      autoEmojiEnabledCheckbox
    });
  }

  // Restore last active tab if remembered
  try {
    chrome.storage.local.get({ lastActivePopupTab: 'tab-general' }, (res) => {
      if (res && res.lastActivePopupTab) {
        // Fallback for old 'tab-display'
        if (res.lastActivePopupTab === 'tab-display') res.lastActivePopupTab = 'tab-general';
        switchTab(res.lastActivePopupTab);
      }
    });
  } catch (e) {}
});
