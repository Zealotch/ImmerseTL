// popup/popup-presets.js - Built-in & Custom Presets + Share Code Import/Export

(function () {
  const root = (typeof window !== 'undefined') ? window : globalThis;
  root.ImmerseTL_Popup = root.ImmerseTL_Popup || {};

  function initPresets(deps) {
    const {
      commonApi,
      PRESETS,
      PRESET_ICONS,
      tr,
      showToast,
      showCustomModal,
      notifyActiveTab,
      captureCurrentSettings,
      applySettingsToUI,
      refreshCustomSelects,
      onImportGlossaryEntries,
      elements = {}
    } = deps || {};

    const {
      presetDropdown,
      myPresetsGroup,
      savePresetBtn,
      sharePresetBtn,
      importShareCodeBtn,
      renamePresetBtn,
      deletePresetBtn
    } = elements;

    let customPresets = {};

    const STARTER_PRESET_KEYS = new Set(['minimal', 'accessibility', 'cinema']);

    function populateCustomPresetsUI() {
      if (!myPresetsGroup) return;
      myPresetsGroup.textContent = '';
      const entries = Object.entries(customPresets);
      if (entries.length === 0) {
        const hintOpt = document.createElement('option');
        hintOpt.value = '';
        hintOpt.disabled = true;
        if (hintOpt.dataset) hintOpt.dataset.emptyHint = 'true';
        else if (typeof hintOpt.setAttribute === 'function') hintOpt.setAttribute('data-empty-hint', 'true');
        hintOpt.textContent = (typeof tr === 'function' && tr('msgNoSavedPresets')) || 'No saved presets yet — click + to save';
        myPresetsGroup.appendChild(hintOpt);
      } else {
        for (const [key, preset] of entries) {
          const option = document.createElement('option');
          option.value = key;
          option.textContent = preset.name;
          myPresetsGroup.appendChild(option);
        }
      }
      if (typeof refreshCustomSelects === 'function') {
        refreshCustomSelects();
      }
    }

    function updatePresetUI(presetKey) {
      const isValidPreset = presetKey && presetKey !== 'custom' && (
        (PRESETS && Object.prototype.hasOwnProperty.call(PRESETS, presetKey) && STARTER_PRESET_KEYS.has(presetKey)) ||
        (customPresets && Object.prototype.hasOwnProperty.call(customPresets, presetKey))
      );
      const nextKey = isValidPreset ? presetKey : 'custom';
      let valueChanged = false;
      if (presetDropdown) {
        valueChanged = presetDropdown.value !== nextKey;
        presetDropdown.value = nextKey;
      }
      if (deletePresetBtn && renamePresetBtn) {
        if (nextKey !== 'custom' && customPresets[nextKey]) {
          deletePresetBtn.style.display = 'inline-flex';
          renamePresetBtn.style.display = 'inline-flex';
        } else {
          deletePresetBtn.style.display = 'none';
          renamePresetBtn.style.display = 'none';
        }
      }
      if (valueChanged && typeof refreshCustomSelects === 'function') {
        refreshCustomSelects();
      }
    }

    function markAsCustomPreset() {
      updatePresetUI('custom');
      chrome.storage.local.set({ activePreset: 'custom' });
      notifyActiveTab({ activePreset: 'custom' });
    }

    function applyPreset(presetKey) {
      let preset = (PRESETS && PRESETS[presetKey]) ? PRESETS[presetKey] : null;
      if (!preset && customPresets && customPresets[presetKey]) {
        preset = customPresets[presetKey];
      }
      if (!preset) return;

      const s = Object.assign({ textGradient: 'none' }, preset.settings);
      delete s.fontSize;
      if (s.translateMode === 'dual') {
        s.useNativeTranslation = false;
      }

      if (typeof applySettingsToUI === 'function') {
        applySettingsToUI(s);
      }
      updatePresetUI(presetKey);

      const batchPayload = Object.assign({}, s, { activePreset: presetKey });
      chrome.storage.local.set(batchPayload, () => {
        notifyActiveTab(batchPayload, true);
      });
    }

    if (presetDropdown) {
      presetDropdown.addEventListener('change', (e) => {
        const presetKey = e.target.value;
        if (presetKey !== 'custom') {
          applyPreset(presetKey);
        }
      });
    }

    if (savePresetBtn) {
      savePresetBtn.addEventListener('click', () => {
        showCustomModal({
          type: 'prompt',
          message: tr('promptPresetName') || 'Enter a name for the new preset:'
        }, (name) => {
          if (!name || !name.trim()) return;
          if (Object.keys(customPresets).length >= 30) {
            showToast('⚠️ ' + (tr('msgPresetLimitReached') || 'Maximum 30 custom presets reached'));
            return;
          }
          const key = 'custom_' + Date.now();
          const settings = typeof captureCurrentSettings === 'function' ? captureCurrentSettings(true) : {};
          delete settings.disabledChannels;
          customPresets[key] = { key, name: name.trim(), icon: '', settings };
          chrome.storage.local.set({ customPresets }, () => {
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
              settings: typeof captureCurrentSettings === 'function' ? captureCurrentSettings(false) : {}
            };
        if (payload.settings && typeof payload.settings === 'object') {
          delete payload.settings.disabledChannels;
        }
        const code = commonApi.encodeShareCode('preset', payload);
        const coreApi = window.ImmerseTL_Popup && window.ImmerseTL_Popup.core;
        if (coreApi && typeof coreApi.copyTextToClipboard === 'function') {
          coreApi.copyTextToClipboard(code)
            .then((ok) => { if (ok) showToast('✓ ' + (tr('msgCodeCopied') || 'Share code copied!')); });
        }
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
            if (Object.keys(customPresets).length >= 30) {
              showToast('⚠️ ' + (tr('msgPresetLimitReached') || 'Maximum 30 custom presets reached'));
              return;
            }
            const key = 'custom_' + Date.now();
            const baseStyleDefaults = {};
            const defs = (commonApi && commonApi.DEFAULT_SETTINGS) ? commonApi.DEFAULT_SETTINGS : {};
            const presetStyleKeys = [
              'subtitleTheme', 'fontColor', 'textGradient', 'bgOpacity', 'bgBlur',
              'translateMode', 'dualTopTrack', 'dualSwapOrder', 'dualBlurTranslation', 'dualRefScale', 'dualRefColor',
              'animationLevel', 'fontFamily', 'customFontName', 'fontWeight', 'letterSpacing', 'subtitleLineHeight',
              'speakerColorEnabled', 'subtitleAlign', 'subtitlePositionAnchor', 'subtitleMaxWidth', 'subtitleMaxLines',
              'subtitleRadius', 'subtitleTexture', 'cinemaScrimEnabled'
            ];
            presetStyleKeys.forEach((k) => { if (defs[k] !== undefined) baseStyleDefaults[k] = defs[k]; });
            if (decoded.settings && decoded.settings.subtitleTheme === 'invisible' && Array.isArray(commonApi.INVISIBLE_FX_KEYS)) {
              commonApi.INVISIBLE_FX_KEYS.forEach((k) => { if (defs[k] !== undefined) baseStyleDefaults[k] = defs[k]; });
            }
            const mergedSettings = Object.assign(baseStyleDefaults, decoded.settings || {});
            customPresets[key] = { key, name: decoded.name, icon: decoded.icon, settings: mergedSettings };
            chrome.storage.local.set({ customPresets }, () => {
              populateCustomPresetsUI();
              applyPreset(key);
              showToast('✓ ' + (tr('msgPresetCodeImported') || 'Preset imported & applied!'));
            });
          } else if (decoded.kind === 'glossary') {
            if (typeof onImportGlossaryEntries === 'function') {
              onImportGlossaryEntries(decoded.entries);
            }
            showToast('✓ ' + (tr('msgGlossaryCodeImported') || 'Glossary merged from code!'));
          }
        });
      });
    }

    if (renamePresetBtn) {
      renamePresetBtn.addEventListener('click', () => {
        const key = presetDropdown ? presetDropdown.value : '';
        if (key && customPresets[key]) {
          showCustomModal({
            type: 'prompt',
            message: tr('promptRenamePreset') || 'Rename this preset:',
            defaultValue: customPresets[key].name
          }, (newName) => {
            if (newName && newName.trim()) {
              customPresets[key].name = newName.trim();
              chrome.storage.local.set({ customPresets }, () => {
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
        const key = presetDropdown ? presetDropdown.value : '';
        if (key && customPresets[key]) {
          showCustomModal({
            type: 'confirm',
            message: tr('confirmDeletePreset', { name: customPresets[key].name }) || `Delete preset "${customPresets[key].name}"?`
          }, (confirmed) => {
            if (confirmed) {
              delete customPresets[key];
              chrome.storage.local.set({ customPresets }, () => {
                populateCustomPresetsUI();
                markAsCustomPreset();
              });
            }
          });
        }
      });
    }

    function setCustomPresets(next) {
      customPresets = (next && typeof next === 'object') ? Object.assign({}, next) : {};
      populateCustomPresetsUI();
    }

    return {
      populateCustomPresetsUI,
      updatePresetUI,
      markAsCustomPreset,
      applyPreset,
      setCustomPresets,
      getCustomPresets: () => Object.assign({}, customPresets)
    };
  }

  root.ImmerseTL_Popup.initPresets = initPresets;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { initPresets };
  }
})();
