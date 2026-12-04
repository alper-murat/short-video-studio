# 00 — System Overview & Architecture Boundaries

**Status:** `ACCEPTED` (2026-12-04) (Proje Sahibi Kararları A–E + 16 Review Düzeltmesi İşlendi)  
**Hedef:** TikTok & Instagram Reels için Apple Silicon macOS üzerinde **yalnızca bu Mac'te (`127.0.0.1`)** lokal çalışan, 3 duraklı insan onaylı, hibrit AI kısa video üretim stüdyosu (Faz 1 Hikayeleştirme + Faz 2 Uzun Video Klip Kesme).

---

## 1. C4 Level 1 — System Context

```mermaid
flowchart LR
    USER["İçerik Üreticisi / Mühendis<br/>(Lokal Tarayıcı — 127.0.0.1)"]
    STUDIO["Short Video Studio<br/>(Lokal Web Stüdyosu + Render Motoru)"]

    LLM["LLM Yönetmen<br/>(Gemini / Claude API)"]
    FAL["fal.ai Gateway<br/>(FLUX, Kling 3.0, Veo 3.1, Seedance, WhisperX)"]
    ELEVEN["ElevenLabs API<br/>(TR TTS PCM, Ses Klonlama, SFX)"]
    PEXELS["Pexels API<br/>(9:16 Stok B-Roll)"]
    R2["Cloudflare R2<br/>(Opsiyonel — Yalnızca IG Fallback)"]
    TIKTOK["TikTok Content Posting API<br/>(Desktop OAuth + FILE_UPLOAD)"]
    IG["Instagram Login Graph API<br/>(graph.instagram.com)"]

    USER <-->|"Storyboard, 3-Duraklı Onay,<br/>Canlı Önizleme, Yayınlama"| STUDIO
    STUDIO -->|"Senaryo & Tek Sahne Önerisi"| LLM
    STUDIO -->|"Keyframe, Image-to-Video, WhisperX"| FAL
    STUDIO -->|"TR Seslendirme (PCM) + Kelime Zamanlama"| ELEVEN
    STUDIO -->|"Dikey B-Roll Arama"| PEXELS
    STUDIO -->|"Chunked FILE_UPLOAD (Doğrudan Mac'ten)"| TIKTOK
    STUDIO -->|"Doğrudan Upload (veya Fallback R2 URL)"| IG
    STUDIO -. "IG Fallback Gerekirse" .-> R2
    R2 -. "video_url (Fallback)" .-> IG
```

---

## 2. C4 Level 2 — Container & Modül Mimarisi

```mermaid
flowchart TB
    subgraph PRESENTATION["Presentation & Edge Guard — apps/studio"]
        INST["instrumentation.ts (NEXT_RUNTIME=nodejs)<br/>(Env Load + Boot Sweep + JobRunner Singleton)"]
        MW["Next.js Security Middleware<br/>(Hostname Allowlist + Origin & Sec-Fetch-Site Guard)<br/>(Upload rotaları hariç -> inline guard)"]
        WEB["Next.js App Router UI<br/>(Dashboard, 3-Gate Studio, @remotion/player, /settings)"]
        API["Next.js Route Handlers<br/>(REST API + Kısıtlı HTTP Range Media Stream)"]
        RUNNER["Durable Job Runner<br/>(globalThis Singleton, bootId Lease — ADR-006)"]
    end

    subgraph DOMAIN["Domain Core — packages/core (Saf İş Mantığı)"]
        ROOT["resolveWorkspaceRoot()<br/>(Tek Kanonik Yol Çözümleyici)"]
        SCHEMAS["Zod Sözleşmeleri & API Contracts<br/>(TimelineSpec v1.0, StoryboardSpec, packages/core/contracts)"]
        FSM["CAS State Machine<br/>(last_safe_state + Cancel + Cost Ledger)"]
        REPOS["Repository Katmanı<br/>(SQLite WAL, v1 Exact DDL, BEGIN IMMEDIATE)"]
    end

    subgraph ADAPTERS["Infrastructure Adapters (Dış Dünya & Medya)"]
        PROV["packages/providers<br/>(LLM, fal.ai, ElevenLabs, Pexels)"]
        REM["packages/remotion<br/>(1080x1920 React Kompozisyon & Altyazı)"]
        FF["packages/media-ffmpeg<br/>(Clip Fit, 3-Katmanlı Ses, 2-Pass -14 LUFS, VideoToolbox)"]
        PUB["packages/publishers<br/>(TikTok FILE_UPLOAD, IG graph.instagram.com, Opsiyonel R2)"]
    end

    subgraph STORAGE["Lokal Kalıcılık (<workspace-root>/data — chmod 0700)"]
        SQLITE[("Tek Kanonik SQLite DB<br/>data/studio.sqlite (+ oauth_tokens, cost_ledger)")]
        ASSETS[("Ortak AI Asset Cache (20 GB Cap)<br/>data/assets/{kind}/{contentSha256}.{ext}")]
        LIB[("Müzik Kütüphanesi (Sweep Dışı)<br/>data/library/music/")]
        PROJDISK[("Proje Çıktıları & Upload (Sweep Dışı)<br/>data/projects/{id}/")]
        ENV[(".env.local (0600)<br/>API Anahtarları & Config")]
    end

    subgraph PHASE2["Faz 2 Yan Servis — workers/python-clipper"]
        PY["FastAPI CV/Audio Worker (127.0.0.1:8100)<br/>(Host/Origin Guard veya Shared Token)"]
    end

    INST --> RUNNER & REPOS
    WEB <--> MW <--> API
    API --> RUNNER & REPOS
    RUNNER --> FSM & REPOS
    RUNNER --> PROV & REM & FF & PUB
    REPOS --> ROOT & SQLITE
    FF & REM & PROV --> ASSETS & LIB & PROJDISK
    API --> ENV
    PY -. "HTTP POST /clip -> TimelineSpec v1.0" .-> RUNNER
```

