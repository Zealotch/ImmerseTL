const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function makeNode(tag = 'div') {
  const classes = new Set();
  const children = [];
  const node = {
    tagName: tag.toUpperCase(),
    id: '',
    className: '',
    isConnected: true,
    offsetWidth: 0,
    offsetHeight: 0,
    parentElement: null,
    children,
    style: {
      setProperty() {},
      removeProperty() {}
    },
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c)
    },
    appendChild(child) {
      if (child.parentElement && child.parentElement.children) {
        const idx = child.parentElement.children.indexOf(child);
        if (idx > -1) child.parentElement.children.splice(idx, 1);
      }
      child.parentElement = this;
      children.push(child);
      return child;
    },
    insertBefore(child, ref) {
      return this.appendChild(child);
    },
    querySelector(sel) {
      if (sel === '.yt-smart-translate-text') {
        return children.find((c) => c.className && c.className.includes('yt-smart-translate-text')) || null;
      }
      return null;
    },
    addEventListener() {},
    remove() {
      if (this.parentElement && this.parentElement.children) {
        const idx = this.parentElement.children.indexOf(this);
        if (idx > -1) this.parentElement.children.splice(idx, 1);
      }
      this.parentElement = null;
    }
  };
  return node;
}

test('Compact Player (Inline Preview & Miniplayer) support', async (t) => {
  const body = makeNode('body');
  const moviePlayer = makeNode('div');
  moviePlayer.id = 'movie_player';
  moviePlayer.className = 'html5-video-player';
  moviePlayer.offsetWidth = 0;
  moviePlayer.offsetHeight = 0;

  const inlinePreview = makeNode('div');
  inlinePreview.id = 'inline-preview-player';
  inlinePreview.className = 'html5-video-player';
  inlinePreview.offsetWidth = 360;
  inlinePreview.offsetHeight = 202;

  body.appendChild(moviePlayer);
  body.appendChild(inlinePreview);

  global.window = {};
  global.document = {
    body,
    documentElement: makeNode('html'),
    createElement: (tag) => makeNode(tag),
    getElementById: (id) => {
      if (id === 'inline-preview-player') return inlinePreview;
      if (id === 'movie_player') return moviePlayer;
      return null;
    },
    querySelector: (sel) => {
      if (sel.includes('#movie_player')) return moviePlayer;
      if (sel.includes('.html5-video-player')) return moviePlayer;
      return null;
    },
    querySelectorAll: () => []
  };
  global.chrome = {
    runtime: { id: 'test-ext', onMessage: { addListener() {} }, sendMessage() {} },
    storage: {
      local: { get(d, cb) { cb && cb({}); }, set() {} },
      onChanged: { addListener() {} }
    }
  };
  global.getComputedStyle = () => ({ display: 'block', visibility: 'visible', opacity: '1' });

  require('../common.js');
  require('../content/settings.js');
  const overlay = require('../content/overlay.js');

  await t.test('CASE 1: attaches to visible #inline-preview-player and adds .itl-compact-player when width < 520', async () => {
    window.ImmerseTL.settings.isSubtitleOverlayEnabled = true;
    window.ImmerseTL.settings.useNativeTranslation = true;
    await overlay.updateCustomSubtitle('Hello preview!', false, true, true);

    assert.strictEqual(overlay.element.parentElement, inlinePreview, 'Overlay attached to #inline-preview-player');
    assert.ok(overlay.element.classList.contains('itl-compact-player'), '.itl-compact-player class applied for 360px width');
  });

  await t.test('CASE 2: moves back to #movie_player and removes .itl-compact-player when inline preview hides', async () => {
    inlinePreview.offsetWidth = 0;
    inlinePreview.offsetHeight = 0;
    moviePlayer.offsetWidth = 1280;
    moviePlayer.offsetHeight = 720;

    await overlay.updateCustomSubtitle('Hello main player!', false, true, true);
    assert.strictEqual(overlay.element.parentElement, moviePlayer, 'Overlay moved to visible #movie_player');
    assert.strictEqual(overlay.element.classList.contains('itl-compact-player'), false, '.itl-compact-player removed for 1280px width');
  });

  await t.test('CASE 3: styles.css defines compact scaling and hides mini-toolbar/SFX in .itl-compact-player', () => {
    const css = fs.readFileSync(path.join(__dirname, '../styles.css'), 'utf8');
    assert.ok(css.includes('#yt-smart-translate-overlay.itl-compact-player'), 'Compact player CSS selector exists');
    assert.ok(css.includes('clamp(11px, calc(var(--font-size) * 0.45), 15px)'), 'Proportional font clamp exists');
    assert.ok(css.includes('#yt-smart-translate-overlay.itl-compact-player .itl-mini-toolbar'), 'Mini toolbar hidden in compact mode');
  });
});
