# ImmerseTL — Project Context & New Conversation Handoff

> **Purpose:** Point any new AI conversation to this file (`@PROJECT_CONTEXT.md`) to instantly resume development with full architectural context, product direction, and zero wasted tokens.

---

## 0. STATUS TERBARU (Diperbarui 2026-12-13) — BACA INI DULU
> Bagian 2, 5, 6, 8-10 di bawah adalah **ARSIP era v2.2.x** (sebagian sudah selesai / berubah). Sumber kebenaran status = bagian 0 ini.

### 0.1 Repo & Versi
- Path: `C:\PROJECT\Extensions\ImmerseTL` | Branch aktif: `main` (v2.6.0 dirilis, hasil merge dari `refactor/popup-modular`).
- `manifest.json` & `package.json`: **`2.6.0`**. Footer popup dinamis dari `manifest.json` (fallback statis `v2.6.0`).
- Kebijakan versi: hanya minor bersih (`2.4.0`, `2.5.0`, `2.6.0`), tanpa patch `.1`.
- `package.json` name `immersetl`. README badge tes = 361.
- **Test terakhir: `npm test` = 361/361 lulus, 0 gagal** (Bagian B + Batch 1–4 selesai).

### 0.2 Yang SUDAH selesai di v2.6.0-dev (ringkas)
- **Modular popup:** `popup.js` + `popup/popup-core|preview|glossary|presets|channels.js`.
- **Rate-limit pill** + tombol "Switch to YT Instant"; YT Instant (auto sync track YouTube, self-healing track guard, foreign-leak auto-rescue, micro-coalesce 110ms).
- **Glossary:** 5 pack game (WuWa, Genshin, HSR, ZZZ, Arknights) accordion per pack; **Auto-Detect Game Pack** (`captionKeywords` vs `keywords`); WuWa KR/JP/EN/ID diperluas (spasi Hangul & titik tengah JP fleksibel, whitelist proper-noun Eropa, token `ZXQ` untuk Jinhsi/Shorekeeper dll); +260 istilah literal-rescue EN/ID.
- **Smart Max Visible Lines** (`Auto/2/3`, clamp 980px-52px, `text-wrap: normal` saat clamp).
- **Akurasi terjemahan:** session source-lang lock, Dual-mode context unlock, natural-noun glossary injection, `postProcessTranslation`, `cleanAsrNoise`, 48 slang KR/JP (`normalizeStreamSlang`), `injectClauseBoundaries`, deteksi Han CN vs JP, rescue `zh-CN↔ja`, **Bilingual Pre-Segmenter**, MAX_CJK 56.
- **Optimasi:** cache HTML row history O(1) + window 200, glossary memoized, FIFO delay queue (16), Ad-Break Auto-Shield, hidden-tab skip, Live Anti-Burst Coalescing, adaptive hide-grace (1100ms live / 500ms VOD).
- **Round 2 re-audit (15 fix):** const `glossaryChanged`→`let`; `validateSettings` kini menyimpan 5 key Shorts (`shortsFontSize`, `shortsTranslateMode`, `isShortsPositionLocked`, `shortsDragX/Y`); History tetap di `fullscreenElement`; `isActiveDualMode()` (Dual Shorts tak mencemari `/watch` & mati saat YT Instant); klik History tidak ganda; kontras speaker Medieval/Metaphor dibalik benar; `clearDelayQueue` saat seek; `yt-track-bridge` zh-Hant↔zh-Hans + prioritas `vssId`; `.itl-wuwa-speaker` masuk selector compact/Shorts; rate-limit pill naik saat toolbar hover.
- **Round 3 (12 fix):** `channelProfile.cleanup()` reset `isChannelMuted`; unmute sinkron caption; mute hentikan delay queue + ambient glow; Shorts memprioritaskan reel aktif (channel/metadata/History `fixed`); preset share-code ITL2-P hydrate default + built-in preset reset `textGradient`; `typewriterEffect` lama otomatis off saat `animationLevel` bukan typewriter; `cue-stabilizer` tidak looping tanpa henti saat pause; drag capture di `handleElement` + rollback saat `pointercancel`; History minimize konsisten; background hanya probe 1 mirror bila semua cooldown + guard `request`; import glossary JSON beri toast; optgroup kosong disembunyikan; footer versi dinamis.
- **Round 4 Bagian A (6 fix):** slider Font Size popup mereset override Theater/Fullscreen & ikut `shortsFontSize` bila tab Shorts; kontras `.gd-pack-pill.is-on` + border `.gd-auto-detect-bar`; `applySettings()` memanggil `channelProfile.syncForCurrentChannel(0,true)` setelah storage siap; `overlay.syncPlayerState()` dipanggil heartbeat saat Free-Floating (font Theater↔Normal); fallback `[Local]` Chrome kini pre-pass glossary (token ZXQ); metadata package/README.
- Audit statis bersih: paritas `locales.js` 5 bahasa + `_locales`, semua `getElementById` popup valid, `DEFAULT_SETTINGS`↔`validateSettings` identik, brace CSS seimbang, tak ada konflik/duplikat glossary (satu catatan minor di 0.4).
- Test regresi ada di `tests/v26-*.test.js` (deep-bugfixes, seamless-streaming, optimizations, accuracy-priority1/2/3, multilingual-react, polish) + `tests/glossary-guard.test.js`.

