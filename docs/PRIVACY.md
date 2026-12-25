# Privacy Policy — ImmerseTL

Last updated: 2026-12-23

ImmerseTL is a free, open-source browser extension for real-time YouTube subtitle translation.

## Data Collection
ImmerseTL does **not** collect, track, sell, or transmit personal data, browsing history, or YouTube watch history to any developer-controlled server. There are no accounts, no analytics, and no telemetry.

## Network Communication
When translation features are active, requests are sent directly from your browser to:
- **YouTube** (`*.youtube.com`) to read active caption tracks (`timedtext`) and display the subtitle overlay on the player.
- **Google Translate public endpoints** (`translate.googleapis.com`, `clients5.google.com`, `translate.google.com`) when TL Extension translation mode is enabled. These requests contain only the active caption text and are governed by Google's Privacy Policy.

## Local Storage
All user preferences are stored locally in your browser via `chrome.storage.local` (extension-isolated storage):
- Selected theme, font, layout, animation, and UI language settings.
- Custom presets, custom glossary entries, and per-channel profiles.
- Temporary translation cache (cleared automatically or on settings/glossary changes).

To delete all stored data, click **Reset All Settings to Default** in the System tab, or uninstall the extension.

## Permissions Justification
- `storage`: Saves your settings, presets, custom glossary, and channel profiles locally in your browser.
- `*://*.youtube.com/*`: Reads active YouTube captions and renders the customizable subtitle overlay on YouTube Watch, Live, Miniplayer, and Shorts.
- `*://translate.googleapis.com/*`, `*://clients5.google.com/*`, `*://translate.google.com/*`: Fetches caption translations directly from Google Translate public endpoints with multi-mirror fallback.

## Support
Questions or privacy concerns can be reported at [GitHub Issues](https://github.com/Zealotch/ImmerseTL/issues).
