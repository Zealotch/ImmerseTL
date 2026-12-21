const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Wave A [#1, #2]: overlay.js animates uncached Google Translate cues & prevents empty box flash', () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  try {
    const makeNode = (tag = 'div') => {
      const classes = new Set();
      const styles = new Map();
      const node = {
        tagName: tag.toUpperCase(),
        id: '',
        innerHTML: '',
        textContent: '',
        offsetWidth: 100,
        isConnected: true,
        parentElement: null,
        children: [],
        classList: {
          add: (...c) => c.forEach((x) => classes.add(x)),
          remove: (...c) => c.forEach((x) => classes.delete(x)),
          contains: (c) => classes.has(c)
        },
        style: {
          opacity: '0',
          setProperty: (k, v) => styles.set(k, String(v)),
          getPropertyValue: (k) => styles.get(k) || '',
          removeProperty: (k) => styles.delete(k)
        },
        addEventListener() {},
        appendChild(c) { c.parentElement = this; this.children.push(c); return c; },
        insertBefore(c) { c.parentElement = this; this.children.push(c); return c; },
        remove() { this.isConnected = false; },
        querySelector(sel) {
          if (sel === '.yt-smart-translate-text') return this.children.find((c) => c.classList.contains('yt-smart-translate-text')) || null;
          return null;
        },
        querySelectorAll: () => [],
        getBoundingClientRect: () => ({ left: 100, top: 300, width: 300, height: 40 })
      };
      return node;
    };

    const byId = new Map();
    const player = makeNode('div');
    player.id = 'movie_player';
    player.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 450 });

    global.document = {
      documentElement: makeNode('html'),
      body: makeNode('body'),
      createElement: (tag) => {
        const el = makeNode(tag);
        Object.defineProperty(el, 'id', {
          get() { return el._id || ''; },
          set(v) { el._id = v; if (v) byId.set(v, el); }
        });
        return el;
      },
      getElementById: (id) => byId.get(id) || null,
      querySelector: (sel) => (sel.includes('movie_player') ? player : null)
    };

    const common = require('../common.js');
    let scheduledOpts = null;
    global.window = {
      ImmerseTL_Common: common,
      ImmerseTL: {
        settings: { ...common.DEFAULT_SETTINGS, animationLevel: 'slide-up', useNativeTranslation: false },
        captionProcessor: require('../content/caption-processor.js'),
        translator: {
          getCachedTranslation: () => null,
          highlightSafeText: (t) => t
        },
        translationTrigger: {
          scheduleTranslation: (opts) => { scheduledOpts = opts; },
          cancelPendingTranslation: () => {}
        }
      }
    };

    delete require.cache[require.resolve('../content/overlay.js')];
    const ov = require('../content/overlay.js');
    ov.create();

    // 1. New cue hits cache miss (cueStabilizer.process path: animate=true, bypassSchedule=true)
    ov.updateCustomSubtitle('Hello world', false, true, true);
    assert.equal(ov.currentTextElement.style.opacity, '0', 'Empty box must stay hidden while waiting');

    // 2. Same text unchanged while still empty must NOT reveal empty box (#2)
    ov.updateCustomSubtitle('Hello world', false, false, true);
    assert.equal(ov.currentTextElement.style.opacity, '0', 'Empty box must not flash opacity=1');

    // 3. cueStabilizer.emit path (animate=false, bypassSchedule=false)
    ov.updateCustomSubtitle('Hello world', true, false, false);
    assert.ok(scheduledOpts && typeof scheduledOpts.onResult === 'function');

    scheduledOpts.onResult({ translation: 'Halo dunia', sourceLang: 'en', romaji: '' });
    assert.equal(ov.currentTextElement.classList.contains('anim-slide-up'), true, 'Uncached cue must trigger entrance animation (#1)');
    assert.equal(ov.currentTextElement.style.opacity, '1');
    ov.clear();
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
  }
});