### 0.3 Rencana tersisa
- **Bagian B & Rilis `v2.6.0`:** Selesai penuh (tombol `▼ Latest`, tombol `📋` salin baris, pelestarian honorifik, audit & optimasi Batch 1–4, rilis GitHub `v2.6.0`).

### 0.4 Catatan minor / utang kecil
- Glossary WuWa: konflik `금주성`→`Jinzhou` vs `금주 성`→`Jinzhou City` sudah diselesaikan (`Jinzhou`).
- `e2e.test.js` (puppeteer, `headless:false`) tidak ikut `npm test`; belum diperbarui untuk v2.6.
- Item Snip OCR / `translation-quality.js` (bagian 8-10 arsip) **belum diverifikasi ulang** terhadap arah produk terbaru; konfirmasi dulu sebelum dilanjutkan.

### 0.5 Aturan kerja & larangan ide berulang
- Balasan Indonesia, ringkas; kode hemat; **jangan `npm test`/build/`git status|diff` otomatis**; Windows PowerShell; circuit breaker 2x gagal berturut-turut → stop & laporkan.
- **JANGAN usulkan lagi:** terjemah Live Chat/Super Chat (sudah ada `TransChat`), toggle Basic/Advanced, Fullscreen Quick Controls/Command Strip, Click-a-Word Lookup, Snap Subtitle Frame, atau apa pun yang sudah ada di 0.2.
- Jaga: SVG ID tema harus deterministik (`itl-wuwa-fade-left`, `itl-p5-bubble-path`); mock `classList` tes tak iterable → guard `Symbol.iterator`; mode Subtle memakai `.anim-level-subtle .anim-cue-in` (jangan ganti kelas).
- Dokumen audit lengkap ada di folder artifact percakapan (`reaudit_final_v26.md`, `deep_bughunt_round3_v26.md`, `reaudit_round4_and_improvements.md`).

---

## 1. Project Identity & Stack
- **Name:** **ImmerseTL**
- **Local Path:** `C:\PROJECT\Extensions\ImmerseTL`
- **GitHub:** `https://github.com/Zealotch/ImmerseTL` (branch: `main`)
- **Type:** Chrome Extension (**Manifest V3**), **100% Non-AI**, **Zero-Bundler** (vanilla JS/CSS/HTML loaded directly).
- **Product Direction (diperbarui):** YouTube CC / Subtitle viewing & customization (Watch, Theater, Fullscreen, Miniplayer/Compact, Shorts, Live) **+ fitur OCR Snip Translate** untuk teks non-CC (hardsub, teks game, UI) sebagai modul lazy-load. Digabung di ImmerseTL; fitur serupa di ekstensi lain (TransChat dll) dihapus HANYA setelah snip di sini stabil dan dipakai harian. **Tetap tanpa Anki/dictionary/language-learning bloat.**
- **Test Runner:** Node.js 22 built-in `node:test` (`npm test` runs all `tests/*.test.js` except `e2e.test.js`). GitHub Actions CI runs in `.github/workflows/test.yml`.

