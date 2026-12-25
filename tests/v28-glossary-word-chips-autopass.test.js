const test = require('node:test');
const assert = require('node:assert/strict');
const common = require('../common.js');
const history = require('../content/history.js');
const cacheMod = require('../src/cache/translation-cache.js');
const fs = require('node:fs');
const path = require('node:path');

test('inferGlossaryPass routes CJK/Hangul to pre, Latin to post, and respects explicit pass', () => {
  assert.equal(common.inferGlossaryPass('漂泊者'), 'pre');
  assert.equal(common.inferGlossaryPass('방랑자'), 'pre');
  assert.equal(common.inferGlossaryPass('Lucy'), 'post');
  assert.equal(common.inferGlossaryPass('Mr. Takahashi'), 'post');
  assert.equal(common.inferGlossaryPass('Lucy', 'auto'), 'post');
  assert.equal(common.inferGlossaryPass('漂泊者', 'auto'), 'pre');
  assert.equal(common.inferGlossaryPass('Lucy', 'pre'), 'pre');
  assert.equal(common.inferGlossaryPass('漂泊者', 'post'), 'post');
});

test('validateGlossaryEntries preserves explicit pass while keeping legacy entry shape', () => {
  const out = common.validateGlossaryEntries([
    { source: 'Lucy', target: 'Lucielle' },
    { source: 'Masa-san', target: 'Masa', pass: 'post' },
    { source: '漂泊者', target: 'Rover', pass: 'pre' }
  ]);
  assert.deepEqual(out[0], { source: 'Lucy', target: 'Lucielle' });
  assert.deepEqual(out[1], { source: 'Masa-san', target: 'Masa', pass: 'post' });
  assert.deepEqual(out[2], { source: '漂泊者', target: 'Rover', pass: 'pre' });
});

test('Unicode word-boundary matching protects Ai/Rin and handles Lucy, Masa-san, Mr. Takahashi', () => {
  const entries = [
    { source: 'Lucy', target: 'Lucielle', pass: 'auto' },
    { source: 'Masa-san', target: 'Masa' },
    { source: 'Ai', target: 'Airi', pass: 'auto' },
    { source: 'Rin', target: 'Rina', pass: 'auto' },
    { source: 'Takahashi', target: 'Mr. T', pass: 'auto' },
    { source: 'Mr. Takahashi', target: 'Boss Takahashi', pass: 'auto' }
  ];
  const merged = common.getMergedGlossaryEntries(entries, {
    includeWuwa: false,
    includeGenshin: false,
    includeHsr: false,
    includeZzz: false,
    includeArknights: false
  });

  // Pre-pass must skip Latin auto/post entries
  const pre = common.applyGlossaryPreTranslate('Wait, said Lucy and Ai.', merged);
  assert.equal(pre.maskedText, 'Wait, said Lucy and Ai.');
  assert.equal(pre.tokens.length, 0);

  // Post-pass replaces whole words safely without corrupting substrings
  const out1 = common.applyGlossaryPostTranslate("Lucy's cat met lucy, Masa-san, and Mr. Takahashi.", merged, []);
  assert.equal(out1, "Lucielle's cat met Lucielle, Masa, and Boss Takahashi.");

  const out2 = common.applyGlossaryPostTranslate('wait said again brain Ai bring during spring Rin', merged, []);
  assert.equal(out2, 'wait said again brain Airi bring during spring Rina');
});

test('computeGlossaryHash changes when entry pass stage changes', () => {
  const hAuto = cacheMod.computeGlossaryHash([{ source: 'Lucy', target: 'Lucielle' }], []);
  const hPre = cacheMod.computeGlossaryHash([{ source: 'Lucy', target: 'Lucielle', pass: 'pre' }], []);
  const hPost = cacheMod.computeGlossaryHash([{ source: 'Lucy', target: 'Lucielle', pass: 'post' }], []);
  assert.notEqual(hAuto, hPre);
  assert.notEqual(hPre, hPost);
});

test('extractWordChips strips wrapper punctuation and possessive s while keeping hyphens', () => {
  assert.deepEqual(
    history.extractWordChips("Oh! Lucy's cat & Masa-san, Mr. Takahashi?"),
    ['Oh', 'Lucy', 'cat', '&', 'Masa-san', 'Mr', 'Takahashi']
  );
  assert.deepEqual(history.extractWordChips(''), []);
});

