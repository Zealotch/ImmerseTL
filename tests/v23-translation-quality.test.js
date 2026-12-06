const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

describe('v2.3.0 Translation Quality Overhaul & Copy Debug Info', () => {
  it('common.js validates translationQuality (balanced | fast | accurate)', () => {
    const common = require(path.join(ROOT, 'common.js'));
    assert.strictEqual(common.DEFAULT_SETTINGS.translationQuality, 'balanced');
    assert.ok(common.CHANNEL_PROFILE_KEYS.includes('translationQuality'));
    assert.strictEqual(common.validateSettings({ translationQuality: 'fast' }).translationQuality, 'fast');
    assert.strictEqual(common.validateSettings({ translationQuality: 'accurate' }).translationQuality, 'accurate');
    assert.strictEqual(common.validateSettings({ translationQuality: 'invalid' }).translationQuality, 'balanced');
  });

  it('cleanAsrNoise strips ASR noise tags and stutter duplicates while preserving pure-noise cues', () => {
    const translator = require(path.join(ROOT, 'content', 'translator.js'));
    assert.strictEqual(translator.cleanAsrNoise('[Music] Hello everyone ♪'), 'Hello everyone');
    assert.strictEqual(translator.cleanAsrNoise('I think the the boss is here [Applause]'), 'I think the boss is here');
    assert.strictEqual(translator.cleanAsrNoise('wait wait wait stop!'), 'wait stop!');
    assert.strictEqual(translator.cleanAsrNoise('hati hati di jalan'), 'hati hati di jalan');
    assert.strictEqual(translator.cleanAsrNoise('♪ こんにちは [笑い]'), 'こんにちは');
    assert.strictEqual(translator.cleanAsrNoise('[Music]'), '[Music]');
    assert.strictEqual(translator.cleanAsrNoise('♪ ♪'), '♪ ♪');
  });

  it('translationQuality modes control sliding-window context in translator.js', async () => {
    const sentQueries = [];
    global.chrome = {
      runtime: {
        lastError: null,
        sendMessage: (msg, cb) => {
          sentQueries.push(msg.text);
          const lines = msg.text.split('\n');
          cb({ success: true, translation: lines.map((l, i) => `TR_${i}:${l}`).join('\n'), romaji: '', sourceLang: 'en' });
        }
      }
    };
    const translator = require(path.join(ROOT, 'content', 'translator.js'));
    window.ImmerseTL.settings = { translateMode: 'default', translationQuality: 'fast', glossaryEnabled: false, customGlossary: [] };
    translator.clearCache();

    // Fast mode: never sends previous cue as context
    await translator.fetchTranslation('First sentence here.', 'id', { useContext: true });
    await translator.fetchTranslation('Really?', 'id', { useContext: true });
    assert.strictEqual(sentQueries[sentQueries.length - 1], 'Really?');

    // Accurate mode: sends up to 2 previous cues as context
    window.ImmerseTL.settings.translationQuality = 'accurate';
    translator.clearCache();
    sentQueries.length = 0;
    await translator.fetchTranslation('Cue one.', 'id', { useContext: true });
    await translator.fetchTranslation('Cue two.', 'id', { useContext: true });
    const res = await translator.fetchTranslation('That is amazing!', 'id', { useContext: true });
    assert.strictEqual(sentQueries[sentQueries.length - 1], 'Cue one.\nCue two.\nThat is amazing!');
    assert.strictEqual(res.translation, 'TR_2:That is amazing!');
  });

  it('popup.html & popup.js wire #copyDebugInfoBtn and #translationQuality', () => {
    const html = fs.readFileSync(path.join(ROOT, 'popup.html'), 'utf8');
    const js = fs.readFileSync(path.join(ROOT, 'popup.js'), 'utf8');
    assert.ok(html.includes('id="copyDebugInfoBtn"'));
    assert.ok(html.includes('id="translationQuality"'));
    assert.ok(js.includes("getElementById('copyDebugInfoBtn')"));
    assert.ok(js.includes("getElementById('translationQuality')"));
  });
});