---

## 2. (ARSIP v2.2.0) Current State — sudah usang, lihat Bagian 0
- **Last Pushed Release:** `v2.1.0` (commit `d40cf72`, tag `v2.1.0`).
- **Current Working Tree (Uncommitted `v2.2.0` work):**
  1. **Popup Modularization (Stage 1):** Extracted `popup/popup-core.js` (anti-flash accent, `normalizeUiAccent`, `updateRangeFill`, `createCustomSelectManager`) and `popup/popup-preview.js` (`replayAnimationPreview`, `initFeaturePreviewStage`) from `popup.js` with automatic Node `require()` fallback for unit tests.
  2. **Subtle Box Texture Overlay (Stage 2):** Added `subtitleTexture` (`none` | `grain` | `scanline` | `paper` | `grid`) in `common.js`, `content/settings.js`, `content/overlay.js`, `styles.css` (pure CSS `::before` with `:not(.theme-invisible):not(.theme-comicHeist)` guard), `popup.html` (inside `#layoutShapeGroup`), `popup.css`, `popup.js` (live preview + presets + channel profile + backup/restore), and 5 locales.
  3. **4 New Subtitle Animations (Stage 3):** Added `drop-in`, `zoom-fade`, `type-snap`, `glow-reveal` to `common.js`, `styles.css`, `content/overlay.js`, `popup.html`, `popup.css`, `popup/popup-preview.js`, and 5 locales.
  4. **Unified Solid | ✨ Gradient Color Switcher:** Replaced duplicate Text Gradient dropdown with a `Solid | ✨ Gradient` segmented toggle in **Subtitle Text Color** (`popup.html`, `popup.css`, `popup.js`). Gradients have matching exclusive emojis (`🏆 Gold RPG`, `⚡ Cyber Cyan-Pink`, `🌸 Sakura Sunset`, `❤️‍🔥 Red Crimson`, `❄️ Ice Blue`); manual color picker is Solid-only.
  5. **Visual Polish & Fixes:**
     - Fixed **Text Gradient** on `Invisible` theme turning dark when Outline & Shadow is ON (`styles.css`: `text-shadow: none`, clean `drop-shadow`, `display: inline` on `.yt-highlight-*` to eliminate Chromium `background-clip: text` corner flag glitch, clean `.yt-auto-emoji`, boosted `theme-invisible` Ambient Glow).
     - `#previewBgToggle` (`🌙` / `☀️`) is shown **only** for `vtuberPop` (**Holo-Pop (VTuber)**).
  6. **Auto-Save Font Size per Player Mode & Independent Fullscreen Position:**
     - Added `theaterFontSize: null`, `fullscreenFontSize: null`, `fullscreenDragX: 0`, `fullscreenDragY: 0` (`common.js`, `content/overlay.js`, `content/drag.js`, `content/settings.js`).
     - `getActivePlayerMode()` distinguishes `default`, `theater`, `fullscreen`, `shorts`.
     - Fullscreen defaults to `+25%` of `fontSize` (max `72px`) until adjusted via `A+`/`A-`, then auto-saves to `fullscreenFontSize`. Dragging in Fullscreen saves to `fullscreenDragX/Y` independently of Normal/Theater.
- **Test Status:** `npm test` → **275/275 passing, 0 failed**.

---

