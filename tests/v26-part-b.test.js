const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const common = require('../common.js');
const locales = require('../locales.js');

function createMockElement(tagName = 'div') {
  const listeners = {};
  const classSet = new Set();
  const el = {
    tagName: tagName.toUpperCase(),
    id: '',
    _className: '',
    style: {
      setProperty(k, v) { this[k] = v; },
      display: ''
    },
    dataset: {},
    children: [],
    parentElement: null,
    isConnected: true,
    scrollTop: 0,
    scrollHeight: 0,
    clientHeight: 0,
    textContent: '',
    value: '',
    _innerHTML: '',
    classList: {
      add(...cls) { cls.forEach(c => classSet.add(c)); },
      remove(...cls) { cls.forEach(c => classSet.delete(c)); },
      contains(c) { return classSet.has(c); }
    },
    appendChild(child) {
      child.parentElement = el;
      el.children.push(child);
      return child;
    },
    removeChild(child) {
      const idx = el.children.indexOf(child);
      if (idx >= 0) el.children.splice(idx, 1);
      child.parentElement = null;
    },
    remove() {
      if (el.parentElement) el.parentElement.removeChild(el);
    },
    addEventListener(type, fn) {
      listeners[type] = listeners[type] || [];
      listeners[type].push(fn);
    },
    dispatchEvent(evt) {
      const list = listeners[evt.type] || [];
      for (const fn of list) fn(evt);
    },
    querySelector(sel) {
      if (sel.startsWith('.')) {
        const cls = sel.slice(1);
        for (const c of el.children) {
          if ((c.className && String(c.className).split(/\s+/).includes(cls)) || (c.classList && c.classList.contains(cls))) {
            return c;
          }
          const found = c.querySelector(sel);
          if (found) return found;
        }
      }
      return null;
    },
    querySelectorAll() { return []; },
    closest(sel) {
      if (sel.startsWith('.')) {
        const cls = sel.slice(1);
        if ((el.className && String(el.className).split(/\s+/).includes(cls)) || (el.classList && el.classList.contains(cls))) {
          return el;
        }
      }
      return el.parentElement ? el.parentElement.closest(sel) : null;
    }
  };
  Object.defineProperty(el, 'className', {
    get() { return el._className; },
    set(v) {
      el._className = String(v || '');
      classSet.clear();
      el._className.split(/\s+/).filter(Boolean).forEach(c => classSet.add(c));
    }
  });
  Object.defineProperty(el, 'innerHTML', {
    get() { return el._innerHTML; },
    set(v) { el._innerHTML = String(v || ''); }
  });
  return el;
}

function setupHistoryDom(clipboardSpy) {
  const byId = new Map();
  const body = createMockElement('body');
  const player = createMockElement('div');
  player.id = 'movie_player';
  body.appendChild(player);

  global.document = {
    body,
    fullscreenElement: null,
    createElement(tag) {
      const el = createMockElement(tag);
      Object.defineProperty(el, 'id', {
        get() { return el._id || ''; },
        set(v) {
          el._id = v;
          if (v) byId.set(v, el);
        }
      });
      return el;
    },
    getElementById(id) {
      return byId.get(id) || null;
    },
    querySelector(sel) {
      if (sel === '#movie_player') return player;
      return null;
    },
    querySelectorAll() { return []; }
  };

  global.window = global.window || {};
  global.window.ImmerseTL = {
    settings: { showHistory: true, uiLang: 'en', historyDragX: 0, historyDragY: 0 },
    translator: { highlightSafeText: (t) => t }
  };
  global.window.ImmerseTL_Locales = locales;
  Object.defineProperty(globalThis, 'navigator', {
    value: {
      clipboard: {
        writeText: clipboardSpy || (() => Promise.resolve())
      }
    },
    configurable: true,
    writable: true
  });
}

test('History Latest button appears only when scrolled up and jumps to bottom on click', () => {
  setupHistoryDom();
  delete require.cache[require.resolve('../content/history.js')];
  const history = require('../content/history.js');
  history.clear();

  history.update('First line', { translation: 'Baris pertama' }, 10);
  history.update('Second line', { translation: 'Baris kedua' }, 20);

  const overlay = history.overlay;
  const content = history.content;
  const latestBtn = overlay.querySelector('.yt-history-latest-btn');
  assert.ok(latestBtn, 'Latest button should be created inside history overlay');
  assert.equal(latestBtn.style.display, 'none');

  content.scrollHeight = 500;
  content.clientHeight = 200;
  content.scrollTop = 100;
  content.dispatchEvent({ type: 'scroll' });
  assert.equal(latestBtn.style.display, 'inline-flex');

  latestBtn.onclick({ stopPropagation() {} });
  assert.equal(content.scrollTop, 500);
  assert.equal(latestBtn.style.display, 'none');

  history.clear();
});

