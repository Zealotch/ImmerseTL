const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('v2.6 Features: Auto-Detect Game Glossary Pack & Smart Max Visible Lines', async (t) => {
  const glossaries = require('../data/glossaries.js');
  global.window = { ImmerseTL_Glossaries: glossaries };
  const common = require('../common.js');

  await t.test('AUTO-PACK 1: Detects WuWa across EN/KR/JP titles, characters, and regions without false positives', () => {
    assert.deepStrictEqual(common.detectGlossaryPacksFromText('카르티시아 스토리 같이 보기'), ['wuwa']);
    assert.deepStrictEqual(common.detectGlossaryPacksFromText('カルロッタ性能解説 & リナシータ探索'), ['wuwa']);
    assert.deepStrictEqual(common.detectGlossaryPacksFromText('Exploring Lahai-Roi & Startorch Academy!'), ['wuwa']);
    assert.deepStrictEqual(common.detectGlossaryPacksFromText('Furina & Neuvillette Spiral Abyss'), ['genshin']);
    assert.deepStrictEqual(common.detectGlossaryPacksFromText('Amphoreus Castorice showcase'), ['hsr']);
    assert.deepStrictEqual(common.detectGlossaryPacksFromText('New Eridu Hoshimi Miyabi Shiyu Defense'), ['zzz']);
    assert.deepStrictEqual(common.detectGlossaryPacksFromText('Endfield Talos-II Perlica beta'), ['arknights']);

    // Zero false positives on short ASCII tokens inside normal English words
    assert.deepStrictEqual(common.detectGlossaryPacksFromText('The bee is buzzing around the pizza'), []);
    assert.deepStrictEqual(common.detectGlossaryPacksFromText('Just chatting stream today'), []);

    // Zero false positives on everyday Korean & Japanese words that used to collide with game keywords
    assert.deepStrictEqual(common.detectGlossaryPacksFromText('갑자기 나타나다 / 감정을 나타내다'), []);
    assert.deepStrictEqual(common.detectGlossaryPacksFromText('너 나 음해하지 마 진짜로'), []);
    assert.deepStrictEqual(common.detectGlossaryPacksFromText('국방부 발표 방부제 없는 음식'), []);
    assert.deepStrictEqual(common.detectGlossaryPacksFromText('アナタが好きだよ ホタル綺麗'), []);
    assert.deepStrictEqual(common.detectGlossaryPacksFromText('황천길 갔다 반디집 설치'), []);

    // Caption mode is stricter than metadata mode
    assert.deepStrictEqual(common.detectGlossaryPacksFromText('금희 장리 카멜리아', { mode: 'caption' }), []);
    assert.deepStrictEqual(common.detectGlossaryPacksFromText('금희 스토리', { mode: 'metadata' }), ['wuwa']);
    assert.deepStrictEqual(common.detectGlossaryPacksFromText('리나시타 공명해방 미쳤다', { mode: 'caption' }), ['wuwa']);
  });

  await t.test('AUTO-PACK 2: resolveGlossaryPackOptions is additive and NEVER disables manually enabled WuWa pack', () => {
    // Manual WuWa ON + zero detected packs -> WuWa MUST remain ON
    const opts1 = common.resolveGlossaryPackOptions({
      autoDetectGlossaryPack: true,
      wuwaGlossaryEnabled: true,
      genshinGlossaryEnabled: false
    }, []);
    assert.strictEqual(opts1.includeWuwa, true);
    assert.strictEqual(opts1.includeGenshin, false);

    // Manual WuWa OFF + detected WuWa -> auto-detect boosts WuWa ON
    const opts2 = common.resolveGlossaryPackOptions({
      autoDetectGlossaryPack: true,
      wuwaGlossaryEnabled: false,
      genshinGlossaryEnabled: false
    }, ['wuwa', 'genshin']);
    assert.strictEqual(opts2.includeWuwa, true);
    assert.strictEqual(opts2.includeGenshin, true);

    // Auto-detect disabled -> detected packs are ignored
    const opts3 = common.resolveGlossaryPackOptions({
      autoDetectGlossaryPack: false,
      wuwaGlossaryEnabled: false,
      genshinGlossaryEnabled: false
    }, ['wuwa', 'genshin']);
    assert.strictEqual(opts3.includeWuwa, false);
    assert.strictEqual(opts3.includeGenshin, false);
  });

  await t.test('AUTO-PACK 3: channel-profile.js extracts metadata, self-heals on live captions, and silent mode avoids double-fetch', () => {
    let clearCacheCalls = 0;
    let invalidateCalls = 0;
    let retranslateCalls = 0;
    global.window = {
      ImmerseTL_Common: common,
      ImmerseTL: {
        settings: { autoDetectGlossaryPack: true, wuwaGlossaryEnabled: false },
        translator: { clearCache: () => { clearCacheCalls++; } },
        translationTrigger: { invalidateCurrentRequest: () => { invalidateCalls++; } },
        cueStabilizer: { retranslateCurrentCue: () => { retranslateCalls++; } }
      }
    };
    delete require.cache[require.resolve('../content/channel-profile.js')];
    const cp = require('../content/channel-profile.js');

    const fakeDoc = {
      title: '잡담 방송 - YouTube',
      querySelector: (sel) => {
        if (sel.includes('h1')) return { textContent: '그냥 수다 방송' };
        return null;
      },
      querySelectorAll: () => []
    };
    assert.deepStrictEqual(cp.syncAutoGlossaryPacks(fakeDoc), []);

    // Silent pre-translate detection updates autoDetectedPacks + clears cache WITHOUT invalidating in-flight request
    const afterSilent = cp.observeCaptionForAutoPack('어 방랑자 궁극기 미쳤다', { silent: true });
    assert.ok(afterSilent.includes('wuwa'));
    assert.ok(global.window.ImmerseTL.autoDetectedPacks.includes('wuwa'));
    assert.strictEqual(clearCacheCalls, 1);
    assert.strictEqual(invalidateCalls, 0);
    assert.strictEqual(retranslateCalls, 0);

    // Disabling autoDetectGlossaryPack clears detected packs
    global.window.ImmerseTL.settings.autoDetectGlossaryPack = false;
    assert.deepStrictEqual(cp.syncAutoGlossaryPacks(fakeDoc), []);
    assert.deepStrictEqual(global.window.ImmerseTL.autoDetectedPacks, []);

    cp.cleanup();
    assert.deepStrictEqual(cp.getAutoDetectedPacks(), []);
  });

  await t.test('SMART CLAMP 1: clampLiveSubtitleLines keeps newest clauses, preserves CJK punctuation cleanly, and CSS uses block flow', () => {
    const shortLine = 'Hello Rover, welcome to Rinascita!';
    assert.strictEqual(common.clampLiveSubtitleLines(shortLine, 'auto', 40), shortLine);
    assert.strictEqual(common.clampLiveSubtitleLines(shortLine, '2', 40), shortLine);

    const longLive = 'First old sentence that already passed earlier. Second clause talking about old stuff. Now Rover unleashes Resonance Liberation!';
    const clamped2 = common.clampLiveSubtitleLines(longLive, '2', 36);
    assert.ok(clamped2.includes('Now Rover unleashes Resonance Liberation!'), 'Newest clause must be preserved');
    assert.ok(!clamped2.includes('First old sentence'), 'Oldest leading sentence must be trimmed');
    assert.ok(clamped2.length < longLive.length);

    // 3-line budget preserves more than 2-line budget
    const clamped3 = common.clampLiveSubtitleLines(longLive, '3', 36);
    assert.ok(clamped3.length >= clamped2.length);

    // CJK clauses should not insert extraneous spaces after CJK punctuation
    const jpLong = '最初の古いセリフがここにあります。次の文も少し長いです。今の最新セリフを残します！';
    const clampedJp = common.clampLiveSubtitleLines(jpLong, '2', 26);
    assert.ok(!clampedJp.includes('。 '), 'CJK clause join should not inject ASCII spaces');

    // Regression guard: styles.css .itl-clamp-2/3 must NOT use flex-direction: column (breaks inline highlight/word-pop spans)
    const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
    const clampSection = css.slice(css.indexOf('.itl-clamp-2'));
    assert.ok(clampSection.includes('display: block !important'), 'Clamp CSS must keep block flow for inline spans');
    assert.ok(!clampSection.includes('flex-direction: column'), 'Clamp CSS must never stack inline spans vertically');
  });

  await t.test('SETTINGS & LOCALES: subtitleMaxLines & autoDetectGlossaryPack validated and localized in all 5 languages', () => {
    assert.strictEqual(common.DEFAULT_SETTINGS.subtitleMaxLines, 'auto');
    assert.strictEqual(common.DEFAULT_SETTINGS.autoDetectGlossaryPack, true);
    assert.strictEqual(common.validateSettings({ subtitleMaxLines: '2' }).subtitleMaxLines, '2');
    assert.strictEqual(common.validateSettings({ subtitleMaxLines: '99' }).subtitleMaxLines, 'auto');
    assert.strictEqual(common.validateSettings({ autoDetectGlossaryPack: false }).autoDetectGlossaryPack, false);

    const locales = require('../locales.js');
    for (const lang of locales.SUPPORTED_UI_LANGS) {
      for (const k of ['lblSubMaxLines', 'maxLinesAuto', 'maxLines2', 'maxLines3', 'lblAutoDetectPack']) {
        assert.ok(locales.UI_DICT[lang][k], `${lang}.${k} missing`);
      }
    }
  });
});
