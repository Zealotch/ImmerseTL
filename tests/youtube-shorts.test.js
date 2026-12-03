const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function makeNode(tag = 'div') {
  const classes = new Set();
  const children = [];
  return {
    tagName: tag.toUpperCase(),
    id: '',
    className: '',
    isConnected: true,
    offsetWidth: 0,
    offsetHeight: 0,
    parentElement: null,
    children,
    style: { setProperty() {}, removeProperty() {} },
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
    insertBefore(child) { return this.appendChild(child); },
    querySelector(sel) {
      if (sel === '.yt-smart-translate-text') {
        return children.find((c) => c.className && c.className.includes('yt-smart-translate-text')) || null;
      }
      return null;
    },
    addEventListener() {},
    remove() { this.parentElement = null; }
  };
}

test('YouTube Shorts Support (9:16 Safe-Zone, Active Reel, Channel Profile)', async (t) => {
  const body = makeNode('body');
  const shortsPlayer = makeNode('div');
  shortsPlayer.id = 'shorts-player';
  shortsPlayer.className = 'html5-video-player';
  shortsPlayer.offsetWidth = 390;
  shortsPlayer.offsetHeight = 690;
  body.appendChild(shortsPlayer);

  global.window = {};
  global.location = { pathname: '/shorts/abc123xyz' };
  global.document = {
    body,
    documentElement: makeNode('html'),
    createElement: (tag) => makeNode(tag),
    getElementById: () => null,
    querySelector: (sel) => {
      if (sel.includes('#shorts-player')) return shortsPlayer;
      return null;
    },
    querySelectorAll: (sel) => {
      if (sel.includes('#shorts-player')) return [shortsPlayer];
      return [];
    },
    fullscreenElement: null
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
  const channelProfile = require('../content/channel-profile.js');

  await t.test('CASE 1: attaches to active #shorts-player with .itl-shorts-mode (without .itl-compact-player)', async () => {
    window.ImmerseTL.settings.isSubtitleOverlayEnabled = true;
    window.ImmerseTL.settings.useNativeTranslation = true;
    await overlay.updateCustomSubtitle('Shorts caption!', false, true, true);

    assert.strictEqual(overlay.element.parentElement, shortsPlayer, 'Attached to #shorts-player');
    assert.ok(overlay.element.classList.contains('itl-shorts-mode'), '.itl-shorts-mode applied on /shorts/');
    assert.strictEqual(overlay.element.classList.contains('itl-compact-player'), false, '.itl-compact-player not double-applied on Shorts');
  });

  await t.test('CASE 2: extractChannelInfo detects active Shorts reel channel handle', () => {
    const fakeDoc = {
      querySelector(sel) {
        if (sel.includes('ytd-reel-video-renderer[is-active] a[href^="/@"]')) {
          return { getAttribute: () => '/@MikoCh', textContent: 'Sakura Miko' };
        }
        return null;
      }
    };
    const info = channelProfile.extractChannelInfo(fakeDoc);
    assert.deepStrictEqual(info, { key: '@mikoch', name: 'Sakura Miko' });
  });

  await t.test('CASE 3: styles.css defines .itl-shorts-mode safe-zone, pure --font-size, and compact mini toolbar', () => {
    const css = fs.readFileSync(path.join(__dirname, '../styles.css'), 'utf8');
    assert.ok(css.includes('#yt-smart-translate-overlay.itl-shorts-mode'), 'Shorts CSS selector exists');
    assert.ok(css.includes('font-size: var(--font-size);'), 'Shorts uses pure custom --font-size without forced shrink');
    assert.ok(css.includes('#yt-smart-translate-overlay.itl-shorts-mode .itl-mini-toolbar'), 'Compact mini toolbar styled for Shorts mode');
  });

  await t.test('CASE 4: Fullscreen keeps overlay inside document.fullscreenElement even when Free-Floating is ON', async () => {
    const fsContainer = makeNode('div');
    fsContainer.id = 'movie_player';
    fsContainer.offsetWidth = 1920;
    fsContainer.offsetHeight = 1080;
    fsContainer.matches = (sel) => sel.includes('#movie_player');
    body.appendChild(fsContainer);

    global.location.pathname = '/watch';
    global.document.fullscreenElement = fsContainer;
    window.ImmerseTL.settings.isFreeFloating = true;

    await overlay.updateCustomSubtitle('Fullscreen line!', false, true, true);
    assert.strictEqual(overlay.element.parentElement, fsContainer, 'Overlay stays inside document.fullscreenElement in Free-Floating mode');

    global.document.fullscreenElement = null;
    window.ImmerseTL.settings.isFreeFloating = false;
  });

  await t.test('CASE 5: Shorts lock (isShortsPositionLocked) is independent from Watch/Fullscreen lock (isPositionLocked)', async () => {
    global.location.pathname = '/shorts/abc123xyz';
    window.ImmerseTL.settings.isPositionLocked = true;
    window.ImmerseTL.settings.isShortsPositionLocked = false;
    await overlay.updateCustomSubtitle('Shorts unlocked!', false, true, true);

    assert.strictEqual(overlay.element.classList.contains('itl-position-locked'), false, 'Shorts stays unlocked even when Watch/Fullscreen is locked');

    window.ImmerseTL.applySettingsPatch({ isShortsPositionLocked: true });
    assert.strictEqual(overlay.element.classList.contains('itl-position-locked'), true, 'Shorts locks independently via isShortsPositionLocked');
  });

  await t.test('CASE 6: shortsFontSize & shortsTranslateMode are independent from Watch/Fullscreen fontSize & translateMode', async () => {
    let lastFontVar = '';
    const origSetProp = overlay.element.style.setProperty;
    overlay.element.style.setProperty = (k, v) => {
      if (k === '--font-size') lastFontVar = v;
      origSetProp(k, v);
    };

    global.location.pathname = '/shorts/abc123xyz';
    window.ImmerseTL.applySettingsPatch({ fontSize: 34, shortsFontSize: 20 });
    assert.strictEqual(lastFontVar, '20px', 'Shorts applies shortsFontSize (20px) without affecting Watch fontSize (34px)');

    window.ImmerseTL.applySettingsPatch({ shortsFontSize: 22 });
    assert.strictEqual(window.ImmerseTL.settings.fontSize, 34, 'Watch fontSize remains untouched');
    assert.strictEqual(window.ImmerseTL.settings.shortsFontSize, 22, 'Shorts fontSize updated independently');
  });
});
