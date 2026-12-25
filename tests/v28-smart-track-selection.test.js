'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const trackHygiene = require('../src/captions/track-hygiene.js');
const common = require('../common.js');

const ROOT = path.resolve(__dirname, '..');

test('1. WuWa Case (ja ASR + en ASR, YT defaults to en ASR): selects ja ASR in Normal & Dual, onlyAutoEn=false, Dual Romaji renders', () => {
  const jaAsr = { languageCode: 'ja', kind: 'asr', vssId: 'a.ja', baseUrl: 'https://www.youtube.com/api/timedtext?v=wuwa1&lang=ja&kind=asr' };
  const enAsr = { languageCode: 'en', kind: 'asr', vssId: 'a.en', baseUrl: 'https://www.youtube.com/api/timedtext?v=wuwa1&lang=en&kind=asr' };
  const tracks = [enAsr, jaAsr];

  const normalRes = trackHygiene.resolveSmartTrack({
    captionTracks: tracks,
    activeTrack: enAsr,
    targetLang: 'en',
    displayMode: 'default',
    dualRefMode: 'auto',
    defaultAudioLanguage: 'ja'
  });
  assert.equal(normalRes.desiredTrack.languageCode, 'ja');
  assert.equal(normalRes.shouldSwitchPlayerTrack, true);
  assert.equal(normalRes.onlyAutoEn, false);
  assert.equal(normalRes.hasJaTrack, true);
  assert.equal(normalRes.romajiAvailable, true);

  const dualRes = trackHygiene.resolveSmartTrack({
    captionTracks: tracks,
    activeTrack: enAsr,
    targetLang: 'en',
    displayMode: 'dual',
    dualRefMode: 'romaji',
    defaultAudioLanguage: 'ja'
  });
  assert.equal(dualRes.desiredTrack.languageCode, 'ja');
  assert.equal(dualRes.shouldSwitchPlayerTrack, true);
  assert.equal(dualRes.onlyAutoEn, false);
  assert.equal(dualRes.romajiAvailable, true);

  const mismatch = trackHygiene.detectAsrLanguageMismatch({
    activeTrack: enAsr,
    defaultAudioLanguage: 'ja',
    captionTracks: tracks
  });
  assert.equal(mismatch.mismatch, false);
  assert.equal(mismatch.onlyAutoEn, false);
  assert.equal(mismatch.hasJaTrack, true);

  const dualRef = common.resolveDualReferenceTrack({
    rawText: '漂泊者、準備はいいか',
    translation: 'Rover, are you ready?',
    romaji: 'Hyouhakusha, junbi wa ii ka',
    dualTopTrack: 'romaji'
  });
  assert.equal(dualRef.kind, 'romaji');
  assert.equal(dualRef.text, 'Hyouhakusha, junbi wa ii ka');
});

test('2. Official Subs Video (ja + en manual): Normal keeps en manual, Dual switches to ja & stores restore, Normal restores en manual', () => {
  const jaMan = { languageCode: 'ja', vssId: '.ja' };
  const enMan = { languageCode: 'en', vssId: '.en' };
  const tracks = [jaMan, enMan];

  const normalStart = trackHygiene.resolveSmartTrack({
    captionTracks: tracks,
    activeTrack: enMan,
    targetLang: 'en',
    displayMode: 'default',
    dualRefMode: 'romaji'
  });
  assert.equal(normalStart.desiredTrack.languageCode, 'en');
  assert.equal(normalStart.shouldSwitchPlayerTrack, false);
  assert.equal(normalStart.nextAutoSwitchedFromTrack, null);
  assert.equal(normalStart.onlyAutoEn, false);
  assert.equal(normalStart.romajiAvailable, true);

  const dualSwitch = trackHygiene.resolveSmartTrack({
    captionTracks: tracks,
    activeTrack: enMan,
    targetLang: 'en',
    displayMode: 'dual',
    dualRefMode: 'romaji',
    autoSwitchedFromTrack: normalStart.nextAutoSwitchedFromTrack
  });
  assert.equal(dualSwitch.desiredTrack.languageCode, 'ja');
  assert.equal(dualSwitch.shouldSwitchPlayerTrack, true);
  assert.equal(dualSwitch.nextAutoSwitchedFromTrack.languageCode, 'en');

  const backToNormal = trackHygiene.resolveSmartTrack({
    captionTracks: tracks,
    activeTrack: jaMan,
    targetLang: 'en',
    displayMode: 'default',
    dualRefMode: 'romaji',
    autoSwitchedFromTrack: dualSwitch.nextAutoSwitchedFromTrack
  });
  assert.equal(backToNormal.desiredTrack.languageCode, 'en');
  assert.equal(backToNormal.shouldSwitchPlayerTrack, true);
  assert.equal(backToNormal.nextAutoSwitchedFromTrack, null);
});

