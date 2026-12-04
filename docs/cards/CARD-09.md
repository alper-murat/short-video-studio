# CARD-09 — Final 9:16 Render, Bundle Cache, 2-Pass `-14 LUFS`, SFX Fit & `TimelineSpec v1.0` Freeze

* **Epic:** Epic 3 — Durak 3: AI Video, Canlı Önizleme & Sinematik Render
* **Öncelik:** P0
* **Bağımlılıklar:** `CARD-07`, `CARD-08`
* **İlgili Dokümanlar:** `ADR-004`, `ADR-005`, `ADR-006`, `02-DATA-AND-CONTRACTS.md`, `timeline-v1.schema.json`
* **Durum:** `TODO`

---

## 1. Hedef ve Kapsam

Canlı önizlemesi onaylanan zaman çizelgesinden disk sızıntısı ve OOM olmadan TikTok & Instagram Reels teknik standartlarına birebir uyumlu `1080×1920` `.mp4` çıktı, klip fit politikasıyla senkron native SFX + **2-pass EBU R128 `-14 LUFS`** 3 katmanlı ses master'ı ve `9:16` + `3:4` kapaklar üretmek; kart sonunda **`TimelineSpec v1.0` sözleşmesini dondurmak**.

**Render Önkoşulu (Bayat Girdi Engeli):** `POST /render`; `projects.audio_stale = 1` iken, herhangi bir sahnenin videosu eksikken veya herhangi bir `ai_video` sahnesinde `keyframe_stale = 1` / `video_stale = 1` varken **`422 DOMAIN_PRECONDITION`** döner (proje durumu değişmez). Render başarısında `final_video_stale = 0` yalnızca bu önkoşul sağlandığı için güvenle yazılır.

### In-Scope
1. **Remotion Bundle Cache & Temp Temizliği (`apps/studio/src/lib/remotion-bundle.ts`):**
   - `globalThis.__remotionBundleCache` üzerinde **in-flight Promise** önbelleği (eşzamanlı iki çağrı çift Webpack build başlatamaz).
   - `NODE_ENV === "production"` ortamında kalıcı cache; `dev` ortamında **`packages/remotion/src`**, **`packages/core/src`** ve **`packages/remotion/package.json`** fingerprint değişiminde invalidation.
   - Cache geçersizlendiğinde önceki `@remotion/bundler` temp klasörü `fs.rmSync(..., { recursive: true, force: true })` ile silinir (disk sızıntısı sıfır).
2. **İki Ayrı Concurrency Ayarı & Sabit Taban URL:**
   - Job Runner (`CARD-00b`) `final_render: 1` (aynı anda tek video render).
   - Remotion `renderMedia({ concurrency })` (tek render içi Chromium sekme sayısı, `REMOTION_RENDER_CONCURRENCY`, varsayılan `2`).
   - Medya taban URL'si her zaman sabit `http://127.0.0.1:${process.env.PORT || 3000}` (`Host` header asla kullanılmaz).
3. **Klip Fit Senkron Native SFX & 2-Pass `-14 LUFS` 3 Katmanlı Ses (`packages/media-ffmpeg`):**
   - `hasNativeSfx === true` olan sahne videolarından ses akışı ayıklanırken, video ile **birebir aynı `trimStartSec`, `playbackRate` (`atempo`) ve `freezeTailSec` (sona sessizlik dolgusu)** uygulanır (Karar B).
   - 3 katmanlı miksaj: Katman 1 Anlatıcı + Katman 2 Fit-Senkron Ortam SFX (`-18 dB`) + Katman 3 Fon Müziği (`-22 dB`, destekleniyorsa `sidechaincompress` ducking).
   - **Two-Pass `loudnorm` Mastering:**
     - *Pass 1:* `loudnorm=I=-14:TP=-1.0:LRA=11:print_format=json` ile gerçek `measured_I`, `measured_TP`, `measured_LRA`, `measured_thresh`, `offset` ölçümü.
     - *Pass 2:* Ölçülen değerlerle `loudnorm=I=-14:TP=-1.0:LRA=11:measured_I=...:linear=true` + `-f mp4`, AAC 192k 48kHz.
   - Remotion video + master ses `-c:v copy -c:a copy -movflags +faststart` ile mux edilir; `final_video_sha256` hesaplanır.
4. **9:16 & 3:4 Kapak + `ffprobe` Çıktı Doğrulaması:**
   - `cover_9x16.jpg` + `cover_3x4.jpg` (`1080×1440` merkezli) üretilir.
   - `ffprobe` ile `1080×1920`, `h264`, `aac`, `yuv420p` ve süre doğrulanmadan proje `READY` yapılmaz.
5. **`TimelineSpec v1.0` Dondurma (Freeze Milestone):**
   - Kart sonunda [timeline-v1.schema.json](../contracts/timeline-v1.schema.json), [timeline-v1.fixture.json](../contracts/timeline-v1.fixture.json) ve `packages/core/src/schemas/timeline.ts` birebir eşitlenip `FROZEN` olarak kilitlenir (`CARD-12` buna bağlanır).

### Out-of-Scope
- Sosyal medya yükleme ve yayınlama (`CARD-10`, `CARD-11`).

---

## 2. Test Planı (`node --test`)
1. `packages/media-ffmpeg/test/render-audio-mix.test.ts` (gerçek FFmpeg + sentetik WAV/MP4):
   - Native SFX `atrim + atempo(0.85) + freezeTail(0.3s)` süre doğrulaması.
   - Two-pass `loudnorm` Pass 1 JSON parse + Pass 2 `-14 ±1 LUFS` & `aac 48000Hz` doğrulaması.
   - `extractPlatformCovers` `1080×1920` ve `1080×1440` doğrulaması.
2. `apps/studio/test/remotion-bundle-cache.test.ts`: In-flight promise paylaşımı ve invalidation sonrası eski temp klasörünün silinmesi.
3. `packages/core/test/timeline-v1-contract.test.ts`: `timeline-v1.fixture.json` dosyasının Zod `TimelineSpecSchema` ile sıfır hata doğrulanması.
4. `apps/studio/test/render-precondition.test.ts`: `audio_stale = 1` veya `ai_video` sahnesinde `keyframe_stale`/`video_stale = 1` iken `POST /render` `422 DOMAIN_PRECONDITION` döner ve proje durumu değişmez; tüm girdiler tazeyken render başarısı `final_video_stale = 0` yazar.

---

## 3. Definition of Done (DoD)
- [ ] `POST /render` Job Runner (`202`, `final_render: 1`) üzerinden çalışıyor; 2. renderda temp disk sızıntısı sıfır.
- [ ] Native SFX video fit oranıyla senkron ve final ses **2-pass `-14 LUFS`** geçiyor.
- [ ] `TimelineSpec v1.0` donduruldu ve kontrat testi yeşil.
- [ ] `npm run typecheck && npm run test && npm run build` yeşil.
