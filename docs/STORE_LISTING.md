# Store Listing — ImmerseTL

Ready-to-paste copy for **Microsoft Edge Add-ons** and **Firefox Add-ons (AMO)** (Desktop Browsers Only, `v2.8.0`, `GPL-3.0-only`).

## Title
ImmerseTL

## Short Summary (<= 132 chars)
Real-time YouTube subtitle translator & overlay for VODs, Livestreams & Shorts on Desktop — Dual Mode, Glossaries & custom themes.

## Full Description
ImmerseTL translates YouTube captions in real time for VODs, Livestreams, and Shorts on desktop browsers — 100% free, no API key, no login, and zero tracking.

Key Features:
- **Works Across YouTube:** Seamless real-time translation on VODs, Livestreams, and YouTube Shorts, with both TL Extension and YT Instant modes.
- **Smart Auto-Track Switching:** Uses official human subtitles automatically when available, or switches cleanly to the original audio track for higher accuracy and Dual Mode without manual CC menu juggling.
- **Calm, Readable Pacing:** Assembles complete sentences before translating, wraps text into balanced 2-line pages, and pauses hold timers whenever you pause or buffer.
- **Dual Subtitles & Language Learning:** Show original text or Japanese Romaji alongside your translation, plus optional Blur-to-Reveal listening practice.
- **Custom Glossary & 1-Click Word Chips:** Fix misheard names, acronyms, or technical jargon straight from Subtitle History with safe word-boundary matching.
- **Studio-Grade Styling:** Crisp dark popup UI, curated subtitle themes, customizable typography/outlines, and free-floating drag positioning.
- **Interactive Transcript History:** Search, copy, jump to timestamps, and export transcripts as TXT, SRT, or JSON.
- **5 UI Languages:** English, Bahasa Indonesia, Japanese, Korean, and Simplified Chinese.

## Release Notes (v2.8.0)
- **Firefox Desktop & Multi-Browser MV3 Support:** Added full Firefox Desktop compatibility (`immersetl@zealotch.github.io`) with an Xray-safe bridge alongside Chromium / Microsoft Edge.
- **Strict Security Hardening:** 100% pure DOM APIs across all runtime scripts (`0 innerHTML`, `0 DOMParser`, `0 eval`), passing `addons-linter` with 0 errors and 0 warnings.
- **Smart Auto-Track Selection:** Seamless automatic switching between Normal and Dual Mode (Original / Romaji + Translation) with improved caption track detection.
- **Smoother ASR Reading Pacing:** Balanced 2-line post-translation paging, rolling-caption deduplication, pause/buffering-aware hold timers, and anti-mid-read rewrite protection.
- **Crisp Dark UI & 1-Click Word Chips:** Redesigned dark popup UI and instant Custom Glossary fixes directly from Subtitle History.
- **License & Security Docs:** Updated project license to `GPL-3.0-only` and added `SECURITY.md`.

## Permission Justifications
- `storage`: Stores user preferences, themes, presets, custom glossary entries, and per-channel profiles locally using `chrome.storage.local`.
- `*://*.youtube.com/*`: Reads active YouTube captions and renders the customizable subtitle overlay on YouTube video pages.
- `*://translate.googleapis.com/*`, `*://clients5.google.com/*`, `*://translate.google.com/*`: Translates active caption text directly from the browser with automatic mirror fallback when one endpoint is rate-limited.

## Reviewer Testing Notes (30 Seconds)
1. Open any YouTube video with Closed Captions (CC) enabled and turn CC **ON**.
2. ImmerseTL automatically detects the active caption track and renders the translated subtitle overlay inside the video player.
3. Click the **ImmerseTL** toolbar icon to switch target language, theme, Dual Mode, or open **Custom Glossary** / **Subtitle History**.
4. Press `Alt+C` to quickly toggle between the ImmerseTL overlay and original YouTube captions.

## Pre-Submission AMO Notes (Firefox Desktop)
- Permanent `browser_specific_settings.gecko.id`: `immersetl@zealotch.github.io` (Desktop-only; `gecko_android` removed).
- `browser_specific_settings.gecko.data_collection_permissions`: `{ "required": ["none"] }` (no personal data collected; active caption text is sent directly to Google Translate public endpoints only when translation is enabled).
- Source code is unminified vanilla JS/CSS/HTML licensed under `GPL-3.0-only`.
