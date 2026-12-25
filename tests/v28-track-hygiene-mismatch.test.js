const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const trackHygiene = require('../src/captions/track-hygiene.js');
const locales = require('../locales.js');

const ROOT = path.resolve(__dirname, '..');

test('Track Hygiene: pickNativeTargetTrack selects native target track and prefers manual over ASR', () => {
  const tracks = [
    { languageCode: 'es', kind: 'asr', vssId: 'a.es' },
    { languageCode: 'en', kind: 'asr', vssId: 'a.en' },
    { languageCode: 'en-US', vssId: '.en-US' }
  ];
  const picked = trackHygiene.pickNativeTargetTrack(tracks, 'en');
  assert.equal(picked.languageCode, 'en-US');

  const asrOnly = trackHygiene.pickNativeTargetTrack([
    { languageCode: 'es', kind: 'asr', vssId: 'a.es' },
    { languageCode: 'en', kind: 'asr', vssId: 'a.en' }
  ], 'en-GB');
  assert.equal(asrOnly.languageCode, 'en');

  assert.equal(trackHygiene.pickNativeTargetTrack([{ languageCode: 'es', kind: 'asr' }], 'en'), null);
});

test('Track Hygiene: rankSourceTrack applies 4-tier priority instead of blindly index 0', () => {
  const tracks = [
    { languageCode: 'fr', kind: 'asr', vssId: 'a.fr' },
    { languageCode: 'en', kind: 'asr', vssId: 'a.en' },
    { languageCode: 'ja', vssId: '.ja' },
    { languageCode: 'en-US', vssId: '.en-US' }
  ];
  assert.equal(trackHygiene.rankSourceTrack(tracks, 'en-US').languageCode, 'en-US');
  assert.equal(trackHygiene.rankSourceTrack(tracks, 'ko').languageCode, 'ja');
  assert.equal(trackHygiene.rankSourceTrack(tracks.slice(0, 2), 'en').languageCode, 'en');
  assert.equal(trackHygiene.rankSourceTrack([tracks[0]], 'de').languageCode, 'fr');
});

test('Track Hygiene: detectAsrLanguageMismatch fires only on ASR with clear audio language mismatch', () => {
  const hit = trackHygiene.detectAsrLanguageMismatch({
    activeTrack: { languageCode: 'es-419', kind: 'asr' },
    defaultAudioLanguage: 'en-US'
  });
  assert.deepEqual(hit, { mismatch: true, activeLang: 'es', audioLang: 'en' });

  const sameLang = trackHygiene.detectAsrLanguageMismatch({
    activeTrack: { languageCode: 'ja', kind: 'asr' },
    defaultAudioLanguage: 'ja-JP'
  });
  assert.equal(sameLang.mismatch, false);

  const manual = trackHygiene.detectAsrLanguageMismatch({
    activeTrack: { languageCode: 'es', vssId: '.es' },
    defaultAudioLanguage: 'en'
  });
  assert.equal(manual.mismatch, false);

  const unknownAudio = trackHygiene.detectAsrLanguageMismatch({
    activeTrack: { languageCode: 'es', kind: 'asr' },
    defaultAudioLanguage: ''
  });
  assert.equal(unknownAudio.mismatch, false);
});

test('Track Hygiene: yt-track-bridge preserves anti double-translation, native-first, and mismatch reset', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '2.8.0');
  assert.equal(manifest.content_scripts[1].world, 'MAIN');
  assert.equal(manifest.content_scripts[1].js.includes('src/captions/track-hygiene.js'), true);
  assert.equal(manifest.content_scripts[1].js.includes('content/yt-track-bridge.js'), true);

  const bridgeSrc = fs.readFileSync(path.join(ROOT, 'content/yt-track-bridge.js'), 'utf8');
  assert.match(bridgeSrc, /pickNativeTargetTrack/);
  assert.match(bridgeSrc, /rankSourceTrack/);
  assert.match(bridgeSrc, /emitAsrMismatch/);
  assert.match(bridgeSrc, /mode === 'original'[\s\S]*?player\.setOption\('captions', 'track', baseTrack\)/);
  assert.match(bridgeSrc, /emitAsrMismatch\(null, '', null, true\)/);

  const langs = ['en', 'id', 'ja', 'ko', 'zh-CN'];
  for (const lang of langs) {
    assert.ok(locales.UI_DICT[lang].msgAsrMismatch, `Missing msgAsrMismatch in ${lang}`);
  }
});
