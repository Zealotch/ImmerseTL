const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

function loadFresh(relPath) {
  const full = require.resolve(path.join(__dirname, '..', relPath));
  delete require.cache[full];
  return require(full);
}

test('a) Leading >> single speaker is stripped cleanly without adding dash prefix', () => {
  const prevWin = global.window;
  try {
    global.window = { ImmerseTL: {} };
    const cp = loadFresh('content/caption-processor.js');

    assert.equal(cp.sanitizeSpeakerMarkers('>> Hello world.'), 'Hello world.');
    assert.equal(cp.sanitizeSpeakerMarkers('>>   But   maybe...  '), 'But maybe...');
    assert.equal(cp.sanitizeSpeakerMarkers('>>But maybe...'), 'But maybe...');
    assert.equal(cp.sanitizeSpeakerMarkers('>> >> Double leading marker.'), 'Double leading marker.');
    assert.equal(cp.sanitizeSpeakerMarkers('>>'), '');
    assert.equal(cp.sanitizeSpeakerMarkers('>>   '), '');
    assert.equal(cp.cleanCaptionPunctuation('>>  Hello   world .  '), 'Hello world.');
  } finally {
    global.window = prevWin;
  }
});

test('b) Mid-cue >> speaker switch splits into clean - A\\n- B dialogue lines', () => {
  const prevWin = global.window;
  try {
    global.window = { ImmerseTL: {} };
    const cp = loadFresh('content/caption-processor.js');

    assert.equal(
      cp.sanitizeSpeakerMarkers(">> You're not a villain. >> I'm just rich."),
      "- You're not a villain.\n- I'm just rich."
    );
    assert.equal(
      cp.sanitizeSpeakerMarkers("You're not a villain. >> I'm just rich."),
      "- You're not a villain.\n- I'm just rich."
    );
    assert.equal(
      cp.sanitizeSpeakerMarkers("You're not a villain.>> I'm just rich."),
      "- You're not a villain.\n- I'm just rich."
    );
    assert.equal(
      cp.sanitizeSpeakerMarkers(">>  Wait a second.   >>   No,   keep going!  "),
      "- Wait a second.\n- No, keep going!"
    );
    // Idempotent when already sanitized
    assert.equal(
      cp.sanitizeSpeakerMarkers("- You're not a villain.\n- I'm just rich."),
      "- You're not a villain.\n- I'm just rich."
    );
    assert.equal(
      cp.cleanCaptionPunctuation(">> You're not a villain. >> I'm just rich."),
      "- You're not a villain.\n- I'm just rich."
    );
  } finally {
    global.window = prevWin;
  }
});

test('c) Multiple >> speaker switches in a single cue (3+ speakers)', () => {
  const prevWin = global.window;
  try {
    global.window = { ImmerseTL: {} };
    const cp = loadFresh('content/caption-processor.js');

    assert.equal(
      cp.sanitizeSpeakerMarkers('>> First speaker. >> Second speaker. >> Third speaker.'),
      '- First speaker.\n- Second speaker.\n- Third speaker.'
    );
    assert.equal(
      cp.sanitizeSpeakerMarkers('>> Wait. >> What? >> Look over there! >> Run!'),
      '- Wait.\n- What?\n- Look over there!\n- Run!'
    );
    // Existing leading dashes inside segments are not duplicated
    assert.equal(
      cp.sanitizeSpeakerMarkers('>> - Yes. >> - No.'),
      '- Yes.\n- No.'
    );
  } finally {
    global.window = prevWin;
  }
});

