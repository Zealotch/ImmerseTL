const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Batch C (#43-#46, #64-#71, #73-#75) Core & Popup Fixes', async (t) => {
  await t.test('#43 translation-trigger invalidateCurrentRequest clears pending debounce', () => {
    const src = read('content/translation-trigger.js');
    const fnMatch = src.match(/function invalidateCurrentRequest\(\)\s*\{[\s\S]*?\n  \}/);
    assert.ok(fnMatch, 'invalidateCurrentRequest should exist');
    assert.ok(!fnMatch[0].includes('clearPendingDebounce();'), 'must NOT clear debounce (target-change re-translation relies on it)');
  });

  await t.test('#44 common.js blocks prototype-pollution keys and validates lastGlobalProfile', () => {
    const common = require(path.join(ROOT, 'common.js'));
    const validated = common.validateSettings({
      textGradient: 'toString',
      dualRefColor: 'constructor',
      lastGlobalProfile: { fontSize: 999, channelProfiles: { a: { name: 'A' } } }
    });
    assert.strictEqual(validated.textGradient, common.DEFAULT_SETTINGS.textGradient);
    assert.strictEqual(validated.dualRefColor, common.DEFAULT_SETTINGS.dualRefColor);
    const evil = common.validateChannelProfiles(JSON.parse('{"__proto__":{"name":"evil"}}'));
    assert.strictEqual(Object.keys(evil).length, 0);
    const presets = common.validateCustomPresets({
      p1: { name: 'Safe', settings: { bgOpacity: 999, disabledChannels: ['@bad'] } }
    });
    assert.strictEqual(presets.p1.settings.bgOpacity, 100);
    assert.strictEqual(presets.p1.settings.disabledChannels, undefined);
  });

  await t.test('#45 & #64 background.js rotates all-cooling probe cursor and avoids false full rate-limit banner', () => {
    const src = read('background.js');
    assert.ok(src.includes('allCoolingProbeCursor'), 'round-robin probe cursor should exist');
    assert.ok(src.includes('allMirrorsRateLimited'), 'rate-limit banner should require all mirrors rate-limited');
  });

  await t.test('#46 popup-ui.test.js expects 14 feature badges & tooltips (13 toggles + subtitleDelayMs)', () => {
    const src = read('tests/popup-ui.test.js');
    assert.ok(src.includes('assert.strictEqual(badges.length, 14'));
    assert.ok(src.includes('assert.strictEqual(tooltips.length, 14'));
  });

  await t.test('#65, #66, #67, #73 translator.js romaji, rescue retry, auto-pack, and context reqId guard', () => {
    const src = read('content/translator.js');
    assert.ok(src.includes('isDualRomajiNeededForDialogue(queryText)'), '#65 should use isDualRomajiNeededForDialogue');
    assert.ok(src.includes('if (rescued && stillForeign)'), '#66 should skip 2nd-chance retry on transport failure');
    assert.ok(src.includes('(!normFailed || altSl !== normFailed)'), '#66 should skip retrying failed source lang');
    const fetchIdx = src.indexOf('async function fetchTranslation(');
    const observeIdx = src.indexOf('ITL.channelProfile.observeCaptionForAutoPack(dialogue', fetchIdx);
    const epochIdx = src.indexOf('const startEpoch = cacheEpoch;', fetchIdx);
    assert.ok(observeIdx > fetchIdx && observeIdx < epochIdx, '#67 should observe caption before startEpoch');
    assert.ok(src.includes('lastRecordedContextReqId'), '#73 should guard context recording with monotonic reqId');
  });

  await t.test('#68 common.js honorific lookaheads, Cyrillic boundaries, and digit-prefixed CJK guard', () => {
    const src = read('common.js');
    assert.ok(src.includes('さん(?!ざん)'));
    assert.ok(src.includes('さま(?!よ)'));
    assert.ok(src.includes('様(?![々子態式])'));
    assert.ok(src.includes('isCyrillicWord'));
    assert.ok(src.includes('(?<![0-9])'));
  });

  await t.test('#69 data/glossaries.js WuWa cleanup preserves Fisherman/New Moon rules', () => {
    const src = read('data/glossaries.js');
    assert.ok(!src.includes("{ source: '자니', target: 'Zani' }"));
    assert.ok(src.includes("{ source: '노도급 에코', target: 'Overlord Class Echo' }"));
    assert.ok(src.includes("{ source: '해일급 에코', target: 'Calamity Class Echo' }"));
    assert.ok(!src.includes("{ source: 'Concerto Skill', target: 'Outro Skill' }"));
    assert.ok(!src.includes("{ source: 'Coast Guard', target: 'Shorekeeper' }"));
    assert.ok(!src.includes("'역경의 탑', '逆境深塔', '명가의 폐허', '冥歌海墟', '방랑자'"));
  });

  await t.test('#70, #71, #74, #75 popup caps, preset hygiene, glossary warning, invisible FX clamp', () => {
    const common = require(path.join(ROOT, 'common.js'));
    const fx = common.buildInvisibleTextFx({
      invisibleFxEnabled: true,
      invisibleFxStyle: 'both',
      invisibleOutlineWidth: 99,
      invisibleOutlineOpacity: 200,
      invisibleShadowBlur: 999,
      invisibleShadowStrength: 99,
      invisibleShadowOpacity: 150
    });
    assert.strictEqual(fx.strokeWidth, '16px');
    assert.ok(fx.textShadow.includes('30px'));
    assert.strictEqual(fx.textShadow.split('), ').length, 4);

    assert.ok(read('popup.js').includes('markAsCustomPreset();'));
    const presetsSrc = read('popup/popup-presets.js');
    assert.ok(presetsSrc.includes('delete settings.disabledChannels;'));
    assert.ok(presetsSrc.includes('Maximum 30 custom presets reached'));
    assert.ok(read('popup/popup-glossary.js').includes('Glossary limit (${maxEntries}) reached'));
    const channelsSrc = read('popup/popup-channels.js');
    assert.ok(channelsSrc.includes('Maximum 200 channel profiles reached'));
    assert.ok(channelsSrc.includes('Maximum 200 muted channels reached'));
  });
});
