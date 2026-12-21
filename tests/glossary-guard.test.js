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

  await t.test('RATELIMIT 1: background.js reports rateLimited=true on HTTP 429 & locales cover all 5 languages', async () => {
    const bg = require('../background.js');
    bg.resetMirrorCooldowns();
    const origFetch = global.fetch;
    global.fetch = async () => ({ status: 429, ok: false });
    try {
      const res = await bg.fetchWithMirrorFallback('テスト', 'en', false, 'ja');
      assert.strictEqual(res.success, false);
      assert.strictEqual(res.rateLimited, true);
    } finally {
      global.fetch = origFetch;
      bg.resetMirrorCooldowns();
    }

    const locales = require('../locales.js');
    for (const lang of locales.SUPPORTED_UI_LANGS) {
      assert.ok(locales.UI_DICT[lang].rateLimitPill, `${lang}.rateLimitPill missing`);
      assert.ok(locales.UI_DICT[lang].rateLimitSwitchBtn, `${lang}.rateLimitSwitchBtn missing`);
    }
  });

  await t.test('MODULAR POPUP: popup-glossary, popup-channels, popup-presets export factories & load in popup.html', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const html = fs.readFileSync(path.join(__dirname, '../popup.html'), 'utf8');
    for (const modFile of ['popup/popup-glossary.js', 'popup/popup-channels.js', 'popup/popup-presets.js']) {
      assert.ok(html.includes(`<script src="${modFile}"></script>`), `${modFile} not loaded in popup.html`);
    }
    const g = require('../popup/popup-glossary.js');
    const c = require('../popup/popup-channels.js');
    const p = require('../popup/popup-presets.js');
    assert.strictEqual(typeof g.initGlossary, 'function');
    assert.strictEqual(typeof c.initChannelsAndBackup, 'function');
    assert.strictEqual(typeof p.initPresets, 'function');
  });

  await t.test('YT INSTANT RESCUE: Post-pass fixes EN & ID literal YouTube Auto-Translate mistranslations', () => {
    const enOut = common.applyGlossaryPostTranslate(
      'The Vagrant used Resonance Release with Sound Skeleton on Black Coast and Coast Guard in Adversity Tower',
      glossaries.BUILTIN_WUWA_GLOSSARY,
      []
    );
    assert.strictEqual(
      enOut,
      'The Rover used Resonance Liberation with Echo on Black Shores and Coast Guard in Tower of Adversity'
    );

    const idOut = common.applyGlossaryPostTranslate(
      'Si Pengembara memakai Kerangka Suara di Pantai Gelap bersama Penjaga Pesisir di Menara Kesengsaraan',
      glossaries.BUILTIN_WUWA_GLOSSARY,
      []
    );
    assert.strictEqual(
      idOut,
      'Rover memakai Echo di Black Shores bersama Shorekeeper di Tower of Adversity'
    );
  });

  await t.test('WUWA KR/JP FLEXIBLE ASR: Matches spaceless Korean, dotless Japanese, Constellation/Jué, Hsin/Jinhsi & pull slang', () => {
    const wuwa = glossaries.BUILTIN_WUWA_GLOSSARY;

    // 1. Spaceless Korean ASR matches spaced entries automatically (488 entries fixed!)
    assert.strictEqual(common.applyGlossaryPostTranslate('수호신용의별자리와 용의별자리 그리고 공명체인과 검은해안', wuwa, []), 'Sentinel Jué와 Jué 그리고 Resonance Chain과 Black Shores');
    assert.strictEqual(common.applyGlossaryPostTranslate('공명해방 쓰고 역경의탑이랑 명가의폐허 클리어', wuwa, []), 'Resonance Liberation 쓰고 Tower of Adversity이랑 Whimpering Wastes 클리어');

    // 2. Dotless Japanese ASR matches middle-dot (・) entries automatically (53 entries fixed!)
    assert.strictEqual(common.applyGlossaryPostTranslate('歳主角とカルロッタモンテリとリュークヘルセン', wuwa, []), 'Sentinel JuéとCarlotta MontelliとLuuk Herssen');
    assert.strictEqual(common.applyGlossaryPostTranslate('歳主 角 こんし ちょうり さいしゅ', wuwa, []), 'Sentinel Jué Jinhsi Changli Sentinel');

    // 3. Constellation / Arbiter / Hsin / KR pull slang rescues
    assert.strictEqual(common.applyGlossaryPostTranslate('별자리 6돌', wuwa, []), 'S6');
    assert.strictEqual(common.applyGlossaryPostTranslate('별자리와 6돌 명전 반천 확천', wuwa, []), 'Resonance Chain와 S6 S0R1 50/50 Pity Guaranteed Pity');
    assert.strictEqual(common.applyGlossaryPostTranslate('Dragon Constellation and Imashio met Konstelasi Naga', wuwa, []), 'Jué and Jinhsi met Jué');
    assert.strictEqual(common.applyGlossaryPostTranslate('The fisherman met the new moon under a New Moon', wuwa, []), 'The Arbiter met the Hsin under a Hsin');
    assert.strictEqual(common.applyGlossaryPostTranslate('御者と新月と漁師とネルヤン Nelayan Bulan Baru', wuwa, []), 'ArbiterとHsinとArbiterとネルヤン Arbiter Hsin');

    // 4. Jinhsi & Shorekeeper (on id) stay ZXQ-protected in Pre-Pass so Google NMT cannot mangle Jinhsi -> Hsin
    const preId = common.applyGlossaryPreTranslate('금희가 파수인을 만났어', wuwa, { pass: 'pre', naturalNouns: true, targetLang: 'id' });
    assert.ok(!preId.maskedText.includes('Jinhsi'), 'Jinhsi must use ZXQ token so NMT cannot corrupt to Hsin');
    assert.ok(!preId.maskedText.includes('Shorekeeper'), 'Shorekeeper must use ZXQ token on Indonesian target');
    assert.strictEqual(preId.tokens.length, 2);
  });

  await t.test('UNIFIED GLOSSARY: Lynae/Rinne variants, Custom Katakana auto-romaji, and Native YT DOM patching', () => {
    const wuwa = glossaries.BUILTIN_WUWA_GLOSSARY;
    assert.strictEqual(
      common.applyGlossaryPostTranslate("Rinne and Rinne's team with Rinnai and Linne (not Rinnegan)", wuwa, [], { pass: 'post' }),
      "Lynae and Lynae's team with Lynae and Lynae (not Rinnegan)"
    );
    assert.strictEqual(
      common.applyGlossaryPostTranslate('リンネーとリンネと린네', wuwa, [], { pass: 'post' }),
      'LynaeとLynaeとLynae'
    );

    assert.strictEqual(common.katakanaToRomaji('リンネー'), 'rinne');
    assert.strictEqual(common.katakanaToRomaji('カルロッタ'), 'karurotta');
    assert.strictEqual(common.katakanaToRomaji('リン'), '');

    const mergedCustom = common.getMergedGlossaryEntries(
      [{ source: 'シャイネー', target: 'Shynae' }],
      { includeWuwa: false, includeGenshin: false, includeHsr: false, includeZzz: false, includeArknights: false }
    );
    assert.strictEqual(
      common.applyGlossaryPostTranslate("Shaine and Shaine's combo in YT Instant CC", mergedCustom, [], { pass: 'post' }),
      "Shynae and Shynae's combo in YT Instant CC"
    );
    const preCheck = common.applyGlossaryPreTranslate('Shaine is here', mergedCustom, { pass: 'pre' });
    assert.strictEqual(preCheck.maskedText, 'Shaine is here', 'Auto-romaji alias must stay post-only');

    const fs = require('fs');
    const path = require('path');
    const vm = require('vm');
    const segTextNode = { nodeType: 3, nodeValue: 'Rinne and Shaine are ready' };
    const seg = {
      offsetWidth: 100,
      offsetHeight: 20,
      childNodes: [segTextNode],
      firstChild: segTextNode,
      children: [],
      get textContent() { return segTextNode.nodeValue; },
      set textContent(v) { segTextNode.nodeValue = v; },
      closest: () => null,
      querySelector: () => null
    };
    const captionWin = {
      offsetWidth: 100,
      offsetHeight: 20,
      style: {},
      dataset: {},
      closest: () => null,
      querySelector: (sel) => (sel === '.ytp-caption-segment' ? seg : null),
      querySelectorAll: (sel) => (sel.includes('.ytp-caption-segment') ? [seg] : []),
      contains: (other) => other === seg
    };
    const sandbox = {
      window: {
        ImmerseTL: {
          settings: {
            isSubtitleOverlayEnabled: false,
            glossaryEnabled: true,
            wuwaGlossaryEnabled: true,
            autoDetectGlossaryPack: false,
            customGlossary: [{ source: 'シャイネー', target: 'Shynae' }]
          },
          isChannelMuted: false,
          autoDetectedPacks: []
        },
        ImmerseTL_Common: common
      },
      document: {
        hidden: false,
        querySelector: () => null,
        querySelectorAll: (sel) => (sel.includes('.ytp-caption-segment') ? [seg] : [captionWin])
      },
      location: { pathname: '/watch' },
      setTimeout, clearTimeout, setInterval, clearInterval,
      console
    };
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'content', 'caption-source.js'), 'utf8'), sandbox);
    const cs = sandbox.window.ImmerseTL.captionSource;
    assert.strictEqual(cs.syncNativeCaptionGlossary(false), true);
    assert.strictEqual(seg.textContent, 'Lynae and Shynae are ready');
    sandbox.window.ImmerseTL.settings.glossaryEnabled = false;
    cs.syncNativeCaptionGlossary(true);
    assert.strictEqual(seg.textContent, 'Rinne and Shaine are ready');
  });

  await t.test('JP-ASR UNSPACED ENGLISH REPAIR: Splits glued lowercase/Title-Case & CJK-adjacent English without harming normal words', () => {
    const cp = require('../content/caption-processor.js');
    assert.strictEqual(
      cp.cleanCaptionPunctuation('allthose actionsaretoogoodto'),
      'all those actions are too good to'
    );
    assert.strictEqual(
      cp.cleanCaptionPunctuation('Thisisreallygood whatagreatgame imgoingtothegameawards dontworryaboutit'),
      'This is really good what a great game im going to the game awards dont worry about it'
    );
    assert.strictEqual(
      cp.cleanCaptionPunctuation('よかったactionsaretoogoodtoです'),
      'よかったactions are too good toです'
    );
    assert.strictEqual(
      cp.cleanCaptionPunctuation('fighting starting speaking building standing playable whatever gameplay yourself somewhere congratulations everyone nevertheless throughout moreover somewhat overtake whichever'),
      'fighting starting speaking building standing playable whatever gameplay yourself somewhere congratulations everyone nevertheless throughout moreover somewhat overtake whichever'
    );
    assert.strictEqual(
      cp.cleanCaptionPunctuation('arigatougozaimasu mengembangkan PlayStation Cartethyia'),
      'arigatougozaimasu mengembangkan PlayStation Cartethyia'
    );
    assert.strictEqual(
      cp.cleanCaptionPunctuation('JediSurvivor.This year the game award'),
      'Jedi Survivor. This year the game award'
    );
    assert.strictEqual(
      cp.cleanCaptionPunctuation('TheGameAwards.And thisyear inthe thegame'),
      'The Game Awards. And this year in the the game'
    );
    assert.strictEqual(
      cp.cleanCaptionPunctuation('PlayStation YouTube iPhone eBay McDonald VTuber ChatGPT OpenAI youtube.com U.S.A. Version 1.0.0'),
      'PlayStation YouTube iPhone eBay McDonald VTuber ChatGPT OpenAI youtube.com U.S.A. Version 1.0.0'
    );
    const translator = require('../content/translator.js');
    assert.strictEqual(
      translator.postProcessTranslation('JediSurvivor.This year the game award'),
      'Jedi Survivor. This year the game award'
    );
    assert.strictEqual(
      translator.postProcessTranslation('Thank you all. Ohmy god. Um'),
      'Thank you all. Oh my god. Um'
    );
    assert.strictEqual(
      cp.cleanCaptionPunctuation("I'mso happy! don'tknow let'sgo that'sawesome ofcourse goodluck becauseof myfriend yourteam verygood reallycool theaward"),
      "I'm so happy! don't know let's go that's awesome of course good luck because of my friend your team very good really cool the award"
    );
    assert.strictEqual(
      cp.cleanCaptionPunctuation('Ohno thanksgiving forgive income outside become within someone sometimes justice theater butter mystery android'),
      'Ohno thanksgiving forgive income outside become within someone sometimes justice theater butter mystery android'
    );

    const twoLongSentences = 'Welcome everybody to the biggest awards presentation of the entire calendar year. Tonight we are celebrating extraordinary achievements across every single category worldwide.';
    const chunkedTwo = cp.chunkCaptionText(twoLongSentences);
    assert.ok(chunkedTwo.includes('Tonight we are celebrating'), 'Keeps latest long sentence');
    assert.ok(!chunkedTwo.includes('Welcome everybody'), 'Drops overflow older long sentence instead of dumping 2 giant sentences');
    assert.strictEqual(cp.chunkCaptionText('Yeah! That was awesome!'), 'Yeah! That was awesome!');
  });
});
