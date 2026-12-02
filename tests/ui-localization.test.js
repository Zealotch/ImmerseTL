const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const common = require('../common.js');
const locales = require('../locales.js');

const rootDir = path.join(__dirname, '..');
const popupHtml = fs.readFileSync(path.join(rootDir, 'popup.html'), 'utf8');

test('5-Language Dynamic UI Localization System (EN Default, ID, JA, KO, ZH-CN)', async (t) => {
  await t.test('CASE 1: DEFAULT_SETTINGS.uiLang defaults to "en" and validateSettings enforces supported UI languages', () => {
    assert.strictEqual(common.DEFAULT_SETTINGS.uiLang, 'en');
    assert.deepStrictEqual(locales.SUPPORTED_UI_LANGS, ['en', 'id', 'ja', 'ko', 'zh-CN']);

    assert.strictEqual(common.validateSettings({ uiLang: 'ja' }).uiLang, 'ja');
    assert.strictEqual(common.validateSettings({ uiLang: 'ko' }).uiLang, 'ko');
    assert.strictEqual(common.validateSettings({ uiLang: 'zh-CN' }).uiLang, 'zh-CN');
    assert.strictEqual(common.validateSettings({ uiLang: 'invalid' }).uiLang, 'en');
  });

  await t.test('CASE 2: Complete key parity across EN, ID, JA, KO, and ZH-CN with zero missing strings', () => {
    const enKeys = Object.keys(locales.UI_DICT.en);
    assert.ok(enKeys.length >= 60, `Expected comprehensive UI dictionary, got ${enKeys.length} keys`);

    for (const lang of locales.SUPPORTED_UI_LANGS) {
      const dict = locales.UI_DICT[lang];
      assert.ok(dict, `Dictionary must exist for ${lang}`);
      for (const key of enKeys) {
        assert.ok(
          typeof dict[key] === 'string' && dict[key].trim().length > 0,
          `Locale "${lang}" is missing non-empty translation for key "${key}"`
        );
      }
    }
  });

  await t.test('CASE 3: Every data-i18n* attribute in popup.html exists in all 5 dictionaries & System tab holds #ui-lang without flag-emoji glitches', () => {
    const attrs = [
      ...popupHtml.matchAll(/data-i18n="([^"]+)"/g),
      ...popupHtml.matchAll(/data-i18n-title="([^"]+)"/g),
      ...popupHtml.matchAll(/data-i18n-label="([^"]+)"/g),
      ...popupHtml.matchAll(/data-i18n-placeholder="([^"]+)"/g)
    ].map(m => m[1]);

    assert.ok(attrs.length >= 45, `Should bind all popup strings via data-i18n*, found ${attrs.length}`);
    for (const key of attrs) {
      for (const lang of locales.SUPPORTED_UI_LANGS) {
        assert.ok(locales.UI_DICT[lang][key], `Key "${key}" used in popup.html missing in "${lang}"`);
      }
    }

    // Verify Option A placement: #ui-lang sits inside #tab-tools (System tab)
    const toolsSection = popupHtml.match(/<div id="tab-tools"[\s\S]*?<!-- Custom Modal Dialogs/);
    assert.ok(toolsSection && toolsSection[0].includes('id="ui-lang"'), '#ui-lang selector should be inside #tab-tools (System tab)');

    // Verify neither #ui-lang nor #target-lang uses Regional Indicator country flag emojis (which render as "GB"/"ID" on Windows)
    const flagEmojiRegex = /[\u{1F1E6}-\u{1F1FF}]/u;
    const targetLangBlock = popupHtml.match(/<select id="target-lang"[\s\S]*?<\/select>/)[0];
    const uiLangBlock = popupHtml.match(/<select id="ui-lang"[\s\S]*?<\/select>/)[0];
    assert.strictEqual(flagEmojiRegex.test(targetLangBlock), false, '#target-lang options must not use broken Windows flag emojis');
    assert.strictEqual(flagEmojiRegex.test(uiLangBlock), false, '#ui-lang options must not use broken Windows flag emojis');
  });

  await t.test('CASE 4: Changing #ui-lang in popup.js translates labels & <option> items live across all 5 languages', () => {
    const elements = new Map();
    const i18nElements = [];
    const docListeners = {};

    function makeEl(id, i18nKey = null, tag = 'DIV') {
      const listeners = {};
      const el = {
        id,
        tagName: tag,
        value: '',
        checked: false,
        textContent: '',
        innerHTML: '',
        title: '',
        label: '',
        placeholder: '',
        options: [],
        selectedIndex: 0,
        style: {},
        classList: { add: () => {}, remove: () => {}, contains: () => false },
        getAttribute: (attr) => (attr === 'data-i18n' ? i18nKey : null),
        addEventListener: (ev, fn) => { listeners[ev] = listeners[ev] || []; listeners[ev].push(fn); },
        removeEventListener: () => {},
        dispatchEvent: (ev, evObj = { target: el }) => { (listeners[ev] || []).forEach(fn => fn(evObj)); },
        querySelector: () => null,
        appendChild: () => {},
        click: () => {}
      };
      if (id) elements.set(id, el);
      if (i18nKey) i18nElements.push(el);
      return el;
    }

    const ids = [
      'ui-lang', 'target-lang', 'translate-mode', 'presetDropdown', 'myPresetsGroup',
      'savePresetBtn', 'renamePresetBtn', 'deletePresetBtn', 'fontSize', 'fontSizeInput',
      'bgOpacity', 'bgOpacityInput', 'bgBlur', 'bgBlurInput', 'fontColor', 'customColorPicker',
      'colorPreviewDot', 'subtitleTheme', 'animationLevel', 'themePreview', 'enableSubtitle',
      'useNativeTranslation', 'showHistory', 'isFreeFloating', 'wordGlowEnabled', 'autoEmojiEnabled',
      'typewriterEffect', 'emotionDetection', 'mangaSfxEnabled', 'openShortcutsBtn', 'resetPosBtn',
      'resetAllBtn', 'customModalOverlay', 'modalMessage', 'modalInput', 'modalBtnCancel', 'modalBtnConfirm'
    ];
    ids.forEach(id => makeEl(id));

    const optModeSingle = makeEl('optSingle', 'modeSingle', 'OPTION');
    const optModeDual = makeEl('optDual', 'modeDual', 'OPTION');
    const tabSysLabel = makeEl('lblTabSys', 'tabTools', 'SPAN');

    let stored = {};
    const tabMsgs = [];

    global.window = { ImmerseTL_Common: common, ImmerseTL_Locales: locales };
    global.document = {
      documentElement: { lang: 'en' },
      addEventListener: (ev, fn) => { docListeners[ev] = docListeners[ev] || []; docListeners[ev].push(fn); },
      removeEventListener: () => {},
      getElementById: (id) => elements.get(id) || null,
      querySelectorAll: (sel) => sel === '[data-i18n]' ? i18nElements : [],
      createElement: () => makeEl('')
    };
    global.chrome = {
      i18n: { getMessage: () => '' },
      storage: {
        local: {
          get: (defs, cb) => cb(Object.assign({}, defs, stored)),
          set: (p, cb) => { Object.assign(stored, p); if (cb) cb(); }
        }
      },
      tabs: {
        query: (q, cb) => cb([{ id: 7 }]),
        sendMessage: (id, msg, cb) => { tabMsgs.push(msg); if (cb) cb(); }
      }
    };

    delete require.cache[require.resolve('../popup.js')];
    require('../popup.js');
    (docListeners['DOMContentLoaded'] || []).forEach(fn => fn());

    // Default on startup MUST be English (fixes Display Mode mixed-language issue!)
    assert.strictEqual(elements.get('ui-lang').value, 'en');
    assert.strictEqual(optModeSingle.textContent, 'Translation Only (Default)');
    assert.strictEqual(tabSysLabel.textContent, 'System');

    // Switch live to Japanese
    const uiSelect = elements.get('ui-lang');
    uiSelect.value = 'ja';
    uiSelect.dispatchEvent('change', { target: uiSelect });
    assert.strictEqual(optModeSingle.textContent, '翻訳のみ（標準）');
    assert.strictEqual(optModeDual.textContent, 'デュアル（ローマ字＋翻訳）');
    assert.strictEqual(stored.uiLang, 'ja');
    assert.ok(tabMsgs.some(m => m.settings && m.settings.uiLang === 'ja'));

    // Switch live to Indonesian
    uiSelect.value = 'id';
    uiSelect.dispatchEvent('change', { target: uiSelect });
    assert.strictEqual(optModeSingle.textContent, 'Hanya Terjemahan (Default)');
    assert.strictEqual(tabSysLabel.textContent, 'Sistem');
  });

  await t.test('CASE 5: In-player Fallback badge & History panel update live when uiLang changes', async () => {
    const domById = new Map();
    function createNode(tag = 'div') {
      const classes = new Set();
      const node = {
        tagName: tag.toUpperCase(),
        id: '',
        textContent: '',
        title: '',
        innerHTML: '',
        offsetWidth: 100,
        offsetHeight: 30,
        dataset: {},
        children: [],
        style: { setProperty: () => {}, opacity: '1', display: 'flex' },
        classList: {
          add: (...c) => c.forEach(x => classes.add(x)),
          remove: (...c) => c.forEach(x => classes.delete(x)),
          contains: (c) => classes.has(c)
        },
        get className() { return Array.from(classes).join(' '); },
        set className(v) { classes.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach(c => classes.add(c)); },
        appendChild: (ch) => { ch.parentElement = node; node.children.push(ch); return ch; },
        remove: () => {},
        querySelector: (sel) => {
          const findRec = (parent) => {
            for (const c of parent.children || []) {
              if (sel.startsWith('.') && c.classList && c.classList.contains(sel.slice(1))) return c;
              const hit = findRec(c);
              if (hit) return hit;
            }
            return null;
          };
          return findRec(node);
        },
        querySelectorAll: () => []
      };
      return node;
    }

    const body = createNode('body');
    global.window = { ImmerseTL: {}, ImmerseTL_Common: common, ImmerseTL_Locales: locales };
    global.MutationObserver = class { observe() {} disconnect() {} };
    global.document = {
      documentElement: createNode('html'),
      body,
      createElement: (tName) => {
        const n = createNode(tName);
        let _id = '';
        Object.defineProperty(n, 'id', {
          get: () => _id,
          set: (v) => { _id = v; if (v) domById.set(v, n); }
        });
        return n;
      },
      getElementById: (id) => domById.get(id) || null,
      querySelector: () => body,
      querySelectorAll: () => []
    };
    global.chrome = {
      runtime: { id: 'loc-test', onMessage: { addListener: () => {} } },
      storage: { local: { get: () => {}, set: () => {} }, onChanged: { addListener: () => {} } }
    };

    ['../content/theme-renderer.js', '../content/history.js', '../content/settings.js', '../content/overlay.js'].forEach(m => {
      delete require.cache[require.resolve(m)];
      require(m);
    });

    const ITL = global.window.ImmerseTL;
    ITL.settings = Object.assign({}, common.DEFAULT_SETTINGS, { showHistory: true, uiLang: 'en' });
    ITL.translationTrigger = { scheduleTranslation: (p) => p.onError && p.onError() };

    ITL.history.ensureOverlay();
    ITL.history.render();
    await ITL.overlay.updateCustomSubtitle('Rate limited line', true, true, false);

    // Default English ('en'): badge is [Original] and history title is SUBTITLE HISTORY
    assert.ok(ITL.overlay.currentTextElement.innerHTML.includes('[Original]'), 'English UI shows [Original] badge');
    assert.strictEqual(ITL.history.overlay.querySelector('.yt-history-header-title').textContent, 'SUBTITLE HISTORY');

    // Live switch to Korean ('ko')
    ITL.applySettingsPatch({ uiLang: 'ko' });
    assert.ok(ITL.overlay.currentTextElement.innerHTML.includes('[원문]'), 'Korean UI updates badge to [원문]');
    assert.strictEqual(ITL.history.overlay.querySelector('.yt-history-header-title').textContent, '자막 기록 로그');

    // Live switch to Chinese ('zh-CN')
    ITL.applySettingsPatch({ uiLang: 'zh-CN' });
    assert.ok(ITL.overlay.currentTextElement.innerHTML.includes('[原文]'), 'Chinese UI updates badge to [原文]');
    assert.strictEqual(ITL.history.overlay.querySelector('.yt-history-header-title').textContent, '字幕历史记录');
  });
});
