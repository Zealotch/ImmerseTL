const test = require('node:test');
const assert = require('node:assert');

const common = require('../common.js');
const locales = require('../locales.js');

const byId = new Map();
function makeNode(tag = 'div') {
  const classes = new Set();
  let _id = '';
  const el = {
    tagName: tag.toUpperCase(),
    textContent: '',
    innerHTML: '',
    isConnected: true,
    children: [],
    dataset: {},
    style: {
      opacity: '1',
      display: 'flex',
      setProperty: function(k, v) { this[k] = v; },
      removeProperty: function(k) { delete this[k]; }
    },
    classList: {
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      contains: (c) => classes.has(c)
    },
    get className() { return [...classes].join(' '); },
    set className(v) { classes.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach(c => classes.add(c)); },
    set id(v) { if (_id) byId.delete(_id); _id = v; if (v) byId.set(v, el); },
    get id() { return _id; },
    appendChild: (ch) => { ch.parentElement = el; el.children.push(ch); return ch; },
    removeChild: (ch) => { el.children = el.children.filter(x => x !== ch); return ch; },
    remove: () => { if (el.parentElement) el.parentElement.removeChild(el); if (_id) byId.delete(_id); },
    querySelector: (sel) => {
      if (sel.startsWith('.')) return el.children.find(c => c.classList && c.classList.contains(sel.slice(1))) || null;
      return null;
    },
    querySelectorAll: () => []
  };
  return el;
}

const mockBody = makeNode('body');
let apiCalls = [];
let mockApiHandler = () => ({ success: true, translation: 'Default', romaji: '', sourceLang: 'ja' });

global.window = {
  ImmerseTL: {},
  ImmerseTL_Common: common,
  ImmerseTL_Locales: locales
};
global.MutationObserver = class { observe() {} disconnect() {} };
global.document = {
  documentElement: makeNode('html'),
  body: mockBody,
  createElement: (t) => makeNode(t),
  getElementById: (id) => byId.get(id) || null,
  querySelector: () => mockBody,
  querySelectorAll: () => []
};
global.chrome = {
  runtime: {
    id: 'dual-sub-test',
    lastError: null,
    onMessage: { addListener: () => {} },
    sendMessage: (msg, cb) => {
      apiCalls.push(msg);
      cb(mockApiHandler(msg));
    }
  },
  storage: {
    local: { get: (d, cb) => cb(Object.assign({}, d, global.window.ImmerseTL.settings || {})), set: () => {} },
    onChanged: { addListener: () => {} }
  }
};

require('../content/caption-processor.js');
const translator = require('../content/translator.js');
require('../content/translation-trigger.js');
require('../content/theme-renderer.js');
require('../content/settings.js');
require('../content/overlay.js');

const ITL = global.window.ImmerseTL;