test('d) 2-line pager & Dual Mode respect dialogue boundaries without overflowing 2 lines', () => {
  const prevWin = global.window;
  try {
    global.window = { ImmerseTL: { settings: { voiceSyncExtension: true } } };
    loadFresh('content/caption-processor.js');
    const vs = loadFresh('content/voice-sync.js');

    // Short 2-speaker dialogue (1 line each) stays together as 2 lines on 1 page
    const shortDlg = "- You're not a villain.\n- I'm just rich.";
    const shortPages = vs.splitIntoTimedPages(shortDlg, 1000, 4000, { maxLatinChars: 88 });
    assert.equal(shortPages.length, 1);
    assert.equal(shortPages[0].text, shortDlg);

    // Long 2-speaker dialogue (> 2 visual lines combined) breaks cleanly at speaker boundary
    const longDlg = "- You really think you can walk in here and take over everything?\n- I didn't come here to ask for your permission at all.";
    const longPages = vs.splitIntoTimedPages(longDlg, 1000, 7000, { maxLatinChars: 88 });
    assert.equal(longPages.length, 2);
    assert.equal(longPages[0].text, '- You really think you can walk in here and take over everything?');
    assert.equal(longPages[1].text, "- I didn't come here to ask for your permission at all.");
    assert.deepEqual(longPages[0].lineRange, [0, 0]);
    assert.deepEqual(longPages[1].lineRange, [1, 1]);

    // 3-speaker dialogue never overflows 2 lines on any page
    const threeDlg = '- Wait a minute.\n- What happened?\n- Look at the screen!';
    const threePages = vs.splitIntoTimedPages(threeDlg, 0, 6000, { maxLatinChars: 88 });
    assert.equal(threePages.length, 2);
    assert.equal(threePages[0].text, '- Wait a minute.\n- What happened?');
    assert.equal(threePages[1].text, '- Look at the screen!');
    for (const p of threePages) {
      assert.ok(p.text.split('\n').length <= 2, 'Each page must stay within 2 lines');
    }

    // Dual Mode splits medium-long 2-speaker lines at speaker boundary for readability
    const dualDlg = '- We should probably check the northern ridge.\n- Agreed, move out before sunset.';
    const dualPages = vs.splitIntoTimedPages(dualDlg, 0, 5000, { maxLatinChars: 88, isDual: true });
    assert.equal(dualPages.length, 2);
    assert.equal(dualPages[0].text, '- We should probably check the northern ridge.');
    assert.equal(dualPages[1].text, '- Agreed, move out before sunset.');

    // createPostTranslationPagePlan preserves short 2-line dialogue without flattening
    assert.equal(vs.createPostTranslationPagePlan(shortDlg), null);
    const postPlan = vs.createPostTranslationPagePlan(longDlg);
    assert.ok(postPlan && postPlan.steps.length === 2);
    assert.equal(postPlan.steps[0].text, '- You really think you can walk in here and take over everything?');
    assert.equal(postPlan.steps[1].text, "- I didn't come here to ask for your permission at all.");
  } finally {
    global.window = prevWin;
  }
});

test('e) CJK/Japanese >> markers sanitize cleanly for both leading and mid-cue switches', () => {
  const prevWin = global.window;
  try {
    global.window = { ImmerseTL: {} };
    const cp = loadFresh('content/caption-processor.js');

    assert.equal(cp.sanitizeSpeakerMarkers('>> おはようございます。'), 'おはようございます。');
    assert.equal(cp.sanitizeSpeakerMarkers('>>おはようございます。'), 'おはようございます。');
    assert.equal(
      cp.sanitizeSpeakerMarkers('>> ありがとう。>> どういたしまして。'),
      '- ありがとう。\n- どういたしまして。'
    );
    assert.equal(
      cp.sanitizeSpeakerMarkers('ありがとう>>どういたしまして'),
      '- ありがとう\n- どういたしまして'
    );
    assert.equal(
      cp.sanitizeSpeakerMarkers('>> 안녕하세요. >> 반갑습니다.'),
      '- 안녕하세요.\n- 반갑습니다.'
    );
  } finally {
    global.window = prevWin;
  }
});

test('f) Technical content (>>> Python REPL, x>>2, cin>>x, >>=) is preserved untouched', () => {
  const prevWin = global.window;
  try {
    global.window = { ImmerseTL: {} };
    const cp = loadFresh('content/caption-processor.js');

    assert.equal(cp.sanitizeSpeakerMarkers('>>> print("hello")'), '>>> print("hello")');
    assert.equal(cp.sanitizeSpeakerMarkers('Try >>> 1 + 2 in Python'), 'Try >>> 1 + 2 in Python');
    assert.equal(cp.sanitizeSpeakerMarkers('Compute x>>2 for fast division'), 'Compute x>>2 for fast division');
    assert.equal(cp.sanitizeSpeakerMarkers('Read input with cin>>x in C++'), 'Read input with cin>>x in C++');
    assert.equal(cp.sanitizeSpeakerMarkers('Use a >>= 1 to shift in place'), 'Use a >>= 1 to shift in place');
    assert.equal(cp.cleanCaptionPunctuation('Shift x>>2 and cin>>x'), 'Shift x>>2 and cin>>x');
  } finally {
    global.window = prevWin;
  }
});

