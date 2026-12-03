const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('Tahap 2: Typography Studio, Text Gradient & Dynamic Speaker Color Coding', async (t) => {
  global.window = {};
  const common = require('../common.js');

  await t.test('CASE 1: sanitizeCustomFontName strips unsafe chars and resolveFontFamilyStack includes CJK fallback', () => {
    assert.strictEqual(common.sanitizeCustomFontName('Poppins; <script>'), 'Poppins script');
    const stack = common.resolveFontFamilyStack('custom', 'Poppins');
    assert.ok(stack.startsWith("'Poppins',") && stack.includes('Noto Sans JP'));
    assert.ok(common.resolveFontFamilyStack('mono').includes('JetBrains Mono'));
  });

  await t.test('CASE 2: getSpeakerColor is deterministic per speaker and adapts to light/dark themes', () => {
    const c1 = common.getSpeakerColor('Pekora', false);
    const c2 = common.getSpeakerColor('pekora ', false);
    const cLight = common.getSpeakerColor('Pekora', true);
    assert.strictEqual(c1, c2, 'Case-insensitive deterministic color');
    assert.ok(c1.startsWith('#') && cLight.startsWith('#'));
    assert.notStrictEqual(c1, cLight, 'Light theme uses dark-ink palette');
  });

  await t.test('CASE 3: validateSettings clamps fontWeight (400..900), letterSpacing (-1..6), and whitelists textGradient', () => {
    const v = common.validateSettings({
      fontWeight: 1200,
      letterSpacing: -5,
      textGradient: 'invalid-grad',
      fontFamily: 'unknown-font'
    });
    assert.strictEqual(v.fontWeight, 900);
    assert.strictEqual(v.letterSpacing, -1);
    assert.strictEqual(v.textGradient, 'none');
    assert.strictEqual(v.fontFamily, 'default');
  });

  await t.test('CASE 4: styles.css preserves full-color Auto Emoji when .itl-text-gradient is active & popup.html wires all controls', () => {
    const css = fs.readFileSync(path.join(__dirname, '../styles.css'), 'utf8');
    assert.ok(css.includes('#yt-smart-translate-overlay.itl-text-gradient .yt-auto-emoji'));
    assert.ok(css.includes('-webkit-text-fill-color: initial !important'));

    const html = fs.readFileSync(path.join(__dirname, '../popup.html'), 'utf8');
    ['fontFamily', 'customFontName', 'fontWeight', 'letterSpacing', 'textGradient', 'speakerColorEnabled'].forEach((id) => {
      assert.ok(html.includes(`id="${id}"`), `#${id} exists in popup.html`);
    });
  });
});
