const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('v2.6 Ultra-Seamless Streaming: Zero Class Wipe, Exact 980px Clamp, Live Coalesce & Hide-Grace', async (t) => {
  await t.test('SEAMLESS 1: Non-destructive classList preserves running animation & avoids emotion reflow on rolling updates', () => {
    let offsetWidthReads = 0;
    let classNameWrites = 0;

    const makeEl = () => {
      const clsSet = new Set();
      const el = {
        id: '',
        innerHTML: '',
        textContent: '',
        style: { setProperty() {}, removeProperty() {}, getPropertyValue() { return ''; } },
        dataset: {},
        children: [],
        isConnected: true,
        classList: {
          add(...cs) { cs.forEach(c => clsSet.add(c)); },
          remove(...cs) { cs.forEach(c => clsSet.delete(c)); },
          contains(c) { return clsSet.has(c); }
        },
        get offsetWidth() {
          if (clsSet.has('yt-smart-translate-text')) offsetWidthReads++;
          return 600;
        },
        get className() { return Array.from(clsSet).join(' '); },
        set className(v) { classNameWrites++; clsSet.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => clsSet.add(c)); },
        appendChild(c) { this.children.push(c); return c; },
        insertBefore(c) { this.children.unshift(c); return c; },
        addEventListener() {},
        querySelector: () => null,
        querySelectorAll: () => [],
        getBoundingClientRect: () => ({ width: 1920, height: 64 })
      };
      return el;
    };

    const player = makeEl();
    const byId = new Map();
    global.document = {
      documentElement: makeEl(),
      body: player,
      createElement: () => {
        const el = makeEl();
        Object.defineProperty(el, 'id', { get() { return this._id || ''; }, set(v) { this._id = v; if (v) byId.set(v, this); } });
        return el;
      },
      getElementById: (id) => byId.get(id) || null,
      querySelector: () => player,
      querySelectorAll: () => []
    };

    const glossaries = require('../data/glossaries.js');
    global.window = { ImmerseTL_Glossaries: glossaries };
    delete require.cache[require.resolve('../common.js')];
    const common = require('../common.js');

    global.window = {
      ImmerseTL_Common: common,
      ImmerseTL: {
        settings: {
          isSubtitleOverlayEnabled: true,
          useNativeTranslation: true,
          targetLang: 'en',
          translateMode: 'default',
          subtitleTheme: 'wuwa',
          fontSize: 28,
          fontWeight: 800,
          subtitleMaxWidth: 80,
          subtitleMaxLines: '2',
          animationLevel: 'full',
          emotionDetection: true,
          wordGlowEnabled: true,
          autoEmojiEnabled: false,
          glossaryEnabled: false
        },
        translator: {
          getCachedTranslation: () => null,
          highlightSafeText: (s) => s,
          postProcessTranslation: (s) => s
        }
      }
    };

    delete require.cache[require.resolve('../content/overlay.js')];
    require('../content/overlay.js');
    const ov = global.window.ImmerseTL.overlay;
    ov.create();

    // 1. Initial new cue with "!" -> sets anim-cue-in & emotion-shout
    ov.updateCustomSubtitle('Watch out!', true, true, false);
    assert.strictEqual(ov.currentTextElement.classList.contains('anim-cue-in'), true);
    assert.strictEqual(ov.currentTextElement.classList.contains('emotion-shout'), true);
    assert.strictEqual(ov.currentTextElement.classList.contains('theme-wuwa'), true);

    const reflowsAfterFirst = offsetWidthReads;
    const classWritesAfterFirst = classNameWrites;

    // 2. Rolling update with same emotion ("!") -> must NOT wipe anim-cue-in via className= AND must NOT force reflow!
    ov.updateCustomSubtitle('Watch out! Incoming attack!', true, false, false);
    assert.strictEqual(ov.currentTextElement.classList.contains('anim-cue-in'), true, 'Running entrance animation preserved');
    assert.strictEqual(ov.currentTextElement.classList.contains('emotion-shout'), true, 'Active emotion class preserved');
    assert.strictEqual(classNameWrites, classWritesAfterFirst, 'Must not overwrite className on rolling updates');
    assert.strictEqual(offsetWidthReads, reflowsAfterFirst, 'Must not force offsetWidth reflow for unchanged emotion on rolling update');

    // 3. On 1920px Fullscreen with 980px CSS max-width + bold 800 font + 2-line clamp:
    // A 180-char sentence MUST be clamped strictly to <= 105 chars (fitting 2 lines inside 980px, NOT 144 chars!)
    const long180 = 'First old sentence that already passed on screen earlier. Second middle clause talking about something else. Third final exciting clause that must fit cleanly inside two lines right now!';
    ov.updateCustomSubtitle(long180, true, true, false);
    const renderedPlain = ov.currentTextElement.innerHTML.replace(/<[^>]+>/g, '').trim();
    assert.ok(renderedPlain.length <= 105, `Expected 1080p 2-line clamp <= 105 chars for 980px box, got ${renderedPlain.length}`);
    assert.ok(renderedPlain.includes('two lines right now!'), 'Must preserve newest trailing clause');
  });

  await t.test('SEAMLESS 2: YT Instant micro-coalesces rapid mid-sentence revisions (<110ms) while painting new cues immediately', async () => {
    let htmlUpdates = 0;
    const makeEl = () => {
      let _html = '';
      const clsSet = new Set();
      return {
        id: '',
        get innerHTML() { return _html; },
        set innerHTML(v) {
          _html = v;
          if (clsSet.has('yt-smart-translate-text')) htmlUpdates++;
        },
        textContent: '',
        style: { setProperty() {}, removeProperty() {}, getPropertyValue() { return ''; } },
        dataset: {},
        children: [],
        isConnected: true,
        classList: {
          add(...cs) { cs.forEach(c => clsSet.add(c)); },
          remove(...cs) { cs.forEach(c => clsSet.delete(c)); },
          contains(c) { return clsSet.has(c); }
        },
        appendChild(c) { this.children.push(c); return c; },
        insertBefore(c) { this.children.unshift(c); return c; },
        addEventListener() {},
        querySelector: () => null,
        querySelectorAll: () => [],
        getBoundingClientRect: () => ({ width: 1280, height: 64 })
      };
    };
    const player = makeEl();
    const byId = new Map();
    global.document = {
      documentElement: makeEl(),
      body: player,
      createElement: () => {
        const el = makeEl();
        Object.defineProperty(el, 'id', { get() { return this._id || ''; }, set(v) { this._id = v; if (v) byId.set(v, this); } });
        return el;
      },
      getElementById: (id) => byId.get(id) || null,
      querySelector: () => player,
      querySelectorAll: () => []
    };
    global.window = {
      ImmerseTL: {
        settings: {
          isSubtitleOverlayEnabled: true,
          useNativeTranslation: true,
          targetLang: 'en',
          translateMode: 'default',
          subtitleTheme: 'default',
          wordGlowEnabled: false,
          autoEmojiEnabled: false,
          glossaryEnabled: false
        },
        translator: { getCachedTranslation: () => null, highlightSafeText: (s) => s, postProcessTranslation: (s) => s }
      }
    };

    delete require.cache[require.resolve('../content/overlay.js')];
    require('../content/overlay.js');
    const ov = global.window.ImmerseTL.overlay;
    ov.create();
    htmlUpdates = 0;

    // New cue paints immediately at 0ms
    ov.updateCustomSubtitle('I think we', false, true, true);
    assert.strictEqual(htmlUpdates, 1, 'New cue renders immediately at 0ms');

    // 4 rapid micro-revisions within 10ms (bypassSchedule=true, isNewCue=false, forceRerender=false)
    ov.updateCustomSubtitle('I think we can', false, false, true);
    ov.updateCustomSubtitle('I think we can win', false, false, true);
    ov.updateCustomSubtitle('I think we can win this', false, false, true);
    ov.updateCustomSubtitle('I think we can win this fight', false, false, true);
    assert.strictEqual(htmlUpdates, 1, 'Rapid micro-revisions coalesce instead of jittering 4x immediately');

    await new Promise((r) => setTimeout(r, 140));
    assert.strictEqual(htmlUpdates, 2, 'Coalesced final revision paints smoothly once');
    assert.ok(ov.currentTextElement.innerHTML.includes('I think we can win this fight'));
  });

  await t.test('SEAMLESS 3: Adaptive Live Hide-Grace returns 1100ms on live streams vs 500ms on VOD, and CSS disables text-wrap: balance under clamp', () => {
    let liveActive = false;
    global.window = {
      ImmerseTL: {
        settings: { minHoldTime: 'off' },
        cueStabilizer: { isLiveAntiBurstActive: () => liveActive }
      }
    };
    global.chrome = undefined;
    global.document = { hidden: false, querySelector: () => null, querySelectorAll: () => [] };
    delete require.cache[require.resolve('../content/caption-source.js')];
    require('../content/caption-source.js');
    const cs = global.window.ImmerseTL.captionSource;

    assert.strictEqual(cs.getHideGraceMs(), 500, 'VOD default hide-grace remains 500ms');
    liveActive = true;
    assert.strictEqual(cs.getHideGraceMs(), 1100, 'Live stream hide-grace extends to 1100ms to prevent breath-pause blinking');
    global.window.ImmerseTL.settings.minHoldTime = '2500';
    assert.strictEqual(cs.getHideGraceMs(), 2500, 'Explicit higher user minHoldTime still takes precedence');

    const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
    assert.ok(css.includes('text-wrap: normal !important;'), 'Clamp rules must override text-wrap: balance so 2 lines never split into 3');
  });
});
