const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const common = require('../common.js');

const ROOT_DIR = path.join(__dirname, '..');

describe('v2.2 - Auto-Save Font Size per Player Mode & Independent Fullscreen Position', () => {
  it('defaults theaterFontSize/fullscreenFontSize to null and fullscreenDragX/Y to 0, with validation clamping', () => {
    assert.equal(common.DEFAULT_SETTINGS.theaterFontSize, null);
    assert.equal(common.DEFAULT_SETTINGS.fullscreenFontSize, null);
    assert.equal(common.DEFAULT_SETTINGS.fullscreenDragX, 0);
    assert.equal(common.DEFAULT_SETTINGS.fullscreenDragY, 0);

    const valid = common.validateSettings({
      theaterFontSize: 32,
      fullscreenFontSize: 40,
      fullscreenDragX: 24,
      fullscreenDragY: -18
    });
    assert.equal(valid.theaterFontSize, 32);
    assert.equal(valid.fullscreenFontSize, 40);
    assert.equal(valid.fullscreenDragX, 24);
    assert.equal(valid.fullscreenDragY, -18);

    const clamped = common.validateSettings({ theaterFontSize: 99, fullscreenFontSize: 4 });
    assert.equal(clamped.theaterFontSize, 72);
    assert.equal(clamped.fullscreenFontSize, 10);
  });

  it('preserves per-mode font sizes and fullscreen position in Backup/Restore', () => {
    const backup = common.buildBackupPayload({
      theaterFontSize: 30,
      fullscreenFontSize: 38,
      fullscreenDragX: 15,
      fullscreenDragY: -20
    });
    const parsed = common.parseBackupPayload(JSON.stringify(backup));
    assert.equal(parsed.ok, true);
    assert.equal(parsed.data.theaterFontSize, 30);
    assert.equal(parsed.data.fullscreenFontSize, 38);
    assert.equal(parsed.data.fullscreenDragX, 15);
    assert.equal(parsed.data.fullscreenDragY, -20);
  });

  it('wires per-mode font scaling and fullscreen drag isolation across overlay.js, drag.js, and settings.js', () => {
    const overlay = fs.readFileSync(path.join(ROOT_DIR, 'content', 'overlay.js'), 'utf8');
    const drag = fs.readFileSync(path.join(ROOT_DIR, 'content', 'drag.js'), 'utf8');
    const settings = fs.readFileSync(path.join(ROOT_DIR, 'content', 'settings.js'), 'utf8');

    assert.ok(overlay.includes('getActivePlayerMode'));
    assert.ok(overlay.includes('Math.round(base * 1.25)'));
    assert.ok(overlay.includes('fullscreenFontSize'));
    assert.ok(overlay.includes('theaterFontSize'));
    assert.ok(drag.includes('fullscreenDragX'));
    assert.ok(settings.includes('fullscreenDragX'));
    assert.ok(settings.includes('fullscreenFontSize'));
  });
});
