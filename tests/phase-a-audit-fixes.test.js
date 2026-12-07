const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

// Rich minimal DOM & Chrome mock for end-to-end module testing
function createMockEl(tag = 'div') {
  const classes = new Set();
  const el = {
    tagName: tag.toUpperCase(),
    id: '',
    textContent: '',
    offsetWidth: 120,
    offsetHeight: 36,
    dataset: {},
    children: [],
    parentElement: null,
    get parentNode() { return el.parentElement; },
    get firstChild() { return el.children[0] || null; },
    _innerHTML: '',
    get innerHTML() { return el._innerHTML; },
    set innerHTML(v) {
      el._innerHTML = String(v || '');
      if (v === '') el.children = [];
    },
    get className() { return Array.from(classes).join(' '); },
    set className(v) {
      classes.clear();
      String(v || '').split(/\s+/).filter(Boolean).forEach(c => classes.add(c));
    },
    style: {
      opacity: '1',
      display: 'flex',
      position: 'absolute',
      transform: '',
      setProperty: function(k, v) { this[k] = v; },
      getPropertyValue: function(k) { return this[k] || ''; }
    },
    classList: {
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      contains: (c) => classes.has(c)
    },
    appendChild: (child) => {
      child.parentElement = el;
      el.children.push(child);
      return child;
    },
    insertBefore: (child, ref) => {
      child.parentElement = el;
      const idx = ref ? el.children.indexOf(ref) : -1;
      if (idx >= 0) el.children.splice(idx, 0, child);
      else el.children.unshift(child);
      return child;
    },
    removeChild: (child) => {
      el.children = el.children.filter(c => c !== child);
      child.parentElement = null;
      return child;
    },
    remove: () => {
      if (el.parentElement) el.parentElement.removeChild(el);
    },
    querySelector: (sel) => {
      if (sel.startsWith('.')) {
        const cls = sel.slice(1);
        return el.children.find(c => c.classList && c.classList.contains(cls)) || null;
      }
      return null;
    },
    querySelectorAll: function(sel) {
      if (sel.includes('.ytp-caption-segment') && el._segments) return el._segments;
      return [];
    },
    contains: () => false
  };
  return el;
}

const docListeners = {};
const winListeners = {};
const storageListeners = [];
const runtimeListeners = [];
const elementsById = new Map();
let captionTargets = [];

const mockDocEl = createMockEl('html');
const mockBody = createMockEl('body');

global.window = {
  ImmerseTL: {},
  addEventListener: (ev, fn, useCapture) => {
    winListeners[ev] = winListeners[ev] || [];
    winListeners[ev].push({ fn, useCapture: Boolean(useCapture) });
  }
};
global.MutationObserver = class {
  observe() {}
  disconnect() {}
};
global.getComputedStyle = () => ({ display: 'block', visibility: 'visible', opacity: '1' });
global.document = {
  documentElement: mockDocEl,
  body: mockBody,
  addEventListener: (ev, fn) => {
    docListeners[ev] = docListeners[ev] || [];
    docListeners[ev].push(fn);
  },
  createElement: (tag) => {
    const el = createMockEl(tag);
    let _id = '';
    Object.defineProperty(el, 'id', {
      get: () => _id,
      set: (v) => {
        if (_id) elementsById.delete(_id);
        _id = v;
        if (v) elementsById.set(v, el);
      }
    });
    return el;
  },
  getElementById: (id) => elementsById.get(id) || null,
  querySelector: (sel) => {
    if (sel === 'video') return {};
    if (sel === '.html5-video-player' || sel === '#movie_player') return mockBody;
    return null;
  },
  querySelectorAll: (sel) => {
    if (sel.includes('ytp-caption-window-container')) return captionTargets;
    return [];
  }
};

