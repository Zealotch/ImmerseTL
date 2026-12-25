const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');

test('v2.7 Group A Bug Fixes', async (t) => {
  await t.test('1 & 7. popup.css fixes .rl-status-action width/wrap and tooltip hover z-index priority', () => {
    const css = fs.readFileSync(path.join(ROOT, 'popup.css'), 'utf8');
    assert.match(css, /\.rl-status-row\s*\{[^}]*flex-wrap:\s*wrap;/s);
    assert.match(css, /\.rl-status-label\s*\{[^}]*min-width:\s*0;/s);
    assert.match(css, /\.rl-status-action\s*\{[^}]*width:\s*auto;[^}]*white-space:\s*nowrap;/s);
    assert.match(css, /\.setting-group:focus-within\s*\{[^}]*z-index:\s*90;/s);
    assert.match(css, /\.setting-group:hover\s*\{[^}]*z-index:\s*120;/s);
  });

  await t.test('2. popup.js switchTab("tab-theme") reads live bgOpacity/bgBlur instead of stale snapshot', () => {
    const src = fs.readFileSync(path.join(ROOT, 'popup.js'), 'utf8').replace(/\r\n/g, '\n');
    assert.ok(src.includes("if (normalizedTab === 'tab-theme' && themePreviewDirty) {\n      themePreviewDirty = false;\n      pendingThemePreviewArgs = null;\n      updateThemePreview();"), 'switchTab should call updateThemePreview() with no args');
    assert.ok(src.includes("setColorState(items.fontColor, items.textGradient || 'none', { skipPreview: true });"), 'syncPopupControls should skip redundant off-tab preview');
  });

  await t.test('3. drag.js suppresses synthetic post-drag click & toggles .itl-is-dragging', () => {
    const listeners = {};
    const winListeners = {};
    const classes = new Set();
    const styles = new Map([['--drag-x', '0px'], ['--drag-y', '0px']]);
    const el = {
      classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) },
      style: {
        position: 'absolute',
        transition: '',
        setProperty: (k, v) => styles.set(k, v),
        getPropertyValue: (k) => styles.get(k) || ''
      },
      getBoundingClientRect: () => ({ left: 100, top: 100, width: 200, height: 40 }),
      parentElement: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) },
      querySelector: () => null
    };
    const handle = {
      addEventListener: (ev, fn) => { listeners[ev] = listeners[ev] || []; listeners[ev].push(fn); },
      removeEventListener: (ev, fn) => { if (listeners[ev]) listeners[ev] = listeners[ev].filter(f => f !== fn); }
    };
    global.window = {
      ImmerseTL: { settings: {} },
      getComputedStyle: () => ({ getPropertyValue: (k) => styles.get(k) || '' }),
      addEventListener: (ev, fn) => { winListeners[ev] = winListeners[ev] || []; winListeners[ev].push(fn); },
      removeEventListener: (ev, fn) => { if (winListeners[ev]) winListeners[ev] = winListeners[ev].filter(f => f !== fn); }
    };
    global.document = { querySelector: () => el.parentElement };
    delete require.cache[require.resolve('../content/drag.js')];
    const { makeDraggable } = require('../content/drag.js');
    makeDraggable(el, handle, 'dragX', 'dragY');

    let pdPrevented = false;
    listeners.pointerdown[0]({ button: 0, pointerType: 'mouse', pointerId: 1, clientX: 10, clientY: 10, preventDefault: () => { pdPrevented = true; } });
    assert.strictEqual(pdPrevented, true);
    assert.strictEqual(classes.has('itl-is-dragging'), true);

    listeners.pointermove[0]({ pointerId: 1, clientX: 30, clientY: 20 });
    listeners.pointerup[0]({ pointerId: 1 });
    assert.strictEqual(classes.has('itl-is-dragging'), false);
    assert.ok(winListeners.click && winListeners.click.length === 1);

    let clickStopped = false;
    winListeners.click[0]({ preventDefault: () => {}, stopPropagation: () => { clickStopped = true; } });
    assert.strictEqual(clickStopped, true);
    assert.strictEqual(winListeners.click.length, 0);
  });

  await t.test('4. settings.js clears rate-limit pill on Dual auto-disable & manual track switch; overlay.js guards rescue', () => {
    const banners = [];
    let cancelled = 0;
    global.CustomEvent = class CustomEvent { constructor(t, init) { this.type = t; this.detail = init && init.detail; } };
    const winListeners = {};
    global.window = {
      ImmerseTL_Common: require('../common.js'),
      ImmerseTL: {
        settings: { isSubtitleOverlayEnabled: true, useNativeTranslation: true, translateMode: 'default', targetLang: 'id' },
        translationTrigger: { cancelPendingTranslation: () => { cancelled++; } },
        overlay: { setRateLimitBanner: (v, opts) => banners.push({ v, opts }) }
      },
      __itlTrackBridgeInjected: true,
      dispatchEvent: () => {},
      addEventListener: (ev, fn) => { winListeners[ev] = fn; }
    };
    global.chrome = undefined;
    delete require.cache[require.resolve('../content/settings.js')];
    const settingsMod = require('../content/settings.js');
    global.window.ImmerseTL.settings.isSubtitleOverlayEnabled = true;
    global.window.ImmerseTL.settings.useNativeTranslation = true;
    global.window.ImmerseTL.settings.translateMode = 'default';
    global.window.ImmerseTL.settings.targetLang = 'id';

    settingsMod.applySettingsPatch({ translateMode: 'dual' });
    assert.strictEqual(cancelled, 1);
    assert.ok(banners.some(b => b.v === false && b.opts && b.opts.source === 'yt-instant'));

    const overlaySrc = fs.readFileSync(path.join(ROOT, 'content', 'overlay.js'), 'utf8');
    assert.ok(overlaySrc.includes('ITL.settings.useNativeTranslation !== true'), 'rescue callbacks must check useNativeTranslation === true');
  });

  await t.test('5. yt-track-bridge.js ignores preview video seeking & self-heals detached video', () => {
    const src = fs.readFileSync(path.join(ROOT, 'content', 'yt-track-bridge.js'), 'utf8');
    assert.ok(src.includes("el.closest('#inline-preview-player, ytd-video-preview')"));
    assert.ok(src.includes('SEEK_RESYNC_THROTTLE_MS = 2500'));
    assert.ok(src.includes('activeSeekingVideo.isConnected === false'));
  });

  await t.test('6. content.js resize handler triggers clampDragInBounds and history.ensureInBounds', () => {
    const src = fs.readFileSync(path.join(ROOT, 'content', 'content.js'), 'utf8');
    assert.ok(src.includes('ITL.overlay.clampDragInBounds()'));
    assert.ok(src.includes('ITL.history.ensureInBounds()'));
  });

  await t.test('8. background.js markMirrorCooldown preserves isRateLimit=true when extended by soft-fail', () => {
    const bg = require('../background.js');
    bg.resetMirrorCooldowns();
    const now = Date.now();
    bg.markMirrorCooldown('googleapis-gtx', now, 300000, true);
    bg.markMirrorCooldown('googleapis-gtx', now + 280000, 30000, false);
    const status = bg.getRateLimitStatus(now + 281000);
    assert.strictEqual(status.extension.coolingMirrors, 1);
    bg.resetMirrorCooldowns();
  });

  await t.test('9. common.js WuWa default=false + 2-char KR/JP boundary guard', () => {
    const glossaries = require('../data/glossaries.js');
    global.window = { ImmerseTL_Glossaries: glossaries };
    delete require.cache[require.resolve('../common.js')];
    const common = require('../common.js');

    assert.strictEqual(common.DEFAULT_SETTINGS.wuwaGlossaryEnabled, false);
    const wuwa = glossaries.BUILTIN_WUWA_GLOSSARY;
    assert.strictEqual(common.applyGlossaryPostTranslate('혼자니? 치사하다 쿠로미 アブノーマル ルパン三世', wuwa, []), '혼자니? 치사하다 쿠로미 アブノーマル ルパン三世');
    assert.strictEqual(common.applyGlossaryPostTranslate('치사는 쿠로가 アブが ルパの', wuwa, []), 'Chisa는 Kuro Games가 Abbyが Lupaの');
  });

  await t.test('10. common.js validateSettings rejects invalid theme/mode/targetLang & clones defaults', () => {
    const common = require('../common.js');
    const v = common.validateSettings({
      subtitleTheme: 'evil class',
      translateMode: 'broken',
      targetLang: 'match-yt',
      customPresets: { p1: { name: 'Bad', settings: { subtitleTheme: 'nope', targetLang: '' } } }
    });
    assert.strictEqual(v.subtitleTheme, 'invisible');
    assert.strictEqual(v.translateMode, 'default');
    assert.strictEqual(v.targetLang, common.DEFAULT_SETTINGS.targetLang);
    assert.strictEqual(v.customPresets.p1.settings.subtitleTheme, 'invisible');
    assert.notStrictEqual(v.customGlossary, common.DEFAULT_SETTINGS.customGlossary);
    assert.notStrictEqual(v.channelProfiles, common.DEFAULT_SETTINGS.channelProfiles);
    assert.notStrictEqual(v.customPresets, common.DEFAULT_SETTINGS.customPresets);
  });
});
