const test = require('node:test');
const assert = require('node:assert/strict');

test('1. Typed Semantic Placeholders keep ZXQ default & swap proper nouns safely when opted in', () => {
  const glossaries = require('../data/glossaries.js');
  global.window = { ImmerseTL_Glossaries: glossaries };
  delete require.cache[require.resolve('../common.js')];
  const common = require('../common.js');

  const entries = [{ source: '今汐', target: 'Jinhsi' }];

  // Default (syntheticPlaceholders: false) stays 100% ZXQ0QXZ
  const defPre = common.applyGlossaryPreTranslate('今汐がすごい', entries, {
    pass: 'pre',
    naturalNouns: true,
    targetLang: 'id'
  });
  assert.ok(defPre.maskedText.includes('ZXQ0QXZ'), 'Default must preserve ZXQ0QXZ');

  // With syntheticPlaceholders: true on multi-word JP sentence -> synthetic human proper noun
  const synPre = common.applyGlossaryPreTranslate('今汐がすごい', entries, {
    pass: 'pre',
    naturalNouns: true,
    syntheticPlaceholders: true,
    targetLang: 'id'
  });
  assert.ok(!synPre.maskedText.includes('ZXQ0QXZ'), 'Must use synthetic placeholder instead of ZXQ');
  assert.equal(synPre.tokens[0].isSyntheticPlaceholder, true);
  const token = synPre.tokens[0].token;
  assert.ok(synPre.maskedText.includes(token));

  // Post-translate restores cleanly even if NMT changes casing
  const restored = common.applyGlossaryPostTranslate(`${token.toLowerCase()} is amazing`, entries, synPre.tokens, { pass: 'post' });
  assert.equal(restored, 'Jinhsi is amazing');
});

test('2. kanaToRomaji converts Hiragana/Katakana cleanly & rejects Kanji', () => {
  const common = require('../common.js');
  assert.equal(common.kanaToRomaji('おはようございます'), 'ohayougozaimasu');
  assert.equal(common.kanaToRomaji('すごいですね'), 'sugoidesune');
  assert.equal(common.kanaToRomaji('カルロッタ'), 'karurotta');
  assert.equal(common.kanaToRomaji('今日'), '');
  assert.equal(common.kanaToRomaji('hello world'), '');
});

test('3. Japanese Dual Mode runs injectClauseBoundaries & pure-Kana Dual Mode uses local Romaji + slang', async () => {
  const prevWindow = global.window;
  const prevChrome = global.chrome;
  try {
    const common = require('../common.js');
    const sent = [];
    global.chrome = {
      runtime: {
        id: 'test-ext',
        lastError: null,
        sendMessage: (msg, cb) => {
          sent.push(msg);
          cb({ success: true, translation: 'Translated', romaji: '', sourceLang: 'ja' });
        }
      }
    };
    global.window = {
      ImmerseTL_Common: common,
      ImmerseTL: {
        settings: {
          targetLang: 'en',
          translateMode: 'dual',
          dualTopTrack: 'auto',
          glossaryEnabled: false
        }
      }
    };
    delete require.cache[require.resolve('../content/translator.js')];
    const tr = require('../content/translator.js');
    tr.resetContext();

    // Kanji+Kana Dual Mode still requests needRomaji=true AND runs injectClauseBoundaries
    const longJp = 'これめっちゃ強いんだけどさでも次のガチャまで石残したいんだよね';
    await tr.fetchTranslation(longJp, 'en', { useContext: false });
    assert.equal(sent[0].needRomaji, true);
    assert.ok(sent[0].text.includes('、'), 'injectClauseBoundaries must run even when needRomaji=true');

    // Pure-Kana Dual Mode computes local Romaji, disables needRomaji, and runs normalizeStreamSlang
    const pureKana = 'おつかれさまです';
    const kanaRes = await tr.fetchTranslation(pureKana, 'en', { useContext: false });
    assert.equal(sent[1].needRomaji, false);
    assert.equal(kanaRes.romaji, 'otsukaresamadesu');
  } finally {
    global.window = prevWindow;
    global.chrome = prevChrome;
  }
});