## 3. Architecture & Key Files
- `manifest.json` — MV3 manifest (currently `2.1.0`, bump to `2.2.0` on release).
- `common.js` — Shared `DEFAULT_SETTINGS`, `THEME_TOKENS` (19 themes), `PRESETS`, `UI_ACCENTS` (8 presets), `SUBTITLE_ALIGNS`, `SUBTITLE_RADII`, `SUBTITLE_TEXTURES`, `DUAL_REF_COLORS`, `TEXT_GRADIENTS`, `CHANNEL_PROFILE_KEYS`, `validateSettings()`, `buildBackupPayload()`, `parseBackupPayload()`, `encodeShareCode()`, `decodeShareCode()`.
- `background.js` — MV3 service worker (Google Translate endpoint + romaji parsing).
- `locales.js` — Dynamic 5-language UI dictionary (`en`, `id`, `ja`, `ko`, `zh-CN`).
- `_locales/en/messages.json` & `_locales/id/messages.json` — Chrome i18n locale files (must stay in sync with all `data-i18n` keys in `popup.html`).
- `popup.html`, `popup.css`, `popup.js` — Extension popup UI (4 tabs: General, Theme, Features, System).
- `popup/popup-core.js` — Shared popup UI utilities (accent anti-flash, range fill, custom glass select).
- `popup/popup-preview.js` — Live Animation Preview (`#animPreviewStage`) & Live Feature Preview Stage (`#featurePreviewStage`).
- `styles.css` — All in-page YouTube subtitle overlay styles, 19 themes, 16 animations, textures, Dual-Sub hierarchy, Shorts & Compact Player safe-zones.
- `content/` — Modular content scripts (`content.js`, `settings.js`, `overlay.js`, `caption-source.js`, `caption-processor.js`, `theme-renderer.js`, `drag.js`, `history.js`, `ambient-glow.js`, `translator.js`, etc.).
- `tests/` — 275 automated unit tests (`npm test`).

---

## 4. Critical Constraints & Gotchas
1. **Working Directory:** Always prefix PowerShell commands with `Set-Location 'C:\PROJECT\Extensions\ImmerseTL'`.
2. **Global `button { width: 100%; }` in `popup.css`:** Any inline, icon, or pill button in `popup.html` MUST explicitly set `width: auto !important;` or a fixed pixel width so it does not stretch across its parent flex row.
3. **i18n Parity Enforcement:** Every `data-i18n` / `data-i18n-title` / `data-i18n-placeholder` attribute in `popup.html` MUST exist in all 5 languages in `locales.js` AND in `_locales/en/messages.json` and `_locales/id/messages.json` (verified by `tests/phase-a-audit-fixes.test.js` & `tests/ui-localization.test.js`).
4. **Release ZIP Checklist:** When building `ImmerseTL-v2.2.0.zip`, include:
   `manifest.json`, `background.js`, `common.js`, `locales.js`, `popup.html`, `popup.css`, `popup.js`, `styles.css`, `icon_ImmersiveTL.png`, `_locales`, `assets`, `content`, **`popup`**.
   Exclude: `.git`, `node_modules`, `tests`, `*.zip`, `.github`, `PROJECT_CONTEXT.md`, `package*.json`, `ZIP/`.
5. **Git Safety:** Never run `git commit` or `git push` without explicit user permission.
6. **Communication Style:** Concise Indonesian replies, straight to the point, no filler.

---

## 5. (ARSIP) Immediate Next Steps v2.2.0 — sudah usang, lihat Bagian 0.3
1. **Release `v2.2.0`** (when user requests):
   - Bump `2.1.0` → `2.2.0` in `manifest.json`, `package.json`, `popup.html`, `README.md`.
   - Run `npm test` (confirm 275/275 pass).
   - Build `ImmerseTL-v2.2.0.zip` (remembering to include `popup/`).
   - `git add` (including `popup/` and `tests/v22-*.test.js`, excluding `*.zip` & `PROJECT_CONTEXT.md`), commit, tag `v2.2.0`, push to `origin main --tags`, and provide GitHub Release notes.
2. **Candidate Future Features (v2.3+):**
   - Quick Copy Subtitle (`📋` in Mini Hover Toolbar / double-click to copy).
   - Minimum Display Hold Time (`Off / 1.5s / 2.5s`) for fast-talking / Live ASR captions.
   - Custom Spoiler / Word Blur Filter.


---

