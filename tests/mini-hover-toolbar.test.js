const test = require('node:test');
const assert = require('node:assert');

function createRichElement(tag = 'div', elementsById = null) {
  const classes = new Set();
  const listeners = {};
  const styleProps = new Map();
  let _id = '';

  const el = {
    tagName: tag.toUpperCase(),
    isConnected: true,
    type: '',
    title: '',
    disabled: false,
    textContent: '',
    innerHTML: '',
    offsetWidth: 300,
    offsetHeight: 60,
    rect: { left: 100, top: 320, right: 400, bottom: 380, width: 300, height: 60 },
    get id() { return _id; },
    set id(val) {
      if (elementsById && _id) elementsById.delete(_id);
      _id = val;
      if (elementsById && val) elementsById.set(val, el);
    },
    get className() { return Array.from(classes).join(' '); },
    set className(val) {
      classes.clear();
      String(val || '').split(/\s+/).filter(Boolean).forEach(c => classes.add(c));
    },
    style: {
      opacity: '1',
      display: 'flex',
      position: 'absolute',
      transform: '',
      transition: '',
      setProperty: (k, v) => styleProps.set(k, String(v)),
      getPropertyValue: (k) => styleProps.get(k) || ''
    },
    classList: {
      add: (...cls) => cls.forEach(c => classes.add(c)),
      remove: (...cls) => cls.forEach(c => classes.delete(c)),
      contains: (c) => classes.has(c)
    },
    children: [],
    parentElement: null,
    get parentNode() { return el.parentElement; },
    get firstChild() { return el.children[0] || null; },
    appendChild: (child) => {
      if (child.parentElement && child.parentElement.children) {
        child.parentElement.children = child.parentElement.children.filter(c => c !== child);
      }
      child.parentElement = el;
      child.isConnected = true;
      el.children.push(child);
      return child;
    },
    insertBefore: (child, ref) => {
      if (child.parentElement && child.parentElement.children) {
        child.parentElement.children = child.parentElement.children.filter(c => c !== child);
      }
      child.parentElement = el;
      child.isConnected = true;
      const idx = ref ? el.children.indexOf(ref) : -1;
      if (idx >= 0) el.children.splice(idx, 0, child);
      else el.children.unshift(child);
      return child;
    },
    removeChild: (child) => {
      el.children = el.children.filter(c => c !== child);
      child.parentElement = null;
      child.isConnected = false;
      return child;
    },
    remove: () => {
      if (el.parentElement) el.parentElement.removeChild(el);
      el.isConnected = false;
    },
    querySelector: (sel) => {
      const matchNode = (node) => {
        if (sel.startsWith('.')) return node.classList && node.classList.contains(sel.slice(1));
        if (sel.startsWith('#')) return node.id === sel.slice(1);
        return node.tagName === sel.toUpperCase();
      };
      const walk = (root) => {
        for (const c of (root.children || [])) {
          if (matchNode(c)) return c;
          const found = walk(c);
          if (found) return found;
        }
        return null;
      };
      return walk(el);
    },
    querySelectorAll: (sel) => {
      const results = [];
      const matchNode = (node) => {
        if (sel.startsWith('.')) return node.classList && node.classList.contains(sel.slice(1));
        if (sel.startsWith('#')) return node.id === sel.slice(1);
        return node.tagName === sel.toUpperCase();
      };
      const walk = (root) => {
        for (const c of (root.children || [])) {
          if (matchNode(c)) results.push(c);
          walk(c);
        }
      };
      walk(el);
      return results;
    },
    closest: (sel) => {
      let cur = el;
      while (cur) {
        if (sel.startsWith('.') && cur.classList && cur.classList.contains(sel.slice(1))) return cur;
        if (sel.startsWith('#') && cur.id === sel.slice(1)) return cur;
        if (cur.tagName === sel.toUpperCase()) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    getBoundingClientRect: () => el.rect,
    setPointerCapture: () => {},
    releasePointerCapture: () => {},
    addEventListener: (ev, fn) => {
      listeners[ev] = listeners[ev] || [];
      listeners[ev].push(fn);
    },
    dispatchEvent: (ev, eventObj = {}) => {
      const e = Object.assign({
        type: ev,
        target: el,
        preventDefault: () => { e._defaultPrevented = true; },
        stopPropagation: () => { e._propagationStopped = true; }
      }, eventObj);
      (listeners[ev] || []).forEach(fn => fn(e));
      return e;
    }
  };

  return el;
}

const elementsById = new Map();
const mockDocEl = createRichElement('html', elementsById);
const mockBody = createRichElement('body', elementsById);
const mockPlayer = createRichElement('div', elementsById);
mockPlayer.className = 'html5-video-player ytp-autohide';
mockPlayer.offsetWidth = 1280;
mockPlayer.rect = { left: 0, top: 0, right: 1280, bottom: 720, width: 1280, height: 720 };

let persistedStorage = {};

global.window = {
  innerWidth: 1280,
  innerHeight: 720,
  getComputedStyle: (el) => el.style,
  ImmerseTL: {}
};
global.NodeFilter = { SHOW_TEXT: 1, FILTER_ACCEPT: 1, FILTER_REJECT: 2 };
global.document = {
  documentElement: mockDocEl,
  body: mockBody,
  createElement: (tag) => createRichElement(tag, elementsById),
  getElementById: (id) => elementsById.get(id) || null,
  querySelector: (sel) => {
    if (sel === '.html5-video-player' || sel === '#movie_player') return mockPlayer;
    return null;
  },
  querySelectorAll: () => [],
  createTreeWalker: () => ({ nextNode: () => null })
};
global.chrome = {
  runtime: {
    id: 'test-ext-id',
    lastError: null,
    onMessage: { addListener: () => {} }
  },
  storage: {
    local: {
      get: (defaults, cb) => cb(Object.assign({}, defaults, persistedStorage)),
      set: (patch, cb) => {
        Object.assign(persistedStorage, patch);
        if (cb) cb();
      }
    },
    onChanged: { addListener: () => {} }
  }
};

require('../common.js');
require('../locales.js');
require('../content/drag.js');
require('../content/settings.js');
require('../content/theme-renderer.js');
require('../content/overlay.js');

const ITL = global.window.ImmerseTL;

// Provide synchronous translation cache for instant Single <-> Dual verification
const mockCache = new Map();
ITL.translator = {
  getCachedTranslation: (text, lang) => mockCache.get(`${text}::${lang}`) || null,
  highlightSafeText: (t) => t
};

test('Mini In-Player Hover Toolbar (Font Size, Single/Dual, Lock Position)', async (t) => {
  t.beforeEach(() => {
    ITL.overlay.clear();
    elementsById.clear();
    persistedStorage = {};
    mockCache.clear();
    ITL.settings = Object.assign({}, global.window.ImmerseTL_Common.DEFAULT_SETTINGS);
  });

  await t.test('CASE 1: Toolbar contains strictly Font Size (A-/A+), Mode (Single/Dual), and Lock buttons (no Copy button) & stops click propagation', async () => {
    mockCache.set('ただいま！::en', {
      translation: 'I am home!',
      romaji: 'Tadaima!',
      sourceLang: 'ja'
    });
    ITL.settings.targetLang = 'en';
    persistedStorage.targetLang = 'en';

    await ITL.overlay.updateCustomSubtitle('ただいま！');

    const overlayEl = ITL.overlay.element;
    const textEl = ITL.overlay.currentTextElement;
    const toolbarEl = ITL.overlay.miniToolbarElement;

    assert.ok(overlayEl.classList.contains('itl-has-caption'), 'Overlay marks active caption for CSS hover visibility');
    assert.ok(toolbarEl, 'Mini hover toolbar is created');
    assert.strictEqual(overlayEl.children.indexOf(textEl) < overlayEl.children.indexOf(toolbarEl), true, 'Toolbar sits after .yt-smart-translate-text so sibling :hover ~ .itl-mini-toolbar matches');

    const buttons = toolbarEl.querySelectorAll('button');
    assert.strictEqual(buttons.length, 4, 'Toolbar has strictly 4 buttons: A−, A+, Single/Dual, and Lock (no Copy button)');
    assert.strictEqual(toolbarEl.querySelector('.itl-tb-copy'), null, 'Copy button must not exist');

    // Clicking toolbar stops propagation so YouTube video does not play/pause
    const clickEv = toolbarEl.dispatchEvent('click');
    assert.strictEqual(clickEv._propagationStopped, true, 'Toolbar stops click propagation to YouTube player');
  });

  await t.test('CASE 2: Font size A− and A+ buttons adjust size by 2px, clamp to 10..72, and persist to storage', async () => {
    mockCache.set('Hello::id', { translation: 'Halo', romaji: '', sourceLang: 'en' });
    await ITL.overlay.updateCustomSubtitle('Hello');

    const toolbarEl = ITL.overlay.miniToolbarElement;
    const btnDec = toolbarEl.querySelector('.itl-tb-font-dec');
    const btnInc = toolbarEl.querySelector('.itl-tb-font-inc');
    const sizeVal = toolbarEl.querySelector('.itl-tb-fontsize-val');

    assert.strictEqual(sizeVal.textContent, '18px');

    btnInc.dispatchEvent('click');
    assert.strictEqual(ITL.settings.fontSize, 20);
    assert.strictEqual(persistedStorage.fontSize, 20);
    assert.strictEqual(sizeVal.textContent, '20px');
    assert.strictEqual(ITL.overlay.element.style.getPropertyValue('--font-size'), '20px');

    // Test lower bound clamping at 10px
    ITL.applySettingsPatch({ fontSize: 12 });
    btnDec.dispatchEvent('click');
    assert.strictEqual(ITL.settings.fontSize, 10);
    assert.strictEqual(btnDec.disabled, true, 'A− disables at minimum 10px');

    // Test upper bound clamping at 72px
    ITL.applySettingsPatch({ fontSize: 70 });
    btnInc.dispatchEvent('click');
    assert.strictEqual(ITL.settings.fontSize, 72);
    assert.strictEqual(btnInc.disabled, true, 'A+ disables at maximum 72px');
  });

  await t.test('CASE 3: Single ↔ Dual button switches mode in 1 click, auto-disables Bypass Google, and renders Romaji + Translation', async () => {
    mockCache.set('ありがとう::en', {
      translation: 'Thank you',
      romaji: 'Arigatō',
      sourceLang: 'ja'
    });
    ITL.settings.targetLang = 'en';
    ITL.settings.useNativeTranslation = true; // Simulate user having Bypass Google ON initially
    persistedStorage.targetLang = 'en';
    persistedStorage.useNativeTranslation = true;

    await ITL.overlay.updateCustomSubtitle('ありがとう');
    const toolbarEl = ITL.overlay.miniToolbarElement;
    const btnMode = toolbarEl.querySelector('.itl-tb-mode-btn');

    assert.strictEqual(btnMode.textContent, 'Single');
    assert.ok(!btnMode.classList.contains('is-active'));

    // 1-click switch to Dual
    btnMode.dispatchEvent('click');
    assert.strictEqual(ITL.settings.translateMode, 'dual');
    assert.strictEqual(ITL.settings.useNativeTranslation, false, 'Bypass Google is automatically disabled when switching to Dual');
    assert.strictEqual(persistedStorage.translateMode, 'dual');
    assert.strictEqual(persistedStorage.useNativeTranslation, false);
    assert.strictEqual(btnMode.textContent, 'Dual');
    assert.ok(btnMode.classList.contains('is-active'));
    assert.ok(ITL.overlay.currentTextElement.innerHTML.includes('yt-dual-romaji'), 'Romaji top track rendered immediately');
    assert.ok(ITL.overlay.currentTextElement.innerHTML.includes('Arigatō'), 'Romaji text rendered');
    assert.ok(ITL.overlay.currentTextElement.innerHTML.includes('Thank you'), 'Translated bottom track rendered');

    // Click again to return to Single
    btnMode.dispatchEvent('click');
    assert.strictEqual(ITL.settings.translateMode, 'default');
    assert.strictEqual(btnMode.textContent, 'Single');
    assert.ok(!ITL.overlay.currentTextElement.innerHTML.includes('yt-dual-romaji'), 'Returned cleanly to 1-line Single mode');
  });

  await t.test('CASE 4: Lock Position button prevents dragging subtitle overlay while keeping History panel draggable', async () => {
    mockCache.set('Test::id', { translation: 'Tes', romaji: '', sourceLang: 'en' });
    await ITL.overlay.updateCustomSubtitle('Test');

    const overlayEl = ITL.overlay.element;
    const textEl = ITL.overlay.currentTextElement;
    const btnLock = ITL.overlay.miniToolbarElement.querySelector('.itl-tb-lock-btn');

    // Unlock first (default is locked in v2.8)
    ITL.applySettingsPatch({ isPositionLocked: false });
    // Initially unlocked -> dragging works
    overlayEl.dispatchEvent('pointerdown', { target: textEl, pointerId: 1, clientX: 200, clientY: 350 });
    overlayEl.dispatchEvent('pointermove', { target: textEl, pointerId: 1, clientX: 260, clientY: 330 });
    overlayEl.dispatchEvent('pointerup', { target: textEl, pointerId: 1, clientX: 260, clientY: 330 });
    assert.strictEqual(overlayEl.style.getPropertyValue('--drag-x'), '60px');

    // Click Lock Position
    btnLock.dispatchEvent('click');
    assert.strictEqual(ITL.settings.isPositionLocked, true);
    assert.strictEqual(persistedStorage.isPositionLocked, true);
    assert.ok(overlayEl.classList.contains('itl-position-locked'), 'Overlay receives .itl-position-locked class');
    assert.ok(btnLock.classList.contains('is-locked'), 'Lock button receives .is-locked class');

    // Attempt to drag subtitle while locked -> position must NOT move
    overlayEl.dispatchEvent('pointerdown', { target: textEl, pointerId: 2, clientX: 260, clientY: 330 });
    overlayEl.dispatchEvent('pointermove', { target: textEl, pointerId: 2, clientX: 400, clientY: 200 });
    overlayEl.dispatchEvent('pointerup', { target: textEl, pointerId: 2, clientX: 400, clientY: 200 });
    assert.strictEqual(overlayEl.style.getPropertyValue('--drag-x'), '60px', 'Locked subtitle position does not budge');

    // Separate History panel using historyDragX must still remain draggable
    const historyBox = createRichElement('div');
    ITL.makeDraggable(historyBox, historyBox, 'historyDragX', 'historyDragY');
    historyBox.dispatchEvent('pointerdown', { target: historyBox, pointerId: 3, clientX: 150, clientY: 350 });
    historyBox.dispatchEvent('pointermove', { target: historyBox, pointerId: 3, clientX: 195, clientY: 350 });
    historyBox.dispatchEvent('pointerup', { target: historyBox, pointerId: 3, clientX: 195, clientY: 350 });
    assert.strictEqual(historyBox.style.getPropertyValue('--drag-x'), '45px', 'History panel remains draggable when subtitle is locked');
  });

  await t.test('CASE 5: Toolbar labels & tooltips live-localize across all 5 languages and track hover state', async () => {
    mockCache.set('Hello::id', { translation: 'Halo', romaji: '', sourceLang: 'en' });
    await ITL.overlay.updateCustomSubtitle('Hello');

    const toolbarEl = ITL.overlay.miniToolbarElement;
    const btnMode = toolbarEl.querySelector('.itl-tb-mode-btn');
    const btnLock = toolbarEl.querySelector('.itl-tb-lock-btn');

    ITL.applySettingsPatch({ uiLang: 'ja', translateMode: 'dual', useNativeTranslation: false });
    assert.strictEqual(btnMode.textContent, '2行');
    assert.ok(btnLock.title.includes('ロック'));

    ITL.applySettingsPatch({ uiLang: 'ko' });
    assert.strictEqual(btnMode.textContent, '듀얼');

    ITL.applySettingsPatch({ uiLang: 'zh-CN' });
    assert.strictEqual(btnMode.textContent, '双语');

    ITL.applySettingsPatch({ uiLang: 'id', isPositionLocked: false });
    assert.ok(btnLock.title.includes('Kunci posisi'));

    // Hover state tracking
    assert.strictEqual(ITL.overlay.isHovered(), false);
    toolbarEl.dispatchEvent('mouseenter');
    assert.strictEqual(ITL.overlay.isHovered(), true);
    toolbarEl.dispatchEvent('mouseleave');
    assert.strictEqual(ITL.overlay.isHovered(), false);
  });
});
