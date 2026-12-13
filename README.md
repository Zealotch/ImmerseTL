<div align="center">

<img src="assets/icons/icon128.png" alt="ImmerseTL Logo" width="88" height="88" />

# ImmerseTL

**Custom YouTube Subtitle Overlay — 100% Free, No API Keys, Works Everywhere on YouTube**

[![Version](https://img.shields.io/badge/version-2.6.0-ff3333?style=for-the-badge)](https://github.com/Zealotch/ImmerseTL/releases)
[![Chrome MV3](https://img.shields.io/badge/Chrome-Manifest%20V3-1e1e24?style=for-the-badge&logo=googlechrome&logoColor=white)](https://github.com/Zealotch/ImmerseTL/releases)
[![No API Key](https://img.shields.io/badge/100%25%20Free-No%20API%20Key-10b981?style=for-the-badge)](#)
[![Languages](https://img.shields.io/badge/UI-EN%20%7C%20ID%20%7C%20JA%20%7C%20KO%20%7C%20ZH-3b82f6?style=for-the-badge)](#)
[![Unit Tests](https://img.shields.io/badge/tests-361%20passing-22c55e?style=for-the-badge)](#development--testing)

A fast, zero-bloat Chrome extension that replaces YouTube's default caption box with a customizable subtitle overlay. Built for everyday YouTube viewing — livestreams, podcasts, documentaries, tutorials, anime, films, and Shorts — with instant translation, dual-language lines, interactive transcripts, custom glossaries, and 19 visual themes.

[What's New](#whats-new-in-v26) • [Everything ImmerseTL Offers](#everything-immersetl-offers) • [19 Themes](#19-built-in-themes) • [How to Use](#how-to-use) • [Install](#installation) • [Shortcuts](#shortcuts--controls) • [FAQ](#faq)

</div>

---

## What's New in v2.6

- **History Panel Upgrades:** Floating **`▼ Latest`** pill appears when scrolled up from live captions to jump back down, plus a per-row **`📋` Copy** button (copies Dual Romaji + translation or Single/Raw text).
- **Honorific Preservation:** Keeps Japanese & Korean honorifics (`-san`, `-chan`, `-kun`, `-sama`, `-senpai`, `-sensei`, `-nim`, `-ssi`, `さん`, `ちゃん`, `くん`, `様`, `先輩`, `先生`, `님`, `씨`, `선배`) intact across translation and glossary passes.
- **YT Instant Sync & Rate-Limit Pill:** Automatically syncs YouTube CC tracks, self-heals stale tracks, rescues untranslated foreign-script leaks, and offers a 1-click **"Switch to YT Instant"** pill if translation is temporarily rate-limited.
- **Smart Max Visible Lines & Bilingual Pre-Segmenter:** `Auto / 2 / 3` line clamping for fast livestreams, session source-language lock, Han CN vs JP script detection, and parallel mixed-language cue segmentation.
- **Modular Glossaries & Auto-Detect Packs:** Searchable glossary drawer with optional auto-detected specialty packs (including 5 toggleable game lore packs) and +260 EN/ID literal-rescue terms.
- **Performance & Reliability Overhaul:** O(1) history row caching, compiled glossary matchers, rAF-coalesced observers, Shorts/Live/Fullscreen stability fixes, and modular `popup/` architecture.

> Looking for earlier releases? See the full changelog on [GitHub Releases](https://github.com/Zealotch/ImmerseTL/releases).

---

## Everything ImmerseTL Offers

| Area | What You Get |
| :--- | :--- |
| **Translation Engine** | Free instant translation (no API keys), 3 quality modes (`Fast`, `Balanced`, `Accurate`), YouTube CC Instant mode, local Chrome fallback, multilingual & mixed-script rescue, and honorific preservation. |
| **Reading Comfort** | Dual-language subtitles (`Auto` / `Romaji` / `Original CC`), **Translation on Top**, **Blur-to-Reveal**, Smart Max Visible Lines (`Auto / 2 / 3`), display hold/delay, and Ad-Break Auto-Shield. |
| **Every YouTube Player** | Watch, Theater, Fullscreen, Live Streams, Shorts, Miniplayer & Inline Previews — with independent font size, drag position, lock (`🔒`), **Free-Floating Mode**, and a **Mini Hover Toolbar**. |
| **Visual Studio** | **19 built-in themes**, 7 Quick Presets + unlimited Custom Presets, custom/local fonts + 5 bundled fonts, 10 text gradients, 4 box textures, 16 animations, Emotion styling, Manga SFX & Ambient Glow. |
| **Glossaries** | 2-pass Custom Glossary, 1-click `+📖` capture from History, JSON import/export, plus optional Auto-Detect specialty packs. |
| **Transcript History** | Draggable panel with instant search, clickable `▶ MM:SS` jump timestamps, floating `▼ Latest` button, per-row `📋` Copy, and `.TXT` / `.SRT` / `.JSON` export. |
| **Controls & Portability** | Per-channel Auto Profile (`📌 Pin`), Muted Channels (`🚫 Mute`), shareable preset/glossary codes (`ITL2-P:` / `ITL2-G:`), full `.JSON` backup/restore, and 5 UI languages. |

### 1. Smart Translation & Accuracy Engine
- **100% Free, Zero API Keys:** Translates YouTube captions directly using Google Translate's public web endpoint with multi-mirror resilience.
- **Automatic Fallbacks:** If Google Translate rate-limits your network, ImmerseTL seamlessly falls back to Chrome's built-in local `Translator` API (`[Local]`), surfaces a quick **"Switch to YT Instant"** pill, or displays the clean original caption (`[Original]`) so subtitles never freeze or go blank.
- **Match YouTube CC (Instant):** Displays YouTube's caption track with zero translation delay — ideal when you only want custom styling, themes, or transcripts on captions already in your language — complete with automatic CC track syncing and self-healing.
- **3 Translation Quality Modes:** Switch between **Fast (Live)** for minimal latency, **Balanced (Default)** for everyday viewing, or **Accurate (VOD Context)** with 2-sentence rolling context.
- **Multilingual & Mixed-Script Intelligence:**
  - **Bilingual Pre-Segmenter & Mixed-Script Rescue:** Detects and translates mixed JP+CN, KR+CN, or KR+JP cues cleanly without dropping half the sentence.
  - **Session Source-Language Lock & Han CN/JP Detection:** Prevents random language misdetection mid-video.
  - **ASR Noise & Audio-Tag Filtering:** Automatically cleans `[Music]`, `♪`, filler stutters, and YouTube settings banners across EN/JP/KR/ID/ZH.
  - **Honorific Preservation & Stream Slang Normalization:** Keeps JP/KR honorifics intact and normalizes common conversational slang.

### 2. Dual Subtitles & Reading Comfort
- **Dual-Language Lines:** Show **Auto** (Romaji for Japanese, Original CC for other languages), **Romaji**, or **Original Caption (CC)** alongside your translated line.
- **Flexible Layout:** Flip line order with **Translation on Top** or enable **Blur-to-Reveal** (translation stays blurred until hover) for active listening practice.
- **Smart Max Visible Lines:** Cap live captions to `Auto`, `2`, or `3` lines so rapid speech never floods the screen.
- **Timing & Sync Controls:** Fine-tune **Min Display Hold Time** (`1.5s / 2.5s`) and **Subtitle Display Delay** (`+0.25s / +0.5s / +1.0s`).
- **Ad-Break Auto-Shield & Auto-Resume:** Automatically hides stale captions during YouTube ads and remembers your playback timestamp across page refreshes on long videos.

### 3. Works Everywhere on YouTube (Per-Mode Memory)
- **Full Player Coverage:** Works across **Watch**, **Theater**, **Fullscreen**, **Live Streams**, **YouTube Shorts**, **Miniplayer**, and **Home/Search Inline Previews**.
- **Independent Sizing per Mode:** Normal, Theater, Fullscreen (defaults to `+25%`), and Shorts each remember their own font size.
- **Independent Drag Position & Lock:** Drag subtitles anywhere inside the player — or anywhere on screen with **Free-Floating Mode**. Watch, Fullscreen, and Shorts keep separate saved positions and lock states (`🔒`).
- **Mini Hover Toolbar:** Hover over the subtitle directly on the video to adjust font size (`A−` / `A+`), toggle `Single ↔ Dual`, or lock/unlock position without opening the popup.

### 4. Visual Studio: 19 Themes, Typography & Effects
- **19 Built-in Themes + 7 Quick Presets + Unlimited Custom Presets:** From clean minimalist glass and cinema styles to bold comic, terminal, chalkboard, and RPG dialogue frames.
- **Typography Studio:** Pick from curated presets, **5 bundled OFL fonts** (`PressStart2P`, `Orbitron`, `Cinzel`, `Bangers`, `Fredoka`), or any local font installed on your PC; adjust font weight (`400–900`) and letter spacing.
- **Solid | ✨ Gradient Text Colors:** Unified text color switcher with 10 built-in gradients (emojis stay full-color), auto-colored speaker names, and dedicated **Outline & Shadow** sliders on the **Invisible** theme.
- **Textures & Kinetic Effects:** 4 subtle box textures (**Grain**, **Scanline**, **Paper**, **Grid**), **16 subtitle animations** (including RPG Typewriter), **Emotion-Aware Styling**, **Manga SFX**, **Dynamic Video Ambient Glow** synced to video colors, and automatic `prefers-reduced-motion` support.
- **Live Preview & UI Accent Colors:** Preview themes, textures, and animations live inside the popup with customizable popup accent colors.

### 5. Custom Glossary & Optional Built-in Packs
- **2-Pass Custom Glossary:** Runs both before and after translation so names, technical jargon, brand terms, and recurring mistranslations always come out right.
- **1-Click Glossary Capture:** Add any word or phrase straight from Subtitle History with `+📖`, or manage, search, import, and export entries in the Glossary Drawer.
- **Optional Built-in Specialty Packs:** Includes toggleable packs (with **Auto-Detect** so they only activate on matching videos) for Wuthering Waves, Genshin Impact, Honkai: Star Rail, Zenless Zone Zero, and Arknights.

### 6. Interactive Subtitle History & Transcript Export
- **Draggable Transcript Panel:** Review live and past lines in a floating, minimizable panel without leaving the video.
- **Fast Navigation & Copy:** Instant keyword search, clickable **`▶ MM:SS`** timestamps to jump straight to any line, floating **`▼ Latest`** button when scrolled up, and per-row **`📋` Copy** button (Dual or Single/Raw).
- **Multi-Format Export:** Export full transcripts to **`.TXT`**, **`.SRT`**, or **`.JSON`** in one click.

### 7. Per-Channel Automation, Portability & Localization
- **Per-Channel Auto Profile (`📌 Pin`):** Pin a specific theme, target language, and Dual mode to any YouTube channel; other channels automatically revert to your defaults.
- **Muted Channels (`🚫 Mute`):** Silence custom subtitles on specific channels and manage your muted list anytime.
- **Share Codes & Full Backup:** Share styles (`ITL2-P:...`) or glossaries (`ITL2-G:...`) as copy-paste codes, or back up and restore all settings, presets, glossaries, and pinned channels in one `.json` file.
- **5 UI Languages & Diagnostics:** Switch the interface live between **English**, **Bahasa Indonesia**, **日本語**, **한국어**, and **简体中文**, plus 1-click **Copy Debug Info** for troubleshooting.

---

## 19 Built-in Themes

<details>
<summary><strong>Click to see all 19 built-in themes</strong></summary>

| Theme | Style |
| :--- | :--- |
| **Standard (Glass)** | Clean dark frosted box with adjustable opacity and blur |
| **Invisible** | No box background — includes dedicated **Text Outline & Shadow** controls (thickness, color, opacity, blur, X/Y offset, strength) |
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

> **Tip:** Keep YouTube's native CC menu on the video's original language (not YouTube Auto-translate to the same target language) so Dual Mode has two distinct lines to display.

</details>

<details>
<summary><strong>2. Customizing YouTube Shorts Separately</strong></summary>

- Hover over the subtitle inside any YouTube Short to show the compact toolbar.
- Adjust **`A−` / `A+`**, toggle **`Single ↔ Dual`**, drag the subtitle where you want it, and click **`🔒`** to lock it.
- Shorts settings never overwrite your regular Watch, Theater, or Fullscreen size, position, or lock state.

</details>

<details>
<summary><strong>3. Fixing Mistranslated Names & Terms (Custom Glossary)</strong></summary>

ImmerseTL runs a 2-pass glossary (before and after translation) so names, jargon, and terms stay consistent:
- **Fast way:** Turn on **Subtitle History**, hover any line (or highlight a word), and click **`+📖`**.
- **Full manager:** Open Popup → **General** → **Manage** next to Custom Glossary to search, edit, delete, toggle optional built-in packs, or share/export.

</details>

<details>
<summary><strong>4. Subtitle History, Copy & Export</strong></summary>

- Toggle **Subtitle History** from the popup to open the floating transcript box.
- Click any **`▶ MM:SS`** badge to jump back to that exact moment in the video.
- Click **`📋`** on any row to copy that line (copies both lines in Dual Mode).
- When scrolled up reading earlier lines, click **`▼ Latest`** to snap back to live captions.
- Export the full transcript anytime as **`.TXT`**, **`.SRT`**, or **`.JSON`**.

</details>

<details>
<summary><strong>5. Sharing Your Style or Glossary (Share Codes)</strong></summary>

- **Share a style:** Go to **Theme** tab → click **Share** next to Quick Presets to copy an `ITL2-P:...` code.
- **Share a glossary:** Open **Custom Glossary** → click **Share** to copy an `ITL2-G:...` code.
- **Import either one:** Click **Import Code** and paste — ImmerseTL auto-detects whether it's a preset or a glossary.

</details>

<details>
<summary><strong>6. Pinning Settings, Muting Channels & Full Backup</strong></summary>

- **Channel Auto Profile:** Open a video from any channel → **General** tab → click **`📌 Pin`**. Next time you visit that channel, your pinned style and language load automatically.
- **Mute Channel:** Click **`🚫 Mute`** to keep ImmerseTL inactive on a specific channel (manage muted channels from the popup anytime).
- **Full Backup:** Go to **System** tab → **Export Backup** to save everything into one `.json` file, or **Import Backup** to restore on another browser.

</details>

---

## Installation

Install directly in Chrome, Edge, or Brave in under a minute:

1. Download **`ImmerseTL-v2.6.0.zip`** from the [**Releases**](https://github.com/Zealotch/ImmerseTL/releases) page.
2. Unzip it into a permanent folder (for example `Documents/ImmerseTL`).
3. Open `chrome://extensions/` in your browser.
4. Turn on **Developer mode** (top-right switch).
5. Click **Load unpacked** and select the extracted folder.
6. Pin **ImmerseTL**, open any YouTube video with **CC** turned on, and you're ready to go.

---

## Shortcuts & Controls

| Action | How |
| :--- | :--- |
| **Switch Custom ↔ Original YouTube CC** | `Alt + C` *(customize anytime in `chrome://extensions/shortcuts`)* |
| **Quick Resize / Single↔Dual / Lock** | Hover over the subtitle to open the **Mini Hover Toolbar** |
| **Move Subtitles** | Drag & drop inside the video (or anywhere on screen with **Free-Floating Mode**) |
| **Jump to / Copy a Line** | Click `▶ MM:SS` to seek or `📋` to copy inside **Subtitle History** |

---

## FAQ

<details>
<summary><strong>Why does a video with no CC button not show subtitles?</strong></summary>

ImmerseTL reads YouTube's caption track locally without paid speech-to-text AI servers. If a video or livestream has no CC track enabled by YouTube or the creator, there is no text source to translate.

</details>

<details>
<summary><strong>What is "Match YouTube CC (Instant)"?</strong></summary>

Selecting **Match YouTube CC (Instant)** in Target Language (or enabling **Bypass Google**) displays YouTube's caption text immediately with zero translation delay — great if you only want custom themes, typography, or transcript tools on captions already in your language.

</details>

<details>
<summary><strong>Why did a subtitle show a `[Local]` or `[Original]` badge?</strong></summary>

If Google Translate temporarily rate-limits requests, ImmerseTL first tries Chrome's built-in local `Translator` API (`[Local]`) and offers a 1-click **"Switch to YT Instant"** pill. If local translation isn't available for that language pair, it cleanly displays the original caption (`[Original]`) instead of freezing or going blank.

</details>

---

## Development & Testing

Zero-bundler Chrome Manifest V3 extension (vanilla JS/CSS/HTML) with an automated Node.js unit test suite (**361 tests**):

```bash
# Run all unit tests (Node.js 18+)
npm test
```

> **Privacy & Limits:** ImmerseTL runs 100% locally in your browser and only sends caption text to Google Translate's public web endpoint (`translate.googleapis.com`) when translation is enabled. No accounts, no analytics, no tracking, and no paid API keys.
