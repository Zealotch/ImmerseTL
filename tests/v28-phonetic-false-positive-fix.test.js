'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const glossaries = require('../data/glossaries.js');
const phoneticRescue = require('../src/glossary/phonetic-rescue.js');

const ROOT = path.resolve(__dirname, '..');
const ALL_PACK_IDS = glossaries.GLOSSARY_PACK_REGISTRY.map((p) => p.id);

test('Phonetic rescue blocks Rinascita false positive on narimashita & Japanese polite verbs', () => {
  const cases = [
    'bangumi ni narimashita ga chuusen kyanpeen o shoukai shitai to omoimasu',
    'arimashita',
    'orimashita',
    'wakarimashita',
    'owarimashita',
    'yarimashita',
    'itashimashita',
    'shimashita',
    'deshita',
    'kudasai',
    'onegaishimasu'
  ];
  for (const romaji of cases) {
    const matches = phoneticRescue.findPhoneticLoreMatches(romaji, ALL_PACK_IDS, glossaries.GLOSSARY_PACK_REGISTRY);
    assert.equal(matches.length, 0, `Unexpected match for "${romaji}": ${JSON.stringify(matches)}`);
  }
});

test('Phonetic rescue: 0 false positives across 20 everyday Japanese livestream sentences on all packs', () => {
  const corpus = [
    'minasan konbanwa kyou mo haishin o hajimetai to omoimasu',
    'chotto matte kudasai ne ima junbi shiteimasu',
    'arigatou gozaimasu hontou ni ureshii desu',
    'kore wa sugoi desu ne bikkuri shimashita',
    'tsugi no koonaa ni ikimashou',
    'shiraberu koto ga dekimashita',
    'mousugu jikan ni narimasu',
    'komento yonde imasu yo',
    'saigo made mite kurete arigatou',
    'ashita mo yoroshiku onegaishimasu',
    'koko kara ga honban desu',
    'jissai ni tameshite mimashita',
    'nanika shitsumon ga areba kaite kudasai',
    'chotto oto ga chiisai kamo shiremasen',
    'ima daijoubu desu ka kikoemasu ka',
    'sorosoro owari ni shimashou',
    'mata raishuu oai shimashou',
    'hontou ni tasukarimashita',
    'douga no gaiyouran o goran kudasai',
    'channeru touroku mo onegaishimasu'
  ];
  for (const line of corpus) {
    const matches = phoneticRescue.findPhoneticLoreMatches(line, ALL_PACK_IDS, glossaries.GLOSSARY_PACK_REGISTRY);
    assert.equal(matches.length, 0, `False positive on "${line}": ${JSON.stringify(matches)}`);
  }
});

test('Phonetic rescue preserves true positives (hyouhakusha/kyohakusha -> Rover, standalone rinashita/rinashida -> Rinascita)', () => {
  const rover1 = phoneticRescue.findPhoneticLoreMatches('kyohakusha ga kita', ['wuwa'], glossaries.GLOSSARY_PACK_REGISTRY);
  assert.equal(rover1.length > 0 && rover1[0].target === 'Rover', true);

  const rover2 = phoneticRescue.findPhoneticLoreMatches('hyouhakusha desu', ['wuwa'], glossaries.GLOSSARY_PACK_REGISTRY);
  assert.equal(rover2.length > 0 && rover2[0].target === 'Rover', true);

  const rina1 = phoneticRescue.findPhoneticLoreMatches('rinashita e ikou', ['wuwa'], glossaries.GLOSSARY_PACK_REGISTRY);
  assert.equal(rina1.length > 0 && rina1[0].target === 'Rinascita', true);

  const rina2 = phoneticRescue.findPhoneticLoreMatches('rinashida no machi', ['wuwa'], glossaries.GLOSSARY_PACK_REGISTRY);
  assert.equal(rina2.length > 0 && rina2[0].target === 'Rinascita', true);
});

test('translator.js no longer appends raw "(${topMatch.target})" hint to query', () => {
  const src = fs.readFileSync(path.join(ROOT, 'content/translator.js'), 'utf8');
  assert.equal(src.includes('`${effectiveQueryText} (${topMatch.target})`'), false);
});
