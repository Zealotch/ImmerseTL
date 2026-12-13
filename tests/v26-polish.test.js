const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('v2.6 Final Polish: Drag Craft, YT Track Force-Heal & zh-Hans/zh-Hant, Debug Info & Reduced Motion', async (t) => {
  await t.test('POLISH 1: drag.js ignores right-click & rate-limit pill, handles pointercancel, skips no-move writes & snaps to center', () => {
    const savedPatches = [];
    const handlers = {};
    const props = {};
    const el = {
      classList: { contains: () => false },
      parentElement: null,
      offsetWidth: 300,
      offsetHeight: 50,
      style: {
        transition: '',
        setProperty: (k, v) => { props[k] = v; },
        getPropertyValue: (k) => props[k] || '0px'
      },
      getBoundingClientRect: () => ({ left: 400, top: 400, width: 300, height: 50 })
    };
    const handle = {
      addEventListener: (type, fn) => { handlers[type] = fn; }
    };

    global.window = {
      innerWidth: 1280,
      innerHeight: 720,
      ImmerseTL: { settings: { isFreeFloating: true, isPositionLocked: false } },
      getComputedStyle: () => ({ getPropertyValue: (k) => props[k] || '0px' })
    };
    global.document = { fullscreenElement: null };
    global.chrome = {
      runtime: { id: 'polish-test' },
      storage: { local: { set: (obj) => savedPatches.push(obj) } }
    };

    delete require.cache[require.resolve('../content/drag.js')];
    const drag = require('../content/drag.js');
    drag.makeDraggable(el, handle, 'dragX', 'dragY');

    const baseTarget = {
      tagName: 'DIV',
      closest: () => null,
      setPointerCapture: () => {},
      releasePointerCapture: () => {}
    };

    // 1. Right-click (button=2) must NOT start drag
    handlers.pointerdown({ button: 2, clientX: 500, clientY: 420, pointerId: 1, target: baseTarget });
    handlers.pointermove({ clientX: 550, clientY: 420 });
    assert.strictEqual(props['--drag-x'], undefined);

    // 2. Clicking inside .itl-rate-limit-pill must NOT start drag
    const pillTarget = { tagName: 'SPAN', closest: (sel) => sel === '.itl-rate-limit-pill' ? {} : null };
    handlers.pointerdown({ button: 0, clientX: 500, clientY: 420, pointerId: 1, target: pillTarget });
    handlers.pointermove({ clientX: 560, clientY: 420 });
    assert.strictEqual(props['--drag-x'], undefined);

    // 3. Magnetic center-snap: moving to X=+5px (within 8px) snaps cleanly to 0px
    handlers.pointerdown({ button: 0, clientX: 500, clientY: 420, pointerId: 1, target: baseTarget });
    handlers.pointermove({ clientX: 505, clientY: 440 });
    assert.strictEqual(props['--drag-x'], '0px', 'Within 8px of center must snap magnetically to 0px');
    assert.strictEqual(props['--drag-y'], '20px');
    handlers.pointerup({ pointerId: 1, target: baseTarget });
    assert.strictEqual(savedPatches.length, 1);

    // 4. pointercancel resets drag state & transition without writing to storage
    handlers.pointerdown({ button: 0, clientX: 500, clientY: 420, pointerId: 2, target: baseTarget });
    assert.strictEqual(el.style.transition, 'none');
    handlers.pointercancel({ pointerId: 2, target: baseTarget });
    assert.strictEqual(el.style.transition, '');
    assert.strictEqual(savedPatches.length, 1, 'pointercancel must not persist interrupted drag');

    // 5. Pure click without movement skips redundant storage write
    handlers.pointerdown({ button: 0, clientX: 500, clientY: 420, pointerId: 3, target: baseTarget });
    handlers.pointerup({ pointerId: 3, target: baseTarget });
    assert.strictEqual(savedPatches.length, 1, 'No-move click must not trigger storage write');
  });

  await t.test('POLISH 2: yt-track-bridge.js switches zh-Hans <-> zh-Hant accurately and bounces on force=true', () => {
    const setCalls = [];
    let currentTrack = { languageCode: 'ko', vssId: 'a.ko', translationLanguage: { languageCode: 'zh-Hans' } };
    const fakePlayer = {
      getOption: (_mod, key) => {
        if (key === 'track') return currentTrack;
        if (key === 'tracklist') return [{ languageCode: 'ko', vssId: 'a.ko', isTranslatable: true }];
        if (key === 'translationLanguages') {
          return [{ languageCode: 'zh-Hans' }, { languageCode: 'zh-Hant' }, { languageCode: 'en' }];
        }
        return null;
      },
      setOption: (_mod, _key, val) => {
        setCalls.push(val);
        currentTrack = val;
      }
    };

    const listeners = {};
    global.window = {
      addEventListener: (type, fn) => { listeners[type] = fn; }
    };
    global.location = { pathname: '/watch' };
    global.document = { querySelector: () => fakePlayer };

    delete require.cache[require.resolve('../content/yt-track-bridge.js')];
    require('../content/yt-track-bridge.js');

    // Switching zh-Hans -> zh-TW (zh-Hant) MUST update track (not skip on base 'zh' match!)
    listeners['itl-set-yt-track']({ detail: { mode: 'translate', targetLang: 'zh-TW' } });
    assert.strictEqual(setCalls.length, 1);
    assert.strictEqual(setCalls[0].translationLanguage.languageCode, 'zh-Hant');

    // force=true bounces via baseTrack first to unstick a stalled live Auto-Translate stream
    listeners['itl-set-yt-track']({ detail: { mode: 'translate', targetLang: 'zh-TW', force: true } });
    assert.strictEqual(setCalls.length, 3);
    assert.strictEqual(setCalls[1].translationLanguage, undefined, 'Force heal bounces through baseTrack');
    assert.strictEqual(setCalls[2].translationLanguage.languageCode, 'zh-Hant', 'Force heal re-applies target translationLanguage');
  });

  await t.test('POLISH 3: Copy Debug Info includes v2.6 diagnostics and styles.css respects prefers-reduced-motion', () => {
    const popupJs = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
    assert.ok(popupJs.includes('NativeYT:'), 'Debug info reports Native/YT-Instant mode');
    assert.ok(popupJs.includes('MaxLines:'), 'Debug info reports subtitleMaxLines');
    assert.ok(popupJs.includes('autoDetect='), 'Debug info reports autoDetectGlossaryPack');

    const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
    assert.ok(css.includes('prefers-reduced-motion: reduce'), 'styles.css respects OS reduced motion');
    assert.ok(css.includes('@keyframes itl-pill-in'), 'Rate-Limit Pill has smooth entrance animation');
  });

  await t.test('BUGFIX 1-5: Cache-vs-Async race, Banner window skip, Bilingual neutral attachment & Disabled pack search', () => {
    // 1. Bilingual neutral token after terminal punctuation attaches to NEXT clause (not finished previous clause)
    global.window = { ImmerseTL: { settings: { targetLang: 'en', glossaryEnabled: false, translateMode: 'default' } } };
    delete require.cache[require.resolve('../content/translator.js')];
    const translator = require('../content/translator.js');
    const segs = translator.splitBilingualCue('えっすごい！Lahai-Roi 升空聯合學院', 'en');
    assert.deepStrictEqual(segs, [
      { text: 'えっすごい！', sl: 'ja' },
      { text: 'Lahai-Roi 升空聯合學院', sl: 'zh-CN' }
    ]);

    // 2. Multi-window .caption-window skips trailing [Music] / Click for settings banner and reads real dialogue
    delete require.cache[require.resolve('../content/caption-processor.js')];
    const cp = require('../content/caption-processor.js');
    let captured = '';
    global.window = {
      ImmerseTL: {
        settings: {},
        captionProcessor: cp,
        cueStabilizer: { process: (txt) => { captured = txt; } }
      }
    };
    global.chrome = undefined;
    const makeWin = (text) => {
      const seg = { textContent: text, offsetWidth: 100, offsetHeight: 20, contains: () => false, closest: () => win };
      const win = {
        textContent: text, style: {}, offsetWidth: 200, offsetHeight: 40,
        classList: { contains: (c) => c === 'caption-window' },
        querySelector: () => seg,
        querySelectorAll: (sel) => sel.includes('segment') ? [seg] : []
      };
      return win;
    };
    const realWin = makeWin('Real dialogue line here');
    const bannerWin = makeWin('[Music] English (auto-generated) >> Click for settings');
    const container = {
      style: {}, dataset: {}, offsetWidth: 300, offsetHeight: 80, isConnected: true,
      classList: { contains: () => false }, closest: () => null,
      querySelector: () => realWin.querySelector(),
      querySelectorAll: (sel) => sel.includes('caption-window') ? [realWin, bannerWin] : []
    };
    global.document = {
      hidden: false,
      querySelector: (sel) => sel === 'video' ? {} : null,
      querySelectorAll: (sel) => sel.includes('caption-window') ? [container] : []
    };
    global.MutationObserver = class { observe() {} disconnect() {} };
    delete require.cache[require.resolve('../content/caption-source.js')];
    require('../content/caption-source.js');
    global.window.ImmerseTL.captionSource.checkObserver();
    assert.strictEqual(captured, 'Real dialogue line here', 'Must skip [Music]/settings-banner sibling window');

    // 3. Stale async Cue A cannot overwrite a newer cached Cue B (cachedTrans bumps lastRenderedSeq)
    const pendingCallbacks = [];
    const makeDom = () => {
      const el = {
        id: '', className: '', innerHTML: '', textContent: '',
        style: { setProperty() {}, removeProperty() {}, getPropertyValue() { return ''; } }, dataset: {}, children: [], isConnected: true,
        classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } },
        appendChild(c) { this.children.push(c); return c; },
        insertBefore(c) { this.children.unshift(c); return c; },
        addEventListener() {}, querySelector: () => null, querySelectorAll: () => [],
        getBoundingClientRect: () => ({ width: 1280, height: 64 })
      };
      return el;
    };
    const player = makeDom();
    const byId = new Map();
    global.document = {
      documentElement: makeDom(),
      body: player,
      createElement: () => {
        const el = makeDom();
        Object.defineProperty(el, 'id', { get() { return this._id || ''; }, set(v) { this._id = v; if (v) byId.set(v, this); } });
        return el;
      },
      getElementById: (id) => byId.get(id) || null,
      querySelector: () => player,
      querySelectorAll: () => []
    };
    global.window = {
      ImmerseTL: {
        settings: { isSubtitleOverlayEnabled: true, useNativeTranslation: false, targetLang: 'en', translateMode: 'default', subtitleTheme: 'default', wordGlowEnabled: false, autoEmojiEnabled: false },
        translator: {
          getCachedTranslation: (txt) => txt === 'Cue B cached' ? { translation: 'Cached B Wins', sourceLang: 'ja', romaji: '' } : null,
          highlightSafeText: (s) => s
        },
        translationTrigger: {
          scheduleTranslation: (params) => { pendingCallbacks.push(params.onResult); }
        }
      }
    };
    delete require.cache[require.resolve('../content/overlay.js')];
    require('../content/overlay.js');
    const ov = global.window.ImmerseTL.overlay;
    ov.create();

    // Schedule async Cue A, then immediately render newer cached Cue B, then resolve stale Cue A
    ov.updateCustomSubtitle('Cue A slow', true, true, false);
    ov.updateCustomSubtitle('Cue B cached', true, true, false);
    assert.ok(ov.currentTextElement.innerHTML.includes('Cached B Wins'));
    pendingCallbacks[0]({ translation: 'Stale A Should Lose', sourceLang: 'ja', romaji: '' });
    assert.ok(ov.currentTextElement.innerHTML.includes('Cached B Wins'), 'Stale async Cue A must NOT overwrite newer cached Cue B');

    // 4. Repeated identical pure-foreign leak in YT Instant counts only ONCE (deduped)
    let healCalls = 0;
    global.window.ImmerseTL.settings.useNativeTranslation = true;
    global.window.ImmerseTL.syncYouTubeCaptionTrack = () => { healCalls++; };
    ov._resetNativeHealForTest();
    ov.updateCustomSubtitle('동일한 한국어 자막', true, true, false);
    ov.updateCustomSubtitle('동일한 한국어 자막', true, false, false);
    ov.updateCustomSubtitle('동일한 한국어 자막', true, false, false);
    assert.strictEqual(healCalls, 0, 'Same leaked cue re-rendered 3x must NOT false-trigger track heal');
  });
});
