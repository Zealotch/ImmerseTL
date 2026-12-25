<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-lockup-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/logo-lockup-light.svg" />
  <img src="docs/assets/logo-lockup-dark.svg" alt="ImmerseTL" height="54" />
</picture>

<br />

[![Release](https://img.shields.io/badge/release-v2.8.0-dc2626?style=flat-square)](https://github.com/Zealotch/ImmerseTL/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Zealotch/ImmerseTL/total?style=flat-square&color=2ea44f&label=downloads)](https://github.com/Zealotch/ImmerseTL/releases)
[![Unit Tests](https://img.shields.io/github/actions/workflow/status/Zealotch/ImmerseTL/test.yml?branch=main&style=flat-square&label=tests)](https://github.com/Zealotch/ImmerseTL/actions/workflows/test.yml)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-27272a?style=flat-square)](#how-to-install)
[![GPL-3.0 License](https://img.shields.io/badge/license-GPL--3.0-10b981?style=flat-square)](LICENSE)

[Features](#features) • [Showcase](#showcase) • [Install](#how-to-install) • [FAQ](#faq) • [Privacy](#privacy--under-the-hood)

<br />

Real-time YouTube subtitle translator & customizable overlay for VODs, Livestreams, and Shorts.  
Built to stay calm, readable, and effortless — **100% free, no API key, no login, and zero tracking.**

<br />

<!-- TODO: UPDATE_AMO_URL -->
<a href="#how-to-install"><img src="docs/assets/badges/firefox.svg" alt="Get for Firefox (Coming Soon)" height="46" /></a>&nbsp;
<a href="https://microsoftedge.microsoft.com/addons/detail/immersetl/bleaclaplnjncckadmfnbioaagfmjmdd"><img src="docs/assets/badges/edge.svg" alt="Get for Microsoft Edge" height="46" /></a>&nbsp;
<a href="https://github.com/Zealotch/ImmerseTL/releases/latest"><img src="docs/assets/badges/chromium.svg" alt="Download .zip for Chrome, Brave, Vivaldi, Opera" height="46" /></a>

</div>

<br />

<!-- Hero Banner: export 1280x640 from docs/showcase-studio.html (#canvas-hero) into docs/assets/showcase/hero-banner.png -->
<p align="center">
  <img src="docs/assets/showcase/hero-banner.png" width="100%" alt="ImmerseTL v2.8.0 Preview" />
</p>

## Features

- **Works Across YouTube:** Seamless real-time subtitle translation on VODs, Livestreams, and YouTube Shorts.
- **Smart Auto-Track Switching:** Automatically uses official human subtitles when available, or switches cleanly to the original audio track for higher accuracy and Dual Mode — without touching YouTube's CC menu.
- **Calm, Readable Pacing:** Assembles complete sentences before translating, wraps text into clean 2-line pages, and pauses subtitle hold timers whenever you pause or buffer.
- **Dual Subtitles & Language Learning:** Show original text or Japanese Romaji alongside your translation, plus optional *Blur-to-Reveal* mode for listening practice.
- **Custom Glossary & 1-Click Word Chips:** Automatically fix misheard proper nouns, brand names, or technical jargon straight from the Subtitle History panel.
- **Studio-Grade Styling:** Crisp dark popup UI, curated subtitle themes, customizable typography and outlines, and free-floating drag positioning.
- **Per-Channel Profiles:** Pin or mute auto-translation preferences per YouTube channel.
- **Free & Private by Design:** No account, no paid API keys, and zero analytics or tracking.

## Why ImmerseTL?

| Default YouTube Captions | With ImmerseTL |
| :--- | :--- |
| **Misheard names & technical jargon** from speech-to-text | Automatically corrected with Custom Glossary, 1-click Word Chips, and optional built-in term packs. |
| **Choppy, multi-line captions** that jump or disappear mid-sentence | Full sentences are assembled first, wrapped into balanced 2-line pages, and paused whenever your video pauses. |
| **Constant CC menu switching** between official and auto tracks | Smart Auto-Track Switching selects official human subtitles or the right source track automatically. |
| **Plain, rigid caption box** with limited readability options | Draggable overlay, curated themes, Dual Subtitles (Original / Romaji), and Blur-to-Reveal listening mode. |

## Showcase

<!-- Showcase Frames: export 1280x800 each from docs/showcase-studio.html (#canvas-dual, #canvas-theme, #canvas-features, #canvas-features-fx, #canvas-glossary) into docs/assets/showcase/ -->

<p align="center">
  <img src="docs/assets/showcase/showcase-dual-pacing.png" width="100%" alt="Dual Subtitles and Balanced Pacing" />
  <br />
  <sub><strong>Dual Subtitles &amp; Balanced Pacing</strong> — Original text or Japanese Romaji paired with calm, pause-aware 2-line translations.</sub>
</p>

<br />

<p align="center">
  <img src="docs/assets/showcase/showcase-themes.png" width="100%" alt="Theme and Typography Studio" />
  <br />
  <sub><strong>Theme &amp; Typography Studio</strong> — Curated subtitle themes, clean outlines, shadows, and free-floating drag positioning.</sub>
</p>

<br />

<p align="center">
  <img src="docs/assets/showcase/showcase-features.png" width="100%" alt="Smart Sync and Overlay Controls" />
  <br />
  <sub><strong>Smart Sync &amp; Overlay Controls</strong> — Instant YouTube CC bypass, Voice Sync, timing delay, free-floating drag, and quick hover controls.</sub>
</p>

<br />

<p align="center">
  <img src="docs/assets/showcase/showcase-features-fx.png" width="100%" alt="Visual Effects and Transcript Log" />
  <br />
  <sub><strong>Visual Effects &amp; Transcript Log</strong> — Scene-matched ambient glow, word highlights, expressive styling, manga SFX, and clickable subtitle history.</sub>
</p>

<details>
<summary><strong>Explore all Smart Features &amp; Visual Effects</strong></summary>
<br>

| Category | Feature | What It Does |
| :--- | :--- | :--- |
| **Performance & Sync** | **Bypass Google (Instant)** | Uses YouTube's native caption track directly for `0ms` latency when no external translation is needed. |
| **Performance & Sync** | **Voice Sync (Extension / YT Instant)** | Aligns subtitle timing closely with spoken dialogue across both translated and instant tracks. |
| **Performance & Sync** | **Subtitle Display Delay** | Fine-tunes subtitle timing offset if a video's audio or caption track runs slightly ahead or behind. |
| **Controls & Feedback** | **Free-Floating Mode** | Lets you drag and reposition the subtitle overlay anywhere on the video player. |
| **Controls & Feedback** | **Mini Hover Toolbar** | Reveals quick `A-`, `A+`, `Dual`, and `Lock` controls on subtitle hover without opening the Popup. |
| **Controls & Feedback** | **Pending-Translation Pulse** | Shows a subtle pulse indicator while a line is translating so you know captions are actively updating. |
| **Visual Effects** | **Dynamic Video Ambient Glow** | Casts a soft, color-matched glow behind subtitles based on the current video scene. |
| **Visual Effects** | **Auto Word Glow & Highlight** | Highlights key emphasis words so your eyes catch important terms faster. |
| **Visual Effects** | **Auto Emoji (CapCut Style)** | Adds contextual emojis automatically for a livelier, casual viewing experience. |
| **Visual Effects** | **Auto Expressive Tone** | Adapts subtle text styling to match dialogue tone and punctuation. |
| **Visual Effects** | **Manga-style SFX** | Renders sound effects and onomatopoeia with stylized comic/manga typography. |
| **Transcript Log** | **Show Subtitle History** | Opens a scrollable transcript panel to review missed lines or fix terms via clickable Word Chips. |

</details>

<br />

<p align="center">
  <img src="docs/assets/showcase/showcase-glossary.png" width="100%" alt="Custom Glossary and 1-Click Word Chips" />
  <br />
  <sub><strong>Custom Glossary &amp; 1-Click Word Chips</strong> — Fix recurring names, acronyms, or domain terminology directly from Subtitle History.</sub>
</p>

## How to Install

<table align="center">
  <tr>
    <td align="center" width="33%">
      <!-- TODO: UPDATE_AMO_URL -->
      <a href="https://github.com/Zealotch/ImmerseTL/releases/latest">
        <img src="docs/assets/icons/firefox.svg" alt="Firefox Desktop" width="52" height="52" />
      </a>
      <br />
      <strong>Firefox</strong>
      <br />
      <sub>Official Store • Auto-updates<br /><em>(Coming Soon)</em></sub>
    </td>
    <td align="center" width="33%">
      <a href="https://microsoftedge.microsoft.com/addons/detail/immersetl/bleaclaplnjncckadmfnbioaagfmjmdd">
        <img src="docs/assets/icons/edge.svg" alt="Microsoft Edge Add-ons" width="52" height="52" />
      </a>
      <br />
      <strong>Microsoft Edge</strong>
      <br />
      <sub>Official Store • Auto-updates</sub>
    </td>
    <td align="center" width="33%">
      <a href="https://github.com/Zealotch/ImmerseTL/releases/latest">
        <img src="docs/assets/icons/chromium.svg" alt="Chrome, Brave, Vivaldi, Opera" width="52" height="52" />
      </a>
      <br />
      <strong>Chrome / Brave / Vivaldi / Opera</strong>
      <br />
      <sub>Manual .zip • Desktop</sub>
    </td>
  </tr>
</table>

> [!TIP]
> **Desktop browsers only** (Firefox Desktop, Microsoft Edge, Google Chrome, Brave, Vivaldi, and Opera). Firefox and Microsoft Edge update automatically through their official stores.

<details>
<summary><strong>Manual Installation for Chrome, Brave, Vivaldi &amp; Opera (.zip)</strong></summary>

<br />

1. Download the latest **`ImmerseTL`** `.zip` archive from [**GitHub Releases**](https://github.com/Zealotch/ImmerseTL/releases/latest).
2. Extract the `.zip` into a permanent folder (for example `Documents/ImmerseTL`).
3. Open `chrome://extensions/` and turn on **Developer mode** in the top-right corner.
4. Click **Load unpacked**, select the extracted folder, and open any YouTube video with **CC** enabled.

<p align="center">
  <img src="docs/screenshots/Screenshot%202026-12-21%20181948.png" alt="Turn on Developer mode and click Load unpacked" width="760" />
</p>

> [!NOTE]
> **Updating a manual install:** Extract the new `.zip` over your existing folder, then click **Reload** on the ImmerseTL card in `chrome://extensions/`.

</details>

## FAQ

<details>
<summary><strong>Is ImmerseTL free? Do I need an API key or account?</strong></summary>

Yes. ImmerseTL is 100% free and open source under the GNU GPL-3.0 License — no account, no login, and no paid API keys required.

</details>

<details>
<summary><strong>Does it work on Livestreams and YouTube Shorts?</strong></summary>

Yes. ImmerseTL supports standard VODs, Livestreams, YouTube Shorts, Theater mode, Fullscreen, and Miniplayer whenever YouTube or the creator provides a **CC** track.

</details>

<details>
<summary><strong>Is mobile (Android / iOS) supported?</strong></summary>

No. ImmerseTL is built specifically for **desktop browsers** (Firefox Desktop, Microsoft Edge, Chrome, Brave, Vivaldi, and Opera).

</details>

<details>
<summary><strong>Why are auto-generated subtitles sometimes inaccurate, and how do I fix recurring terms?</strong></summary>

YouTube's automatic speech recognition can occasionally mishear proper nouns, brand names, or specialized terminology. Open **Subtitle History** and click any word via **1-Click Word Chips** to save a permanent override in your **Custom Glossary** — it applies automatically from that point on.

</details>

## Privacy & Under the Hood

ImmerseTL runs locally in your browser with **no developer servers, no analytics, and no tracking**. Read the full [Privacy Policy](docs/PRIVACY.md).

<details>
<summary><strong>Security, Permissions &amp; Developer Details</strong></summary>

<br />

- **Strict Safe DOM Architecture:** Pure DOM APIs across all runtime scripts (`0 innerHTML`, `0 DOMParser`, `0 eval`), passing Mozilla `addons-linter` with **0 errors / 0 warnings / 0 notices**.
- **Cross-Browser Manifest V3:** Zero-bundler vanilla JS/CSS/HTML architecture supporting Chromium MV3 and Firefox Gecko (with an Xray-safe page bridge), localized in **5 UI languages** (`English`, `Bahasa Indonesia`, `日本語`, `한국어`, `简体中文`).
- **Automated Verification:** **606 passing** automated Node.js unit tests.
- **Permissions Used:**
  - `storage` — Saves your settings, themes, presets, custom glossary, and channel profiles locally.
  - `*://*.youtube.com/*` — Reads active caption tracks and renders the subtitle overlay on YouTube.
  - `*://translate.googleapis.com/*`, `*://clients5.google.com/*`, `*://translate.google.com/*` — Fetches caption translations directly from Google Translate's public web endpoints when translation is active.
- **Links:** [Privacy Policy](docs/PRIVACY.md) • [Security Policy](.github/SECURITY.md) • [Changelog](CHANGELOG.md) • [GPL-3.0 License](LICENSE) • [Report a Bug](https://github.com/Zealotch/ImmerseTL/issues/new?template=bug_report.yml)

```bash
npm test
npm run verify:release
```

</details>