---

## 3. Bağımlılık Kuralı (Clean / Hexagonal Dependency Rule)

```text
apps/studio (Composition Root, Middleware, instrumentation.ts & UI)
   ├── @studio/core          (Domain, Schemas, Contracts, DB, Paths — sıfır dış servis/SDK bağımlılığı)
   ├── @studio/providers     ──▶ @studio/core
   ├── @studio/media-ffmpeg  ──▶ @studio/core
   ├── @studio/publishers    ──▶ @studio/core
   └── @studio/remotion      ──▶ @studio/core/client (tarayıcı güvenli alt-giriş)
```

### Zorunlu Mimari Sınır Kuralları
1. **Browser vs Server İzolasyonu:** `@studio/core/client` ve `@studio/remotion` hiçbir `node:*` modülünü import edemez.
2. **SDK İzolasyonu:** Üçüncü parti SDK'lar (`@aws-sdk/client-s3` vb.) yalnızca ilgili adaptör paketinde bulunur; `apps/studio` doğrudan üçüncü parti SDK çağırmaz.
3. **Tek Kanonik Kök & Temiz DB (`CARD-00a`):** `resolveWorkspaceRoot()` yalnızca `@studio/core` içinde tanımlıdır. Mevcut ikili veritabanlarının ikisi de (`<root>/data/` ve `apps/studio/data/`) `CARD-00a`'da temizlenir/arşivlenir; tek kanonik `<root>/data/studio.sqlite` (klasör izni `0700`) eksiksiz `v1` şemasıyla sıfırdan oluşturulur.
4. **Disk Sınırları (Cache vs Kütüphane vs Proje):**
   - `data/assets/<kind>/<contentSha256>.<ext>`: Yalnızca AI önbelleği — **20 GB yumuşak tavan** + kullanıcı onaylı yetim temizliği (`CARD-00c`).
   - `data/library/music/`: Kullanıcının müzik kütüphanesi — 20 GB tavanı ve yetim temizliği kapsamı **dışındadır**.
   - `data/projects/{id}/`: Kullanıcı yüklemeleri (`uploads/`) ve final çıktılar (`exports/`) — 20 GB tavanı kapsamı dışındadır; proje silinince silinir.

---

## 4. Non-Functional Requirements (NFR Matrisi)

| Boyut | Hedef / Kısıt | Mimari Mekanizma |
| :--- | :--- | :--- |
| **Ağ, CSRF & Upload Güvenliği** | Yalnızca bu Mac (`127.0.0.1`), sıfır DNS rebinding, sıfır CSRF, 200 MB upload bozulmadan çalışmalı | `-H 127.0.0.1` bind + tüm isteklerde hostname-only `Host` allowlist (`localhost`, `127.0.0.1`, `[::1]`) + mutating isteklerde `Origin`/`Sec-Fetch-Site` guard; upload rotaları Next 15.5 `10 MB` middleware limitinden hariç tutulup `evaluateRequestSecurity` handler başında inline çağrılır |
| **Dayanıklılık & Crash Recovery** | Tarayıcı/sunucu kapanınca tamamlanan işler korunur; **habersiz para harcanmaz** | SQLite `jobs` (`lease_owner = bootId`, startup-only lease expiry, partial unique `idempotency_key`), `interrupted` + manuel onaylı devam (`ADR-006`) |
| **Maliyet Güvenliği & Bütçe** | Sert bütçe engeli yok; ama tahmin/gerçek defteri + ayarlanabilir yumuşak eşik + döngü koruması | `cost_ledger` (proje & aylık) + `/settings` yumuşak uyarı eşikleri (dokümanda sabit tutar yok) + bağımsız **max 3 otomatik retry** tavanı (`05-COST-LEDGER.md`) |
| **Bellek, Disk & OOM Koruması** | Chromium + FFmpeg RAM ve `/tmp` sızıntısı olmamalı; AI cache 20 GB'ı habersiz aşmamalı | Job Runner `render: 1`, `renderMedia({ concurrency })` ayrı ayar; `globalThis` in-flight `bundle()` cache + eski temp silme; 20 GB AI cache onaylı temizlik (`ADR-003`, `ADR-004`) |
| **Çıktı Medya Standardı** | TikTok & IG Reels tam teknik uyumu + klip–sahne süre eşleşmesi | `1080×1920`, `30 fps`, `H.264 yuv420p`, `AAC 192k 48kHz`, **2-pass `-14 LUFS`**, `+faststart`, `3:4` kapak, `trim / playbackRate ≥ 0.8 / freeze ≤ 0.5s` politikası |
| **Gizli Bilgi Koruması** | Public GitHub + lokal disk güvenliği | `.env.local` (`0600`), `data/` (`0700`), `/api/media` kısıtlı + `nosniff` + `CSP: sandbox` + `.svg` yasak, loglarda otomatik secret redaction, pre-commit hook (`ADR-007`) |
| **Runtime** | Node `>= 24.0.0` | `package.json` `engines.node = ">=24.0.0"` |
