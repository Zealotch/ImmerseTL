# Privacy Policy — ImmerseTL

**Last Updated:** December 21, 2026  
**Extension:** ImmerseTL (v2.7.0)  
**Developer:** Zealotch

ImmerseTL is built with a **privacy-first, zero-tracking** design. This policy explains clearly what data the extension accesses and how it is handled.

## 1. Zero Personal Data Collection
- ImmerseTL does **not** collect, store, transmit, or sell any personally identifiable information (PII).
- There is **no** user account, **no** login, **no** API key requirement, and **no** developer-owned backend server.
- There is **no** analytics, telemetry, advertising SDK, or remote usage tracking of any kind.

## 2. Local Browser Storage (`storage`)
ImmerseTL uses `chrome.storage.local` exclusively on your device to save:
- Subtitle appearance settings (theme, font, opacity, blur, position, lock state)
- Translation preferences (target language, mode, quality tier, Adaptive Voice Sync toggles)
- User-created Custom Presets, Custom Glossaries, and pinned Channel Profiles

All of this data remains on your local browser unless you manually export a backup file.

## 3. YouTube Access (`*://*.youtube.com/*`)
Access to YouTube pages is used solely to:
- Read active closed caption (CC) text displayed by the YouTube player
- Render the customizable subtitle overlay and optional on-page Subtitle History panel
- Detect active video/channel context for per-channel profiles and player-specific layouts (Watch, Theater, Fullscreen, Live, Shorts, Miniplayer)

ImmerseTL does not read your YouTube account credentials, watch history outside the active session's transcript log, comments, or unrelated browsing tabs.

## 4. Third-Party Translation Requests
When **TL Extension** mode is active, only the active caption text being translated is sent directly from your browser to Google Translate's public web endpoints (multi-mirror fallback):
- `https://translate.googleapis.com/*`
- `https://clients5.google.com/*`
- `https://translate.google.com/*`

These requests are handled directly by Google and are subject to [Google's Privacy Policy](https://policies.google.com/privacy). When you switch to **YT Instant** mode, ImmerseTL uses YouTube's built-in caption track and does not send caption text to Google Translate endpoints.

## 5. Contact & Support
If you have questions about this Privacy Policy or want to report a privacy or security concern, please open an issue on GitHub:  
https://github.com/Zealotch/ImmerseTL/issues
