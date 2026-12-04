const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const common = require('../common.js');
const locales = require('../locales.js');

const ROOT_DIR = path.join(__dirname, '..');

describe('Style Pack v2.1 - Stage 3 (Dual-Subtitle Visual Hierarchy)', () => {
  it('defaults dualRefScale=82 and dualRefColor="auto", and validates/clamps inputs', () => {
    assert.equal(common.DEFAULT_SETTINGS.dualRefScale, 82);
    assert.equal(common.DEFAULT_SETTINGS.dualRefColor, 'auto');

    const valid = common.validateSettings({ dualRefScale: 74, dualRefColor: 'warm-gold' });
    assert.equal(valid.dualRefScale, 74);
    assert.equal(valid.dualRefColor, 'warm-gold');

    const clampedHigh = common.validateSettings({ dualRefScale: 150, dualRefColor: 'neon-red' });
    assert.equal(clampedHigh.dualRefScale, 100);
    assert.equal(clampedHigh.dualRefColor, 'auto');

    const clampedLow = common.validateSettings({ dualRefScale: 30 });
    assert.equal(clampedLow.dualRefScale, 65);
  });

  it('preserves Dual Hierarchy fields in Channel Profiles and Backup/Restore', () => {
    assert.ok(common.CHANNEL_PROFILE_KEYS.includes('dualRefScale'));
    assert.ok(common.CHANNEL_PROFILE_KEYS.includes('dualRefColor'));

    const backup = common.buildBackupPayload({ dualRefScale: 90, dualRefColor: 'sky-cyan' });
    const parsed = common.parseBackupPayload(JSON.stringify(backup));
    assert.equal(parsed.ok, true);
    assert.equal(parsed.data.dualRefScale, 90);
    assert.equal(parsed.data.dualRefColor, 'sky-cyan');
  });

  it('wires --itl-dual-ref-scale and --itl-dual-ref-color in styles.css and content/overlay.js', () => {
    const css = fs.readFileSync(path.join(ROOT_DIR, 'styles.css'), 'utf8');
    const overlay = fs.readFileSync(path.join(ROOT_DIR, 'content', 'overlay.js'), 'utf8');

    assert.ok(css.includes('--itl-dual-ref-scale'));
    assert.ok(css.includes('.itl-dual-ref-custom-color .yt-dual-romaji'));
    assert.ok(overlay.includes('--itl-dual-ref-scale'));
    assert.ok(overlay.includes('itl-dual-ref-custom-color'));
  });

  it('renders #dualRefScale & #dualRefColor in popup.html and translates across all 5 locales', () => {
    const html = fs.readFileSync(path.join(ROOT_DIR, 'popup.html'), 'utf8');
    assert.ok(html.includes('id="dualRefScale"'));
    assert.ok(html.includes('id="dualRefColor"'));

    const keys = [
      'lblDualRefScale', 'lblDualRefColor',
      'dualColorAuto', 'dualColorGray', 'dualColorGold', 'dualColorCyan', 'dualColorPink'
    ];
    for (const lang of ['en', 'id', 'ja', 'ko', 'zh-CN']) {
      for (const key of keys) {
        const val = locales.t(key, lang);
        assert.ok(val && val.length > 0, `Missing ${lang}.${key}`);
      }
    }
  });
});
