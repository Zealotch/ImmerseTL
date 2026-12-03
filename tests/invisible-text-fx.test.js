const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

// ---------- Shared mock DOM for overlay + popup ----------
function createEl(id = '') {
  const listeners = {};
  const classes = new Set();
  const styleProps = new Map();
  const el = {
    id,
    tagName: 'DIV',
    isConnected: true,
    value: '',
    checked: false,
    hidden: false,
    innerHTML: '',
    textContent: '',
    options: [],
    selectedIndex: 0,
    children: [],
    parentElement: null,
    style: {
      opacity: '1',
      display: '',
      color: '',
      background: '',
      setProperty: (k, v) => styleProps.set(k, String(v)),
      getPropertyValue: (k) => styleProps.get(k) || ''
    },
    classList: {
      add: (...c) => c.forEach((x) => classes.add(x)),
      remove: (...c) => c.forEach((x) => classes.delete(x)),
      contains: (c) => classes.has(c)
    },
    get className() { return Array.from(classes).join(' '); },
    set className(v) { classes.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
    appendChild: (c) => { c.parentElement = el; el.children.push(c); return c; },
    insertBefore: (c) => { c.parentElement = el; el.children.unshift(c); return c; },
    remove: () => { el.isConnected = false; },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
    removeEventListener: () => {},
    dispatchEvent: (ev, obj = { target: el }) => { (listeners[ev] || []).forEach((fn) => fn(obj)); },
    click: () => {}
  };
  return el;
}

// ---------- 1. Pure builder + validation ----------
test('Invisible theme Text Outline & Shadow — builder & validation', async (t) => {
  global.window = {};
  const common = require('../common.js');

  await t.test('CASE 1: defaults produce a readable Outline + Shadow (outline width is doubled for paint-order)', () => {
    const fx = common.buildInvisibleTextFx(common.DEFAULT_SETTINGS);
    assert.strictEqual(fx.enabled, true);
    assert.strictEqual(fx.strokeWidth, '4px', '2px visible outline = 4px stroke with paint-order: stroke fill');
    assert.strictEqual(fx.strokeColor, 'rgba(0, 0, 0, 1)');
    assert.strictEqual(fx.textShadow.split('), ').length, 2, 'Strength 2 stacks 2 shadow layers');
    assert.ok(fx.textShadow.startsWith('2px 2px 6px rgba(0, 0, 0, 0.9)'));
  });

  await t.test('CASE 2: Style outline-only / shadow-only / disabled each strip the other effect', () => {
    const outlineOnly = common.buildInvisibleTextFx({ invisibleFxStyle: 'outline' });
    assert.strictEqual(outlineOnly.textShadow, 'none');
    assert.strictEqual(outlineOnly.strokeWidth, '4px');

    const shadowOnly = common.buildInvisibleTextFx({ invisibleFxStyle: 'shadow' });
    assert.strictEqual(shadowOnly.strokeWidth, '0px');
    assert.notStrictEqual(shadowOnly.textShadow, 'none');

    const off = common.buildInvisibleTextFx({ invisibleFxEnabled: false });
    assert.strictEqual(off.textShadow, 'none');
    assert.strictEqual(off.strokeWidth, '0px');
  });

  await t.test('CASE 3: Advanced values (width, color, opacity, blur, offsets, strength) are reflected exactly', () => {
    const fx = common.buildInvisibleTextFx({
      invisibleOutlineWidth: 3,
      invisibleOutlineColor: '#ff0000',
      invisibleOutlineOpacity: 50,
      invisibleShadowBlur: 10,
      invisibleShadowOffsetX: -4,
      invisibleShadowOffsetY: 5,
      invisibleShadowStrength: 3,
      invisibleShadowColor: '#0000ff',
      invisibleShadowOpacity: 40
    });
    assert.strictEqual(fx.strokeWidth, '6px');
    assert.strictEqual(fx.strokeColor, 'rgba(255, 0, 0, 0.5)');
    assert.strictEqual(fx.textShadow, Array(3).fill('-4px 5px 10px rgba(0, 0, 255, 0.4)').join(', '));
  });

  await t.test('CASE 4: Zero thickness / zero opacity drop the effect instead of emitting invisible junk', () => {
    assert.strictEqual(common.buildInvisibleTextFx({ invisibleOutlineWidth: 0 }).strokeWidth, '0px');
    assert.strictEqual(common.buildInvisibleTextFx({ invisibleShadowOpacity: 0 }).textShadow, 'none');
  });

  await t.test('CASE 5: validateSettings clamps ranges, whitelists style, and rejects bad colors', () => {
    const v = common.validateSettings({
      invisibleFxEnabled: 'yes',
      invisibleFxStyle: 'glitter',
      invisibleOutlineWidth: 99,
      invisibleOutlineOpacity: -5,
      invisibleShadowBlur: 1000,
      invisibleShadowOffsetX: -99,
      invisibleShadowOffsetY: 99,
      invisibleShadowStrength: 0,
      invisibleShadowOpacity: 250,
      invisibleOutlineColor: 'red',
      invisibleShadowColor: '#12345'
    });
    assert.strictEqual(v.invisibleFxEnabled, common.DEFAULT_SETTINGS.invisibleFxEnabled);
    assert.strictEqual(v.invisibleFxStyle, 'both');
    assert.strictEqual(v.invisibleOutlineWidth, 8);
    assert.strictEqual(v.invisibleOutlineOpacity, 0);
    assert.strictEqual(v.invisibleShadowBlur, 30);
    assert.strictEqual(v.invisibleShadowOffsetX, -12);
    assert.strictEqual(v.invisibleShadowOffsetY, 12);
    assert.strictEqual(v.invisibleShadowStrength, 1);
    assert.strictEqual(v.invisibleShadowOpacity, 100);
    assert.strictEqual(v.invisibleOutlineColor, '#000000');
    assert.strictEqual(v.invisibleShadowColor, '#000000');

    const empty = common.validateSettings({});
    common.INVISIBLE_FX_KEYS.forEach((k) => assert.strictEqual(empty[k], common.DEFAULT_SETTINGS[k], `${k} falls back to default`));
  });
});

// ---------- 2. CSS + HTML structure ----------
test('Invisible theme Text Outline & Shadow — CSS & popup markup', async (t) => {
  await t.test('CASE 6: styles.css drives .theme-invisible via CSS variables and leaves other themes untouched', () => {
    const css = read('styles.css');
    assert.ok(css.includes('var(--itl-invis-shadow'));
    assert.ok(css.includes('-webkit-text-stroke: var(--itl-invis-stroke-width'));
    assert.ok(css.includes('paint-order: stroke fill'));
    const usages = css.split('--itl-invis-stroke-width').length - 1;
    assert.strictEqual(usages, 1, 'stroke var is only consumed once (by .theme-invisible)');
  });

  await t.test('CASE 7: popup.html has a hidden-by-default Invisible-only card with all advanced controls', () => {
    const html = read('popup.html');
    const css = read('popup.css');
    assert.match(css, /#invisibleFxGroup\s*\{\s*display:\s*none;/);
    assert.match(css, /#invisibleFxGroup\.visible\s*\{\s*display:\s*flex;/);
    const ids = [
      'invisibleFxEnabled', 'invisibleFxStyle', 'invisibleOutlineWidth', 'invisibleOutlineOpacity', 'invisibleOutlineColor',
      'invisibleShadowBlur', 'invisibleShadowOffsetX', 'invisibleShadowOffsetY', 'invisibleShadowStrength',
      'invisibleShadowOpacity', 'invisibleShadowColor', 'invisibleFxReset'
    ];
    ids.forEach((id) => assert.ok(html.includes(`id="${id}"`), `#${id} exists`));
    assert.ok(html.includes('data-i18n="hintInvisibleFx"'), 'card has an info tooltip');
  });

  await t.test('CASE 8: HTML range limits equal common.js limits (no drift)', () => {
    const html = read('popup.html');
    const { INVISIBLE_FX_LIMITS } = require('../common.js');
    for (const [key, lim] of Object.entries(INVISIBLE_FX_LIMITS)) {
      const m = html.match(new RegExp(`id="${key}" min="(-?\\d+)" max="(-?\\d+)"`));
      assert.ok(m, `${key} range exists`);
      assert.strictEqual(Number(m[1]), lim.min, `${key} min`);
      assert.strictEqual(Number(m[2]), lim.max, `${key} max`);
    }
  });

  await t.test('CASE 9: all new strings exist in all 5 languages', () => {
    const locales = require('../locales.js');
    const keys = Object.keys(locales.UI_DICT.en).filter((k) => /ifx|InvisibleFx/i.test(k));
    assert.ok(keys.length >= 18, 'expected 18 FX strings');
    for (const lang of locales.SUPPORTED_UI_LANGS) {
      keys.forEach((k) => assert.ok(locales.UI_DICT[lang][k], `${lang}.${k}`));
    }
  });
});

// ---------- 3. Overlay live-sync ----------
test('Invisible theme Text Outline & Shadow — overlay live sync', async (t) => {
  const byId = new Map();
  const body = createEl('body');
  const docEl = createEl('html');
  let store = {};

  global.window = { ImmerseTL: {} };
  global.NodeFilter = { SHOW_TEXT: 1, FILTER_ACCEPT: 1, FILTER_REJECT: 2 };
  global.document = {
    documentElement: docEl,
    body,
    createElement: () => {
      const el = createEl();
      let _id = '';
      Object.defineProperty(el, 'id', {
        get: () => _id,
        set: (v) => { _id = v; if (v) byId.set(v, el); }
      });
      return el;
    },
    getElementById: (id) => byId.get(id) || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    createTreeWalker: () => ({ nextNode: () => null })
  };
  global.chrome = {
    runtime: { id: 'x', lastError: null, onMessage: { addListener: () => {} } },
    storage: {
      local: { get: (d, cb) => cb(Object.assign({}, d, store)), set: () => {} },
      onChanged: { addListener: () => {} }
    }
  };
  // fresh module graph bound to this window
  Object.keys(require.cache).forEach((k) => { if (/ImmerseTL[\\/](common|content[\\/](settings|overlay))\.js$/.test(k)) delete require.cache[k]; });
  require('../common.js');
  require('../content/settings.js');
  require('../content/overlay.js');
  const ITL = global.window.ImmerseTL;

  await t.test('CASE 10: overlay publishes outline/shadow CSS variables from saved settings', () => {
    store = { subtitleTheme: 'invisible', invisibleOutlineWidth: 4, invisibleOutlineColor: '#ff00ff' };
    ITL.overlay.create();
    const style = ITL.overlay.element.style;
    assert.strictEqual(style.getPropertyValue('--itl-invis-stroke-width'), '8px');
    assert.strictEqual(style.getPropertyValue('--itl-invis-stroke-color'), 'rgba(255, 0, 255, 1)');
    assert.ok(style.getPropertyValue('--itl-invis-shadow').includes('rgba(0, 0, 0, 0.9)'));
  });

  await t.test('CASE 11: live patches (popup -> tab) update variables instantly, incl. disabling and style switch', () => {
    const style = ITL.overlay.element.style;

    ITL.applySettingsPatch({ invisibleShadowBlur: 20, invisibleShadowColor: '#112233' });
    assert.ok(style.getPropertyValue('--itl-invis-shadow').includes('20px rgba(17, 34, 51, 0.9)'));

    ITL.applySettingsPatch({ invisibleFxStyle: 'shadow' });
    assert.strictEqual(style.getPropertyValue('--itl-invis-stroke-width'), '0px');

    ITL.applySettingsPatch({ invisibleFxStyle: 'outline' });
    assert.strictEqual(style.getPropertyValue('--itl-invis-shadow'), 'none');
    assert.strictEqual(style.getPropertyValue('--itl-invis-stroke-width'), '8px');

    ITL.applySettingsPatch({ invisibleFxEnabled: false });
    assert.strictEqual(style.getPropertyValue('--itl-invis-shadow'), 'none');
    assert.strictEqual(style.getPropertyValue('--itl-invis-stroke-width'), '0px');
  });
});

// ---------- 4. Popup behaviour ----------
test('Invisible theme Text Outline & Shadow — popup card behaviour', async (t) => {
  const elements = new Map();
  const docListeners = {};
  const reg = (id) => { const el = createEl(id); elements.set(id, el); return el; };

  const ids = [
    'presetDropdown', 'myPresetsGroup', 'savePresetBtn', 'renamePresetBtn', 'deletePresetBtn',
    'fontSize', 'fontSizeInput', 'bgOpacity', 'bgOpacityInput', 'bgBlur', 'bgBlurInput',
    'fontColor', 'customColorPicker', 'colorPreviewDot', 'subtitleTheme', 'animationLevel',
    'themePreview', 'enableSubtitle', 'useNativeTranslation', 'showHistory', 'isFreeFloating',
    'wordGlowEnabled', 'autoEmojiEnabled', 'typewriterEffect', 'emotionDetection', 'mangaSfxEnabled',
    'openShortcutsBtn', 'resetPosBtn', 'resetAllBtn', 'target-lang', 'translate-mode',
    'customModalOverlay', 'modalMessage', 'modalInput', 'modalBtnCancel', 'modalBtnConfirm',
    'invisibleFxGroup', 'invisibleFxBody', 'invisibleFxEnabled', 'invisibleFxStyle', 'ifxOutlineSection', 'ifxShadowSection',
    'invisibleOutlineWidth', 'invisibleOutlineOpacity', 'invisibleOutlineColor',
    'invisibleShadowBlur', 'invisibleShadowOffsetX', 'invisibleShadowOffsetY', 'invisibleShadowStrength',
    'invisibleShadowOpacity', 'invisibleShadowColor', 'invisibleFxReset'
  ];
  ids.forEach(reg);
  const previewText = createEl('previewText');
  elements.get('themePreview').querySelector = (s) => (s === '.theme-preview-text' ? previewText : null);

  let stored = { subtitleTheme: 'invisible', fontColor: '#ffffff' };
  const sent = [];

  global.window = {};
  global.document = {
    addEventListener: (ev, fn) => { (docListeners[ev] = docListeners[ev] || []).push(fn); },
    getElementById: (id) => elements.get(id) || null,
    querySelectorAll: () => [],
    createElement: () => createEl('dyn')
  };
  global.chrome = {
    i18n: { getMessage: () => '' },
    storage: {
      local: {
        get: (d, cb) => cb(Object.assign({}, d, stored)),
        set: (p, cb) => { stored = Object.assign({}, stored, p); if (cb) cb(); }
      }
    },
    tabs: {
      query: (q, cb) => cb([{ id: 1, active: true }]),
      sendMessage: (id, msg, cb) => { sent.push(msg); if (cb) cb(); }
    }
  };
  Object.keys(require.cache).forEach((k) => { if (/ImmerseTL[\\/](common|popup)\.js$/.test(k)) delete require.cache[k]; });
  require('../common.js');
  require('../popup.js');
  (docListeners.DOMContentLoaded || []).forEach((fn) => fn());

  const group = () => elements.get('invisibleFxGroup');

  await t.test('CASE 12: card is visible with Invisible theme and hides for every other theme', () => {
    assert.ok(group().classList.contains('visible'), 'visible when theme is invisible');
    assert.strictEqual(elements.get('invisibleOutlineWidth').value, 2, 'controls mirror defaults');

    const select = elements.get('subtitleTheme');
    select.value = 'sakura';
    select.dispatchEvent('change', { target: select });
    assert.ok(!group().classList.contains('visible'), 'hidden for sakura');
    assert.strictEqual(previewText.style.webkitTextStroke, '', 'preview FX cleared for non-invisible themes');

    select.value = 'invisible';
    select.dispatchEvent('change', { target: select });
    assert.ok(group().classList.contains('visible'), 'visible again');
    assert.strictEqual(previewText.style.webkitTextStroke, '4px rgba(0, 0, 0, 1)', 'live preview shows outline');
  });

  await t.test('CASE 13: moving a control saves, notifies the tab, updates preview and marks preset as custom', () => {
    sent.length = 0;
    const width = elements.get('invisibleOutlineWidth');
    width.value = '5';
    width.dispatchEvent('input', { target: width });
    assert.strictEqual(stored.invisibleOutlineWidth, 5);
    assert.ok(sent.some((m) => m.settings && m.settings.invisibleOutlineWidth === 5), 'tab receives patch');
    assert.strictEqual(stored.activePreset, 'custom');
    assert.strictEqual(previewText.style.webkitTextStroke, '10px rgba(0, 0, 0, 1)');

    const color = elements.get('invisibleShadowColor');
    color.value = '#00ff00';
    color.dispatchEvent('input', { target: color });
    assert.strictEqual(stored.invisibleShadowColor, '#00ff00');
    assert.ok(previewText.style.textShadow.includes('rgba(0, 255, 0, 0.9)'));
  });

  await t.test('CASE 14: toggle dims controls; Style hides the unused section; Reset restores defaults', () => {
    const toggle = elements.get('invisibleFxEnabled');
    toggle.checked = false;
    toggle.dispatchEvent('change', { target: toggle });
    assert.strictEqual(stored.invisibleFxEnabled, false);
    assert.ok(elements.get('invisibleFxBody').classList.contains('disabled'));
    assert.strictEqual(previewText.style.textShadow, 'none');
    toggle.checked = true;
    toggle.dispatchEvent('change', { target: toggle });
    assert.ok(!elements.get('invisibleFxBody').classList.contains('disabled'));

    const style = elements.get('invisibleFxStyle');
    style.value = 'shadow';
    style.dispatchEvent('change', { target: style });
    assert.strictEqual(elements.get('ifxOutlineSection').hidden, true);
    assert.strictEqual(elements.get('ifxShadowSection').hidden, false);
    style.value = 'outline';
    style.dispatchEvent('change', { target: style });
    assert.strictEqual(elements.get('ifxOutlineSection').hidden, false);
    assert.strictEqual(elements.get('ifxShadowSection').hidden, true);

    elements.get('invisibleFxReset').dispatchEvent('click');
    const d = require('../common.js').DEFAULT_SETTINGS;
    assert.strictEqual(stored.invisibleOutlineWidth, d.invisibleOutlineWidth);
    assert.strictEqual(stored.invisibleShadowColor, d.invisibleShadowColor);
    assert.strictEqual(stored.invisibleFxStyle, 'both');
    assert.strictEqual(elements.get('invisibleOutlineWidth').value, d.invisibleOutlineWidth);
  });
});
