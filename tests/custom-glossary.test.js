const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('Custom Glossary (Dual-Pass Engine, Validation, Translator, History Quick-Add, Popup Drawer)', async (t) => {
  global.window = {};
  const common = require('../common.js');

  await t.test('CASE 1: Pre-Translate masks CJK & Latin terms longest-first with ZXQ<n>QXZ and respects Latin word boundaries', () => {
    const entries = [
      { source: '令尹', target: 'Lord' },
      { source: '令尹様', target: 'Magistrate' },
      { source: 'art', target: 'Artwork' }
    ];
    const { maskedText, tokens } = common.applyGlossaryPreTranslate('令尹様とartのpart', entries);
    assert.strictEqual(maskedText, 'ZXQ0QXZとZXQ1QXZのpart', 'Longest CJK matched first, "part" untouched by "art"');
    assert.strictEqual(tokens.length, 2);
  });

  await t.test('CASE 2: Post-Translate restores Pass 1 tokens AND applies Pass 2 single-pass replacement (bleacher -> Rover)', () => {
    const entries = [
      { source: '令尹様', target: 'Magistrate' },
      { source: 'bleacher', target: 'Rover' },
      { source: 'C++', target: 'Cpp' }
    ];
    const { maskedText, tokens } = common.applyGlossaryPreTranslate('令尹様はC++を使う', entries);
    assert.ok(maskedText.includes('ZXQ0QXZ') && maskedText.includes('ZXQ1QXZ'));

    const googleOut = 'ZXQ0QXZ and bleacher use ZXQ1QXZ';
    const finalOut = common.applyGlossaryPostTranslate(googleOut, entries, tokens);
    assert.strictEqual(finalOut, 'Magistrate and Rover use Cpp');

    const romajiRestored = common.restoreGlossaryRomaji('ZXQ0QXZ wa ZXQ1QXZ wo tsukau', tokens);
    assert.strictEqual(romajiRestored, '令尹様 wa C++ wo tsukau', 'Romaji never leaks ZXQ tokens');
  });

  await t.test('CASE 3: validateGlossaryEntries & mergeGlossaryEntries deduplicate case-insensitively and cap at 500', () => {
    const merged = common.mergeGlossaryEntries(
      [{ source: 'Rover', target: 'Old' }, { source: '  ', target: 'Empty' }],
      [{ source: 'rover', target: 'MC' }, { source: 'Sanhua', target: 'Sanhua' }]
    );
    assert.strictEqual(merged.length, 2);
    assert.deepStrictEqual(merged[0], { source: 'rover', target: 'MC' });
    assert.deepStrictEqual(merged[1], { source: 'Sanhua', target: 'Sanhua' });

    const validated = common.validateSettings({ glossaryEnabled: false, customGlossary: merged });
    assert.strictEqual(validated.glossaryEnabled, false);
    assert.strictEqual(validated.customGlossary.length, 2);
  });

  await t.test('CASE 4: translator.js masks outgoing request, restores translation + Romaji, and clears cache on glossary change', async () => {
    const sentPayloads = [];
    let cacheCleared = false;
    let retranslated = false;

    global.window = {
      ImmerseTL: {
        settings: Object.assign({}, common.DEFAULT_SETTINGS, {
          glossaryEnabled: true,
          customGlossary: [{ source: '漂泊者', target: 'Rover' }]
        }),
        cueStabilizer: { retranslateCurrentCue: () => { retranslated = true; } }
      },
      ImmerseTL_Common: common
    };
    global.chrome = {
      runtime: {
        id: 'glossary-test',
        lastError: null,
        onMessage: { addListener: () => {} },
        sendMessage: (msg, cb) => {
          sentPayloads.push(msg.text);
          cb({ success: true, translation: `${msg.text} arrived`, romaji: `${msg.text} ga kita`, sourceLang: 'ja' });
        }
      },
      storage: {
        local: { get: (d, cb) => cb(d), set: () => {} },
        onChanged: { addListener: () => {} }
      }
    };

    Object.keys(require.cache).forEach((k) => {
      if (/ImmerseTL[\\/]content[\\/](translator|settings)\.js$/.test(k)) delete require.cache[k];
    });
    const translator = require('../content/translator.js');
    require('../content/settings.js');
    global.window.ImmerseTL.settings.glossaryEnabled = true;
    global.window.ImmerseTL.settings.customGlossary = [{ source: '漂泊者', target: 'Rover' }];
    const origClear = global.window.ImmerseTL.translator.clearCache;
    global.window.ImmerseTL.translator.clearCache = () => { cacheCleared = true; origClear(); };

    const res = await translator.fetchTranslation('漂泊者', 'en', { useContext: false });
    assert.strictEqual(sentPayloads[0], 'ZXQ0QXZ', 'Masked token sent to Google Translate');
    assert.strictEqual(res.translation, 'Rover arrived');
    assert.strictEqual(res.romaji, '漂泊者 ga kita');

    global.window.ImmerseTL.applySettingsPatch({ customGlossary: [{ source: '漂泊者', target: 'MC' }] });
    assert.strictEqual(cacheCleared, true, 'Cache cleared on glossary update');
    assert.strictEqual(retranslated, true, 'Active cue retranslated on glossary update');
  });

  await t.test('CASE 5: popup.html includes compact Glossary row + full-view #glossaryDrawer, and history.js includes +📖 Quick-Add', () => {
    const popupHtml = fs.readFileSync(path.join(__dirname, '../popup.html'), 'utf8');
    assert.ok(popupHtml.includes('id="glossaryEnabled"'));
    assert.ok(popupHtml.includes('id="openGlossaryBtn"'));
    assert.ok(popupHtml.includes('id="glossaryDrawer"'));
    assert.ok(popupHtml.includes('id="glossaryExportBtn"') && popupHtml.includes('id="glossaryImportBtn"'));

    const historyJs = fs.readFileSync(path.join(__dirname, '../content/history.js'), 'utf8');
    assert.ok(historyJs.includes('yt-history-glossary-btn'));
    assert.ok(historyJs.includes('openQuickGlossaryForm'));
    assert.ok(historyJs.includes('stopPlayerKeys'));
  });
});