test('g) Zero >> leaks into translation payloads & speaker separation is preserved after translation', async () => {
  const prevWin = global.window;
  const prevChrome = global.chrome;
  try {
    const sentPayloads = [];
    global.window = {
      ImmerseTL: {
        settings: {
          translateMode: 'dual',
          dualTopTrack: 'auto',
          translationQuality: 'balanced',
          glossaryEnabled: false
        }
      }
    };
    loadFresh('content/caption-processor.js');
    global.chrome = {
      runtime: {
        lastError: null,
        sendMessage(msg, cb) {
          if (msg && msg.action === 'fetchTranslation') {
            sentPayloads.push(msg.text);
            const map = {
              "Hello world.": { translation: "Halo dunia.", romaji: "", sourceLang: "en" },
              "You're not a villain.": { translation: "Kamu bukan penjahat.", romaji: "", sourceLang: "en" },
              "I'm just rich.": { translation: "Aku cuma kaya.", romaji: "", sourceLang: "en" },
              "悪役じゃない。": { translation: "I'm not a villain.", romaji: "Akuyaku ja nai.", sourceLang: "ja" },
              "金持ちなだけだ。": { translation: "I'm just rich.", romaji: "Kanemochi na dake da.", sourceLang: "ja" }
            };
            const hit = map[msg.text] || { translation: msg.text, romaji: '', sourceLang: 'en' };
            cb({ success: true, ...hit });
            return;
          }
          cb({ success: false });
        }
      }
    };

    const tr = loadFresh('content/translator.js');
    tr.clearCache();

    // 1. Leading >> single speaker
    const resSingle = await tr.fetchTranslation('>> Hello world.', 'id');
    assert.equal(resSingle.translation, 'Halo dunia.');

    // 2. Mid-cue >> two speakers -> translated independently, dialogue separation preserved
    const resDualSpeaker = await tr.fetchTranslation(">> You're not a villain. >> I'm just rich.", 'id');
    assert.equal(resDualSpeaker.translation, "- Kamu bukan penjahat.\n- Aku cuma kaya.");

    // 3. Japanese Dual Mode mid-cue >> -> preserves Romaji & Translation dialogue lines
    const resJp = await tr.fetchTranslation('>> 悪役じゃない。>> 金持ちなだけだ。', 'en');
    assert.equal(resJp.translation, "- I'm not a villain.\n- I'm just rich.");
    assert.equal(resJp.romaji, "- Akuyaku ja nai.\n- Kanemochi na dake da.");

    // Verify 0 >> markers ever appeared in any outgoing translation payload
    assert.equal(sentPayloads.length, 5);
    for (const payload of sentPayloads) {
      assert.equal(payload.includes('>>'), false, `Unexpected >> in translation payload: ${payload}`);
    }
  } finally {
    global.window = prevWin;
    global.chrome = prevChrome;
  }
});

test('VOD voice-sync sanitizes json3 >> cues and never stitches across speaker change boundaries', () => {
  const prevWin = global.window;
  try {
    global.window = {
      ImmerseTL: {
        settings: { voiceSyncExtension: true, translationQuality: 'accurate' }
      }
    };
    loadFresh('content/caption-processor.js');
    const vs = loadFresh('content/voice-sync.js');

    vs.resetCues('vid-spk-1');
    vs.ingestTimedtextCues({
      videoId: 'vid-spk-1',
      isTranslated: false,
      isLive: false,
      replace: true,
      cues: [
        { s: 1000, d: 1500, t: ">> You're not a villain" },
        { s: 2600, d: 1500, t: ">> I'm just rich." },
        { s: 5000, d: 1500, t: ">> Wait for me" },
        { s: 6600, d: 1500, t: "at the station." }
      ]
    });

    const upcoming = vs.getUpcomingVodCues(10, 0);
    assert.equal(upcoming.length, 4);
    for (const cue of upcoming) {
      assert.equal(cue.text.includes('>>'), false, `Unexpected >> in VOD cue: ${cue.text}`);
    }
    assert.equal(upcoming[0].text, "You're not a villain");
    assert.equal(upcoming[1].text, "I'm just rich.");

    // Must NOT stitch Cue 0 + Cue 1 because Cue 1 starts with >> (speaker change)
    const mockVid1 = { currentTime: 1.2, playbackRate: 1, paused: false, ended: false, readyState: 4, duration: 100 };
    const noStitch = vs.resolveStitchedVodCue({
      mode: 'extension',
      captionText: "You're not a villain",
      isLive: false,
      video: mockVid1
    });
    assert.equal(noStitch, null);

    // Must STILL stitch Cue 2 + Cue 3 because Cue 3 is same speaker continuing
    const mockVid2 = { currentTime: 5.2, playbackRate: 1, paused: false, ended: false, readyState: 4, duration: 100 };
    const stitched = vs.resolveStitchedVodCue({
      mode: 'extension',
      captionText: 'Wait for me',
      isLive: false,
      video: mockVid2
    });
    assert.ok(stitched && stitched.cueCount === 2);
    assert.equal(stitched.stitchedText, 'Wait for me at the station.');
  } finally {
    global.window = prevWin;
  }
});

