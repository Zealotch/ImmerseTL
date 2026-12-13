const test = require('node:test');
const assert = require('node:assert');

test('v2.6 Accuracy Priority 2: Natural-Noun Glossary Injection & Post-Translate NMT Naturalizer', async (t) => {
  const glossaries = require('../data/glossaries.js');
  global.window = { ImmerseTL_Glossaries: glossaries };
  delete require.cache[require.resolve('../common.js')];
  const common = require('../common.js');

  await t.test('NOUN 1: isSafeDirectProperNoun separates unique proper nouns from translatable English dictionary words', () => {
    assert.strictEqual(common.isSafeDirectProperNoun('Rinascita', 'id'), true);
    assert.strictEqual(common.isSafeDirectProperNoun('Cartethyia', 'id'), true);
    assert.strictEqual(common.isSafeDirectProperNoun('Shorekeeper', 'en'), true);
    assert.strictEqual(common.isSafeDirectProperNoun('Shorekeeper', 'id'), false);
    assert.strictEqual(common.isSafeDirectProperNoun('Jinhsi', 'en'), false);
    assert.strictEqual(common.isSafeDirectProperNoun('Jinhsi', 'id'), false);
    assert.strictEqual(common.isSafeDirectProperNoun('Lahai-Roi', 'en'), true);

    assert.strictEqual(common.isSafeDirectProperNoun('Echo', 'id'), false);
    assert.strictEqual(common.isSafeDirectProperNoun('Black Shores', 'id'), false);
    assert.strictEqual(common.isSafeDirectProperNoun('Tower', 'id'), false);
    assert.strictEqual(common.isSafeDirectProperNoun('Rover', 'id'), false);
    assert.strictEqual(common.isSafeDirectProperNoun('Rover', 'en'), true);
  });

  await t.test('NOUN 2: Natural-Noun Injection embeds safe proper nouns in KR/JP sentences while keeping Echo & standalone cues protected', () => {
    const merged = common.getMergedGlossaryEntries([], { includeWuwa: true, includeGenshin: false, includeHsr: false, includeZzz: false, includeArknights: false });

    const preEn = common.applyGlossaryPreTranslate('방랑자가 리나시타에서 에코를 썼어', merged, {
      pass: 'pre',
      naturalNouns: true,
      targetLang: 'en'
    });
    assert.ok(preEn.maskedText.includes('Rover가'), 'Rover injected directly into KR->EN sentence');
    assert.ok(preEn.maskedText.includes('Rinascita에서'), 'Rinascita injected directly into KR->EN sentence');
    assert.ok(/ZXQ\d+QXZ를/.test(preEn.maskedText), 'Common English word Echo stays ZXQ-protected');

    const preId = common.applyGlossaryPreTranslate('방랑자가 리나시타에서 에코를 썼어', merged, {
      pass: 'pre',
      naturalNouns: true,
      targetLang: 'id'
    });
    assert.ok(preId.maskedText.includes('Rinascita에서'), 'Rinascita injected directly into KR->ID sentence');
    assert.ok(!preId.maskedText.includes('Rover가'), 'Rover stays ZXQ-protected for non-EN targets');

    // Standalone 1-word cue stays ZXQ-masked
    const preSolo = common.applyGlossaryPreTranslate('리나시타', merged, {
      pass: 'pre',
      naturalNouns: true,
      targetLang: 'en'
    });
    assert.strictEqual(preSolo.maskedText, 'ZXQ0QXZ');

    // Post-translate restores ZXQ tokens AND fixes lowercased direct proper nouns
    const postOut = common.applyGlossaryPostTranslate('rover used ZXQ2QXZ in rinascita', merged, preEn.tokens, { pass: 'post' });
    assert.strictEqual(postOut, 'Rover used Echo in Rinascita');

    // Romaji restoration restores direct proper nouns back to original JP source
    const jpPre = common.applyGlossaryPreTranslate('リナシータに行こう', merged, {
      pass: 'pre',
      naturalNouns: true,
      targetLang: 'en'
    });
    assert.strictEqual(jpPre.maskedText, 'Rinascitaに行こう');
    assert.strictEqual(common.restoreGlossaryRomaji('Rinascita ni ikou', jpPre.tokens), 'リナシータ ni ikou');
  });

  await t.test('NAT 1: postProcessTranslation fixes NMT stutters, broken punctuation & contractions without breaking Indonesian reduplication', () => {
    global.window = { ImmerseTL: { settings: {} } };
    delete require.cache[require.resolve('../content/translator.js')];
    const translator = require('../content/translator.js');

    assert.strictEqual(
      translator.postProcessTranslation("I I think the the boss is is strong. . ."),
      "I think the boss is strong..."
    );
    assert.strictEqual(
      translator.postProcessTranslation("Saya saya mau yang yang ini, ?"),
      "Saya mau yang ini?"
    );
    assert.strictEqual(
      translator.postProcessTranslation(", i'm sure i'll win!."),
      "I'm sure I'll win!"
    );
    assert.strictEqual(
      translator.postProcessTranslation("“ halo dunia ” ,."),
      "“halo dunia”."
    );
    // Must NEVER break valid Indonesian reduplication
    assert.strictEqual(
      translator.postProcessTranslation("Pelan pelan, sama sama, tiba-tiba, benar-benar!"),
      "Pelan pelan, sama sama, tiba-tiba, benar-benar!"
    );
  });
});
