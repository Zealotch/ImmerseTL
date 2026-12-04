const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const common = require('../common.js');
const locales = require('../locales.js');

const ROOT_DIR = path.join(__dirname, '..');
const NEW_THEMES = ['jrpgPixel', 'vtuberPop', 'editorial', 'lofiChalk'];
const NEW_ANIMS = ['blur-focus', 'word-pop', 'elastic-wave'];

describe('Style Pack v2.1 - Stage 1 (4 Themes, 3 Animations, Preview Replay)', () => {
  it('registers all 4 new themes in THEME_TOKENS and styles.css', () => {
    const css = fs.readFileSync(path.join(ROOT_DIR, 'styles.css'), 'utf8');
    for (const theme of NEW_THEMES) {
      assert.ok(common.THEME_TOKENS[theme], `Missing THEME_TOKENS.${theme}`);
      assert.ok(css.includes(`.yt-smart-translate-text.theme-${theme}`), `Missing CSS for theme-${theme}`);
    }
  });

  it('validates all 3 new kinetic animations in validateSettings and styles.css', () => {
    const css = fs.readFileSync(path.join(ROOT_DIR, 'styles.css'), 'utf8');
    for (const anim of NEW_ANIMS) {
      const validated = common.validateSettings({ animationLevel: anim });
      assert.equal(validated.animationLevel, anim);
      assert.ok(css.includes(`.anim-${anim}`) || css.includes(`.itl-${anim}`), `Missing CSS for ${anim}`);
    }
  });

  it('includes anti-conflict guard for word-pop in content/overlay.js', () => {
    const overlay = fs.readFileSync(path.join(ROOT_DIR, 'content', 'overlay.js'), 'utf8');
    assert.ok(overlay.includes("animType === 'word-pop'"));
    assert.ok(overlay.includes('applyWordPopStagger'));
    assert.ok(overlay.includes('plainWords.length > 35'));
  });

  it('renders new theme/animation options and #replayPreviewAnimBtn in popup.html', () => {
    const html = fs.readFileSync(path.join(ROOT_DIR, 'popup.html'), 'utf8');
    assert.ok(html.includes('id="replayPreviewAnimBtn"'));
    for (const theme of NEW_THEMES) {
      assert.ok(html.includes(`<option value="${theme}"`), `Missing theme option ${theme}`);
    }
    for (const anim of NEW_ANIMS) {
      assert.ok(html.includes(`<option value="${anim}"`), `Missing animation option ${anim}`);
    }
  });

  it('provides translations for all new themes, animations, and replay tooltip in all 5 locales', () => {
    const keys = [
      'themeJrpgPixel', 'themeVtuberPop', 'themeEditorial', 'themeLofiChalk',
      'animBlurFocus', 'animWordPop', 'animElasticWave', 'tipReplayAnim'
    ];
    for (const lang of ['en', 'id', 'ja', 'ko', 'zh-CN']) {
      for (const key of keys) {
        const val = locales.t(key, lang);
        assert.ok(val && val.length > 0, `Missing ${lang}.${key}`);
      }
    }
  });
});
