const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

test('Xray-safe bridge helpers serialize and parse payloads in yt-track-bridge, voice-sync, and settings', () => {
  const bridge = read('content/yt-track-bridge.js');
  const voiceSync = read('content/voice-sync.js');
  const settings = read('content/settings.js');

  assert.match(bridge, /function dispatchBridgeEvent\(name, detail\)/);
  assert.match(bridge, /JSON\.stringify\(detail\)/);
  assert.match(bridge, /parseBridgeDetail\(ev && ev\.detail\)/);
  assert.match(voiceSync, /function parseBridgeDetail\(raw\)/);
  assert.match(voiceSync, /ingestTimedtextCues\(detail\)/);
  assert.match(settings, /function parseBridgeDetail\(raw\)/);
  assert.match(settings, /function serializeBridgeDetail\(detail\)/);
  assert.match(settings, /detail:\s*serializeBridgeDetail\(/);

  // Verify no raw object CustomEvent dispatch remains in yt-track-bridge.js
  const rawDispatches = bridge.match(/window\.dispatchEvent\(new CustomEvent\([^)]*detail:\s*\{/g) || [];
  assert.equal(rawDispatches.length, 0);
});

test('caption-processor dedupeRollingPhraseOverlap removes repeated rolling phrases without breaking normal text', () => {
  global.window = {};
  delete require.cache[require.resolve('../content/caption-processor.js')];
  require('../content/caption-processor.js');
  const { dedupeRollingPhraseOverlap } = global.window.ImmerseTL.captionProcessor;

  assert.equal(typeof dedupeRollingPhraseOverlap, 'function');
  assert.equal(
    dedupeRollingPhraseOverlap("They don't have much power, but they don't have Together with the disaster."),
    "They don't have much power, but Together with the disaster."
  );
  assert.equal(
    dedupeRollingPhraseOverlap('Hello world, this is a normal subtitle line.'),
    'Hello world, this is a normal subtitle line.'
  );
});

test('overlay.js performs in-place soft update for prefix/rolling extensions', () => {
  const overlay = read('content/overlay.js');
  assert.match(overlay, /nextNorm\.startsWith\(prevNorm\)/);
  assert.match(overlay, /prevNorm\.length >= 8 && nextNorm\.includes\(prevNorm\)/);
});

test('styles.css applies balanced readable width and overflow wrapping', () => {
  const css = read('styles.css');
  assert.match(css, /max-width:\s*min\(82%,\s*980px\)/);
  assert.match(css, /max-width:\s*min\(100%,\s*46ch\)/);
  assert.match(css, /overflow-wrap:\s*break-word/);
  assert.match(css, /text-wrap:\s*balance/);
});

test('popup.html, popup.css, and Firefox manifest patch match cross-browser polish rules', () => {
  const html = read('popup.html');
  const css = read('popup.css');
  const patch = JSON.parse(read('build/manifest.firefox.patch.json'));

  assert.equal(html.includes('<span>▶</span>'), false);
  assert.equal(html.includes('>▾<'), false);
  assert.match(css, /#invisibleFxGroup \.ifx-title\s*\{[^}]*font-size:\s*12px;/s);
  assert.match(css, /body\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;/s);
  assert.match(css, /\.tab-panel\.active\s*\{[^}]*flex:\s*1 1 auto;[^}]*min-height:\s*0;[^}]*overflow-y:\s*auto;/s);
  assert.deepEqual(patch.browser_specific_settings.gecko.data_collection_permissions, {
    required: ['none']
  });
});