## 6. Blueprint Siap Eksekusi: Minimum Display Hold Time (v2.2.x/v2.3)
- **Dasar:** `CAPTION_HIDE_GRACE_MS = 500` di `content/caption-source.js#L6`, dipakai di `setTimeout(runHideGrace, ...)` (~L272). Kalimat baru sudah membatalkan timer (~L205-216). `cue-stabilizer.js` TIDAK diubah.
- **Setting:** `minHoldTime`: `'off'|'1500'|'2500'`, default `'off'` (off = 500 ms lama). Delay efektif = `max(500, holdMs)` sejak CC hilang (versi sederhana).
- **File:** `common.js` (DEFAULT_SETTINGS, validateSettings whitelist, opsional CHANNEL_PROFILE_KEYS) → `content/settings.js` (applySettingsPatch live) → `caption-source.js` (helper `getHideGraceMs()`; cek 11 referensi hideGrace lain) → `popup.html/js/css` (segmented Off/1.5s/2.5s di tab Features; button `width:auto !important`) → `locales.js` 5 bahasa + `_locales/en|id` → `tests/v23-min-hold.test.js` (default, validasi, delay 500/1500/2500, i18n parity).
- **Risiko:** ghost 400 ms menambah total hilang; pastikan Shorts/Live/heartbeat tidak bypass grace.
- **Keputusan menunggu:** UI di tab Features atau General; ikut channel profile (disarankan) atau global.

