<div align="center">

<img src="assets/icons/icon128.png" alt="ImmerseTL Logo" width="88" height="88" />

# ⚡ ImmerseTL

**Immersive, Non-AI Custom Subtitle Engine for YouTube & Live Streams**

[![Version](https://img.shields.io/badge/version-1.5.0-ff3333?style=for-the-badge)](https://github.com/Zealotch/ImmerseTL/releases)
[![Chrome MV3](https://img.shields.io/badge/Chrome-Manifest%20V3-1e1e24?style=for-the-badge&logo=googlechrome&logoColor=white)](https://github.com/Zealotch/ImmerseTL/releases)
[![Zero AI](https://img.shields.io/badge/100%25%20Free-No%20API%20Key-10b981?style=for-the-badge)](#)
[![UI Languages](https://img.shields.io/badge/UI-EN%20%7C%20ID%20%7C%20JA%20%7C%20KO%20%7C%20ZH-3b82f6?style=for-the-badge)](#)
[![Unit Tests](https://img.shields.io/badge/tests-216%20passing-22c55e?style=for-the-badge)](#development--testing)

*Transform flickering YouTube captions into a smooth, game-inspired subtitle overlay with Dual Subtitles (Romaji + Translation), Custom Glossary, Per-Channel Auto Profiles, Dynamic Video Ambient Glow, and Timestamped History.*

[✨ Highlights](#-highlights) • [🎨 Themes](#-12-visual-themes--presets) • [📖 Guides](#-deep-dive-guides) • [🚀 Install](#-installation) • [⌨️ Shortcuts](#%EF%B8%8F-shortcuts--controls)

</div>

---

## ✨ Highlights

| Category | What You Get |
| :--- | :--- |
| **🔄 Smart Dual-Subtitles** | 1-click **Romaji + Translation**, customizable reference line (`Auto` / `Romaji` / `Original CC`), **Translation on Top** swap, and **Blur-to-Reveal** listening mode. |
| **📖 Custom Glossary** | Dual-pass glossary engine (Pre-Translate + Post-Translate) to fix character names & mistranslations (e.g. `漂泊者` / `bleacher` → `Rover`), plus **`+📖` Quick-Add** directly from Subtitle History and JSON Export/Import. |
| **📺 Per-Channel Auto Profile** | Pin your favorite theme, Dual-Sub mode, and target language to any YouTube channel (`📌 Pin`). Automatically restores your global settings on unpinned channels. |
| **🎛️ Mini In-Player Hover Toolbar** | Hover over the subtitle box on YouTube for instant **`A−` / `A+`** font resizing, **`Single ↔ Dual`** switching, and **Position Lock (`🔒`)** without opening the popup. |
| **🌈 Visual Immersion FX** | **Dynamic Video Ambient Glow** synced to real-time video colors, **Auto Word Glow**, **Auto Emoji**, **RPG Typewriter**, **Expressive Tone**, and **Manga-style SFX**. |
| **📜 Interactive Subtitle History** | Draggable transcript panel with live search, **`▶ MM:SS`** click-to-jump timestamps, Quick-Add Glossary, and **`.TXT` / `.SRT` / `.JSON`** export. |
| **💾 Full Backup & Restore** | Export and restore all settings, Custom Presets, Custom Glossary, and Channel Profiles in a single versioned `.JSON` file. |
| **🌍 5-Language Compact UI** | Live UI switching across **English**, **Bahasa Indonesia**, **日本語**, **한국어**, and **简体中文**, with crisp stroke SVG icons, floating `ⓘ` tooltips, Dark/Light Theme Preview (`🌙 / ☀️`), and Paused status banner. |

---

## 🎨 12 Visual Themes & Presets

ImmerseTL ships with **12 handcrafted subtitle themes** and **7 one-click Quick Presets** (plus unlimited Custom Presets):

<details>
<summary><strong>Click to view all 12 built-in themes & Invisible Text FX</strong></summary>

| Theme | Aesthetic |
| :--- | :--- |
| **Standard (Glassmorphism)** | Customizable frosted dark glass with live opacity & blur sliders |
| **🎭 Comic Heist (Persona 5)** | Bold skewed comic frame with 3D drop extrusion & speaker stripping |
| **⚔️ Wuthering Waves** | Clean sharp sci-fi dividers with diamond accents |
| **👑 Metaphor: ReFantazio** | Asymmetric angled dialogue box with dedicated speaker nameplate |
| **📜 Fantasy Scroll (Medieval)** | Parchment scroll box with ornate corners & auto dark-ink contrast |
| **🎬 Cinema** | High-contrast movie theater style |
| **🔥 Neon Glow** | Electric cyberpunk glow synced to your chosen font color |
| **📺 Retro VHS** | Monospace analog TV look with subtle scanlines |
| **🎮 Gaming HUD** | Sleek blue-accented tactical HUD frame |
| **🌸 Sakura** | Soft Japanese pink translucent aesthetic |
| **🍃 Nature** | Calm forest-green frosted panel |
| **👻 Invisible** | Borderless floating text with **exclusive Advanced Text Outline & Shadow** controls (Style, Thickness, Opacity, Color, Blur, Offset X/Y, Strength) |

</details>

---

## 📖 Deep-Dive Guides

<details>
<summary><strong>🔄 Dual-Subtitle & Listening Practice Mode</strong></summary>

1. Open the ImmerseTL popup → **General** tab → set **Display Mode** to **Dual (Romaji + Translation)**.
2. Switching to Dual automatically disables raw *Bypass Google* so Romaji + Translation works in 1 click.
3. Customize the conditional **Dual Options** card that appears right below:
   - **Dual Reference Line:** `Auto` (Japanese → Romaji, others → Original CC), `Romaji`, or `Original Caption (CC)`.
   - **Translation on Top:** Swap the layout so the main translation appears above the reference line.
   - **Blur-to-Reveal (Listening):** Blurs the translation track so you can practice listening; hover over the subtitle to reveal it smoothly.

</details>

<details>
<summary><strong>📖 Custom Glossary (Fix Character Names & Mistranslations)</strong></summary>

ImmerseTL runs a **2-pass glossary engine** with longest-match-first priority, Latin word-boundary safety (`\b`), and clean Romaji restoration:
- **Pass 1 (Pre-Translate):** Protects source terms (e.g. `令尹様 → Magistrate`, `漂泊者 → Rover`) before sending to Google Translate.
- **Pass 2 (Post-Translate):** Catches translated mistakes (e.g. `bleacher → Rover`) in a single non-recursive pass.

**Two ways to add words:**
- **In Video:** Hover any line in **Subtitle History** (or highlight a specific word) and click **`+📖`** to save directly over the video.
- **In Popup:** Click **Manage** on the **Custom Glossary** row to search, add, click-to-edit, delete, or **Export / Import `.JSON`**.

</details>

<details>
<summary><strong>📺 Per-Channel Auto Profile & 💾 Full Backup</strong></summary>

- **Pin a Channel:** While watching any YouTube video, open the popup → **General** tab → click **`📌 Pin`** on **Channel Auto Profile**. Whenever you visit that channel, ImmerseTL applies your pinned theme, Dual-Sub mode, and target language — and automatically restores your global settings on other channels.
- **Full Backup:** Go to the **System** tab → click **Export Backup** to save all settings, Custom Presets, Glossary, and Channel Profiles into one `.json` file. Click **Import Backup** to restore on another device or Chrome profile.

</details>

---

## 🚀 Installation

No Chrome Web Store required — install in under 1 minute:

1. Download the latest **`ImmerseTL-v1.5.0.zip`** from the [**Releases**](https://github.com/Zealotch/ImmerseTL/releases) page.
2. Extract the ZIP file to a permanent folder (e.g. `Documents/ImmerseTL`).
3. Open Chrome (or Edge / Brave) and go to `chrome://extensions/`.
4. Enable **Developer mode** (top-right toggle).
5. Click **Load unpacked** (top-left) and select the extracted folder.
6. Pin **ImmerseTL** to your extensions bar, open any YouTube video with CC enabled, and enjoy!

---

## ⌨️ Shortcuts & Controls

| Action | Control |
| :--- | :--- |
| **Toggle Custom ↔ Original YouTube CC** | `Alt + S` *(customizable in `chrome://extensions/shortcuts`)* |
| **Resize Font / Toggle Dual / Lock Position** | Hover over the subtitle overlay to reveal the **Mini Hover Toolbar** |
| **Move Subtitles** | Drag & drop anywhere inside the player (or anywhere on screen in **Free-Floating Mode**) |
| **Jump to Dialogue Timestamp** | Click any `▶ MM:SS` pill inside **Subtitle History** |

---

## 🛠️ Development & Testing

ImmerseTL uses a lightweight, zero-bundler Chrome Manifest V3 architecture with an automated Node.js unit test suite (**216 tests**):

```bash
# Run the full unit test suite (Node.js 18+)
npm test
```

> **Note:** ImmerseTL relies on YouTube's caption DOM and Google Translate's public web endpoint (`translate.googleapis.com`) without requiring any paid AI API keys. If YouTube updates its player layout, minor selector updates may be needed.

---

<div align="center">
  <sub>Built with ❤️ for Anime, VTuber, and RPG story enthusiasts.</sub>
</div>
