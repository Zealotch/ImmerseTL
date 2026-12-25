const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Wave 3 [S4-1]: history.js maintains O(1) DOM updates after >200 rows & preserves open Quick-Glossary form', () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  try {
    let innerHtmlWrites = 0;
    const makeNode = (tag = 'div') => {
      let _html = '';
      const node = {
        tagName: tag.toUpperCase(),
        id: '',
        className: '',
        dataset: {},
        style: { setProperty() {}, removeProperty() {} },
        children: [],
        parentNode: null,
        scrollTop: 0,
        scrollHeight: 0,
        clientHeight: 200,
        addEventListener() {},
        setAttribute() {},
        get innerHTML() { return _html; },
        set innerHTML(v) {
          innerHtmlWrites++;
          _html = String(v);
        },
        appendChild(c) {
          c.parentNode = this;
          this.children.push(c);
          return c;
        },
        insertBefore(c, ref) {
          c.parentNode = this;
          const idx = this.children.indexOf(ref);
          if (idx >= 0) this.children.splice(idx, 0, c);
          else this.children.push(c);
          return c;
        },
        removeChild(c) {
          const idx = this.children.indexOf(c);
          if (idx >= 0) {
            this.children.splice(idx, 1);
            c.parentNode = null;
          }
          return c;
        },
        remove() {
          if (this.parentNode) this.parentNode.removeChild(this);
        },
        querySelector(sel) {
          if (sel === '.yt-history-glossary-form') {
            return this.children.find(ch => ch.className === 'yt-history-glossary-form') || null;
          }
          if (sel === '.yt-history-empty') {
            return this.children.find(ch => ch.className === 'yt-history-empty') || null;
          }
          return null;
        },
        querySelectorAll(sel) {
          if (sel === '.yt-history-glossary-form') {
            const out = [];
            for (const ch of this.children) {
              if (ch.className === 'yt-history-glossary-form') out.push(ch);
              if (ch.children) {
                for (const g of ch.children) {
                  if (g.className === 'yt-history-glossary-form') out.push(g);
                }
              }
            }
            return out;
          }
          return [];
        }
      };
      return node;
    };

    const byId = new Map();
    const body = makeNode('body');
    global.document = {
      body,
      createElement: (tag) => {
        const el = makeNode(tag);
        Object.defineProperty(el, 'id', {
          get() { return el._id || ''; },
          set(v) { el._id = v; if (v) byId.set(v, el); }
        });
        return el;
      },
      getElementById: (id) => byId.get(id) || null,
      querySelector: () => null
    };
    global.window = {
      ImmerseTL: {
        settings: { showHistory: true, uiLang: 'en', wordGlowEnabled: false, autoEmojiEnabled: false },
        translator: { highlightSafeText: (t) => t }
      }
    };

    delete require.cache[require.resolve('../content/history.js')];
    const hist = require('../content/history.js');
    hist.clear();
    hist.ensureOverlay();

    // Fill 202 unique lines (>200 sliding window threshold)
    for (let i = 1; i <= 202; i++) {
      hist.update(`Unique dialogue line number ${i}`, { translation: `Terjemahan unik baris ${i}` });
    }

    const contentEl = byId.get('yt-history-content');
    assert.ok(contentEl);
    // 1 "load more" banner + 60 visible rows
    assert.equal(contentEl.children.length, 61);
    assert.equal(contentEl.children[0].className, 'yt-history-load-more');

    // Attach an open Quick-Glossary form on row #30
    const targetRow = contentEl.children[30];
    const openForm = makeNode('div');
    openForm.className = 'yt-history-glossary-form';
    targetRow.appendChild(openForm);

    // Push 1 more caption (203rd) -> sliding window shifts by 1
    innerHtmlWrites = 0;
    hist.update('Unique dialogue line number 203', { translation: 'Terjemahan unik baris 203' });

    // O(1): only load-more badge update + 1 new row write (NOT 200 rebuilds!)
    assert.ok(innerHtmlWrites <= 3, `Expected O(1) <=3 innerHTML writes on >200 append, got ${innerHtmlWrites}`);
    // The open Quick-Glossary form must still be attached intact on its exact row
    assert.equal(targetRow.querySelector('.yt-history-glossary-form'), openForm);
    hist.clear();
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
  }
});

