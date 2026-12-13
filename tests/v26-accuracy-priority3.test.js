const test = require('node:test');
const assert = require('node:assert');

test('v2.6 Accuracy Priority 3: KR/JP Live Filler Stutters, Streamer Slang & Clause Punctuator', async (t) => {
  const glossaries = require('../data/glossaries.js');
  global.window = { ImmerseTL_Glossaries: glossaries };
  delete require.cache[require.resolve('../common.js')];
  const common = require('../common.js');

  function setupTranslator(settings = {}) {
    const sentMessages = [];
    global.window = {
      ImmerseTL_Common: common,
      ImmerseTL: {
        settings: Object.assign({
          targetLang: 'id',
          translateMode: 'default',
          dualTopTrack: 'auto',
          translationQuality: 'balanced',
          glossaryEnabled: true,
          customGlossary: []
        }, settings)
      }
    };
    global.chrome = {
      runtime: {
        sendMessage: (msg, cb) => {
          sentMessages.push(msg);
          cb({ success: true, translation: `TL(${msg.text})`, romaji: msg.needRomaji ? 'romaji' : '', sourceLang: msg.sourceLang === 'auto' ? 'ko' : msg.sourceLang });
        }
      }
    };
    delete require.cache[require.resolve('../content/translator.js')];
    const translator = require('../content/translator.js');
    return { translator, sentMessages };
  }

  await t.test('SLANG 1: cleanAsrNoise collapses KR/JP spoken filler stutters without touching normal single words', () => {
    const { translator } = setupTranslator();
    assert.strictEqual(
      translator.cleanAsrNoise('아 아 아 그 그 진짜 진짜 진짜 어렵네'),
      '아 그 진짜 어렵네'
    );
    assert.strictEqual(
      translator.cleanAsrNoise('あの あの なんか なんか すごい'),
      'あの なんか すごい'
    );
    assert.strictEqual(translator.cleanAsrNoise('진짜 재밌다'), '진짜 재밌다');
  });

  await t.test('SLANG 2: normalizeStreamSlang paraphrases unambiguous KR/JP gaming slang without breaking everyday words', () => {
    const { translator } = setupTranslator();

    // Korean gaming/livestream slang
    const krOut = translator.normalizeStreamSlang('와 진짜 억까네 이번에 폭사했는데 물몸 캐릭 떡상 지렸다', 'ko');
    assert.ok(krOut.includes('억지 불운'));
    assert.ok(krOut.includes('가챠 대실패'));
    assert.ok(krOut.includes('방어력이 매우 약한'));
    assert.ok(krOut.includes('크게 상승'));
    assert.ok(krOut.includes('엄청 대단하다'));

    // Japanese gaming/livestream slang
    const jpOut = translator.normalizeStreamSlang('この人権キャラぶっ壊れすぎて大草原！神引きした', 'ja');
    assert.ok(jpOut.includes('必須級の最強キャラ'));
    assert.ok(jpOut.includes('圧倒的に最強'));
    assert.ok(jpOut.includes('大爆笑'));
    assert.ok(jpOut.includes('奇跡の大当たり'));

    // Must NEVER touch everyday Japanese words containing bare 草 (草原, 薬草, 草元素)
    assert.strictEqual(translator.normalizeStreamSlang('草原で薬草と草元素を集める', 'ja'), '草原で薬草と草元素を集める');
  });

  await t.test('CLAUSE 1: injectClauseBoundaries splits long unpunctuated KR/JP live ASR clauses while skipping short or punctuated text', () => {
    const { translator } = setupTranslator();

    assert.strictEqual(
      translator.injectClauseBoundaries('아 이거 진짜 어렵네 근데 방랑자 궁 쓰면 바로 깨지는데 왜 안 되지', 'ko'),
      '아 이거 진짜 어렵네, 근데 방랑자 궁 쓰면 바로 깨지는데 왜 안 되지'
    );
    assert.strictEqual(
      translator.injectClauseBoundaries('오늘 리나시타 스토리 끝냈어요 그래서 내일은 탐사할 거예요', 'ko'),
      '오늘 리나시타 스토리 끝냈어요, 그래서 내일은 탐사할 거예요'
    );
    assert.strictEqual(
      translator.injectClauseBoundaries('これめっちゃ強いんだけどさでも次のガチャまで石残したいんだよね', 'ja'),
      'これめっちゃ強いんだけどさ、でも次のガチャまで石残したいんだよね'
    );

    // Already punctuated sentence stays untouched
    const alreadyPunct = '오늘 너무 재밌었어요. 그래서 또 하고 싶어요';
    assert.strictEqual(translator.injectClauseBoundaries(alreadyPunct, 'ko'), alreadyPunct);

    // Short text (<16 chars) stays untouched
    assert.strictEqual(translator.injectClauseBoundaries('어렵네 근데 좋아', 'ko'), '어렵네 근데 좋아');
  });

  await t.test('INTEGRATION 1: Custom Glossary overrides slang normalizer, and JP Dual Romaji stays faithful to original audio', async () => {
    const { translator, sentMessages } = setupTranslator({
      customGlossary: [{ source: '억까', target: 'CustomRNG' }]
    });

    const res = await translator.fetchTranslation('와 진짜 억까네 근데 재밌어 정말 최고야', 'en', { useContext: false });
    assert.ok(sentMessages[0].text.includes('ZXQ0QXZ'), 'User custom glossary masks 억까 BEFORE slang normalizer');
    assert.ok(res.translation.includes('CustomRNG'), 'Custom glossary target preserved');

    // Japanese Dual Mode with Romaji (needRomaji=true) keeps original Japanese text untouched so Romaji stays authentic
    const dual = setupTranslator({ translateMode: 'dual', dualTopTrack: 'auto', glossaryEnabled: false });
    await dual.translator.fetchTranslation('この人権キャラぶっ壊れすぎて大草原だよねでも欲しい', 'en', { useContext: false });
    assert.strictEqual(dual.sentMessages[0].needRomaji, true);
    assert.ok(dual.sentMessages[0].text.includes('人権キャラ'), 'JP Dual Romaji payload keeps original spoken text');
  });
});
