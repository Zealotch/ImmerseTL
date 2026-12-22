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
