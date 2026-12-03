const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('Shareable Preset & Glossary Code (UTF-8 Base64, Compact Diff, Auto-Detect)', async (t) => {
  global.window = {};
  const common = require('../common.js');

  await t.test('CASE 1: encodeShareCode("preset") strips default values and decodeShareCode restores & validates them', () => {
    const code = common.encodeShareCode('preset', {
      name: 'Wuthering JP 🌸',
      icon: '🌊',
      settings: Object.assign({}, common.DEFAULT_SETTINGS, {
        subtitleTheme: 'wuwa',
        translateMode: 'dual',
        fontSize: 32
      })
    });

    assert.ok(code.startsWith('ITL2-P:'), 'Preset code uses ITL2-P: prefix');
    const decoded = common.decodeShareCode(code);
    assert.strictEqual(decoded.ok, true);
    assert.strictEqual(decoded.kind, 'preset');
    assert.strictEqual(decoded.name, 'Wuthering JP 🌸');
    assert.strictEqual(decoded.settings.subtitleTheme, 'wuwa');
    assert.strictEqual(decoded.settings.translateMode, 'dual');
    assert.strictEqual(decoded.settings.fontSize, 32);
    assert.strictEqual(decoded.settings.bgOpacity, undefined, 'Default bgOpacity stripped for compact code');
  });

  await t.test('CASE 2: encodeShareCode("glossary") handles Japanese/CJK & Emoji UTF-8 safely without btoa Latin1 error', () => {
    const entries = [
      { source: '漂泊者', target: 'Rover' },
      { source: 'てぇてぇ', target: 'Wholesome ✨' }
    ];
    const code = common.encodeShareCode('glossary', entries);
    assert.ok(code.startsWith('ITL2-G:'), 'Glossary code uses ITL2-G: prefix');

    const decoded = common.decodeShareCode(code);
    assert.strictEqual(decoded.ok, true);
    assert.strictEqual(decoded.kind, 'glossary');
    assert.deepStrictEqual(decoded.entries, entries);
  });

  await t.test('CASE 3: decodeShareCode rejects empty, unknown prefix, and corrupted payloads', () => {
    assert.strictEqual(common.decodeShareCode('').ok, false);
    assert.strictEqual(common.decodeShareCode('OTHER:abc').ok, false);
    assert.strictEqual(common.decodeShareCode('ITL2-P:!!!not-base64!!!').ok, false);
    assert.strictEqual(common.decodeShareCode('ITL2-G:e30=').ok, false);
  });

  await t.test('CASE 4: popup.html wires #sharePresetBtn, #importShareCodeBtn, and #glossaryShareBtn', () => {
    const popupHtml = fs.readFileSync(path.join(__dirname, '../popup.html'), 'utf8');
    assert.ok(popupHtml.includes('id="sharePresetBtn"'));
    assert.ok(popupHtml.includes('id="importShareCodeBtn"'));
    assert.ok(popupHtml.includes('id="glossaryShareBtn"'));
  });
});
