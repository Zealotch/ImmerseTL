'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('yt-track-bridge passively detects /api/timedtext?tlang= 429, Retry-After, and 200 recovery', async () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  const prevCustomEvent = global.CustomEvent;
  const prevSetInterval = global.setInterval;
  const prevDateNow = Date.now;
  try {
    let fakeNow = 50000;
    Date.now = () => fakeNow;
    const dispatched = [];
    let nextResponse = { status: 200, headers: { get: () => null } };

    global.setInterval = () => ({ unref: () => {} });
    global.CustomEvent = class { constructor(type, opts) { this.type = type; this.detail = opts && opts.detail; } };
    global.document = { hidden: false, querySelector: () => null };
    global.window = {
      fetch: async () => nextResponse,
      addEventListener: () => {},
      dispatchEvent: (ev) => { dispatched.push(ev); }
    };

    delete require.cache[require.resolve('../content/yt-track-bridge.js')];
    require('../content/yt-track-bridge.js');

    // Non-tlang timedtext 429 should be ignored
    nextResponse = { status: 429, headers: { get: () => null } };
    await global.window.fetch('https://www.youtube.com/api/timedtext?lang=ja&v=abc');
    assert.equal(dispatched.length, 0);

    // tlang=en 429 without Retry-After emits estimated 3m cooldown
    await global.window.fetch('https://www.youtube.com/api/timedtext?lang=ja&tlang=en&v=abc');
    assert.equal(dispatched.length, 1);
    assert.equal(dispatched[0].type, 'itl-yt-instant-limit');
    assert.equal(dispatched[0].detail.limited, true);
    assert.equal(dispatched[0].detail.status, 429);
    assert.equal(dispatched[0].detail.estimated, true);
    assert.equal(dispatched[0].detail.cooldownUntil, fakeNow + 180000);

    // 429 with explicit Retry-After: 90 honors exact 90s (non-estimated)
    nextResponse = { status: 429, headers: { get: (k) => (k.toLowerCase() === 'retry-after' ? '90' : null) } };
    await global.window.fetch('https://www.youtube.com/api/timedtext?lang=ja&tlang=en&v=abc');
    assert.equal(dispatched.length, 2);
    assert.equal(dispatched[1].detail.estimated, false);
    assert.equal(dispatched[1].detail.cooldownUntil, fakeNow + 90000);

    // 200 recovery clears limit immediately
    nextResponse = { status: 200, headers: { get: () => null } };
    await global.window.fetch('https://www.youtube.com/api/timedtext?lang=ja&tlang=en&v=abc');
    assert.equal(dispatched.length, 3);
    assert.equal(dispatched[2].detail.limited, false);
    assert.equal(dispatched[2].detail.cooldownUntil, 0);
  } finally {
    Date.now = prevDateNow;
    global.window = prevWindow;
    global.document = prevDoc;
    global.CustomEvent = prevCustomEvent;
    global.setInterval = prevSetInterval;
  }
});

test('background getRateLimitStatus tracks YT Instant and Extension mirror cooldowns accurately', () => {
  const bg = require('../background.js');
  bg.resetMirrorCooldowns();
  const baseNow = 100000;

  let status = bg.getRateLimitStatus(baseNow);
  assert.equal(status.ytInstant.limited, false);
  assert.equal(status.extension.limited, false);
  assert.equal(status.extension.degraded, false);

  // Report YT Instant 429
  status = bg.reportYtInstantLimit({ limited: true, status: 429, cooldownUntil: baseNow + 180000, estimated: true }, baseNow);
  assert.equal(status.ytInstant.limited, true);
  assert.equal(status.ytInstant.status, 429);
  assert.equal(status.ytInstant.remainingMs, 180000);
  assert.equal(status.ytInstant.estimated, true);

  // One mirror cooling down -> degraded, not fully limited
  bg.markMirrorCooldown('googleapis-gtx', baseNow, 300000, true);
  status = bg.getRateLimitStatus(baseNow + 1000);
  assert.equal(status.extension.degraded, true);
  assert.equal(status.extension.limited, false);
  assert.equal(status.extension.coolingMirrors, 1);

  // All 3 mirrors cooling down -> fully limited with earliest expiry
  bg.markMirrorCooldown('clients5-dict', baseNow + 2000, 300000, true);
  bg.markMirrorCooldown('google-gtx', baseNow + 3000, 300000, true);
  status = bg.getRateLimitStatus(baseNow + 5000);
  assert.equal(status.extension.limited, true);
  assert.equal(status.extension.degraded, false);
  assert.equal(status.extension.coolingMirrors, 3);
  assert.equal(status.extension.cooldownUntil, baseNow + 300000);

  // YT Instant recovery clears ytInstant flag
  status = bg.reportYtInstantLimit({ limited: false, status: 200 }, baseNow + 6000);
  assert.equal(status.ytInstant.limited, false);
  assert.equal(status.ytInstant.remainingMs, 0);
  bg.resetMirrorCooldowns();
});

