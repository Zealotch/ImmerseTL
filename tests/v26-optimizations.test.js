const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('v2.6 Stage 5 Optimizations: History O(1), Zero-GC Glossary, Timeouts, FIFO Delay & Ad-Shield', async (t) => {
  await t.test('OPT 1: Zero-GC Glossary Engine memoizes merged array & routes script buckets identically', () => {
    const glossaries = require('../data/glossaries.js');
    global.window = { ImmerseTL_Glossaries: glossaries };
    delete require.cache[require.resolve('../common.js')];
    const common = require('../common.js');

    const opts = { includeWuwa: true, includeGenshin: false, includeHsr: false, includeZzz: false, includeArknights: false };
    const mergedA = common.getMergedGlossaryEntries([], opts);
    const mergedB = common.getMergedGlossaryEntries([], opts);
    assert.strictEqual(mergedA, mergedB, 'Repeated getMergedGlossaryEntries calls must reuse memoized reference');

    // Pure Hangul bucket
    const krPre = common.applyGlossaryPreTranslate('방랑자랑 파수인이 리나시타에 갔다', mergedA);
    assert.ok(krPre.tokens.length >= 2, 'Pure Korean text must match WuWa Hangul terms');
    assert.strictEqual(krPre.tokens.some(tk => tk.target === 'Rover'), true);

    // Pure Latin bucket (YT Instant EN literal rescue)
    const enPost = common.applyGlossaryPostTranslate('Vagrant uses Sound Skeleton at Black Coast', mergedA, []);
    assert.ok(enPost.includes('Rover'), 'Pure Latin bucket must rescue Vagrant -> Rover');
    assert.ok(enPost.includes('Echo'), 'Pure Latin bucket must rescue Sound Skeleton -> Echo');
    assert.ok(enPost.includes('Black Shores'), 'Pure Latin bucket must rescue Black Coast -> Black Shores');

    // Pure CJK bucket
    const jpPre = common.applyGlossaryPreTranslate('漂泊者とショアキーパーがリナシータへ', mergedA);
    assert.ok(jpPre.tokens.length >= 2, 'Pure Japanese text must match CJK bucket');

    // Mixed script fallback
    const mixedPre = common.applyGlossaryPreTranslate('방랑자 meets Shorekeeper in 鳴潮', mergedA);
    assert.ok(mixedPre.tokens.some(tk => tk.target === 'Rover'));
    assert.ok(mixedPre.tokens.some(tk => tk.target === 'Wuthering Waves'));

    // Split Pre-Pass vs Post-Pass:
    // On KR/JP source captions in Pre-Pass, skip built-in Latin literal-rescue entries (e.g. Vagrant)
    // while ALWAYS preserving user Custom Latin entries!
    const mergedWithCustom = common.getMergedGlossaryEntries([{ source: 'MyBoss', target: 'CustomBoss' }], opts);
    const krPreSplit = common.applyGlossaryPreTranslate('방랑자 Vagrant MyBoss', mergedWithCustom, { pass: 'pre' });
    assert.strictEqual(krPreSplit.tokens.some(tk => tk.source === '방랑자' && tk.target === 'Rover'), true, 'KR source term masked in Pre-Pass');
    assert.strictEqual(krPreSplit.tokens.some(tk => tk.source === 'MyBoss' && tk.target === 'CustomBoss'), true, 'Custom Latin term preserved in Pre-Pass');
    assert.strictEqual(krPreSplit.tokens.some(tk => tk.source.toLowerCase() === 'vagrant'), false, 'Built-in EN literal rescue skipped in KR Pre-Pass');

    // In Post-Pass on EN output, built-in EN literal rescue activates immediately
    const enPostSplit = common.applyGlossaryPostTranslate('Vagrant fights MyBoss', mergedWithCustom, [], { pass: 'post' });
    assert.strictEqual(enPostSplit, 'Rover fights CustomBoss');
  });

  await t.test('OPT 6: Live-Stream Anti-Burst Coalescing adapts timing on live streams, skips Fast mode & defers tiny deltas', async () => {
    let emitted = [];
    let isLiveBadgePresent = false;
    global.document = {
      createElement: () => ({ style: {}, classList: { add: () => {}, remove: () => {} } }),
      querySelector: (sel) => {
        if (sel === '#movie_player') return { classList: { contains: (c) => c === 'ytp-live' && isLiveBadgePresent }, querySelector: () => null };
        if (sel.includes('ytp-live')) return isLiveBadgePresent ? {} : null;
        return null;
      }
    };
    global.window = {
      ImmerseTL: {
        settings: { targetLang: 'en', translationQuality: 'balanced' },
        overlay: {
          updateCustomSubtitle: (text, _force, _isNew, bypass) => {
            if (bypass === false) emitted.push(text);
          }
        }
      }
    };
    delete require.cache[require.resolve('../content/caption-processor.js')];
    delete require.cache[require.resolve('../content/cue-stabilizer.js')];
    require('../content/caption-processor.js');
    const stab = require('../content/cue-stabilizer.js');

    // 1. VOD balanced timing (no live badge)
    assert.strictEqual(stab.isLiveAntiBurstActive(), false);
    assert.strictEqual(stab.getTimingProfile().maxBuild, 450);

    // 2. Live DOM stream activates adaptive balanced timing (720ms)
    isLiveBadgePresent = true;
    assert.strictEqual(stab.isLiveAntiBurstActive(), true);
    assert.strictEqual(stab.getTimingProfile().maxBuild, 720);
    assert.strictEqual(stab.getTimingProfile().liveCoalescing, true);

    // 3. Fast mode is NEVER slowed down even on live streams
    global.window.ImmerseTL.settings.translationQuality = 'fast';
    assert.strictEqual(stab.isLiveAntiBurstActive(), false);
    assert.strictEqual(stab.getTimingProfile().maxBuild, 260);

    // 4. Meaningful delta scoring for incremental & rolling-slide live text
    assert.strictEqual(stab.computeMeaningfulDelta('오늘 리나시타', '오늘 리나시타 에'), 1.5);
    assert.ok(stab.computeMeaningfulDelta('오늘 리나시타 스토리', '리나시타 스토리 진짜 재밌다') >= 6);
    assert.strictEqual(stab.computeMeaningfulDelta('Hello', 'Hello   '), 0);

    // 5. Behavioral rolling-slide detector activates anti-burst even when live DOM badge is absent (Live DVR)
    isLiveBadgePresent = false;
    global.window.ImmerseTL.settings.translationQuality = 'balanced';
    stab.cleanup();
    emitted = [];
    stab.process('오늘 리나시타 스토리 진짜');
    stab.process('리나시타 스토리 진짜 재밌네');
    assert.strictEqual(stab.isLiveAntiBurstActive(), true, 'Rolling window slide must auto-enable Live Anti-Burst');
    stab.cleanup();
  });

  await t.test('OPT 2: History caches row HTML (O(1) highlight), windows >200 rows, keeps JSON clean & dedups click events', () => {
    let highlightCalls = 0;
    const makeEl = (tag) => {
      const listeners = {};
      const el = {
        tagName: tag.toUpperCase(),
        id: '',
        className: '',
        style: { setProperty() {}, removeProperty() {} },
        dataset: {},
        children: [],
        innerHTML: '',
        textContent: '',
        value: '',
        scrollTop: 0,
        scrollHeight: 100,
        clientHeight: 100,
        classList: {
          _set: new Set(),
          add(c) { this._set.add(c); },
          remove(c) { this._set.delete(c); },
          contains(c) { return this._set.has(c); }
        },
        appendChild(child) {
          child.parentElement = this;
          this.children.push(child);
          return child;
        },
        removeChild(child) {
          const idx = this.children.indexOf(child);
          if (idx >= 0) this.children.splice(idx, 1);
        },
        querySelector() { return null; },
        querySelectorAll() { return []; },
        addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
        _fire(type, ev) {
          if (typeof this['on' + type] === 'function') this['on' + type](ev);
          (listeners[type] || []).forEach(fn => fn(ev));
        }
      };
      return el;
    };

    const bodyEl = makeEl('body');
    global.document = {
      body: bodyEl,
      createElement: makeEl,
      getElementById: () => null,
      querySelector: () => bodyEl
    };
    global.window = {
      ImmerseTL: {
        settings: { showHistory: true, uiLang: 'en', wordGlowEnabled: true, autoEmojiEnabled: false },
        translator: {
          highlightSafeText: (t) => {
            highlightCalls++;
            return String(t);
          }
        }
      }
    };

    delete require.cache[require.resolve('../content/history.js')];
    const history = require('../content/history.js');

    // Push 225 unique entries -> only 200 rows + 1 Load More button should be in DOM
    for (let i = 0; i < 225; i++) {
      history.update(`Line ${i} unique text`, { translation: `Trans ${i}` }, i * 10);
    }
    assert.strictEqual(history.list.length, 225);
    assert.strictEqual(history.content.children.length, 201, 'Render window must cap initial DOM nodes to 200 + load-more');
    assert.strictEqual(history.content.children[0].className, 'yt-history-load-more');

    const callsAfterBuild = highlightCalls;
    // Re-rendering without changes must incur ZERO extra highlightSafeText calls
    history.render();
    assert.strictEqual(highlightCalls, callsAfterBuild, 'Cached _rowHtml must avoid re-running highlightFn');

    // JSON export must remain clean without internal _rowHtml / _rowCacheKey properties
    const exported = JSON.parse(history.formatHistoryExport(history.list.slice(0, 2), 'json'));
    assert.strictEqual('_rowHtml' in exported[0], false);
    assert.strictEqual('_rowCacheKey' in exported[0], false);

    // Clicking Load More once (firing both onclick + addEventListener on same event) must trigger ONLY ONCE
    const loadMoreBtn = {
      classList: { contains: (c) => c === 'yt-history-load-more-btn' },
      closest: () => null
    };
    history.content._fire('click', { target: loadMoreBtn, stopPropagation() {} });
    assert.strictEqual(history.content.children.length, 225, 'Load More expands window once without double-firing');
  });

  await t.test('OPT 3: 3-Mirror timeout (<=2200ms) fits cleanly inside translator safety timeout (>=8000ms)', () => {
    const bgSrc = fs.readFileSync(path.join(__dirname, '..', 'background.js'), 'utf8');
    const trSrc = fs.readFileSync(path.join(__dirname, '..', 'content', 'translator.js'), 'utf8');
    const mirrorMatch = bgSrc.match(/controller\.abort\(\),\s*(\d+)/);
    const safetyMatch = trSrc.match(/sendMessage\s+(\d+)ms\s+timeout/);
    assert.ok(mirrorMatch, 'background.js per-mirror abort timeout found');
    assert.ok(safetyMatch, 'translator.js safety timeout found');
    const perMirrorMs = Number(mirrorMatch[1]);
    const safetyMs = Number(safetyMatch[1]);
    assert.ok(perMirrorMs * 3 < safetyMs, `3x mirror timeout (${perMirrorMs * 3}ms) must be < safety timeout (${safetyMs}ms)`);
  });

  await t.test('OPT 4: Subtitle Delay FIFO queue emits rapid cues in order without starvation', async () => {
    global.window = { ImmerseTL: { settings: {} } };
    global.chrome = undefined;
    global.document = { hidden: false, querySelector: () => null, querySelectorAll: () => [] };
    delete require.cache[require.resolve('../content/caption-source.js')];
    require('../content/caption-source.js');
    const cs = global.window.ImmerseTL.captionSource;

    const emitted = [];
    cs.enqueueDelayedEmit(() => emitted.push('cue-1'), 25);
    cs.enqueueDelayedEmit(() => emitted.push('cue-2'), 35);
    cs.enqueueDelayedEmit(() => emitted.push('cue-3'), 45);

    await new Promise((r) => setTimeout(r, 80));
    assert.deepStrictEqual(emitted, ['cue-1', 'cue-2', 'cue-3'], 'All queued cues must emit in FIFO order without starvation');

    // clearDelayQueue cancels pending timers cleanly
    const cancelled = [];
    cs.enqueueDelayedEmit(() => cancelled.push('stale'), 40);
    cs.clearDelayQueue();
    await new Promise((r) => setTimeout(r, 60));
    assert.deepStrictEqual(cancelled, []);
  });

  await t.test('OPT 5: Ad-Break Auto-Shield & Hidden-Tab Throttle protect overlay and CPU', () => {
    let softHideCalls = 0;
    let querySelectorCalls = 0;
    let adActive = false;

    global.window = {
      ImmerseTL: {
        settings: {},
        overlay: { softHide: () => { softHideCalls++; } },
        cueStabilizer: { cleanup: () => {} },
        translationTrigger: { cancelPendingTranslation: () => {} }
      }
    };
    global.chrome = undefined;
    global.document = {
      hidden: true,
      querySelector: (sel) => {
        querySelectorCalls++;
        if (sel.includes('ad-showing')) return adActive ? {} : null;
        if (sel === 'video') return {};
        return null;
      },
      querySelectorAll: () => []
    };

    delete require.cache[require.resolve('../content/caption-source.js')];
    require('../content/caption-source.js');
    const cs = global.window.ImmerseTL.captionSource;

    // 1. When tab is hidden, checkObserver returns immediately without querying DOM
    cs.checkObserver();
    assert.strictEqual(querySelectorCalls, 0, 'Hidden tab must skip checkObserver DOM polling');

    // 2. When visible and ad is showing, checkObserver pauses & soft-hides overlay
    global.document.hidden = false;
    adActive = true;
    assert.strictEqual(cs.isAdShowing(), true);
    cs.checkObserver();
    assert.strictEqual(softHideCalls, 1, 'Ad-showing must trigger overlay softHide once');
    cs.checkObserver();
    assert.strictEqual(softHideCalls, 1, 'Repeated heartbeats during same ad must not spam softHide');

    // 3. When ad finishes, isAdShowing returns false
    adActive = false;
    assert.strictEqual(cs.isAdShowing(), false);
  });
});
