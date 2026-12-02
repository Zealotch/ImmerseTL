const test = require('node:test');
const assert = require('node:assert');

const sentPayloads = [];
let mockResponder = () => ({ success: true, translation: 'Default', romaji: '', sourceLang: 'en' });

global.window = { ImmerseTL: {} };
global.document = {
  addEventListener: () => {},
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => []
};
global.chrome = {
  runtime: {
    id: 'phase-b-test-id',
    lastError: null,
    onMessage: { addListener: () => {} },
    sendMessage: (msg, cb) => {
      sentPayloads.push(msg);
      cb(mockResponder(msg));
    }
  },
  storage: {
    local: { get: () => {}, set: () => {} },
    onChanged: { addListener: () => {} }
  }
};

require('../content/caption-processor.js');
const translator = require('../content/translator.js');
const themeRenderer = require('../content/theme-renderer.js');
const contentBootstrap = require('../content/content.js');

const ITL = global.window.ImmerseTL;

test('Phase B: Speaker Preservation, Post-Processing, and Guarded Context Window', async (t) => {
  t.beforeEach(() => {
    translator.clearCache();
    sentPayloads.length = 0;
    ITL.settings = { targetLang: 'id', translateMode: 'default', wordGlowEnabled: true };
    mockResponder = () => ({ success: true, translation: 'Terjemahan', romaji: '', sourceLang: 'en' });
  });

  await t.test('CASE 1: separateSpeakerPrefix separates valid speaker formats while preserving editorial/SFX tags', () => {
    // Valid speaker formats
    assert.deepStrictEqual(
      translator.separateSpeakerPrefix('【さくら】おはようございます！'),
      { prefix: '【さくら】 ', speaker: 'さくら', dialogue: 'おはようございます！' }
    );
    assert.deepStrictEqual(
      translator.separateSpeakerPrefix('[Anya]: Waku waku!'),
      { prefix: '[Anya]: ', speaker: 'Anya', dialogue: 'Waku waku!' }
    );
    assert.deepStrictEqual(
      translator.separateSpeakerPrefix('[Ryuji] For real?!'),
      { prefix: '[Ryuji] ', speaker: 'Ryuji', dialogue: 'For real?!' }
    );
    assert.deepStrictEqual(
      translator.separateSpeakerPrefix('Kirito: Stay cool!'),
      { prefix: 'Kirito: ', speaker: 'Kirito', dialogue: 'Stay cool!' }
    );
    assert.deepStrictEqual(
      translator.separateSpeakerPrefix('ぺこら：はい、どうも！'),
      { prefix: 'ぺこら：', speaker: 'ぺこら', dialogue: 'はい、どうも！' }
    );

    // Non-speaker / editorial / SFX tags MUST NOT be separated (so Google Translate translates them normally)
    assert.strictEqual(translator.separateSpeakerPrefix('【速報】新しいアップデートが発表されました').prefix, '');
    assert.strictEqual(translator.separateSpeakerPrefix('【注意】音量にご注意ください').prefix, '');
    assert.strictEqual(translator.separateSpeakerPrefix('Note: Please restart the game').prefix, '');
    assert.strictEqual(translator.separateSpeakerPrefix('[CRASH] Watch out!').prefix, '');
    assert.strictEqual(translator.separateSpeakerPrefix('[sighs] I am tired').prefix, '');
  });

  await t.test('CASE 2: fetchTranslation sends ONLY dialogue without speaker prefix to API and reattaches speaker cleanly', async () => {
    mockResponder = (msg) => ({
      success: true,
      translation: 'Selamat pagi semuanya!',
      romaji: 'Ohayou gozaimasu minna!',
      sourceLang: 'ja'
    });

    const res = await translator.fetchTranslation('【さくら】おはようございますみんな！', 'id');

    assert.strictEqual(sentPayloads.length, 1);
    assert.strictEqual(
      sentPayloads[0].text,
      'おはようございますみんな！',
      'Google Translate must NOT receive 【さくら】 so it cannot mistranslate Sakura as Cherry Blossom'
    );
    assert.strictEqual(res.translation, '【さくら】 Selamat pagi semuanya!');
    assert.strictEqual(res.romaji, 'Ohayou gozaimasu minna!');
  });

  await t.test('CASE 3: postProcessTranslation cleans NMT spacing/punctuation artifacts without breaking decimals, URLs, or ellipses', () => {
    assert.strictEqual(
      translator.postProcessTranslation('  Beban besar pada fluctlight .  '),
      'Beban besar pada fluctlight.'
    );
    assert.strictEqual(
      translator.postProcessTranslation('Apa itu ?Halo,teman ! ( tertawa )'),
      'Apa itu? Halo, teman! (tertawa)'
    );
    // Preserve ellipses, decimals, thousand separators, and domains
    assert.strictEqual(
      translator.postProcessTranslation('Tunggu ... nilainya 3.14 atau 10,5 di youtube.com!'),
      'Tunggu ... nilainya 3.14 atau 10,5 di youtube.com!'
    );
  });

  await t.test('CASE 4: Guarded Context Window anchors short cues (<6 words) to previous sentence and extracts 2nd line', async () => {
    mockResponder = (msg) => {
      if (msg.text === 'さくらは新しい剣を買いました') {
        return { success: true, translation: 'Sakura membeli pedang baru.', romaji: 'Sakura wa atarashii ken wo kaimashita', sourceLang: 'ja' };
      }
      if (msg.text === 'さくらは新しい剣を買いました。\nすごく高い！') {
        return {
          success: true,
          translation: 'Sakura membeli pedang baru.\nPedang itu sangat mahal !',
          romaji: 'Sakura wa atarashii ken wo kaimashita.\nSugoku takai!',
          sourceLang: 'ja'
        };
      }
      return { success: true, translation: 'Fallback', romaji: '', sourceLang: 'ja' };
    };

    // Cue 1: Normal sentence establishes context
    const res1 = await translator.fetchTranslation('さくらは新しい剣を買いました', 'id', { useContext: true });
    assert.strictEqual(res1.translation, 'Sakura membeli pedang baru.');
    assert.strictEqual(sentPayloads.length, 1);

    // Cue 2: Short ambiguous sentence ('すごく高い！' -> 2 estimated words <= 6) uses anchored 2-line query
    const res2 = await translator.fetchTranslation('すごく高い！', 'id', { useContext: true });
    assert.strictEqual(sentPayloads.length, 2);
    assert.strictEqual(sentPayloads[1].text, 'さくらは新しい剣を買いました。\nすごく高い！');
    assert.strictEqual(res2.translation, 'Pedang itu sangat mahal!');
    assert.strictEqual(res2.romaji, 'Sugoku takai!');
  });

  await t.test('CASE 5: Guarded Context Window safely falls back to standalone translation if Google merges lines', async () => {
    mockResponder = (msg) => {
      if (msg.text === 'The boss is charging an attack.') {
        return { success: true, translation: 'Bos sedang mengisi serangan.', romaji: '', sourceLang: 'en' };
      }
      if (msg.text.includes('\n')) {
        // Simulate NMT merging 2 lines into 1 single line without \n
        return { success: true, translation: 'Bos sedang mengisi serangan jadi menghindarlah sekarang!', romaji: '', sourceLang: 'en' };
      }
      if (msg.text === 'Dodge now!') {
        return { success: true, translation: 'Menghindar sekarang!', romaji: '', sourceLang: 'en' };
      }
      return { success: false, error: 'Unexpected' };
    };

    await translator.fetchTranslation('The boss is charging an attack.', 'id', { useContext: true });
    const res2 = await translator.fetchTranslation('Dodge now!', 'id', { useContext: true });

    assert.strictEqual(sentPayloads.length, 3, 'Should attempt context query then fallback cleanly to standalone');
    assert.strictEqual(res2.translation, 'Menghindar sekarang!', 'Merged line must NEVER leak to overlay; standalone fallback wins');
  });

  await t.test('CASE 6: cleanupPage() resets sliding context so previous video dialogue never leaks into new video', async () => {
    mockResponder = (msg) => ({ success: true, translation: `ID:${msg.text}`, romaji: '', sourceLang: 'en' });

    await translator.fetchTranslation('Previous video sentence.', 'id', { useContext: true });
    contentBootstrap.cleanupPage();

    await translator.fetchTranslation('Short cue', 'id', { useContext: true });
    assert.strictEqual(sentPayloads.length, 2);
    assert.strictEqual(sentPayloads[1].text, 'Short cue', 'After cleanupPage(), short cue must NOT carry old video context');
  });

  await t.test('CASE 7: Dual-mode theme renderer strips leading speaker on both tracks while preserving mid-sentence brackets', () => {
    const raw = '[Ryuji]: Hey [laughs] for real?!';
    const safeRaw = translator.highlightSafeText(raw, true);
    const safeTrans = translator.highlightSafeText('[Ryuji]: Hei [tertawa] yang benar saja?!', true);
    const dualHtml = themeRenderer.renderModeInitial('dual', `<span>${safeRaw}</span>`, safeTrans, '#ffffff');
    const rendered = themeRenderer.renderFinalSubtitle(dualHtml, raw, 'metaphor', { fontColor: '#ffffff' });

    assert.ok(rendered.includes('<div class="itl-metaphor-speaker">Ryuji</div>'), 'Speaker nameplate shows Ryuji');
    assert.ok(!rendered.includes('[Ryuji]'), 'Leading [Ryuji] stripped from both romaji/raw track and translation track');
    assert.ok(rendered.includes('[laughs]'), 'Mid-sentence [laughs] preserved on raw track');
    assert.ok(rendered.includes('[tertawa]'), 'Mid-sentence [tertawa] preserved on translated track');
  });
});
