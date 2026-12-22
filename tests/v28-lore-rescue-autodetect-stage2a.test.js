const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const glossaries = require('../data/glossaries.js');
const phoneticRescue = require('../src/glossary/phonetic-rescue.js');
const silentAutoDetect = require('../src/glossary/silent-autodetect.js');
const locales = require('../locales.js');

const ROOT = path.resolve(__dirname, '..');

test('Stage 2A: normalizeJpRomaji normalizes long vowels, Kunrei/Hepburn, and punctuation', () => {
  assert.equal(phoneticRescue.normalizeJpRomaji('hyōhakusha'), 'hyohakusha');
  assert.equal(phoneticRescue.normalizeJpRomaji('hyouhakusha'), 'hyohakusha');
  assert.equal(phoneticRescue.normalizeJpRomaji('Kuro-kaigan!'), 'kurokaigan');
  assert.equal(phoneticRescue.normalizeJpRomaji('rinasita'), 'rinashita');
  assert.equal(phoneticRescue.normalizeJpRomaji('si ti tu hu zi'), 'shichitsufuji');
});

test('Stage 2A: findPhoneticLoreMatches rescues 1-2 edit homophones >= 6 chars and rejects short/unrelated words', () => {
  const matches = phoneticRescue.findPhoneticLoreMatches(
    'kyohakusha ga kita',
    ['wuwa'],
    glossaries.GLOSSARY_PACK_REGISTRY
  );
  assert.equal(matches.length > 0, true);
  assert.equal(matches[0].target, 'Rover');
  assert.equal(matches[0].dist <= 2, true);

  const noMatch = phoneticRescue.findPhoneticLoreMatches(
    'kyou wa ii tenki desu ne',
    ['wuwa'],
    glossaries.GLOSSARY_PACK_REGISTRY
  );
  assert.equal(noMatch.length, 0);

  const inactiveMatch = phoneticRescue.findPhoneticLoreMatches(
    'kyohakusha ga kita',
    ['genshin'],
    glossaries.GLOSSARY_PACK_REGISTRY
  );
  assert.equal(inactiveMatch.length, 0);
});

test('Stage 2A: createSessionAsrCache learns in-memory and applies pre-pass replacement', () => {
  const cache = phoneticRescue.createSessionAsrCache();
  assert.equal(cache.size(), 0);
  cache.learn('脅迫者', 'Rover');
  assert.equal(cache.size(), 1);
  const res = cache.applyPrePass('脅迫者が来た');
  assert.equal(res.applied, true);
  assert.equal(res.text, 'Roverが来た');
  cache.clear();
  assert.equal(cache.size(), 0);
});

test('Stage 2A: SilentAutoDetect ignores single signal, activates at >= 2 distinct signals or superUnique, respects dismiss & reset', () => {
  const detector = silentAutoDetect.createSilentAutoDetector({
    registry: glossaries.GLOSSARY_PACK_REGISTRY
  });

  const first = detector.observe('今日の漂泊者は強い', { now: 1000 });
  assert.equal(first.activated, false);
  assert.equal(first.packId, null);

  const second = detector.observe('共鳴者のスキルを使う', { now: 2000 });
  assert.equal(second.activated, true);
  assert.equal(second.packId, 'wuwa');
  assert.equal(second.source, 'subtitle-auto');

  detector.dismiss('wuwa');
  assert.equal(detector.getState().activeAutoPack, null);
  const afterDismiss = detector.observe('鳴潮の配信です', { now: 3000 });
  assert.equal(afterDismiss.activated, false);

  detector.resetSession();
  const afterReset = detector.observe('鳴潮の配信です', { now: 4000 });
  assert.equal(afterReset.activated, true);
  assert.equal(afterReset.packId, 'wuwa');
});

test('Stage 2A: manifest.json keeps v2.7.0 and registers both new modules with active runtime wiring', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '2.7.0');
  const scripts = manifest.content_scripts[0].js;
  assert.equal(scripts.includes('src/glossary/phonetic-rescue.js'), true);
  assert.equal(scripts.includes('src/glossary/silent-autodetect.js'), true);

  const translatorSrc = fs.readFileSync(path.join(ROOT, 'content/translator.js'), 'utf8');
  assert.match(translatorSrc, /ImmerseTL_PhoneticRescue/);
  assert.match(translatorSrc, /findPhoneticLoreMatches/);
  assert.match(translatorSrc, /sessionAsrCache/);

  const channelProfileSrc = fs.readFileSync(path.join(ROOT, 'content/channel-profile.js'), 'utf8');
  assert.match(channelProfileSrc, /ImmerseTL_SilentAutoDetect/);
  assert.match(channelProfileSrc, /dismissAutoPack/);
  assert.match(channelProfileSrc, /cancelVodPrefetch/);
});

test('Stage 2A: locales.js has 5-locale parity for new auto-pack keys', () => {
  const langs = ['en', 'id', 'ja', 'ko', 'zh-CN'];
  const dict = locales.UI_DICT;
  for (const lang of langs) {
    assert.ok(dict[lang], `Missing locale ${lang}`);
    assert.ok(dict[lang].lblAutoPackTag, `Missing lblAutoPackTag in ${lang}`);
    assert.ok(dict[lang].btnDismissAutoPack, `Missing btnDismissAutoPack in ${lang}`);
  }
});
