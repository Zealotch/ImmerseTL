const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('v2.6 Deep Bugfix Pack: Overlay, Settings, Channel Unpin, Background CAPTCHA, Shorts Video & Presets', async (t) => {
  await t.test('BUG 1 & 2: applyThemeAndStyles & reused createOverlay preserve emotions and never stack stale theme-* classes', () => {
    let classNameWrites = 0;
    const makeEl = () => {
      const clsSet = new Set();
      const el = {
        _id: '',
        innerHTML: '',
        textContent: '',
        style: { setProperty() {}, removeProperty() {}, getPropertyValue() { return ''; } },
        dataset: {},
        children: [],
        isConnected: true,
        classList: {
          add(...cs) { cs.forEach(c => clsSet.add(c)); },
          remove(...cs) { cs.forEach(c => clsSet.delete(c)); },
          contains(c) { return clsSet.has(c); },
          [Symbol.iterator]() { return clsSet[Symbol.iterator](); }
        },
        get offsetWidth() { return 600; },
        get className() { return Array.from(clsSet).join(' '); },
        set className(v) { classNameWrites++; clsSet.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => clsSet.add(c)); },
        appendChild(c) { c.parentElement = this; this.children.push(c); return c; },
        insertBefore(c) { c.parentElement = this; this.children.unshift(c); return c; },
        removeChild(c) { const idx = this.children.indexOf(c); if (idx !== -1) this.children.splice(idx, 1); },
        get firstChild() { return this.children[0] || null; },
        addEventListener() {},
        querySelector(sel) {
          if (sel === '.yt-smart-translate-text') return this.children.find(c => c.classList.contains('yt-smart-translate-text')) || null;
          return null;
        },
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
        Object.defineProperty(el, 'id', { get() { return this._id; }, set(v) { this._id = v; if (v) byId.set(v, this); } });
        return el;
      },
      getElementById: (id) => byId.get(id) || null,
      querySelector: () => player,
      querySelectorAll: () => []
    };

    const glossaries = require('../data/glossaries.js');
    global.window = { ImmerseTL_Glossaries: glossaries };
    delete require.cache[require.resolve('../common.js')];
    const common = require('../common.js');

    global.window = {
      ImmerseTL_Common: common,
      ImmerseTL: {
        settings: Object.assign({}, common.DEFAULT_SETTINGS, {
          subtitleTheme: 'cinema',
          emotionDetection: true,
          useNativeTranslation: true,
          mangaSfxEnabled: true
        }),
        captionProcessor: { chunkCaptionText: (s) => s, isNewDialogueCue: () => true },
        captionSource: { lastRawCaptionHint: '[음악] [박수] [BOOM] [CRACK] [WHOOSH] [ZAP]' },
        translator: { highlightSafeText: (s) => s, getCachedTranslation: () => null }
      }
    };

    delete require.cache[require.resolve('../content/overlay.js')];
    const overlay = require('../content/overlay.js');

    overlay.create();
    overlay.updateCustomSubtitle('Watch out!', false, true, true);
    const textEl = overlay.currentTextElement;
    assert.strictEqual(textEl.classList.contains('emotion-shout'), true, 'emotion-shout should be attached');
    assert.strictEqual(textEl.classList.contains('theme-cinema'), true, 'theme-cinema should be attached');

    // Re-running applyThemeAndStyles must NOT wipe emotion-shout via className=
    classNameWrites = 0;
    global.window.ImmerseTL.settings.fontSize = 32;
    overlay.applyThemeAndStyles(false, false);
    assert.strictEqual(classNameWrites, 0, 'applyThemeAndStyles must use classList, never className=');
    assert.strictEqual(textEl.classList.contains('emotion-shout'), true, 'emotion-shout must survive style slider update');

    // Reusing existing overlay via create() then switching theme must scrub old theme-cinema
    overlay.create();
    global.window.ImmerseTL.settings.subtitleTheme = 'sakura';
    overlay.applyThemeAndStyles(false, false);
    assert.strictEqual(textEl.classList.contains('theme-cinema'), false, 'old theme-cinema must be removed');
    assert.strictEqual(textEl.classList.contains('theme-sakura'), true, 'new theme-sakura must be applied');

    // BUG 11: KR [음악]/[박수] ignored & active Manga SFX capped at 3
    const sfxLayer = byId.get('itl-manga-sfx-layer');
    assert.ok(sfxLayer, 'manga SFX layer created');
    const sfxTexts = sfxLayer.children.map(c => c.textContent);
    assert.ok(!sfxTexts.includes('음악'), 'Korean [음악] must be ignored');
    assert.ok(!sfxTexts.includes('박수'), 'Korean [박수] must be ignored');
    assert.ok(sfxLayer.children.length <= 3, `active SFX elements must be capped at 3, got ${sfxLayer.children.length}`);

    overlay.softHide();
    assert.strictEqual(sfxLayer.innerHTML, '', 'softHide must clear lingering manga SFX');
  });

  await t.test('BUG 6: background.js puts mirror on cooldown when Google returns HTTP 200 HTML CAPTCHA', async () => {
    const originalFetch = global.fetch;
    try {
      delete require.cache[require.resolve('../background.js')];
      const bg = require('../background.js');
      bg.resetMirrorCooldowns();

      let callCount = 0;
      global.fetch = async (url) => {
        callCount++;
        if (url.includes('translate.googleapis.com')) {
          return {
            ok: true,
            status: 200,
            headers: { get: (k) => k.toLowerCase() === 'content-type' ? 'text/html; charset=utf-8' : '' },
            json: async () => { throw new SyntaxError('Unexpected token <'); }
          };
        }
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => [['Hello', 'ko']]
        };
      };

      const res = await bg.fetchWithMirrorFallback('안녕하세요', 'en', false, 'ko');
      assert.strictEqual(res.success, true);
      assert.strictEqual(res.mirror, 'clients5-dict');

      // googleapis-gtx must now be on cooldown (sorted last), so next call skips it
      const candidates = bg.getOrderedMirrorCandidates(false);
      assert.ok(!candidates.some(c => c.id === 'googleapis-gtx'), 'HTML CAPTCHA mirror must be in cooldown');
      bg.resetMirrorCooldowns();
    } finally {
      global.fetch = originalFetch;
    }
  });

  await t.test('BUG 9: ambient-glow.js picks active Shorts playing video over paused prefetched video', () => {
    const pausedPrefetch = { paused: true, ended: false, readyState: 4, videoWidth: 720, videoHeight: 1280 };
    const activeShort = { paused: false, ended: false, readyState: 4, videoWidth: 720, videoHeight: 1280 };
    let drawnVideo = null;

    global.document = {
      hidden: false,
      querySelector(sel) {
        if (sel === 'ytd-reel-video-renderer[is-active] video') return activeShort;
        if (sel === 'video') return pausedPrefetch;
        return null;
      },
      querySelectorAll: () => [pausedPrefetch, activeShort],
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({
          drawImage(v) { drawnVideo = v; },
          getImageData: () => ({ data: new Uint8ClampedArray([220, 60, 80, 255]) })
        })
      })
    };

    const overlayEl = {
      style: { setProperty() {}, removeProperty() {} },
      classList: { add() {}, remove() {} }
    };

    global.window = {
      ImmerseTL: {
        settings: { ambientGlowEnabled: true, isSubtitleOverlayEnabled: true },
        overlay: { element: overlayEl }
      }
    };

    delete require.cache[require.resolve('../content/ambient-glow.js')];
    const ag = require('../content/ambient-glow.js');
    const rgb = ag.sampleOnce();
    assert.strictEqual(drawnVideo, activeShort, 'must sample active Shorts video instead of first paused video');
    assert.ok(rgb && rgb.includes(','), 'must compute vibrant RGB');
    ag.cleanup();
  });

  await t.test('BUG 3 & 10 & customGlossary: settings.js unpins active channel immediately, clears cache on customGlossary, queues track bridge, and resets all 8 drag coords', () => {
    let cacheCleared = 0;
    let retranslated = 0;
    let savedStorage = null;
    const dispatched = [];
    let scriptEl = null;

    global.CustomEvent = function (name, opts) { this.type = name; this.detail = opts && opts.detail; };
    global.chrome = {
      runtime: { id: 'test-id', getURL: (p) => `chrome-extension://test/${p}`, onMessage: { addListener() {} } },
      storage: { local: { set(obj) { savedStorage = obj; }, get() {} }, onChanged: { addListener() {} } }
    };
    global.document = {
      fullscreenElement: null,
      documentElement: { appendChild(el) { scriptEl = el; } },
      createElement: () => ({ remove() {} }),
      querySelector(sel) {
        if (sel.includes('ytd-channel-name')) return { getAttribute: () => '/@wuwa_ch', textContent: 'WuWa CH' };
        return null;
      },
      querySelectorAll: () => [],
      getElementById: () => null
    };

    const glossaries = require('../data/glossaries.js');
    global.window = { ImmerseTL_Glossaries: glossaries };
    delete require.cache[require.resolve('../common.js')];
    const common = require('../common.js');

    global.window = {
      ImmerseTL_Common: common,
      ImmerseTL: {
        translator: { clearCache() { cacheCleared++; }, resetContext() {} },
        translationTrigger: { invalidateCurrentRequest() {} },
        cueStabilizer: { retranslateCurrentCue() { retranslated++; }, currentText: '안녕' },
        overlay: { applyThemeAndStyles() {}, updateVisibility() {}, setRateLimitBanner() {} }
      },
      dispatchEvent(ev) { if (ev && ev.type === 'itl-set-yt-track') dispatched.push(ev.detail); }
    };

    delete require.cache[require.resolve('../content/channel-profile.js')];
    require('../content/channel-profile.js');
    delete require.cache[require.resolve('../content/settings.js')];
    require('../content/settings.js');

    const ITL = global.window.ImmerseTL;

    // 1. Track bridge loading queue: 2 rapid dispatches before onload should coalesce latest detail
    ITL.applySettingsPatch({ useNativeTranslation: true, targetLang: 'en' });
    ITL.applySettingsPatch({ useNativeTranslation: true, targetLang: 'id' });
    assert.strictEqual(dispatched.length, 0, 'must wait until bridge onload');
    assert.ok(scriptEl && typeof scriptEl.onload === 'function');
    scriptEl.onload();
    assert.strictEqual(dispatched.length, 1, 'coalesced detail dispatched on onload');
    assert.strictEqual(dispatched[0].targetLang, 'id', 'latest targetLang wins instead of being dropped');

    // 2. customGlossary patch must clear cache & trigger retranslate
    const prevCache = cacheCleared;
    const prevRetrans = retranslated;
    ITL.applySettingsPatch({ customGlossary: [{ source: '명조', target: 'Wuthering Waves' }] });
    assert.strictEqual(cacheCleared, prevCache + 1, 'customGlossary change must clear translator cache');
    assert.strictEqual(retranslated, prevRetrans + 1, 'customGlossary change must retranslate active cue');

    // 3. Unpinning currently active channel must immediately restore lastGlobalProfile
    ITL.settings.subtitleTheme = 'cinema';
    ITL.settings.channelProfiles = { '@wuwa_ch': { name: 'WuWa CH', settings: { subtitleTheme: 'wuwa' } } };
    ITL.channelProfile.syncForCurrentChannel();
    assert.strictEqual(ITL.settings.subtitleTheme, 'wuwa', 'pinned channel applied');
    assert.ok(ITL.settings.lastGlobalProfile, 'global profile snapshotted');

    ITL.applySettingsPatch({ channelProfiles: {} });
    assert.strictEqual(ITL.settings.subtitleTheme, 'cinema', 'unpinning current channel must restore global theme immediately');
    assert.strictEqual(ITL.settings.lastGlobalProfile, null, 'lastGlobalProfile cleared after restore');

    // 4. resetPositions shortcut must reset all 8 drag coords
    ITL.settings.fullscreenDragX = 40;
    ITL.settings.shortsDragY = -25;
    ITL.shortcuts.resetPositions();
    assert.strictEqual(ITL.settings.fullscreenDragX, 0);
    assert.strictEqual(ITL.settings.shortsDragY, 0);
    assert.strictEqual(savedStorage.fullscreenDragX, 0);
    assert.strictEqual(savedStorage.shortsDragY, 0);
  });

  await t.test('BUG 12: popup-presets.js refreshes custom glass dropdown on Rename & Delete preset', () => {
    let refreshCount = 0;
    const listeners = {};
    const makeBtn = () => ({
      style: {},
      addEventListener(ev, fn) { listeners[ev] = fn; }
    });
    const renameListeners = {};
    const deleteListeners = {};
    const renameBtn = { style: {}, addEventListener(ev, fn) { renameListeners[ev] = fn; } };
    const deleteBtn = { style: {}, addEventListener(ev, fn) { deleteListeners[ev] = fn; } };
    const dropdown = { value: 'custom_1', addEventListener() {} };
    const myGroup = { innerHTML: '', children: [], appendChild(el) { this.children.push(el); } };

    global.document = { createElement: () => ({ value: '', textContent: '' }) };
    global.chrome = { storage: { local: { set(_o, cb) { if (cb) cb(); } } } };
    global.window = {};

    delete require.cache[require.resolve('../popup/popup-presets.js')];
    const { initPresets } = require('../popup/popup-presets.js');

    const ctl = initPresets({
      PRESETS: {},
      PRESET_ICONS: ['⭐'],
      tr: (k) => k,
      showToast() {},
      showCustomModal(opts, cb) { cb(opts.type === 'prompt' ? 'Renamed Style' : true); },
      notifyActiveTab() {},
      refreshCustomSelects: () => { refreshCount++; },
      elements: {
        presetDropdown: dropdown,
        myPresetsGroup: myGroup,
        renamePresetBtn: renameBtn,
        deletePresetBtn: deleteBtn,
        savePresetBtn: makeBtn()
      }
    });

    ctl.setCustomPresets({ custom_1: { key: 'custom_1', name: 'Old Style', icon: '⭐', settings: {} } });
    const afterSet = refreshCount;
    assert.ok(afterSet >= 1, 'populateCustomPresetsUI refreshes custom selects');

    renameListeners.click();
    assert.ok(refreshCount > afterSet, 'renaming preset refreshes custom glass dropdown');

    const afterRename = refreshCount;
    deleteListeners.click();
    assert.ok(refreshCount > afterRename, 'deleting preset refreshes custom glass dropdown');
  });

  await t.test('BUG 15 & EXTRA: theme-renderer WuWa/SciFi speaker badge + Fast-mode live hide-grace + fullscreen history reparenting', () => {
    global.window = {
      ImmerseTL: { settings: { speakerColorEnabled: true } },
      ImmerseTL_Common: { getSpeakerColor: () => '#ffd166' }
    };
    delete require.cache[require.resolve('../content/theme-renderer.js')];
    const tr = require('../content/theme-renderer.js');

    const wuwaHtml = tr.renderFinalSubtitle('<div class="yt-single-translation">Rover: Let us go!</div>', 'Rover: Let us go!', 'wuwa');
    assert.ok(wuwaHtml.includes('itl-wuwa-speaker'), 'WuWa theme renders speaker badge');
    assert.ok(wuwaHtml.includes('#ffd166'), 'WuWa theme applies speaker color');
    assert.ok(wuwaHtml.includes('itl-wuwa-fade-left'), 'WuWa SVG gradient uses scoped itl- ID');

    const scifiHtml = tr.renderFinalSubtitle('<div class="yt-single-translation">Chixia: Ready!</div>', 'Chixia: Ready!', 'scifiTerminal');
    assert.ok(scifiHtml.includes('itl-scifi-speaker'), 'Sci-Fi Terminal renders speaker badge');
    assert.ok(scifiHtml.includes('#ffd166'), 'Sci-Fi Terminal applies speaker color');

    // Fast-mode live stream still reports isLiveStream() === true so caption-source keeps 1100ms live hide-grace
    global.document = {
      querySelector: (sel) => {
        if (sel === '#movie_player') return { classList: { contains: (c) => c === 'ytp-live' }, querySelector: () => null };
        return sel.includes('ytp-live') ? {} : null;
      }
    };
    global.window.ImmerseTL = { settings: { translationQuality: 'fast' } };
    delete require.cache[require.resolve('../content/cue-stabilizer.js')];
    const cs = require('../content/cue-stabilizer.js');
    assert.strictEqual(cs.isLiveAntiBurstActive(), false, 'Fast mode disables anti-burst throttling');
    assert.strictEqual(cs.isLiveStream(), true, 'Fast mode still reports live stream for smooth 1100ms hide-grace');

    // content.js always reparents History panel into fullscreenElement regardless of isFreeFloating
    const contentSrc = fs.readFileSync(path.join(__dirname, '..', 'content', 'content.js'), 'utf8');
    const fsBlock = contentSrc.slice(contentSrc.indexOf("addEventListener('fullscreenchange'"), contentSrc.indexOf('function isEditableTarget'));
    assert.ok(!fsBlock.includes('if (!isFree) return;'), 'fullscreenchange must NOT bail early when isFreeFloating is false');
    assert.ok(fsBlock.includes('document.fullscreenElement.appendChild(history)'), 'History must reparent into fullscreenElement');
  });

  await t.test('RE-AUDIT: validateSettings preserves Shorts keys, history stays in fullscreen & single click, translator isolates Shorts Dual, theme speaker contrast, and zh-Hans/Hant track bridge', () => {
    const glossaries = require('../data/glossaries.js');
    global.window = { ImmerseTL_Glossaries: glossaries };
    delete require.cache[require.resolve('../common.js')];
    const common = require('../common.js');

    // 1. validateSettings & Backup round-trip preserve all 5 Shorts settings
    const validated = common.validateSettings({
      shortsFontSize: 22,
      shortsTranslateMode: 'dual',
      isShortsPositionLocked: true,
      shortsDragX: 15,
      shortsDragY: -30
    });
    assert.strictEqual(validated.shortsFontSize, 22);
    assert.strictEqual(validated.shortsTranslateMode, 'dual');
    assert.strictEqual(validated.isShortsPositionLocked, true);
    assert.strictEqual(validated.shortsDragX, 15);
    assert.strictEqual(validated.shortsDragY, -30);

    const parsedBackup = common.parseBackupPayload(JSON.stringify(common.buildBackupPayload(validated)));
    assert.strictEqual(parsedBackup.ok, true);
    assert.strictEqual(parsedBackup.data.shortsFontSize, 22);
    assert.strictEqual(parsedBackup.data.shortsTranslateMode, 'dual');
    assert.strictEqual(parsedBackup.data.isShortsPositionLocked, true);
    assert.strictEqual(parsedBackup.data.shortsDragX, 15);
    assert.strictEqual(parsedBackup.data.shortsDragY, -30);

    // 2. history.js stays inside fullscreenElement when isFreeFloating === true & binds click once & clears delay queue on seek
    const fsChildren = [];
    const bodyChildren = [];
    const fsEl = {
      isConnected: true,
      appendChild(c) { c.parentElement = fsEl; fsChildren.push(c); return c; },
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 1920, bottom: 1080, width: 1920, height: 1080 })
    };
    const bodyEl = {
      isConnected: true,
      appendChild(c) { c.parentElement = bodyEl; bodyChildren.push(c); return c; }
    };
    let delayCleared = 0;
    const makeDomEl = (tag) => {
      const listeners = {};
      const el = {
        tagName: String(tag || 'div').toUpperCase(),
        style: { setProperty() {} },
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        dataset: {},
        children: [],
        innerHTML: '',
        isConnected: true,
        appendChild(c) { c.parentElement = el; el.children.push(c); return c; },
        addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
        querySelector: () => null,
        querySelectorAll: () => [],
        getBoundingClientRect: () => ({ left: 10, top: 10, right: 330, bottom: 200, width: 320, height: 190 }),
        _listeners: listeners
      };
      return el;
    };
    const videoEl = { currentTime: 50, duration: 300, paused: false, ended: false };
    global.document = {
      fullscreenElement: fsEl,
      body: bodyEl,
      createElement: makeDomEl,
      getElementById: () => null,
      querySelector: (sel) => (sel.includes('video') ? videoEl : null),
      querySelectorAll: (sel) => (sel === 'video' ? [videoEl] : [])
    };
    global.window = {
      innerWidth: 1920,
      innerHeight: 1080,
      ImmerseTL: {
        settings: { showHistory: true, isFreeFloating: true },
        captionSource: { clearDelayQueue() { delayCleared++; } }
      }
    };
    delete require.cache[require.resolve('../content/history.js')];
    const historyMod = require('../content/history.js');
    historyMod.ensureOverlay();
    historyMod.update('Hello fullscreen', { translation: 'Halo fullscreen' }, 12);
    assert.strictEqual(historyMod.overlay.parentElement, fsEl, 'History overlay must stay inside fullscreenElement even when isFreeFloating is true');
    assert.strictEqual(bodyChildren.length, 0, 'History overlay must NOT escape to document.body during fullscreen');
    assert.strictEqual(historyMod.content.onclick, undefined, 'History content must NOT double-bind onclick when addEventListener exists');
    assert.strictEqual((historyMod.content._listeners.click || []).length, 1, 'History content must register exactly 1 click listener');

    historyMod.seekToVideoTime(25);
    assert.strictEqual(delayCleared, 1, 'seekToVideoTime must clear pending caption delay queue');

    // 3. translator.js isolates shortsTranslateMode: 'dual' from /watch & disables Dual when useNativeTranslation is true
    const origLocation = global.location;
    try {
      global.location = { pathname: '/watch' };
      global.window = {
        ImmerseTL: {
          settings: {
            translateMode: 'default',
            shortsTranslateMode: 'dual',
            dualTopTrack: 'auto',
            useNativeTranslation: false,
            translationQuality: 'balanced'
          }
        }
      };
      delete require.cache[require.resolve('../content/translator.js')];
      const translator = require('../content/translator.js');
      const biOnWatch = translator.splitBilingualCue('すごいね 这个问题怎么解决啊', 'en');
      assert.ok(Array.isArray(biOnWatch) && biOnWatch.length >= 2, 'shortsTranslateMode=dual must NOT disable bilingual split on /watch');

      global.window.ImmerseTL.settings.translateMode = 'dual';
      global.window.ImmerseTL.settings.useNativeTranslation = true;
      const biInNative = translator.splitBilingualCue('すごいね 这个问题怎么解决啊', 'en');
      assert.ok(Array.isArray(biInNative) && biInNative.length >= 2, 'useNativeTranslation=true must NOT trigger Dual Romaji restriction');
    } finally {
      global.location = origLocation;
    }

    // 4. theme-renderer.js uses light text on dark Medieval nameplate & dark text on white Metaphor nameplate
    const seenArgs = [];
    global.window = {
      ImmerseTL: { settings: { speakerColorEnabled: true } },
      ImmerseTL_Common: {
        getSpeakerColor: (name, isLight) => {
          seenArgs.push({ name, isLight });
          return isLight ? '#1e40af' : '#7efcf0';
        }
      }
    };
    delete require.cache[require.resolve('../content/theme-renderer.js')];
    const themeRenderer = require('../content/theme-renderer.js');
    const medHtml = themeRenderer.renderFinalSubtitle('<div class="yt-single-translation">Knight: Charge!</div>', 'Knight: Charge!', 'medieval');
    const metHtml = themeRenderer.renderFinalSubtitle('<div class="yt-single-translation">Strohl: Watch out!</div>', 'Strohl: Watch out!', 'metaphor');
    assert.ok(medHtml.includes('#7efcf0'), 'Medieval dark speaker nameplate must use dark-bg light speaker palette');
    assert.ok(metHtml.includes('#1e40af'), 'Metaphor white speaker nameplate must use light-bg dark speaker palette');

    // 5. yt-track-bridge.js allows zh-Hant -> zh-CN (zh-Hans) auto-translate & preserves vssId
    const setCalls = [];
    const listeners = {};
    const mockPlayer = {
      getOption(mod, key) {
        if (key === 'track') return { languageCode: 'zh-Hant', vssId: '.zh-Hant' };
        if (key === 'tracklist') return [
          { languageCode: 'zh-Hant', vssId: 'a.zh-Hant', kind: 'asr', isTranslatable: true },
          { languageCode: 'zh-Hant', vssId: '.zh-Hant', isTranslatable: true }
        ];
        if (key === 'translationLanguages') return [{ languageCode: 'zh-Hans' }, { languageCode: 'en' }];
        return null;
      },
      setOption(_mod, _key, val) { setCalls.push(val); }
    };
    global.location = { pathname: '/watch' };
    global.document = { querySelector: (s) => (s === '#movie_player' ? mockPlayer : null) };
    global.window = {
      addEventListener(ev, fn) { listeners[ev] = fn; }
    };
    delete require.cache[require.resolve('../content/yt-track-bridge.js')];
    require('../content/yt-track-bridge.js');
    listeners['itl-set-yt-track']({ detail: { mode: 'translate', targetLang: 'zh-CN' } });
    assert.strictEqual(setCalls.length, 1, 'zh-Hant -> zh-CN (zh-Hans) must trigger setOption');
    assert.strictEqual(setCalls[0].vssId, '.zh-Hant', 'baseTrack must preserve exact vssId manual track over ASR');
    assert.strictEqual(setCalls[0].translationLanguage.languageCode, 'zh-Hans');
  });

  await t.test('ROUND 3: Channel mute cleanup/unmute/ambientGlow, Shorts DOM priority, drag handle capture & cancel rollback, legacy typewriter unlock, and single-probe rate-limit', async () => {
    const origLocation = global.location;
    const origFetch = global.fetch;
    try {
      // 1. channel-profile.js: Shorts prioritizes active reel over stale /watch DOM + cleanup resets isChannelMuted + mute/unmute hooks
      global.location = { pathname: '/shorts/abc123' };
      const watchAnchor = { getAttribute: () => '/@old_watch_ch', textContent: 'Old Watch Channel' };
      const shortsAnchor = { getAttribute: () => '/@active_shorts_ch', textContent: 'Active Shorts Channel' };
      const watchTitle = { textContent: 'Old Genshin Impact Video' };
      const shortsTitle = { textContent: 'Wuthering Waves Cartethyia Short' };
      global.document = {
        title: 'YouTube',
        querySelector(sel) {
          if (sel.includes('ytd-reel-video-renderer[is-active] a[href^="/@"]')) return shortsAnchor;
          if (sel.includes('ytd-reel-video-renderer[is-active] h2')) return shortsTitle;
          if (sel.includes('ytd-watch-metadata') && sel.includes('a')) return watchAnchor;
          if (sel.includes('ytd-watch-metadata h1')) return watchTitle;
          return null;
        },
        querySelectorAll: () => []
      };
      const glossaries = require('../data/glossaries.js');
      global.window = { ImmerseTL_Glossaries: glossaries };
      delete require.cache[require.resolve('../common.js')];
      const common = require('../common.js');

      let delayCleared = 0;
      let ambientSynced = 0;
      let captionSynced = 0;
      global.window = {
        ImmerseTL_Common: common,
        ImmerseTL: {
          settings: Object.assign({}, common.DEFAULT_SETTINGS, { disabledChannels: ['@active_shorts_ch'], ambientGlowEnabled: true }),
          captionSource: { clearDelayQueue() { delayCleared++; }, checkObserver() {}, syncCurrentCaption() { captionSynced++; } },
          translationTrigger: { cancelPendingTranslation() {} },
          cueStabilizer: { cleanup() {} },
          overlay: { updateVisibility() {} },
          ambientGlow: { syncState() { ambientSynced++; } }
        }
      };

      delete require.cache[require.resolve('../content/channel-profile.js')];
      const cp = require('../content/channel-profile.js');
      const info = cp.extractChannelInfo();
      assert.strictEqual(info.key, '@active_shorts_ch', 'Shorts must prioritize active reel channel over stale /watch DOM');
      const meta = cp.extractVideoMetadataText();
      assert.ok(meta.includes('Wuthering Waves') && !meta.includes('Genshin'), 'Shorts metadata must skip stale /watch title');

      cp.applyProfileForChannel(info);
      assert.strictEqual(global.window.ImmerseTL.isChannelMuted, true);
      assert.strictEqual(delayCleared, 1, 'Muting channel must clear delay queue');
      assert.strictEqual(ambientSynced, 1, 'Muting channel must sync ambient glow OFF');

      // Unmuting restores caption immediately
      global.window.ImmerseTL.settings.disabledChannels = [];
      cp.applyProfileForChannel(info);
      assert.strictEqual(global.window.ImmerseTL.isChannelMuted, false);
      assert.strictEqual(captionSynced, 1, 'Unmuting channel must re-sync current caption immediately');

      // cleanup() must reset isChannelMuted so navigating to homepage never stays muted
      global.window.ImmerseTL.isChannelMuted = true;
      cp.cleanup();
      assert.strictEqual(global.window.ImmerseTL.isChannelMuted, false, 'cleanup() must clear ITL.isChannelMuted');

      // 2. ambient-glow.js respects ITL.isChannelMuted
      global.window.ImmerseTL.isChannelMuted = true;
      global.window.ImmerseTL.settings.ambientGlowEnabled = true;
      global.window.ImmerseTL.settings.isSubtitleOverlayEnabled = true;
      delete require.cache[require.resolve('../content/ambient-glow.js')];
      const ag = require('../content/ambient-glow.js');
      assert.strictEqual(ag.sampleOnce(), null, 'ambient-glow must not sample when channel is muted');

      // 3. drag.js captures on handleElement & rolls back on pointercancel
      const dragHandlers = {};
      let capturedOn = '';
      const styleMap = new Map([['--drag-x', '10px'], ['--drag-y', '20px']]);
      const overlayEl = {
        classList: { contains: () => false },
        offsetWidth: 200,
        offsetHeight: 50,
        style: {
          transition: '',
          setProperty(k, v) { styleMap.set(k, v); },
          getPropertyValue(k) { return styleMap.get(k) || ''; }
        },
        getBoundingClientRect: () => ({ left: 100, top: 100, width: 200, height: 50 }),
        setPointerCapture() { capturedOn = 'handle'; },
        releasePointerCapture() {},
        addEventListener(ev, fn) { dragHandlers[ev] = fn; }
      };
      global.window = {
        innerWidth: 1280,
        innerHeight: 720,
        getComputedStyle: () => ({ getPropertyValue: (k) => styleMap.get(k) || '' }),
        ImmerseTL: { settings: { isFreeFloating: true } }
      };
      delete require.cache[require.resolve('../content/drag.js')];
      const dragMod = require('../content/drag.js');
      dragMod.makeDraggable(overlayEl, overlayEl, 'dragX', 'dragY');
      const innerSpan = { tagName: 'SPAN', setPointerCapture() { capturedOn = 'span'; } };
      dragHandlers.pointerdown({ button: 0, pointerId: 1, clientX: 150, clientY: 120, target: innerSpan });
      assert.strictEqual(capturedOn, 'handle', 'Pointer capture must attach to stable handleElement, not replaceable inner span');
      dragHandlers.pointermove({ pointerId: 1, clientX: 210, clientY: 160 });
      assert.notStrictEqual(styleMap.get('--drag-x'), '10px');
      dragHandlers.pointercancel({ pointerId: 1, target: innerSpan });
      assert.strictEqual(styleMap.get('--drag-x'), '10px', 'pointercancel must roll back --drag-x to initialX');
      assert.strictEqual(styleMap.get('--drag-y'), '20px', 'pointercancel must roll back --drag-y to initialY');

      // 4. settings.js clears legacy typewriterEffect when animationLevel changes away from typewriter
      global.window = {
        ImmerseTL_Common: common,
        ImmerseTL: {
          overlay: { applyThemeAndStyles() {}, updateVisibility() {} }
        }
      };
      delete require.cache[require.resolve('../content/settings.js')];
      const settingsMod = require('../content/settings.js');
      global.window.ImmerseTL.settings.typewriterEffect = true;
      global.window.ImmerseTL.settings.animationLevel = 'full';
      settingsMod.applySettingsPatch({ animationLevel: 'off' });
      assert.strictEqual(global.window.ImmerseTL.settings.typewriterEffect, false, 'Switching animationLevel away from typewriter must unlock legacy typewriterEffect');

      // 5. background.js probes only 1 mirror when all 3 are already in cooldown
      delete require.cache[require.resolve('../background.js')];
      const bg = require('../background.js');
      bg.resetMirrorCooldowns();
      const now = Date.now();
      bg.markMirrorCooldown('googleapis-gtx', now);
      bg.markMirrorCooldown('clients5-dict', now + 1000);
      bg.markMirrorCooldown('google-gtx', now + 2000);
      let fetchCalls = 0;
      global.fetch = async () => {
        fetchCalls++;
        return { ok: false, status: 429, headers: { get: () => '' } };
      };
      const rlRes = await bg.fetchWithMirrorFallback('test', 'en', false, 'ja');
      assert.strictEqual(rlRes.success, false);
      assert.strictEqual(rlRes.rateLimited, true);
      assert.strictEqual(fetchCalls, 1, 'When all 3 mirrors are cooling down, must probe only 1 mirror instead of hammering all 3');
      bg.resetMirrorCooldowns();

      // 6. popup-presets.js: built-in preset clears textGradient & share-code preset hydrates default style values
      let lastApplied = null;
      let importHandler = null;
      global.chrome = { storage: { local: { set(_o, cb) { if (cb) cb(); } } } };
      global.document = { createElement: () => ({ value: '', textContent: '' }) };
      global.window = {};
      delete require.cache[require.resolve('../popup/popup-presets.js')];
      const { initPresets } = require('../popup/popup-presets.js');
      const shareCode = common.encodeShareCode('preset', { name: 'Minimal Share', icon: '⚡', settings: { subtitleTheme: 'neon' } });
      const pCtl = initPresets({
        commonApi: common,
        PRESETS: common.PRESETS,
        PRESET_ICONS: ['⭐'],
        tr: (k) => k,
        showToast() {},
        showCustomModal(_opts, cb) { cb(shareCode); },
        notifyActiveTab() {},
        applySettingsToUI(s) { lastApplied = s; },
        elements: {
          presetDropdown: { value: 'cinema', addEventListener() {} },
          myPresetsGroup: { innerHTML: '', appendChild() {} },
          importShareCodeBtn: { addEventListener(_ev, fn) { importHandler = fn; } }
        }
      });
      pCtl.applyPreset('cinema');
      assert.strictEqual(lastApplied.textGradient, 'none', 'Built-in preset must explicitly reset textGradient to none');
      importHandler();
      assert.strictEqual(lastApplied.subtitleTheme, 'neon');
      assert.strictEqual(typeof lastApplied.bgOpacity, 'number', 'Imported share-code preset must hydrate bgOpacity from defaults');
      assert.strictEqual(typeof lastApplied.bgBlur, 'number', 'Imported share-code preset must hydrate bgBlur from defaults');
    } finally {
      global.location = origLocation;
      global.fetch = origFetch;
    }
  });
});
