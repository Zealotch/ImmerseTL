const test = require('node:test');
const assert = require('node:assert/strict');

function loadCommon() {
  const glossaries = require('../data/glossaries.js');
  global.window = { ImmerseTL_Glossaries: glossaries };
  delete require.cache[require.resolve('../common.js')];
  return require('../common.js');
}

test('1. asrAliases (脅迫者 / Blackmailer -> Rover) apply only when WuWa pack is active', () => {
  const common = loadCommon();
  const wuwaOn = common.getMergedGlossaryEntries([], { includeWuwa: true, includeGenshin: false, includeHsr: false, includeZzz: false, includeArknights: false });
  const wuwaOff = common.getMergedGlossaryEntries([], { includeWuwa: false, includeGenshin: false, includeHsr: false, includeZzz: false, includeArknights: false });

  assert.equal(common.applyGlossaryPostTranslate('脅迫者が来た', wuwaOn), 'Roverが来た');
  assert.equal(common.applyGlossaryPostTranslate('The Blackmailer arrived', wuwaOn), 'The Rover arrived');

  assert.equal(common.applyGlossaryPostTranslate('脅迫者が来た', wuwaOff), '脅迫者が来た');
  assert.equal(common.applyGlossaryPostTranslate('The Blackmailer arrived', wuwaOff), 'The Blackmailer arrived');
});

test('2. Katakana optional ー (ショアキパー -> Shorekeeper) and KR 2-char lookahead (금희팟 -> Jinhsi팟, 치사하다 intact)', () => {
  const common = loadCommon();
  const wuwaOn = common.getMergedGlossaryEntries([], { includeWuwa: true, includeGenshin: false, includeHsr: false, includeZzz: false, includeArknights: false });

  assert.equal(common.applyGlossaryPostTranslate('ショアキパーが強い', wuwaOn), 'Shorekeeperが強い');
  assert.equal(common.applyGlossaryPostTranslate('금희팟 최고', wuwaOn), 'Jinhsi팟 최고');
  assert.equal(common.applyGlossaryPostTranslate('치사하다 진짜', wuwaOn), '치사하다 진짜');
});

test('3. Indonesian Pass-2 enclitics: Pengembaranya -> Rover-nya, Penjaga Pantainya -> Shorekeeper-nya', () => {
  const common = loadCommon();
  const wuwaOn = common.getMergedGlossaryEntries([], { includeWuwa: true, includeGenshin: false, includeHsr: false, includeZzz: false, includeArknights: false });

  assert.equal(common.applyGlossaryPostTranslate('Pengembaranya sangat kuat', wuwaOn), 'Rover-nya sangat kuat');
  assert.equal(common.applyGlossaryPostTranslate('Penjaga Pantainya datang', wuwaOn), 'Shorekeeper-nya datang');
});

test('4. Fuzzy Proper-Noun Rescue (edit distance = 1): Carlota/Shorekeper/Rinasita rescued, common words untouched', () => {
  const common = loadCommon();
  const wuwaOn = common.getMergedGlossaryEntries([], { includeWuwa: true, includeGenshin: false, includeHsr: false, includeZzz: false, includeArknights: false });

  assert.equal(common.applyGlossaryPostTranslate('Carlota and Shorekeper went to Rinasita', wuwaOn), 'Carlotta and Shorekeeper went to Rinascita');
  assert.equal(common.applyGlossaryPostTranslate('Character Battle Continue Always', wuwaOn), 'Character Battle Continue Always');
});

test('5. Speaker tag 【漂泊者】こんにちは renders Rover in translator.js and theme-renderer.js nameplate', async () => {
  const prevWindow = global.window;
  const prevChrome = global.chrome;
  try {
    const glossaries = require('../data/glossaries.js');
    global.window = { ImmerseTL_Glossaries: glossaries };
    delete require.cache[require.resolve('../common.js')];
    const common = require('../common.js');

    global.chrome = {
      runtime: {
        id: 'test-ext',
        lastError: null,
        sendMessage: (msg, cb) => cb({ success: true, translation: 'Halo', romaji: '', sourceLang: 'ja' })
      }
    };
    global.window = {
      ImmerseTL_Glossaries: glossaries,
      ImmerseTL_Common: common,
      ImmerseTL: {
        settings: {
          targetLang: 'id',
          translateMode: 'default',
          glossaryEnabled: true,
          wuwaGlossaryEnabled: true
        }
      }
    };

    delete require.cache[require.resolve('../content/translator.js')];
    const tr = require('../content/translator.js');
    tr.resetContext();
    const res = await tr.fetchTranslation('【漂泊者】こんにちは', 'id');
    assert.ok(res && res.translation.includes('【Rover】'), `expected 【Rover】 in translation, got: ${res && res.translation}`);

    delete require.cache[require.resolve('../content/theme-renderer.js')];
    const themeRenderer = require('../content/theme-renderer.js');
    const html = themeRenderer.renderFinalSubtitle('<div class="yt-single-translation">【漂泊者】 Halo</div>', '【漂泊者】こんにちは', 'wuwa', {});
    assert.ok(html.includes('Rover'), `expected Rover in theme-renderer nameplate, got: ${html}`);
  } finally {
    global.window = prevWindow;
    global.chrome = prevChrome;
  }
});

test('6. Regression: no double-s on Wuthering Waves / Black Shores and no fuzzy false-positives on common words', () => {
  const common = loadCommon();
  const wuwaOn = common.getMergedGlossaryEntries([], { includeWuwa: true, includeGenshin: false, includeHsr: false, includeZzz: false, includeArknights: false });

  assert.equal(common.applyGlossaryPostTranslate('Wuthering Waves', wuwaOn), 'Wuthering Waves');
  assert.equal(common.applyGlossaryPostTranslate('Black Shores', wuwaOn), 'Black Shores');
  assert.equal(common.applyGlossaryPostTranslate('Friend, wait!', wuwaOn), 'Friend, wait!');
  assert.equal(common.applyGlossaryPostTranslate('Putting this here', wuwaOn), 'Putting this here');
  assert.equal(common.applyGlossaryPostTranslate('Senior student', wuwaOn), 'Senior student');
  assert.equal(common.applyGlossaryPostTranslate('Pistol shot', wuwaOn), 'Pistol shot');
  assert.equal(
    common.applyGlossaryPostTranslate('Carlota, Shorekeper, Rinasita, Pengembaranya', wuwaOn),
    'Carlotta, Shorekeeper, Rinascita, Rover-nya'
  );
});
