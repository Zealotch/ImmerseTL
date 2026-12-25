const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const popupHtml = fs.readFileSync(path.join(__dirname, '../popup.html'), 'utf8');
const popupCss = fs.readFileSync(path.join(__dirname, '../popup.css'), 'utf8');

test('Popup UI Structure & Stage 1 Improvements', async (t) => {
  await t.test('CASE 1: Header contains main #enableSubtitle toggle alongside clean version label (without PRO badge)', () => {
    const headerMatch = popupHtml.match(/<div class="header">[\s\S]*?<div class="tab-bar">/);
    assert.ok(headerMatch, 'Header section should exist before tab-bar');
    assert.ok(headerMatch[0].includes('id="enableSubtitle"'), '#enableSubtitle should be inside .header');
    assert.ok(headerMatch[0].includes('id="headerVerLabel"'), 'Clean version label should exist in .header');
    assert.ok(!headerMatch[0].includes('badge-ver'), 'Fake PRO badge should be removed from .header');
  });

  await t.test('CASE 2: Features tab groups all feature controls into 3 sub-categories with floating info tooltips', () => {
    const featuresMatch = popupHtml.match(/<div id="tab-features"[\s\S]*?<!-- TAB [34]: TOOLS/);
    assert.ok(featuresMatch, 'tab-features section should exist');
    const sectionTitles = featuresMatch[0].match(/class="feature-section-title"/g) || [];
    assert.strictEqual(sectionTitles.length, 3, 'tab-features should have 3 feature-section-title headers');
    assert.ok(!featuresMatch[0].includes('id="enableSubtitle"'), '#enableSubtitle should not be duplicated in tab-features');
    assert.ok(!featuresMatch[0].includes('toggle-label-wrap'), 'Old multi-line toggle-label-wrap should be replaced by compact single-line rows');

    const badges = featuresMatch[0].match(/class="info-badge"/g) || [];
    const tooltips = featuresMatch[0].match(/class="info-tooltip\b[^"]*"/g) || [];
    assert.strictEqual(badges.length, 14, 'All 14 feature controls (13 toggles + subtitleDelayMs) should have an info-badge (i) trigger');
    assert.strictEqual(tooltips.length, 14, 'All 14 feature controls should have a floating info-tooltip');
  });

  await t.test('CASE 2B: Bottom controls use .tooltip-up to prevent viewport clipping and CSS hides tooltips until hover/focus', () => {
    for (const bottomHintKey of ['hintTranslateMode', 'hintEmotion', 'hintMangaSfx']) {
      const regex = new RegExp(`class="[^"]*tooltip-up[^"]*"[^>]*data-i18n="${bottomHintKey}"`);
      assert.ok(regex.test(popupHtml), `${bottomHintKey} should use .tooltip-up so it pops upward without clipping`);
    }
    assert.ok(popupCss.includes('.info-badge:hover + .info-tooltip'), 'CSS should reveal .info-tooltip on .info-badge:hover');
    assert.ok(popupCss.includes('.info-badge:focus-visible + .info-tooltip'), 'CSS should reveal .info-tooltip on keyboard focus-visible');
  });

  await t.test('CASE 3: Tools tab includes #resetAllBtn and .popup-footer', () => {
    const toolsMatch = popupHtml.match(/<div id="tab-tools"[\s\S]*?<!-- Custom Modal Dialogs/);
    assert.ok(toolsMatch, 'tab-tools section should exist');
    assert.ok(toolsMatch[0].includes('id="resetAllBtn"'), '#resetAllBtn should exist in tab-tools');
    assert.ok(toolsMatch[0].includes('class="popup-footer"'), '.popup-footer should exist in tab-tools');
  });

  await t.test('CASE 4: popup.js updates themePreview on bgOpacity/bgBlur and resets to defaults on #resetAllBtn', () => {
    const elements = new Map();
    const docListeners = {};

    function makeEl(id, tag = 'DIV') {
      const listeners = {};
      const classes = new Set();
      const el = {
        id,
        tagName: tag,
        value: '',
        checked: false,
        innerHTML: '',
        textContent: '',
        options: [],
        selectedIndex: 0,
        style: {
          backgroundColor: '',
          background: '',
          backdropFilter: '',
          webkitBackdropFilter: '',
          display: '',
          color: ''
        },
        classList: {
          add: (...c) => c.forEach(x => classes.add(x)),
          remove: (...c) => c.forEach(x => classes.delete(x)),
          contains: (c) => classes.has(c)
        },
        get className() { return Array.from(classes).join(' '); },
        set className(v) { classes.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach(c => classes.add(c)); },
        addEventListener: (ev, fn) => {
          listeners[ev] = listeners[ev] || [];
          listeners[ev].push(fn);
        },
        removeEventListener: (ev, fn) => {
          if (listeners[ev]) listeners[ev] = listeners[ev].filter(f => f !== fn);
        },
        dispatchEvent: (ev, eventObj = { target: el }) => {
          (listeners[ev] || []).forEach(fn => fn(eventObj));
        },
        querySelector: (sel) => sel === '.theme-preview-text' ? makeEl('previewText') : null,
        appendChild: () => {},
        click: () => {}
      };
      elements.set(id, el);
      return el;
    }

    const requiredIds = [
      'presetDropdown', 'myPresetsGroup', 'savePresetBtn', 'renamePresetBtn', 'deletePresetBtn',
      'fontSize', 'fontSizeInput', 'bgOpacity', 'bgOpacityInput', 'bgBlur', 'bgBlurInput',
      'fontColor', 'customColorPicker', 'colorPreviewDot', 'subtitleTheme', 'animationLevel',
      'themePreview', 'enableSubtitle', 'useNativeTranslation', 'showHistory', 'isFreeFloating',
      'wordGlowEnabled', 'autoEmojiEnabled', 'typewriterEffect', 'emotionDetection', 'mangaSfxEnabled',
      'openShortcutsBtn', 'resetPosBtn', 'resetAllBtn', 'target-lang', 'translate-mode',
      'customModalOverlay', 'modalMessage', 'modalInput', 'modalBtnCancel', 'modalBtnConfirm'
    ];
    requiredIds.forEach(id => makeEl(id));

    let storedData = {
      fontSize: 40,
      bgOpacity: 80,
      bgBlur: 12,
      subtitleTheme: 'sakura',
      customPresets: { custom_1: { key: 'custom_1', name: 'MyPreset', settings: {} } }
    };
    const sentMessages = [];

    global.window = {};
    global.document = {
      addEventListener: (ev, fn) => { docListeners[ev] = docListeners[ev] || []; docListeners[ev].push(fn); },
      getElementById: (id) => elements.get(id) || null,
      querySelectorAll: () => [],
      createElement: () => makeEl('dyn')
    };
    global.chrome = {
      i18n: { getMessage: () => '' },
      storage: {
        local: {
          get: (defaults, cb) => cb(Object.assign({}, defaults, storedData)),
          set: (payload, cb) => {
            storedData = Object.assign({}, storedData, payload);
            if (cb) cb();
          }
        }
      },
      tabs: {
        query: (q, cb) => cb([{ id: 1 }]),
        sendMessage: (id, msg, cb) => { sentMessages.push(msg); if (cb) cb(); }
      }
    };

    require('../common.js');
    require('../popup.js');

    // Trigger DOMContentLoaded
    (docListeners['DOMContentLoaded'] || []).forEach(fn => fn());

    // 1. Verify bgOpacity slider updates themePreview live on default theme (non-default themes use theme CSS)
    const themeSelect = elements.get('subtitleTheme');
    const themePreview = elements.get('themePreview');
    const bgOpacitySlider = elements.get('bgOpacity');
    themeSelect.value = 'default';
    themeSelect.dispatchEvent('change', { target: themeSelect });
    bgOpacitySlider.value = '25';
    bgOpacitySlider.dispatchEvent('input', { target: bgOpacitySlider });
    assert.ok(themePreview.style.background.includes('0.25'), 'themePreview background should reflect live bgOpacity on default theme');
    themeSelect.value = 'sakura';
    themeSelect.dispatchEvent('change', { target: themeSelect });
    assert.strictEqual(themePreview.style.background, '', 'non-default theme preview should not apply inline bgOpacity background');

    // 2. Verify resetAllBtn opens modal and resets settings while keeping customPresets
    const resetAllBtn = elements.get('resetAllBtn');
    resetAllBtn.dispatchEvent('click');
    assert.ok(elements.get('customModalOverlay').classList.contains('show'), 'Confirmation modal should open');

    elements.get('modalBtnConfirm').dispatchEvent('click');
    assert.strictEqual(storedData.fontSize, window.ImmerseTL_Common.DEFAULT_SETTINGS.fontSize);
    assert.strictEqual(storedData.subtitleTheme, window.ImmerseTL_Common.DEFAULT_SETTINGS.subtitleTheme);
    assert.ok(storedData.customPresets.custom_1, 'Custom presets should be preserved on settings reset');
    assert.ok(sentMessages.some(m => m.settings && m.settings.resetPos === true), 'Active tab should receive reset payload');
  });
});
