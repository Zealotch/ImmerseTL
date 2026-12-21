const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

test('v2.7 Group B & C Bug Fixes', async (t) => {
  await t.test('11, 13, 21. popup.js refreshes rate-limit strip on Dual/Preset, bypasses 600ms guard on lastGlobalProfile, and fills IFX sliders', () => {
    const src = fs.readFileSync(path.join(ROOT, 'popup.js'), 'utf8').replace(/\r\n/g, '\n');
    assert.ok(src.includes('el.value = fx[k];\n        updateRangeFill(el);'));
    assert.ok(src.includes('if (changes.lastGlobalProfile) pendingProfileRestoreSync = true;'));
    assert.ok(src.includes('if (typeof refreshRateLimitStatusUI === \'function\') refreshRateLimitStatusUI();'));
  });

  await t.test('12 & 24. locales.js, _locales, and popup.html parity for btnColorSolid/Gradient, secModePos/VisualFx/History, and rlStatusExtDegraded', () => {
    const locales = require('../locales.js');
    for (const lang of locales.SUPPORTED_UI_LANGS) {
      const dict = locales.UI_DICT[lang];
      assert.ok(dict.btnColorSolid, `${lang}.btnColorSolid missing`);
      assert.ok(dict.btnColorGradient, `${lang}.btnColorGradient missing`);
      assert.ok(dict.rlStatusExtDegraded && !/[1１]/.test(dict.rlStatusExtDegraded), `${lang}.rlStatusExtDegraded must not hardcode 1`);
    }
    const enMsg = JSON.parse(fs.readFileSync(path.join(ROOT, '_locales', 'en', 'messages.json'), 'utf8'));
    const idMsg = JSON.parse(fs.readFileSync(path.join(ROOT, '_locales', 'id', 'messages.json'), 'utf8'));
    assert.strictEqual(enMsg.btnColorSolid.message, 'Solid');
    assert.strictEqual(idMsg.btnColorGradient.message, '✨ Gradien');
    assert.ok(!enMsg.rlStatusExtDegraded.message.includes('1'));

    const html = fs.readFileSync(path.join(ROOT, 'popup.html'), 'utf8');
    assert.ok(html.includes('data-i18n="btnColorSolid"'));
    assert.ok(html.includes('data-i18n="btnColorGradient"'));
    assert.ok(html.includes('data-i18n="secModePos">Mode &amp; Positioning<'));
    assert.ok(html.includes('data-i18n="secVisualFx">Visual Effects &amp; Expression<'));
    assert.ok(html.includes('data-i18n="secHistory">Transcript Log<'));
  });

  await t.test('21 & 24. popup-core.js keeps lazy select on change Event & redirects focus from hidden select', () => {
    const src = fs.readFileSync(path.join(ROOT, 'popup', 'popup-core.js'), 'utf8');
    assert.ok(src.includes('if (forceMenu !== true && !wrap.classList.contains(\'open\')) return;'));
    assert.ok(src.includes("select.addEventListener('change', () => sync(false));"));
    assert.ok(src.includes("select.addEventListener('focus'"));
  });

  await t.test('22. popup-glossary.js counts registry matches, enforces 500-entry toast, and guards empty export', () => {
    const src = fs.readFileSync(path.join(ROOT, 'popup', 'popup-glossary.js'), 'utf8');
    assert.ok(src.includes('totalRegistryMatches'));
    assert.ok(src.includes('msgGlossaryLimitReached'));
    assert.ok(src.includes('No custom glossary entries to export'));
  });

  await t.test('14 & 17. overlay.js, theme-renderer.js, and styles.css fixes', () => {
    const overlaySrc = fs.readFileSync(path.join(ROOT, 'content', 'overlay.js'), 'utf8');
    assert.ok(overlaySrc.includes("miniToolbarEl.classList.add('itl-toolbar-disabled')"));
    assert.ok(overlaySrc.includes('stopRateLimitTimer();'));

    const themeSrc = fs.readFileSync(path.join(ROOT, 'content', 'theme-renderer.js'), 'utf8');
    assert.ok(!themeSrc.includes('if (options.fontColor) slot.style.color = options.fontColor;'));

    const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
    assert.ok(css.includes('.itl-compact-player .itl-p5-dialog .itl-p5-content'));
    assert.ok(css.includes('.itl-shorts-mode .itl-p5-dialog .itl-p5-content'));
    assert.ok(css.includes('color: var(--font-color, #f4f1ea) !important;'));
    assert.ok(css.includes(':not(.itl-toolbar-disabled)'));
    assert.ok(css.includes('.itl-shorts-mode .itl-rate-limit-pill'));
  });

  await t.test('15, 16, 18, 25. history.js, caption-source.js, settings.js, drag.js, content.js fixes', () => {
    const histSrc = fs.readFileSync(path.join(ROOT, 'content', 'history.js'), 'utf8');
    assert.ok(histSrc.includes('resetEntries'));
    assert.ok(histSrc.includes('document.fullscreenElement'));
    assert.ok(histSrc.includes('form.dataset.entryId'));

    const capSrc = fs.readFileSync(path.join(ROOT, 'content', 'caption-source.js'), 'utf8');
    assert.ok(capSrc.includes('ITL.history.resetEntries()'));
    assert.ok(capSrc.includes('if (observerDisposed || !targetNode.isConnected'));

    const setSrc = fs.readFileSync(path.join(ROOT, 'content', 'settings.js'), 'utf8');
    assert.ok(setSrc.includes("uiAccent: 'rose'"));
    assert.ok(setSrc.includes('invisibleFxEnabled: true'));
    assert.ok(setSrc.includes('const canSyncTrack = ITL.settings.isSubtitleOverlayEnabled !== false && !ITL.isChannelMuted;'));

    const dragSrc = fs.readFileSync(path.join(ROOT, 'content', 'drag.js'), 'utf8');
    assert.ok(dragSrc.includes('activePointerId'));

    const contentSrc = fs.readFileSync(path.join(ROOT, 'content', 'content.js'), 'utf8').replace(/\r\n/g, '\n');
    assert.ok(contentSrc.includes('if (ITL.history && typeof ITL.history.updatePositioningMode === \'function\') {\n        ITL.history.updatePositioningMode();'));
  });

  await t.test('19, 20, 23. common.js & glossaries.js: ちゃんと preserved, accented/trailing-punct/CN-dot matched, てぇてぇ/爆死 removed', () => {
    const glossaries = require('../data/glossaries.js');
    global.window = { ImmerseTL_Glossaries: glossaries };
    delete require.cache[require.resolve('../common.js')];
    const common = require('../common.js');

    const wuwa = glossaries.BUILTIN_WUWA_GLOSSARY;
    const pre = common.applyGlossaryPreTranslate('今汐ちゃんとして', wuwa, { pass: 'pre' });
    assert.strictEqual(pre.tokens.length, 1);
    assert.ok(!pre.tokens[0].honorific);

    assert.strictEqual(common.applyGlossaryPostTranslate('Thrénodienism', wuwa, []), 'Thrénodienism');
    assert.strictEqual(common.applyGlossaryPostTranslate('卢克赫森', wuwa, []), 'Luuk Herssen');

    const custom = [{ source: "Penitent'", target: 'Penitent One' }];
    assert.strictEqual(common.applyGlossaryPostTranslate("Penitent' arrived", custom, []), 'Penitent One arrived');

    const allBuiltins = glossaries.BUILTIN_GLOSSARY_ENTRIES.map(e => e.source);
    assert.strictEqual(allBuiltins.includes('てぇてぇ'), false);
    assert.strictEqual(allBuiltins.includes('爆死'), false);
  });
});