test('History Copy Row button formats Dual/Single/Raw text and copies via clipboard', async () => {
  const copied = [];
  setupHistoryDom((txt) => {
    copied.push(txt);
    return Promise.resolve();
  });
  delete require.cache[require.resolve('../content/history.js')];
  const history = require('../content/history.js');
  history.clear();

  assert.equal(
    history.formatHistoryRowCopyText({ raw: 'こんにちは', romaji: 'Konnichiwa', translation: 'Hello' }),
    'Konnichiwa\nHello'
  );
  assert.equal(
    history.formatHistoryRowCopyText({ raw: 'Hello', translation: 'Halo' }),
    'Halo'
  );
  assert.equal(
    history.formatHistoryRowCopyText({ raw: 'Raw only' }),
    'Raw only'
  );

  history.update('こんにちは', { romaji: 'Konnichiwa', translation: 'Hello' }, 5);
  const rowHtml = history.content.children[0].innerHTML;
  assert.ok(rowHtml.includes('yt-history-copy-btn'), 'Row HTML should include copy button');
  assert.ok(rowHtml.includes('yt-history-glossary-btn'), 'Row HTML should keep quick glossary button');

  const copyBtn = createMockElement('button');
  copyBtn.className = 'yt-history-copy-btn';
  copyBtn.dataset = { copy: 'Konnichiwa\nHello' };
  history.content.dispatchEvent({
    type: 'click',
    target: copyBtn,
    stopPropagation() {}
  });

  assert.deepEqual(copied, ['Konnichiwa\nHello']);
  await new Promise(r => setImmediate(r));
  assert.equal(copyBtn.textContent, '✓');
  if (copyBtn._copyTimer) clearTimeout(copyBtn._copyTimer);
  history.clear();
});

test('Glossary honorific preservation keeps JP/KR/Latin suffixes intact after NMT', () => {
  const entries = [
    { source: '今汐', target: 'Jinhsi' },
    { source: 'ショアキーパー', target: 'Shorekeeper' },
    { source: '금희', target: 'Jinhsi' },
    { source: '장리', target: 'Changli' },
    { source: 'Jinhsi', target: 'Jinhsi' }
  ];

  const jpSan = common.applyGlossaryPreTranslate('今汐さん、おはようございます', entries, { pass: 'pre', naturalNouns: true, targetLang: 'en' });
  assert.equal(jpSan.maskedText, 'ZXQ0QXZ、おはようございます');
  assert.equal(common.applyGlossaryPostTranslate('ZXQ0QXZ, good morning', entries, jpSan.tokens, { pass: 'post' }), 'Jinhsi-san, good morning');

  const jpSenpai = common.applyGlossaryPreTranslate('ショアキーパー先輩', entries, { pass: 'pre', naturalNouns: true, targetLang: 'id' });
  assert.equal(common.applyGlossaryPostTranslate(jpSenpai.maskedText, entries, jpSenpai.tokens, { pass: 'post' }), 'Shorekeeper-senpai');

  const krNim = common.applyGlossaryPreTranslate('금희님 감사합니다', entries, { pass: 'pre', naturalNouns: true, targetLang: 'en' });
  assert.equal(common.applyGlossaryPostTranslate('ZXQ0QXZ thank you', entries, krNim.tokens, { pass: 'post' }), 'Jinhsi-nim thank you');

  const krSsi = common.applyGlossaryPreTranslate('장리씨', entries, { pass: 'pre', naturalNouns: true, targetLang: 'id' });
  assert.equal(common.applyGlossaryPostTranslate(krSsi.maskedText, entries, krSsi.tokens, { pass: 'post' }), 'Changli-ssi');

  const krSsiParticle = common.applyGlossaryPreTranslate('장리씨는', entries, { pass: 'pre', naturalNouns: true, targetLang: 'en' });
  assert.equal(common.applyGlossaryPostTranslate('ZXQ0QXZ', entries, krSsiParticle.tokens, { pass: 'post' }), 'Changli-ssi');

  const krFalseSsi = common.applyGlossaryPreTranslate('장리 씨앗', entries, { pass: 'pre', naturalNouns: true, targetLang: 'en' });
  assert.ok(krFalseSsi.maskedText.includes('씨앗'), 'Should not strip 씨 when part of another word like 씨앗');

  const jaTarget = common.applyGlossaryPreTranslate('今汐さん', entries, { pass: 'pre', naturalNouns: true, targetLang: 'ja' });
  assert.equal(common.applyGlossaryPostTranslate(jaTarget.maskedText, entries, jaTarget.tokens, { pass: 'post' }), 'Jinhsiさん');
});

test('Part B locale keys exist in all 5 locales and _locales/en|id/messages.json', () => {
  const keys = ['btnHistoryLatest', 'tipHistoryLatest', 'tipHistoryCopy', 'tipHistoryCopied'];
  for (const lang of ['en', 'id', 'ja', 'ko', 'zh-CN']) {
    for (const k of keys) {
      assert.ok(locales.t(k, lang), `Missing ${k} in locales.js for ${lang}`);
    }
  }
  for (const lang of ['en', 'id']) {
    const msgPath = path.join(__dirname, '..', '_locales', lang, 'messages.json');
    const json = JSON.parse(fs.readFileSync(msgPath, 'utf8'));
    for (const k of keys) {
      assert.ok(json[k] && json[k].message, `Missing ${k} in _locales/${lang}/messages.json`);
    }
  }
});
