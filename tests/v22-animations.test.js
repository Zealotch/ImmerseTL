const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const common = require('../common.js');
const locales = require('../locales.js');

const ROOT_DIR = path.join(__dirname, '..');
const NEW_ANIMS = ['drop-in', 'zoom-fade', 'type-snap', 'glow-reveal'];

describe('v2.2 - Stage 3 (4 New Subtitle Animations)', () => {
  it('validates all 4 new animationLevel values in common.js', () => {
    for (const anim of NEW_ANIMS) {
      assert.equal(common.validateSettings({ animationLevel: anim }).animationLevel, anim);
    }
  });

  it('defines CSS keyframes/classes in styles.css, popup.css, and wires overlay.js + popup-preview.js', () => {
    const stylesCss = fs.readFileSync(path.join(ROOT_DIR, 'styles.css'), 'utf8');
    const popupCss = fs.readFileSync(path.join(ROOT_DIR, 'popup.css'), 'utf8');
    const overlayJs = fs.readFileSync(path.join(ROOT_DIR, 'content', 'overlay.js'), 'utf8');
    const previewJs = fs.readFileSync(path.join(ROOT_DIR, 'popup', 'popup-preview.js'), 'utf8');

    for (const anim of NEW_ANIMS) {
      assert.ok(stylesCss.includes(`.anim-${anim}`), `Missing .anim-${anim} in styles.css`);
      assert.ok(popupCss.includes(`.prev-anim-${anim}`), `Missing .prev-anim-${anim} in popup.css`);
      assert.ok(overlayJs.includes(`animType === '${anim}'`), `Missing ${anim} branch in overlay.js`);
      assert.ok(previewJs.includes(`'${anim}': 'prev-anim-${anim}'`), `Missing ${anim} mapping in popup-preview.js`);
    }
  });

  it('renders all 4 new options in popup.html and translates across all 5 locales', () => {
    const html = fs.readFileSync(path.join(ROOT_DIR, 'popup.html'), 'utf8');
    for (const anim of NEW_ANIMS) {
      assert.ok(html.includes(`<option value="${anim}"`), `Missing option ${anim} in popup.html`);
    }

    const keys = ['animDropIn', 'animZoomFade', 'animTypeSnap', 'animGlowReveal'];
    for (const lang of ['en', 'id', 'ja', 'ko', 'zh-CN']) {
      for (const key of keys) {
        const val = locales.t(key, lang);
        assert.ok(val && val.length > 0, `Missing ${lang}.${key}`);
      }
    }
  });
});