test('cue-stabilizer preserves \\n dialogue line breaks when emitting sanitized mid-cue >> captions', () => {
  const prevWin = global.window;
  try {
    const emitted = [];
    global.window = {
      ImmerseTL: {
        settings: { translationQuality: 'fast', useNativeTranslation: false },
        overlay: {
          updateCustomSubtitle(text, force, animate, bypass) {
            if (!bypass) emitted.push(text);
          }
        }
      }
    };
    loadFresh('content/caption-processor.js');
    const cs = loadFresh('content/cue-stabilizer.js');
    cs.cleanup();

    cs.process(">> You're not a villain. >> I'm just rich.");
    cs.finalize();

    assert.equal(emitted.length, 1);
    assert.equal(emitted[0], "- You're not a villain.\n- I'm just rich.");
    cs.cleanup();
  } finally {
    global.window = prevWin;
  }
});

test('Dogfooding regression: invisible chars, full-width ＞＞, &gt;&gt;, - >>, punctuation-adjacent >>, and numeric bitwise shifts', () => {
  const prevWin = global.window;
  try {
    global.window = { ImmerseTL: {} };
    const cp = loadFresh('content/caption-processor.js');

    // Invisible / zero-width / bidi / NBSP before >>
    assert.equal(
      cp.sanitizeSpeakerMarkers('\u200B>> similar experience. Something about Flubber turned me on.'),
      'similar experience. Something about Flubber turned me on.'
    );
    assert.equal(cp.sanitizeSpeakerMarkers('\uFEFF>> Hello'), 'Hello');
    assert.equal(cp.sanitizeSpeakerMarkers('\u200E>> Test'), 'Test');
    assert.equal(cp.sanitizeSpeakerMarkers('\u00A0>>\u00A0Hello world'), 'Hello world');

    // Full-width ＞＞, HTML entity &gt;&gt;, - >> Foo, leading ellipsis >>...
    assert.equal(cp.sanitizeSpeakerMarkers('＞＞ Hello world.'), 'Hello world.');
    assert.equal(cp.sanitizeSpeakerMarkers('&gt;&gt; Hello world.'), 'Hello world.');
    assert.equal(cp.sanitizeSpeakerMarkers('A. &gt;&gt; B.'), '- A.\n- B.');
    assert.equal(cp.sanitizeSpeakerMarkers('- >> Foo'), '- Foo');
    assert.equal(cp.sanitizeSpeakerMarkers('>>...as a villain.'), '...as a villain.');
    assert.equal(cp.sanitizeSpeakerMarkers('>>同様の経験があります。'), '同様の経験があります。');

    // Multiline \n>> ...
    assert.equal(
      cp.sanitizeSpeakerMarkers('Line one\n>> Line two'),
      'Line one\nLine two'
    );

    // Technical bitwise shifts with spaces remain untouched
    assert.equal(cp.sanitizeSpeakerMarkers('8 >> 2 equals 2'), '8 >> 2 equals 2');
    assert.equal(cp.sanitizeSpeakerMarkers('Compute x >> 2 in C'), 'Compute x >> 2 in C');
    assert.equal(cp.sanitizeSpeakerMarkers('>>> print("ok")'), '>>> print("ok")');
    assert.equal(cp.sanitizeSpeakerMarkers('x>>2 and cin>>x'), 'x>>2 and cin>>x');
    assert.equal(cp.sanitizeSpeakerMarkers('a >>= 1'), 'a >>= 1');
  } finally {
    global.window = prevWin;
  }
});

test('Dogfooding regression: Dual Mode & mirror echoing >> are both sanitized cleanly', async () => {
  const prevWin = global.window;
  const prevChrome = global.chrome;
  try {
    const sentPayloads = [];
    global.window = {
      ImmerseTL: {
        settings: {
          translateMode: 'dual',
          dualTopTrack: 'original',
          translationQuality: 'balanced',
          glossaryEnabled: false
        }
      }
    };
    loadFresh('content/caption-processor.js');
    global.chrome = {
      runtime: {
        lastError: null,
        sendMessage(msg, cb) {
          if (msg && msg.action === 'fetchTranslation') {
            sentPayloads.push(msg.text);
            // Simulate mirror echoing >> back in Japanese translation
            cb({
              success: true,
              translation: '>>同様の経験があります。フラッパーについての何かが私を興奮させました。',
              romaji: '',
              sourceLang: 'en'
            });
            return;
          }
          cb({ success: false });
        }
      }
    };
    const tr = loadFresh('content/translator.js');
    tr.clearCache();

    const res = await tr.fetchTranslation('\u200B>> similar experience. Something about Flubber turned me on.', 'ja');
    assert.equal(sentPayloads.length, 1);
    assert.equal(sentPayloads[0].includes('>>'), false);
    assert.equal(res.translation.includes('>>'), false);
    assert.equal(res.translation, '同様の経験があります。フラッパーについての何かが私を興奮させました。');
  } finally {
    global.window = prevWin;
    global.chrome = prevChrome;
  }
});