test('Wave 3 [S4-2, S4-4, S4-5]: settings.js Alt+C re-creates/checks observer/syncs track, Shorts Dual 2-way reset & null fallback', () => {
  const prevWindow = global.window;
  const prevLoc = global.location;
  const prevChrome = global.chrome;
  const prevCustomEvent = global.CustomEvent;

  try {
    const winListeners = {};
    const calls = { create: 0, checkObserver: 0, syncCurrent: 0, resetTracking: 0, trackSync: 0, cancel: 0, cleanup: 0 };

    global.location = { pathname: '/shorts/xyz' };
    global.CustomEvent = class {
      constructor(type, opts) { this.type = type; this.detail = opts && opts.detail; }
    };
    global.window = {
      __itlTrackBridgeInjected: true,
      addEventListener: (ev, cb) => { winListeners[ev] = cb; },
      dispatchEvent: (ev) => { if (ev && ev.type === 'itl-set-yt-track') calls.trackSync++; },
      ImmerseTL: {
        overlay: {
          element: { isConnected: false },
          create: () => { calls.create++; global.window.ImmerseTL.overlay.element = { isConnected: true }; },
          updateVisibility: () => {},
          applyThemeAndStyles: () => {},
          setRateLimitBanner: () => {}
        },
        captionSource: {
          checkObserver: () => { calls.checkObserver++; },
          syncCurrentCaption: () => { calls.syncCurrent++; },
          resetTrackingState: () => { calls.resetTracking++; }
        },
        translationTrigger: {
          cancelPendingTranslation: () => { calls.cancel++; },
          invalidateCurrentRequest: () => {}
        },
        cueStabilizer: {
          cleanup: () => { calls.cleanup++; }
        },
        ambientGlow: { syncState: () => {} }
      }
    };
    global.chrome = {
      runtime: { id: 'test-ext', onMessage: { addListener: () => {} } },
      storage: { local: { get: () => {}, set: () => {} }, onChanged: { addListener: () => {} } }
    };

    delete require.cache[require.resolve('../content/settings.js')];
    require('../content/settings.js');
    const ITL = global.window.ImmerseTL;

    // [S4-5] Fallback shortsTranslateMode matches common.js (null)
    assert.equal(ITL.settings.shortsTranslateMode, null);

    // [S4-2] Alt+C OFF resets tracking state, cancels pending, cleans stabilizer
    ITL.shortcuts._resetDedupForTest();
    assert.equal(ITL.shortcuts.toggleSubtitle(), true);
    assert.equal(ITL.settings.isSubtitleOverlayEnabled, false);
    assert.equal(calls.resetTracking, 1);
    assert.equal(calls.cancel, 1);
    assert.equal(calls.cleanup, 1);

    // Alt+C ON re-creates detached overlay, checks observer, syncs caption & syncs YouTube track
    ITL.shortcuts._resetDedupForTest();
    ITL.overlay.element = { isConnected: false };
    assert.equal(ITL.shortcuts.toggleSubtitle(), true);
    assert.equal(ITL.settings.isSubtitleOverlayEnabled, true);
    assert.equal(calls.create, 1);
    assert.equal(calls.checkObserver, 1);
    assert.equal(calls.syncCurrent, 1);
    assert.equal(calls.trackSync, 1);

    // [S4-4] 2-way YouTube Auto-Translate on Shorts resets shortsTranslateMode from dual -> default
    ITL.settings.useNativeTranslation = false;
    ITL.settings.shortsTranslateMode = 'dual';
    winListeners['itl-yt-track-changed']({
      detail: { isAutoTranslated: true, targetLang: 'id', sourceLang: 'ja' }
    });
    assert.equal(ITL.settings.useNativeTranslation, true);
    assert.equal(ITL.settings.shortsTranslateMode, 'default');
  } finally {
    global.window = prevWindow;
    global.location = prevLoc;
    global.chrome = prevChrome;
    global.CustomEvent = prevCustomEvent;
  }
});

