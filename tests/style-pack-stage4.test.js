const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const locales = require('../locales.js');

const ROOT_DIR = path.join(__dirname, '..');

describe('Style Pack v2.1 - Stage 4 (Live Interactive Feature Preview Stage)', () => {
  it('renders #featurePreviewStage, badge, and canvas in popup.html', () => {
    const html = fs.readFileSync(path.join(ROOT_DIR, 'popup.html'), 'utf8');
    for (const id of ['featurePreviewStage', 'featurePreviewBadge', 'featurePreviewCanvas']) {
      assert.ok(html.includes(`id="${id}"`), `Missing #${id} in popup.html`);
    }
  });

  it('wires interactive preview demos for all 10 Features-tab toggles in popup/popup-preview.js', () => {
    const js = fs.readFileSync(path.join(ROOT_DIR, 'popup', 'popup-preview.js'), 'utf8');
    const all10 = [
      'useNativeTranslation', 'isFreeFloating', 'showHoverToolbar', 'showHistory',
      'ambientGlowEnabled', 'wordGlowEnabled', 'autoEmojiEnabled', 'typewriterEffect',
      'emotionDetection', 'mangaSfxEnabled'
    ];
    for (const fid of all10) {
      assert.ok(js.includes(`case '${fid}':`), `Missing live preview case for ${fid}`);
    }
  });

  it('defines sticky stage and visual demo classes in popup.css', () => {
    const css = fs.readFileSync(path.join(ROOT_DIR, 'popup.css'), 'utf8');
    for (const cls of ['.feature-preview-card', '.fp-canvas', '.fp-mini-toolbar', '.fp-history-box', '.fp-ambient-pill', '.fp-manga-sfx']) {
      assert.ok(css.includes(cls), `Missing CSS rule ${cls}`);
    }
  });

  it('provides Feature Preview translations in all 5 supported locales', () => {
    for (const lang of ['en', 'id', 'ja', 'ko', 'zh-CN']) {
      for (const key of ['lblFeaturePreview', 'tipReplayFeature']) {
        const val = locales.t(key, lang);
        assert.ok(val && val.length > 0, `Missing ${lang}.${key}`);
      }
    }
  });
});