test('3. Pure English Video (only en ASR, 0 ja): onlyAutoEn=true, romajiAvailable=false, Dual Mode avoids duplicate English lines', () => {
  const enAsr = { languageCode: 'en', kind: 'asr', vssId: 'a.en' };
  const tracks = [enAsr];

  const dualPureEn = trackHygiene.resolveSmartTrack({
    captionTracks: tracks,
    activeTrack: enAsr,
    targetLang: 'en',
    displayMode: 'dual',
    dualRefMode: 'romaji',
    defaultAudioLanguage: 'en'
  });
  assert.equal(dualPureEn.desiredTrack.languageCode, 'en');
  assert.equal(dualPureEn.shouldSwitchPlayerTrack, false);
  assert.equal(dualPureEn.onlyAutoEn, true);
  assert.equal(dualPureEn.romajiAvailable, false);

  const dualRefSameEn = common.resolveDualReferenceTrack({
    rawText: 'Welcome back to the channel everyone',
    translation: 'Welcome back to the channel everyone',
    romaji: '',
    dualTopTrack: 'romaji'
  });
  assert.equal(dualRefSameEn, null, 'Pure English Dual mode must collapse to 1 clean line without duplicating English');

  const trueMismatch = trackHygiene.detectAsrLanguageMismatch({
    activeTrack: enAsr,
    defaultAudioLanguage: 'ja',
    captionTracks: tracks
  });
  assert.equal(trueMismatch.mismatch, true);
  assert.equal(trueMismatch.onlyAutoEn, true);
  assert.equal(trueMismatch.hasJaTrack, false);
});

