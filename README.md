# Short Video Studio — TikTok & Instagram Reels AI Stüdyosu

Apple Silicon macOS üzerinde lokal çalışan, **3 duraklı insan onaylı**, **Tam AI Video + Hibrit B-Roll destekli**, **3 katmanlı sinematik ses (-14 LUFS)** ve **Cloudflare R2 + TikTok/Instagram Reels otomatik yayınlama** özellikli kısa video üretim stüdyosu.

## Hızlı Başlangıç

### 1. Ortam Değişkenlerini Ayarla
```bash
cp .env.example .env.local
```
`.env.local` içine açtığınız API anahtarlarını girin (anahtar girmeden de **Demo Modu** ile 3 durağın tamamını ve `@remotion/player` canlı önizlemeyi test edebilirsiniz).

### 2. FFmpeg Kurulumu (Final MP4 Render İçin)
```bash
brew install ffmpeg
```

### 3. Bağımlılıkları Kur ve Stüdyoyu Başlat
```bash
npm install
npm run dev
```
Ardından tarayıcıda [http://localhost:3000](http://localhost:3000) adresini açın.

## Monorepo Yapısı
- `apps/studio` — Next.js App Router Web Stüdyosu (`@remotion/player` canlı 9:16 önizleme, 3 duraklı onay akışı, Safe-Zone rehberi, API & Ayarlar)
- `packages/core` — Ortak `TimelineSpec` / `StoryboardSpec` Zod şemaları, SQLite (`node:sqlite` WAL) veritabanı, 3 duraklı State Machine, hash önbellek & maliyet hesaplayıcı
- `packages/providers` — Gemini & Claude LLM, `fal.ai` Gateway (FLUX, Kling 3.0, Veo 3.1, Seedance 2.5, WhisperX), ElevenLabs Türkçe TTS/SFX, Pexels 9:16 Stok
- `packages/remotion` — 1080×1920 9:16 React kompozisyonu, Kinetik Türkçe Altyazı parçalama ve animasyon motoru, TikTok/IG Safe Zone rehberi
- `packages/media-ffmpeg` — 3 katmanlı sinematik ses miksajı (`sidechaincompress` audio ducking + `-14 LUFS`), Apple Silicon `h264_videotoolbox` encode ve 3:4 / 9:16 kapak çıkarma
- `packages/publishers` — Cloudflare R2 yükleyici, TikTok Content Posting API (`is_aigc`, draft/direct), Instagram Reels Graph API
- `workers/python-clipper` — Faz 2 uzun videodan otomatik klip kesme & aktif konuşmacı takibi (ASD) sözleşmesi
