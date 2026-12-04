const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const common = require('../common.js');
const locales = require('../locales.js');

const ROOT_DIR = path.join(__dirname, '..');
const TEXTURES = ['none', 'grain', 'scanline', 'paper', 'grid'];

describe('v2.2 - Stage 2 (Subtle Box Texture Overlay)', () => {
  it('defaults subtitleTexture="none" and validates known textures', () => {
    assert.equal(common.DEFAULT_SETTINGS.subtitleTexture, 'none');
    assert.deepEqual([...common.SUBTITLE_TEXTURES], TEXTURES);

    for (const tex of TEXTURES) {
      assert.equal(common.validateSettings({ subtitleTexture: tex }).subtitleTexture, tex);
    }
    assert.equal(common.validateSettings({ subtitleTexture: 'marble' }).subtitleTexture, 'none');
  });

  it('includes subtitleTexture in Channel Profiles and Backup/Restore', () => {
    assert.ok(common.CHANNEL_PROFILE_KEYS.includes('subtitleTexture'));
    const backup = common.buildBackupPayload({ subtitleTexture: 'grain' });
    const parsed = common.parseBackupPayload(JSON.stringify(backup));
    assert.equal(parsed.ok, true);
    assert.equal(parsed.data.subtitleTexture, 'grain');
  });

  it('defines pure CSS texture overlays with invisible & comicHeist guards in styles.css', () => {
    const css = fs.readFileSync(path.join(ROOT_DIR, 'styles.css'), 'utf8');
    for (const tex of ['grain', 'scanline', 'paper', 'grid']) {
      assert.ok(css.includes(`.itl-tex-${tex}`), `Missing .itl-tex-${tex}`);
    }
    assert.ok(css.includes(':not(.theme-invisible):not(.theme-comicHeist)'));
  });

  it('renders #subtitleTexture in popup.html and translates across all 5 locales', () => {
    const html = fs.readFileSync(path.join(ROOT_DIR, 'popup.html'), 'utf8');
    assert.ok(html.includes('id="subtitleTexture"'));
    for (const tex of TEXTURES) {
      assert.ok(html.includes(`<option value="${tex}"`), `Missing texture option ${tex}`);
    }

    const keys = ['lblSubTexture', 'texNone', 'texGrain', 'texScanline', 'texPaper', 'texGrid'];
    for (const lang of ['en', 'id', 'ja', 'ko', 'zh-CN']) {
      for (const key of keys) {
        const val = locales.t(key, lang);
        assert.ok(val && val.length > 0, `Missing ${lang}.${key}`);
      }
    }
  });
});