test('Wave 3 [S4-3]: channel-profile replaces stale SPA metadata packs without erasing caption-detected packs', () => {
  const prevWindow = global.window;
  try {
    const common = require('../common.js');
    global.window = {
      ImmerseTL_Common: common,
      ImmerseTL: {
        settings: { autoDetectGlossaryPack: true },
        translator: { clearCache: () => {} },
        translationTrigger: { invalidateCurrentRequest: () => {} },
        cueStabilizer: { retranslateCurrentCue: () => {} }
      }
    };

    delete require.cache[require.resolve('../content/channel-profile.js')];
    const cp = require('../content/channel-profile.js');
    cp.cleanup();

    // 1. Stale SPA document.title detects genshin
    cp.syncAutoGlossaryPacks({ title: 'Genshin Impact Stream - YouTube', querySelector: () => null, querySelectorAll: () => [] });
    assert.deepEqual(cp.getAutoDetectedPacks(), ['genshin']);

    // 2. Caption on the new video mentions Wuthering Waves term (Shorekeeper / 鳴潮)
    cp.observeCaptionForAutoPack('鳴潮 Shorekeeper showcase', { silent: true });
    assert.ok(cp.getAutoDetectedPacks().includes('wuwa'));

    // 3. Delayed metadata re-sync reads updated neutral title -> stale 'genshin' is dropped, caption 'wuwa' preserved!
    cp.syncAutoGlossaryPacks({ title: 'Late Night Gameplay - YouTube', querySelector: () => null, querySelectorAll: () => [] });
    assert.deepEqual(cp.getAutoDetectedPacks(), ['wuwa']);

    cp.cleanup();
    assert.deepEqual(cp.getAutoDetectedPacks(), []);
  } finally {
    global.window = prevWindow;
  }
});

test('Wave 3 [S5-1..S5-5]: popup preset keys, pendingPulse preview, live storage sync, dynamic lang & TDZ safety', () => {
  const presetsSrc = fs.readFileSync(path.join(__dirname, '..', 'popup', 'popup-presets.js'), 'utf8');
  assert.ok(presetsSrc.includes("'subtitleLineHeight'"));
  assert.ok(presetsSrc.includes("'subtitlePositionAnchor'"));
  assert.ok(presetsSrc.includes("'cinemaScrimEnabled'"));

  const popupSrc = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
  assert.ok(popupSrc.includes('chrome.storage.onChanged.addListener'));
  assert.ok(popupSrc.includes('function setTargetLangSelectValue('));
  assert.ok(popupSrc.includes('Anchor: ${d.subtitlePositionAnchor'));
  // TDZ check: lastStoredTargetLang declared before syncPopupControls
  assert.ok(
    popupSrc.indexOf("let lastStoredTargetLang = 'id';") < popupSrc.indexOf('function syncPopupControls('),
    'lastStoredTargetLang must be declared before syncPopupControls to avoid TDZ'
  );
  // Quick anchor click marks custom preset
  const anchorBlockIdx = popupSrc.indexOf('if (subtitleAnchorGroup)');
  assert.ok(anchorBlockIdx > 0 && popupSrc.slice(anchorBlockIdx, anchorBlockIdx + 400).includes('markAsCustomPreset()'));

  // Preview stage supports pendingPulseEnabled
  const prevWindow = global.window;
  const prevDoc = global.document;
  try {
    const makeNode = (tag) => ({
      tagName: String(tag || '').toUpperCase(),
      className: '',
      textContent: '',
      children: [],
      appendChild(c) { this.children.push(c); return c; }
    });
    const canvas = {
      innerHTML: '',
      textContent: '',
      children: [],
      querySelector: () => null,
      appendChild(c) {
        this.children.push(c);
        this.innerHTML += c.className + ' ' + (c.textContent || '') + (Array.isArray(c.children) ? c.children.map((x) => x.className || '').join(' ') : '');
        return c;
      }
    };
    const badge = { textContent: '' };
    global.document = {
      getElementById: () => null,
      createElement: makeNode,
      createTextNode: (t) => ({ nodeType: 3, textContent: String(t), className: '' })
    };
    global.window = {};
    delete require.cache[require.resolve('../popup/popup-preview.js')];
    require('../popup/popup-preview.js');
    const stage = global.window.ImmerseTL_Popup.preview.initFeaturePreviewStage({
      tr: (k) => k === 'lblPendingPulse' ? 'Pending-Translation Pulse' : '',
      elements: { featurePreviewCanvas: canvas, featurePreviewBadge: badge }
    });
    stage.renderFeaturePreview('pendingPulseEnabled');
    assert.equal(badge.textContent, 'Pending-Translation Pulse');
    assert.ok(canvas.innerHTML.includes('fp-pending-pulse'));
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
  }
});
