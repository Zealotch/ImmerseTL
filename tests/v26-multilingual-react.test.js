const test = require('node:test');
const assert = require('node:assert');

test('v2.6 Multilingual React Streams (JP VTuber reacting to CN Livestream) & 3-Line Anti-Overflow', async (t) => {
  await t.test('REACT 1: Chinese livestream sentences route to zh-CN even when session is locked to ja (while short JP Kanji stays ja)', () => {
    global.window = { ImmerseTL: { settings: { targetLang: 'en', glossaryEnabled: false } } };
    delete require.cache[require.resolve('../content/translator.js')];
    const translator = require('../content/translator.js');

    // Establish Japanese VTuber session
    assert.strictEqual(translator.detectDominantSourceLang('わあすごいこれ見て！', 'en'), 'ja');
    assert.strictEqual(translator.getSessionSourceLang(), 'ja');

    // Short pure-Kanji JP utterance still stays 'ja' (including everyday Jōyō Kanji like 会/来/時/体/問/現/種!)
    assert.strictEqual(translator.detectDominantSourceLang('大丈夫', 'en'), 'ja');
    assert.strictEqual(translator.detectDominantSourceLang('了解', 'en'), 'ja');
    assert.strictEqual(translator.detectDominantSourceLang('大会会場', 'en'), 'ja');
    assert.strictEqual(translator.detectDominantSourceLang('未来の大会で体験した時間と問題の種類', 'en'), 'ja');

    // Chinese livestream sentences MUST route to 'zh-CN' (never misrouted to sl=ja!)
    assert.strictEqual(translator.detectDominantSourceLang('不如讓我們親自前往升空聯合新劇學院裡感受那', 'en'), 'zh-CN');
    assert.strictEqual(translator.detectDominantSourceLang('接下来我们来看看新版本的角色演示', 'id'), 'zh-CN');
    assert.strictEqual(translator.detectDominantSourceLang('這個角色太帥了', 'en'), 'zh-CN');

    // Rescue calls must NOT overwrite the Japanese VTuber session lock
    assert.strictEqual(translator.getSessionSourceLang(), 'ja');
  });

  await t.test('REACT 2: Surgical mixed-script rescue preserves English terms, retries alternate CJK lang, and never caches raw echoes', async () => {
    const calls = [];
    global.window = { ImmerseTL: { settings: { targetLang: 'en', glossaryEnabled: false } } };
    global.chrome = {
      runtime: {
        sendMessage: (msg, cb) => {
          calls.push({ text: msg.text, sl: msg.sourceLang });
          // Simulate Google returning untranslated Chinese chunks inside an English translation
          if (msg.text === 'すごいテスト' && msg.sourceLang === 'ja') {
            cb({ success: true, translation: 'Amazing! 不如讓我們前往 Lahai-Roi 升空聯合學院', romaji: '', sourceLang: 'ja' });
            return;
          }
          if (msg.sourceLang === 'zh-CN' && msg.text.includes('不如讓我們前往')) {
            cb({ success: true, translation: 'Let us head to', romaji: '', sourceLang: 'zh-CN' });
            return;
          }
          if (msg.sourceLang === 'zh-CN' && msg.text.includes('升空聯合學院')) {
            cb({ success: true, translation: 'Startorch Academy', romaji: '', sourceLang: 'zh-CN' });
            return;
          }
          cb({ success: true, translation: msg.text, romaji: '', sourceLang: msg.sourceLang });
        }
      }
    };
    delete require.cache[require.resolve('../content/translator.js')];
    const translator = require('../content/translator.js');

    // Establish JP session first
    translator.recordSessionSourceLang('ja');
    const res = await translator.fetchTranslation('すごいテスト', 'en', { useContext: false });
    assert.strictEqual(res.translation, 'Amazing! Let us head to Lahai-Roi Startorch Academy');
    assert.ok(calls.some(c => c.text === '不如讓我們前往' && c.sl === 'zh-CN'), 'First CN chunk rescued via zh-CN without swallowing Lahai-Roi');
    assert.ok(calls.some(c => c.text === '升空聯合學院' && c.sl === 'zh-CN'), 'Second CN chunk rescued via zh-CN');

    // If all attempts return untranslated raw foreign echo, it must NOT poison translationCache
    const beforeCache = translator.cacheSize;
    await translator.fetchTranslation('未翻訳テスト', 'en', { useContext: false });
    assert.strictEqual(translator.cacheSize, beforeCache, 'Untranslated raw foreign echo must not be cached');
  });

  await t.test('REACT 3: Stray NMT newlines collapse cleanly, CJK live chunk caps at 56 chars, and overlapping caption windows pick latest only', () => {
    global.window = { ImmerseTL: { settings: {} } };
    delete require.cache[require.resolve('../content/translator.js')];
    const translator = require('../content/translator.js');
    assert.strictEqual(
      translator.postProcessTranslation('Line one\nLine two\n\nLine three'),
      'Line one Line two Line three'
    );

    delete require.cache[require.resolve('../content/caption-processor.js')];
    const cp = require('../content/caption-processor.js');
    const longCn = '不如讓我們親自前往升空聯合新劇學院裡感受那充滿活力的全新冒險故事還有更多精彩的戰鬥系統與角色劇情等待各位漂泊者探索體驗';
    const chunked = cp.chunkCaptionText(longCn);
    assert.ok(chunked.length <= 56, `Unspaced CJK caption should cap <= 56 chars (got ${chunked.length})`);

    // Overlapping sibling .caption-window nodes during YouTube Live rolling transitions:
    // caption-source.js must read ONLY the latest visible non-empty window (never merge old + new into 3-4 lines)
    let capturedCue = '';
    global.window = {
      ImmerseTL: {
        settings: {},
        captionProcessor: cp,
        cueStabilizer: { process: (txt) => { capturedCue = txt; } }
      }
    };
    global.chrome = undefined;

    const makeWin = (text) => {
      const seg = { textContent: text, offsetWidth: 100, offsetHeight: 20, contains: () => false, closest: () => win };
      const win = {
        textContent: text,
        style: {},
        offsetWidth: 200,
        offsetHeight: 40,
        classList: { contains: (c) => c === 'caption-window' },
        querySelector: () => seg,
        querySelectorAll: (sel) => sel.includes('segment') ? [seg] : []
      };
      return win;
    };
    const oldWin = makeWin('Old stale line one and line two');
    const newWin = makeWin('Newest active live line');
    const container = {
      style: {},
      dataset: {},
      offsetWidth: 300,
      offsetHeight: 80,
      isConnected: true,
      classList: { contains: () => false },
      closest: () => null,
      querySelector: () => newWin.querySelector(),
      querySelectorAll: (sel) => sel.includes('caption-window') ? [oldWin, newWin] : []
    };
    global.document = {
      hidden: false,
      querySelector: (sel) => sel === 'video' ? {} : null,
      querySelectorAll: (sel) => sel.includes('caption-window') ? [container] : []
    };
    global.MutationObserver = class { observe() {} disconnect() {} };

    delete require.cache[require.resolve('../content/caption-source.js')];
    require('../content/caption-source.js');
    global.window.ImmerseTL.captionSource.checkObserver();
    assert.strictEqual(capturedCue, 'Newest active live line', 'Must extract only latest active caption window');
  });

  await t.test('REACT 4: YT Instant mode auto-rescues leaked untranslated foreign chunks on Latin targetLang', () => {
    const scheduled = [];
    const makeEl = () => {
      const el = {
        id: '',
        className: '',
        innerHTML: '',
        textContent: '',
        style: { setProperty() {}, removeProperty() {}, getPropertyValue() { return ''; } },
        dataset: {},
        children: [],
        isConnected: true,
        classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } },
        appendChild(c) { this.children.push(c); return c; },
        insertBefore(c) { this.children.unshift(c); return c; },
        addEventListener() {},
        querySelector: () => null,
        querySelectorAll: () => [],
        getBoundingClientRect: () => ({ width: 1280, height: 720 })
      };
      return el;
    };
    const player = makeEl();
    const byId = new Map();
    global.document = {
      documentElement: makeEl(),
      body: player,
      createElement: () => makeEl(),
      getElementById: (id) => byId.get(id) || null,
      querySelector: () => player,
      querySelectorAll: () => []
    };
    const origCreate = global.document.createElement;
    global.document.createElement = () => {
      const el = origCreate();
      Object.defineProperty(el, 'id', {
        get() { return this._id || ''; },
        set(v) { this._id = v; if (v) byId.set(v, this); }
      });
      return el;
    };

    global.window = {
      ImmerseTL: {
        settings: {
          isSubtitleOverlayEnabled: true,
          useNativeTranslation: true,
          targetLang: 'en',
          translateMode: 'default',
          subtitleTheme: 'default',
          wordGlowEnabled: false,
          autoEmojiEnabled: false,
          glossaryEnabled: false
        },
        translator: {
          getCachedTranslation: () => null,
          highlightSafeText: (s) => s,
          postProcessTranslation: (s) => s
        },
        translationTrigger: {
          scheduleTranslation: (params) => {
            scheduled.push(params.text);
            params.onResult({ translation: 'Let us go to Startorch Academy!', sourceLang: 'zh-CN', romaji: '' });
          }
        }
      }
    };

    delete require.cache[require.resolve('../content/overlay.js')];
    require('../content/overlay.js');
    const ov = global.window.ImmerseTL.overlay;
    ov.create();

    // 1. Normal English YT Instant text -> 0 rescue calls!
    ov.updateCustomSubtitle('Hello everyone welcome!', true, true, false);
    assert.strictEqual(scheduled.length, 0);
    assert.ok(ov.currentTextElement.innerHTML.includes('Hello everyone welcome!'));

    // 2. Leaked raw Chinese text in YT Instant -> automatically rescued & replaced with clean English!
    ov.updateCustomSubtitle('不如讓我們親自前往升空聯合學院', true, true, false);
    assert.strictEqual(scheduled.length, 1);
    assert.ok(ov.currentTextElement.innerHTML.includes('Let us go to Startorch Academy!'));
  });

  await t.test('REACT 5: Parallel Bilingual Pre-Segmenter splits JP+CN / KR+CN / KR+JP in 1 parallel round-trip while skipping single-language cues', async () => {
    const calls = [];
    global.window = { ImmerseTL: { settings: { targetLang: 'en', glossaryEnabled: false, translateMode: 'default' } } };
    global.chrome = {
      runtime: {
        sendMessage: (msg, cb) => {
          calls.push({ text: msg.text, sl: msg.sourceLang });
          const map = {
            'えっすごい！': 'Whoa amazing!',
            '不如讓我們親自前往升空聯合學院': 'Let us go to Startorch Academy ourselves',
            '와 진짜 멋있다': 'Whoa that is really cool',
            '어 이거 봐': 'Hey look at this',
            'すごいね本当に可愛い': 'Amazing really cute'
          };
          cb({ success: true, translation: map[msg.text] || `TL(${msg.text})`, romaji: '', sourceLang: msg.sourceLang });
        }
      }
    };
    delete require.cache[require.resolve('../content/translator.js')];
    const translator = require('../content/translator.js');

    // Normal single-language Japanese must NOT be split
    assert.strictEqual(translator.splitBilingualCue('今日は未来の大会で体験した時間について話します', 'en'), null);

    // JP + CN merged cue splits into 2 exact language-tagged segments
    const jpCnSegs = translator.splitBilingualCue('えっすごい！不如讓我們親自前往升空聯合學院', 'en');
    assert.deepStrictEqual(jpCnSegs, [
      { text: 'えっすごい！', sl: 'ja' },
      { text: '不如讓我們親自前往升空聯合學院', sl: 'zh-CN' }
    ]);

    const jpCnRes = await translator.fetchTranslation('えっすごい！不如讓我們親自前往升空聯合學院', 'en', { useContext: true });
    assert.strictEqual(jpCnRes.translation, 'Whoa amazing! Let us go to Startorch Academy ourselves');
    assert.strictEqual(calls.length, 2, 'Translated in exactly 2 parallel segment calls');

    // KR + CN merged cue
    const krCnSegs = translator.splitBilingualCue('와 진짜 멋있다 不如讓我們親自前往升空聯合學院', 'en');
    assert.deepStrictEqual(krCnSegs, [
      { text: '와 진짜 멋있다', sl: 'ko' },
      { text: '不如讓我們親自前往升空聯合學院', sl: 'zh-CN' }
    ]);

    // KR + JP merged cue
    const krJpSegs = translator.splitBilingualCue('어 이거 봐 すごいね本当に可愛い', 'en');
    assert.deepStrictEqual(krJpSegs, [
      { text: '어 이거 봐', sl: 'ko' },
      { text: 'すごいね本当に可愛い', sl: 'ja' }
    ]);
  });

  await t.test('REACT 6: YT Instant Self-Healing Track Guard triggers syncYouTubeCaptionTrack after 3 consecutive pure-foreign leaks with cooldown', () => {
    let healCalls = 0;
    const makeEl = () => {
      const el = {
        id: '',
        className: '',
        innerHTML: '',
        textContent: '',
        style: { setProperty() {}, removeProperty() {}, getPropertyValue() { return ''; } },
        dataset: {},
        children: [],
        isConnected: true,
        classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } },
        appendChild(c) { this.children.push(c); return c; },
        insertBefore(c) { this.children.unshift(c); return c; },
        addEventListener() {},
        querySelector: () => null,
        querySelectorAll: () => [],
        getBoundingClientRect: () => ({ width: 1280, height: 64 })
      };
      return el;
    };
    const player = makeEl();
    const byId = new Map();
    global.document = {
      documentElement: makeEl(),
      body: player,
      createElement: () => {
        const el = makeEl();
        Object.defineProperty(el, 'id', {
          get() { return this._id || ''; },
          set(v) { this._id = v; if (v) byId.set(v, this); }
        });
        return el;
      },
      getElementById: (id) => byId.get(id) || null,
      querySelector: () => player,
      querySelectorAll: () => []
    };

    global.window = {
      ImmerseTL: {
        settings: {
          isSubtitleOverlayEnabled: true,
          useNativeTranslation: true,
          targetLang: 'en',
          translateMode: 'default',
          subtitleTheme: 'default',
          wordGlowEnabled: false,
          autoEmojiEnabled: false,
          glossaryEnabled: false
        },
        syncYouTubeCaptionTrack: () => { healCalls++; },
        translator: {
          getCachedTranslation: () => null,
          highlightSafeText: (s) => s,
          postProcessTranslation: (s) => s
        },
        translationTrigger: {
          scheduleTranslation: (params) => params.onResult({ translation: 'Rescued!', sourceLang: 'ko', romaji: '' })
        }
      }
    };

    delete require.cache[require.resolve('../content/overlay.js')];
    require('../content/overlay.js');
    const ov = global.window.ImmerseTL.overlay;
    ov.create();
    ov._resetNativeHealForTest();

    // 2 consecutive pure-foreign leaks -> still below threshold (0 heals)
    ov.updateCustomSubtitle('안녕하세요 여러분', true, true, false);
    ov.updateCustomSubtitle('오늘 방송 시작합니다', true, true, false);
    assert.strictEqual(healCalls, 0);

    // Normal English caption resets counter!
    ov.updateCustomSubtitle('Welcome back everyone!', true, true, false);
    ov.updateCustomSubtitle('다시 시작할게요', true, true, false);
    assert.strictEqual(healCalls, 0);

    // 3 consecutive pure-foreign leaks -> auto-heals YouTube Auto-Translate track ONCE!
    ov.updateCustomSubtitle('이거 진짜 대박이다', true, true, false);
    ov.updateCustomSubtitle('지금 바로 가봅시다', true, true, false);
    assert.strictEqual(healCalls, 1, '3 consecutive pure-foreign leaks must auto-heal YT track');

    // 3 more immediately inside 15s cooldown -> must NOT spam track sync
    ov.updateCustomSubtitle('또 다른 한국어 문장', true, true, false);
    ov.updateCustomSubtitle('계속 나오는 한국어', true, true, false);
    ov.updateCustomSubtitle('세 번째 한국어 문장', true, true, false);
    assert.strictEqual(healCalls, 1, '15s cooldown prevents spamming syncYouTubeCaptionTrack');
  });
});
