'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const common = require('../common.js');

test('v2.8 DEFAULT_SETTINGS: curated casual-optimal values', () => {
  const d = common.DEFAULT_SETTINGS;

  // Core & Typography
  assert.equal(d.isSubtitleOverlayEnabled, true);
  assert.equal(d.fontSize, 18);
  assert.equal(d.theaterFontSize, null);
  assert.equal(d.fullscreenFontSize, null);
  assert.equal(d.shortsFontSize, 16);
  assert.equal(d.fontFamily, 'vtuber');
  assert.equal(d.fontWeight, 800);
  assert.equal(d.fontColor, '#ffffff');
  assert.equal(d.textGradient, 'none');
  assert.equal(d.speakerColorEnabled, true);

  // Theme, Container & Invisible FX
  assert.equal(d.subtitleTheme, 'invisible');
  assert.equal(d.bgOpacity, 80);
  assert.equal(d.bgBlur, 2);
  assert.equal(d.subtitleMaxWidth, 75);
  assert.equal(d.cinemaScrimEnabled, true);
  assert.equal(d.invisibleFxEnabled, true);
  assert.equal(d.invisibleFxStyle, 'both');
  assert.equal(d.invisibleOutlineWidth, 2);
  assert.equal(d.invisibleOutlineOpacity, 80);
  assert.equal(d.invisibleShadowBlur, 0);
  assert.equal(d.invisibleShadowOffsetX, 2);
  assert.equal(d.invisibleShadowOffsetY, 2);
  assert.equal(d.invisibleShadowStrength, 2);
  assert.equal(d.invisibleShadowOpacity, 100);

  // Translation, Timing & Sync
  assert.equal(d.targetLang, 'en');
  assert.equal(d.translationQuality, 'accurate');
  assert.equal(d.minHoldTime, '2500');
  assert.equal(d.dualRefScale, 80);
  assert.equal(d.voiceSyncExtension, true);
  assert.equal(d.voiceSyncYtInstant, true);

  // Calm Casual UX & Gimmicks OFF
  assert.equal(d.animationLevel, 'subtle');
  assert.equal(d.pendingPulseEnabled, false);
  assert.equal(d.showHistory, false);
  assert.equal(d.showHoverToolbar, false);
  assert.equal(d.isFreeFloating, false);
  assert.equal(d.isPositionLocked, true);
  assert.equal(d.isShortsPositionLocked, true);
  assert.equal(d.wordGlowEnabled, false);
  assert.equal(d.ambientGlowEnabled, false);
  assert.equal(d.autoEmojiEnabled, false);
  assert.equal(d.typewriterEffect, false);
  assert.equal(d.emotionDetection, false);
  assert.equal(d.mangaSfxEnabled, false);
  assert.equal(d.uiAccent, 'red');
});

test('v2.8 DEFAULT_SETTINGS: zero personal data leak guardrails', () => {
  const d = common.DEFAULT_SETTINGS;
  assert.equal(d.autoDetectGlossaryPack, true);
  assert.equal(d.wuwaGlossaryEnabled, false);
  assert.equal(d.genshinGlossaryEnabled, false);
  assert.equal(d.hsrGlossaryEnabled, false);
  assert.equal(d.zzzGlossaryEnabled, false);
  assert.equal(d.arknightsGlossaryEnabled, false);
  assert.deepEqual(d.customGlossary, []);
  assert.deepEqual(d.channelProfiles, {});
  assert.deepEqual(d.disabledChannels, []);
  assert.deepEqual(d.customPresets, {});
  assert.equal(d.activePreset, 'custom');
  assert.equal(d.dragX, 0);
  assert.equal(d.dragY, 0);
  assert.equal(d.historyDragX, 0);
  assert.equal(d.historyDragY, 0);
});

test('v2.8 DEFAULT_SETTINGS: stored user settings override defaults on update', () => {
  const storedUser = {
    fontSize: 32,
    subtitleTheme: 'cinema',
    targetLang: 'id',
    minHoldTime: 'off',
    uiAccent: 'pink',
    wuwaGlossaryEnabled: true
  };
  const merged = Object.assign({}, common.DEFAULT_SETTINGS, storedUser);
  assert.equal(merged.fontSize, 32);
  assert.equal(merged.subtitleTheme, 'cinema');
  assert.equal(merged.targetLang, 'id');
  assert.equal(merged.minHoldTime, 'off');
  assert.equal(merged.uiAccent, 'pink');
  assert.equal(merged.wuwaGlossaryEnabled, true);
  // New unset keys fall back cleanly to defaults
  assert.equal(merged.cinemaScrimEnabled, true);
  assert.equal(merged.translationQuality, 'accurate');
});