test('saveQuickFixGlossaryEntry defaults to auto and allows updating stage', () => {
  const itl = global.window.ImmerseTL;
  itl.settings = { customGlossary: [], glossaryEnabled: false };
  const res1 = history.saveQuickFixGlossaryEntry({ source: 'Lucy', target: 'Lucielle' });
  assert.equal(res1.ok, true);
  assert.equal(res1.entry.pass, 'auto');
  assert.equal(res1.effectivePass, 'post');

  const dup = history.saveQuickFixGlossaryEntry({ source: 'Lucy', target: 'Lucielle', pass: 'auto' });
  assert.equal(dup.ok, false);
  assert.equal(dup.reason, 'duplicate');

  const upd = history.saveQuickFixGlossaryEntry({ source: 'Lucy', target: 'Lucielle', pass: 'pre' });
  assert.equal(upd.ok, true);
  assert.equal(upd.entry.pass, 'pre');
});

test('popup.html, popup-glossary.js, and locales contain required stage pill & keys', () => {
  const root = path.resolve(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'popup.html'), 'utf8');
  const glossaryJs = fs.readFileSync(path.join(root, 'popup', 'popup-glossary.js'), 'utf8');
  assert.ok(html.includes('id="glossaryPassToggle"'));
  assert.ok(glossaryJs.includes('gd-pass-pill'));
  const locales = fs.readFileSync(path.join(root, 'locales.js'), 'utf8');
  for (const key of ['lblPassAuto', 'lblPassAfterTl', 'lblPassBeforeTl', 'lblHistorySourceTrans', 'lblHistorySourceOrig', 'tipGlossaryStagePill']) {
    const matches = locales.match(new RegExp(`\\b${key}:`, 'g')) || [];
    assert.equal(matches.length, 5, `Expected ${key} in all 5 locales`);
  }
});

test('Popup glossary row renders source, target, stage pill, and delete button together in 1 row', () => {
  const { initGlossary } = require('../popup/popup-glossary.js');
  const makeEl = (tag) => {
    const el = {
      tagName: tag.toUpperCase(),
      className: '',
      textContent: '',
      title: '',
      value: '',
      style: {},
      dataset: {},
      children: [],
      listeners: {},
      classList: {
        _set: new Set(),
        add(...cls) { cls.forEach(c => this._set.add(c)); },
        remove(...cls) { cls.forEach(c => this._set.delete(c)); },
        toggle(c, force) { if (force === undefined ? !this._set.has(c) : force) this._set.add(c); else this._set.delete(c); },
        contains(c) { return this._set.has(c); }
      },
      appendChild(child) { this.children.push(child); return child; },
      addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); },
      set innerHTML(v) { if (v === '') this.children = []; this._html = v; },
      get innerHTML() { return this._html || ''; }
    };
    return el;
  };

  const prevDoc = global.document;
  const prevChrome = global.chrome;
  const listEl = makeEl('div');
  const badgeEl = makeEl('span');
  const passToggleEl = makeEl('button');
  global.document = {
    createElement: makeEl,
    createDocumentFragment: () => makeEl('fragment'),
    getElementById: (id) => (id === 'glossaryPassToggle' ? passToggleEl : null)
  };
  global.chrome = { storage: { local: { set: () => {} } } };

  try {
    const mod = initGlossary({
      commonApi: common,
      tr: (k) => ({ lblPassAfterTl: 'After TL', lblPassBeforeTl: 'Before TL', lblPassAuto: 'Auto' }[k] || ''),
      showToast: () => {},
      notifyActiveTab: () => {},
      elements: {
        glossaryListEl: listEl,
        glossaryCountBadge: badgeEl,
        glossarySourceInput: makeEl('input'),
        glossaryTargetInput: makeEl('input'),
        glossaryAddBtn: makeEl('button')
      }
    });
    mod.syncFromStorage({ customGlossary: [{ source: 'Lucy', target: 'Lucielle', pass: 'auto' }] });
    mod.renderGlossaryDrawer();

    const row = listEl.children.find((c) => c.className === 'gd-item');
    assert.ok(row, 'Expected rendered .gd-item row');
    const textWrap = row.children.find((c) => c.className === 'gd-item-text');
    const passPill = row.children.find((c) => c.className === 'gd-pass-pill');
    const delBtn = row.children.find((c) => c.className === 'gd-del');
    assert.ok(textWrap && passPill && delBtn, 'Row must contain .gd-item-text, .gd-pass-pill, and .gd-del');
    assert.equal(textWrap.children.find((c) => c.className === 'gd-src').textContent, 'Lucy');
    assert.equal(textWrap.children.find((c) => c.className === 'gd-tgt').textContent, 'Lucielle');
    assert.equal(passPill.textContent, 'After TL');
    assert.equal(delBtn.textContent, '×');
  } finally {
    global.document = prevDoc;
    global.chrome = prevChrome;
  }
});

