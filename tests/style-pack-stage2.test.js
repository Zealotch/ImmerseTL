const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const common = require('../common.js');
const locales = require('../locales.js');

const ROOT_DIR = path.join(__dirname, '..');

describe('Style Pack v2.1 - Stage 2 (Layout & Box Geometry)', () => {
  it('sets sensible defaults and validates subtitleAlign, subtitleMaxWidth, and subtitleRadius', () => {
    assert.equal(common.DEFAULT_SETTINGS.subtitleAlign, 'center');
    assert.equal(common.DEFAULT_SETTINGS.subtitleMaxWidth, 80);
    assert.equal(common.DEFAULT_SETTINGS.subtitleRadius, 'theme');

    const valid = common.validateSettings({
      subtitleAlign: 'left',
      subtitleMaxWidth: 65,
      subtitleRadius: 'pill'
    });
    assert.equal(valid.subtitleAlign, 'left');
    assert.equal(valid.subtitleMaxWidth, 65);
    assert.equal(valid.subtitleRadius, 'pill');

    // Out-of-bounds clamping & invalid fallback
    const clampedHigh = common.validateSettings({ subtitleMaxWidth: 140, subtitleAlign: 'justify', subtitleRadius: 'circle' });
    assert.equal(clampedHigh.subtitleMaxWidth, 95);
    assert.equal(clampedHigh.subtitleAlign, 'center');
    assert.equal(clampedHigh.subtitleRadius, 'theme');

    const clampedLow = common.validateSettings({ subtitleMaxWidth: 10 });
    assert.equal(clampedLow.subtitleMaxWidth, 50);
  });

  it('includes Layout & Shape fields in Channel Profiles and Backup/Restore', () => {
    assert.ok(common.CHANNEL_PROFILE_KEYS.includes('subtitleAlign'));
    assert.ok(common.CHANNEL_PROFILE_KEYS.includes('subtitleMaxWidth'));
    assert.ok(common.CHANNEL_PROFILE_KEYS.includes('subtitleRadius'));

    const backup = common.buildBackupPayload({ subtitleAlign: 'right', subtitleMaxWidth: 70, subtitleRadius: 'sharp' });
    const parsed = common.parseBackupPayload(JSON.stringify(backup));
    assert.equal(parsed.ok, true);
    assert.equal(parsed.data.subtitleAlign, 'right');
    assert.equal(parsed.data.subtitleMaxWidth, 70);
    assert.equal(parsed.data.subtitleRadius, 'sharp');
  });

  it('defines alignment, radius overrides, and Shorts/Compact safe-zone guards in styles.css', () => {
    const css = fs.readFileSync(path.join(ROOT_DIR, 'styles.css'), 'utf8');
    assert.ok(css.includes('--itl-sub-max-width'));
    assert.ok(css.includes('.itl-align-left'));
    assert.ok(css.includes('.itl-align-right'));
    assert.ok(css.includes('.itl-radius-sharp'));
    assert.ok(css.includes('.itl-radius-rounded'));
    assert.ok(css.includes('.itl-radius-pill'));
    assert.ok(css.includes('#yt-smart-translate-overlay.itl-shorts-mode,'));
    assert.ok(css.includes('#yt-smart-translate-overlay.itl-compact-player'));
  });

  it('renders Layout & Shape controls in popup.html and translates across all 5 locales', () => {
    const html = fs.readFileSync(path.join(ROOT_DIR, 'popup.html'), 'utf8');
    for (const id of ['layoutShapeGroup', 'layoutCollapseBtn', 'subtitleAlignGroup', 'subtitleMaxWidth', 'subtitleRadius']) {
      assert.ok(html.includes(`id="${id}"`), `Missing #${id} in popup.html`);
    }

    const keys = [
      'lblLayoutShape', 'hintLayoutShape', 'lblSubAlign',
      'alignLeft', 'alignCenter', 'alignRight',
      'lblSubMaxWidth', 'lblSubRadius',
      'radiusTheme', 'radiusSharp', 'radiusRounded', 'radiusPill'
    ];
    for (const lang of ['en', 'id', 'ja', 'ko', 'zh-CN']) {
      for (const key of keys) {
        const val = locales.t(key, lang);
        assert.ok(val && val.length > 0, `Missing ${lang}.${key}`);
      }
    }
  });
});