test('4. canUseContextForDialogue allows 8-unit JP/KR cue in balanced mode while rejecting 8-word English cue', async () => {
  const prevWindow = global.window;
  const prevChrome = global.chrome;
  try {
    global.chrome = {
      runtime: {
        id: 'test-ext',
        lastError: null,
        sendMessage: (msg, cb) => cb({ success: true, translation: 'Ok', romaji: '', sourceLang: 'en' })
      }
    };
    global.window = {
      ImmerseTL: {
        settings: {
          targetLang: 'id',
          translationQuality: 'balanced',
          translateMode: 'single',
          glossaryEnabled: false
        }
      }
    };
    delete require.cache[require.resolve('../content/translator.js')];
    const tr = require('../content/translator.js');
    tr.resetContext();

    // Seed KR anchor
    await tr.fetchTranslation('오늘 방송', 'id', { useContext: true });
    const kr8 = '가 나 다 라 마 바 사 아';
    assert.equal(tr.canUseContextForDialogue(kr8), true, 'Balanced mode must allow 8-unit KR cue');

    // Seed EN anchor
    tr.resetContext();
    await tr.fetchTranslation('Hello there', 'id', { useContext: true });
    const en8 = 'one two three four five six seven eight';
    assert.equal(tr.canUseContextForDialogue(en8), false, 'Balanced mode must still reject 8-word English cue');
  } finally {
    global.window = prevWindow;
    global.chrome = prevChrome;
  }
});

test('5. Repeated character in 1 sentence reuses the same synthetic placeholder and restores both', () => {
  const glossaries = require('../data/glossaries.js');
  global.window = { ImmerseTL_Glossaries: glossaries };
  delete require.cache[require.resolve('../common.js')];
  const common = require('../common.js');

  const entries = [{ source: '今汐', target: 'Jinhsi' }];
  const masked = common.applyGlossaryPreTranslate('今汐は強い。今汐が勝つ。', entries, {
    pass: 'pre',
    naturalNouns: true,
    syntheticPlaceholders: true,
    targetLang: 'en'
  });
  assert.equal(masked.tokens.length, 2);
  assert.equal(masked.tokens[0].isSyntheticPlaceholder, true);
  assert.equal(masked.tokens[0].token, masked.tokens[1].token, 'Same character must reuse the same synthetic placeholder');
  const restored = common.applyGlossaryPostTranslate(masked.maskedText, entries, masked.tokens);
  assert.equal(restored, 'Jinhsiは強い。Jinhsiが勝つ。');
});

test('6. Pure-Kana Dual Mode in Context Window uses 1 request and returns romaji only for latest dialogue', async () => {
  const prevWindow = global.window;
  const prevChrome = global.chrome;
  try {
    const glossaries = require('../data/glossaries.js');
    global.window = { ImmerseTL_Glossaries: glossaries };
    delete require.cache[require.resolve('../common.js')];
    const common = require('../common.js');
    let callCount = 0;
    const sentTexts = [];
    global.chrome = {
      runtime: {
        id: 'test-ext',
        lastError: null,
        sendMessage: (msg, cb) => {
          callCount++;
          sentTexts.push(msg.text);
          if (msg.text.includes('\n')) {
            cb({ success: true, translation: 'Halo.\nLuar biasa!', romaji: '', sourceLang: 'ja' });
          } else {
            cb({ success: true, translation: 'Halo.', romaji: '', sourceLang: 'ja' });
          }
        }
      }
    };
    global.window = {
      ImmerseTL_Common: common,
      ImmerseTL: {
        settings: {
          targetLang: 'id',
          translationQuality: 'balanced',
          translateMode: 'dual',
          dualTopTrack: 'auto',
          glossaryEnabled: false
        }
      }
    };
    delete require.cache[require.resolve('../content/translator.js')];
    const tr = require('../content/translator.js');
    tr.resetContext();

    // Seed anchor (1 request)
    await tr.fetchTranslation('こんにちは', 'id', { useContext: true });
    assert.equal(callCount, 1);

    // Pure-Kana Dual Mode with context window (must send exactly 1 request, no 2x fallback)
    const res = await tr.fetchTranslation('すごいですね', 'id', { useContext: true });
    assert.equal(callCount, 2, 'Context Window pure-Kana Dual Mode must not fall back to a 2nd request');
    assert.ok(sentTexts[1].includes('\n'), 'Expected combined context query with newline');
    assert.equal(res.translation, 'Luar biasa!');
    assert.equal(res.romaji, 'sugoidesune');
  } finally {
    global.window = prevWindow;
    global.chrome = prevChrome;
  }
});
