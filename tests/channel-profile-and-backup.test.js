const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('Per-Channel Auto Profile & Full Backup/Restore (.JSON)', async (t) => {
  global.window = {};
  const common = require('../common.js');

  await t.test('CASE 1: extractChannelInfo detects YouTube /@handle and /channel/UC... links cleanly', () => {
    global.window = { ImmerseTL: {}, ImmerseTL_Common: common };
    Object.keys(require.cache).forEach((k) => {
      if (/ImmerseTL[\\/]content[\\/]channel-profile\.js$/.test(k)) delete require.cache[k];
    });
    const cp = require('../content/channel-profile.js');

    const mockDocHandle = {
      querySelector: (sel) => sel.includes('ytd-watch-metadata')
        ? { getAttribute: () => '/@WutheringWaves?si=123', textContent: '  Wuthering Waves  ' }
        : null
    };
    const info1 = cp.extractChannelInfo(mockDocHandle);
    assert.deepStrictEqual(info1, { key: '@wutheringwaves', name: 'Wuthering Waves' });

    const mockDocId = {
      querySelector: (sel) => sel.includes('ytd-channel-name a[href^="/channel/"]')
        ? { getAttribute: () => '/channel/UC1DCedRgGHBdm81E1llLhOQ', textContent: 'Pekora Ch.' }
        : null
    };
    const info2 = cp.extractChannelInfo(mockDocId);
    assert.deepStrictEqual(info2, { key: 'channel/UC1DCedRgGHBdm81E1llLhOQ', name: 'Pekora Ch.' });
  });

  await t.test('CASE 2: applyProfileForChannel applies pinned channel settings and auto-restores global profile on unpinned channels', () => {
    let stored = {};
    const appliedPatches = [];
    global.window = {
      ImmerseTL: {
        settings: Object.assign({}, common.DEFAULT_SETTINGS, {
          subtitleTheme: 'cinema',
          translateMode: 'default',
          targetLang: 'id',
          channelProfiles: {
            '@pekora': {
              key: '@pekora',
              name: 'Pekora Ch.',
              settings: { subtitleTheme: 'wuwa', translateMode: 'dual', targetLang: 'en' }
            }
          }
        }),
        applySettingsPatch: (patch) => {
          appliedPatches.push(patch);
          Object.assign(global.window.ImmerseTL.settings, patch);
        }
      },
      ImmerseTL_Common: common
    };
    global.chrome = {
      runtime: { id: 'cp-test' },
      storage: { local: { set: (p) => Object.assign(stored, p) } }
    };
    Object.keys(require.cache).forEach((k) => {
      if (/ImmerseTL[\\/]content[\\/]channel-profile\.js$/.test(k)) delete require.cache[k];
    });
    const cp = require('../content/channel-profile.js');

    // Enter pinned channel @pekora -> snapshots global (cinema/default/id) and applies wuwa/dual/en
    const changedPinned = cp.applyProfileForChannel({ key: '@pekora', name: 'Pekora Ch.' });
    assert.strictEqual(changedPinned, true);
    assert.strictEqual(global.window.ImmerseTL.settings.subtitleTheme, 'wuwa');
    assert.strictEqual(global.window.ImmerseTL.settings.translateMode, 'dual');
    assert.strictEqual(global.window.ImmerseTL.settings.targetLang, 'en');
    assert.strictEqual(global.window.ImmerseTL.settings.lastGlobalProfile.subtitleTheme, 'cinema');
    assert.strictEqual(stored.lastGlobalProfile.translateMode, 'default');

    // Navigate to unpinned channel -> auto-restores cinema/default/id and clears lastGlobalProfile
    const changedRestore = cp.applyProfileForChannel({ key: '@techchannel', name: 'Tech Channel' });
    assert.strictEqual(changedRestore, true);
    assert.strictEqual(global.window.ImmerseTL.settings.subtitleTheme, 'cinema');
    assert.strictEqual(global.window.ImmerseTL.settings.translateMode, 'default');
    assert.strictEqual(global.window.ImmerseTL.settings.targetLang, 'id');
    assert.strictEqual(global.window.ImmerseTL.settings.lastGlobalProfile, null);
    assert.strictEqual(stored.lastGlobalProfile, null);
  });

  await t.test('CASE 3: buildBackupPayload & parseBackupPayload bundle presets, glossary, and channelProfiles with strict validation', () => {
    const rawSettings = Object.assign({}, common.DEFAULT_SETTINGS, {
      fontSize: 34,
      subtitleTheme: 'invisible',
      customGlossary: [{ source: '漂泊者', target: 'Rover' }],
      customPresets: { custom_1: { key: 'custom_1', name: 'MyJP', settings: { subtitleTheme: 'wuwa' } } },
      channelProfiles: {
        '@wutheringwaves': {
          key: '@wutheringwaves',
          name: 'Wuthering Waves',
          settings: { subtitleTheme: 'wuwa', translateMode: 'dual', fontSize: 999 }
        }
      }
    });

    const payload = common.buildBackupPayload(rawSettings);
    assert.strictEqual(payload.app, 'ImmerseTL');
    assert.strictEqual(payload.version, 1);

    const parsed = common.parseBackupPayload(JSON.stringify(payload));
    assert.strictEqual(parsed.ok, true);
    assert.strictEqual(parsed.data.fontSize, 34);
    assert.strictEqual(parsed.data.customGlossary[0].target, 'Rover');
    assert.ok(parsed.data.customPresets.custom_1);
    assert.strictEqual(parsed.data.channelProfiles['@wutheringwaves'].settings.translateMode, 'dual');

    // Reject invalid JSON & wrong app schema
    assert.strictEqual(common.parseBackupPayload('{bad json').ok, false);
    assert.strictEqual(common.parseBackupPayload(JSON.stringify({ app: 'OtherExt', data: {} })).ok, false);
  });

  await t.test('CASE 4: popup.html & manifest.json wire Channel Profile card, Backup buttons, and content/channel-profile.js', () => {
    const popupHtml = fs.readFileSync(path.join(__dirname, '../popup.html'), 'utf8');
    assert.ok(popupHtml.includes('id="channelProfileCard"'));
    assert.ok(popupHtml.includes('id="pinChannelBtn"') && popupHtml.includes('id="unpinChannelBtn"'));
    assert.ok(popupHtml.includes('id="exportBackupBtn"') && popupHtml.includes('id="importBackupBtn"'));

    const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../manifest.json'), 'utf8'));
    const scripts = manifest.content_scripts[0].js;
    assert.ok(scripts.includes('content/channel-profile.js'), 'manifest registers content/channel-profile.js');
    assert.ok(scripts.indexOf('content/channel-profile.js') < scripts.indexOf('content/content.js'), 'channel-profile loads before content.js');
  });
});