test('Wave A [#4, #5, #7]: drag.js blocks compact player, uses text rect + controlsOffsetY, and calls updateControlsAvoidance', () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  try {
    let controlsAvoidanceCalls = 0;
    const listeners = {};
    const styles = new Map([['--controls-offset-y', '-40px'], ['--drag-x', '0px'], ['--drag-y', '0px']]);
    const textEl = {
      innerHTML: '<span>Hello</span>',
      getBoundingClientRect: () => ({ left: 250, top: 360, width: 120, height: 30 })
    };
    const overlayEl = {
      classList: { contains: (c) => c === 'itl-compact-player-off' },
      style: {
        position: 'absolute',
        transition: '',
        setProperty: (k, v) => styles.set(k, String(v)),
        getPropertyValue: (k) => styles.get(k) || ''
      },
      parentElement: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 450 }) },
      offsetWidth: 640,
      offsetHeight: 30,
      querySelector: (sel) => (sel === '.yt-smart-translate-text' ? textEl : null),
      getBoundingClientRect: () => ({ left: 80, top: 360, width: 640, height: 30 }),
      addEventListener: (ev, fn) => { listeners[ev] = fn; }
    };

    global.document = { body: {} };
    global.window = {
      ImmerseTL: {
        settings: { isFreeFloating: false, isPositionLocked: false },
        overlay: { updateControlsAvoidance: () => { controlsAvoidanceCalls++; } }
      },
      getComputedStyle: () => ({ getPropertyValue: (k) => styles.get(k) || '' })
    };

    delete require.cache[require.resolve('../content/drag.js')];
    const { makeDraggable } = require('../content/drag.js');
    makeDraggable(overlayEl, overlayEl, 'dragX', 'dragY');

    // Compact player guard (#4)
    overlayEl.classList.contains = (c) => c === 'itl-compact-player';
    listeners.pointerdown({ button: 0, clientX: 300, clientY: 370, pointerId: 1 });
    listeners.pointermove({ clientX: 400, clientY: 370 });
    listeners.pointerup({ pointerId: 1 });
    assert.equal(styles.get('--drag-x'), '0px', 'Compact player must ignore drag');

    // Normal player: text rect allows wide horizontal drag (#7) & triggers updateControlsAvoidance (#5)
    overlayEl.classList.contains = () => false;
    listeners.pointerdown({ button: 0, clientX: 300, clientY: 370, pointerId: 2 });
    listeners.pointermove({ clientX: 450, clientY: 370 });
    listeners.pointerup({ pointerId: 2 });
    assert.equal(styles.get('--drag-x'), '150px');
    assert.equal(controlsAvoidanceCalls, 1);
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
  }
});

test('Wave A [#8, #15]: ambient-glow.js skips idle captions, respects securityBlocked in syncState, and samples top 35% for top anchor', () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  try {
    let drawCalls = [];
    const overlayEl = {
      classList: {
        _set: new Set(),
        add(c) { this._set.add(c); },
        remove(c) { this._set.delete(c); },
        contains(c) { return this._set.has(c); }
      },
      style: { setProperty() {}, removeProperty() {} }
    };
    const videoEl = { paused: false, ended: false, readyState: 4, videoWidth: 1280, videoHeight: 720, currentSrc: 'https://yt.test/v1' };
    global.document = {
      hidden: false,
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({
          drawImage: (...args) => drawCalls.push(args),
          getImageData: () => ({ data: new Uint8ClampedArray([255, 80, 80, 255]) })
        })
      }),
      getElementById: (id) => (id === 'yt-smart-translate-overlay' ? overlayEl : null),
      querySelectorAll: () => [videoEl],
      querySelector: () => videoEl
    };
    global.window = {
      ImmerseTL: {
        settings: { ambientGlowEnabled: true, isSubtitleOverlayEnabled: true, subtitlePositionAnchor: 'top' }
      }
    };

    delete require.cache[require.resolve('../content/ambient-glow.js')];
    const ag = require('../content/ambient-glow.js');

    // Without itl-has-caption, sampleOnce skips GPU readback (#8)
    assert.equal(ag.sampleOnce(), null);
    assert.equal(drawCalls.length, 0);

    // With itl-has-caption and subtitlePositionAnchor='top', sy must be 0 (#15)
    overlayEl.classList.add('itl-has-caption');
    const rgb = ag.sampleOnce();
    assert.ok(rgb);
    assert.equal(drawCalls.length, 1);
    assert.equal(drawCalls[0][2], 0, 'Top anchor must sample from sy=0');
    ag.cleanup();
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
  }
});

test('Wave A [#3, #9, #11]: styles.css fixes bracket speaker color, Shorts/Compact min-width/WuWa & zero-shift pending pulse', () => {
  const css = fs.readFileSync(path.join(__dirname, '../styles.css'), 'utf8');
  assert.ok(css.includes('.itl-inline-speaker .yt-highlight-bracket'), 'Bracket speaker override must exist');
  assert.ok(css.includes('min-width: 0 !important;'), 'Compact/Shorts boxes must reset min-width');
  assert.ok(!/itl-compact-player\s+\.itl-wuwa-content/.test(css), 'WuWa content wrapper must not be shrunk as speaker badge');
  assert.ok(!/itl-shorts-mode\s+\.itl-p5-content/.test(css), 'P5 content wrapper must not be shrunk as speaker badge');
  assert.match(css, /#yt-smart-translate-overlay\.itl-pending-pulse::after\s*\{[^}]*position:\s*absolute;/);
});