test('CSS guardrails: popup.css prevents stage pill stretch & styles.css hides scrollbar arrows with max-height >= 100px', () => {
  const root = path.resolve(__dirname, '..');
  const popupCss = fs.readFileSync(path.join(root, 'popup.css'), 'utf8');
  const stylesCss = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');

  const pillBlock = popupCss.match(/\.gd-pass-pill\s*\{[^}]+\}/);
  assert.ok(pillBlock, 'Missing .gd-pass-pill block in popup.css');
  assert.ok(/width:\s*auto\b/.test(pillBlock[0]), '.gd-pass-pill must override global button width with width: auto');
  assert.ok(/flex:\s*0\s+0\s+auto\b/.test(pillBlock[0]), '.gd-pass-pill must use flex: 0 0 auto');

  const textBlock = popupCss.match(/\.gd-item-text\s*\{[^}]+\}/);
  assert.ok(textBlock, 'Missing .gd-item-text block in popup.css');
  assert.ok(/flex:\s*1\b/.test(textBlock[0]) && /min-width:\s*0\b/.test(textBlock[0]), '.gd-item-text must use flex: 1 and min-width: 0');

  const chipsBlock = stylesCss.match(/\.yt-hg-chips-wrap\s*\{[^}]+\}/);
  assert.ok(chipsBlock, 'Missing .yt-hg-chips-wrap block in styles.css');
  const maxH = chipsBlock[0].match(/max-height:\s*(\d+)px/);
  assert.ok(maxH && Number(maxH[1]) >= 100, 'Word chips container must have max-height >= 100px');
  assert.ok(/\.yt-hg-chips-wrap::-webkit-scrollbar-button\s*\{[^}]*display:\s*none/.test(stylesCss), 'Word chips must hide scrollbar arrow buttons');
});

test('History inline Quick-Fix focuses Replacement only after clicking a Word Chip when opened without selection', () => {
  const focused = [];
  const makeEl = (tag) => ({
    tagName: tag.toUpperCase(),
    className: '',
    textContent: '',
    value: '',
    placeholder: '',
    style: {},
    dataset: {},
    children: [],
    classList: {
      _set: new Set(),
      add(c) { this._set.add(c); },
      remove(c) { this._set.delete(c); },
      toggle(c, f) { if (f === undefined ? !this._set.has(c) : f) this._set.add(c); else this._set.delete(c); }
    },
    appendChild(child) { this.children.push(child); return child; },
    addEventListener() {},
    focus() { focused.push(this.className); },
    remove() {}
  });

  const prevDoc = global.document;
  const prevGetSel = global.window.getSelection;
  global.document = { createElement: makeEl };
  global.window.getSelection = () => ({ toString: () => '' });

  try {
    const lineEl = makeEl('div');
    lineEl.dataset.entryId = '42';
    history.openQuickGlossaryForm(lineEl, 'ルーシーが来た', 'Lucy arrived here');

    assert.ok(!focused.some((c) => c.includes('yt-hg-target')), 'Replacement must NOT be focused before chip click');
    const form = lineEl.children.find((c) => c.className === 'yt-history-glossary-form');
    const chipsWrap = form.children.find((c) => c.className === 'yt-hg-chips-wrap');
    const lucyChip = chipsWrap.children[0];
    assert.equal(lucyChip.textContent, 'Lucy');

    lucyChip.onclick({ stopPropagation() {} });
    assert.ok(focused[focused.length - 1].includes('yt-hg-target'), 'Focus must move to Replacement after clicking a Word Chip');
  } finally {
    global.document = prevDoc;
    global.window.getSelection = prevGetSel;
  }
});

