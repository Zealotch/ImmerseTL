const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('v2.7 Batch 3: Schema, validators, Share Code & Reading-Pace CPS helper', () => {
  delete require.cache[require.resolve('../common.js')];
  const common = require('../common.js');

  // 1. DEFAULT_SETTINGS & validateSettings parity for all new Batch 3 keys
  const defKeys = Object.keys(common.DEFAULT_SETTINGS).sort();
  const valKeys = Object.keys(common.validateSettings({})).sort();
  assert.deepEqual(valKeys, defKeys, 'validateSettings must have 1-to-1 key parity with DEFAULT_SETTINGS');

  // 2. Clamping & validation for subtitleLineHeight, subtitlePositionAnchor, cinemaScrimEnabled, pendingPulseEnabled, minHoldTime:auto
  const v1 = common.validateSettings({
    subtitleLineHeight: 1.53,
    subtitlePositionAnchor: 'above-hud',
    cinemaScrimEnabled: true,
    pendingPulseEnabled: false,
    minHoldTime: 'auto'
  });
  assert.equal(v1.subtitleLineHeight, 1.55);
  assert.equal(v1.subtitlePositionAnchor, 'above-hud');
  assert.equal(v1.cinemaScrimEnabled, true);
  assert.equal(v1.pendingPulseEnabled, false);
  assert.equal(v1.minHoldTime, 'auto');

  const vBad = common.validateSettings({
    subtitleLineHeight: 99,
    subtitlePositionAnchor: 'invalid-pos',
    cinemaScrimEnabled: 'yes',
    pendingPulseEnabled: null,
    minHoldTime: '9999'
  });
  assert.equal(vBad.subtitleLineHeight, 1.65);
  assert.equal(vBad.subtitlePositionAnchor, 'bottom');
  assert.equal(vBad.cinemaScrimEnabled, true);
  assert.equal(vBad.pendingPulseEnabled, false);
  assert.equal(vBad.minHoldTime, '2500');

  // 3. Share Code round-trip preserves Line Height, Anchor & Cinema Scrim
  const code = common.encodeShareCode('preset', {
    name: 'Cinema Pro',
    settings: { subtitleLineHeight: 1.55, subtitlePositionAnchor: 'above-hud', cinemaScrimEnabled: false }
  });
  const decoded = common.decodeShareCode(code);
  assert.equal(decoded.ok, true);
  assert.equal(decoded.settings.subtitleLineHeight, 1.55);
  assert.equal(decoded.settings.subtitlePositionAnchor, 'above-hud');
  assert.equal(decoded.settings.cinemaScrimEnabled, false);

  // 4. computeReadingPaceHoldMs scales with Latin & CJK text and clamps [800, 2800]
  assert.equal(common.computeReadingPaceHoldMs('Hi!'), 800);
  const med = common.computeReadingPaceHoldMs('This is a medium length sentence for reading pace.');
  assert.ok(med > 1200 && med <= 2800, `Expected medium hold > 1200ms, got ${med}`);
  assert.equal(common.computeReadingPaceHoldMs('a'.repeat(200)), 2800);
  const cjk = common.computeReadingPaceHoldMs('今日はとてもいい天気ですね本当に楽しい');
  assert.ok(cjk >= 1500 && cjk <= 2800, `Expected CJK hold >= 1500ms, got ${cjk}`);
});

test('v2.7 Batch 3: Reading-Pace Auto-Hold in caption-source.js', () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  try {
    const common = require('../common.js');
    global.document = {
      querySelector: (sel) => sel === 'video' ? { paused: false, readyState: 4, playbackRate: 1 } : null
    };
    global.window = {
      ImmerseTL_Common: common,
      ImmerseTL: {
        settings: { minHoldTime: 'auto' },
        overlay: { currentText: 'A moderately long subtitle line to keep readable during pauses.' },
        cueStabilizer: { isLiveStream: () => false, isLiveAntiBurstActive: () => false }
      }
    };
    delete require.cache[require.resolve('../content/caption-source.js')];
    require('../content/caption-source.js');
    const cs = global.window.ImmerseTL.captionSource;

    const shortHold = cs.getHideGraceMs('Ok.');
    const longHold = cs.getHideGraceMs('A moderately long subtitle line to keep readable during pauses.');
    assert.equal(shortHold, 800);
    assert.ok(longHold > 2000 && longHold <= 2800, `Expected longHold > 2000ms, got ${longHold}`);
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
  }
});

test('v2.7 Batch 3: Inline Speaker Accent on standard themes & untouched on nameplate themes', () => {
  const prevWindow = global.window;
  try {
    global.window = {
      ImmerseTL: { settings: { speakerColorEnabled: true } },
      ImmerseTL_Common: { getSpeakerColor: () => '#38bdf8' }
    };
    delete require.cache[require.resolve('../content/theme-renderer.js')];
    const tr = require('../content/theme-renderer.js');

    // Standard theme (default / cinema / invisible) wraps leading speaker cleanly
    const stdColon = tr.renderFinalSubtitle('<div class="yt-single-translation">Ann: Let\'s go!</div>', 'Ann: Let\'s go!', 'default');
    assert.ok(stdColon.includes('<span class="itl-inline-speaker" style="color: #38bdf8 !important;">Ann:</span>'));
    assert.ok(stdColon.includes("Let's go!"));

    const stdBracket = tr.renderFinalSubtitle('<div class="yt-single-translation"><span class="yt-highlight-bracket">【ぺこら】</span> おはよう！</div>', '【ぺこら】おはよう！', 'cinema');
    assert.ok(stdBracket.includes('itl-inline-speaker'));
    assert.ok(stdBracket.includes('#38bdf8'));

    // Disabled speakerColorEnabled skips inline wrapping
    global.window.ImmerseTL.settings.speakerColorEnabled = false;
    const disabledOut = tr.renderFinalSubtitle('<div class="yt-single-translation">Ann: Hello</div>', 'Ann: Hello', 'default');
    assert.ok(!disabledOut.includes('itl-inline-speaker'));
  } finally {
    global.window = prevWindow;
  }
});

