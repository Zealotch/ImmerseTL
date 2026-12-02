const test = require('node:test');
const assert = require('node:assert');

global.window = { ImmerseTL: {} };
const captionProcessor = require('../content/caption-processor.js');

test('Smart Segment Join & Punctuation Cleanup', async (t) => {
  await t.test('CASE 1: Japanese segments are joined WITHOUT inserting spaces', () => {
    const joined = captionProcessor.joinCaptionSegments(['今日は', 'いい天気', 'ですね']);
    assert.strictEqual(joined, '今日はいい天気ですね');
  });

  await t.test('CASE 2: English segments are joined WITH spaces', () => {
    const joined = captionProcessor.joinCaptionSegments(['Hello', 'world']);
    assert.strictEqual(joined, 'Hello world');
  });

  await t.test('CASE 3: Mixed Japanese and English segments keep space between CJK and Latin', () => {
    const joined = captionProcessor.joinCaptionSegments(['これは', 'YouTube', 'です']);
    assert.strictEqual(joined, 'これは YouTube です');
  });

  await t.test('CASE 4: Standalone punctuation segment does not get a leading space', () => {
    const joined = captionProcessor.joinCaptionSegments(['fluctlight', '.', 'like']);
    assert.strictEqual(joined, 'fluctlight. like');
  });

  await t.test('CASE 5: cleanCaptionPunctuation fixes stray spaces before punctuation while preserving decimals', () => {
    assert.strictEqual(
      captionProcessor.cleanCaptionPunctuation('enormous load on the fluctlight . like'),
      'enormous load on the fluctlight. like'
    );
    assert.strictEqual(
      captionProcessor.cleanCaptionPunctuation('Wait , what ? Really !'),
      'Wait, what? Really!'
    );
    assert.strictEqual(
      captionProcessor.cleanCaptionPunctuation('Version 1.0.0 costs 3.5 dollars .'),
      'Version 1.0.0 costs 3.5 dollars.'
    );
  });

  await t.test('CASE 6: caption-source.js DOM integration joins Japanese segments cleanly without spaces', () => {
    let emitted = '';
    global.MutationObserver = class { observe() {} disconnect() {} };
    global.getComputedStyle = () => ({ display: 'block', visibility: 'visible', opacity: '1' });

    const seg1 = { textContent: '夕闇の', contains: () => false };
    const seg2 = { textContent: '珊瑚礁', contains: () => false };
    const targetNode = {
      dataset: {},
      offsetWidth: 300,
      offsetHeight: 50,
      classList: { contains: () => false },
      querySelector: () => null,
      querySelectorAll: (sel) => sel.includes('.ytp-caption-segment') ? [seg1, seg2] : []
    };

    global.document = {
      querySelector: (sel) => sel === 'video' ? {} : null,
      querySelectorAll: (sel) => sel.includes('ytp-caption-window-container') ? [targetNode] : []
    };

    window.ImmerseTL = {
      captionProcessor,
      overlay: {
        updateVisibility: () => {},
        updateCustomSubtitle: (txt) => { emitted = txt; }
      }
    };

    delete require.cache[require.resolve('../content/caption-source.js')];
    require('../content/caption-source.js');

    window.ImmerseTL.captionSource.checkObserver();
    assert.strictEqual(emitted, '夕闇の珊瑚礁');
  });
});