## 7. Status Independent Fullscreen Position
- SUDAH ADA (drag.js#L123-125, overlay.js#L120, settings.js#L233-272, common.js#L300-301/814-815).
- Fix: `popup.js` Reset Position kini juga me-reset `fullscreenDragX/Y`. Belum ada test khusus untuk ini (opsional tambah di `tests/v22-*.test.js`).
- Posisi drag sengaja tidak ada di CHANNEL_PROFILE_KEYS (sama seperti dragX/shortsDragX). Clamp drag sudah ada (`calculateClampBounds`).


---

## 8. Blueprint (BELUM DIKERJAKAN): Snip OCR Translate + Overhaul Kualitas Terjemahan
**Tujuan:** teks yang tidak ada di CC (hardsub, teks game, UI) bisa di-snip langsung di video → OCR → terjemahan ke bahasa tujuan → tampil di popover. Referensi: ekstensi lain pengguna ("Video Snip OCR", OCR.space API key) yang dinilai kaku.

### UX (target: 2 klik, tanpa setting wajib)
1. Tombol `✂` di Mini Hover Toolbar + hotkey (mis. `Alt+S`). Video otomatis pause.
2. Drag kotak area di atas video (overlay crosshair, `Esc` batal).
3. Popover dekat area: teks asli (Kanji/Hiragana/dll), romaji/pinyin, terjemahan target. Tombol: Copy, Retry, Resume video.
4. Bahasa sumber default **Auto**; bahasa tujuan ikut `targetLang`, bisa diganti cepat di popover.
5. Tidak perlu API key untuk pemakaian default.

### Pilihan mesin OCR (diputuskan: engine berlapis, tanpa AI berbayar)
| Opsi | Plus | Minus |
|---|---|---|
| Tesseract.js (WASM, lokal) | Offline, tanpa key, privat | Wajib vendoring file worker/core + traineddata (JPN ± 10-15 MB per bahasa), melanggar "zero-bundler" ringan; akurasi teks video/game sedang |
| OCR.space (free key) | Ringan, akurasi JPN lumayan | Perlu key & internet, limit, gambar dikirim ke pihak ketiga (alasan "kaku" di ekstensi lama) |
| Chrome `TextDetector` (Shape Detection) | Native, nol ukuran | Tidak tersedia stabil di desktop |
**Rekomendasi:** Default = Tesseract.js lokal (bahasa diunduh sekali lewat pilihan, disimpan di `chrome.storage`/cache) agar tanpa key. OCR.space opsional di System tab sebagai mesin akurasi lebih tinggi (key kosong = tidak aktif, jangan pakai shared key). Pra-proses canvas: crop, scale 2-3x, grayscale/threshold untuk akurasi.
**Perlu diverifikasi sebelum coding:** ukuran bundle akhir ZIP, CSP MV3 untuk WASM (`wasm-unsafe-eval` di manifest), performa di PC pengguna.

### Kanji/Hiragana/semua bahasa
- Romanisasi: `background.js` sudah punya romaji parsing (cek cakupan). Google Translate endpoint `dt=rm` memberi translit untuk banyak bahasa → pakai untuk JA/KO/ZH/RU/dll tanpa dictionary.
- Furigana per-kanji butuh kamus morfologi (kuromoji ~17 MB). Tunda; jadikan opsional v2.4+. Alternatif ringan: klik kata → tooltip arti (dari Translate per kata).
- Auto-detect bahasa dari OCR (`sl=auto`), tampilkan lencana bahasa terdeteksi.

### Overhaul kualitas terjemahan (inti permintaan "benar-benar paham")
1. **Konteks:** kirim kalimat sebelumnya + sekarang sekaligus (window 2-3 cue), ambil hanya bagian terjemahan terakhir; kurangi terjemahan harfiah per fragmen ASR.
2. **Pembersihan ASR/OCR:** hapus `[Music]`, pengulangan, spasi/ligatur aneh, gabung baris OCR yang terpotong sebelum diterjemahkan.
3. **Glossary** (sudah ada helper di `common.js`): terapkan juga ke hasil OCR; lindungi nama diri (placeholder token sebelum translate, kembalikan sesudah).
4. **Cache** hasil per (teks, sl, tl) agar hemat dan instan; batasi ukuran.
5. **Fallback berantai:** Google web endpoint → Chrome `Translator` API (`[Local]`) → tampilkan teks asli + pesan jelas. Tidak ada API berbayar/AI.
6. Tombol "Terjemahan alternatif" (retry dengan konteks berbeda/tanpa konteks) di popover.

### Rencana file (saat eksekusi)
- Baru: `content/snip-ocr.js` (UI seleksi + popover), `content/ocr-engine.js` (adapter Tesseract/OCR.space), `content/translation-quality.js` (konteks, cleaning, glossary-protect, cache), `tests/v23-snip-ocr.test.js`.
- Ubah: `manifest.json` (urutan content scripts, web_accessible_resources, CSP WASM, versi), `content/overlay.js` (tombol toolbar), `content/translator.js` (pakai translation-quality), `background.js` (translit multi-bahasa, bila fetch perlu lewat service worker), `common.js` (setting `ocrEngine`, `ocrLang`, `snipHotkey`), `popup.html/js/css` (kartu "Snip OCR" di tab Features/System), `locales.js` 5 bahasa + `_locales`, `styles.css`.
- Batasan: video DRM/cross-origin bisa membuat `canvas.drawImage` tainted → fallback `chrome.tabs.captureVisibleTab` (butuh izin `activeTab`) lalu crop. Uji di YouTube biasa dulu.

### Urutan eksekusi disarankan
1. Spike kecil: seleksi + capture (captureVisibleTab) + Tesseract JPN pada 1 area, ukur akurasi/ukuran.
2. Popover + terjemahan + romaji.
3. Overhaul `translation-quality.js` (berlaku juga untuk CC reguler).
4. Popup UI, i18n, test, bump versi (target v2.3.0).

### Keputusan menunggu pengguna
- Setuju Tesseract lokal sebagai default (±10-15 MB tambahan ZIP) atau tetap OCR.space opsional saja?
- Furigana wajib sekarang, atau cukup romaji + arti kata?
- Ini masih sejalan dengan arahan produk "pure CC viewing, tanpa bloat belajar bahasa"? Snip OCR memperluas ke teks non-CC; pastikan memang diinginkan.


### 8b. Optimasi Memori & Ukuran (wajib untuk fitur Snip OCR)
- **Lazy total:** `snip-ocr.js` / `ocr-engine.js` TIDAK masuk `content_scripts`. Dimuat hanya saat tombol `✂` pertama kali ditekan (`chrome.scripting.executeScript` / dynamic injection). Pemakai CC biasa = overhead memori 0.
- **Ukuran ZIP:** bundel hanya worker + core WASM (satu varian SIMD-LSTM). Data bahasa TIDAK dibundel: unduh sekali sesuai bahasa yang dipilih (varian `tessdata_fast`, jauh lebih kecil dari `best`), simpan di Cache API/IndexedDB. Perkiraan, verifikasi saat spike.
- **Worker hemat:** satu worker, antrean, `terminate()` setelah idle ±30-60 detik; muat ulang dari cache saat dipakai lagi. Hanya bahasa aktif yang dimuat (bukan semua).
- **Gambar hemat:** crop area saja, batasi sisi terpanjang ±1200 px (scale up hanya jika teks kecil), grayscale + threshold, lalu `ImageBitmap.close()` dan buang canvas segera setelah OCR.
- **Cache terbatas:** LRU maks ±200 entri (teks,sl,tl) di memori; hasil OCR tidak disimpan ke disk.
- **Akurasi terbaik (hybrid):** Tesseract lokal default; bila confidence rendah tampilkan tombol "Coba OCR.space" (opsional, key sendiri). Dukung mode teks vertikal (`jpn_vert`). Pra-proses adaptif (invert untuk teks terang di latar gelap).
- **Privasi:** gambar tidak dikirim keluar kecuali pengguna memilih OCR.space.
- **Anggaran target:** idle < 1 MB tambahan; saat OCR aktif puncak memori worker dilepas ≤ 60 detik setelah selesai.


### 8c. Seamless: hilangkan lag "cold start" tanpa boros memori
- **Prewarm saat niat terdeteksi:** muat worker + data bahasa di background saat pointer masuk toolbar atau saat tombol `✂`/hotkey ditekan, sambil pengguna masih drag area (±1-2 dtk tertutup). Saat drag selesai, worker sudah siap.
- **Idle timeout adaptif:** default 3-5 menit (bukan 30-60 dtk) dan diperpanjang setiap pemakaian; opsi di System: `Hemat (30s) / Seimbang (3m) / Selalu siap (sampai tab ditutup)`.
- **Data bahasa dari cache lokal** (Cache API), tidak unduh ulang; unduh pertama saja dengan indikator progres.
- **Hasil instan bertahap:** tampilkan teks OCR dulu (±<1 dtk), terjemahan menyusul di popover (skeleton/loading kecil), bukan menunggu semuanya.
- **Terjemahan paralel:** mulai translate segera setelah OCR selesai; hasil cache (teks,sl,tl) langsung tampil bila snip area yang sama diulang.
- **Fallback cepat:** jika worker masih memuat >2 dtk, tampilkan "Menyiapkan OCR…" lalu lanjut otomatis, bukan gagal.
- **Target kinerja:** snip→teks <1,5 dtk (warm), <4 dtk (cold pertama); ukur saat spike.


### 8d. Keputusan Final (disepakati pengguna)
- Snip OCR **digabung ke ImmerseTL** sebagai modul lazy-load, bisa dimatikan; ukuran lebih besar diterima.
- Cakupan: **A (snip manual) + B (ingat area terakhir, hotkey kedua)**; **C (live OCR otomatis)** ditunda ke v2.4+ default mati.
- Engine: Tesseract lokal default + OCR.space opsional (key sendiri); data bahasa diunduh sekali & di-cache.
- Prewarm worker + idle timeout adaptif (8c). Furigana ditunda; romaji + arti kata cukup.
- Status: BELUM ada kode. Mulai dari spike (8 urutan eksekusi no. 1). Rilis v2.2.0 dulu ditunda, ditentukan pengguna.


### 9. Status Rilis v2.2.0 (diperbarui)
- Versi sudah di-bump ke `2.2.0` (manifest, package.json, popup.html, README). `ZIP/ImmerseTL-v2.2.0.zip` sudah dibuat (~250 KB).
- BELUM: `npm test` manual oleh pengguna, `git add/commit/tag v2.2.0/push`, dan GitHub Release notes (tunggu izin eksplisit).
- Isi rilis v2.2.0: modularisasi popup (`popup/`), tekstur box, 4 animasi baru, toggle Solid/Gradient, fix tema Invisible, font size per mode + posisi Fullscreen independen (+ fix Reset Position).


---

## 10. Roadmap Matang (v2.2.1 → v2.4) + Checklist Eksekusi
### Urutan rilis (risiko naik bertahap)
| Rilis | Isi | Alasan urutan |
|---|---|---|
| **v2.2.1** | Min Hold Time (bag. 6) + Quick Copy Subtitle (`📋` toolbar / double-click) | Kecil, aman, cepat; menguji alur rilis `gh` |
| **v2.3.0** | `translation-quality.js` (konteks, cleaning, glossary-protect, cache, fallback) | Meningkatkan CC reguler; juga fondasi OCR |
| **v2.4.0** | Snip OCR (A + B), lazy module, Tesseract lokal | Paling berisiko; butuh fondasi v2.3 |
| **v2.5+** | Live OCR (C), furigana opsional, Spoiler/Word Blur | Opsional, setelah v2.4 stabil |

### Definition of Done tiap fitur
1. Setting baru: `DEFAULT_SETTINGS` + `validateSettings` + live patch (`settings.js`) + popup + backup/restore + (jika perlu) channel profile.
2. i18n 5 bahasa + `_locales/en|id` (paritas).
3. Test baru `tests/v2x-*.test.js`; `npm test` 0 fail (dijalankan manual oleh pengguna).
4. Uji manual: Watch, Theater, Fullscreen, Shorts, Live, Miniplayer.
5. Bump versi di 4 tempat, README What's New, ZIP (termasuk `popup/` + file baru), commit/tag/push hanya atas izin, `gh release create` dengan path `C:\Program Files\GitHub CLI\gh.exe` bila `gh` tidak di PATH.

### Risiko & mitigasi (yang perlu diwaspadai)
- **Spike OCR gagal/akurasi rendah:** siapkan fallback OCR.space opsional; putuskan "go/no-go" dari hasil spike (target teks JPN hardsub terbaca ≥ ~85% pada 10 sampel; angka target, bukan fakta terukur).
- **Video cross-origin/DRM (canvas tainted):** gunakan `captureVisibleTab` + crop; uji di YouTube dulu. Izin baru (`activeTab`/`scripting`) memicu persetujuan ulang saat update, jelaskan di release notes.
- **CSP MV3 untuk WASM:** perlu `wasm-unsafe-eval`; verifikasi di spike sebelum membangun UI.
- **Unduh data bahasa gagal/offline:** tampilkan progres + retry; fitur lain tidak boleh terganggu.
- **Rate-limit Google Translate:** cache + fallback `Translator` lokal; jangan kirim beruntun saat live OCR (debounce, hanya saat teks berubah).
- **Regresi overlay:** modul baru tidak menyentuh `cue-stabilizer.js`/`caption-source.js` kecuali yang tercantum di blueprint.
- **Kuota/konteks AI:** kerjakan per tahap kecil, satu fitur per percakapan; mulai dengan `@PROJECT_CONTEXT.md`, jangan scan folder.

### Saran tambahan bernilai tinggi
- **Telemetri nol, tetapi catat diagnostik lokal:** tombol "Salin info debug" (versi, mode player, engine OCR) di System tab untuk mempermudah laporan bug.
- **Hotkey bisa diubah** lewat `chrome://extensions/shortcuts`; dokumentasikan di README.
- **Privacy note** di README: OCR lokal secara default, tidak ada gambar yang dikirim kecuali OCR.space dipilih.
- **Mode "Kualitas vs Cepat"** di setting terjemahan (konteks panjang vs instan) agar pengguna Live bisa memilih kecepatan.
- **Template prompt sesi baru:** "Implementasikan [fitur] sesuai bagian [n] PROJECT_CONTEXT.md, jangan jalankan npm test."
