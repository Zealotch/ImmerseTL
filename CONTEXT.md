# ImmerseTL — Project Context

**Repo:** `C:\PROJECT\Extensions\ImmerseTL` (`https://github.com/Zealotch/ImmerseTL`)  
**Stack:** Chrome Extension Manifest V3, 100% Non-AI, Zero-Bundler (Vanilla JS/CSS)  
**Branch / Versi:** `main` (checkpoint lokal `1165272`, pengembangan `v2.7.0` + Tahap 3 & VOD Stitcher di working tree; string versi masih `2.6.0` sampai Release Prep `#19`)

---

## 1. Arsitektur Project

- **Background Service Worker (`background.js`)**
  - Menangani request translasi 3-mirror Google Translate (`translate.googleapis.com`, `clients5.google.com`, `translate.google.com`), deteksi HTTP 200 CAPTCHA HTML, cooldown per-mirror, throttle probe saat semua mirror cooldown, dan perhitungan `earliestCooldownUntil`.
- **Shared Core**
  - `data/glossaries.js` — database glossary bawaan (game/vtuber/slang) dan `captionKeywords` untuk auto-pack.
  - `common.js` — helper utilitas, validasi settings/custom preset (`validateCustomPresets`), dan Zero-GC Glossary Engine (memoized merged array + script bucket routing).
  - `locales.js` & `_locales/` — sistem lokalisasi UI popup.
- **MAIN-World Bridge (`content/yt-track-bridge.js`, `run_at: document_start`)**
  - Hook pasif `window.fetch` dan `XMLHttpRequest` untuk `/api/timedtext` (ekstraksi cue `json3`, deteksi limit 429/403 & empty 200: VOD 1x, Live 3x).
  - Sinkronisasi 2-arah menu CC YouTube (`itl-set-yt-track`, `itl-reset-yt-track`, `itl-yt-track-changed`, `itl-yt-timedtext-cues`, `itl-yt-timedtext-reset`, `itl-yt-instant-limit`).
- **ISOLATED-World Content Pipeline**
  - `content/caption-source.js` — observasi DOM caption YouTube (VOD, Live, Shorts, Miniplayer), filter audio tag, antrean FIFO subtitle delay, dan hide-grace adaptif.
  - `content/caption-processor.js` — pembersihan teks, deteksi rolling window/incremental update, dan chunking kalimat.
  - `content/cue-stabilizer.js` — anti-burst coalescing adaptif live stream (`isLiveDomStream()` player-scoped, dilewati di mode `fast`).
  - `content/voice-sync.js` — sinkronisasi timing suara-ke-teks pasif (tanpa `AudioContext` hijacking): word-level untuk TL Extension, cue-level untuk YT Instant.
  - `content/translation-trigger.js` & `content/translator.js` — debounce, cache translasi, isolasi Shorts Dual, dan fallback rate-limit.
  - `content/theme-renderer.js`, `content/overlay.js`, `content/ambient-glow.js` — rendering tema (WuWa, SciFi, VTuberPop, dll.), speaker badge, emotion class, Manga SFX, ambient glow dari video aktif.
  - `content/settings.js`, `content/history.js`, `content/drag.js`, `content/channel-profile.js`, `content/content.js` — hydration/live-sync settings, panel riwayat interaktif, drag Free-Floating, profil per-channel, dan lifecycle fullscreen/SPA.
- **Popup Control Panel**
  - `popup.html`, `popup.js`, dan modul `popup-*.js` (core, glossary, presets, dll.) dengan indikator status `YT Instant`.

---

## 2. Fitur yang Sudah Jalan

