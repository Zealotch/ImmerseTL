# Microsoft Edge Add-ons — Store Listing (v2.7.0)

Copy-paste the fields below into **Microsoft Edge Partner Center**.

---

## Extension Name
`ImmerseTL - YouTube Subtitle Translator`

## Short Description
*(Exact length: **127 / 132** characters)*

`Custom YouTube subtitle overlay with instant translation, Dual Mode, 19 themes, and custom glossaries for Watch, Live & Shorts.`

## Detailed Description
```text
ImmerseTL is a free, lightweight, real-time YouTube subtitle translator and customizable overlay for VODs, Livestreams, and Shorts — with no API key, no login, and zero tracking.

KEY FEATURES
• Dual Translation Engines:
  - TL Extension (Default): Translates YouTube captions directly using Google Translate's public web endpoints with 3-mirror fallback.
  - YT Instant 2-Way Sync: Switch to YouTube's built-in translated CC track with zero delay and a live rate-limit indicator.
  - Automatic Fallback: Gracefully falls back to Chrome's local translator ([Local]) or clean original captions ([Original]) if rate-limited.

• Context-Aware Accuracy:
  - VOD Sentence Lookahead: Stitches split Japanese and Korean sentences into complete lines before translating.
  - Adaptive Voice Sync: Keeps subtitle timing aligned with spoken audio (separate toggles for TL Extension and YT Instant).
  - Dual Mode: Show Japanese Romaji or Original CC alongside your translation, swap order, or use Blur-to-Reveal for listening practice.

• Smart Custom Glossary & Game/VTuber Packs:
  - 2-Pass Glossary enforces character names, terminology, and ASR fixes before and after translation.
  - Optional built-in packs with Auto-Detect for Wuthering Waves, Genshin Impact, Honkai: Star Rail, Zenless Zone Zero, and Arknights.
  - Export, import (.json), or share glossaries using compact codes.

• 19 Themes & Full Customization:
  - Glass, Invisible (outline & shadow sliders), Cinema, Neon Glow, Retro VHS, Sci-Fi Terminal, Comic Heist (Persona 5), Wuthering Waves, Metaphor: ReFantazio, Manga Speech Bubble, Visual Novel Classic, JRPG 16-Bit, and more.
  - Free-floating drag, Mini Hover Toolbar, Dynamic Video Ambient Glow, and independent layouts for Watch, Fullscreen, Shorts, and Miniplayer.

• Interactive History & Channel Profiles:
  - Searchable transcript panel with click-to-seek timestamps and 1-click export (.TXT, .SRT, .JSON).
  - Pin preferred theme, language, and mode per YouTube channel.
  - 5 UI languages: English, Bahasa Indonesia, 日本語, 한국어, and 简体中文.

PRIVACY
ImmerseTL has no private server, no analytics, no telemetry, and no account requirement. All settings and glossaries are stored locally in your browser.
```

## Primary Category
- **Primary:** `Accessibility`
- **Alternative:** `Productivity`

## Search Terms (7 / 7)
1. `youtube subtitle translator`
2. `dual subtitles`
3. `youtube captions`
4. `japanese romaji subtitles`
5. `vtuber translator`
6. `anime subtitles`
7. `custom subtitle overlay`

## URLs
- **Privacy Policy URL:** `https://github.com/Zealotch/ImmerseTL/blob/main/docs/PRIVACY.md`
- **Website URL:** `https://github.com/Zealotch/ImmerseTL`
- **Support URL:** `https://github.com/Zealotch/ImmerseTL/issues`

## Notes for Certification (Microsoft Reviewers)
```text
ImmerseTL requires NO login, NO account, and NO API key to test.

How to test:
1. Open any YouTube video (VOD, Livestream, or Shorts) that has Closed Captions (CC) available.
2. Turn ON YouTube's CC button inside the video player.
3. Click the ImmerseTL icon in the browser toolbar to switch Target Language, Display Mode (Single / Dual), or Theme. The custom subtitle overlay updates live on the video.

Permissions justification:
- storage: Stores user preferences, themes, presets, custom glossaries, and pinned channel profiles locally on the device.
- host_permissions (*://*.youtube.com/*): Reads active YouTube caption text and displays the customizable subtitle overlay and transcript history panel.
- host_permissions (*://translate.googleapis.com/*, *://clients5.google.com/*, *://translate.google.com/*): Sends active caption text directly to Google Translate public web endpoints (multi-mirror fallback) when TL Extension translation mode is enabled. No developer-owned servers or analytics are used.
```
