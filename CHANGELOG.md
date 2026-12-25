# Changelog

All notable changes to **ImmerseTL** are documented in this file.

## [2.8.0] - 2026-12-25

### Added
- **Multi-Browser Desktop Support (Manifest V3):** Full build and verification pipeline for **Chromium / Microsoft Edge** and **Firefox Desktop** (`immersetl@zealotch.github.io`) with an Xray-safe page bridge for Gecko.
- **Smart Auto-Track Selection:** Automatically keeps official human subtitles when available in Normal mode, or switches cleanly to the original audio track for higher translation accuracy and Dual Mode (Reference / Romaji + Translation) without manual YouTube CC menu juggling.
- **1-Click Subtitle History Word Chips & Quick-Fix:** Click any misheard word in Subtitle History to add a Custom Glossary override (Pre-Pass or word-boundary-safe Post-Pass) with instant cache invalidation.
- **Quick Session Timing Offset (`±0.25s`):** Adjust and reset per-session subtitle timing from the popup or via keyboard shortcuts (`Alt + [`, `Alt + ]`, `Alt + \`).
- **Security Policy & Issue Forms:** Added `SECURITY.md` and structured GitHub YAML bug report forms.

### Improved
- **Strict AMO Security Hardening:** Migrated all runtime DOM updates to 100% pure DOM APIs (`0 innerHTML`, `0 DOMParser`, `0 eval`), passing Mozilla `addons-linter` with **0 errors / 0 warnings / 0 notices**.
- **Calm, Readable ASR Pacing:** Post-translation 2-line balanced paging, YouTube ASR `>>` speaker-marker dialogue sanitization, CJK/Latin rolling-caption deduplication, pause/buffering-aware hold timers, and an anti-mid-read rewrite guard so subtitles never jump or rewrite while you are reading.
- **YouTube Shorts Caption Reliability:** Active `#shorts-player` priority over hidden `#movie_player`, automatic Shorts caption track activation, DOM + `json3` cue fallback, and clean Shorts-to-Shorts swipe lifecycle.
- **Automated Quality Baseline:** **606/606** passing Node.js unit tests across Chromium & Firefox pipelines.
- **Network, Cache & Rendering Performance:** Background IndexedDB translation cache with glossary-hash invalidation, VOD lookahead prefetch batching, single-pass compiled glossary matching, and virtualized Subtitle History for long streams.
- **Crisp Dark Utility UI:** Unified dark popup, global custom dropdowns, streamlined presets, synchronized Features preview stage, and Firefox Gecko visual parity.

### Changed
- **License Update:** Relicensed from MIT to **GNU General Public License v3.0 (`GPL-3.0-only`)** starting with `v2.8.0`.

---

## [2.7.0] - 2026-12-21

### Added
- Adaptive Voice Sync for both TL Extension and YT Instant modes with independent toggles.
- VOD Full-Sentence Lookahead (Sentence Stitcher) from passive `json3` caption timelines.
- Typed Semantic Placeholders, Pro-Drop Context Window, pure-Kana Japanese Dual Mode Romaji, and ground-truth YouTube track language detection.
- Scoped ASR aliases, Zero-GC fuzzy proper-noun rescue, and speaker-label glossary support.
