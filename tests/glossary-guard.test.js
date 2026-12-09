const test = require('node:test');
const assert = require('node:assert');

test('Phase 1 Audit Fixes: Glossary Guard, Mirror Romaji Priority, Track Sync & Pack Retranslate', async (t) => {
  const glossaries = require('../data/glossaries.js');
  global.window = { ImmerseTL_Glossaries: glossaries };
  const common = require('../common.js');

  await t.test('GUARD 1: Every built-in pack has zero empty fields and zero duplicate sources', () => {
    for (const pack of glossaries.GLOSSARY_PACK_REGISTRY) {
      const seen = new Set();
      for (const entry of pack.entries) {
        assert.ok(entry && typeof entry.source === 'string' && entry.source.trim().length > 0, `Empty source in ${pack.id}`);
        assert.ok(typeof entry.target === 'string' && entry.target.trim().length > 0, `Empty target in ${pack.id}`);
        const key = entry.source.trim().toLowerCase();
        assert.ok(!seen.has(key), `Duplicate source "${entry.source}" in pack ${pack.id}`);
        seen.add(key);
      }
    }
  });

  await t.test('GUARD 2: Zero blacklisted ambiguous everyday words in built-in packs', () => {
    const forbidden = new Set([
      '청소', '금주', '구원', '산화', '도기', '소명', '悲鳴', '悲鸣',
      '연설가', '백로', '전무', '명함', '치우', 'シカ', '氷菓', '天井',
      '清音', '金掌', '滑空', 'スキャン', 'ゴンドラ', '黒潮', '星海',
      '原石', '원석', '遺物', '유물', '黄泉', '砂金', '空洞', '공동',
      '管理人', '管理员', '관리자', 'Эхо', 'Лупа', 'Шрам', 'Император'
    ]);
    for (const entry of glossaries.BUILTIN_GLOSSARY_ENTRIES) {
      assert.ok(!forbidden.has(entry.source), `Forbidden everyday word "${entry.source}" leaked into built-in glossary`);
    }
  });

  await t.test('GUARD 3: Pattern capacity fits all packs + max custom entries without truncating tail terms', () => {
    const allCount = glossaries.BUILTIN_GLOSSARY_ENTRIES.length;
    assert.ok(allCount + common.GLOSSARY_MAX_ENTRIES <= 5000, `Total entries (${allCount} + ${common.GLOSSARY_MAX_ENTRIES}) exceeds 5000 pattern cap`);
    const tailEntry = glossaries.BUILTIN_WUWA_GLOSSARY[glossaries.BUILTIN_WUWA_GLOSSARY.length - 1];
    const res = common.applyGlossaryPreTranslate(`Test ${tailEntry.source} end`, glossaries.BUILTIN_GLOSSARY_ENTRIES);
    assert.strictEqual(res.tokens.length, 1, `Tail entry "${tailEntry.source}" must not be truncated`);
    assert.strictEqual(res.tokens[0].target, tailEntry.target);
  });

  await t.test('MIRROR 1: Background prioritizes Romaji-capable mirrors when needRomaji is true and respects cooldown', () => {
    const bg = require('../background.js');
    bg.resetMirrorCooldowns();

    const romajiOrder = bg.getOrderedMirrorCandidates(true, 1000).map(m => m.id);
    assert.deepStrictEqual(romajiOrder, ['googleapis-gtx', 'google-gtx', 'clients5-dict']);

    const plainOrder = bg.getOrderedMirrorCandidates(false, 1000).map(m => m.id);
    assert.deepStrictEqual(plainOrder, ['googleapis-gtx', 'clients5-dict', 'google-gtx']);

    bg.markMirrorCooldown('googleapis-gtx', 1000);
    const afterCooldown = bg.getOrderedMirrorCandidates(true, 2000).map(m => m.id);
    assert.deepStrictEqual(afterCooldown, ['google-gtx', 'clients5-dict']);

    bg.resetMirrorCooldowns();
  });

  await t.test('SETTINGS 1: Track sync uses updated targetLang in same patch & re-syncs on targetLang change in native mode', () => {
    const dispatched = [];
    global.CustomEvent = class CustomEvent {
      constructor(type, init) {
        this.type = type;
        this.detail = init && init.detail;
      }
    };
    global.window = {
      ImmerseTL_Common: common,
      ImmerseTL: {},
      __itlTrackBridgeInjected: true,
      dispatchEvent: (ev) => dispatched.push(ev)
    };
    global.chrome = undefined;

    delete require.cache[require.resolve('../content/settings.js')];
    const settingsMod = require('../content/settings.js');
    const ITL = global.window.ImmerseTL;

    // 1. Combined patch: enable native + change targetLang to 'en'
    settingsMod.applySettingsPatch({ useNativeTranslation: true, targetLang: 'en' });
    assert.strictEqual(dispatched.length, 1);
    assert.deepStrictEqual(dispatched[0].detail, { mode: 'translate', targetLang: 'en' });

    // 2. Change targetLang while already in native mode -> must re-sync YouTube CC to 'ja'
    settingsMod.applySettingsPatch({ targetLang: 'ja' });
    assert.strictEqual(dispatched.length, 2);
    assert.deepStrictEqual(dispatched[1].detail, { mode: 'translate', targetLang: 'ja' });

    // 3. Disable native mode -> must reset YouTube CC to original
    settingsMod.applySettingsPatch({ useNativeTranslation: false });
    assert.strictEqual(dispatched.length, 3);
    assert.deepStrictEqual(dispatched[2].detail, { mode: 'original' });

    // 4. Toggling a game glossary pack clears cache, invalidates request, and retranslates active cue
    let cleared = 0, invalidated = 0, retranslated = 0;
    ITL.translator = { clearCache: () => { cleared++; } };
    ITL.translationTrigger = { invalidateCurrentRequest: () => { invalidated++; } };
    ITL.cueStabilizer = { retranslateCurrentCue: () => { retranslated++; } };

    settingsMod.applySettingsPatch({ genshinGlossaryEnabled: true });
    assert.strictEqual(cleared, 1);
    assert.strictEqual(invalidated, 1);
    assert.strictEqual(retranslated, 1);
  });
});