test('4. Manual Override Guard: respects user CC menu choice until Display Mode changes or video navigates', () => {
  const jaAsr = { languageCode: 'ja', kind: 'asr', vssId: 'a.ja' };
  const enAsr = { languageCode: 'en', kind: 'asr', vssId: 'a.en' };
  const manualRes = trackHygiene.resolveSmartTrack({
    captionTracks: [enAsr, jaAsr],
    activeTrack: enAsr,
    targetLang: 'en',
    displayMode: 'dual',
    dualRefMode: 'romaji',
    userManualOverride: true
  });
  assert.equal(manualRes.desiredTrack.languageCode, 'en');
  assert.equal(manualRes.shouldSwitchPlayerTrack, false);

  const prevWindow = global.window;
  const prevDoc = global.document;
  const prevCustomEvent = global.CustomEvent;
  const prevSetInterval = global.setInterval;
  const prevDateNow = Date.now;
  try {
    let fakeNow = 200000;
    Date.now = () => fakeNow;
    let pollFn = null;
    const winListeners = {};
    const docListeners = {};
    const setOptionCalls = [];
    const switchedEvents = [];
    const fetchedUrls = [];
    let currentVideoId = 'vid_wuwa_1';
    let currentTrack = enAsr;
    const prTracks = [
      { languageCode: 'en', kind: 'asr', vssId: 'a.en', baseUrl: 'https://www.youtube.com/api/timedtext?v=vid_wuwa_1&lang=en&kind=asr' },
      { languageCode: 'ja', kind: 'asr', vssId: 'a.ja', baseUrl: 'https://www.youtube.com/api/timedtext?v=vid_wuwa_1&lang=ja&kind=asr' }
    ];

    const mockPlayer = {
      classList: { contains: () => false },
      getVideoData: () => ({ video_id: currentVideoId, isLive: false }),
      getPlayerResponse: () => ({
        captions: { playerCaptionsTracklistRenderer: { captionTracks: prTracks } },
        microformat: { playerMicroformatRenderer: { defaultAudioLanguage: 'ja' } }
      }),
      getOption: (mod, key) => {
        if (mod === 'captions' && key === 'track') return currentTrack;
        if (mod === 'captions' && key === 'tracklist') return [enAsr, jaAsr];
        return [];
      },
      setOption: (mod, key, val) => { setOptionCalls.push(val); currentTrack = val; },
      addEventListener: () => {}
    };

    global.setInterval = (fn) => { pollFn = fn; return { unref: () => {} }; };
    global.CustomEvent = class { constructor(type, opts) { this.type = type; this.detail = opts && opts.detail; } };
    global.document = {
      hidden: false,
      documentElement: { dataset: {} },
      querySelector: (sel) => (sel === '#movie_player' ? mockPlayer : null),
      addEventListener: (ev, cb) => { (docListeners[ev] = docListeners[ev] || []).push(cb); }
    };
    global.window = {
      ImmerseTL_TrackHygiene: trackHygiene,
      fetch: (url) => {
        fetchedUrls.push(url);
        return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('{"events":[{"tStartMs":1000,"dDurationMs":2000,"segs":[{"utf8":"こんにちは"}]}]}') });
      },
      addEventListener: (ev, cb) => { winListeners[ev] = cb; },
      dispatchEvent: (ev) => {
        if (ev && ev.type === 'itl-yt-track-switched') switchedEvents.push(ev.detail);
      }
    };

    delete require.cache[require.resolve('../content/yt-track-bridge.js')];
    require('../content/yt-track-bridge.js');

    // Initial smart sync in Normal mode switches en ASR -> ja ASR and fetches ja json3
    winListeners['itl-set-yt-track']({ detail: { type: 'SET_CAPTION_TRACK', mode: 'original', targetLang: 'en', displayMode: 'default', dualRefMode: 'auto' } });
    assert.equal(currentTrack.languageCode, 'ja');
    assert.ok(switchedEvents.length >= 1);
    assert.ok(fetchedUrls.some((u) => u.includes('lang=ja') && u.includes('fmt=json3')));

    // User manually opens YouTube CC menu and picks en ASR
    fakeNow += 3000;
    (docListeners.click || []).forEach((fn) => fn({ target: { closest: (sel) => sel.includes('.ytp-menuitem') ? {} : null } }));
    currentTrack = enAsr;
    pollFn();

    // Non-mode-change sync must respect user's manual pick (does NOT force back to ja)
    const callsBefore = setOptionCalls.length;
    winListeners['itl-set-yt-track']({ detail: { mode: 'original', targetLang: 'en', displayMode: 'default', dualRefMode: 'auto', userModeChange: false } });
    assert.equal(setOptionCalls.length, callsBefore, 'Must respect manual YouTube CC selection for same video');
    assert.equal(currentTrack.languageCode, 'en');

    // Changing Display Mode in Popup (userModeChange: true) clears manual override and switches to ja
    winListeners['itl-set-yt-track']({ detail: { mode: 'original', targetLang: 'en', displayMode: 'dual', dualRefMode: 'romaji', userModeChange: true } });
    assert.equal(currentTrack.languageCode, 'ja', 'Changing Display Mode in Popup must resume smart track selection');

    // Navigate to next video clears manual override too
    currentVideoId = 'vid_wuwa_2';
    currentTrack = enAsr;
    winListeners['yt-navigate-finish']();
    fakeNow += 3000;
    winListeners['itl-set-yt-track']({ detail: { mode: 'original', targetLang: 'en', displayMode: 'default', dualRefMode: 'auto' } });
    assert.equal(currentTrack.languageCode, 'ja');
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
    global.CustomEvent = prevCustomEvent;
    global.setInterval = prevSetInterval;
    Date.now = prevDateNow;
    delete require.cache[require.resolve('../content/yt-track-bridge.js')];
  }
});