test('v2.7 Batch 3: Overlay applies Line Height, Quick Anchors, Cinema Scrim & Pending Pulse', async () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  try {
    const makeEl = (tag = 'div') => {
      const classes = new Set();
      const props = {};
      const el = {
        tagName: tag.toUpperCase(),
        id: '',
        className: '',
        isConnected: true,
        offsetWidth: 800,
        offsetHeight: 450,
        parentElement: null,
        children: [],
        innerHTML: '',
        style: {
          setProperty(k, v) { props[k] = String(v); },
          getPropertyValue(k) { return props[k] || ''; },
          removeProperty(k) { delete props[k]; }
        },
        classList: {
          add(...cs) { cs.forEach(c => classes.add(c)); },
          remove(...cs) { cs.forEach(c => classes.delete(c)); },
          contains(c) { return classes.has(c); },
          [Symbol.iterator]() { return classes[Symbol.iterator](); }
        },
        setAttribute() {},
        appendChild(c) { c.parentElement = this; this.children.push(c); return c; },
        insertBefore(c, ref) {
          c.parentElement = this;
          const idx = this.children.indexOf(ref);
          if (idx >= 0) this.children.splice(idx, 0, c);
          else this.children.push(c);
          return c;
        },
        remove() {
          if (this.parentElement) {
            const i = this.parentElement.children.indexOf(this);
            if (i >= 0) this.parentElement.children.splice(i, 1);
            this.parentElement = null;
          }
          this.isConnected = false;
        },
        querySelector() { return null; },
        getBoundingClientRect: () => ({ top: 100, bottom: 400, width: 800, height: 60 })
      };
      return el;
    };

    const player = makeEl('div');
    player.id = 'movie_player';
    const byId = new Map([['movie_player', player]]);
    global.document = {
      documentElement: makeEl('html'),
      body: makeEl('body'),
      createElement: (tag) => {
        const el = makeEl(tag);
        Object.defineProperty(el, 'id', {
          get() { return this._id || ''; },
          set(v) { this._id = v; if (v) byId.set(v, this); }
        });
        return el;
      },
      getElementById: (id) => byId.get(id) || null,
      querySelector: (sel) => sel.includes('movie_player') ? player : null
    };
    global.window = {
      ImmerseTL: {
        settings: {
          isSubtitleOverlayEnabled: true,
          subtitleTheme: 'default',
          subtitleLineHeight: 1.55,
          subtitlePositionAnchor: 'above-hud',
          cinemaScrimEnabled: true,
          pendingPulseEnabled: true,
          isFreeFloating: false
        }
      }
    };

    delete require.cache[require.resolve('../content/overlay.js')];
    require('../content/overlay.js');
    const ov = global.window.ImmerseTL.overlay;
    ov.create();
    ov.applyThemeAndStyles(true, false);

    assert.equal(ov.element.style.getPropertyValue('--itl-line-height'), '1.55');
    assert.equal(ov.element.classList.contains('itl-anchor-above-hud'), true);
    assert.equal(ov.element.classList.contains('itl-anchor-top'), false);

    // Cinema Scrim mounted inside player before overlay
    const scrim = byId.get('itl-cinema-scrim');
    assert.ok(scrim, 'Cinema Scrim element must be created when cinemaScrimEnabled is true');
    assert.equal(scrim.parentElement, player);
    assert.equal(scrim.classList.contains('is-visible'), false, 'Scrim stays invisible until caption shows');

    // Switching anchor to top adds .itl-anchor-top and removes bottom scrim
    global.window.ImmerseTL.settings.subtitlePositionAnchor = 'top';
    ov.applyThemeAndStyles(true, false);
    assert.equal(ov.element.classList.contains('itl-anchor-top'), true);
    assert.equal(scrim.isConnected, false, 'Bottom scrim hides automatically when anchor is top');
    ov.clear();
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
  }
});

test('v2.7 Batch 3: Locale parity across all 5 languages & _locales/en|id/messages.json', () => {
  const locales = require('../locales.js');
  const enMsg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '_locales', 'en', 'messages.json'), 'utf8'));
  const idMsg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '_locales', 'id', 'messages.json'), 'utf8'));
  const keys = [
    'optMinHoldAuto', 'lblLineHeight', 'lblPosAnchor', 'anchorBottom',
    'anchorAboveHud', 'anchorTop', 'lblCinemaScrim', 'hintCinemaScrim',
    'lblPendingPulse', 'hintPendingPulse'
  ];
  for (const lang of ['en', 'id', 'ja', 'ko', 'zh-CN']) {
    for (const k of keys) {
      assert.ok(locales.t(k, lang), `Missing locale key "${k}" in ${lang}`);
    }
  }
  for (const k of keys) {
    assert.ok(enMsg[k] && enMsg[k].message, `Missing _locales/en key "${k}"`);
    assert.ok(idMsg[k] && idMsg[k].message, `Missing _locales/id key "${k}"`);
  }
});
