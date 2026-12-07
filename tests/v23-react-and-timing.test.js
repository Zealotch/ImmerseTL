const { describe, it } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

describe('v2.3.x Script-Switch Guard, Subtitle Delay & Channel Mute', () => {
  it('translator.js detectScriptFamily & Script-Switch Guard skips context across scripts', async () => {
    const sentQueries = [];
    global.chrome = {
      runtime: {
        lastError: null,
        sendMessage: (msg, cb) => {
          sentQueries.push(msg.text);
          cb({ success: true, translation: msg.text, romaji: '', sourceLang: 'zh-CN' });
        }
      }
    };
    const translator = require(path.join(ROOT, 'content', 'translator.js'));
    assert.strictEqual(translator.detectScriptFamily('Halo guys'), 'latin');
    assert.strictEqual(translator.detectScriptFamily('你好世界'), 'cjk');
    assert.strictEqual(translator.detectScriptFamily('안녕하세요'), 'hangul');

    window.ImmerseTL.settings = { translateMode: 'default', translationQuality: 'accurate', glossaryEnabled: false, customGlossary: [] };
    translator.clearCache();
    await translator.fetchTranslation('Ini reaksi kita hari ini.', 'id', { useContext: true });
    await translator.fetchTranslation('你好！', 'id', { useContext: true });
    assert.strictEqual(sentQueries[sentQueries.length - 1], '你好！');
  });

  it('common.js validates subtitleDelayMs & disabledChannels, and caption-source exposes getSubtitleDelayMs', () => {
    const common = require(path.join(ROOT, 'common.js'));
    assert.strictEqual(common.DEFAULT_SETTINGS.subtitleDelayMs, '0');
    assert.deepStrictEqual(common.DEFAULT_SETTINGS.disabledChannels, []);
    assert.strictEqual(common.validateSettings({ subtitleDelayMs: '500' }).subtitleDelayMs, '500');
    assert.strictEqual(common.validateSettings({ subtitleDelayMs: '999' }).subtitleDelayMs, '0');
    assert.deepStrictEqual(
      common.validateSettings({ disabledChannels: [' @TestChannel ', '@testchannel', ''] }).disabledChannels,
      ['@testchannel']
    );

    window.ImmerseTL = window.ImmerseTL || {};
    window.ImmerseTL.settings = { subtitleDelayMs: '500' };
    require(path.join(ROOT, 'content', 'caption-source.js'));
    assert.strictEqual(window.ImmerseTL.captionSource.getSubtitleDelayMs(), 500);
  });

  it('channel-profile.js sets ITL.isChannelMuted for disabledChannels & popup wires controls', () => {
    window.ImmerseTL = window.ImmerseTL || {};
    window.ImmerseTL.settings = { channelProfiles: {}, disabledChannels: ['@mutedch'] };
    window.ImmerseTL.isChannelMuted = false;
    require(path.join(ROOT, 'content', 'channel-profile.js'));
    window.ImmerseTL.channelProfile.applyProfileForChannel({ key: '@mutedch', name: 'Muted' });
    assert.strictEqual(window.ImmerseTL.isChannelMuted, true);
    window.ImmerseTL.channelProfile.applyProfileForChannel({ key: '@otherch', name: 'Other' });
    assert.strictEqual(window.ImmerseTL.isChannelMuted, false);

    const html = fs.readFileSync(path.join(ROOT, 'popup.html'), 'utf8');
    const js = fs.readFileSync(path.join(ROOT, 'popup.js'), 'utf8');
    assert.ok(html.includes('id="subtitleDelayMs"'));
    assert.ok(html.includes('id="muteChannelBtn"'));
    assert.ok(js.includes("getElementById('subtitleDelayMs')"));
    assert.ok(js.includes("getElementById('muteChannelBtn')"));
  });

  it('built-in gaming/gacha glossary merges & replaces meichou/鳴潮 and user custom overrides built-in', () => {
    const common = require(path.join(ROOT, 'common.js'));
    assert.ok(Array.isArray(common.BUILTIN_GLOSSARY_ENTRIES) && common.BUILTIN_GLOSSARY_ENTRIES.length >= 10);
    const mergedDefault = common.getMergedGlossaryEntries([]);
    assert.strictEqual(common.applyGlossaryPostTranslate('今日はめいちょうを遊ぶ', mergedDefault, []), '今日はWuthering Wavesを遊ぶ');
    assert.strictEqual(common.applyGlossaryPostTranslate('Main meichou dulu', mergedDefault, []), 'Main Wuthering Waves dulu');
    assert.strictEqual(common.applyGlossaryPostTranslate('ショアキーパーの音骸と共鳴解放 in リナシータ', mergedDefault, []), 'ShorekeeperのEchoとResonance Liberation in Rinascita');
    assert.strictEqual(common.applyGlossaryPostTranslate('フローヴァ・オーガスタ・モーニエ vs 残星組織', mergedDefault, []), 'Phrolova・Augusta・Mornye vs Fractsidus');
    assert.strictEqual(common.applyGlossaryPostTranslate('ソラランクとシェルコイン', mergedDefault, []), 'SOL3 PhaseとShell Credit');

    const mergedCustom = common.getMergedGlossaryEntries([{ source: 'meichou', target: 'WuWa' }]);
    assert.strictEqual(common.applyGlossaryPostTranslate('Main meichou dulu', mergedCustom, []), 'Main WuWa dulu');
  });

  it('wuwaGlossaryEnabled pack toggle & generic false-positive words removed', () => {
    const common = require(path.join(ROOT, 'common.js'));
    assert.strictEqual(common.DEFAULT_SETTINGS.wuwaGlossaryEnabled, true);
    assert.strictEqual(common.validateSettings({ wuwaGlossaryEnabled: false }).wuwaGlossaryEnabled, false);

    const noWuwa = common.getMergedGlossaryEntries([], { includeWuwa: false });
    assert.strictEqual(common.applyGlossaryPostTranslate('原神と鳴潮', noWuwa, []), 'Genshin Impactと鳴潮');

    const sources = new Set(common.BUILTIN_GLOSSARY_ENTRIES.map(e => e.source));
    for (const genericWord of ['청소', '금주', '구원', '산화', '도기', '소명', '悲鳴']) {
      assert.strictEqual(sources.has(genericWord), false, `${genericWord} should not be in built-in glossary`);
    }
  });

  it('translationTrigger.computeAdaptiveDelay smooths short unfinished fragments unless in fast mode', () => {
    window.ImmerseTL = window.ImmerseTL || {};
    window.ImmerseTL.settings = { translationQuality: 'balanced' };
    const trigger = require(path.join(ROOT, 'content', 'translation-trigger.js'));
    assert.strictEqual(trigger.computeAdaptiveDelay('Wait for it', 400), 560);
    assert.strictEqual(trigger.computeAdaptiveDelay('Wait for it.', 400), 400);
    window.ImmerseTL.settings.translationQuality = 'fast';
    assert.strictEqual(trigger.computeAdaptiveDelay('Wait for it', 400), 400);
  });
});
