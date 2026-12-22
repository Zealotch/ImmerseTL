<div align="center">

<img src="assets/icons/icon128.png" alt="ImmerseTL Logo" width="88" height="88" />

# ImmerseTL

**Real-time YouTube subtitle translator & customizable overlay for VODs, Livestreams & Shorts — 100% Free, No API Key, No Login, Zero Tracking.**

[![Latest Release](https://img.shields.io/badge/release-v2.7.0-ff3333?style=for-the-badge)](https://github.com/Zealotch/ImmerseTL/releases/latest)
[![Manifest V3](https://img.shields.io/badge/Manifest%20V3-Chrome%20%7C%20Edge%20%7C%20Brave-1e1e24?style=for-the-badge&logo=googlechrome&logoColor=white)](#quick-installation)
[![License](https://img.shields.io/badge/license-MIT-10b981?style=for-the-badge)](LICENSE)
[![Unit Tests](https://img.shields.io/badge/tests-501%20passing-22c55e?style=for-the-badge)](#development--testing)
[![Downloads](https://img.shields.io/github/downloads/Zealotch/ImmerseTL/total?style=for-the-badge&color=6366f1)](https://github.com/Zealotch/ImmerseTL/releases)
[![Microsoft Edge Add-ons](https://img.shields.io/badge/Microsoft_Edge-Add--ons-0078D7?style=for-the-badge)](https://microsoftedge.microsoft.com/addons/detail/immersetl/bleaclaplnjncckadmfnbioaagfmjmdd)

**[Download ImmerseTL v2.7.0 (.zip)](https://github.com/Zealotch/ImmerseTL/releases/latest)**

[Quick Installation](#quick-installation) • [Features](#features) • [FAQ](#faq)

</div>

---

<p align="center"><img src="docs/screenshots/Screenshot%202026-12-21%20183711.png" alt="ImmerseTL custom subtitle overlay on YouTube" width="820" /></p>

## Why ImmerseTL? (Before vs After)

| Problem with Default YouTube CC | With ImmerseTL |
| :--- | :--- |
| YouTube ASR mishears names (`脅迫者` / *"blackmailer"*) | Fixed to **`Rover`** via Scoped Game Glossary & ASR Rescue |
| Japanese/Korean SOV sentences split across 2–3 lines | Stitched into full sentences before translation (VOD Sentence Lookahead) |
| Native YouTube auto-translate stalls or delays | Dual Engine: TL Extension (3-mirror fallback) + YT Instant 2-Way Sync |
| Rigid default caption box | 19 Themes, Glassmorphism, Ambient Glow, Speaker Nameplate & Free-Floating Drag |

---

## Quick Installation

### Option 1: Install from Microsoft Edge Add-ons (Recommended — 1-Click)

Install directly from the official store with automatic updates:

**[Get ImmerseTL on Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/immersetl/bleaclaplnjncckadmfnbioaagfmjmdd)**

### Option 2: Manual ZIP Install (Chrome, Brave, Opera, Edge)

Works on **Chrome, Edge, Brave, and Opera** in under a minute:

1. Download **`ImmerseTL-v2.7.0.zip`** from the [**Latest Release**](https://github.com/Zealotch/ImmerseTL/releases/latest) page.
2. Extract the ZIP into a permanent folder (for example `Documents/ImmerseTL`).
3. Open `chrome://extensions/` and turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked**, select the extracted folder, and open any YouTube video with **CC** enabled.

> **Updating from an older version?** Overwrite the contents of your extracted folder with the new ZIP, then click **Reload** on the ImmerseTL card in `chrome://extensions/`.

<p align="center"><img src="docs/screenshots/Screenshot%202026-12-21%20181948.png" alt="Enable Developer mode and click Load unpacked in chrome://extensions" width="820" /></p>

---

## Features

### 1. Dual Translation Engines
- **TL Extension (Default):** Translates YouTube captions directly using Google Translate's public web endpoint with 3-mirror resilience — free and with zero API keys.
- **YT Instant 2-Way Sync:** Switch to YouTube's built-in translated CC track with zero translation delay and a live rate-limit indicator right next to the toggle.
- **Automatic Fallbacks:** If Google Translate temporarily rate-limits your network, ImmerseTL falls back to Chrome's built-in local translator (`[Local]`) or clean original captions (`[Original]`).
- **3 Quality Modes:** Pick **Fast** for fast-paced livestreams, **Balanced** for everyday watching, or **Accurate** for rolling multi-sentence context on VODs.

<p align="center"><img src="docs/screenshots/popup-main.png" alt="ImmerseTL control panel popup" width="320" /></p>

### 2. Precision & Context-Aware Accuracy
- **VOD Sentence Lookahead:** Automatically stitches split Japanese and Korean lines back into complete sentences before translating.
- **Adaptive Voice Sync:** Keeps subtitles smoothly aligned with spoken audio using separate toggles for TL Extension and YT Instant.
- **Dual-Language Lines & Listening Practice:** Display Romaji or Original CC alongside your translation, flip **Translation on Top**, or enable **Blur-to-Reveal**.
- **Clean Captions:** Filters out `[Music]`, `♪`, filler stutters, and YouTube settings banners automatically.

### 3. Smart Glossary & Game/VTuber Packs
- **2-Pass Custom Glossary:** Enforces character names, terms, and recurring fixes both before and after translation.
- **Optional Built-in Packs:** Toggleable specialty packs (with **Auto-Detect**) for Wuthering Waves, Genshin Impact, Honkai: Star Rail, Zenless Zone Zero, and Arknights.
- **1-Click Capture from History:** Hover any line in Subtitle History and click **`+📖`** to save a term straight into your glossary.
- **Share & Import:** Search, edit, import/export `.json`, or share glossaries using compact `ITL2-G:...` codes.

### 4. Immersive Customization
- **19 Built-in Themes & Presets:** Choose from clean glass, cinema, comic, terminal, chalkboard, and RPG dialogue frames, plus 7 Quick Presets and unlimited Custom Presets.
- **Fine-Tuned Styling:** Adjust bundled/local fonts, gradients, box textures, **Invisible** outline & shadow sliders, animations, and **Dynamic Video Ambient Glow**.
- **Works Across Every YouTube Player:** Watch, Theater, Fullscreen, Live Streams, Shorts, Miniplayer, and Inline Previews — each remembers its own font size, position, and lock state (`🔒`).
- **Mini Hover Toolbar:** Hover any subtitle directly on the video to resize (`A−` / `A+`), switch `Single ↔ Dual`, or lock/unlock position.

| Wuthering Waves | Metaphor: ReFantazio |
| :---: | :---: |
| <img src="docs/screenshots/Screenshot%202026-12-21%20181806.png" alt="Wuthering Waves theme" width="100%" /> | <img src="docs/screenshots/Screenshot%202026-12-21%20181826.png" alt="Metaphor: ReFantazio theme" width="100%" /> |
| **Manga Speech Bubble** | **Comic Heist (Persona 5)** |
| <img src="docs/screenshots/Screenshot%202026-12-21%20181910.png" alt="Manga Speech Bubble theme" width="100%" /> | <img src="docs/screenshots/Screenshot%202026-12-21%20182023.png" alt="Comic Heist (Persona 5) theme" width="100%" /> |

### 5. Interactive History & Channel Profiles
- **Draggable Transcript History:** Search live and past captions, jump back with clickable **`▶ MM:SS`** timestamps, snap to **`▼ Latest`**, or copy any line with **`📋`**.
- **Multi-Format Export:** Save full transcripts as **`.TXT`**, **`.SRT`**, or **`.JSON`** in one click.
- **Per-Channel Profiles:** **`📌 Pin`** a preferred theme, language, and mode per channel, or **`🚫 Mute`** channels where you don't want custom subtitles.
- **5 UI Languages & Full Backup:** Switch live between **English, Bahasa Indonesia, 日本語, 한국어, and 简体中文**, and back up all settings in one `.json` file.

---

<details>
<summary><strong>What's New in v2.7.0</strong></summary>

- **Adaptive Voice Sync (Extension & YT Instant):** Passive voice-to-text timing sync with independent toggles (word-level for TL Extension, cue-level for YT Instant).
- **Precision Translation Pipeline:** VOD Full-Sentence Lookahead (*Sentence Stitcher*), Typed Semantic Placeholders, Pro-Drop Context Window for JP/KR, pure-Kana JP Dual Mode Romaji, and ground-truth YouTube track language detection.
- **Smarter Glossary & ASR Rescue:** Scoped ASR Aliases for YouTube homophone drift (e.g. `脅迫者` / `Blackmailer` → `Rover`), Zero-GC Fuzzy Proper-Noun Rescue, optional Katakana `ー` tolerance, Indonesian `-nya/-ku/-mu` suffix support, and automatic glossary on speaker tags & theme nameplates.
- **YT Instant 2-Way Sync & Rate-Limit Guard:** 429/403/empty-200 limit indicator near the YT Instant toggle plus stability fixes for DVR seek, video switching, Shorts, and Miniplayer.

</details>

<details>
<summary><strong>19 Built-in Subtitle Themes</strong></summary>

| Theme | Style |
| :--- | :--- |
| **Standard (Glass)** | Clean dark frosted box with adjustable opacity and blur |
| **Invisible** | No box background — includes dedicated **Text Outline & Shadow** controls |
| **Cinema** | Classic widescreen movie subtitle look |
| **Editorial (A24 Minimal)** | Clean, refined minimalist typography |
| **Neon Glow** | Cyberpunk glow synced to your text color |
| **Retro VHS** | Analog monospace TV style |
| **Sci-Fi Terminal** | Monospace HUD frame with subtle terminal glow |
| **Lo-Fi Chalkboard** | Warm chalk-on-board classroom aesthetic |
| **Sakura** | Soft translucent pink frame |
| **Nature** | Calm dark-green frosted panel |
| **Gaming HUD** | Tactical blue-accented frame |
| **Comic Heist (Persona 5)** | Bold skewed red/black comic frame with 3D shadow |
| **Wuthering Waves** | Minimalist sharp dividers with diamond accents |
| **Metaphor: ReFantazio** | Angled RPG dialogue box with a separate speaker nameplate |
| **Fantasy Scroll (Medieval)** | Parchment box with ornate corners and automatic dark text |
| **Visual Novel Classic** | Classic narrative text box with speaker tab |
| **Manga Speech Bubble** | Halftone comic bubble with dark ink text |
| **JRPG 16-Bit** | Pixel-style retro RPG dialogue box |
| **Holo-Pop (VTuber)** | Bright holographic pop frame with Dark/Light preview |

Also includes **7 one-click Quick Presets** plus unlimited **Custom Presets** you can save and share via `ITL2-P:...` codes.

</details>

<details>
<summary><strong>Technical Architecture & Precision Pipeline</strong></summary>

Built as a **zero-bundler Manifest V3** extension (vanilla JS/CSS/HTML) with modular content scripts and a passive `MAIN`-world bridge (`content/yt-track-bridge.js`):

- **VOD Sentence Stitcher (`content/voice-sync.js`, `content/overlay.js`):** Passively reads YouTube `json3` cue timelines via binary search to stitch split VOD SOV sentences (up to 2–3 cues within safe duration/gap/speaker bounds) and reuse active stitch windows to avoid duplicate translation requests.
- **Typed Semantic Placeholders (`common.js`, `content/translator.js`):** Replaces proper nouns with synthetic PascalCase placeholders (reused per repeated target in a sentence) instead of serial-like tokens so NMT preserves natural JP/KR particles and pronouns.
- **Pro-Drop Context Window & `clients5` Circuit-Breaker (`content/translator.js`):** Relaxes balanced context limits for pro-drop `ja`/`ko` cues, caches context lookups safely by epoch, and applies a 60s cooldown if `clients5-dict` returns merged lines.
- **Pure-Kana JP Dual Mode Romaji (`common.js`):** Local `kanaToRomaji()` handles Hiragana/Katakana digraphs, sokuon, and long vowels so pure-Kana Dual Mode cues can bypass remote romaji mode and use slang normalization + context window.
- **Ground-Truth Track Language Sync (`content/yt-track-bridge.js` → `content/settings.js` → `content/translator.js`):** Broadcasts active CC track language to break ties on short pure-Kanji cues without overriding explicit mixed-script detection.
- **Scoped ASR Aliases & Zero-GC Fuzzy Proper-Noun Rescue (`data/glossaries.js`, `common.js`):** Per-pack homophone rescue, optional Katakana `ー` matching, Indonesian enclitic/plural handling, cached edit-distance-1 proper-noun rescue, and speaker-tag / nameplate glossary rendering.

</details>

---

## Privacy & Permissions

ImmerseTL has **no private server**, **no analytics or tracking**, **no login**, and **no API key requirement**. Read the [Full Privacy Policy](PRIVACY.md).

| Permission | Why It's Needed |
| :--- | :--- |
| `storage` | Saves your settings, themes, custom glossaries, presets, and pinned channels locally in your browser. |
| `*://*.youtube.com/*` | Displays the subtitle overlay, reads YouTube CC tracks, and integrates with the player. |
| `*://translate.googleapis.com/*`, `*://clients5.google.com/*`, `*://translate.google.com/*` | Sends caption text directly to Google Translate's public web endpoints when translation is active (multi-mirror fallback). |

---

## FAQ

<details>
<summary><strong>Why does a video with no CC button not show subtitles?</strong></summary>

ImmerseTL reads YouTube's caption track locally without paid speech-to-text AI servers. If a video or livestream has no CC track enabled by YouTube or the creator, there is no text source to translate.

</details>

<details>
<summary><strong>What is the difference between TL Extension and YT Instant?</strong></summary>

**TL Extension** translates captions using ImmerseTL's precision pipeline (Sentence Stitcher, Context Window, Dual Romaji, 3-mirror fallback). **YT Instant** switches to YouTube's own translated CC track for zero translation delay — useful if Google Translate is temporarily rate-limiting your network.

</details>

<details>
<summary><strong>Why did a subtitle show a `[Local]` or `[Original]` badge?</strong></summary>

When Google Translate temporarily rate-limits requests, ImmerseTL first tries Chrome's built-in local translator (`[Local]`) and offers a 1-click **"Switch to YT Instant"** pill. If local translation isn't available for that language pair, it cleanly displays the original caption (`[Original]`).

</details>

<details>
<summary><strong>How do I quickly switch between ImmerseTL and original YouTube CC?</strong></summary>

Press **`Alt + C`** (customizable anytime in `chrome://extensions/shortcuts`).

</details>

---

## Development & Testing

Zero-bundler Chrome Manifest V3 extension with **501 passing** Node.js unit tests (Node.js 18+):

```bash
npm test
```

Found a bug or translation issue? [Open a Bug Report](https://github.com/Zealotch/ImmerseTL/issues/new?template=bug_report.md).
