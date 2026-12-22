const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const debouncedStorage = require('../src/storage/debounced-storage.js');
const selectors = require('../src/dom/selectors.js');
const localStats = require('../src/stats/local-fun-facts.js');
const locales = require('../locales.js');

const ROOT = path.resolve(__dirname, '..');

test('Stage 3: Transcript History keeps MAX_HISTORY=5000 and DEFAULT_RENDER_WINDOW=60 while wiring selectors', () => {
  const historySrc = fs.readFileSync(path.join(ROOT, 'content/history.js'), 'utf8');
  assert.match(historySrc, /const MAX_HISTORY = 5000;/);
  assert.match(historySrc, /const DEFAULT_RENDER_WINDOW = 60;/);
  assert.match(historySrc, /ImmerseTL_Selectors/);
});

test('Stage 3: debounced-storage consolidates 20 rapid writes into 1 and flushes immediately on demand', async () => {
  const calls = [];
  const writer = debouncedStorage.createDebouncedStorageWriter({
    storageSet: (patch) => calls.push(patch),
    delayMs: 30,
    bindLifecycle: false
  });
  for (let i = 1; i <= 20; i++) {
    writer.write({ fontSize: i });
  }
  assert.equal(calls.length, 0);
  assert.equal(writer.hasPending(), true);

  await new Promise((r) => setTimeout(r, 60));
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], { fontSize: 20 });
  assert.equal(writer.hasPending(), false);

  writer.write({ bgOpacity: 80 });
  assert.equal(writer.flush(), true);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1], { bgOpacity: 80 });
});

test('Stage 3: selectors.js uses primary selector and falls back cleanly when primary is missing', () => {
  const fakeDocPrimary = {
    querySelector: (sel) => (sel === '#movie_player' ? { id: 'movie_player' } : null)
  };
  assert.deepEqual(selectors.queryFirst('player', fakeDocPrimary), { id: 'movie_player' });

  const fakeDocFallback = {
    querySelector: (sel) => (sel === '#shorts-player' ? { id: 'shorts-player' } : null)
  };
  assert.deepEqual(selectors.queryFirst('player', fakeDocFallback), { id: 'shorts-player' });
});

test('Stage 3: local-fun-facts batches increments in memory, flushes merged totals, and resets cleanly', async () => {
  let stored = { linesTranslated: 10, sentencesStitched: 2, loreRescued: 1 };
  let writes = 0;
  const tracker = localStats.createLocalStatsTracker({
    storageGet: async () => ({ [localStats.STORAGE_KEY]: { ...stored } }),
    storageSet: (obj) => {
      writes++;
      stored = obj[localStats.STORAGE_KEY];
    },
    autoFlush: false
  });

  tracker.increment('linesTranslated', 5);
  tracker.increment('sentencesStitched', 3);
  tracker.increment('loreRescued', 2);
  assert.equal(writes, 0);

  await tracker.flush();
  assert.equal(writes, 1);
  assert.deepEqual(stored, { linesTranslated: 15, sentencesStitched: 5, loreRescued: 3 });

  tracker.reset();
  assert.deepEqual(stored, { linesTranslated: 0, sentencesStitched: 0, loreRescued: 0 });
  tracker.destroy();
});

test('Stage 3: manifest keeps v2.7.0, isolates MAIN vs ISOLATED scripts, and syncs 5 locales', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '2.7.0');
  assert.equal(manifest.content_scripts[0].js.includes('src/dom/selectors.js'), true);
  assert.equal(manifest.content_scripts[0].js.includes('src/stats/local-fun-facts.js'), true);
  assert.equal(manifest.content_scripts[1].world, 'MAIN');
  assert.equal(manifest.content_scripts[1].js.includes('src/dom/selectors.js'), false);

  const langs = ['en', 'id', 'ja', 'ko', 'zh-CN'];
  const keys = ['lblFunFactsTitle', 'lblStatLines', 'lblStatStitched', 'lblStatLore', 'btnResetStats'];
  for (const lang of langs) {
    assert.ok(locales.UI_DICT[lang], `Missing locale ${lang}`);
    for (const k of keys) {
      assert.ok(locales.UI_DICT[lang][k], `Missing ${k} in ${lang}`);
    }
  }
});
