'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

test('v2.8 Features Preview Stage: CSS fixes sticky containment and dropdown z-index', () => {
  const html = fs.readFileSync(path.join(ROOT, 'popup.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'popup.css'), 'utf8');

  assert.equal(html.includes('id="featurePreviewStickyWrap"'), true);
  assert.equal(html.includes('id="featuresScrollList"'), true);
  assert.equal(html.includes('class="fp-sticky-wrap"'), true);

  assert.match(css, /body\.is-features-tab\s*\{[^}]*overflow-y:\s*hidden/);
  assert.match(css, /#tab-features\.active\s*\{[^}]*flex-direction:\s*column/);
  assert.match(css, /\.features-scroll-list\s*\{[^}]*overflow-y:\s*auto/);
  assert.match(css, /\.fp-sticky-wrap\s*\{[^}]*flex-shrink:\s*0/);
  assert.match(css, /\.fp-sticky-wrap\s*\{[^}]*background:\s*#0E0E10/);
  assert.match(css, /\.fp-sticky-wrap\s*\{[^}]*z-index:\s*40/);
  assert.match(css, /\.itl-cs-menu\s*\{[^}]*z-index:\s*300/);
  assert.match(css, /#tab-features \.list-row\.is-previewing/);
});

test('v2.8 Features Preview Stage: all 13 visible feature rows map and sync 1:1', () => {
  const previewSrc = fs.readFileSync(path.join(ROOT, 'popup/popup-preview.js'), 'utf8');
  const expectedIds = [
    'useNativeTranslation',
    'voiceSyncExtension',
    'voiceSyncYtInstant',
    'subtitleDelayMs',
    'isFreeFloating',
    'showHoverToolbar',
    'pendingPulseEnabled',
    'ambientGlowEnabled',
    'wordGlowEnabled',
    'autoEmojiEnabled',
    'emotionDetection',
    'mangaSfxEnabled',
    'showHistory'
  ];

  const nodes = new Map();
  const makeClassList = () => {
    const s = new Set();
    return {
      add: (c) => s.add(c),
      remove: (c) => s.delete(c),
      contains: (c) => s.has(c)
    };
  };
  const makeEl = (id, value = '0') => {
    const listeners = {};
    const row = {
      classList: makeClassList(),
      addEventListener: (ev, fn) => { (listeners['row:' + ev] = listeners['row:' + ev] || []).push(fn); }
    };
    return {
      id,
      value,
      textContent: '',
      innerHTML: '',
      classList: makeClassList(),
      closest: () => row,
      querySelector: () => null,
      addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
      _row: row,
      _emit: (ev) => (listeners[ev] || []).forEach((fn) => fn()),
      _emitRow: (ev) => (listeners['row:' + ev] || []).forEach((fn) => fn())
    };
  };

  for (const id of expectedIds) {
    nodes.set(id, makeEl(id, id === 'subtitleDelayMs' ? '500' : ''));
  }
  const badge = makeEl('featurePreviewBadge');
  const canvas = makeEl('featurePreviewCanvas');
  canvas.children = [];
  canvas.appendChild = (c) => {
    canvas.children.push(c);
    const childTxt = Array.isArray(c.children) ? c.children.map((x) => x.textContent || '').join('') : '';
    canvas.innerHTML += (c.textContent || '') + childTxt;
    return c;
  };
  nodes.set('featurePreviewBadge', badge);
  nodes.set('featurePreviewCanvas', canvas);

  const sandbox = {
    window: { ImmerseTL_Popup: {} },
    document: {
      createElement: (tag) => {
        const el = makeEl(tag);
        el.children = [];
        el.appendChild = (c) => { el.children.push(c); return c; };
        return el;
      },
      createTextNode: (t) => ({ nodeType: 3, textContent: String(t) }),
      getElementById: (id) => nodes.get(id) || null
    },
    setInterval,
    clearInterval
  };
  vm.runInNewContext(previewSrc, sandbox);
  const ctl = sandbox.window.ImmerseTL_Popup.preview.initFeaturePreviewStage({
    tr: (k) => k,
    elements: { featurePreviewBadge: badge, featurePreviewCanvas: canvas }
  });
  assert.ok(ctl && typeof ctl.renderFeaturePreview === 'function');

  // Verify every single one of the 13 visible rows updates badge, canvas & active row highlight
  for (const id of expectedIds) {
    const el = nodes.get(id);
    el._emitRow('mouseenter');
    assert.ok(badge.textContent.length > 0, `Badge empty for ${id}`);
    assert.ok(canvas.innerHTML.length > 0, `Canvas empty for ${id}`);
    assert.equal(el._row.classList.contains('is-previewing'), true, `Row highlight missing for ${id}`);
  }

  // Verify subtitleDelayMs dynamically reflects selected value on change
  const delayEl = nodes.get('subtitleDelayMs');
  delayEl.value = '1000';
  delayEl._emit('change');
  assert.equal(badge.textContent, 'lblSubtitleDelay');
  assert.ok(canvas.innerHTML.includes('+1s'));
});