global.chrome = {
  runtime: {
    id: 'phase-a-test-id',
    lastError: null,
    onMessage: { addListener: (fn) => runtimeListeners.push(fn) },
    sendMessage: () => {}
  },
  storage: {
    local: {
      get: (defaults, cb) => cb(Object.assign({}, defaults, global.window.ImmerseTL.settings || {})),
      set: () => {}
    },
    onChanged: { addListener: (fn) => storageListeners.push(fn) }
  }
};

const common = require('../common.js');
const captionProcessor = require('../content/caption-processor.js');
const translator = require('../content/translator.js');
require('../content/theme-renderer.js');
require('../content/settings.js');
require('../content/overlay.js');
require('../content/caption-source.js');
require('../content/content.js');

const ITL = global.window.ImmerseTL;

test('Phase A Comprehensive Audit Fixes', async (t) => {
  t.beforeEach(() => {
    ITL.overlay.clear();
    ITL.captionSource.cleanup();
    elementsById.clear();
    captionTargets = [];
    ITL.settings = Object.assign({}, common.DEFAULT_SETTINGS);
    ITL.shortcuts._resetDedupForTest();
  });

  await t.test('FIX 1: Shortcut Alt+S uses window capture-phase (beats YouTube stopPropagation), deduplicates chrome.commands, and re-syncs live caption', async () => {
    ITL.settings.useNativeTranslation = true;
    assert.strictEqual(ITL.settings.isSubtitleOverlayEnabled, true);

    const keydownEntries = winListeners['keydown'] || [];
    assert.ok(keydownEntries.length > 0, 'keydown listener registered on window');
    assert.strictEqual(keydownEntries[0].useCapture, true, 'keydown listener MUST use capture phase (true) so #movie_player cannot swallow it');

    const fireKey = (eventObj) => keydownEntries.forEach(({ fn }) => fn(eventObj));

    // 1. Ctrl+Alt+S must NOT toggle ImmerseTL subtitle
    fireKey({
      altKey: true, ctrlKey: true, metaKey: false, shiftKey: false,
      code: 'KeyC', key: 'c', target: { tagName: 'DIV' }
    });
    assert.strictEqual(ITL.settings.isSubtitleOverlayEnabled, true, 'Ctrl+Alt+S should be ignored');

    // 2. Typing inside Shadow DOM search input (via composedPath) must be ignored
    fireKey({
      altKey: true, ctrlKey: false, metaKey: false, shiftKey: false,
      code: 'KeyC', key: 'c',
      target: { tagName: 'YTD-SEARCHBOX' },
      composedPath: () => [{ tagName: 'INPUT' }]
    });
    assert.strictEqual(ITL.settings.isSubtitleOverlayEnabled, true, 'Shadow DOM input should be ignored');

    // 3. Simultaneous Alt+S keydown AND chrome.commands toggle_subtitle within <250ms -> switches to Original YT CC
    let stoppedProp = false;
    fireKey({
      altKey: true, ctrlKey: false, metaKey: false, shiftKey: false,
      code: 'KeyC', key: 'c', target: { tagName: 'DIV' },
      preventDefault: () => {},
      stopPropagation: () => { stoppedProp = true; }
    });
    runtimeListeners.forEach(fn => fn({ command: 'toggle_subtitle' }, {}, () => {}));

    assert.strictEqual(stoppedProp, true, 'Should stopPropagation when Alt+S triggers');
    assert.strictEqual(ITL.settings.isSubtitleOverlayEnabled, false, 'Must toggle ONCE to false (Original YT mode)');
    assert.strictEqual(mockDocEl.classList.contains('immerselt-custom-subtitles-enabled'), false, 'Native YouTube CC is unhidden immediately');

    // 4. Press Alt+S again while a live caption is visible -> switches back ON and immediately renders active caption
    const targetNode = createMockEl('div');
    targetNode._segments = [Object.assign(createMockEl('span'), { textContent: 'Instant re-enabled subtitle!' })];
    captionTargets = [targetNode];

    ITL.shortcuts._resetDedupForTest();
    fireKey({
      altKey: true, ctrlKey: false, metaKey: false, shiftKey: false,
      code: 'KeyC', key: 'c', target: { tagName: 'DIV' },
      preventDefault: () => {},
      stopPropagation: () => {}
    });

    assert.strictEqual(ITL.settings.isSubtitleOverlayEnabled, true, 'Subtitle re-enabled');
    assert.strictEqual(mockDocEl.classList.contains('immerselt-custom-subtitles-enabled'), true, 'Native YouTube CC hidden again');
    assert.ok(
      ITL.overlay.currentTextElement && ITL.overlay.currentTextElement.innerHTML.includes('Instant re-enabled subtitle!'),
      'Active YouTube caption should immediately render on re-enable without waiting for next cue'
    );
  });

  await t.test('FIX 2: Raw audio hints enable emotion-sing and Manga SFX even after filterAudioTags strips tags from dialogue', async () => {
    ITL.settings.useNativeTranslation = true;
    ITL.settings.emotionDetection = true;
    ITL.settings.mangaSfxEnabled = true;

    const targetNode = createMockEl('div');
    targetNode._segments = [
      Object.assign(createMockEl('span'), { textContent: '♪' }),
      Object.assign(createMockEl('span'), { textContent: '[Applause]' }),
      Object.assign(createMockEl('span'), { textContent: '[Music]' }),
      Object.assign(createMockEl('span'), { textContent: 'La la thank you everyone' }),
      Object.assign(createMockEl('span'), { textContent: '♪' })
    ];
    captionTargets = [targetNode];

    let capturedCleanText = '';
    ITL.cueStabilizer = {
      process: (txt) => { capturedCleanText = txt; },
      cleanup: () => {}
    };

    ITL.captionSource.checkObserver();
    assert.strictEqual(capturedCleanText, 'La la thank you everyone', 'Dialogue sent to stabilizer remains clean');
    assert.ok(ITL.captionSource.lastRawCaptionHint.includes('♪'), 'lastRawCaptionHint preserves music notes');
    assert.ok(ITL.captionSource.lastRawCaptionHint.includes('[Applause]'), 'lastRawCaptionHint preserves [Applause]');

    await ITL.overlay.updateCustomSubtitle(capturedCleanText, false, true, false);
    assert.ok(
      ITL.overlay.currentTextElement.classList.contains('emotion-sing'),
      'emotion-sing class should activate via preserved ♪ hint'
    );

    const sfxLayer = elementsById.get('itl-manga-sfx-layer');
    assert.ok(sfxLayer, 'Manga SFX layer should be created');
    const sfxTexts = sfxLayer.children.map(c => c.textContent);
    assert.ok(sfxTexts.includes('APPLAUSE'), 'Should spawn APPLAUSE SFX from raw hint');
    assert.ok(!sfxTexts.includes('MUSIC'), 'Should ignore generic [Music] tag in Manga SFX');
  });

  await t.test('FIX 3: Smart Fallback [Asli] badge does NOT double-escape HTML when settings/theme re-render', async () => {
    ITL.settings.useNativeTranslation = false;
    ITL.settings.subtitleTheme = 'default';
    ITL.translator = translator;
    ITL.translationTrigger = {
      scheduleTranslation: (params) => {
        if (params.onError) params.onError();
      }
    };

    await ITL.overlay.updateCustomSubtitle('Test fallback stream line', true, true, false);
    assert.ok(ITL.overlay.currentTextElement.innerHTML.includes('[Asli]'));
    assert.ok(!ITL.overlay.currentTextElement.innerHTML.includes('&lt;span'), 'Initial fallback must not escape badge');

    // Now switch theme live (which triggers applyThemeAndStyles(true, false) -> forceRerender on hasValidLastTrans)
    ITL.applySettingsPatch({ subtitleTheme: 'cinema', fontColor: '#ffd700' });

    const updatedHtml = ITL.overlay.currentTextElement.innerHTML;
    assert.ok(updatedHtml.includes('[Asli]'), 'Re-rendered fallback still shows [Asli]');
    assert.ok(!updatedHtml.includes('&lt;span'), 'Re-rendered fallback must NOT double-escape badge HTML');
  });

  await t.test('FIX 4: chunkCaptionText truncates overly long unspaced Japanese/CJK captions cleanly', () => {
    const longJapanese = 'これはスペースが全くない非常に長い日本語のライブ配信字幕テキストでありそのまま放置すると画面全体を覆い尽くしてしまうため適切な長さに分割されるべき文章ですさらに言葉を続けて百文字以上の長さにします';
    assert.ok(longJapanese.length > 90);

    const chunked = captionProcessor.chunkCaptionText(longJapanese);
    assert.ok(chunked.length <= 75, `Expected CJK chunk <= 75 chars, got ${chunked.length}`);
    assert.ok(longJapanese.endsWith(chunked), 'Chunked CJK text should keep the most recent trailing characters');
  });

  await t.test('FIX 5: highlightSafeText respects wordGlowEnabled=false while keeping autoEmojiEnabled independent', () => {
    ITL.settings.wordGlowEnabled = false;
    ITL.settings.autoEmojiEnabled = false;

    const plain = translator.highlightSafeText('Hello "world" 100% Kirito-kun mantap <script>');
    assert.strictEqual(
      plain,
      'Hello "world" 100% Kirito-kun mantap &lt;script&gt;',
      'With both glow and emoji disabled, output should be strictly HTML-escaped plain text'
    );

    ITL.settings.autoEmojiEnabled = true;
    const emojiOnly = translator.highlightSafeText('mantap sekali');
    assert.ok(emojiOnly.includes('yt-auto-emoji'), 'autoEmoji should still render when enabled');
    assert.ok(!emojiOnly.includes('yt-highlight-word'), 'word-glow spans must NOT render when wordGlowEnabled=false');

    ITL.settings.wordGlowEnabled = true;
    const fullGlow = translator.highlightSafeText('mantap 100%');
    assert.ok(fullGlow.includes('yt-highlight-word'), 'word-glow span renders when enabled');
    assert.ok(fullGlow.includes('yt-highlight-number'), 'number highlight span renders when enabled');
  });

  await t.test('FIX 6: applySettingsPatch skips redundant second re-render when onMessage and storage.onChanged emit identical values', () => {
    let rerenderCount = 0;
    const origApply = ITL.overlay.applyThemeAndStyles;
    ITL.overlay.applyThemeAndStyles = (...args) => {
      rerenderCount++;
      return origApply(...args);
    };

    // 1. runtime.onMessage arrives from popup
    runtimeListeners.forEach(fn => fn(
      { action: 'updateLiveSettings', settings: { fontSize: 34, bgBlur: 14 } },
      {},
      () => {}
    ));
    assert.strictEqual(rerenderCount, 1, 'First channel triggers exactly 1 theme re-render');

    // 2. storage.onChanged arrives milliseconds later with the exact same values
    storageListeners.forEach(fn => fn(
      { fontSize: { newValue: 34 }, bgBlur: { newValue: 14 } },
      'local'
    ));
    assert.strictEqual(rerenderCount, 1, 'Identical storage echo must NOT trigger a duplicate 2nd re-render');

    ITL.overlay.applyThemeAndStyles = origApply;
  });

  await t.test('FIX 7: Manifest icons exist & are lightweight, limits match, and all popup data-i18n keys exist in EN & ID locales', () => {
    const rootDir = path.join(__dirname, '..');
    const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'manifest.json'), 'utf8'));
    const popupHtml = fs.readFileSync(path.join(rootDir, 'popup.html'), 'utf8');
    const enMessages = JSON.parse(fs.readFileSync(path.join(rootDir, '_locales/en/messages.json'), 'utf8'));
    const idMessages = JSON.parse(fs.readFileSync(path.join(rootDir, '_locales/id/messages.json'), 'utf8'));

    // Check icons
    for (const relIcon of Object.values(manifest.icons)) {
      const iconPath = path.join(rootDir, relIcon);
      assert.ok(fs.existsSync(iconPath), `Icon must exist: ${relIcon}`);
      const stat = fs.statSync(iconPath);
      assert.ok(stat.size < 50 * 1024, `Resized icon ${relIcon} should be < 50KB (actual: ${stat.size}B)`);
    }

    // Check numeric max limits in popup.html match common.SETTINGS_LIMITS
    assert.ok(popupHtml.includes('id="fontSize" min="10" max="72"'), 'fontSize slider max matches SETTINGS_LIMITS (72)');
    assert.ok(popupHtml.includes('id="bgBlur" min="0" max="50"'), 'bgBlur slider max matches SETTINGS_LIMITS (50)');

    // Check every data-i18n attribute in popup.html exists in both _locales
    const i18nMatches = [...popupHtml.matchAll(/data-i18n="([^"]+)"/g)].map(m => m[1]);
    assert.ok(i18nMatches.length > 15, 'Should find data-i18n attributes in popup.html');
    for (const key of i18nMatches) {
      assert.ok(enMessages[key] && enMessages[key].message, `Missing EN locale key: ${key}`);
      assert.ok(idMessages[key] && idMessages[key].message, `Missing ID locale key: ${key}`);
    }
  });

  await t.test('FIX 8: styles.css has zero stray literal \\n tokens and has valid emotion & theme entrance rules', () => {
    const css = fs.readFileSync(path.join(__dirname, '../styles.css'), 'utf8');
    assert.strictEqual(/(^|\s)\\n/.test(css), false, 'styles.css must NOT contain stray literal \\n tokens');
    assert.ok(css.includes('.yt-smart-translate-text.emotion-shout'), 'Direct emotion-shout selector on .yt-smart-translate-text exists');
    assert.ok(css.includes('.yt-smart-translate-text.emotion-sing'), 'Direct emotion-sing selector on .yt-smart-translate-text exists');
    assert.ok(css.includes('.yt-smart-translate-text.theme-wuwa.anim-cue-in'), 'WuWa full-mode entrance selector exists');
    assert.ok(css.includes('.itl-metaphor-wrapper.anim-cue-in'), 'Metaphor full-mode entrance selector exists');
    assert.ok(css.includes('.itl-medieval-wrapper.anim-cue-in'), 'Medieval full-mode entrance selector exists');
  });

  await t.test('FIX 9: Medieval theme auto-contrasts white default fontColor to dark parchment ink (#2c1e16) and strips duplicate speaker tags', async () => {
    ITL.settings.useNativeTranslation = true;
    ITL.settings.subtitleTheme = 'medieval';
    ITL.settings.fontColor = '#ffffff';

    await ITL.overlay.updateCustomSubtitle('[Anya]: Waku waku!', true, true, false);
    const html = ITL.overlay.currentTextElement.innerHTML;

    assert.match(html, /<div class="itl-medieval-speaker"[^>]*>Anya<\/div>/, 'Medieval speaker badge extracted');
    assert.ok(!html.includes('[Anya]'), 'Duplicate [Anya] prefix stripped from inner dialogue HTML');
    assert.ok(html.includes('#2c1e16'), 'Default #ffffff auto-contrasts to #2c1e16 dark ink on light parchment');

    // Custom non-white color must still be respected
    ITL.settings.fontColor = '#8b0000';
    await ITL.overlay.updateCustomSubtitle('[Anya]: Red ink!', true, false, false);
    assert.ok(ITL.overlay.currentTextElement.innerHTML.includes('#8b0000'), 'Custom font color is preserved on Medieval theme');
  });
});
