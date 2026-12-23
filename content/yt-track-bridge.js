// content/yt-track-bridge.js - MAIN-world bridge for 2-way YouTube CC track sync
(function () {
  if (window.__itlTrackBridgeLoaded) return;
  window.__itlTrackBridgeLoaded = true;
  function markBridgeLoaded() {
    try {
      if (typeof document !== 'undefined' && document.documentElement && document.documentElement.dataset) {
        document.documentElement.dataset.itlTrackBridge = '1';
      }
    } catch (e) {}
  }
  markBridgeLoaded();
  if (typeof document !== 'undefined' && !document.documentElement && typeof document.addEventListener === 'function') {
    document.addEventListener('DOMContentLoaded', markBridgeLoaded, { once: true });
  }

  function mapYouTubeLangCode(code) {
    if (!code) return '';
    var lc = String(code).trim();
    if (lc === 'zh-CN') return 'zh-Hans';
    if (lc === 'zh-TW') return 'zh-Hant';
    return lc;
  }

  function mapFromYouTubeLangCode(code) {
    if (!code) return '';
    var lc = String(code).trim();
    var lower = lc.toLowerCase();
    if (lower === 'zh-hans' || lower === 'zh-cn') return 'zh-CN';
    if (lower === 'zh-hant' || lower === 'zh-tw') return 'zh-TW';
    return lower.split('-')[0];
  }

  var retryTimerId = null;
  var manualOffConfirmTimer = null;
  var seekResyncTimer = null;
  var lastProgrammaticSyncTs = 0;
  var lastForceBounceTs = 0;
  var lastNavigateTs = 0;
  var lastSeekTs = 0;
  var lastSeekResyncTs = 0;
  var pendingSeekResyncLang = '';
  var isVideoSeeking = false;
  var activeSeekingVideo = null;
  var SEEK_GUARD_MS = 5000;
  var SEEK_RESYNC_THROTTLE_MS = 2500;
  var lastObservedTrackKey = null;
  var boundPlayerRef = null;
  var trackPollTimerId = null;
  var ytInstantLimitStreak = 0;
  var ytInstantCurrentlyLimited = false;
  var YT_INSTANT_EST_COOLDOWN_FIRST_MS = 3 * 60 * 1000;
  var YT_INSTANT_EST_COOLDOWN_REPEAT_MS = 5 * 60 * 1000;
  var desiredSyncMode = null;
  var desiredTargetLang = '';
  var desiredDisplayMode = 'default';
  var desiredDualRefMode = 'auto';
  var autoSwitchedFromTrack = null;
  var userManualTrackOverride = false;
  var pendingAdSyncDetail = null;
  var wasAdShowingInBridge = false;
  var awaitingPostNavBaseline = false;
  var wasMiniplayerActive = false;
  var lastObservedVideoId = '';
  var lastYtMenuInteractionTs = 0;
  var hasMenuInteractionTracker = false;
  var YT_MENU_INTERACTION_WINDOW_MS = 10000;
  var emptyTimedtextStreak = 0;
  var lastEmittedLimitDetail = null;
  var replayedEarlyLimit = false;
  var lastNavEventTs = 0;
  var lastTrackUntranslatable = false;
  var bridgeReadyReceived = false;
  var lastTrackLangKey = '';
  var lastTrackLangDetail = null;
  var lastAsrMismatchDetail = null;
  var fallbackFetchedTrackKey = '';
  var CJK_BRIDGE_RE = /[\u3040-\u309f\u30a0-\u30ff\uff66-\uff9f\u4e00-\u9faf\u3400-\u4dbf]/;

  var isGeckoBridge = typeof navigator !== 'undefined' && /Firefox\//i.test(navigator.userAgent || '');

  function dispatchBridgeEvent(name, detail) {
    try {
      var payload = detail === undefined
        ? undefined
        : ((isGeckoBridge && typeof detail !== 'string') ? JSON.stringify(detail) : detail);
      window.dispatchEvent(new CustomEvent(name, payload === undefined ? undefined : { detail: payload }));
    } catch (e) {}
  }

  function parseBridgeDetail(raw) {
    if (typeof raw === 'string') {
      try { return JSON.parse(raw); } catch (e) { return null; }
    }
    return (raw && typeof raw === 'object') ? raw : null;
  }

  function emitTrackLang(rawLang, player, forceReset) {
    var vid = getCurrentVideoId(player) || lastObservedVideoId || '';
    var mapped = forceReset ? '' : mapFromYouTubeLangCode(rawLang);
    var raw = forceReset ? '' : String(rawLang || '');
    var key = mapped + '|' + vid;
    if (key === lastTrackLangKey) return;
    lastTrackLangKey = key;
    lastTrackLangDetail = { lang: mapped, rawLang: raw, videoId: vid };
    if (!bridgeReadyReceived) return;
    dispatchBridgeEvent('itl-yt-track-lang', lastTrackLangDetail);
  }

  function emitTrackUntranslatable(untranslatable, player, lang) {
    var nextVal = Boolean(untranslatable);
    if (!nextVal && !lastTrackUntranslatable) return;
    lastTrackUntranslatable = nextVal;
    dispatchBridgeEvent('itl-yt-track-untranslatable', {
      untranslatable: nextVal,
      videoId: getCurrentVideoId(player) || lastObservedVideoId || '',
      lang: lang || ''
    });
  }

  function isTimedtextUrl(rawUrl) {
    try {
      var u = typeof rawUrl === 'string'
        ? rawUrl
        : (rawUrl && typeof rawUrl.url === 'string' ? rawUrl.url : String(rawUrl || ''));
      return Boolean(u && u.indexOf('/api/timedtext') !== -1);
    } catch (e) {
      return false;
    }
  }

  function isTimedtextAutoTranslateUrl(rawUrl) {
    try {
      var u = typeof rawUrl === 'string'
        ? rawUrl
        : (rawUrl && typeof rawUrl.url === 'string' ? rawUrl.url : String(rawUrl || ''));
      if (!u || u.indexOf('/api/timedtext') === -1) return false;
      return (u.indexOf('tlang=') !== -1 || u.indexOf('tlang%3D') !== -1);
    } catch (e) {
      return false;
    }
  }

  function isLiveTimedtextUrl(rawUrl) {
    try {
      var u = typeof rawUrl === 'string'
        ? rawUrl
        : (rawUrl && typeof rawUrl.url === 'string' ? rawUrl.url : String(rawUrl || ''));
      return Boolean(u && (u.indexOf('sq=') !== -1 || u.indexOf('live=') !== -1));
    } catch (e) {
      return false;
    }
  }

  function parseTimedtextMeta(rawUrl) {
    var meta = { lang: '', tlang: '', videoId: '', isAsr: false, isLive: false };
    try {
      var u = typeof rawUrl === 'string'
        ? rawUrl
        : (rawUrl && typeof rawUrl.url === 'string' ? rawUrl.url : String(rawUrl || ''));
      if (!u) return meta;
      var qIdx = u.indexOf('?');
      var qs = qIdx !== -1 ? u.slice(qIdx + 1) : '';
      if (qs) {
        var hashIdx = qs.indexOf('#');
        if (hashIdx !== -1) qs = qs.slice(0, hashIdx);
        var parts = qs.split('&');
        for (var i = 0; i < parts.length; i++) {
          var eq = parts[i].indexOf('=');
          if (eq === -1) continue;
          var k = decodeURIComponent(parts[i].slice(0, eq)).toLowerCase();
          var v = decodeURIComponent(parts[i].slice(eq + 1));
          if (k === 'lang') meta.lang = v;
          else if (k === 'tlang') meta.tlang = v;
          else if (k === 'v') meta.videoId = v;
          else if (k === 'kind' && v === 'asr') meta.isAsr = true;
          else if (k === 'sq' || k === 'live') meta.isLive = true;
        }
      }
      if (!meta.isLive) meta.isLive = isLiveTimedtextUrl(u);
    } catch (e) {}
    return meta;
  }

  function stripTailHeadOverlap(prevText, curText) {
    if (!prevText || !curText) return curText;
    var p = String(prevText).trim();
    var c = String(curText).trim();
    if (!p || !c) return c;
    if (CJK_BRIDGE_RE.test(p) || CJK_BRIDGE_RE.test(c)) {
      var maxC = Math.min(p.length, c.length, 24);
      for (var len = maxC; len >= 4; len--) {
        if (p.slice(-len) === c.slice(0, len)) {
          return c.slice(len).trim();
        }
      }
    }
    var pWords = p.split(/\s+/);
    var cWords = c.split(/\s+/);
    if (pWords.length >= 2 && cWords.length >= 2) {
      var norm = function (w) { return w.toLowerCase().replace(/[^a-z0-9'\u3040-\u9fff]+/gi, ''); };
      var maxW = Math.min(pWords.length, cWords.length, 8);
      for (var k = maxW; k >= 2; k--) {
        var matched = true;
        for (var idx = 0; idx < k; idx++) {
          var a = norm(pWords[pWords.length - k + idx]);
          var b = norm(cWords[idx]);
          if (!a || a !== b) { matched = false; break; }
        }
        if (matched) return cWords.slice(k).join(' ').trim();
      }
    }
    return c;
  }

  function normalizeAsrCues(cues) {
    if (!Array.isArray(cues) || cues.length === 0) return cues;
    var deduped = [];
    for (var i = 0; i < cues.length; i++) {
      var cur = cues[i];
      if (!cur || !cur.t) continue;
      var text = cur.t;
      if (deduped.length > 0) {
        var prev = deduped[deduped.length - 1];
        if (cur.s - (prev.s + prev.d) <= 1200) {
          text = stripTailHeadOverlap(prev.t, text);
        }
      }
      if (!text) continue;
      deduped.push({ s: cur.s, d: cur.d, t: text.slice(0, 280), w: cur.w });
    }
    var merged = [];
    for (var m = 0; m < deduped.length; m++) {
      var item = deduped[m];
      if (merged.length > 0) {
        var last = merged[merged.length - 1];
        var gap = item.s - (last.s + last.d);
        var isMicro = (last.d > 0 && last.d < 800) || (item.d > 0 && item.d < 800);
        var startsNewSpeaker = /^\s*>>(?![>=])/.test(item.t);
        if (isMicro && !startsNewSpeaker && gap >= -250 && gap <= 250) {
          var joinCjk = CJK_BRIDGE_RE.test(last.t.slice(-1)) || CJK_BRIDGE_RE.test(item.t.charAt(0));
          var joined = joinCjk ? (last.t + item.t) : (last.t + ' ' + item.t);
          var maxLen = (CJK_BRIDGE_RE.test(joined)) ? 48 : 120;
          if (joined.length <= maxLen) {
            last.t = joined.slice(0, 280);
            last.d = Math.min(30000, Math.max(last.d, (item.s + item.d) - last.s));
            if (Array.isArray(last.w) && Array.isArray(item.w) && last.w.length < 48) {
              var offsetShift = Math.max(0, item.s - last.s);
              for (var wi = 0; wi < item.w.length && last.w.length < 48; wi++) {
                last.w.push({ o: Math.round(offsetShift + item.w[wi].o), l: item.w[wi].l });
              }
            }
            continue;
          }
        }
      }
      merged.push(item);
    }
    return merged;
  }

  function extractTimedtextCues(payload, isAsr) {
    var cues = [];
    try {
      var data = null;
      if (typeof payload === 'string') {
        var trimmed = payload.trim();
        if (!trimmed || trimmed.charAt(0) !== '{' || trimmed.indexOf('"events"') === -1) return cues;
        data = JSON.parse(trimmed);
      } else if (payload && typeof payload === 'object') {
        data = payload;
      }
      if (!data || !Array.isArray(data.events) || data.events.length === 0) return cues;
      var maxCues = 6000;
      for (var i = 0; i < data.events.length && cues.length < maxCues; i++) {
        var ev = data.events[i];
        if (!ev || typeof ev.tStartMs !== 'number' || ev.tStartMs < 0 || !Array.isArray(ev.segs) || ev.segs.length === 0) continue;
        if (ev.aAppend === 1) {
          var hasVisibleAppend = false;
          for (var ai = 0; ai < ev.segs.length; ai++) {
            if (ev.segs[ai] && typeof ev.segs[ai].utf8 === 'string' && ev.segs[ai].utf8.trim()) {
              hasVisibleAppend = true;
              break;
            }
          }
          if (!hasVisibleAppend) continue;
        }
        var textAcc = '';
        var wordOffsets = [];
        for (var j = 0; j < ev.segs.length; j++) {
          var seg = ev.segs[j];
          if (!seg || typeof seg.utf8 !== 'string') continue;
          var segText = seg.utf8.replace(/\r?\n/g, ' ');
          if (!segText.trim()) continue;
          textAcc += segText;
          if (wordOffsets.length < 48 && typeof seg.tOffsetMs === 'number' && seg.tOffsetMs >= 0) {
            wordOffsets.push({ o: Math.round(seg.tOffsetMs), l: segText.length });
          }
        }
        var cleanText = textAcc.replace(/\s{2,}/g, ' ').trim();
        if (!cleanText) continue;
        var dur = (typeof ev.dDurationMs === 'number' && ev.dDurationMs > 0)
          ? Math.min(Math.round(ev.dDurationMs), 30000)
          : 0;
        if (dur > 0 || wordOffsets.length > 1 || ev.tStartMs > 0) {
          cues.push({
            s: Math.round(ev.tStartMs),
            d: dur,
            t: cleanText.slice(0, 280),
            w: wordOffsets
          });
        }
      }
      if (isAsr && cues.length > 1) {
        cues = normalizeAsrCues(cues);
      }
    } catch (e) {}
    return cues;
  }

  var lastBufferedOriginalCues = null;
  var lastBufferedTranslatedCues = null;

  function emitTimedtextCuesIfValid(rawUrl, payload, isTranslated, forceReplace) {
    try {
      var meta = parseTimedtextMeta(rawUrl);
      var cues = extractTimedtextCues(payload, Boolean(meta.isAsr));
      if (!cues || cues.length === 0) return;
      var activeVid = getCurrentVideoId(findActivePlayer()) || lastObservedVideoId || '';
      var payloadVid = meta.videoId || '';
      if (payloadVid && activeVid && payloadVid !== activeVid) return;
      var detail = {
        isTranslated: Boolean(isTranslated),
        lang: meta.lang || '',
        tlang: meta.tlang || '',
        videoId: payloadVid || activeVid || '',
        isLive: Boolean(meta.isLive),
        isAsr: Boolean(meta.isAsr),
        replace: Boolean(forceReplace),
        cues: cues
      };
      if (detail.isTranslated) {
        lastBufferedTranslatedCues = detail;
      } else {
        lastBufferedOriginalCues = detail;
      }
      dispatchBridgeEvent('itl-yt-timedtext-cues', detail);
    } catch (e) {}
  }

  function replayEarlyCuesIfActive() {
    var activeVid = getCurrentVideoId(findActivePlayer()) || lastObservedVideoId || '';
    if (lastBufferedOriginalCues && (!lastBufferedOriginalCues.videoId || !activeVid || lastBufferedOriginalCues.videoId === activeVid)) {
      dispatchBridgeEvent('itl-yt-timedtext-cues', lastBufferedOriginalCues);
    }
    if (lastBufferedTranslatedCues && (!lastBufferedTranslatedCues.videoId || !activeVid || lastBufferedTranslatedCues.videoId === activeVid)) {
      dispatchBridgeEvent('itl-yt-timedtext-cues', lastBufferedTranslatedCues);
    }
  }

  function replayEarlyLimitIfActive() {
    if (!lastEmittedLimitDetail || !lastEmittedLimitDetail.limited) return;
    if (lastEmittedLimitDetail.cooldownUntil <= Date.now()) return;
    replayedEarlyLimit = true;
    dispatchBridgeEvent('itl-yt-instant-limit', lastEmittedLimitDetail);
  }

  function handleTimedtextEmptyResponse(status, isLiveSeg) {
    try {
      emptyTimedtextStreak = Math.min(emptyTimedtextStreak + 1, 10);
      var threshold = isLiveSeg ? 3 : 1;
      if (emptyTimedtextStreak < threshold) return;
      var nowTs = Date.now();
      if (ytInstantCurrentlyLimited && lastEmittedLimitDetail && lastEmittedLimitDetail.cooldownUntil > nowTs) {
        return;
      }
      ytInstantLimitStreak = Math.min(ytInstantLimitStreak + 1, 5);
      ytInstantCurrentlyLimited = true;
      var durationMs = ytInstantLimitStreak >= 2 ? YT_INSTANT_EST_COOLDOWN_REPEAT_MS : YT_INSTANT_EST_COOLDOWN_FIRST_MS;
      lastEmittedLimitDetail = {
        limited: true,
        status: Number(status) || 200,
        cooldownUntil: nowTs + durationMs,
        estimated: true,
        reason: 'empty',
        timestamp: nowTs
      };
      dispatchBridgeEvent('itl-yt-instant-limit', lastEmittedLimitDetail);
    } catch (e) {}
  }

  function parseRetryAfterMs(headerVal) {
    if (!headerVal) return 0;
    var trimmed = String(headerVal).trim();
    if (!trimmed) return 0;
    var secs = Number(trimmed);
    if (isFinite(secs) && secs > 0) {
      return Math.min(Math.max(Math.round(secs * 1000), 15000), 30 * 60 * 1000);
    }
    var parsedDate = Date.parse(trimmed);
    if (isFinite(parsedDate)) {
      var delta = parsedDate - Date.now();
      if (delta > 0) return Math.min(Math.max(delta, 15000), 30 * 60 * 1000);
    }
    return 0;
  }

  function handleTimedtextResponseStatus(status, retryAfterHeader) {
    try {
      var code = Number(status) || 0;
      if (code === 429 || code === 403) {
        emptyTimedtextStreak = 0;
        ytInstantLimitStreak = Math.min(ytInstantLimitStreak + 1, 5);
        ytInstantCurrentlyLimited = true;
        var retryMs = parseRetryAfterMs(retryAfterHeader);
        var durationMs = retryMs > 0
          ? retryMs
          : (ytInstantLimitStreak >= 2 ? YT_INSTANT_EST_COOLDOWN_REPEAT_MS : YT_INSTANT_EST_COOLDOWN_FIRST_MS);
        var nowTs = Date.now();
        lastEmittedLimitDetail = {
          limited: true,
          status: code,
          cooldownUntil: nowTs + durationMs,
          estimated: retryMs <= 0,
          timestamp: nowTs
        };
        dispatchBridgeEvent('itl-yt-instant-limit', lastEmittedLimitDetail);
      } else if (code >= 200 && code < 300) {
        emptyTimedtextStreak = 0;
        if (ytInstantCurrentlyLimited) {
          ytInstantLimitStreak = 0;
          ytInstantCurrentlyLimited = false;
          lastEmittedLimitDetail = {
            limited: false,
            status: code,
            cooldownUntil: 0,
            estimated: false,
            timestamp: Date.now()
          };
          dispatchBridgeEvent('itl-yt-instant-limit', lastEmittedLimitDetail);
        }
      }
    } catch (e) {}
  }

  function installTimedtextLimitObserver() {
    if (window.__itlTimedtextHooked) return;
    window.__itlTimedtextHooked = true;
    try {
      if (typeof window.fetch === 'function') {
        var origFetch = window.fetch;
        window.fetch = function (input, init) {
          var isTlangTarget = isTimedtextAutoTranslateUrl(input);
          var isTimedtextAny = isTlangTarget || isTimedtextUrl(input);
          var isAnyTimedtextLimit = isTlangTarget || (desiredSyncMode === 'translate' && isTimedtextAny);
          var isLiveSeg = isTlangTarget && isLiveTimedtextUrl(input);
          var promise = origFetch.apply(this, arguments);
          if (isTimedtextAny && promise && typeof promise.then === 'function') {
            promise.then(function (res) {
              try {
                if (res && typeof res.status === 'number') {
                  var ra = (res.headers && typeof res.headers.get === 'function') ? res.headers.get('retry-after') : null;
                  if (isAnyTimedtextLimit && (res.status === 429 || res.status === 403)) {
                    handleTimedtextResponseStatus(res.status, ra);
                  } else if (isTlangTarget && res.status >= 200 && res.status < 300) {
                    var cl = (res.headers && typeof res.headers.get === 'function') ? res.headers.get('content-length') : null;
                    if (cl === '0') {
                      handleTimedtextEmptyResponse(res.status, isLiveSeg);
                    } else if (typeof res.clone === 'function') {
                      res.clone().text().then(function (txt) {
                        var trimmed = txt ? txt.trim() : '';
                        if (!trimmed || trimmed === '{}' || trimmed === '{"events":[]}') {
                          handleTimedtextEmptyResponse(res.status, isLiveSeg);
                        } else {
                          handleTimedtextResponseStatus(res.status, ra);
                          emitTimedtextCuesIfValid(input, trimmed, true);
                        }
                      }, function () {});
                    } else {
                      handleTimedtextResponseStatus(res.status, ra);
                    }
                  } else if (!isTlangTarget && res.status >= 200 && res.status < 300 && typeof res.clone === 'function') {
                    res.clone().text().then(function (txt) {
                      emitTimedtextCuesIfValid(input, txt, false);
                    }, function () {});
                  }
                }
              } catch (e) {}
            }, function () {});
          }
          return promise;
        };
      }
    } catch (e) {}
    try {
      if (typeof XMLHttpRequest !== 'undefined' && XMLHttpRequest.prototype) {
        var origOpen = XMLHttpRequest.prototype.open;
        var origSend = XMLHttpRequest.prototype.send;
        if (typeof origOpen === 'function' && typeof origSend === 'function') {
          XMLHttpRequest.prototype.open = function (method, url) {
            try {
              this.__itlIsTimedtextTlang = isTimedtextAutoTranslateUrl(url);
              this.__itlIsTimedtextAny = this.__itlIsTimedtextTlang || isTimedtextUrl(url);
              this.__itlIsTimedtextTrans = this.__itlIsTimedtextTlang || (desiredSyncMode === 'translate' && this.__itlIsTimedtextAny);
              this.__itlTimedtextUrl = url;
            } catch (e) {}
            return origOpen.apply(this, arguments);
          };
          XMLHttpRequest.prototype.send = function () {
            try {
              if (this.__itlIsTimedtextAny && !this.__itlTimedtextBound) {
                this.__itlTimedtextBound = true;
                this.addEventListener('loadend', function () {
                  try {
                    if (!this.__itlIsTimedtextAny) return;
                    if (typeof this.status === 'number' && this.status > 0) {
                      var ra = (typeof this.getResponseHeader === 'function') ? this.getResponseHeader('Retry-After') : null;
                      if (this.__itlIsTimedtextTrans && (this.status === 429 || this.status === 403)) {
                        handleTimedtextResponseStatus(this.status, ra);
                      } else if (this.__itlIsTimedtextTlang && this.status >= 200 && this.status < 300) {
                        var cl = (typeof this.getResponseHeader === 'function') ? this.getResponseHeader('Content-Length') : null;
                        var isEmpty = cl === '0';
                        var cuePayload = null;
                        if (!isEmpty) {
                          if (!this.responseType || this.responseType === 'text') {
                            if (typeof this.responseText === 'string') {
                              var tr = this.responseText.trim();
                              isEmpty = (!tr || tr === '{}' || tr === '{"events":[]}');
                              if (!isEmpty) cuePayload = tr;
                            }
                          } else if (this.responseType === 'arraybuffer') {
                            if (this.response && typeof this.response.byteLength === 'number') {
                              if (this.response.byteLength === 0) {
                                isEmpty = true;
                              } else if (this.response.byteLength <= 4194304 && typeof TextDecoder === 'function') {
                                var decoded = new TextDecoder('utf-8').decode(this.response).trim();
                                isEmpty = (!decoded || decoded === '{}' || decoded === '{"events":[]}');
                                if (!isEmpty) cuePayload = decoded;
                              }
                            }
                          } else if (this.responseType === 'blob') {
                            isEmpty = Boolean(!this.response || this.response.size === 0);
                            if (!isEmpty && this.response.size <= 4194304 && typeof this.response.text === 'function') {
                              var blobStatus = this.status;
                              var blobRa = ra;
                              var blobUrl = this.__itlTimedtextUrl;
                              this.response.text().then(function (txt) {
                                var bt = String(txt || '').trim();
                                if (!bt || bt === '{}' || bt === '{"events":[]}') {
                                  handleTimedtextEmptyResponse(blobStatus, isLiveTimedtextUrl(blobUrl));
                                } else {
                                  handleTimedtextResponseStatus(blobStatus, blobRa);
                                  emitTimedtextCuesIfValid(blobUrl, bt, true);
                                }
                              }).catch(function () {});
                              return;
                            }
                          } else if (this.responseType === 'json') {
                            isEmpty = !this.response || (Array.isArray(this.response.events) && this.response.events.length === 0);
                            if (!isEmpty) cuePayload = this.response;
                          }
                        }
                        if (isEmpty) {
                          handleTimedtextEmptyResponse(this.status, isLiveTimedtextUrl(this.__itlTimedtextUrl));
                        } else {
                          handleTimedtextResponseStatus(this.status, ra);
                          if (cuePayload) emitTimedtextCuesIfValid(this.__itlTimedtextUrl, cuePayload, true);
                        }
                      } else if (!this.__itlIsTimedtextTlang && this.status >= 200 && this.status < 300) {
                        var basePayload = null;
                        if (!this.responseType || this.responseType === 'text') {
                          if (typeof this.responseText === 'string') basePayload = this.responseText;
                        } else if (this.responseType === 'json') {
                          basePayload = this.response;
                        } else if (this.responseType === 'arraybuffer' && this.response && this.response.byteLength > 0 && this.response.byteLength <= 4194304 && typeof TextDecoder === 'function') {
                          basePayload = new TextDecoder('utf-8').decode(this.response);
                        } else if (this.responseType === 'blob' && this.response && this.response.size > 0 && this.response.size <= 4194304 && typeof this.response.text === 'function') {
                          var baseBlobUrl = this.__itlTimedtextUrl;
                          this.response.text().then(function (txt) {
                            if (txt) emitTimedtextCuesIfValid(baseBlobUrl, txt, false);
                          }).catch(function () {});
                        }
                        if (basePayload) emitTimedtextCuesIfValid(this.__itlTimedtextUrl, basePayload, false);
                      }
                    }
                  } catch (e) {}
                });
              }
            } catch (e) {}
            return origSend.apply(this, arguments);
          };
        }
      }
    } catch (e) {}
  }

  function clearManualOffConfirm() {
    if (manualOffConfirmTimer) {
      clearTimeout(manualOffConfirmTimer);
      manualOffConfirmTimer = null;
    }
  }

  function clearSeekResync() {
    if (seekResyncTimer) {
      clearTimeout(seekResyncTimer);
      seekResyncTimer = null;
    }
  }

  function isTrackedVideoElement(el) {
    if (!el || el.tagName !== 'VIDEO') return false;
    if (typeof el.closest === 'function') {
      if (el.closest('#inline-preview-player, ytd-video-preview')) return false;
      var reel = el.closest('ytd-reel-video-renderer');
      if (reel && !el.closest('#shorts-player') && !el.closest('ytd-reel-video-renderer[is-active]')) return false;
    }
    return true;
  }

  function isSeekGuardActive(player, nowTs) {
    if (isVideoSeeking) {
      if (activeSeekingVideo && (activeSeekingVideo.isConnected === false || (!activeSeekingVideo.seeking && lastSeekTs > 0 && (nowTs - lastSeekTs) >= SEEK_GUARD_MS))) {
        isVideoSeeking = false;
        activeSeekingVideo = null;
      } else {
        return true;
      }
    }
    if (lastSeekTs > 0 && (nowTs - lastSeekTs) < SEEK_GUARD_MS) return true;
    try {
      var vid = (player && typeof player.querySelector === 'function') ? player.querySelector('video') : null;
      if (vid && vid.seeking) return true;
    } catch (e) {}
    return false;
  }

  function scheduleSeekResync(targetLangCode, delayMs) {
    if (!targetLangCode) return;
    clearSeekResync();
    var mappedLang = mapFromYouTubeLangCode(targetLangCode);
    if (!mappedLang) return;
    pendingSeekResyncLang = targetLangCode;
    var waitMs = (typeof delayMs === 'number' && delayMs >= 100) ? delayMs : 1000;
    seekResyncTimer = setTimeout(function () {
      seekResyncTimer = null;
      try {
        if (typeof document !== 'undefined' && document.hidden) return;
        var curPlayer = findActivePlayer();
        if (!curPlayer) return;
        var nowTs = Date.now();
        if (isVideoSeeking && activeSeekingVideo && (activeSeekingVideo.isConnected === false || (!activeSeekingVideo.seeking && lastSeekTs > 0 && (nowTs - lastSeekTs) >= SEEK_GUARD_MS))) {
          isVideoSeeking = false;
          activeSeekingVideo = null;
        }
        var vid = (typeof curPlayer.querySelector === 'function') ? curPlayer.querySelector('video') : null;
        if (isVideoSeeking || (vid && vid.seeking)) return;
        var sinceLast = nowTs - lastSeekResyncTs;
        if (lastSeekResyncTs > 0 && sinceLast < SEEK_RESYNC_THROTTLE_MS) {
          scheduleSeekResync(targetLangCode, Math.max(300, SEEK_RESYNC_THROTTLE_MS - sinceLast));
          return;
        }
        pendingSeekResyncLang = '';
        lastSeekResyncTs = nowTs;
        applyTrackSync({ mode: 'translate', targetLang: mappedLang, force: false });
      } catch (e) {}
    }, waitMs);
  }

  function isElementVisible(el) {
    return Boolean(el && (typeof el.offsetWidth !== 'number' || (el.offsetWidth > 0 && (typeof el.offsetHeight !== 'number' || el.offsetHeight > 0))));
  }

  function isPlayerInMiniplayer(player) {
    return Boolean(player && (
      (player.classList && typeof player.classList.contains === 'function' && player.classList.contains('ytp-miniplayer-active')) ||
      (typeof player.closest === 'function' && player.closest('ytd-miniplayer[active]'))
    ));
  }

  function isShortsPath() {
    try {
      return typeof location !== 'undefined' && typeof location.pathname === 'string' && location.pathname.indexOf('/shorts/') === 0;
    } catch (e) {
      return false;
    }
  }

  function findActivePlayer() {
    try {
      if (isShortsPath()) {
        var activeShorts = document.querySelector('ytd-reel-video-renderer[is-active] #shorts-player')
          || document.querySelector('ytd-reel-video-renderer[is-active] .html5-video-player')
          || document.querySelector('#shorts-player');
        if (activeShorts) return activeShorts;
        var fallbackMovie = document.querySelector('#movie_player');
        return (fallbackMovie && isElementVisible(fallbackMovie)) ? fallbackMovie : null;
      }
      if (typeof location !== 'undefined' && location.pathname && location.pathname.indexOf('/watch') !== 0) {
        var inlinePreview = document.querySelector('#inline-preview-player');
        if (inlinePreview && inlinePreview.offsetWidth > 0) return inlinePreview;
        var miniPlayer = document.querySelector('ytd-miniplayer[active] .html5-video-player')
          || document.querySelector('.html5-video-player.ytp-miniplayer-active');
        if (miniPlayer && isElementVisible(miniPlayer)) return miniPlayer;
      }
    } catch (e) {}
    var moviePlayer = document.querySelector('#movie_player');
    if (moviePlayer && isElementVisible(moviePlayer)) return moviePlayer;
    var shortsPlayer = document.querySelector('#shorts-player');
    if (shortsPlayer && isElementVisible(shortsPlayer)) return shortsPlayer;
    return moviePlayer || shortsPlayer;
  }

  function normalizeBaseLang(code) {
    if (!code || typeof code !== 'string') return '';
    return code.trim().toLowerCase().split(/[-_]/)[0];
  }

  function isAsrTrack(track) {
    if (!track || typeof track !== 'object') return false;
    return track.kind === 'asr' || (typeof track.vssId === 'string' && track.vssId.indexOf('a.') === 0);
  }

  function getDefaultAudioLanguage(player) {
    try {
      var pr = (player && typeof player.getPlayerResponse === 'function')
        ? player.getPlayerResponse()
        : (typeof window !== 'undefined' ? window.ytInitialPlayerResponse : null);
      if (pr && pr.captions && pr.captions.playerCaptionsTracklistRenderer) {
        var r = pr.captions.playerCaptionsTracklistRenderer;
        if (Array.isArray(r.audioTracks) && r.audioTracks.length > 0) {
          var defIdx = (typeof r.defaultAudioTrackIndex === 'number') ? r.defaultAudioTrackIndex : 0;
          var at = r.audioTracks[defIdx] || r.audioTracks[0];
          if (at && at.captionTrackIndices && Array.isArray(r.captionTracks)) {
            var cIdx = at.captionTrackIndices[0];
            if (typeof cIdx === 'number' && r.captionTracks[cIdx] && r.captionTracks[cIdx].languageCode) {
              return String(r.captionTracks[cIdx].languageCode);
            }
          }
          if (at && at.languageCode) return String(at.languageCode);
        }
      }
      if (pr && pr.microformat && pr.microformat.playerMicroformatRenderer && pr.microformat.playerMicroformatRenderer.defaultAudioLanguage) {
        return String(pr.microformat.playerMicroformatRenderer.defaultAudioLanguage);
      }
    } catch (e) {}
    return '';
  }

  function pickNativeTargetTrack(tracklist, targetLang) {
    if (typeof window !== 'undefined' && window.ImmerseTL_TrackHygiene && typeof window.ImmerseTL_TrackHygiene.pickNativeTargetTrack === 'function') {
      return window.ImmerseTL_TrackHygiene.pickNativeTargetTrack(tracklist, targetLang);
    }
    if (!Array.isArray(tracklist) || !targetLang) return null;
    var normTarget = String(targetLang).trim().toLowerCase();
    var baseTarget = normalizeBaseLang(normTarget);
    if (!baseTarget) return null;
    var exactManual = null, baseManual = null, exactAsr = null, baseAsr = null;
    for (var i = 0; i < tracklist.length; i++) {
      var t = tracklist[i];
      if (!t || !t.languageCode || t.translationLanguage) continue;
      var tNorm = String(t.languageCode).trim().toLowerCase();
      if (normalizeBaseLang(tNorm) !== baseTarget) continue;
      var isAsr = isAsrTrack(t);
      var isExact = tNorm === normTarget;
      if (!isAsr) {
        if (isExact && !exactManual) exactManual = t;
        else if (!baseManual) baseManual = t;
      } else {
        if (isExact && !exactAsr) exactAsr = t;
        else if (!baseAsr) baseAsr = t;
      }
    }
    if (baseTarget === 'zh') return exactManual || exactAsr || null;
    return exactManual || baseManual || exactAsr || baseAsr || null;
  }

  function rankSourceTrack(tracklist, defaultAudioLang, requireTranslatable) {
    if (typeof window !== 'undefined' && window.ImmerseTL_TrackHygiene && typeof window.ImmerseTL_TrackHygiene.rankSourceTrack === 'function') {
      return window.ImmerseTL_TrackHygiene.rankSourceTrack(tracklist, defaultAudioLang, { requireTranslatable: Boolean(requireTranslatable) });
    }
    if (!Array.isArray(tracklist) || tracklist.length === 0) return null;
    var audioBase = normalizeBaseLang(defaultAudioLang);
    var bestTrack = null, bestTier = 99;
    for (var i = 0; i < tracklist.length; i++) {
      var t = tracklist[i];
      if (!t || !t.languageCode || t.translationLanguage) continue;
      if (requireTranslatable && t.isTranslatable === false) continue;
      var isAsr = isAsrTrack(t);
      var matchesAudio = Boolean(audioBase && normalizeBaseLang(t.languageCode) === audioBase);
      var tier = (!isAsr && matchesAudio) ? 1 : (!isAsr ? 2 : (matchesAudio ? 3 : 4));
      if (tier < bestTier) {
        bestTier = tier;
        bestTrack = t;
        if (bestTier === 1) break;
      }
    }
    return bestTrack;
  }

  function getAllCaptionTracks(player, tracklist) {
    var combined = [];
    var seen = {};
    var addTrack = function (t) {
      if (!t || !t.languageCode || t.translationLanguage) return;
      var key = (t.vssId ? String(t.vssId) : (String(t.languageCode).toLowerCase() + '|' + (isAsrTrack(t) ? 'asr' : 'man')));
      if (seen[key]) {
        if (!seen[key].baseUrl && t.baseUrl) seen[key].baseUrl = t.baseUrl;
        if (!seen[key].kind && t.kind) seen[key].kind = t.kind;
        if (!seen[key].vssId && t.vssId) seen[key].vssId = t.vssId;
        return;
      }
      var copy = Object.assign({}, t);
      seen[key] = copy;
      combined.push(copy);
    };
    if (Array.isArray(tracklist)) {
      for (var i = 0; i < tracklist.length; i++) addTrack(tracklist[i]);
    }
    try {
      var pr = (player && typeof player.getPlayerResponse === 'function')
        ? player.getPlayerResponse()
        : (typeof window !== 'undefined' ? window.ytInitialPlayerResponse : null);
      var prTracks = pr && pr.captions && pr.captions.playerCaptionsTracklistRenderer && pr.captions.playerCaptionsTracklistRenderer.captionTracks;
      if (Array.isArray(prTracks)) {
        for (var j = 0; j < prTracks.length; j++) addTrack(prTracks[j]);
      }
    } catch (e) {}
    return combined;
  }

  function findPlayerTrackObject(tracklist, desiredTrack) {
    if (!Array.isArray(tracklist) || !desiredTrack || !desiredTrack.languageCode) return desiredTrack;
    var wantAsr = isAsrTrack(desiredTrack);
    var wantLang = String(desiredTrack.languageCode).toLowerCase();
    var fallback = null;
    for (var i = 0; i < tracklist.length; i++) {
      var t = tracklist[i];
      if (!t || !t.languageCode || t.translationLanguage) continue;
      if (desiredTrack.vssId && t.vssId === desiredTrack.vssId) return t;
      if (String(t.languageCode).toLowerCase() === wantLang && isAsrTrack(t) === wantAsr) return t;
      if (!fallback && normalizeBaseLang(t.languageCode) === normalizeBaseLang(wantLang) && isAsrTrack(t) === wantAsr) {
        fallback = t;
      }
    }
    return fallback || desiredTrack;
  }

  function resolveSmartTrackInBridge(opts) {
    if (typeof window !== 'undefined' && window.ImmerseTL_TrackHygiene && typeof window.ImmerseTL_TrackHygiene.resolveSmartTrack === 'function') {
      return window.ImmerseTL_TrackHygiene.resolveSmartTrack(opts);
    }
    var tracks = Array.isArray(opts && opts.captionTracks) ? opts.captionTracks : [];
    var active = (opts && opts.activeTrack) || null;
    var hasJa = tracks.some(function (t) { return t && normalizeBaseLang(t.languageCode) === 'ja'; });
    var hasNonEn = tracks.some(function (t) { return t && normalizeBaseLang(t.languageCode) !== 'en'; });
    var hasManEn = tracks.some(function (t) { return t && normalizeBaseLang(t.languageCode) === 'en' && !isAsrTrack(t); });
    var hasAsrEn = tracks.some(function (t) { return t && normalizeBaseLang(t.languageCode) === 'en' && isAsrTrack(t); });
    return {
      desiredTrack: active,
      shouldSwitchPlayerTrack: Boolean(active && active.translationLanguage),
      nextAutoSwitchedFromTrack: (opts && opts.autoSwitchedFromTrack) || null,
      onlyAutoEn: Boolean(tracks.length > 0 && hasAsrEn && !hasManEn && !hasNonEn),
      hasJaTrack: hasJa,
      romajiAvailable: hasJa
    };
  }

  var lastEmittedMismatchKey = '';
  var lastEmittedWasMismatch = false;
  function emitAsrMismatch(activeTrack, defaultAudioLang, player, reset, captionTracks, smartInfo) {
    try {
      var videoId = (player && typeof player.getVideoData === 'function' && player.getVideoData() && player.getVideoData().video_id) || getCurrentVideoId(player) || '';
      var tracks = Array.isArray(captionTracks) ? captionTracks : null;
      var activeBase = (!reset && activeTrack && activeTrack.languageCode) ? normalizeBaseLang(activeTrack.languageCode) : '';
      var hasJaTrack = Boolean(smartInfo && smartInfo.hasJaTrack);
      var onlyAutoEn = Boolean(smartInfo && smartInfo.onlyAutoEn);
      var romajiAvailable = Boolean(smartInfo ? smartInfo.romajiAvailable : hasJaTrack);
      var detail = {
        mismatch: false,
        activeLang: '',
        audioLang: '',
        onlyAutoEn: false,
        hasJaTrack: false,
        romajiAvailable: false,
        activeSourceLang: '',
        videoId: reset ? '' : videoId
      };
      if (!reset && activeTrack && activeTrack.languageCode) {
        if (typeof window !== 'undefined' && window.ImmerseTL_TrackHygiene && typeof window.ImmerseTL_TrackHygiene.detectAsrLanguageMismatch === 'function') {
          var res = window.ImmerseTL_TrackHygiene.detectAsrLanguageMismatch({
            activeTrack: activeTrack,
            defaultAudioLanguage: defaultAudioLang,
            captionTracks: tracks || undefined
          });
          onlyAutoEn = smartInfo ? Boolean(smartInfo.onlyAutoEn) : Boolean(res.onlyAutoEn);
          hasJaTrack = smartInfo ? Boolean(smartInfo.hasJaTrack) : Boolean(res.hasJaTrack);
          romajiAvailable = smartInfo ? Boolean(smartInfo.romajiAvailable) : hasJaTrack;
          detail = {
            mismatch: Boolean(res.mismatch && !hasJaTrack),
            activeLang: res.mismatch && !hasJaTrack ? String(res.activeLang || '') : '',
            audioLang: res.mismatch && !hasJaTrack ? String(res.audioLang || '') : '',
            onlyAutoEn: onlyAutoEn,
            hasJaTrack: hasJaTrack,
            romajiAvailable: romajiAvailable,
            activeSourceLang: activeBase,
            videoId: videoId
          };
        } else if (isAsrTrack(activeTrack)) {
          var audioBase = normalizeBaseLang(defaultAudioLang);
          var hasOther = Boolean(tracks && tracks.some(function (t) { return t && t.languageCode && !t.translationLanguage && normalizeBaseLang(t.languageCode) !== activeBase; }));
          var isMismatch = Boolean(!hasOther && !hasJaTrack && audioBase && activeBase && audioBase !== activeBase);
          detail = {
            mismatch: isMismatch,
            activeLang: isMismatch ? activeBase : '',
            audioLang: isMismatch ? audioBase : '',
            onlyAutoEn: onlyAutoEn,
            hasJaTrack: hasJaTrack,
            romajiAvailable: romajiAvailable,
            activeSourceLang: activeBase,
            videoId: videoId
          };
        } else {
          detail = {
            mismatch: false,
            activeLang: '',
            audioLang: '',
            onlyAutoEn: onlyAutoEn,
            hasJaTrack: hasJaTrack,
            romajiAvailable: romajiAvailable,
            activeSourceLang: activeBase,
            videoId: videoId
          };
        }
      }
      var key = detail.videoId + '|' + detail.mismatch + '|' + detail.activeLang + '|' + detail.audioLang + '|' + detail.onlyAutoEn + '|' + detail.hasJaTrack + '|' + detail.activeSourceLang;
      if (!detail.mismatch && !lastEmittedWasMismatch) {
        lastAsrMismatchDetail = reset ? null : detail;
        return;
      }
      if (key === lastEmittedMismatchKey) return;
      lastEmittedMismatchKey = key;
      lastEmittedWasMismatch = detail.mismatch;
      lastAsrMismatchDetail = reset ? null : detail;
      dispatchBridgeEvent('itl-yt-asr-mismatch', detail);
    } catch (e) {}
  }

  function fetchFallbackVodTrackIfNeeded(player, activeTrack, forceRefetch) {
    try {
      if (!player || typeof window.fetch !== 'function') return;
      var curVid = getCurrentVideoId(player) || lastObservedVideoId || '';
      if (!curVid) return;
      var trackIdKey = curVid + '|' + ((activeTrack && (activeTrack.vssId || (String(activeTrack.languageCode || '') + '|' + (isAsrTrack(activeTrack) ? 'asr' : 'man')))) || '');
      if (!forceRefetch && fallbackFetchedTrackKey === trackIdKey) return;
      if (!forceRefetch && lastBufferedOriginalCues && lastBufferedOriginalCues.videoId === curVid && (!activeTrack || !activeTrack.languageCode || normalizeBaseLang(lastBufferedOriginalCues.lang) === normalizeBaseLang(activeTrack.languageCode))) {
        return;
      }
      var vd = (typeof player.getVideoData === 'function') ? player.getVideoData() : null;
      if (vd && vd.isLive) return;
      var vidEl = (typeof player.querySelector === 'function') ? player.querySelector('video') : null;
      if (vidEl && vidEl.duration === Infinity) return;
      var pr = (typeof player.getPlayerResponse === 'function') ? player.getPlayerResponse() : null;
      var tracks = pr && pr.captions && pr.captions.playerCaptionsTracklistRenderer && pr.captions.playerCaptionsTracklistRenderer.captionTracks;
      if (!Array.isArray(tracks) || tracks.length === 0) return;
      var chosen = null;
      var wantAsr = isAsrTrack(activeTrack);
      for (var i = 0; i < tracks.length; i++) {
        var ct = tracks[i];
        if (!ct || !ct.baseUrl) continue;
        if (activeTrack && activeTrack.vssId && ct.vssId === activeTrack.vssId) { chosen = ct; break; }
        if (activeTrack && activeTrack.languageCode && ct.languageCode === activeTrack.languageCode && isAsrTrack(ct) === wantAsr) { chosen = ct; break; }
        if (activeTrack && activeTrack.languageCode && normalizeBaseLang(ct.languageCode) === normalizeBaseLang(activeTrack.languageCode) && !chosen) { chosen = ct; }
      }
      if (!chosen) chosen = tracks[0];
      if (!chosen || !chosen.baseUrl) return;
      var url = String(chosen.baseUrl);
      if (url.indexOf('fmt=') === -1) url += (url.indexOf('?') === -1 ? '?' : '&') + 'fmt=json3';
      fallbackFetchedTrackKey = trackIdKey;
      window.fetch(url).then(function (res) {
        if (!res || !res.ok || typeof res.text !== 'function') return;
        return res.text().then(function (txt) {
          if (txt) emitTimedtextCuesIfValid(url, txt, false, Boolean(forceRefetch));
        });
      }).catch(function () {});
    } catch (e) {}
  }

  function applyTrackSync(detail, attempt) {
    try {
      var tries = attempt || 0;
      if (retryTimerId) {
        clearTimeout(retryTimerId);
        retryTimerId = null;
      }
      clearManualOffConfirm();
      clearSeekResync();
      pendingSeekResyncLang = '';

      var domSmartCfg = null;
      try {
        if (typeof document !== 'undefined' && document.documentElement && document.documentElement.dataset && document.documentElement.dataset.itlSmartTrackConfig) {
          domSmartCfg = JSON.parse(document.documentElement.dataset.itlSmartTrackConfig);
        }
      } catch (e) {}

      var mode = (detail && detail.mode) || 'original';
      desiredSyncMode = mode;
      var effTargetLang = (detail && detail.targetLang) || (domSmartCfg && domSmartCfg.targetLang) || '';
      if (effTargetLang) {
        desiredTargetLang = String(effTargetLang).trim();
      } else if (mode === 'original' && !desiredTargetLang) {
        desiredTargetLang = '';
      }
      var effDisplayMode = (detail && detail.displayMode) || (domSmartCfg && domSmartCfg.displayMode) || '';
      if (effDisplayMode) {
        desiredDisplayMode = String(effDisplayMode).trim();
      }
      var effDualRefMode = (detail && detail.dualRefMode) || (domSmartCfg && domSmartCfg.dualRefMode) || '';
      if (effDualRefMode) {
        desiredDualRefMode = String(effDualRefMode).trim();
      }
      if ((detail && detail.userModeChange === true) || (domSmartCfg && domSmartCfg.userModeChange === true)) {
        userManualTrackOverride = false;
        try {
          if (domSmartCfg && domSmartCfg.userModeChange === true && typeof document !== 'undefined' && document.documentElement && document.documentElement.dataset) {
            domSmartCfg.userModeChange = false;
            document.documentElement.dataset.itlSmartTrackConfig = JSON.stringify(domSmartCfg);
          }
        } catch (e) {}
      }
      if (!tries && !replayedEarlyLimit) {
        replayEarlyLimitIfActive();
      }
      var player = findActivePlayer();
      if (!player || typeof player.getOption !== 'function' || typeof player.setOption !== 'function') {
        if (tries < 6) {
          retryTimerId = setTimeout(function () { applyTrackSync(detail, tries + 1); }, 800);
        }
        return;
      }
      if (player.classList && (player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting'))) {
        pendingAdSyncDetail = detail;
        wasAdShowingInBridge = true;
        return;
      }

      var track = player.getOption('captions', 'track');
      var tracklist = player.getOption('captions', 'tracklist');
      var ccBtn = (typeof player.querySelector === 'function') ? player.querySelector('.ytp-subtitles-button') : null;
      var isCcExplicitlyOff = Boolean(!isShortsPath() && ccBtn && typeof ccBtn.getAttribute === 'function' && ccBtn.getAttribute('aria-pressed') === 'false');
      if ((!track || !track.languageCode) && (!Array.isArray(tracklist) || tracklist.length === 0)) {
        if (!isCcExplicitlyOff && typeof player.loadModule === 'function') {
          try { player.loadModule('captions'); } catch (e) {}
        }
        if (!isCcExplicitlyOff && tries < 6) {
          retryTimerId = setTimeout(function () { applyTrackSync(detail, tries + 1); }, 800);
        }
        return;
      }
      if (!track || !track.languageCode) {
        if (!isCcExplicitlyOff && isShortsPath()) {
          var shortsDefaultAudio = getDefaultAudioLanguage(player);
          var shortsAllTracks = getAllCaptionTracks(player, tracklist);
          if (Array.isArray(shortsAllTracks) && shortsAllTracks.length > 0) {
            var shortsSmart = resolveSmartTrackInBridge({
              captionTracks: shortsAllTracks,
              activeTrack: null,
              targetLang: desiredTargetLang || 'en',
              displayMode: desiredDisplayMode || 'default',
              dualRefMode: desiredDualRefMode || 'auto',
              defaultAudioLanguage: shortsDefaultAudio,
              autoSwitchedFromTrack: autoSwitchedFromTrack,
              userManualOverride: userManualTrackOverride
            });
            var pickedShortsTrack = (shortsSmart && shortsSmart.desiredTrack && shortsSmart.desiredTrack.languageCode)
              ? shortsSmart.desiredTrack
              : (typeof rankSourceTrack === 'function' ? rankSourceTrack(shortsAllTracks, shortsDefaultAudio, false) : null)
                || shortsAllTracks[0];
            if (pickedShortsTrack && pickedShortsTrack.languageCode) {
              var shortsTrackObj = findPlayerTrackObject(tracklist, pickedShortsTrack);
              lastProgrammaticSyncTs = Date.now();
              try { player.setOption('captions', 'track', shortsTrackObj); } catch (e) {}
              track = shortsTrackObj;
            }
          }
        }
        if (!track || !track.languageCode) {
          if (!isCcExplicitlyOff && tries < 6) {
            retryTimerId = setTimeout(function () { applyTrackSync(detail, tries + 1); }, 800);
          }
          return;
        }
      }
      if (boundPlayerRef !== player) {
        boundPlayerRef = player;
        if (typeof player.addEventListener === 'function' && !player.__itlApiChangeBound) {
          try {
            player.__itlApiChangeBound = true;
            player.addEventListener('onApiChange', checkManualYouTubeTrackChange);
          } catch (e) {}
        }
      }
      var defaultAudioLang = getDefaultAudioLanguage(player);
      var allTracks = getAllCaptionTracks(player, tracklist);

      var baseTrack = null;
      var matchedTrackExplicitlyUntranslatable = false;
      if (Array.isArray(tracklist)) {
        for (var i = 0; i < tracklist.length; i++) {
          var t = tracklist[i];
          if (t && t.languageCode === track.languageCode && !t.translationLanguage) {
            if (mode === 'translate' && t.isTranslatable === false) {
              matchedTrackExplicitlyUntranslatable = true;
            }
            if (track.vssId && t.vssId === track.vssId && (mode !== 'translate' || t.isTranslatable !== false)) {
              baseTrack = t;
              break;
            }
            if (!baseTrack && (mode !== 'translate' || t.isTranslatable !== false)) {
              baseTrack = t;
            }
          }
        }
        if (!baseTrack && mode === 'translate' && matchedTrackExplicitlyUntranslatable) {
          baseTrack = rankSourceTrack(tracklist, defaultAudioLang, true);
          if (!baseTrack) {
            lastObservedTrackKey = (track.languageCode || '') + '|';
            awaitingPostNavBaseline = false;
            emitTrackUntranslatable(true, player, track.languageCode || '');
            return;
          }
        }
        if (!baseTrack) {
          for (var k = 0; k < tracklist.length; k++) {
            var tk = tracklist[k];
            if (tk && tk.languageCode === track.languageCode && !tk.translationLanguage) {
              baseTrack = tk;
              break;
            }
          }
        }
      }
      if (!baseTrack) {
        baseTrack = { languageCode: track.languageCode };
        if (track.vssId) baseTrack.vssId = track.vssId;
        if (track.kind) baseTrack.kind = track.kind;
      }

      if (mode === 'original') {
        var smart = resolveSmartTrackInBridge({
          captionTracks: allTracks,
          activeTrack: track,
          targetLang: desiredTargetLang || 'en',
          displayMode: desiredDisplayMode || 'default',
          dualRefMode: desiredDualRefMode || 'auto',
          defaultAudioLanguage: defaultAudioLang,
          autoSwitchedFromTrack: autoSwitchedFromTrack,
          userManualOverride: userManualTrackOverride
        });
        autoSwitchedFromTrack = smart.nextAutoSwitchedFromTrack;
        if (smart.desiredTrack && smart.desiredTrack.languageCode) {
          baseTrack = findPlayerTrackObject(tracklist, smart.desiredTrack);
        }
        var switchedTrack = Boolean(smart.shouldSwitchPlayerTrack);
        if (switchedTrack || track.translationLanguage) {
          lastProgrammaticSyncTs = Date.now();
          player.setOption('captions', 'track', baseTrack);
        }
        var activeVidNow = getCurrentVideoId(player) || lastObservedVideoId || '';
        emitTrackLang(baseTrack.languageCode, player, false);
        emitAsrMismatch(baseTrack, defaultAudioLang, player, false, allTracks, smart);
        if (switchedTrack) {
          lastBufferedOriginalCues = null;
          fallbackFetchedTrackKey = '';
          dispatchBridgeEvent('itl-yt-track-switched', {
            videoId: activeVidNow,
            lang: mapFromYouTubeLangCode(baseTrack.languageCode),
            rawLang: String(baseTrack.languageCode || ''),
            isAsr: isAsrTrack(baseTrack),
            onlyAutoEn: Boolean(smart.onlyAutoEn),
            hasJaTrack: Boolean(smart.hasJaTrack),
            romajiAvailable: Boolean(smart.romajiAvailable)
          });
          fetchFallbackVodTrackIfNeeded(player, baseTrack, true);
        } else {
          fetchFallbackVodTrackIfNeeded(player, baseTrack, false);
        }
        lastObservedTrackKey = (baseTrack.languageCode || '') + '|';
        awaitingPostNavBaseline = false;
        return;
      }

      emitTrackLang(track.languageCode, player, false);
      fetchFallbackVodTrackIfNeeded(player, track, false);
      emitAsrMismatch(track, defaultAudioLang, player, false, allTracks, null);

      if (mode === 'translate') {
        var normTarget = mapYouTubeLangCode(detail && detail.targetLang);
        if (!normTarget) return;
        var normLower = normTarget.toLowerCase();
        var baseLower = normLower.split('-')[0];
        var forceRefresh = Boolean(detail && detail.force === true);

        var baseTrackLower = mapYouTubeLangCode(baseTrack.languageCode || '').toLowerCase();
        var isSameAsSource = (baseLower === 'zh')
          ? (baseTrackLower === normLower)
          : (baseTrackLower.split('-')[0] === baseLower);
        if (isSameAsSource) {
          if (track.translationLanguage) {
            lastProgrammaticSyncTs = Date.now();
            player.setOption('captions', 'track', baseTrack);
            lastObservedTrackKey = (baseTrack.languageCode || '') + '|';
            awaitingPostNavBaseline = false;
          }
          return;
        }

        var nativeTargetTrack = pickNativeTargetTrack(tracklist, normTarget);
        if (nativeTargetTrack && nativeTargetTrack.languageCode) {
          if (track.translationLanguage || track.languageCode !== nativeTargetTrack.languageCode || (nativeTargetTrack.vssId && track.vssId !== nativeTargetTrack.vssId)) {
            lastProgrammaticSyncTs = Date.now();
            player.setOption('captions', 'track', nativeTargetTrack);
          }
          lastObservedTrackKey = (nativeTargetTrack.languageCode || '') + '|';
          awaitingPostNavBaseline = false;
          emitTrackUntranslatable(false, player, nativeTargetTrack.languageCode || '');
          emitAsrMismatch(nativeTargetTrack, defaultAudioLang, player, false);
          return;
        }

        // Already auto-translating to the requested target language (require exact match for zh-Hans vs zh-Hant)
        if (!forceRefresh && track.translationLanguage && track.translationLanguage.languageCode) {
          var curTlang = String(track.translationLanguage.languageCode).toLowerCase();
          var alreadyMatched = (baseLower === 'zh')
            ? (curTlang === normLower)
            : (curTlang === normLower || curTlang.split('-')[0] === baseLower);
          if (alreadyMatched) {
            lastObservedTrackKey = (baseTrack.languageCode || '') + '|' + String(track.translationLanguage.languageCode);
            awaitingPostNavBaseline = false;
            emitTrackUntranslatable(false, player, baseTrack.languageCode || '');
            return;
          }
        }

        var transLangs = player.getOption('captions', 'translationLanguages');
        var matchedLang = null;
        if (Array.isArray(transLangs)) {
          for (var j = 0; j < transLangs.length; j++) {
            var item = transLangs[j];
            if (!item || !item.languageCode) continue;
            var itemLower = String(item.languageCode).toLowerCase();
            if (itemLower === normLower) {
              matchedLang = item;
              break;
            }
            if (!matchedLang && baseLower !== 'zh' && itemLower.split('-')[0] === baseLower) {
              matchedLang = item;
            }
          }
        }
        if (!matchedLang) {
          matchedLang = { languageCode: normTarget };
        }

        var nextTrack = Object.assign({}, baseTrack, { translationLanguage: matchedLang });
        var nowSyncTs = Date.now();
        lastProgrammaticSyncTs = nowSyncTs;
        if (forceRefresh && track.translationLanguage && (nowSyncTs - lastForceBounceTs) >= 30000) {
          lastForceBounceTs = nowSyncTs;
          player.setOption('captions', 'track', baseTrack);
        }
        player.setOption('captions', 'track', nextTrack);
        lastObservedTrackKey = (baseTrack.languageCode || '') + '|' + (matchedLang.languageCode || '');
        awaitingPostNavBaseline = false;
        emitTrackUntranslatable(false, player, baseTrack.languageCode || '');
      }
    } catch (e) {}
  }

  function getCurrentVideoId(player) {
    try {
      if (player && typeof player.getVideoData === 'function') {
        var vd = player.getVideoData();
        if (vd && vd.video_id) return String(vd.video_id);
      }
      if (typeof location !== 'undefined') {
        if (location.search) {
          var m = location.search.match(/[?&]v=([^&]+)/);
          if (m && m[1]) return m[1];
        }
        if (location.pathname && location.pathname.indexOf('/shorts/') === 0) {
          return location.pathname.slice(8).split('/')[0] || '';
        }
      }
    } catch (e) {}
    return '';
  }

  function checkManualYouTubeTrackChange() {
    try {
      if (typeof document !== 'undefined' && document.hidden) return;
      var player = findActivePlayer();
      if (!player || typeof player.getOption !== 'function') return;
      if (player.classList && (player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting'))) {
        wasAdShowingInBridge = true;
        return;
      }
      if (wasAdShowingInBridge) {
        wasAdShowingInBridge = false;
        lastNavigateTs = Date.now();
        lastObservedTrackKey = null;
        awaitingPostNavBaseline = true;
        if (pendingAdSyncDetail) {
          var adDetail = pendingAdSyncDetail;
          pendingAdSyncDetail = null;
          applyTrackSync(adDetail);
          return;
        }
      }
      var isMiniNow = isPlayerInMiniplayer(player);
      if (isMiniNow !== wasMiniplayerActive) {
        wasMiniplayerActive = isMiniNow;
        lastNavigateTs = Date.now();
        lastObservedTrackKey = null;
        awaitingPostNavBaseline = true;
        clearManualOffConfirm();
        clearSeekResync();
        pendingSeekResyncLang = '';
      }
      var curVid = getCurrentVideoId(player);
      if (curVid && lastObservedVideoId && curVid !== lastObservedVideoId) {
        lastObservedVideoId = curVid;
        lastNavigateTs = Date.now();
        lastObservedTrackKey = null;
        awaitingPostNavBaseline = true;
        autoSwitchedFromTrack = null;
        userManualTrackOverride = false;
        fallbackFetchedTrackKey = '';
        if (retryTimerId) {
          clearTimeout(retryTimerId);
          retryTimerId = null;
        }
        clearManualOffConfirm();
        clearSeekResync();
        pendingSeekResyncLang = '';
        lastBufferedOriginalCues = null;
        lastBufferedTranslatedCues = null;
        try {
          dispatchBridgeEvent('itl-yt-timedtext-reset', { videoId: curVid });
        } catch (e) {}
      } else if (curVid && !lastObservedVideoId) {
        lastObservedVideoId = curVid;
      }
      if (boundPlayerRef !== player) {
        boundPlayerRef = player;
        lastObservedTrackKey = null;
        if (typeof player.addEventListener === 'function' && !player.__itlApiChangeBound) {
          try {
            player.__itlApiChangeBound = true;
            player.addEventListener('onApiChange', checkManualYouTubeTrackChange);
          } catch (e) {}
        }
      }
      var track = player.getOption('captions', 'track');
      if (!track || !track.languageCode) {
        clearManualOffConfirm();
        if (!awaitingPostNavBaseline || (Date.now() - lastNavigateTs) >= 2500) {
          awaitingPostNavBaseline = false;
          lastObservedTrackKey = '';
        }
        return;
      }
      var tracklistPoll = player.getOption('captions', 'tracklist');
      var allTracksPoll = getAllCaptionTracks(player, tracklistPoll);
      emitTrackLang(track.languageCode, player, false);
      fetchFallbackVodTrackIfNeeded(player, track, false);
      var defaultAudioLang = getDefaultAudioLanguage(player);
      var pollSmartPreview = resolveSmartTrackInBridge({
        captionTracks: allTracksPoll,
        activeTrack: track,
        targetLang: desiredTargetLang || 'en',
        displayMode: desiredDisplayMode || 'default',
        dualRefMode: desiredDualRefMode || 'auto',
        defaultAudioLanguage: defaultAudioLang,
        autoSwitchedFromTrack: autoSwitchedFromTrack,
        userManualOverride: userManualTrackOverride
      });
      emitAsrMismatch(track, defaultAudioLang, player, false, allTracksPoll, pollSmartPreview);
      var tLangRaw = (track.translationLanguage && track.translationLanguage.languageCode) ? String(track.translationLanguage.languageCode) : '';
      var key = String(track.languageCode) + '|' + tLangRaw;
      if (lastObservedTrackKey === null) {
        awaitingPostNavBaseline = false;
        var nowInitTs = Date.now();
        var menuRecentInit = !hasMenuInteractionTracker || (nowInitTs - lastYtMenuInteractionTs) <= YT_MENU_INTERACTION_WINDOW_MS;
        if (!menuRecentInit && desiredSyncMode === 'original' && (tLangRaw || (!userManualTrackOverride && pollSmartPreview && pollSmartPreview.shouldSwitchPlayerTrack))) {
          applyTrackSync({
            mode: 'original',
            targetLang: desiredTargetLang || 'en',
            displayMode: desiredDisplayMode || 'default',
            dualRefMode: desiredDualRefMode || 'auto'
          });
          return;
        }
        if (!menuRecentInit && desiredSyncMode === 'translate' && desiredTargetLang) {
          var expNorm = mapYouTubeLangCode(desiredTargetLang).toLowerCase();
          var gotNorm = String(tLangRaw || '').toLowerCase();
          var gotMatches = expNorm && gotNorm && (expNorm.indexOf('zh') === 0 ? gotNorm === expNorm : gotNorm.split('-')[0] === expNorm.split('-')[0]);
          if (!gotMatches) {
            applyTrackSync({ mode: 'translate', targetLang: desiredTargetLang });
            return;
          }
        }
        if (hasMenuInteractionTracker && lastYtMenuInteractionTs >= lastNavigateTs && (nowInitTs - lastYtMenuInteractionTs) <= YT_MENU_INTERACTION_WINDOW_MS && tLangRaw) {
          var mappedInitTarget = mapFromYouTubeLangCode(tLangRaw);
          if (desiredSyncMode !== 'translate' || mappedInitTarget !== desiredTargetLang) {
            lastObservedTrackKey = key;
            desiredSyncMode = 'translate';
            desiredTargetLang = mappedInitTarget;
            dispatchBridgeEvent('itl-yt-track-changed', {
              isAutoTranslated: true,
              targetLang: mappedInitTarget,
              sourceLang: String(track.languageCode)
            });
            return;
          }
        }
        lastObservedTrackKey = key;
        return;
      }
      if (key === lastObservedTrackKey) return;
      var nowTs = Date.now();
      var recentUserMenuAfterSync = hasMenuInteractionTracker && lastYtMenuInteractionTs >= lastProgrammaticSyncTs && (nowTs - lastYtMenuInteractionTs) <= YT_MENU_INTERACTION_WINDOW_MS;
      if ((!recentUserMenuAfterSync && (nowTs - lastProgrammaticSyncTs) < 1500) || (nowTs - lastNavigateTs) < 2500) return;

      var prevParts = lastObservedTrackKey.split('|');
      var prevBaseLang = prevParts[0] || '';
      var prevHadTrans = Boolean(prevParts[1]);
      lastObservedTrackKey = key;

      if (tLangRaw) {
        var hadRecentMenuClick = !hasMenuInteractionTracker || (nowTs - lastYtMenuInteractionTs) <= YT_MENU_INTERACTION_WINDOW_MS;
        if (!hadRecentMenuClick && desiredSyncMode === 'original') {
          clearManualOffConfirm();
          applyTrackSync({ mode: 'original' });
          return;
        }
        if (!hadRecentMenuClick && desiredSyncMode === 'translate' && desiredTargetLang) {
          var expLate = mapYouTubeLangCode(desiredTargetLang).toLowerCase();
          var gotLate = String(tLangRaw).toLowerCase();
          var lateMatches = expLate && (expLate.indexOf('zh') === 0 ? gotLate === expLate : gotLate.split('-')[0] === expLate.split('-')[0]);
          if (!lateMatches) {
            clearManualOffConfirm();
            applyTrackSync({ mode: 'translate', targetLang: desiredTargetLang });
            return;
          }
          return;
        }
        var mappedManualTarget = mapFromYouTubeLangCode(tLangRaw);
        desiredSyncMode = 'translate';
        desiredTargetLang = mappedManualTarget;
        clearManualOffConfirm();
        dispatchBridgeEvent('itl-yt-track-changed', {
          isAutoTranslated: true,
          targetLang: mappedManualTarget,
          sourceLang: String(track.languageCode)
        });
      } else if (prevHadTrans && prevBaseLang === String(track.languageCode)) {
        if (isSeekGuardActive(player, nowTs)) {
          clearManualOffConfirm();
          scheduleSeekResync(prevParts[1]);
          return;
        }
        clearManualOffConfirm();
        var expectedBaseLang = String(track.languageCode);
        manualOffConfirmTimer = setTimeout(function () {
          manualOffConfirmTimer = null;
          try {
            if (typeof document !== 'undefined' && document.hidden) return;
            var curPlayer = findActivePlayer();
            if (!curPlayer || typeof curPlayer.getOption !== 'function') return;
            if (curPlayer.classList && (curPlayer.classList.contains('ad-showing') || curPlayer.classList.contains('ad-interrupting'))) return;
            var curTs = Date.now();
            if ((curTs - lastProgrammaticSyncTs) < 1500 || (curTs - lastNavigateTs) < 2500) return;
            if (isSeekGuardActive(curPlayer, curTs)) {
              scheduleSeekResync(prevParts[1]);
              return;
            }
            var curTrack = curPlayer.getOption('captions', 'track');
            if (!curTrack || String(curTrack.languageCode || '') !== expectedBaseLang) return;
            var curTlang = (curTrack.translationLanguage && curTrack.translationLanguage.languageCode) ? String(curTrack.translationLanguage.languageCode) : '';
            if (curTlang) return;
            desiredSyncMode = 'original';
            desiredTargetLang = '';
            dispatchBridgeEvent('itl-yt-track-changed', {
              isAutoTranslated: false,
              fromAutoTranslated: true,
              targetLang: '',
              sourceLang: expectedBaseLang
            });
          } catch (e) {}
        }, 1200);
      } else {
        clearManualOffConfirm();
        var isManualLangChange = Boolean(
          prevBaseLang &&
          prevBaseLang !== String(track.languageCode) &&
          (!hasMenuInteractionTracker || (nowTs - lastYtMenuInteractionTs) <= YT_MENU_INTERACTION_WINDOW_MS)
        );
        if (isManualLangChange) {
          userManualTrackOverride = true;
          autoSwitchedFromTrack = null;
          lastBufferedOriginalCues = null;
          fallbackFetchedTrackKey = '';
          dispatchBridgeEvent('itl-yt-track-switched', {
            videoId: curVid || lastObservedVideoId || '',
            lang: mapFromYouTubeLangCode(track.languageCode),
            rawLang: String(track.languageCode || ''),
            isAsr: isAsrTrack(track),
            manualOverride: true,
            onlyAutoEn: Boolean(pollSmartPreview && pollSmartPreview.onlyAutoEn),
            hasJaTrack: Boolean(pollSmartPreview && pollSmartPreview.hasJaTrack),
            romajiAvailable: Boolean(pollSmartPreview && pollSmartPreview.romajiAvailable)
          });
          fetchFallbackVodTrackIfNeeded(player, track, true);
        }
        dispatchBridgeEvent('itl-yt-track-changed', {
          isAutoTranslated: false,
          fromAutoTranslated: false,
          targetLang: '',
          sourceLang: String(track.languageCode)
        });
      }
    } catch (e) {}
  }

  if (typeof setInterval === 'function' && typeof document !== 'undefined') {
    trackPollTimerId = setInterval(checkManualYouTubeTrackChange, 1200);
    if (trackPollTimerId && typeof trackPollTimerId.unref === 'function') {
      trackPollTimerId.unref();
    }
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    hasMenuInteractionTracker = true;
    var markMenuInteraction = function (ev) {
      try {
        var t = (ev && typeof ev.composedPath === 'function' && ev.composedPath()[0]) || (ev && ev.target);
        if (t && typeof t.closest === 'function' && t.closest('.ytp-settings-menu, .ytp-panel-menu, .ytp-popup, .ytp-menuitem, .ytp-settings-button')) {
          lastYtMenuInteractionTs = Date.now();
        }
      } catch (e) {}
    };
    document.addEventListener('pointerdown', markMenuInteraction, true);
    document.addEventListener('click', markMenuInteraction, true);
    document.addEventListener('keydown', function (ev) {
      try {
        if (!ev || ev.altKey || ev.ctrlKey || ev.metaKey) return;
        if (ev.key === 'Enter' || ev.key === ' ') {
          markMenuInteraction(ev);
        }
      } catch (e) {}
    }, true);
    document.addEventListener('seeking', function (ev) {
      if (ev && isTrackedVideoElement(ev.target)) {
        isVideoSeeking = true;
        activeSeekingVideo = ev.target;
        lastSeekTs = Date.now();
        clearManualOffConfirm();
        clearSeekResync();
      }
    }, true);
    document.addEventListener('seeked', function (ev) {
      if (ev && isTrackedVideoElement(ev.target)) {
        if (!activeSeekingVideo || activeSeekingVideo === ev.target) {
          isVideoSeeking = false;
          activeSeekingVideo = null;
        }
        lastSeekTs = Date.now();
        clearManualOffConfirm();
        if (pendingSeekResyncLang) {
          scheduleSeekResync(pendingSeekResyncLang);
        }
      }
    }, true);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && pendingSeekResyncLang && !seekResyncTimer) {
        scheduleSeekResync(pendingSeekResyncLang, 400);
      }
    });
  }
  var onYtNavigateFinish = function () {
    var nowNav = Date.now();
    if ((nowNav - lastNavEventTs) < 50) return;
    lastNavEventTs = nowNav;
    if (retryTimerId) {
      clearTimeout(retryTimerId);
      retryTimerId = null;
    }
    clearManualOffConfirm();
    clearSeekResync();
    emitAsrMismatch(null, '', null, true);
    pendingSeekResyncLang = '';
    isVideoSeeking = false;
    activeSeekingVideo = null;
    lastNavigateTs = nowNav;
    lastSeekTs = 0;
    lastObservedTrackKey = null;
    awaitingPostNavBaseline = true;
    wasMiniplayerActive = false;
    emptyTimedtextStreak = 0;
    var nextVid = getCurrentVideoId(findActivePlayer());
    var isSameVideo = Boolean(nextVid && lastObservedVideoId && nextVid === lastObservedVideoId);
    lastObservedVideoId = nextVid;
    wasAdShowingInBridge = false;
    pendingAdSyncDetail = null;
    boundPlayerRef = null;
    if (!isSameVideo) {
      autoSwitchedFromTrack = null;
      userManualTrackOverride = false;
      fallbackFetchedTrackKey = '';
      lastBufferedOriginalCues = null;
      lastBufferedTranslatedCues = null;
      emitTrackUntranslatable(false, null, '');
      emitTrackLang('', null, true);
      try {
        dispatchBridgeEvent('itl-yt-timedtext-reset', { videoId: lastObservedVideoId || '' });
      } catch (e) {}
    }
  };
  window.addEventListener('yt-navigate-finish', onYtNavigateFinish);
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('yt-navigate-finish', onYtNavigateFinish);
  }

  installTimedtextLimitObserver();

  window.addEventListener('itl-yt-bridge-ready', function () {
    bridgeReadyReceived = true;
    replayEarlyLimitIfActive();
    replayEarlyCuesIfActive();
    if (lastTrackLangDetail) {
      dispatchBridgeEvent('itl-yt-track-lang', lastTrackLangDetail);
    }
    if (lastAsrMismatchDetail && lastAsrMismatchDetail.mismatch) {
      dispatchBridgeEvent('itl-yt-asr-mismatch', lastAsrMismatchDetail);
    }
  });
  window.addEventListener('itl-set-yt-track', function (ev) {
    bridgeReadyReceived = true;
    applyTrackSync(parseBridgeDetail(ev && ev.detail) || { mode: 'original' });
  });
  window.addEventListener('itl-set-caption-track', function (ev) {
    bridgeReadyReceived = true;
    applyTrackSync(parseBridgeDetail(ev && ev.detail) || { mode: 'original' });
  });
  window.addEventListener('itl-reset-yt-track', function () {
    bridgeReadyReceived = true;
    applyTrackSync({ mode: 'original' });
  });
})();