test('Dual Subtitle (Romaji Top + Target Language Bottom) & 1-Click Auto-Bypass Guard', async (t) => {
  t.beforeEach(() => {
    ITL.overlay.clear();
    translator.clearCache();
    byId.clear();
    apiCalls = [];
    ITL.settings = Object.assign({}, common.DEFAULT_SETTINGS, {
      targetLang: 'en',
      translateMode: 'default',
      subtitleTheme: 'wuwa',
      useNativeTranslation: false,
      wordGlowEnabled: true,
      autoEmojiEnabled: true
    });
  });

  await t.test('CASE 1: Selecting Dual Mode in 1 click auto-disables Bypass Google and renders gray Romaji top + English bottom', async () => {
    // Start trapped in Bypass Google (useNativeTranslation: true) with Japanese text on screen
    ITL.settings.useNativeTranslation = true;
    ITL.settings.translateMode = 'dual';

    await ITL.overlay.updateCustomSubtitle('レーン様は編隊を離れておいてですが', false, true, false);
    // Even while Bypass Google is on, it must render 1 clean line, NEVER duplicate Japanese twice!
    const rawHtml = ITL.overlay.currentTextElement.innerHTML;
    assert.strictEqual(rawHtml.includes('yt-dual-romaji'), false, 'Bypass Google must never duplicate raw line onto top track');
    assert.ok(rawHtml.includes('yt-single-translation'), 'Bypass Google renders single clean line');

    // Now user selects Dual Mode (e.g. via Popup / settings patch) -> must auto-disable useNativeTranslation & translate immediately!
    mockApiHandler = () => ({
      success: true,
      translation: 'Lady Jinhsi is currently away from the garrison',
      romaji: 'Rēn-sama wa hentai wo hanarete oite desu ga',
      sourceLang: 'ja'
    });

    ITL.settings.translateMode = 'default'; // simulate switching into 'dual'
    ITL.applySettingsPatch({ translateMode: 'dual' });

    // Wait for 0ms translation-trigger timer
    await new Promise(r => setTimeout(r, 25));

    assert.strictEqual(ITL.settings.useNativeTranslation, false, 'Dual selection automatically turns OFF Bypass Google');
    const dualHtml = ITL.overlay.currentTextElement.innerHTML;
    assert.ok(dualHtml.includes('yt-dual-romaji'), 'Gray Romaji top track rendered');
    assert.ok(
      dualHtml.includes('Rēn') && dualHtml.includes('-sama') && dualHtml.includes('wa hentai wo hanarete oite desu ga'),
      'Top track contains Japanese Romaji (with honorific highlight)'
    );
    assert.ok(dualHtml.includes('Lady Jinhsi is currently away from the garrison'), 'Bottom track contains English translation');
  });

  await t.test('CASE 2: Identical source & target (e.g. English CC + English Target) collapses to 1 line instead of twin duplicates', async () => {
    ITL.settings.translateMode = 'dual';
    ITL.settings.targetLang = 'en';

    mockApiHandler = () => ({
      success: true,
      translation: 'The current pay-to-play-like feature was fun.',
      romaji: '',
      sourceLang: 'en'
    });

    await ITL.overlay.updateCustomSubtitle('The current pay-to-play-like feature was fun.', false, true, false);
    await new Promise(r => setTimeout(r, 25));

    const html = ITL.overlay.currentTextElement.innerHTML;
    assert.strictEqual(html.includes('yt-dual-romaji'), false, 'Identical English->English must NOT duplicate onto two lines');
    assert.ok(html.includes('yt-single-translation'), 'Collapses cleanly into single line');
  });

  await t.test('CASE 3: Auto-Emoji does NOT split hyphenated words like "pay-to-play-like" while still matching standalone "pay"', () => {
    ITL.settings.wordGlowEnabled = true;
    ITL.settings.autoEmojiEnabled = true;

    const hyphenated = translator.highlightSafeText('The current pay-to-play-like feature is win-win');
    assert.strictEqual(hyphenated.includes('💸'), false, 'Must NOT inject 💸 inside hyphenated "pay-to-play-like"');
    assert.strictEqual(hyphenated.includes('🎉'), false, 'Must NOT inject 🎉 inside hyphenated "win-win"');
    assert.ok(hyphenated.includes('pay-to-play-like'), 'Hyphenated compound word stays intact');

    const standalone = translator.highlightSafeText('Please pay now');
    assert.ok(standalone.includes('💸'), 'Standalone word "pay" still receives 💸 emoji');
  });

  await t.test('CASE 4: Dual mode skips 2-line context concatenation so short Japanese cues get pure single-cue Romaji in 1 request', async () => {
    ITL.settings.translateMode = 'dual';

    mockApiHandler = (msg) => ({
      success: true,
      translation: msg.text === 'すごく高い！' ? 'So expensive!' : 'Sakura bought a sword.',
      romaji: msg.text === 'すごく高い！' ? 'Sugoku takai!' : 'Sakura wa ken wo katta.',
      sourceLang: 'ja'
    });

    await translator.fetchTranslation('さくらは剣を買った', 'en', { useContext: true });
    const shortRes = await translator.fetchTranslation('すごく高い！', 'en', { useContext: true });

    assert.strictEqual(apiCalls.length, 2, 'Exactly 1 request per cue (no context fallback double-request)');
    assert.strictEqual(apiCalls[1].text, 'すごく高い！', 'Short cue sent standalone in Dual mode for pure Romaji');
    assert.strictEqual(shortRes.romaji, 'Sugoku takai!');
    assert.strictEqual(shortRes.translation, 'So expensive!');
  });

  await t.test('CASE 5: dualTopTrack switches cleanly between Auto/Romaji and Original CC (even on Japanese videos)', async () => {
    ITL.settings.translateMode = 'dual';
    ITL.settings.targetLang = 'en';

    mockApiHandler = () => ({
      success: true,
      translation: 'Thank you very much!',
      romaji: 'Dōmo arigatō gozaimasu!',
      sourceLang: 'ja'
    });

    await ITL.overlay.updateCustomSubtitle('どうもありがとうございます！', false, true, false);
    await new Promise(r => setTimeout(r, 25));

    // Default 'auto' -> Romaji on top
    let html = ITL.overlay.currentTextElement.innerHTML;
    assert.ok(html.includes('Dōmo arigatō gozaimasu!'), 'Auto mode displays Japanese Romaji');
    assert.strictEqual(html.includes('どうもありがとうございます！'), false, 'Kanji hidden while Romaji track active');

    // Switch live to 'original' -> Original Kanji/Kana CC on reference track
    ITL.applySettingsPatch({ dualTopTrack: 'original' });
    html = ITL.overlay.currentTextElement.innerHTML;
    assert.ok(html.includes('どうもありがとうございます'), 'Original mode displays raw Japanese CC');
    assert.strictEqual(html.includes('Dōmo arigatō gozaimasu!'), false, 'Romaji replaced by Original CC');
    assert.ok(html.includes('Thank you very much!'), 'Translation remains intact');

    // Switch to 'romaji' on a non-Japanese cue -> falls back cleanly to Original English CC
    translator.clearCache();
    ITL.settings.targetLang = 'id';
    ITL.settings.dualTopTrack = 'romaji';
    mockApiHandler = () => ({
      success: true,
      translation: 'Selamat pagi semuanya',
      romaji: '',
      sourceLang: 'en'
    });
    await ITL.overlay.updateCustomSubtitle('Good morning everyone', true, true, false);
    await new Promise(r => setTimeout(r, 25));

    html = ITL.overlay.currentTextElement.innerHTML;
    assert.ok(html.includes('Good morning everyone'), 'Romaji mode falls back to Original CC on non-JP source');
    assert.ok(html.includes('Selamat pagi semuanya'), 'Indonesian translation rendered');
  });

  await t.test('CASE 6: dualSwapOrder places Translation on top and Reference below while preserving speaker-name stripping', async () => {
    ITL.settings.translateMode = 'dual';
    ITL.settings.dualTopTrack = 'original';
    ITL.settings.dualSwapOrder = true;
    ITL.settings.subtitleTheme = 'metaphor';
    ITL.settings.targetLang = 'en';

    mockApiHandler = () => ({
      success: true,
      translation: 'Hello everyone!',
      romaji: 'Konnichiwa minna!',
      sourceLang: 'ja'
    });

    await ITL.overlay.updateCustomSubtitle('【ぺこら】こんにちはみんな！', false, true, false);
    await new Promise(r => setTimeout(r, 25));

    const html = ITL.overlay.currentTextElement.innerHTML;
    const transIdx = html.indexOf('yt-dual-translation yt-dual-swapped-top');
    const refIdx = html.indexOf('yt-dual-romaji yt-dual-swapped-bottom');
    assert.ok(transIdx > -1 && refIdx > -1 && transIdx < refIdx, 'Translation track appears BEFORE reference track when swapped');
    assert.match(html, /<div class="itl-metaphor-speaker"[^>]*>ぺこら<\/div>/, 'Metaphor speaker nameplate populated');
    assert.strictEqual(html.includes('【ぺこら】'), false, 'Leading speaker stripped from both swapped tracks');
  });

  await t.test('CASE 7: validateSettings enforces valid dualTopTrack and boolean dualSwapOrder, and popup.html wires #dualOptionsGroup', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const validated = common.validateSettings({
      dualTopTrack: 'invalid-mode',
      dualSwapOrder: 'not-bool'
    });
    assert.strictEqual(validated.dualTopTrack, 'auto');
    assert.strictEqual(validated.dualSwapOrder, false);

    const validCustom = common.validateSettings({
      dualTopTrack: 'original',
      dualSwapOrder: true
    });
    assert.strictEqual(validCustom.dualTopTrack, 'original');
    assert.strictEqual(validCustom.dualSwapOrder, true);

    const popupHtml = fs.readFileSync(path.join(__dirname, '../popup.html'), 'utf8');
    const popupCss = fs.readFileSync(path.join(__dirname, '../popup.css'), 'utf8');
    assert.match(popupCss, /#dualOptionsGroup\s*\{\s*display:\s*none;/, '#dualOptionsGroup hidden by default');
    assert.ok(popupHtml.includes('id="dualTopTrack"'), '#dualTopTrack select exists');
    assert.ok(popupHtml.includes('id="dualSwapOrder"'), '#dualSwapOrder toggle exists');
    assert.ok(popupHtml.includes('id="dualBlurTranslation"'), '#dualBlurTranslation toggle exists');
  });

  await t.test('CASE 8: dualBlurTranslation toggles .itl-dual-blur-translation only in Dual mode (never in Single or Bypass)', async () => {
    mockApiHandler = () => ({
      success: true,
      translation: 'Good morning!',
      romaji: 'Ohayō!',
      sourceLang: 'ja'
    });

    ITL.settings.translateMode = 'dual';
    ITL.settings.dualBlurTranslation = true;
    await ITL.overlay.updateCustomSubtitle('おはよう！', false, true, false);
    await new Promise(r => setTimeout(r, 25));

    assert.ok(ITL.overlay.element.classList.contains('itl-dual-blur-translation'), 'Blur class active in Dual mode when enabled');

    ITL.applySettingsPatch({ translateMode: 'default' });
    assert.strictEqual(ITL.overlay.element.classList.contains('itl-dual-blur-translation'), false, 'Blur class removed when switched to Single mode');

    ITL.applySettingsPatch({ translateMode: 'dual', dualBlurTranslation: false });
    assert.strictEqual(ITL.overlay.element.classList.contains('itl-dual-blur-translation'), false, 'Blur class removed when toggle is OFF');
  });

  await t.test('CASE 9: switching from Bypass/Single to Dual immediately renders 2 lines without manual targetLang toggle', async () => {
    ITL.settings.translateMode = 'default';
    ITL.settings.useNativeTranslation = true;
    ITL.settings.dualTopTrack = 'original';
    ITL.settings.dualSwapOrder = false;
    ITL.settings.subtitleTheme = 'default';
    ITL.settings.targetLang = 'en';

    mockApiHandler = () => ({
      success: true,
      translation: 'Reading the novel review.',
      romaji: '',
      sourceLang: 'id'
    });

    // 1. Caption arrives while Bypass Google (Match YouTube CC) is ON -> 1 raw line
    await ITL.overlay.updateCustomSubtitle('Membaca ulasan novel.', false, true, false);
    assert.ok(ITL.overlay.currentTextElement.innerHTML.includes('yt-single-translation'), 'Bypass renders 1 line');

    // 2. User switches Display Mode -> Dual from Popup (without touching Target Language)
    ITL.applySettingsPatch({ translateMode: 'dual', useNativeTranslation: false });
    await new Promise(r => setTimeout(r, 30));

    const html = ITL.overlay.currentTextElement.innerHTML;
    assert.ok(html.includes('yt-dual-romaji'), 'Dual reference track appears immediately');
    assert.ok(html.includes('Membaca ulasan novel.'), 'Original Indonesian CC rendered on top');
    assert.ok(html.includes('Reading the novel review.'), 'English translation rendered below');
  });
});
