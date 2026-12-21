const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

test('v2.7 Popup Performance Overhaul', async (t) => {
  await t.test('1. popup.css locks popup height, removes tabFadeIn & transition:all, and avoids box-shadow animation', () => {
    const css = fs.readFileSync(path.join(ROOT, 'popup.css'), 'utf8');
    assert.match(css, /html\s*\{[^}]*width:\s*345px;[^}]*height:\s*580px;/s);
    assert.match(css, /body\s*\{[^}]*width:\s*345px;[^}]*height:\s*580px;/s);
    assert.ok(!css.includes('@keyframes tabFadeIn'), 'tabFadeIn keyframe should be removed');
    assert.match(css, /\.tab-panel\s*\{[^}]*contain:\s*layout style;/s);
    assert.ok(!/transition:\s*all\b/.test(css), 'popup.css must not use transition: all');
    const pulseMatch = css.match(/@keyframes fp-ambient-pulse\s*\{[^}]*\}/s);
    assert.ok(pulseMatch && !pulseMatch[0].includes('box-shadow'), 'fp-ambient-pulse should only animate opacity');
  });

  await t.test('2. popup-core.js scopes init(rootEl), caches label[for] map in 1 pass, and binds global listeners once', () => {
    const core = fs.readFileSync(path.join(ROOT, 'popup', 'popup-core.js'), 'utf8');
    assert.ok(core.includes('function init(rootEl)'), 'init must accept optional rootEl');
    assert.ok(core.includes("document.querySelectorAll('label[for]')"), 'should build label[for] map in 1 pass');
    assert.ok(core.includes('globalListenersBound'), 'should guard document listeners against duplicate binding');
  });

  await t.test('3. popup.js removes inline backdropFilter blur, batches boot select refreshes, and lazily initializes tabs', () => {
    const popupJs = fs.readFileSync(path.join(ROOT, 'popup.js'), 'utf8');
    assert.ok(!popupJs.includes('backdropFilter = `blur('), 'updateThemePreview must not set inline backdropFilter blur');
    assert.ok(popupJs.includes('runBatchedSelectRefresh'), 'popup.js should batch select refreshes during boot/sync');
    assert.ok(popupJs.includes('ensureTabEnhanced('), 'popup.js should lazily enhance custom selects per tab');
    assert.ok(popupJs.includes('ensureFeaturePreviewReady'), 'popup.js should lazily initialize feature preview stage');
    assert.ok(popupJs.includes('stripRefs'), 'rate-limit widget should cache strip child DOM refs');
  });

  await t.test('4. popup-channels.js skips rebuilding closed #channelPinnedList DOM on boot', () => {
    const channelsJs = fs.readFileSync(path.join(ROOT, 'popup', 'popup-channels.js'), 'utf8');
    assert.ok(channelsJs.includes('isPinnedListDirty'), 'should track dirty state for closed #channelPinnedList');
    assert.ok(channelsJs.includes("!channelPinnedList.classList.contains('open')"), 'should skip DOM rebuild while closed');
  });
});
