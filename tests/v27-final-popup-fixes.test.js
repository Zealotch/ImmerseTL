const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Wave B [#18, #19, #20, #22, #24]: popup.js theme preview accuracy, color state & slider live-sync', () => {
  const popupJs = fs.readFileSync(path.join(__dirname, '../popup.js'), 'utf8');
  assert.ok(popupJs.includes("const resolvedTheme = themeName || (subtitleThemeSelect ? subtitleThemeSelect.value : 'default') || 'default';"), 'updateThemePreview must default themeName (#18)');
  assert.ok(popupJs.includes("if (resolvedTheme === 'default') {"), 'Only default theme applies inline bgOpacity/bgBlur (#22)');
  assert.ok(popupJs.includes("resolvedTheme === 'medieval' || resolvedTheme === 'mangaBubble'"), 'medieval/mangaBubble mirror overlay effectiveFontColor (#22)');
  assert.ok(popupJs.includes('commonApi.resolveFontFamilyStack'), 'Theme preview applies fontFamily (#24)');
  assert.ok(popupJs.includes("refSpan.style.webkitTextFillColor = 'currentColor';"), 'Dual reference span stays visible under gradient (#24)');
  assert.ok(popupJs.includes('previewText.appendChild(mainNode);'), 'Swapped dual mode appends nodes safely without extra <br> (#24)');
  assert.ok(popupJs.includes("activeEl.type === 'text' || activeEl.type === 'search' || activeEl.type === 'number'"), 'storage.onChanged only blocks text-entry inputs, not range sliders (#20)');
  assert.ok(popupJs.includes("if (storageKey !== 'fontSize') markAsCustomPreset();"), 'fontSize does not mark preset custom (#29)');
});

test('Wave B [#23, #32]: popup.css & popup-core.js fix right-aligned dropdown clipping and a11y', () => {
  const css = fs.readFileSync(path.join(__dirname, '../popup.css'), 'utf8');
  const core = fs.readFileSync(path.join(__dirname, '../popup/popup-core.js'), 'utf8');
  assert.ok(css.includes('.ifx-row .itl-cs-menu'), 'Right-aligned .ifx-row dropdowns must anchor right: 0 (#23)');
  assert.ok(css.includes('.itl-cs-trigger:focus-visible'), 'Custom select trigger must have focus-visible ring (#32)');
  assert.ok(!css.includes('color: #111111 !important;'), 'mangaBubble preview text must not force !important (#22)');
  assert.ok(core.includes("select.tabIndex = -1;"), 'Hidden native select must have tabIndex = -1 (#32)');
  assert.ok(core.includes("opt.value === 'custom'"), 'Re-clicking custom color option must fire change (#25)');
});

test('Wave B [#26, #27, #28, #31]: glossary/channels/presets fixes & locale parity', () => {
  const glossaryJs = fs.readFileSync(path.join(__dirname, '../popup/popup-glossary.js'), 'utf8');
  const channelsJs = fs.readFileSync(path.join(__dirname, '../popup/popup-channels.js'), 'utf8');
  const presetsJs = fs.readFileSync(path.join(__dirname, '../popup/popup-presets.js'), 'utf8');
  assert.ok(glossaryJs.includes('immersetl-glossary-'), 'Glossary export filename uses immersetl- (#26)');
  assert.ok(glossaryJs.includes("tr('msgGlossaryInvalid')"), 'Glossary JSON error uses msgGlossaryInvalid (#26)');
  assert.ok(glossaryJs.includes("tr('msgGlossaryEmpty')"), 'Empty glossary share is blocked (#27)');
  assert.ok(channelsJs.includes('immersetl-backup-'), 'Backup export filename uses immersetl- (#26)');
  assert.ok(presetsJs.includes('commonApi.INVISIBLE_FX_KEYS'), 'Invisible preset import seeds INVISIBLE_FX_KEYS defaults (#28)');

  for (const p of ['../_locales/en/messages.json', '../_locales/id/messages.json']) {
    const msg = require(p);
    assert.ok(msg.msgGlossaryInvalid && msg.msgGlossaryEmpty, `${p} has glossary share/import keys`);
    assert.ok(msg.rateLimitPill && msg.rateLimitSwitchBtn, `${p} has rateLimit keys (#31)`);
  }
});