test('5. Anti-Stale Epoch Guard: late translation response from old track/mode epoch is discarded by overlay', async () => {
  const prevWindow = global.window;
  const prevDoc = global.document;
  try {
    const makeNode = (tag) => {
      const node = {
        tagName: tag ? String(tag).toUpperCase() : '',
        style: { setProperty: () => {}, removeProperty: () => {} },
        classList: { add: () => {}, remove: () => {}, contains: () => false, [Symbol.iterator]: function* () {} },
        className: '',
        childNodes: [],
        _text: '',
        get textContent() {
          return this.childNodes.length ? this.childNodes.map((c) => c.textContent || c.nodeValue || '').join(' ') : this._text;
        },
        set textContent(v) {
          this.childNodes = [];
          this._text = String(v == null ? '' : v);
        },
        get innerHTML() { return this.textContent; },
        set innerHTML(v) { this.textContent = v; },
        setAttribute: () => {},
        querySelector: () => null,
        addEventListener: () => {},
        appendChild(child) {
          if (child && child._isFrag && Array.isArray(child.childNodes)) {
            this.childNodes.push(...child.childNodes);
          } else if (child) {
            this.childNodes.push(child);
          }
          return child;
        },
        replaceChildren(...items) {
          this.childNodes = [];
          for (const it of items) this.appendChild(it);
        },
        isConnected: true
      };
      return node;
    };
    const textEl = makeNode('div');
    const overlayEl = {
      id: 'yt-smart-translate-overlay',
      style: { setProperty: () => {}, display: 'flex' },
      classList: { add: () => {}, remove: () => {}, contains: () => false },
      isConnected: true,
      parentElement: null,
      children: [textEl],
      querySelector: (sel) => (sel === '.yt-smart-translate-text' ? textEl : null),
      appendChild: () => {},
      remove: () => {}
    };
    const container = {
      isConnected: true,
      appendChild: (el) => { el.parentElement = container; },
      querySelector: () => null,
      getBoundingClientRect: () => ({ width: 1280, height: 720, top: 0, bottom: 720 })
    };
    overlayEl.parentElement = container;

    const callbacks = [];
    global.document = {
      documentElement: { classList: { add: () => {}, remove: () => {} } },
      body: container,
      getElementById: (id) => (id === 'yt-smart-translate-overlay' ? overlayEl : null),
      querySelector: (sel) => (sel === '#movie_player' ? container : null),
      createElement: (tag) => makeNode(tag),
      createTextNode: (t) => ({ nodeType: 3, nodeValue: String(t == null ? '' : t), textContent: String(t == null ? '' : t) }),
      createDocumentFragment: () => ({ _isFrag: true, childNodes: [], appendChild(c) { this.childNodes.push(c); return c; } })
    };
    global.window = {
      ImmerseTL_Common: common,
      ImmerseTL: {
        settings: Object.assign({}, common.DEFAULT_SETTINGS, {
          isSubtitleOverlayEnabled: true,
          useNativeTranslation: false,
          translateMode: 'dual',
          dualTopTrack: 'romaji',
          targetLang: 'en',
          minHoldTime: '0'
        }),
        translator: {
          getCachedTranslation: () => null,
          highlightSafeText: (t) => String(t || '')
        },
        translationTrigger: {
          scheduleTranslation: (opts) => { callbacks.push(opts); },
          cancelPendingTranslation: () => {},
          invalidateCurrentRequest: () => {}
        },
        voiceSync: {
          cancelReveal: () => {},
          clearActiveStitch: () => {},
          createVoiceSyncPlan: () => null,
          createPostTranslationPagePlan: () => null
        }
      }
    };

    delete require.cache[require.resolve('../content/overlay.js')];
    const overlay = require('../content/overlay.js');

    // Old track (EN) schedules translation at epoch 0
    await overlay.updateCustomSubtitle('Stale English cue', true, true, false);
    assert.equal(callbacks.length, 1);
    const staleCallback = callbacks[0];

    // Track switches to JA -> bumpTrackEpoch() advances epoch to 1
    const nextEpoch = overlay.bumpTrackEpoch();
    assert.equal(nextEpoch, 1);

    // New track (JA) schedules & resolves with Dual Romaji + Translation
    await overlay.updateCustomSubtitle('漂泊者、準備はいいか', true, true, false);
    assert.equal(callbacks.length, 2);
    callbacks[1].onResult({ translation: 'Rover, are you ready?', romaji: 'Hyouhakusha, junbi wa ii ka' });
    assert.ok(String(textEl.innerHTML).includes('Rover, are you ready?'));
    assert.ok(String(textEl.innerHTML).includes('Hyouhakusha, junbi wa ii ka'));

    // Late stale response from old track (epoch 0) arrives -> MUST be discarded!
    staleCallback.onResult({ translation: 'OLD STALE ENGLISH OVERWRITE', romaji: '' });
    assert.ok(!String(textEl.innerHTML).includes('OLD STALE ENGLISH OVERWRITE'), 'Stale response from old track epoch must never overwrite active subtitle');
    assert.ok(String(textEl.innerHTML).includes('Rover, are you ready?'));
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
    delete require.cache[require.resolve('../content/overlay.js')];
  }
});

test('6. Popup banner honesty check: popup.js gates #asrMismatchBanner on !hasJaTrack and onlyAutoEn for EN', () => {
  const popupSrc = fs.readFileSync(path.join(ROOT, 'popup.js'), 'utf8');
  assert.ok(popupSrc.includes('m.hasJaTrack !== true'));
  assert.ok(popupSrc.includes('m.onlyAutoEn === true'));
  assert.ok(popupSrc.includes('refreshAsrMismatchBanner'));
});