test('overlay setRateLimitBanner supports bidirectional YT Instant & Extension pills with countdown', () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  const prevChrome = global.chrome;
  try {
    function makeEl(tag) {
      const el = {
        tagName: String(tag || 'DIV').toUpperCase(),
        id: '',
        className: '',
        textContent: '',
        children: [],
        isConnected: true,
        listeners: {},
        style: { setProperty() {} },
        classList: {
          _set: new Set(),
          add(...cls) { cls.forEach(c => this._set.add(c)); },
          remove(...cls) { cls.forEach(c => this._set.delete(c)); },
          contains(c) { return this._set.has(c); }
        },
        appendChild(child) { this.children.push(child); child.parentNode = this; return child; },
        remove() {
          this.isConnected = false;
          if (this.parentNode) {
            this.parentNode.children = this.parentNode.children.filter(c => c !== this);
          }
        },
        addEventListener(ev, fn) { this.listeners[ev] = fn; },
        querySelector(sel) {
          if (sel === '.itl-rate-limit-pill') return this.children.find(c => c.id === 'itl-rate-limit-pill') || null;
          if (sel === '.itl-rl-text') return this.children.find(c => c.className === 'itl-rl-text') || null;
          return null;
        }
      };
      return el;
    }

    const fakeOverlay = makeEl('div');
    const savedPatches = [];
    global.document = {
      createElement: makeEl,
      getElementById: () => fakeOverlay,
      querySelector: () => null,
      documentElement: makeEl('html'),
      body: makeEl('body')
    };
    global.chrome = {
      runtime: { id: 'test-ext' },
      storage: { local: { set: (p) => savedPatches.push(p) } }
    };
    global.window = {
      ImmerseTL_Locales: require('../locales.js'),
      ImmerseTL_Common: require('../common.js'),
      ImmerseTL: {
        settings: { useNativeTranslation: true, uiLang: 'en', isSubtitleOverlayEnabled: true },
        settingsController: { applyPatch: (p) => { Object.assign(global.window.ImmerseTL.settings, p); } }
      },
      addEventListener: () => {}
    };

    delete require.cache[require.resolve('../content/overlay.js')];
    const overlay = require('../content/overlay.js');
    // Mount internal overlayElement via create() on mock body
    global.document.getElementById = () => null;
    overlay.create();
    const rootEl = overlay.element;

    // Extension limit is ignored while in YT Instant mode
    overlay.setRateLimitBanner(true, { source: 'extension', cooldownUntil: Date.now() + 120000 });
    assert.equal(rootEl.querySelector('.itl-rate-limit-pill'), null);

    // YT Instant limit renders with itl-rl-yt-instant class, ~ countdown, and Switch to Extension button
    overlay.setRateLimitBanner(true, { source: 'yt-instant', cooldownUntil: Date.now() + 125000, estimated: true });
    const ytPill = rootEl.querySelector('.itl-rate-limit-pill');
    assert.ok(ytPill, 'YT Instant pill should render');
    assert.ok(ytPill.className.includes('itl-rl-yt-instant'));
    assert.ok(ytPill.children[0].textContent.includes('~2m'));
    assert.equal(ytPill.children[1].textContent, 'Switch to Extension');

    // Clearing extension source must NOT clear active yt-instant pill
    overlay.setRateLimitBanner(false, { source: 'extension' });
    assert.ok(rootEl.querySelector('.itl-rate-limit-pill'), 'Extension clear must not remove YT Instant pill');

    // Clicking Switch to Extension flips useNativeTranslation to false and clears pill
    ytPill.children[1].listeners.click({ preventDefault() {}, stopPropagation() {} });
    assert.equal(global.window.ImmerseTL.settings.useNativeTranslation, false);
    assert.equal(rootEl.querySelector('.itl-rate-limit-pill'), null);

    // Now in Extension mode, extension limit pill renders with exact countdown
    overlay.setRateLimitBanner(true, { source: 'extension', cooldownUntil: Date.now() + 95000 });
    const extPill = rootEl.querySelector('.itl-rate-limit-pill');
    assert.ok(extPill, 'Extension pill should render');
    assert.ok(!extPill.className.includes('itl-rl-yt-instant'));
    assert.ok(extPill.children[0].textContent.includes('1m'));
    assert.equal(extPill.children[1].textContent, 'Switch to YT Instant');

    overlay.setRateLimitBanner(false);
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
    global.chrome = prevChrome;
  }
});

test('popup.html and all locales include rate-limit indicator elements and keys', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'popup.html'), 'utf8');
  assert.ok(html.includes('id="rateLimitStatusMain"'), 'Main tab YT Instant status strip missing');
  assert.ok(html.includes('id="rateLimitStatusNative"'), 'Features tab Bypass Google status strip missing');

  const locales = require('../locales.js');
  const requiredKeys = [
    'rateLimitYtInstantPill',
    'rateLimitSwitchExtBtn',
    'rlStatusReady',
    'rlStatusExtReady',
    'rlStatusYtLimited',
    'rlStatusExtLimited',
    'rlStatusExtDegraded',
    'rlStatusYtHint',
    'rlStatusExtHint'
  ];
  for (const lang of ['en', 'id', 'ja', 'ko', 'zh-CN']) {
    for (const key of requiredKeys) {
      assert.ok(locales.UI_DICT[lang] && locales.UI_DICT[lang][key], `locales.js missing ${lang}.${key}`);
    }
  }
  for (const loc of ['en', 'id']) {
    const msg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '_locales', loc, 'messages.json'), 'utf8'));
    for (const key of requiredKeys) {
      assert.ok(msg[key] && msg[key].message, `_locales/${loc}/messages.json missing ${key}`);
    }
  }
});
