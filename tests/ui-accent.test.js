const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const common = require('../common.js');
const locales = require('../locales.js');

const ROOT_DIR = path.join(__dirname, '..');
const EXPECTED_ACCENTS = ['red', 'blue', 'pink', 'yellow', 'emerald', 'violet', 'cyan', 'mono'];

describe('UI Accent Color (v2.1)', () => {
  it('defaults to crimson red and exposes all 8 accent presets', () => {
    assert.equal(common.DEFAULT_SETTINGS.uiAccent, 'red');
    assert.deepEqual([...common.UI_ACCENTS], EXPECTED_ACCENTS);
  });

  it('validates known uiAccent values and falls back to red on invalid input', () => {
    for (const accent of EXPECTED_ACCENTS) {
      const validated = common.validateSettings({ uiAccent: accent });
      assert.equal(validated.uiAccent, accent);
    }

    for (const bad of ['', 'neon-green', null, undefined, 123, {}]) {
      const validated = common.validateSettings({ uiAccent: bad });
      assert.equal(validated.uiAccent, 'red');
    }
  });

  it('preserves uiAccent through backup export and import, and sanitizes invalid values', () => {
    const payload = common.buildBackupPayload({ uiAccent: 'violet' });
    assert.equal(payload.data.uiAccent, 'violet');

    const parsed = common.parseBackupPayload(JSON.stringify(payload));
    assert.equal(parsed.ok, true);
    assert.equal(parsed.data.uiAccent, 'violet');

    payload.data.uiAccent = 'unknown-color';
    const parsedBad = common.parseBackupPayload(payload);
    assert.equal(parsedBad.ok, true);
    assert.equal(parsedBad.data.uiAccent, 'red');
  });

  it('defines CSS variable palettes for every preset and preserves semantic danger red', () => {
    const css = fs.readFileSync(path.join(ROOT_DIR, 'popup.css'), 'utf8');

    for (const accent of EXPECTED_ACCENTS) {
      assert.match(css, new RegExp(`:root\\[data-accent="${accent}"\\]`));
    }

    for (const token of ['--accent:', '--accent-soft:', '--accent-rgb:', '--accent-contrast:', '--bg-tint:']) {
      assert.ok(css.includes(token), `Missing CSS token ${token}`);
    }

    // Semantic danger styles stay red (#ef4444 / #fca5a5)
    assert.match(css, /\.btn-danger-outline\s*\{[\s\S]*?#fca5a5/);
    assert.match(css, /\.btn-preset-delete\s*\{[\s\S]*?#ef4444/);
  });

  it('renders #ui-accent dropdown and matching quick swatches in popup.html', () => {
    const html = fs.readFileSync(path.join(ROOT_DIR, 'popup.html'), 'utf8');
    assert.ok(html.includes('id="ui-accent"'));
    assert.ok(html.includes('id="uiAccentSwatches"'));

    for (const accent of EXPECTED_ACCENTS) {
      assert.ok(html.includes(`<option value="${accent}"`), `Missing dropdown option for ${accent}`);
      assert.ok(html.includes(`data-accent-val="${accent}"`), `Missing swatch button for ${accent}`);
    }
  });

  it('provides UI accent translations across all 5 supported locales', () => {
    const keys = [
      'lblUiAccent', 'hintUiAccent',
      'accentRed', 'accentBlue', 'accentPink', 'accentYellow',
      'accentEmerald', 'accentViolet', 'accentCyan', 'accentMono'
    ];
    for (const lang of ['en', 'id', 'ja', 'ko', 'zh-CN']) {
      for (const key of keys) {
        const translated = locales.t(key, lang);
        assert.ok(translated && translated.length > 0, `Missing ${lang}.${key}`);
      }
    }
  });
});
