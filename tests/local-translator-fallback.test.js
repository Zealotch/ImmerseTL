const test = require('node:test');
const assert = require('node:assert');

test('Smart Translation Fallback (Chrome Built-in Translator API)', async (t) => {
  const common = require('../common.js');

  function setupTranslator(googleOk, translatorApi) {
    global.window = {
      ImmerseTL: {
        settings: Object.assign({}, common.DEFAULT_SETTINGS, {
          glossaryEnabled: true,
          customGlossary: [{ source: 'bleacher', target: 'Rover' }]
        })
      },
      ImmerseTL_Common: common
    };
    global.globalThis.Translator = translatorApi;
    global.chrome = {
      runtime: {
        id: 'local-fallback-test',
        lastError: null,
        sendMessage: (msg, cb) => {
          if (googleOk) {
            cb({ success: true, translation: 'Google OK', romaji: 'Ohayo', sourceLang: 'ja' });
          } else {
            cb({ success: false, error: 'HTTP 429' });
          }
        }
      }
    };
    Object.keys(require.cache).forEach((k) => {
      if (/ImmerseTL[\\/]content[\\/]translator\.js$/.test(k)) delete require.cache[k];
    });
    return require('../content/translator.js');
  }

  await t.test('CASE 1: When Google Translate succeeds, Chrome Translator API is NOT called', async () => {
    let localCalled = false;
    const translator = setupTranslator(true, {
      availability: async () => { localCalled = true; return 'available'; },
      create: async () => ({ translate: async () => 'Local' })
    });
    const res = await translator.fetchTranslation('おはよう', 'en', { useContext: false });
    assert.strictEqual(res.translation, 'Google OK');
    assert.strictEqual(localCalled, false);
  });

  await t.test('CASE 2: When Google fails and Chrome Translator is available, translates locally with Glossary & isLocalFallback', async () => {
    let createCount = 0;
    const translator = setupTranslator(false, {
      availability: async () => 'available',
      create: async () => {
        createCount++;
        return { translate: async () => 'The bleacher arrived' };
      }
    });
    const res1 = await translator.fetchTranslation('漂泊者が来た', 'en', { useContext: false });
    assert.strictEqual(res1.isLocalFallback, true);
    assert.strictEqual(res1.translation, 'The Rover arrived', 'Glossary applied to local translation');

    // Second call reuses cached Translator instance
    await translator.fetchTranslation('漂泊者が去った', 'en', { useContext: false });
    assert.strictEqual(createCount, 1, 'Translator instance cached per language pair');
  });

  await t.test('CASE 3: When Chrome Translator is unavailable, returns null cleanly without throwing', async () => {
    const translator = setupTranslator(false, undefined);
    const res = await translator.fetchTranslation('こんにちは', 'en', { useContext: false });
    assert.strictEqual(res, null);
  });
});
