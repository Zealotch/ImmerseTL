const test = require('node:test');
const assert = require('node:assert');

global.window = { ImmerseTL: {} };
global.document = {
  documentElement: { classList: { add: () => {}, remove: () => {} } },
  body: {},
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => []
};

const overlay = require('../content/overlay.js');

test('Smart Player Controls Avoidance — calculateControlsOffset', async (t) => {
  await t.test('CASE 1: Returns 0 when player has ytp-autohide (controls hidden)', () => {
    const offset = overlay.calculateControlsOffset({
      controlsVisible: false,
      playerBottom: 600,
      controlsHeight: 52,
      overlayBottom: 550,
      currentOffsetY: 0
    });
    assert.strictEqual(offset, 0);
  });

  await t.test('CASE 2: Lifts subtitle when controls are visible and overlay overlaps control bar zone', () => {
    // playerBottom=600, controlsHeight=52, margin=12 -> safeBottom = 536
    // overlayBottom=550 overlaps by 14px -> offset should be -14
    const offset = overlay.calculateControlsOffset({
      controlsVisible: true,
      playerBottom: 600,
      controlsHeight: 52,
      overlayBottom: 550,
      currentOffsetY: 0
    });
    assert.strictEqual(offset, -14);
  });

  await t.test('CASE 3: Does NOT oscillate when already lifted (accounts for currentOffsetY)', () => {
    // Overlay is already shifted by -14 (so rendered overlayBottom is 536)
    const offset = overlay.calculateControlsOffset({
      controlsVisible: true,
      playerBottom: 600,
      controlsHeight: 52,
      overlayBottom: 536,
      currentOffsetY: -14
    });
    assert.strictEqual(offset, -14);
  });

  await t.test('CASE 4: Returns 0 when user dragged subtitle high above the control bar', () => {
    // Subtitle is at top/middle of player (overlayBottom=200 < safeBottom=536)
    const offset = overlay.calculateControlsOffset({
      controlsVisible: true,
      playerBottom: 600,
      controlsHeight: 52,
      overlayBottom: 200,
      currentOffsetY: 0
    });
    assert.strictEqual(offset, 0);
  });

  await t.test('CASE 5: Adapts to smaller player height (e.g. default theater/mini player)', () => {
    // playerBottom=360, controlsHeight=52, margin=12 -> safeBottom = 296
    // overlayBottom=324 -> overlap 28px -> offset = -28
    const offset = overlay.calculateControlsOffset({
      controlsVisible: true,
      playerBottom: 360,
      controlsHeight: 52,
      overlayBottom: 324,
      currentOffsetY: 0
    });
    assert.strictEqual(offset, -28);
  });

  await t.test('CASE 6: Uses default controlsHeight (52px) if controlsHeight is 0 or omitted', () => {
    // playerBottom=600, default 52 + 12 = 64 -> safeBottom = 536
    const offset = overlay.calculateControlsOffset({
      controlsVisible: true,
      playerBottom: 600,
      controlsHeight: 0,
      overlayBottom: 560,
      currentOffsetY: 0
    });
    assert.strictEqual(offset, -24);
  });
});
