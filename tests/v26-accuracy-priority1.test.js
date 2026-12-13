const test = require('node:test');
const assert = require('node:assert');

test('v2.6 Accuracy Priority 1: Session Source-Language Lock & Dual-Mode Context Unlock', async (t) => {
  function setupTranslator(settings = {}, onSendMessage = null) {
    const sentMessages = [];
    global.window = {
      ImmerseTL: {
        settings: Object.assign({
          targetLang: 'en',
          translateMode: 'default',
          dualTopTrack: 'auto',
          translationQuality: 'balanced',
          glossaryEnabled: false
        }, settings)
      }
    };
    global.chrome = {
      runtime: {
        sendMessage: (msg, cb) => {
          sentMessages.push(msg);
          if (onSendMessage) {
            onSendMessage(msg, cb);
            return;
          }
          const lines = String(msg.text || '').split('\n');
          const translated = lines.map((_, idx) => `Translated line ${idx + 1}`).join('\n');
          cb({ success: true, translation: translated, romaji: msg.needRomaji ? 'romaji' : '', sourceLang: msg.sourceLang === 'auto' ? 'ja' : msg.sourceLang });
        }
      }
    };
    delete require.cache[require.resolve('../content/translator.js')];
    const translator = require('../content/translator.js');
    return { translator, sentMessages };
  }

  await t.test('ACC 1: Short JP/KR cues & pure-Kanji cues inside a Japanese stream lock to ja instead of zh-CN', () => {
    const { translator } = setupTranslator();

    // Short 1-char KR & Kanji+1-Kana JP cues
    assert.strictEqual(translator.detectDominantSourceLang('왜', 'en'), 'ko');
    assert.strictEqual(translator.detectDominantSourceLang('見て', 'en'), 'ja');
    assert.strictEqual(translator.detectDominantSourceLang('好き', 'id'), 'ja');

    // Stray 1-char foreign token inside long English sentence must NOT hijack sourceLang
    translator.resetContext();
    assert.strictEqual(translator.detectDominantSourceLang('Look at the あ icon on screen', 'id'), 'auto');
    assert.strictEqual(translator.getSessionSourceLang(), '');

    // Once Japanese stream is established, pure-Kanji cues ("大丈夫", "了解", "意味不明") lock to 'ja' (NEVER 'zh-CN')
    translator.resetContext();
    assert.strictEqual(translator.detectDominantSourceLang('こんにちはみんな', 'en'), 'ja');
    assert.strictEqual(translator.getSessionSourceLang(), 'ja');
    assert.strictEqual(translator.detectDominantSourceLang('大丈夫', 'en'), 'ja');
    assert.strictEqual(translator.detectDominantSourceLang('了解', 'en'), 'ja');
    assert.strictEqual(translator.detectDominantSourceLang('意味不明', 'id'), 'ja');

    // Resetting context on video switch clears session lock; pure 5+ Han defaults to zh-CN
    translator.resetContext();
    assert.strictEqual(translator.getSessionSourceLang(), '');
    assert.strictEqual(translator.detectDominantSourceLang('欢迎来到我们的直播间', 'en'), 'zh-CN');
  });

  await t.test('ACC 2: Dual Mode unlocks Context Window for Korean & skips unnecessary needRomaji=true', async () => {
    const { translator, sentMessages } = setupTranslator({
      translateMode: 'dual',
      dualTopTrack: 'auto',
      translationQuality: 'balanced'
    });

    // Cue 1 in Korean Dual Mode
    await translator.fetchTranslation('방랑자가 드디어 왔어', 'en', { useContext: true });
    assert.strictEqual(sentMessages.length, 1);
    assert.strictEqual(sentMessages[0].sourceLang, 'ko');
    assert.strictEqual(sentMessages[0].needRomaji, false, 'Korean Dual Mode must skip Romaji parameter');

    // Cue 2 (short Korean follow-up) MUST use Context Window even in Dual Mode!
    assert.strictEqual(translator.canUseContextForDialogue('진짜?'), true);
    await translator.fetchTranslation('진짜?', 'en', { useContext: true });
    assert.strictEqual(sentMessages.length, 2);
    assert.ok(sentMessages[1].text.includes('\n진짜?'), 'Short Korean cue in Dual Mode should carry prior context anchor');
    assert.strictEqual(sentMessages[1].needRomaji, false);
  });

  await t.test('ACC 3: Japanese Dual Mode keeps standalone Romaji when dualTopTrack=auto, but unlocks Context when dualTopTrack=original', async () => {
    const { translator, sentMessages } = setupTranslator({
      translateMode: 'dual',
      dualTopTrack: 'auto',
      translationQuality: 'balanced'
    });

    await translator.fetchTranslation('リナシータに行こう', 'en', { useContext: true });
    assert.strictEqual(sentMessages[0].needRomaji, true, 'JP Dual Romaji mode needs Romaji');
    assert.strictEqual(translator.canUseContextForDialogue('本当？'), false, 'JP Dual Romaji keeps standalone for clean Romaji');

    // Switching dualTopTrack to 'original' unlocks Context Window & skips needRomaji even for Japanese!
    global.window.ImmerseTL.settings.dualTopTrack = 'original';
    assert.strictEqual(translator.canUseContextForDialogue('本当？'), true);
    await translator.fetchTranslation('本当？', 'en', { useContext: true });
    assert.strictEqual(sentMessages[1].needRomaji, false, 'dualTopTrack=original does not need Romaji');
    assert.ok(sentMessages[1].text.includes('\n本当？'), 'JP Dual Original-Top should use context anchor');
  });
});