- **Dual Translation Mode:** TL Extension (3-mirror Google Translate) dan YT Instant (2-Way Sync dengan menu CC YouTube).
- **Voice-Sync Adaptif:** Dipisah dan bisa di-toggle independen antara TL Extension (word-level) dan YT Instant (cue-level).
- **Unified Glossary Engine:** 1 glossary untuk 2 mode (YT Instant & Extension), dukungan Custom Glossary, Auto-Pack detection dari caption, serta Quick-Glossary dari panel History.
- **Interactive Timestamped History:** Pencarian instan, click-to-seek, reparenting ke fullscreen, ekspor `.TXT`/`.SRT`/`.JSON`, dan O(1) DOM update (`>200` baris windowed).
- **Visual & Layout:** Custom Glass presets, tema subtitle, speaker color badge, Dynamic Video Ambient Glow, emotion & Manga SFX, Free-Floating drag, Shorts 9:16 safe-zone, dan Channel Profiles independen.
- **Rate-Limit Protection & Indicator:** Deteksi limit 429/403 & empty 200 di `yt-track-bridge.js`, replay early limit saat bridge ready, serta indikator status dekat toggle YT Instant.
- **Precision Translation Pipeline (Tahap 1–3):** Typed Semantic Placeholders (`Kaelor`..`Nyrak`, opt-in via `syntheticPlaceholders`), `kanaToRomaji()` untuk pure-Kana JP Dual Mode + `injectClauseBoundaries`, Context Window adaptif pro-drop `ja`/`ko` (9 unit/65 char di `balanced`) + circuit-breaker `clients5-dict`, serta ground-truth `itl-yt-track-lang` & guard `itl-yt-track-untranslatable`.
- **VOD Full-Sentence Lookahead (Sentence Stitcher):** `resolveStitchedVodCue()` & `clearActiveStitch()` di `content/voice-sync.js` (dengan `stitchedNorm`/`cueNorms` pre-computed) + orkestrasi anti-duplikat Cue 2/3 di `content/overlay.js` termasuk guard `forceRerender=true` saat `isContinuation`.
- **Audit Fixes Tahap 3 & 4:** Reuse synthetic placeholder per nama karakter dalam 1 kalimat (`targetToSynth`), `kanaToRomaji()` preserve newline & sokuon `tch`, pure-Kana Dual Mode pada Context Window (`skipLocalRomaji`/`forceNoRomaji`), serta pembersihan dead condition di `useNativeTranslation` `onError`.
- **Glossary Precision & ASR Aliases:** `asrAliases` scoped pada pack `wuwa` (`data/glossaries.js`), Katakana opsional `ー` (dengan guard `!/[・·]/`), lookahead 2-huruf KR gaming, enklitik Indonesia `-nya/-ku/-mu` & `'s`/`s` di Pass 2A (dengan guard double-`s`), Zero-GC `fuzzyIndex` di `buildGlossaryPattern()` + `FUZZY_EXCLUDED_TARGETS` untuk Fuzzy Proper-Noun Rescue (`editDistanceAtMost1`), serta aplikasi glossary pada speaker tag (`translator.js`) dan nameplate (`theme-renderer.js`).
- **Test Suite:** **501/501 PASS** pada run penuh terakhir (`npm test`, 0 fail).

---

## 3. Keputusan Teknis Penting

- **Batasan Produk Ketat:** 100% Non-AI, **tanpa** `AudioContext` hijacking, **tanpa** OCR, **tanpa** Live Chat/Super Chat. Fokus murni pada subtitle/CC YouTube.
- **Kontrak `translation-trigger.js`:** `invalidateCurrentRequest()` **tidak boleh** memanggil `clearPendingDebounce()`.
- **Guard `yt-track-bridge.js`:**
  - `lastYtMenuInteractionTs >= lastProgrammaticSyncTs` (dalam window 10s) mengizinkan klik menu CC asli user melewati cooldown 1500ms.
  - Non-`tlang` `/api/timedtext` 200 di mode translate **tidak boleh** menghapus status limit YT Instant aktif atau memicu empty-200.
  - DVR seek guard dan video-switch guard mencegah YT Instant ter-hijack atau mati sendiri saat seek/ganti video.
  - Post-blink restore yang sudah cocok dengan `desiredTargetLang` tidak memancarkan duplikasi `itl-yt-track-changed`.
- **Deteksi Live Player-Scoped:** `cue-stabilizer.js` (`isLiveDomStream()`) mengecek `#movie_player`/active Shorts/miniplayer agar tidak salah deteksi dari elemen global.
- **Glossary Preservation & Cleanup:** Pertahankan `Fisherman -> Arbiter` dan `New Moon -> Hsin`. Entry false-positive (`자니`, `Coast Guard`, `방랑자` di `captionKeywords`, `てぇてぇ`, `爆死`) telah dibersihkan pada Batch C `#69`.
- **Voice-Sync:** `mergeCues()` pre-compute `nt: normalizeForMatch(cleanText)`, `findActiveCue()` memakai binary search dari `nowVideoMs - 32000` (aman untuk cue panjang hingga 30 detik).
- **Popup Helpers:** `popup-core.js` mengekspos `copyTextToClipboard(text)` (Promise + fallback `textarea`/`execCommand('copy')`) untuk `popup-glossary.js` & `popup-presets.js`; batas impor/merge glossary konsisten memakai `commonApi.GLOSSARY_MAX_ENTRIES || 500`.
- **Environment Windows:** File source menggunakan CRLF (`\r\n`). Gunakan `/\r?\n/` pada regex assertion multi-baris di test.

---

## 4. Status & Bug/Kendala Saat Ini

- **Unit Tests:** Hijau semua (**501/501 pass**, 0 fail — termasuk `tests/v28-precision-fixes.test.js`, `tests/v28-precision-stage3.test.js`, `tests/v28-vod-sentence-stitcher.test.js`, dan `tests/v28-glossary-precision.test.js`).
- **Belum Dikerjakan (Menuju Rilis `v2.7.0`):**
  - Verifikasi manual langsung di YouTube (live stream, miniplayer, Shorts, perpindahan video, dan skenario limit YT Instant).
  - Release Prep (`#19`): bump versi `2.6.0` -> `2.7.0` di `manifest.json`, `package.json`, `locales.js`, serta pembaruan What's New.
  - Belum ada `git commit` atau `git push` — menunggu izin eksplisit user.
