// popup.js - ImmerseTL Advanced Settings Controller & Quick Presets

// Node/Test compatibility: auto-load modular popup helpers when required directly
if (typeof require === 'function') {
  try {
    const rootRef = (typeof window !== 'undefined') ? window : globalThis;
    rootRef.ImmerseTL_Popup = rootRef.ImmerseTL_Popup || {};
    if (!rootRef.ImmerseTL_Popup.core) require('./popup/popup-core.js');
    if (!rootRef.ImmerseTL_Popup.preview) require('./popup/popup-preview.js');
    if (!rootRef.ImmerseTL_Popup.initGlossary) {
      const m = require('./popup/popup-glossary.js');
      if (m && m.initGlossary) rootRef.ImmerseTL_Popup.initGlossary = m.initGlossary;
    }
    if (!rootRef.ImmerseTL_Popup.initChannelsAndBackup) {
      const m = require('./popup/popup-channels.js');
      if (m && m.initChannelsAndBackup) rootRef.ImmerseTL_Popup.initChannelsAndBackup = m.initChannelsAndBackup;
    }
    if (!rootRef.ImmerseTL_Popup.initPresets) {
      const m = require('./popup/popup-presets.js');
      if (m && m.initPresets) rootRef.ImmerseTL_Popup.initPresets = m.initPresets;
    }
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
        if (message && el.textContent !== message) {
          el.textContent = message;
        }
      });

      document.querySelectorAll('[data-i18n-title]').forEach(el => {
        const message = tr(el.getAttribute('data-i18n-title'));
        if (message && el.title !== message) {
          el.title = message;
        }
      });

      document.querySelectorAll('[data-i18n-label]').forEach(el => {
        const message = tr(el.getAttribute('data-i18n-label'));
        if (message && el.label !== message) {
          el.label = message;
        }
      });

      document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
        const message = tr(el.getAttribute('data-i18n-placeholder'));
        if (message && el.placeholder !== message) {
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
  let selectRefreshSuppressDepth = 0;
  function refreshAllCustomSelects() {
    if (selectRefreshSuppressDepth > 0) return;
    customSelectMgr.refreshAll();
  }
  function initCustomSelects(rootEl) {
    customSelectMgr.init(rootEl);
  }
  function runBatchedSelectRefresh(fn) {
    selectRefreshSuppressDepth++;
    try {
      fn();
    } finally {
      selectRefreshSuppressDepth--;
      if (selectRefreshSuppressDepth === 0) {
        refreshAllCustomSelects();
      }
    }
  }

  // Keep header & footer version dynamically synced with manifest.json
  try {
    const footerEl = document.querySelector('.popup-footer');
    const headerVerEl = document.getElementById('headerVerLabel');
    const manifestVer = (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getManifest === 'function')
      ? chrome.runtime.getManifest().version
      : '';
    if (manifestVer) {
      if (footerEl) footerEl.textContent = `ImmerseTL v${manifestVer}`;
      if (headerVerEl) headerVerEl.textContent = `v${manifestVer}`;
    }
  } catch (e) {}

  const PRESETS = (typeof window !== 'undefined' && window.ImmerseTL_Common) ? window.ImmerseTL_Common.PRESETS : {};

  // Quick Presets Elements
  const presetDropdown = document.getElementById('presetDropdown');
  const myPresetsGroup = document.getElementById('myPresetsGroup');
  const savePresetBtn = document.getElementById('savePresetBtn');
  const sharePresetBtn = document.getElementById('sharePresetBtn');
  const importShareCodeBtn = document.getElementById('importShareCodeBtn');
  const renamePresetBtn = document.getElementById('renamePresetBtn');
  const deletePresetBtn = document.getElementById('deletePresetBtn');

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
  const subtitleLineHeightSlider = document.getElementById('subtitleLineHeight');
  const subtitleLineHeightVal = document.getElementById('subtitleLineHeightVal');
  const textGradientSelect = document.getElementById('textGradient');
  const speakerColorEnabledCheckbox = document.getElementById('speakerColorEnabled');
  const subtitleAlignGroup = document.getElementById('subtitleAlignGroup');
  const subtitleAnchorGroup = document.getElementById('subtitleAnchorGroup');
  const subtitleMaxWidthSlider = document.getElementById('subtitleMaxWidth');
  const subtitleMaxWidthVal = document.getElementById('subtitleMaxWidthVal');
  const subtitleMaxLinesSelect = document.getElementById('subtitleMaxLines');
  const subtitleRadiusSelect = document.getElementById('subtitleRadius');
  const subtitleTextureSelect = document.getElementById('subtitleTexture');
  const cinemaScrimEnabledCheckbox = document.getElementById('cinemaScrimEnabled');
  const minHoldTimeSelect = document.getElementById('minHoldTime');
  const translationQualitySelect = document.getElementById('translationQuality');
  const subtitleDelayMsSelect = document.getElementById('subtitleDelayMs');
  let currentSubtitleAlign = 'center';
  let currentSubtitleAnchor = 'bottom';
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
  const voiceSyncExtensionCheckbox = document.getElementById('voiceSyncExtension');
  const voiceSyncYtInstantCheckbox = document.getElementById('voiceSyncYtInstant');
  const showHistoryCheckbox = document.getElementById('showHistory');
  const showHoverToolbarCheckbox = document.getElementById('showHoverToolbar');
  const pendingPulseEnabledCheckbox = document.getElementById('pendingPulseEnabled');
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
  let ifxValNodes = null;
  function refreshInvisibleFxUI() {
    const fx = currentInvisibleFx();
    const isInvisible = Boolean(subtitleThemeSelect && subtitleThemeSelect.value === 'invisible');
    const group = document.getElementById('invisibleFxGroup');
    if (group && group.classList) {
      if (isInvisible) group.classList.add('visible');
      else group.classList.remove('visible');
    }
    if (!isInvisible) return;
    const enabledEl = document.getElementById('invisibleFxEnabled');
    if (enabledEl) enabledEl.checked = fx.invisibleFxEnabled !== false;
    const body = document.getElementById('invisibleFxBody');
    if (body && body.classList) {
      if (fx.invisibleFxEnabled === false) body.classList.add('disabled');
      else body.classList.remove('disabled');
    }
    const styleEl = document.getElementById('invisibleFxStyle');
    if (styleEl) {
      styleEl.value = fx.invisibleFxStyle || 'both';
      if (typeof refreshAllCustomSelects === 'function') refreshAllCustomSelects();
    }
    const outlineSection = document.getElementById('ifxOutlineSection');
    if (outlineSection) outlineSection.hidden = fx.invisibleFxStyle === 'shadow';
    const shadowSection = document.getElementById('ifxShadowSection');
    if (shadowSection) shadowSection.hidden = fx.invisibleFxStyle === 'outline';
    IFX_RANGE_KEYS.forEach((k) => {
      const el = document.getElementById(k);
      if (el) {
        el.value = fx[k];
        updateRangeFill(el);
      }
    });
    IFX_COLOR_KEYS.forEach((k) => {
      const el = document.getElementById(k);
      if (el) el.value = fx[k];
    });
    if (!ifxValNodes && typeof document.querySelectorAll === 'function') {
      ifxValNodes = Array.from(document.querySelectorAll('[data-val-for]'));
    }
    if (ifxValNodes && ifxValNodes.length > 0) {
      ifxValNodes.forEach((el) => {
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
    refreshAllCustomSelects();
  }

  // Helper: Update theme preview appearance, opacity, blur & text color
  function updateThemePreview(themeName, color, bgOpacity, bgBlur, opts) {
    if (!themePreview) return;
    themePreviewDirty = false;
    pendingThemePreviewArgs = null;
    const resolvedTheme = themeName || (subtitleThemeSelect ? subtitleThemeSelect.value : 'default') || 'default';
    themePreview.className = 'theme-preview-box';
    if (resolvedTheme !== 'default') {
      themePreview.classList.add('preview-' + resolvedTheme);
    }
    if (isPreviewLightBg && resolvedTheme === 'vtuberPop') {
      themePreview.classList.add('preview-light-bg');
    }
    if (previewBgToggle) {
      previewBgToggle.style.display = (resolvedTheme === 'vtuberPop') ? 'inline-flex' : 'none';
    }

    // Reflect live bgOpacity & bgBlur without expensive GPU backdrop-filter blur pass in popup
    if (resolvedTheme === 'default') {
      const opacityVal = bgOpacity !== undefined ? bgOpacity : (bgOpacitySlider ? Number(bgOpacitySlider.value) : 60);
      const blurVal = bgBlur !== undefined ? bgBlur : (bgBlurSlider ? Number(bgBlurSlider.value) : 8);
      const alpha = Math.max(0, Math.min(1, opacityVal / 100));
      themePreview.style.background = `rgba(0, 0, 0, ${alpha})`;
      themePreview.style.backdropFilter = '';
      themePreview.style.webkitBackdropFilter = '';
      themePreview.style.boxShadow = blurVal > 0
        ? `inset 0 0 ${Math.min(18, blurVal)}px rgba(255, 255, 255, ${Math.min(0.14, blurVal * 0.004).toFixed(3)})`
        : 'none';
    } else {
      themePreview.style.background = '';
      themePreview.style.backdropFilter = '';
      themePreview.style.webkitBackdropFilter = '';
      themePreview.style.boxShadow = '';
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
      const baseColor = color || (customColorPicker ? customColorPicker.value : '#ffffff');
      const isLightParchment = resolvedTheme === 'medieval' || resolvedTheme === 'mangaBubble';
      const effectivePreviewColor = (isLightParchment && baseColor.toLowerCase() === '#ffffff')
        ? (resolvedTheme === 'mangaBubble' ? '#111111' : '#2c1e16')
        : baseColor;
      previewText.style.color = effectivePreviewColor;
      previewText.style.textAlign = currentSubtitleAlign || 'center';
      previewText.style.lineHeight = subtitleLineHeightSlider ? String(subtitleLineHeightSlider.value) : '1.4';
      if (commonApi && typeof commonApi.resolveFontFamilyStack === 'function') {
        previewText.style.fontFamily = commonApi.resolveFontFamilyStack(fontFamilySelect ? fontFamilySelect.value : 'default', customFontNameInput ? customFontNameInput.value : '');
      }
      previewText.style.fontWeight = fontWeightSlider ? String(fontWeightSlider.value) : '600';
      previewText.style.letterSpacing = `${letterSpacingSlider ? letterSpacingSlider.value : 0}px`;
      previewText.style.display = 'block';
      previewText.style.width = '100%';
      const isDualPreview = Boolean(translateModeSelect && translateModeSelect.value === 'dual');
      if (isDualPreview) {
        const refScale = dualRefScaleSlider ? Number(dualRefScaleSlider.value) : 82;
        const refColorKey = dualRefColorSelect ? dualRefColorSelect.value : 'auto';
        const refColorHex = (commonApi && commonApi.DUAL_REF_COLORS && commonApi.DUAL_REF_COLORS[refColorKey]) || '';
        const swapped = Boolean(dualSwapOrderCheckbox && dualSwapOrderCheckbox.checked);
        const refSpan = document.createElement('span');
        refSpan.className = 'preview-dual-romaji';
        refSpan.style.fontSize = `${Math.round(refScale)}%`;
        refSpan.style.webkitTextFillColor = 'currentColor';
        if (refColorHex) refSpan.style.color = refColorHex;
        refSpan.textContent = 'Jimaku sanpuru';
        const mainNode = document.createTextNode('Sample subtitle text 字幕サンプル');
        previewText.textContent = '';
        if (swapped) {
          previewText.appendChild(mainNode);
          previewText.appendChild(refSpan);
        } else {
          previewText.appendChild(refSpan);
          previewText.appendChild(mainNode);
        }
      } else {
        previewText.textContent = 'Sample subtitle text 字幕サンプル';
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
        if (resolvedTheme === 'invisible' && commonApi) {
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
    if (!opts || !opts.skipInvisibleFx) {
      refreshInvisibleFxUI();
    }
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
    const SVG_SUN = '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
    const SVG_MOON = '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
    previewBgToggle.addEventListener('click', () => {
      isPreviewLightBg = !isPreviewLightBg;
      if (commonApi && typeof commonApi.renderSafeNodes === 'function') {
        commonApi.renderSafeNodes(previewBgToggle, isPreviewLightBg ? SVG_SUN : SVG_MOON);
      }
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
  function setColorState(color, gradKey, opts) {
    const skipPreview = Boolean(opts && opts.skipPreview);
    const resolvedGrad = (gradKey !== undefined) ? gradKey : (textGradientSelect ? textGradientSelect.value : 'none');
    if (textGradientSelect) textGradientSelect.value = resolvedGrad || 'none';

    if (color) {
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
    }

    const gradCss = (commonApi && commonApi.TEXT_GRADIENTS && resolvedGrad && resolvedGrad !== 'none' && commonApi.TEXT_GRADIENTS[resolvedGrad]) || '';
    if (gradCss) {
      setColorModeUI('gradient');
      if (!skipPreview) {
        const currentTheme = subtitleThemeSelect ? subtitleThemeSelect.value : 'default';
        updateThemePreview(currentTheme, color || (customColorPicker ? customColorPicker.value : '#ffffff'));
        refreshAllCustomSelects();
      }
      return;
    }

    setColorModeUI('solid');
    if (!skipPreview) {
      const resolvedSolidColor = color || (customColorPicker ? customColorPicker.value : '#ffffff');
      const currentTheme = subtitleThemeSelect ? subtitleThemeSelect.value : 'default';
      updateThemePreview(currentTheme, resolvedSolidColor);
      refreshAllCustomSelects();
    }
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
  function capturePresetSettings(includeSaveExtras) {
    const out = {
      subtitleTheme: subtitleThemeSelect ? subtitleThemeSelect.value : 'default',
      fontColor: (fontColorSelect && fontColorSelect.value === 'custom' && customColorPicker)
        ? customColorPicker.value
        : (fontColorSelect ? fontColorSelect.value : '#ffffff'),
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
      letterSpacing: letterSpacingSlider ? parseFloat(letterSpacingSlider.value) : 0,
      subtitleLineHeight: subtitleLineHeightSlider ? parseFloat(subtitleLineHeightSlider.value) : 1.4,
      textGradient: textGradientSelect ? textGradientSelect.value : 'none',
      speakerColorEnabled: speakerColorEnabledCheckbox ? speakerColorEnabledCheckbox.checked : true,
      subtitleAlign: currentSubtitleAlign,
      subtitlePositionAnchor: currentSubtitleAnchor,
      subtitleMaxWidth: subtitleMaxWidthSlider ? parseInt(subtitleMaxWidthSlider.value, 10) : 80,
      subtitleMaxLines: subtitleMaxLinesSelect ? subtitleMaxLinesSelect.value : 'auto',
      subtitleRadius: subtitleRadiusSelect ? subtitleRadiusSelect.value : 'theme',
      subtitleTexture: subtitleTextureSelect ? subtitleTextureSelect.value : 'none',
      cinemaScrimEnabled: cinemaScrimEnabledCheckbox ? cinemaScrimEnabledCheckbox.checked : false
    };
    if (subtitleThemeSelect && subtitleThemeSelect.value === 'invisible') {
      Object.assign(out, pickInvisibleFx(currentInvisibleFx()));
    }
    if (includeSaveExtras) {
      out.minHoldTime = minHoldTimeSelect ? minHoldTimeSelect.value : 'off';
      out.translationQuality = translationQualitySelect ? translationQualitySelect.value : 'balanced';
      out.subtitleDelayMs = subtitleDelayMsSelect ? subtitleDelayMsSelect.value : '0';
      out.isSubtitleOverlayEnabled = enableSubtitleCheckbox ? enableSubtitleCheckbox.checked : true;
    }
    return out;
  }

  function applyPresetSettingsToUI(s) {
    runBatchedSelectRefresh(() => {
    if (s.bgOpacity !== undefined) {
      if (bgOpacitySlider) { bgOpacitySlider.value = s.bgOpacity; updateRangeFill(bgOpacitySlider); }
      if (bgOpacityInput) bgOpacityInput.value = s.bgOpacity;
    }
    if (s.bgBlur !== undefined) {
      if (bgBlurSlider) { bgBlurSlider.value = s.bgBlur; updateRangeFill(bgBlurSlider); }
      if (bgBlurInput) bgBlurInput.value = s.bgBlur;
    }
    if (subtitleThemeSelect && s.subtitleTheme !== undefined) subtitleThemeSelect.value = s.subtitleTheme;
    setColorState(s.fontColor, s.textGradient || 'none');
    if (s.isSubtitleOverlayEnabled !== undefined) {
      if (enableSubtitleCheckbox) enableSubtitleCheckbox.checked = s.isSubtitleOverlayEnabled;
      updatePausedBannerUI(s.isSubtitleOverlayEnabled);
    }
    const hasExplicitTargetLang = Boolean(s.targetLang && s.targetLang !== 'match-yt');
    if (s.useNativeTranslation !== undefined) {
      if (useNativeTranslationCheckbox) useNativeTranslationCheckbox.checked = s.useNativeTranslation === true;
      if (s.useNativeTranslation === true && targetLangSelect) {
        targetLangSelect.value = 'match-yt';
      } else if (s.useNativeTranslation === false && targetLangSelect && targetLangSelect.value === 'match-yt' && !hasExplicitTargetLang) {
        chrome.storage.local.get({ targetLang: lastStoredTargetLang || 'id' }, (res) => {
          const resolved = (res && res.targetLang && res.targetLang !== 'match-yt') ? res.targetLang : (lastStoredTargetLang || 'id');
          lastStoredTargetLang = resolved;
          setTargetLangSelectValue(targetLangSelect, resolved);
          refreshAllCustomSelects();
        });
      }
    }
    if (hasExplicitTargetLang) {
      lastStoredTargetLang = s.targetLang;
      if (targetLangSelect && !(useNativeTranslationCheckbox && useNativeTranslationCheckbox.checked) && s.useNativeTranslation !== true) {
        setTargetLangSelectValue(targetLangSelect, s.targetLang);
      }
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
      if (s.customFontName !== undefined) {
        customFontNameInput.value = s.customFontName || '';
      }
      customFontNameInput.style.display = (fontFamilySelect && fontFamilySelect.value === 'custom') ? 'block' : 'none';
    }
    if (fontWeightSlider && s.fontWeight !== undefined) { fontWeightSlider.value = s.fontWeight; updateRangeFill(fontWeightSlider); }
    if (fontWeightVal && s.fontWeight !== undefined) fontWeightVal.textContent = String(s.fontWeight);
    if (letterSpacingSlider && s.letterSpacing !== undefined) { letterSpacingSlider.value = s.letterSpacing; updateRangeFill(letterSpacingSlider); }
    if (letterSpacingVal && s.letterSpacing !== undefined) letterSpacingVal.textContent = `${s.letterSpacing}px`;
    if (subtitleLineHeightSlider && s.subtitleLineHeight !== undefined) { subtitleLineHeightSlider.value = s.subtitleLineHeight; updateRangeFill(subtitleLineHeightSlider); }
    if (subtitleLineHeightVal && s.subtitleLineHeight !== undefined) subtitleLineHeightVal.textContent = Number(s.subtitleLineHeight).toFixed(2);
    if (textGradientSelect && s.textGradient !== undefined) textGradientSelect.value = s.textGradient;
    if (speakerColorEnabledCheckbox && s.speakerColorEnabled !== undefined) speakerColorEnabledCheckbox.checked = s.speakerColorEnabled !== false;
    if (s.subtitleAlign !== undefined) setSubtitleAlignUI(s.subtitleAlign);
    if (s.subtitlePositionAnchor !== undefined) setSubtitleAnchorUI(s.subtitlePositionAnchor);
    if (subtitleMaxWidthSlider && s.subtitleMaxWidth !== undefined) {
      subtitleMaxWidthSlider.value = s.subtitleMaxWidth;
      updateRangeFill(subtitleMaxWidthSlider);
      if (subtitleMaxWidthVal) subtitleMaxWidthVal.textContent = `${s.subtitleMaxWidth}%`;
    }
    if (subtitleMaxLinesSelect && s.subtitleMaxLines !== undefined) subtitleMaxLinesSelect.value = String(s.subtitleMaxLines);
    if (subtitleRadiusSelect && s.subtitleRadius !== undefined) subtitleRadiusSelect.value = s.subtitleRadius;
    if (subtitleTextureSelect && s.subtitleTexture !== undefined) subtitleTextureSelect.value = s.subtitleTexture;
    if (cinemaScrimEnabledCheckbox && s.cinemaScrimEnabled !== undefined) cinemaScrimEnabledCheckbox.checked = s.cinemaScrimEnabled === true;
    if (pendingPulseEnabledCheckbox && s.pendingPulseEnabled !== undefined) pendingPulseEnabledCheckbox.checked = s.pendingPulseEnabled !== false;
    if (minHoldTimeSelect && s.minHoldTime !== undefined) minHoldTimeSelect.value = s.minHoldTime;
    if (translationQualitySelect && s.translationQuality !== undefined) translationQualitySelect.value = s.translationQuality;
    if (subtitleDelayMsSelect && s.subtitleDelayMs !== undefined) subtitleDelayMsSelect.value = String(s.subtitleDelayMs);
    Object.assign(invisibleFx, pickInvisibleFx(s));
    updateThemePreview(s.subtitleTheme || (subtitleThemeSelect ? subtitleThemeSelect.value : 'default'), s.fontColor);
    });
    if (typeof refreshRateLimitStatusUI === 'function') refreshRateLimitStatusUI();
  }

  const glossaryCtl = (typeof popupModules.initGlossary === 'function')
    ? popupModules.initGlossary({
        commonApi,
        tr,
        showToast,
        notifyActiveTab,
        elements: {
          glossaryEnabledCheckbox,
          openGlossaryBtn,
          glossaryCountBadge,
          glossaryDrawer,
          glossaryBackBtn,
          glossarySourceInput,
          glossaryTargetInput,
          glossaryAddBtn,
          glossarySearchInput,
          glossaryListEl,
          glossaryShareBtn,
          glossaryExportBtn,
          glossaryImportBtn,
          glossaryImportFile
        }
      })
    : { syncFromStorage: () => {}, renderGlossaryDrawer: () => {}, mergeImportedEntries: () => {}, setAutoDetectedPacks: () => {}, getCustomList: () => [], getPackFlags: () => ({}) };

  const presetsCtl = (typeof popupModules.initPresets === 'function')
    ? popupModules.initPresets({
        commonApi,
        PRESETS,
        PRESET_ICONS,
        tr,
        showToast,
        showCustomModal,
        notifyActiveTab,
        captureCurrentSettings: capturePresetSettings,
        applySettingsToUI: applyPresetSettingsToUI,
        refreshCustomSelects: refreshAllCustomSelects,
        onImportGlossaryEntries: (entries) => glossaryCtl.mergeImportedEntries(entries),
        elements: {
          presetDropdown,
          myPresetsGroup,
          savePresetBtn,
          sharePresetBtn,
          importShareCodeBtn,
          renamePresetBtn,
          deletePresetBtn
        }
      })
    : {
        populateCustomPresetsUI: () => {},
        updatePresetUI: () => {},
        markAsCustomPreset: () => {
          chrome.storage.local.set({ activePreset: 'custom' });
          notifyActiveTab({ activePreset: 'custom' });
        },
        applyPreset: () => {},
        setCustomPresets: () => {},
        getCustomPresets: () => ({})
      };

  const channelsCtl = (typeof popupModules.initChannelsAndBackup === 'function')
    ? popupModules.initChannelsAndBackup({
        commonApi,
        tr,
        showToast,
        showCustomModal,
        notifyActiveTab,
        getChannelSnapshot: () => ({
          subtitleTheme: subtitleThemeSelect ? subtitleThemeSelect.value : 'default',
          translateMode: translateModeSelect ? translateModeSelect.value : 'default',
          dualTopTrack: dualTopTrackSelect ? dualTopTrackSelect.value : 'auto',
          dualSwapOrder: dualSwapOrderCheckbox ? dualSwapOrderCheckbox.checked : false,
          dualBlurTranslation: dualBlurTranslationCheckbox ? dualBlurTranslationCheckbox.checked : false,
          dualRefScale: dualRefScaleSlider ? parseInt(dualRefScaleSlider.value, 10) : 82,
          dualRefColor: dualRefColorSelect ? dualRefColorSelect.value : 'auto',
          subtitleAlign: currentSubtitleAlign,
          subtitlePositionAnchor: currentSubtitleAnchor,
          subtitleLineHeight: subtitleLineHeightSlider ? parseFloat(subtitleLineHeightSlider.value) : 1.4,
          subtitleMaxWidth: subtitleMaxWidthSlider ? parseInt(subtitleMaxWidthSlider.value, 10) : 80,
          subtitleMaxLines: subtitleMaxLinesSelect ? subtitleMaxLinesSelect.value : 'auto',
          subtitleRadius: subtitleRadiusSelect ? subtitleRadiusSelect.value : 'theme',
          subtitleTexture: subtitleTextureSelect ? subtitleTextureSelect.value : 'none',
          cinemaScrimEnabled: cinemaScrimEnabledCheckbox ? cinemaScrimEnabledCheckbox.checked : false,
          minHoldTime: minHoldTimeSelect ? minHoldTimeSelect.value : 'off',
          translationQuality: translationQualitySelect ? translationQualitySelect.value : 'balanced',
          subtitleDelayMs: subtitleDelayMsSelect ? subtitleDelayMsSelect.value : '0',
          targetLang: (targetLangSelect && targetLangSelect.value && targetLangSelect.value !== 'match-yt')
            ? targetLangSelect.value
            : lastStoredTargetLang,
          useNativeTranslation: useNativeTranslationCheckbox ? useNativeTranslationCheckbox.checked : false,
          voiceSyncExtension: voiceSyncExtensionCheckbox ? voiceSyncExtensionCheckbox.checked : true,
          voiceSyncYtInstant: voiceSyncYtInstantCheckbox ? voiceSyncYtInstantCheckbox.checked : true,
          fontColor: (fontColorSelect && fontColorSelect.value === 'custom' && customColorPicker)
            ? customColorPicker.value
            : (fontColorSelect ? fontColorSelect.value : '#ffffff'),
          bgOpacity: bgOpacitySlider ? parseInt(bgOpacitySlider.value, 10) : 60,
          bgBlur: bgBlurSlider ? parseInt(bgBlurSlider.value, 10) : 8,
          glossaryEnabled: glossaryEnabledCheckbox ? glossaryEnabledCheckbox.checked : true,
          ...(glossaryCtl && typeof glossaryCtl.getPackFlags === 'function' ? glossaryCtl.getPackFlags() : {})
        }),
        onAutoDetectedPacks: (packs) => {
          if (glossaryCtl && typeof glossaryCtl.setAutoDetectedPacks === 'function') {
            glossaryCtl.setAutoDetectedPacks(packs);
          }
        },
        onBackupRestored: (restored) => {
          presetsCtl.setCustomPresets(restored.customPresets || {});
          chrome.storage.local.set(restored, () => {
            syncPopupControls(restored);
            notifyActiveTab(restored, true);
            showToast(tr('msgBackupImported') || '✓ Backup restored!');
          });
        },
        elements: {
          toggleChannelListBtn,
          channelCountBadge,
          activeChannelLabel,
          pinChannelBtn,
          unpinChannelBtn,
          muteChannelBtn,
          channelPinnedList,
          exportBackupBtn,
          importBackupBtn,
          backupImportFile
        }
      })
    : { syncFromStorage: () => {}, renderChannelProfileUI: () => {}, queryActiveYouTubeChannel: () => {}, getChannelProfiles: () => ({}), getDisabledChannels: () => [] };

  function updatePresetUI(presetKey) { presetsCtl.updatePresetUI(presetKey); }
  function markAsCustomPreset() { presetsCtl.markAsCustomPreset(); }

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
    const accentActiveLabel = document.getElementById('uiAccentActiveLabel');
    if (accentActiveLabel && uiAccentSelect && uiAccentSelect.options) {
      const matchedOpt = Array.from(uiAccentSelect.options).find((o) => o.value === validAccent);
      if (matchedOpt) accentActiveLabel.textContent = matchedOpt.textContent;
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

  function setSubtitleAnchorUI(anchor) {
    currentSubtitleAnchor = (anchor === 'above-hud' || anchor === 'top') ? anchor : 'bottom';
    if (subtitleAnchorGroup && typeof subtitleAnchorGroup.querySelectorAll === 'function') {
      subtitleAnchorGroup.querySelectorAll('.seg-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.anchorVal === currentSubtitleAnchor);
      });
    }
  }

  let lastStoredTargetLang = 'id';
  const firstI18nEl = (typeof document !== 'undefined' && typeof document.querySelector === 'function')
    ? document.querySelector('[data-i18n]')
    : null;
  let lastAppliedPopupUiLang = (firstI18nEl && firstI18nEl.textContent && firstI18nEl.textContent.trim()) ? 'en' : null;
  let refreshRateLimitStatusUI = null;
  let currentActiveTab = 'tab-general';
  let themePreviewDirty = false;
  let pendingThemePreviewArgs = null;
  const enhancedTabs = new Set();
  let featurePreviewCtl = null;
  let featurePreviewInitialized = false;
  const tabButtons = document.querySelectorAll('.tab-btn');
  const tabPanels = document.querySelectorAll('.tab-panel');

  function ensureTabEnhanced(tabId) {
    if (!tabId || enhancedTabs.has(tabId)) return;
    enhancedTabs.add(tabId);
    const panelEl = (typeof document !== 'undefined' && typeof document.getElementById === 'function')
      ? document.getElementById(tabId)
      : null;
    initCustomSelects(panelEl || undefined);
  }

  function ensureFeaturePreviewReady() {
    if (featurePreviewInitialized) return;
    featurePreviewInitialized = true;
    if (typeof popupPreview.initFeaturePreviewStage === 'function') {
      featurePreviewCtl = popupPreview.initFeaturePreviewStage({
        tr,
        ambientGlowEnabledCheckbox,
        wordGlowEnabledCheckbox,
        autoEmojiEnabledCheckbox
      }) || null;
    }
  }

  function switchTab(tabId, opts) {
    const normalizedTab = (tabId === 'tab-display' || !tabId) ? 'tab-general' : tabId;
    const shouldPersist = !opts || opts.persist !== false;
    const tabChanged = normalizedTab !== currentActiveTab;
    if (tabChanged) {
      if (currentActiveTab === 'tab-features' && featurePreviewCtl && typeof featurePreviewCtl.stopFeaturePreviewTimers === 'function') {
        featurePreviewCtl.stopFeaturePreviewTimers();
      }
      currentActiveTab = normalizedTab;
      tabButtons.forEach(btn => {
        if (btn.getAttribute('data-tab') === normalizedTab) {
          btn.classList.add('active');
        } else {
          btn.classList.remove('active');
        }
      });

      tabPanels.forEach(panel => {
        if (panel.id === normalizedTab) {
          panel.classList.add('active');
        } else {
          panel.classList.remove('active');
        }
      });
      if (typeof document !== 'undefined' && document.body) {
        if (document.body.classList && typeof document.body.classList.toggle === 'function') {
          document.body.classList.toggle('is-features-tab', normalizedTab === 'tab-features');
        }
        document.body.scrollTop = 0;
      }
    }

    ensureTabEnhanced(normalizedTab);
    if (normalizedTab === 'tab-features') {
      ensureFeaturePreviewReady();
    }

    if (normalizedTab === 'tab-theme' && themePreviewDirty) {
      themePreviewDirty = false;
      pendingThemePreviewArgs = null;
      updateThemePreview();
    }

    if (tabChanged) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('itl_last_tab', normalizedTab);
        }
      } catch (e) {}

      if (shouldPersist) {
        try {
          chrome.storage.local.set({ lastActivePopupTab: normalizedTab });
        } catch (e) {}
      }
    }
  }

  // Instant zero-flash tab restore synchronously before first paint
  try {
    const cachedTab = (typeof localStorage !== 'undefined') ? localStorage.getItem('itl_last_tab') : null;
    if (cachedTab && cachedTab !== 'tab-general') {
      switchTab(cachedTab, { persist: false });
    }
  } catch (e) {}
  ensureTabEnhanced(currentActiveTab);
  if (currentActiveTab === 'tab-features') {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(ensureFeaturePreviewReady);
    } else {
      ensureFeaturePreviewReady();
    }
  }
  let lastPopupUserInputTs = 0;
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    const markPopupInput = () => { lastPopupUserInputTs = Date.now(); };
    document.addEventListener('pointerdown', markPopupInput, true);
    document.addEventListener('keydown', markPopupInput, true);
    document.addEventListener('input', markPopupInput, true);
    document.addEventListener('change', markPopupInput, true);
  }

  function setTargetLangSelectValue(selectEl, langValue) {
    if (!selectEl) return;
    const desired = (langValue && String(langValue).trim()) ? String(langValue).trim() : 'id';
    const opts = Array.from(selectEl.options || []);
    const hasMatch = opts.some((o) => o && o.value === desired);
    if (!hasMatch && desired !== 'match-yt' && typeof document !== 'undefined' && typeof document.createElement === 'function') {
      let dynOpt = opts.find((o) => o && o.dataset && o.dataset.dynamicLang === 'true');
      if (!dynOpt) {
        dynOpt = document.createElement('option');
        if (dynOpt.dataset) dynOpt.dataset.dynamicLang = 'true';
        selectEl.appendChild(dynOpt);
      }
      dynOpt.value = desired;
      dynOpt.textContent = `${desired.toUpperCase()} (YouTube Sync)`;
    }
    selectEl.value = desired;
  }

  // Helper: Sync all popup UI controls from a settings object
  function syncPopupControls(items) {
    runBatchedSelectRefresh(() => {
    const activeUiLang = items.uiLang || 'en';
    if (activeUiLang !== lastAppliedPopupUiLang) {
      lastAppliedPopupUiLang = activeUiLang;
      applyUiLanguage(activeUiLang);
    }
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
    const lh = items.subtitleLineHeight !== undefined ? items.subtitleLineHeight : 1.4;
    if (subtitleLineHeightSlider) { subtitleLineHeightSlider.value = lh; updateRangeFill(subtitleLineHeightSlider); }
    if (subtitleLineHeightVal) subtitleLineHeightVal.textContent = Number(lh).toFixed(2);
    if (textGradientSelect) textGradientSelect.value = items.textGradient || 'none';
    if (speakerColorEnabledCheckbox) speakerColorEnabledCheckbox.checked = items.speakerColorEnabled !== false;
    setSubtitleAlignUI(items.subtitleAlign || 'center');
    setSubtitleAnchorUI(items.subtitlePositionAnchor || 'bottom');
    const maxW = items.subtitleMaxWidth !== undefined ? items.subtitleMaxWidth : 80;
    if (subtitleMaxWidthSlider) { subtitleMaxWidthSlider.value = maxW; updateRangeFill(subtitleMaxWidthSlider); }
    if (subtitleMaxWidthVal) subtitleMaxWidthVal.textContent = `${maxW}%`;
    if (subtitleMaxLinesSelect) subtitleMaxLinesSelect.value = String(items.subtitleMaxLines || 'auto');
    if (subtitleRadiusSelect) subtitleRadiusSelect.value = items.subtitleRadius || 'theme';
    if (subtitleTextureSelect) subtitleTextureSelect.value = items.subtitleTexture || 'none';
    if (cinemaScrimEnabledCheckbox) cinemaScrimEnabledCheckbox.checked = items.cinemaScrimEnabled === true;
    if (minHoldTimeSelect) minHoldTimeSelect.value = items.minHoldTime || 'off';
    if (translationQualitySelect) translationQualitySelect.value = items.translationQuality || 'balanced';
    if (subtitleDelayMsSelect) subtitleDelayMsSelect.value = String(items.subtitleDelayMs || '0');
    if (items.targetLang && items.targetLang !== 'match-yt') {
      lastStoredTargetLang = items.targetLang;
    }
    const targetLangEl = document.getElementById('target-lang');
    if (targetLangEl) {
      if (items.useNativeTranslation === true) {
        targetLangEl.value = 'match-yt';
      } else {
        setTargetLangSelectValue(targetLangEl, items.targetLang || 'id');
      }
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
    glossaryCtl.syncFromStorage(items);
    channelsCtl.syncFromStorage(items);
    refreshDualOptionsUI();
    setColorState(items.fontColor, items.textGradient || 'none', { skipPreview: true });

    const subEnabled = items.isSubtitleOverlayEnabled !== false;
    if (enableSubtitleCheckbox) enableSubtitleCheckbox.checked = subEnabled;
    updatePausedBannerUI(subEnabled);
    if (useNativeTranslationCheckbox) useNativeTranslationCheckbox.checked = items.useNativeTranslation === true;
    if (voiceSyncExtensionCheckbox) voiceSyncExtensionCheckbox.checked = items.voiceSyncExtension !== false;
    if (voiceSyncYtInstantCheckbox) voiceSyncYtInstantCheckbox.checked = items.voiceSyncYtInstant !== false;
    if (showHistoryCheckbox) showHistoryCheckbox.checked = items.showHistory === true;
    if (showHoverToolbarCheckbox) showHoverToolbarCheckbox.checked = items.showHoverToolbar !== false;
    if (pendingPulseEnabledCheckbox) pendingPulseEnabledCheckbox.checked = items.pendingPulseEnabled !== false;
    if (isFreeFloatingCheckbox) isFreeFloatingCheckbox.checked = items.isFreeFloating === true;
    if (ambientGlowEnabledCheckbox) ambientGlowEnabledCheckbox.checked = items.ambientGlowEnabled === true;
    if (wordGlowEnabledCheckbox) wordGlowEnabledCheckbox.checked = items.wordGlowEnabled !== false;
    if (autoEmojiEnabledCheckbox) autoEmojiEnabledCheckbox.checked = items.autoEmojiEnabled === true;
    if (typewriterEffectCheckbox) typewriterEffectCheckbox.checked = items.typewriterEffect === true;
    if (emotionDetectionCheckbox) emotionDetectionCheckbox.checked = items.emotionDetection === true;
    if (mangaSfxEnabledCheckbox) mangaSfxEnabledCheckbox.checked = items.mangaSfxEnabled === true;

    invisibleFx = pickInvisibleFx(items);
    refreshInvisibleFxUI();
    if (currentActiveTab === 'tab-theme') {
      themePreviewDirty = false;
      pendingThemePreviewArgs = null;
      updateThemePreview(items.subtitleTheme, items.fontColor, items.bgOpacity, items.bgBlur, { skipInvisibleFx: true });
    } else {
      themePreviewDirty = true;
      pendingThemePreviewArgs = null;
    }
    updatePresetUI(items.activePreset);
    });
    if (typeof refreshRateLimitStatusUI === 'function') refreshRateLimitStatusUI();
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

  // Load initial settings + collapsed cards + last active tab in 1 batched IPC
  const initialQueryDefaults = Object.assign(
    {},
    window.ImmerseTL_Common.DEFAULT_SETTINGS,
    { collapsedCards: {}, lastActivePopupTab: 'tab-general' }
  );
  chrome.storage.local.get(initialQueryDefaults, (items) => {
    runBatchedSelectRefresh(() => {
      if (items && items.lastActivePopupTab) {
        switchTab(items.lastActivePopupTab, { persist: false });
      }
      if (items && items.collapsedCards) {
        applyCollapsedCardsState(items.collapsedCards);
      }
      presetsCtl.setCustomPresets((items && items.customPresets) || {});
      syncPopupControls(items || {});
    });
  });

  // Live-sync open popup when YouTube tab (2-Way Auto-Translate, Mini Toolbar, Alt+C, History Glossary) updates storage
  let storageSyncDebounceId = null;
  let pendingProfileRestoreSync = false;
  if (chrome.storage && chrome.storage.onChanged && typeof chrome.storage.onChanged.addListener === 'function') {
    chrome.storage.onChanged.addListener((changes, namespace) => {
      if (namespace !== 'local' || !changes) return;
      if (changes.lastGlobalProfile) pendingProfileRestoreSync = true;
      if (!pendingProfileRestoreSync && (Date.now() - lastPopupUserInputTs) < 600) return;
      const changedKeys = Object.keys(changes).filter((k) => k !== 'collapsedCards' && k !== 'lastActivePopupTab');
      if (changedKeys.length === 0) return;
      if (storageSyncDebounceId) clearTimeout(storageSyncDebounceId);
      storageSyncDebounceId = setTimeout(() => {
        storageSyncDebounceId = null;
        const allowRestore = pendingProfileRestoreSync;
        pendingProfileRestoreSync = false;
        if (!allowRestore && (Date.now() - lastPopupUserInputTs) < 600) return;
        const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
        if (activeEl && (activeEl.tagName === 'TEXTAREA' || (activeEl.tagName === 'INPUT' && (activeEl.type === 'text' || activeEl.type === 'search' || activeEl.type === 'number')))) {
          return;
        }
        chrome.storage.local.get(window.ImmerseTL_Common.DEFAULT_SETTINGS, (items) => {
          presetsCtl.setCustomPresets(items.customPresets || {});
          syncPopupControls(items);
        });
      }, 80);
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
  let activeModalCleanup = null;
  
  function showCustomModal(options, callback) {
    if (typeof activeModalCleanup === 'function') {
      activeModalCleanup();
      activeModalCleanup = null;
    }
    modalMessage.textContent = options.message;
    if (modalBtnCancel) {
      modalBtnCancel.style.display = (options.type === 'alert') ? 'none' : '';
    }
    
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
      if (modalInput && typeof modalInput.focus === 'function') modalInput.focus();
    } else if (modalBtnConfirm && typeof modalBtnConfirm.focus === 'function') {
      modalBtnConfirm.focus();
    }
    
    // Cleanup listeners
    const cleanup = () => {
      activeModalCleanup = null;
      modalOverlay.classList.remove('show');
      if (modalBtnCancel) modalBtnCancel.style.display = '';
      modalBtnConfirm.removeEventListener('click', onConfirm);
      modalBtnCancel.removeEventListener('click', onCancel);
      if (typeof document.removeEventListener === 'function') {
        document.removeEventListener('keydown', onKeyDown);
      }
    };
    activeModalCleanup = cleanup;
    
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
        if (typeof document !== 'undefined' && document.activeElement === modalBtnCancel) return;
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

  // --- PRESET & SHARE CODE HANDLERS (delegated to popup/popup-presets.js) ---

  // --- BIDIRECTIONAL CONTROLS SYNC ---

  // Helper function to bind slider + number input
  function bindNumericControl(slider, input, min, max, storageKey) {
    if (!slider || !input) return;

    function commitNumeric(key, val) {
      const payload = { [key]: val };
      if (key === 'fontSize') {
        payload.theaterFontSize = null;
        payload.fullscreenFontSize = null;
      }
      const send = (p) => {
        chrome.storage.local.set(p);
        notifyActiveTab(p);
      };
      if (key === 'fontSize' && typeof chrome !== 'undefined' && chrome.tabs && typeof chrome.tabs.query === 'function') {
        try {
          chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            const url = (tabs && tabs[0] && tabs[0].url) ? tabs[0].url : '';
            if (/youtube\.com\/shorts\//.test(url)) payload.shortsFontSize = val;
            send(payload);
          });
          return;
        } catch (e) {}
      }
      send(payload);
    }

    // Slider -> Input
    slider.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      input.value = val;
      updateRangeFill(slider);
      if (storageKey !== 'fontSize') markAsCustomPreset();
      if (storageKey === 'bgOpacity' || storageKey === 'bgBlur') {
        updateThemePreview();
      }
      commitNumeric(storageKey, val);
    });

    // Input -> Slider
    const handleInputChange = (e) => {
      let val = parseInt(e.target.value, 10);
      if (isNaN(val)) return;
      if (val < min) val = min;
      if (val > max) val = max;
      
      slider.value = val;
      updateRangeFill(slider);
      if (storageKey !== 'fontSize') markAsCustomPreset();
      if (storageKey === 'bgOpacity' || storageKey === 'bgBlur') {
        updateThemePreview();
      }
      commitNumeric(storageKey, val);
    };

    input.addEventListener('input', handleInputChange);
    input.addEventListener('change', (e) => {
      let val = parseInt(e.target.value, 10);
      if (isNaN(val) || val < min) val = min;
      if (val > max) val = max;
      input.value = val;
      slider.value = val;
      updateRangeFill(slider);
      if (storageKey !== 'fontSize') markAsCustomPreset();
      if (storageKey === 'bgOpacity' || storageKey === 'bgBlur') {
        updateThemePreview();
      }
      commitNumeric(storageKey, val);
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
      if (color === 'custom') {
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
        updateThemePreview();
      }
      if (targetLangSelect) {
        if (checked) {
          targetLangSelect.value = 'match-yt';
    refreshAllCustomSelects();
        } else {
          chrome.storage.local.get({ targetLang: 'id' }, (res) => {
            const resolved = (res && res.targetLang && res.targetLang !== 'match-yt') ? res.targetLang : 'id';
            lastStoredTargetLang = resolved;
            setTargetLangSelectValue(targetLangSelect, resolved);
            refreshAllCustomSelects();
          });
        }
      }
      chrome.storage.local.set(payload);
      notifyActiveTab(payload);
    });
  }

  if (voiceSyncExtensionCheckbox) {
    voiceSyncExtensionCheckbox.addEventListener('change', (e) => {
      const checked = e.target.checked;
      chrome.storage.local.set({ voiceSyncExtension: checked });
      notifyActiveTab({ voiceSyncExtension: checked });
    });
  }

  if (voiceSyncYtInstantCheckbox) {
    voiceSyncYtInstantCheckbox.addEventListener('change', (e) => {
      const checked = e.target.checked;
      chrome.storage.local.set({ voiceSyncYtInstant: checked });
      notifyActiveTab({ voiceSyncYtInstant: checked });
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

  if (pendingPulseEnabledCheckbox) {
    pendingPulseEnabledCheckbox.addEventListener('change', (e) => {
      const checked = e.target.checked;
      chrome.storage.local.set({ pendingPulseEnabled: checked });
      notifyActiveTab({ pendingPulseEnabled: checked });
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
      lastAppliedPopupUiLang = nextUiLang;
      applyUiLanguage(nextUiLang);
      if (channelsCtl && typeof channelsCtl.renderChannelProfileUI === 'function') {
        channelsCtl.renderChannelProfileUI();
      }
      if (glossaryDrawer && glossaryDrawer.classList && glossaryDrawer.classList.contains('open') && glossaryCtl && typeof glossaryCtl.renderGlossaryDrawer === 'function') {
        glossaryCtl.renderGlossaryDrawer();
      }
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
        updateThemePreview();
        refreshAllCustomSelects();
        chrome.storage.local.set(payload);
        notifyActiveTab(payload);
      } else {
        // Selecting a target translation language automatically ensures Bypass Google is OFF
        lastStoredTargetLang = val;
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
      markAsCustomPreset();
      // Selecting Dual (Romaji + Translation) automatically disables Bypass Google in 1 click
      // and restores Target Language from 'match-yt' back to the stored real language.
      if (mode === 'dual') {
        payload.useNativeTranslation = false;
        if (useNativeTranslationCheckbox) useNativeTranslationCheckbox.checked = false;
        if (targetLangSelect && targetLangSelect.value === 'match-yt') {
          chrome.storage.local.get({ targetLang: 'id' }, (res) => {
            const realLang = (res && res.targetLang && res.targetLang !== 'match-yt') ? res.targetLang : 'id';
            setTargetLangSelectValue(targetLangSelect, realLang);
            lastStoredTargetLang = realLang;
            payload.targetLang = realLang;
            refreshDualOptionsUI();
            updateThemePreview();
            refreshAllCustomSelects();
            if (typeof refreshRateLimitStatusUI === 'function') refreshRateLimitStatusUI();
            chrome.storage.local.set(payload);
            notifyActiveTab(payload);
            if (typeof window.ImmerseTL_RefreshAsrBanner === 'function') setTimeout(window.ImmerseTL_RefreshAsrBanner, 350);
          });
          return;
        }
      }
      refreshDualOptionsUI();
      updateThemePreview();
      if (typeof refreshRateLimitStatusUI === 'function') refreshRateLimitStatusUI();
      chrome.storage.local.set(payload);
      notifyActiveTab(payload);
      if (typeof window.ImmerseTL_RefreshAsrBanner === 'function') setTimeout(window.ImmerseTL_RefreshAsrBanner, 350);
    });
  }

  if (dualTopTrackSelect) {
    dualTopTrackSelect.addEventListener('change', (e) => {
      const val = e.target.value;
      markAsCustomPreset();
      chrome.storage.local.set({ dualTopTrack: val });
      notifyActiveTab({ dualTopTrack: val });
      if (typeof window.ImmerseTL_RefreshAsrBanner === 'function') setTimeout(window.ImmerseTL_RefreshAsrBanner, 350);
    });
  }

  if (dualSwapOrderCheckbox) {
    dualSwapOrderCheckbox.addEventListener('change', (e) => {
      const checked = e.target.checked;
      markAsCustomPreset();
      updateThemePreview();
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

  // --- CUSTOM GLOSSARY DRAWER (delegated to popup/popup-glossary.js) ---

  if (animationLevelSelect) {
    animationLevelSelect.addEventListener('change', (e) => {
      const lvl = e.target.value;
      const payload = lvl !== 'typewriter'
        ? { animationLevel: lvl, typewriterEffect: false }
        : { animationLevel: lvl };
      if (lvl !== 'typewriter' && typewriterEffectCheckbox) {
        typewriterEffectCheckbox.checked = false;
      }
      markAsCustomPreset();
      chrome.storage.local.set(payload);
      notifyActiveTab(payload);
    });
  }

  // --- TYPOGRAPHY STUDIO, TEXT GRADIENT & SPEAKER COLOR ---
  if (fontFamilySelect) {
    fontFamilySelect.addEventListener('change', (e) => {
      const val = e.target.value;
      if (customFontNameInput) customFontNameInput.style.display = (val === 'custom') ? 'block' : 'none';
      updateThemePreview();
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
      updateThemePreview();
      markAsCustomPreset();
      chrome.storage.local.set({ customFontName: clean });
      notifyActiveTab({ customFontName: clean });
    });
  }
  if (fontWeightSlider) {
    fontWeightSlider.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      updateRangeFill(fontWeightSlider);
      if (fontWeightVal) fontWeightVal.textContent = String(val);
      updateThemePreview();
      markAsCustomPreset();
      chrome.storage.local.set({ fontWeight: val });
      notifyActiveTab({ fontWeight: val });
    });
  }
  if (letterSpacingSlider) {
    letterSpacingSlider.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      updateRangeFill(letterSpacingSlider);
      if (letterSpacingVal) letterSpacingVal.textContent = `${val}px`;
      updateThemePreview();
      markAsCustomPreset();
      chrome.storage.local.set({ letterSpacing: val });
      notifyActiveTab({ letterSpacing: val });
    });
  }
  if (subtitleLineHeightSlider) {
    subtitleLineHeightSlider.addEventListener('input', (e) => {
      const val = Math.round(Number(e.target.value) * 20) / 20;
      updateRangeFill(subtitleLineHeightSlider);
      if (subtitleLineHeightVal) subtitleLineHeightVal.textContent = val.toFixed(2);
      updateThemePreview(subtitleThemeSelect ? subtitleThemeSelect.value : 'default');
      markAsCustomPreset();
      chrome.storage.local.set({ subtitleLineHeight: val });
      notifyActiveTab({ subtitleLineHeight: val });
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
      markAsCustomPreset();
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
  if (subtitleMaxLinesSelect) {
    subtitleMaxLinesSelect.addEventListener('change', (e) => {
      const val = e.target.value;
      markAsCustomPreset();
      chrome.storage.local.set({ subtitleMaxLines: val });
      notifyActiveTab({ subtitleMaxLines: val });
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
  if (subtitleAnchorGroup) {
    subtitleAnchorGroup.addEventListener('click', (e) => {
      const btn = e.target && typeof e.target.closest === 'function' ? e.target.closest('.seg-btn[data-anchor-val]') : null;
      if (!btn) return;
      setSubtitleAnchorUI(btn.dataset.anchorVal);
      markAsCustomPreset();
      const patch = {
        subtitlePositionAnchor: currentSubtitleAnchor,
        dragY: 0,
        fullscreenDragY: 0,
        shortsDragY: 0
      };
      chrome.storage.local.set(patch);
      notifyActiveTab(patch);
    });
  }
  if (cinemaScrimEnabledCheckbox) {
    cinemaScrimEnabledCheckbox.addEventListener('change', (e) => {
      const checked = e.target.checked;
      markAsCustomPreset();
      chrome.storage.local.set({ cinemaScrimEnabled: checked });
      notifyActiveTab({ cinemaScrimEnabled: checked });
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

  // collapsedCardsCfg & applyCollapsedCardsState are declared above initial storage hydration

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
          const activePacks = [
            d.wuwaGlossaryEnabled === true ? 'wuwa' : null,
            d.genshinGlossaryEnabled === true ? 'genshin' : null,
            d.hsrGlossaryEnabled === true ? 'hsr' : null,
            d.zzzGlossaryEnabled === true ? 'zzz' : null,
            d.arknightsGlossaryEnabled === true ? 'arknights' : null
          ].filter(Boolean);
          const lines = [
            `ImmerseTL v${version}`,
            `TargetLang: ${d.targetLang || 'auto'} | UILang: ${d.uiLang || 'en'} | NativeYT: ${!!d.useNativeTranslation}`,
            `Mode: ${d.translateMode || 'default'} | Quality: ${d.translationQuality || 'balanced'} | MaxLines: ${d.subtitleMaxLines || 'auto'} | MinHold: ${d.minHoldTime || 'off'} | Delay: ${d.subtitleDelayMs || '0'}ms`,
            `Theme: ${d.subtitleTheme || 'default'} | Font: ${d.fontFamily || 'default'} | Anim: ${d.animationLevel || 'full'} | Anchor: ${d.subtitlePositionAnchor || 'bottom'} | LineHeight: ${d.subtitleLineHeight || 1.4} | Scrim: ${!!d.cinemaScrimEnabled} | Pulse: ${d.pendingPulseEnabled !== false}`,
            `Features: enabled=${d.isSubtitleOverlayEnabled !== false}, glow=${!!d.wordGlowEnabled}, emotion=${!!d.emotionDetection}, voiceSync=ext:${d.voiceSyncExtension !== false},yt:${d.voiceSyncYtInstant !== false}, glossary=${d.glossaryEnabled !== false} (custom=${Array.isArray(d.customGlossary) ? d.customGlossary.length : 0}, autoDetect=${d.autoDetectGlossaryPack !== false}, packs=[${activePacks.join(',')}])`,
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
          const copyPromise = typeof popupCore.copyTextToClipboard === 'function'
            ? popupCore.copyTextToClipboard(text)
            : Promise.resolve(false);
          copyPromise.then((ok) => { if (ok) onCopied(); });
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
      setSubtitleAnchorUI('bottom');
      chrome.storage.local.set({ subtitlePositionAnchor: 'bottom', dragX: 0, dragY: 0, fullscreenDragX: 0, fullscreenDragY: 0, shortsDragX: 0, shortsDragY: 0, historyDragX: 0, historyDragY: 0 }, () => {
        notifyActiveTab({ subtitlePositionAnchor: 'bottom', resetPos: true });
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
        defaults.customPresets = presetsCtl.getCustomPresets();
        defaults.customGlossary = glossaryCtl.getCustomList();
        defaults.channelProfiles = channelsCtl.getChannelProfiles();
        defaults.disabledChannels = channelsCtl.getDisabledChannels();
        chrome.storage.local.set(defaults, () => {
          syncPopupControls(defaults);
          notifyActiveTab(Object.assign({}, defaults, { resetPos: true }), true);
        });
      });
    });
  }

  // --- PER-CHANNEL AUTO PROFILE & BACKUP/RESTORE (delegated to popup/popup-channels.js) ---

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
  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.getAttribute('data-tab');
      if (targetTab) switchTab(targetTab);
    });
  });

  // --- LIVE RATE-LIMIT STATUS INDICATOR NEAR YT INSTANT CONTROLS (zero idle CPU / zero SW wakeup) ---
  (function initRateLimitStatusWidgets() {
    const mainStrip = document.getElementById('rateLimitStatusMain');
    const nativeStrip = document.getElementById('rateLimitStatusNative');
    const strips = [mainStrip, nativeStrip].filter(Boolean);
    if (strips.length === 0) return;

    const COOLDOWN_KEY = 'itlMirrorCooldowns';
    const YT_LIMIT_KEY = 'itlYtInstantLimit';
    const MIRROR_IDS = ['googleapis-gtx', 'clients5-dict', 'google-gtx'];

    let latestStatus = {
      ytInstant: { limited: false, status: 0, cooldownUntil: 0, estimated: false },
      extension: { limited: false, degraded: false, coolingMirrors: 0, totalMirrors: MIRROR_IDS.length, cooldownUntil: 0 }
    };
    let tickTimerId = null;

    function stopTick() {
      if (tickTimerId) {
        clearInterval(tickTimerId);
        tickTimerId = null;
      }
    }

    function ensureTickIfNeeded() {
      const now = Date.now();
      const ytActive = Boolean(latestStatus.ytInstant && latestStatus.ytInstant.limited && latestStatus.ytInstant.cooldownUntil > now);
      const extActive = Boolean(latestStatus.extension && latestStatus.extension.limited && latestStatus.extension.cooldownUntil > now);
      if (ytActive || extActive) {
        if (!tickTimerId) {
          tickTimerId = setInterval(() => {
            const tNow = Date.now();
            const ytStill = Boolean(latestStatus.ytInstant && latestStatus.ytInstant.limited && latestStatus.ytInstant.cooldownUntil > tNow);
            const extStill = Boolean(latestStatus.extension && latestStatus.extension.limited && latestStatus.extension.cooldownUntil > tNow);
            if (!ytStill && !extStill) {
              stopTick();
              loadStatusFromSession();
              return;
            }
            renderAllStrips();
          }, 1000);
        }
      } else {
        stopTick();
      }
    }

    function computeStatusFromSession(data) {
      const now = Date.now();
      const mirrorMap = (data && data[COOLDOWN_KEY] && typeof data[COOLDOWN_KEY] === 'object') ? data[COOLDOWN_KEY] : {};
      const activeUntils = [];
      for (let i = 0; i < MIRROR_IDS.length; i++) {
        const u = Number(mirrorMap[MIRROR_IDS[i]] || 0);
        if (u > now) activeUntils.push(u);
      }
      const extLimited = activeUntils.length >= MIRROR_IDS.length;
      const extCooldownUntil = activeUntils.length > 0 ? Math.min.apply(null, activeUntils) : 0;

      const ytRaw = (data && data[YT_LIMIT_KEY] && typeof data[YT_LIMIT_KEY] === 'object') ? data[YT_LIMIT_KEY] : null;
      const ytActive = Boolean(ytRaw && ytRaw.limited === true && Number(ytRaw.cooldownUntil) > now);

      return {
        ytInstant: {
          limited: ytActive,
          status: ytActive ? (Number(ytRaw.status) || 429) : 0,
          cooldownUntil: ytActive ? Number(ytRaw.cooldownUntil) : 0,
          estimated: ytActive ? (ytRaw.estimated !== false) : false
        },
        extension: {
          limited: extLimited,
          degraded: !extLimited && activeUntils.length > 0,
          coolingMirrors: activeUntils.length,
          totalMirrors: MIRROR_IDS.length,
          cooldownUntil: extLimited ? extCooldownUntil : 0
        }
      };
    }

    function formatCountdown(untilTs, estimated) {
      const rem = Math.max(0, untilTs - Date.now());
      const totalSec = Math.ceil(rem / 1000);
      if (totalSec <= 0) return '';
      const mins = Math.floor(totalSec / 60);
      const secs = totalSec % 60;
      const body = mins > 0 ? `${mins}m ${String(secs).padStart(2, '0')}s` : `${secs}s`;
      return estimated ? `~${body}` : body;
    }

    function switchToMode(useNative) {
      const payload = { useNativeTranslation: Boolean(useNative) };
      if (useNative) {
        if (useNativeTranslationCheckbox) useNativeTranslationCheckbox.checked = true;
        if (translateModeSelect && translateModeSelect.value === 'dual') {
          translateModeSelect.value = 'default';
          payload.translateMode = 'default';
          refreshDualOptionsUI();
          updateThemePreview();
        }
        if (targetLangSelect) {
          targetLangSelect.value = 'match-yt';
          refreshAllCustomSelects();
        }
      } else {
        if (useNativeTranslationCheckbox) useNativeTranslationCheckbox.checked = false;
        const resolved = (lastStoredTargetLang && lastStoredTargetLang !== 'match-yt') ? lastStoredTargetLang : 'id';
        payload.targetLang = resolved;
        if (targetLangSelect) {
          setTargetLangSelectValue(targetLangSelect, resolved);
          refreshAllCustomSelects();
        }
      }
      chrome.storage.local.set(payload);
      notifyActiveTab(payload);
      renderAllStrips();
    }

    const stripRefs = new Map();
    strips.forEach((el) => {
      stripRefs.set(el, {
        labelEl: el.querySelector('.rl-status-label'),
        actionBtn: el.querySelector('.rl-status-action'),
        subEl: el.querySelector('.rl-status-sub')
      });
    });

    function applyStripState(el, isNativeCard) {
      if (!el) return;
      const refs = stripRefs.get(el);
      const labelEl = refs ? refs.labelEl : el.querySelector('.rl-status-label');
      const actionBtn = refs ? refs.actionBtn : el.querySelector('.rl-status-action');
      const subEl = refs ? refs.subEl : el.querySelector('.rl-status-sub');
      if (!labelEl || !actionBtn || !subEl) return;

      const now = Date.now();
      const yt = latestStatus && latestStatus.ytInstant ? latestStatus.ytInstant : {};
      const ext = latestStatus && latestStatus.extension ? latestStatus.extension : {};
      const ytActive = Boolean(yt.limited && yt.cooldownUntil > now);
      const extActive = Boolean(ext.limited && ext.cooldownUntil > now);
      const extDegraded = Boolean(!extActive && ext.degraded);
      const isNativeActive = Boolean(useNativeTranslationCheckbox && useNativeTranslationCheckbox.checked);

      let stateClass = 'is-ready';
      let labelText = (isNativeCard || isNativeActive)
        ? (tr('rlStatusReady') || 'YT Instant: Ready')
        : (tr('rlStatusExtReady') || 'Translate Engine: Ready');
      let subText = '';
      let actionText = '';
      let actionType = '';

      let elTitle = '';
      if (ytActive && (isNativeCard || isNativeActive || !extActive)) {
        stateClass = 'is-yt-limited';
        const rem = formatCountdown(yt.cooldownUntil, yt.estimated !== false);
        const codeTag = (yt.status && yt.status >= 400) ? ` (${yt.status})` : '';
        labelText = `${tr('rlStatusYtLimited') || 'YT Instant limited'}${codeTag}${rem ? ' · ' + rem : ''}`;
        subText = tr('rlStatusYtHint') || 'YouTube timedtext quota hit — est. cooldown, auto-clears on recovery';
        if (isNativeActive) {
          actionText = tr('rateLimitSwitchExtBtn') || 'Switch to Extension';
          actionType = 'switch-extension';
        }
      } else if (extActive && !isNativeCard && !isNativeActive) {
        stateClass = 'is-ext-limited';
        const rem = formatCountdown(ext.cooldownUntil, false);
        labelText = `${tr('rlStatusExtLimited') || 'Extension Translate limited'}${rem ? ' · ' + rem : ''}`;
        subText = tr('rlStatusExtHint') || 'Google Translate cooldown — switch to YT Instant to keep watching';
        if (!isNativeActive) {
          actionText = tr('rateLimitSwitchBtn') || 'Switch to YT Instant';
          actionType = 'switch-yt-instant';
        }
      } else if (extDegraded && !isNativeCard && !isNativeActive) {
        elTitle = tr('rlStatusExtDegradedTooltip') || 'Backup translation server active';
      }

      if (stateClass === 'is-ready' && !subText && latestStatus.ccOff) {
        subText = tr('rlStatusNoCcHint') || 'Turn on YouTube CC (C) to start translating';
      }

      if (el.title !== elTitle) el.title = elTitle;
      const sig = `${stateClass}|${labelText}|${subText}|${actionType}|${actionText}|${elTitle}`;
      if (el.dataset && el.dataset.rlSig === sig) return;
      if (el.dataset) el.dataset.rlSig = sig;

      el.className = `rl-status-strip ${stateClass}`;
      labelEl.textContent = labelText;
      if (subText) {
        subEl.textContent = subText;
        subEl.style.display = 'block';
      } else {
        subEl.style.display = 'none';
      }
      if (actionType) {
        actionBtn.textContent = actionText;
        actionBtn.dataset.rlAction = actionType;
        actionBtn.style.display = 'inline-flex';
      } else {
        actionBtn.style.display = 'none';
        actionBtn.dataset.rlAction = '';
      }
    }

    function renderAllStrips() {
      applyStripState(mainStrip, false);
      applyStripState(nativeStrip, true);
      ensureTickIfNeeded();
    }

    function loadStatusFromSession() {
      try {
        if (chrome.storage && chrome.storage.session && typeof chrome.storage.session.get === 'function') {
          chrome.storage.session.get([COOLDOWN_KEY, YT_LIMIT_KEY], (data) => {
            if (chrome.runtime && chrome.runtime.lastError) {
              renderAllStrips();
              return;
            }
            latestStatus = computeStatusFromSession(data);
            renderAllStrips();
          });
          return;
        }
      } catch (e) {}
      renderAllStrips();
    }

    strips.forEach((el) => {
      const btn = el.querySelector('.rl-status-action');
      if (btn) {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const act = btn.dataset.rlAction;
          if (act === 'switch-extension') switchToMode(false);
          else if (act === 'switch-yt-instant') switchToMode(true);
        });
      }
    });

    if (useNativeTranslationCheckbox) {
      useNativeTranslationCheckbox.addEventListener('change', renderAllStrips);
    }
    if (targetLangSelect) {
      targetLangSelect.addEventListener('change', renderAllStrips);
    }
    if (uiLangSelect) {
      uiLangSelect.addEventListener('change', renderAllStrips);
    }
    if (chrome.storage && chrome.storage.onChanged && typeof chrome.storage.onChanged.addListener === 'function') {
      chrome.storage.onChanged.addListener((changes, namespace) => {
        if (namespace === 'session' && changes && (changes[COOLDOWN_KEY] || changes[YT_LIMIT_KEY])) {
          loadStatusFromSession();
        }
      });
    }

    refreshRateLimitStatusUI = renderAllStrips;
    loadStatusFromSession();
    window.addEventListener('unload', stopTick);
  })();

  (function initSessionTimingStepper() {
    const valEl = document.getElementById('timingOffsetValue');
    const minusBtn = document.getElementById('timingOffsetMinusBtn');
    const plusBtn = document.getElementById('timingOffsetPlusBtn');
    const resetBtn = document.getElementById('timingOffsetResetBtn');
    if (!valEl && !minusBtn && !plusBtn && !resetBtn) return;

    const applyTimingState = (formatted, offsetMs) => {
      const text = formatted || '0.00s';
      const isNonZero = typeof offsetMs === 'number'
        ? offsetMs !== 0
        : (text !== '0.00s' && text !== '+0.00s' && text !== '-0.00s');
      if (valEl) {
        valEl.textContent = text;
        valEl.classList.toggle('is-active', isNonZero);
      }
      if (resetBtn) {
        resetBtn.disabled = !isNonZero;
      }
    };

    const sendToActiveTab = (payload) => {
      if (typeof chrome === 'undefined' || !chrome.tabs || typeof chrome.tabs.query !== 'function') return;
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (!tabs || !tabs[0] || tabs[0].id === undefined) return;
        chrome.tabs.sendMessage(tabs[0].id, payload, (resp) => {
          if (chrome.runtime && chrome.runtime.lastError) return;
          if (resp && typeof resp.formatted === 'string') {
            applyTimingState(resp.formatted, resp.offsetMs);
          }
        });
      });
    };

    applyTimingState('0.00s', 0);
    sendToActiveTab({ action: 'getSessionTiming' });
    if (minusBtn) minusBtn.addEventListener('click', () => sendToActiveTab({ action: 'adjustSessionTiming', deltaMs: -250 }));
    if (plusBtn) plusBtn.addEventListener('click', () => sendToActiveTab({ action: 'adjustSessionTiming', deltaMs: 250 }));
    if (resetBtn) resetBtn.addEventListener('click', () => sendToActiveTab({ action: 'adjustSessionTiming', reset: true }));

    const mismatchBanner = document.getElementById('asrMismatchBanner');
    function refreshAsrMismatchBanner() {
      if (!mismatchBanner || typeof chrome === 'undefined' || !chrome.tabs || typeof chrome.tabs.query !== 'function') return;
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (!tabs || !tabs[0] || tabs[0].id === undefined) return;
        chrome.tabs.sendMessage(tabs[0].id, { action: 'getAsrMismatchStatus' }, (resp) => {
          if (chrome.runtime && chrome.runtime.lastError) return;
          const m = resp && resp.asrMismatch;
          const activeLangLower = String((m && m.activeLang) || '').toLowerCase();
          const shouldShow = Boolean(
            m &&
            m.mismatch === true &&
            m.hasJaTrack !== true &&
            m.activeLang &&
            (activeLangLower !== 'en' || m.onlyAutoEn === true)
          );
          if (shouldShow) {
            const tpl = (typeof tr === 'function' && tr('msgAsrMismatch'))
              || 'YouTube only provides auto-generated {lang} captions for this video — translation may be inaccurate.';
            mismatchBanner.textContent = tpl.replace('{lang}', String(m.activeLang).toUpperCase());
            mismatchBanner.style.display = 'block';
          } else {
            mismatchBanner.style.display = 'none';
          }
        });
      });
    }
    window.ImmerseTL_RefreshAsrBanner = refreshAsrMismatchBanner;
    refreshAsrMismatchBanner();
  })();

  const debouncedStorageWriter = (typeof window !== 'undefined' && window.ImmerseTL_DebouncedStorage && typeof window.ImmerseTL_DebouncedStorage.createDebouncedStorageWriter === 'function')
    ? window.ImmerseTL_DebouncedStorage.createDebouncedStorageWriter({
        storageSet: (patch) => {
          if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
            chrome.storage.local.set(patch);
          }
        },
        delayMs: 600
      })
    : null;
  if (debouncedStorageWriter && typeof window !== 'undefined') {
    window.ImmerseTL_PopupStorageWriter = debouncedStorageWriter;
  }

  // Release boot animation guard after initial paint settles
  if (typeof document !== 'undefined' && document.body && document.body.classList) {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          document.body.classList.remove('itl-booting');
        });
      });
    } else {
      document.body.classList.remove('itl-booting');
    }
  }
});
