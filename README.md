<div align="center">

<img src="assets/icons/icon128.png" alt="ImmerseTL Logo" width="88" height="88" />

# ImmerseTL

**Custom YouTube Subtitle Overlay — 100% Free, No API Keys, Works Everywhere on YouTube**

[![Version](https://img.shields.io/badge/version-2.6.0-ff3333?style=for-the-badge)](https://github.com/Zealotch/ImmerseTL/releases)
[![Chrome MV3](https://img.shields.io/badge/Chrome-Manifest%20V3-1e1e24?style=for-the-badge&logo=googlechrome&logoColor=white)](https://github.com/Zealotch/ImmerseTL/releases)
[![No API Key](https://img.shields.io/badge/100%25%20Free-No%20API%20Key-10b981?style=for-the-badge)](#)
[![Languages](https://img.shields.io/badge/UI-EN%20%7C%20ID%20%7C%20JA%20%7C%20KO%20%7C%20ZH-3b82f6?style=for-the-badge)](#)
[![Unit Tests](https://img.shields.io/badge/tests-361%20passing-22c55e?style=for-the-badge)](#development--testing)

A lightweight Chrome extension that replaces YouTube's default caption box with a customizable subtitle overlay. Built for watching VTuber streams, anime clips, RPG playthroughs, podcasts, and Shorts — with dual-language lines, custom glossaries, game-style themes, and instant translation.

[What's New](#whats-new-in-v26) • [Features](#-core-features) • [19 Themes](#-19-built-in-themes) • [Guides](#-how-to-use) • [Install](#-installation) • [FAQ](#-faq)

</div>

---

## What's New in v2.6

- **History Upgrades:** Floating `▼ Latest` pill when scrolled up, plus per-row `📋` Copy button (copies Dual Romaji + translation or Single/Raw text).
- **Honorific Preservation:** Preserves Japanese & Korean honorifics (`-san`, `-chan`, `-kun`, `-sama`, `-senpai`, `-sensei`, `-nim`, `-ssi`, `さん`, `ちゃん`, `くん`, `様`, `先輩`, `先生`, `님`, `씨`, `선배`) across glossary/translation passes.
- **5 Game Glossary Packs + Auto-Detect:** Accordion packs for **Wuthering Waves**, **Genshin Impact**, **Honkai: Star Rail**, **Zenless Zone Zero**, and **Arknights**, with automatic game pack detection and +260 EN/ID literal-rescue terms.
- **YT Instant Sync & Rate-Limit Pill:** Auto-syncs YouTube CC tracks, self-heals stale tracks, rescues foreign-script leaks, and surfaces a quick "Switch to YT Instant" pill when rate-limited.
- **Smart Max Visible Lines & Bilingual Pre-Segmenter:** `Auto / 2 / 3` line clamping, session source-language lock, 48 KR/JP stream slang normalizations, and Han CN vs JP script detection.
- **Performance & Reliability Overhaul:** O(1) history row caching, compiled glossary regexes, parallel mixed-script rescue, rAF-coalesced observers, Shorts/Live/Fullscreen stability fixes, and modular `popup/` architecture.

### v2.4

- **Speed & Seamlessness Overhaul:** Adaptive cue timers by quality mode (`Fast` 90/260ms, `Balanced` 220/450ms, `Accurate` 350/650ms), skipped `&dt=rm` in Single mode, in-flight request deduplication, and rolling continuation enabled across all player modes.
- **Mixed-Script Rescue:** Automatically detects and rescues untranslated CJK/Hangul fragments inside mixed-language react/livestream cues on both Standalone and Context translation paths.
- **Deep 500+ WuWa Glossary (CN/JP/KR) + Pack Toggle:** Expanded built-in Wuthering Waves lore, regions, bosses, and combat terms across Chinese, Japanese, and Korean with RegExp memoization and a live **Wuthering Waves Pack (`ON`/`OFF`)** toggle.
- **Livestream & Long-Video Reliability:** Multi-window `.caption-window` support, detached/stale overlay self-heal, **Auto-Resume Refresh Timestamp**, `Alt + C` shortcut with anti double-toggle, KR/ID/ZH/EN audio-tag & settings-banner filtering, and **Muted Channels** list UI.

### v2.3 — Translation Quality & Channel Controls

- **Translation Quality Overhaul:** Choose **Balanced (Default)**, **Fast (Live)**, or **Accurate (VOD Context)** with 2-sentence context, ASR noise cleaning (`[Music]`, `♪`, filler stutters), **Context Script-Switch Guard** for multilingual react videos, and **Smart Fragment Smoothing**.
- **Built-in Gaming/Gacha/WuWa Glossary:** 69 built-in JP/CN terms (`鳴潮`/`meichou` → `Wuthering Waves`, Resonator, Echo, Shorekeeper, etc.) inside a collapsible **Built-in** drawer, active in both Google Translate and **Match YouTube CC (Instant)**.
- **Timing & Channel Controls:** **Min Display Hold Time** (`1.5s / 2.5s`), **Subtitle Display Delay** (`+0.25s / +0.5s / +1.0s`), and per-channel **Mute / Unmute** (`🚫 Mute`).
- **Style & Polish:** 5 bundled OFL Game & Anime fonts (`PressStart2P`, `Orbitron`, `Cinzel`, `Bangers`, `Fredoka`), 5 new text gradients (`Emerald`, `Sunset`, `Amethyst`, `Aurora`, `Chrome`), **RPG Typewriter** animation, **Copy Debug Info** button, long dropdown scroll/keyboard nav, cold refresh recovery, and Fullscreen position reset fix.

### v2.2 — Textures, Animations & Per-Mode Sizing

- **Subtitle Textures:** Subtle box overlays — Grain, Scanline, Paper, or Grid.
- **4 New Animations:** Drop-in, Zoom-fade, Type-snap, and Glow-reveal (16 animations total).
- **Solid | ✨ Gradient switcher:** One unified control for Subtitle Text Color with 5 exclusive gradients.
- **Font size per player mode:** Normal, Theater, Fullscreen, and Shorts remember their own size (Fullscreen defaults to +25%).
- **Independent Fullscreen position:** Dragged position in Fullscreen is saved separately; **Reset Position** now resets it too.
- **Fixes:** Text Gradient on the Invisible theme no longer turns dark with Outline & Shadow on.
- **Under the hood:** Popup code split into `popup/` modules.

### v2.1 — Style Pack
- **4 New Themes:** JRPG 16-Bit, Holo-Pop (VTuber), Editorial (A24 Minimal), and Lo-Fi Chalkboard (19 themes total).
- **UI Accent Colors**, **Layout & Shape** controls, **Dual hierarchy**, 3 kinetic animations, and a **Live Feature Preview**.

### v2.0

- **Works on every YouTube player:** Regular Watch videos, Fullscreen, Live Streams, **YouTube Shorts**, **Miniplayer**, and **Home/Search Inline Previews**.
- **Separate Shorts controls:** Your font size (`px`), Single/Dual mode, drag position, and position lock in Shorts are saved separately from regular/Fullscreen videos.
- **Typography Studio & Gradients:** Pick custom font families (or type any local font installed on your PC), tweak font weight & letter spacing, apply 5 text gradients (emojis stay full-color), and auto-color speaker names.
- **3 New Themes:** Added **Visual Novel Classic**, **Sci-Fi Terminal**, and **Manga Speech Bubble** (15 themes total).
- **Shareable Preset & Glossary Codes:** Share your exact subtitle style (`ITL2-P:...`) or glossary (`ITL2-G:...`) as a single copy-paste code.
- **Offline/Rate-Limit Fallback:** If Google Translate temporarily rate-limits your connection, ImmerseTL automatically falls back to Chrome's built-in local `Translator` API (`[Local]`).
- **Faster & Steadier Subtitles:** Quicker cue stabilization, `Match YouTube CC (Instant)` mode, and flicker-free handling for creator-uploaded manual subtitles.

---

## Core Features

| Feature | What it actually does |
| :--- | :--- |
| **Dual Subtitles** | Shows two lines at once: Japanese Romaji or Original CC on top, and your translated language below. You can flip the order (**Translation on Top**) or blur the translation (**Blur-to-Reveal**) for listening practice. |
| **YouTube Shorts & Preview Support** | Automatically adapts layout for vertical Shorts and small hover/miniplayer windows. Shorts keeps its own font size, drag position, Single/Dual toggle, and lock state. |
| **Mini Hover Toolbar** | Hover over the subtitle right on the video to change font size (`A−` / `A+`), switch `Single ↔ Dual`, or lock/unlock position (`🔒`) without opening the popup. |
| **Custom Glossary** | Fix character names or recurring mistranslations (e.g. `漂泊者` / `bleacher` → `Rover`). Add entries in 1 click (`+📖`) straight from Subtitle History, or import/export as JSON. |
| **Typography & Styling** | Control font family, weight (`400–900`), letter spacing, text gradients, speaker name colors, plus dedicated outline & shadow sliders for the **Invisible** theme. |
| **Per-Channel Auto Profile** | Pin a theme, language, and Dual mode to a specific YouTube channel (`📌 Pin`). Other channels automatically return to your default settings. |
| **Subtitle History & Export** | Draggable transcript box with search, clickable `▶ MM:SS` timestamps to jump back to any line, and export to `.TXT`, `.SRT`, or `.JSON`. |
| **Share Codes & Full Backup** | Share styles/glossaries with short codes (`ITL2-P:` / `ITL2-G:`), or back up all settings, presets, glossaries, and pinned channels into a single `.json` file. |
| **5 UI Languages** | Switch the extension interface live between **English**, **Bahasa Indonesia**, **日本語**, **한국어**, and **简体中文**. |

---

## 19 Built-in Themes

<details>
<summary><strong>Click to see all 19 themes & presets</strong></summary>

| Theme | Style |
| :--- | :--- |
| **Standard (Glass)** | Clean dark frosted box with adjustable opacity and blur |
| **Invisible** | No box background — includes dedicated **Text Outline & Shadow** controls (thickness, color, opacity, blur, X/Y offset, strength) |
| **Comic Heist (Persona 5)** | Bold skewed red/black comic frame with 3D shadow |
| **Wuthering Waves** | Minimalist sharp dividers with diamond accents |
| **Metaphor: ReFantazio** | Angled RPG dialogue box with a separate speaker nameplate |
| **Fantasy Scroll (Medieval)** | Parchment box with ornate corners and automatic dark text |
| **Visual Novel Classic** *(v2.0)* | Classic JRPG/VN text box with speaker tab |
| **Sci-Fi Terminal** *(v2.0)* | Monospace HUD frame with subtle terminal glow |
| **Manga Speech Bubble** *(v2.0)* | Halftone comic bubble with dark ink text |
| **Cinema** | Classic movie subtitle look |
| **Neon Glow** | Cyberpunk glow synced to your text color |
| **Retro VHS** | Analog monospace TV style |
| **Gaming HUD** | Tactical blue-accented frame |
| **Sakura** | Soft translucent pink frame |
| **Nature** | Calm dark-green frosted panel |
| **JRPG 16-Bit** *(v2.1)* | Pixel-style retro RPG dialogue box |
| **Holo-Pop (VTuber)** *(v2.1)* | Bright holographic pop frame with Dark/Light preview |
| **Editorial (A24 Minimal)** *(v2.1)* | Clean, minimal cinematic text |
| **Lo-Fi Chalkboard** *(v2.1)* | Chalk-on-board classroom look |

Also includes **7 one-click Quick Presets** plus unlimited **Custom Presets** you can save and share.

</details>

---

## How to Use

<details>
<summary><strong>1. Dual Subtitles & Listening Practice</strong></summary>

1. Open the popup → **General** tab → set **Display Mode** to **Dual (Romaji + Translation)**.
2. Choose what appears on the reference line:
   - **Auto:** Shows Romaji for Japanese captions, or Original CC for other languages.
   - **Romaji:** Prefers Japanese Romaji when available.
   - **Original Caption (CC):** Always shows the raw YouTube caption alongside your translation.
3. Optional toggles:
   - **Translation on Top:** Puts the translated line above the reference line.
   - **Blur-to-Reveal:** Blurs the translation until you hover over it.

> **Tip:** Make sure YouTube's own CC menu is set to the video's original language (not YouTube Auto-translate to the same target language), otherwise both lines would be identical and collapse to 1 line.

</details>

<details>
<summary><strong>2. Customizing YouTube Shorts Separately</strong></summary>

- Hover over the subtitle inside any YouTube Short to show the compact toolbar.
- Adjust **`A−` / `A+`**, toggle **`Single ↔ Dual`**, drag the subtitle where you want it, and click **`🔒`** to lock it.
- None of those changes will overwrite your regular Watch or Fullscreen subtitle size, position, or lock state.

</details>

<details>
<summary><strong>3. Fixing Mistranslated Names (Custom Glossary)</strong></summary>

ImmerseTL runs a 2-pass glossary (before and after translation) so character names and terms stay consistent:
- **Fast way:** Turn on **Subtitle History**, hover a line (or highlight a word), and click **`+📖`**.
- **Full manager:** Open Popup → **General** → **Manage** next to Custom Glossary to search, edit, delete, or share/export.

</details>

<details>
<summary><strong>4. Sharing Your Style or Glossary (Share Codes)</strong></summary>

- **Share a style:** Go to **Theme** tab → click **Share** next to Quick Presets to copy an `ITL2-P:...` code.
- **Share a glossary:** Open **Custom Glossary** → click **Share** to copy an `ITL2-G:...` code.
- **Import either one:** Click **Import Code** and paste the code — ImmerseTL auto-detects whether it's a preset or a glossary.

</details>

<details>
<summary><strong>5. Pinning Settings per Channel & Full Backup</strong></summary>

- **Channel Auto Profile:** Open a video from a channel → **General** tab → click **`📌 Pin`**. Next time you watch that channel, your pinned style and language load automatically.
- **Full Backup:** Go to **System** tab → **Export Backup** to save everything into one `.json` file, or **Import Backup** to restore on another browser.

</details>

---

## Installation

Install directly in Chrome, Edge, or Brave in under a minute:

1. Download **`ImmerseTL-v2.2.0.zip`** from the [**Releases**](https://github.com/Zealotch/ImmerseTL/releases) page.
2. Unzip it into a permanent folder (for example `Documents/ImmerseTL`).
3. Open `chrome://extensions/` in your browser.
4. Turn on **Developer mode** (top-right switch).
5. Click **Load unpacked** and pick the extracted folder.
6. Pin **ImmerseTL**, open any YouTube video with **CC** turned on, and you're set.

---

## Shortcuts & Controls

| Action | How |
| :--- | :--- |
| **Switch Custom ↔ Original YouTube CC** | `Alt + S` *(change anytime in `chrome://extensions/shortcuts`)* |
| **Quick Resize / Single↔Dual / Lock** | Hover over the subtitle to open the **Mini Hover Toolbar** |
| **Move Subtitles** | Drag & drop inside the video (or anywhere on screen with **Free-Floating Mode**) |
| **Jump to a Line** | Click any `▶ MM:SS` timestamp in **Subtitle History** |

---

## FAQ

<details>
<summary><strong>Why does a video with no CC button not show subtitles?</strong></summary>

ImmerseTL reads YouTube's caption track without paid speech-to-text AI servers. If a video or livestream has no CC track enabled by YouTube/the creator, there is no text source to translate.

</details>

<details>
<summary><strong>What is "Match YouTube CC (Instant)"?</strong></summary>

Selecting **Match YouTube CC (Instant)** in Target Language (or turning on **Bypass Google**) displays YouTube's caption text immediately with zero translation delay — great if you only want custom styling/themes on captions that are already in your language.

</details>

<details>
<summary><strong>Why did a subtitle show a `[Local]` or `[Original]` badge?</strong></summary>

If Google Translate temporarily rate-limits requests, ImmerseTL first tries Chrome's built-in local `Translator` API (`[Local]`). If that isn't available for the language pair, it cleanly shows the original caption (`[Original]`) instead of freezing or going blank.

</details>

---

## Development & Testing

Zero-bundler Chrome Manifest V3 extension with an automated Node.js unit test suite (**242 tests**):

```bash
# Run all unit tests (Node.js 18+)
npm test
```

> **Privacy & Limits:** ImmerseTL runs locally in your browser and only sends caption text to Google Translate's public web endpoint (`translate.googleapis.com`) when translation is enabled. No accounts, no tracking, no paid API keys.
