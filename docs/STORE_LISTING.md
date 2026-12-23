# Store Listing — ImmerseTL

Ready-to-paste copy for **Microsoft Edge Add-ons** and **Firefox Add-ons (AMO)**.

## Title
ImmerseTL

## Short Summary (<= 132 chars)
Real-time YouTube subtitle translator for VODs, Livestreams & Shorts — Dual Mode, Glossaries, Adaptive Hold & 19 themes.

## Full Description
ImmerseTL translates YouTube captions in real time for VODs, Livestreams, and Shorts directly inside your browser — free, no API key, no login, and no tracking.

Key Features:
- **Real-Time & VOD Translation:** Works with both TL Extension mode and YT Instant (native YouTube auto-translate) with multi-mirror fallback.
- **Smart Paged Chunking & Adaptive Hold:** Breaks long sentences into calm, readable 2-line pages paced to speaker timing.
- **Built-in & Auto-Detect Glossaries:** Keeps character names and lore terms consistent with built-in game packs plus custom rules.
- **1-Click Word Chips Quick-Fix:** Click any word in Subtitle History to add a custom replacement rule with safe word-boundary matching.
- **Dual Subtitles & Romaji:** Show reference text or Japanese Romaji alongside your translation.
- **Invisible Fansub & 19 Built-in Themes:** Customize font, outline, shadow, opacity, position, and Shorts safe-zone layout.
- **Interactive Transcript History:** Search, copy, jump to timestamps, and export as TXT, SRT, or JSON.
- **5 UI Languages:** English, Bahasa Indonesia, Japanese, Korean, and Simplified Chinese.

## Permission Justifications
- `storage`: Stores user preferences, themes, presets, custom glossary entries, and per-channel profiles locally using `chrome.storage.local`.
- `*://*.youtube.com/*`: Reads active YouTube captions and renders the customizable subtitle overlay on YouTube video pages.
- `*://translate.googleapis.com/*`, `*://clients5.google.com/*`, `*://translate.google.com/*`: Translates active caption text directly from the browser with automatic mirror fallback when one endpoint is rate-limited.

## Reviewer Testing Notes (30 Seconds)
1. Open any YouTube video with Closed Captions (CC) enabled and turn CC **ON**.
2. ImmerseTL automatically detects the active caption track and renders the translated subtitle overlay inside the video player.
3. Click the **ImmerseTL** toolbar icon to switch target language, theme, Dual Mode, or open **Custom Glossary** / **Subtitle History**.
4. Press `Alt+C` to quickly toggle between the ImmerseTL overlay and original YouTube captions.

## Pre-Submission AMO Reminder (Firefox)
- Confirm the final `browser_specific_settings.gecko.id` (`immersetl@immersetl.app`) in `build/manifest.firefox.patch.json` before the first AMO upload — it becomes permanent after initial submission.
- Declare data collection status accurately under AMO's `data_collection_permissions` schema (no personal data collected; active caption text sent to Google Translate public endpoints when translation is enabled).
