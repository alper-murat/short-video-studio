# 04 — Local Security & Threat Checklist

**Status:** `ACCEPTED` (2026-12-04)  
**Tehdit Kapsamı:** Tek kullanıcılı lokal macOS (`127.0.0.1`) ortamı + public GitHub reposu + ücretli AI API anahtarları + dönen sosyal medya OAuth token'ları + kullanıcı dosya yüklemeleri + Headless Chromium.

---

## 1. Ağ, DNS Rebinding & CSRF Koruması (`CARD-00a`)
- [ ] **Loopback Bind:** `next dev -H 127.0.0.1 -p 3000` ve `next start -H 127.0.0.1 -p 3000`. Aynı Wi-Fi'daki cihazlar erişemez.
- [ ] **DNS Rebinding Koruması (`Host` Allowlist — GET Dahil):** `evaluateRequestSecurity` **her istekte** `Host` header'ından hostname'i ayrıştırır (port hariç) ve yalnızca `{"localhost", "127.0.0.1", "[::1]"}` kümesine izin verir.
- [ ] **CSRF Koruması (`Origin` + `Sec-Fetch-Site` — Gövdesiz POST Dahil):** Her `POST/PUT/PATCH/DELETE` `/api/*` isteğinde:
  1. `Origin` header'ı varsa hostname'i allowlist'te olmalı (`http://localhost:*`, `http://127.0.0.1:*`, `http://[::1]:*`).
  2. `Sec-Fetch-Site` header'ı `cross-site` veya `same-site` ise reddedilir (`same-origin`, `none` veya tarayıcı-dışı lokal curl için boş bırakılmışsa izinli).
  3. Gövdeli isteklerde (`Content-Length > 0` veya `Transfer-Encoding: chunked`) upload rotaları dışında `application/json` zorunludur.
- [ ] **Next 15.5 Upload Body Limiti (10 MB) Çözümü:** Next 15.5 `middlewareClientMaxBodySize` varsayılanı 10 MB olduğundan, upload rotaları (`/api/projects/*/scenes/*/upload`, `/api/projects/*/characters/*/upload`, `/api/assets/music`) `middleware.ts` `matcher`'ından hariç tutulur ve bu handler'ların **ilk satırında `evaluateRequestSecurity` inline çağrılır** (böylece 200 MB klip ve 25 MB müzik yüklemeleri kırılmaz ve korumadan düşmez).

## 2. Dosya Sistemi, `/api/media` & Upload Güvenliği (`CARD-00a`, `CARD-00c`, `CARD-02`, `CARD-06`)
- [ ] **Dizin İzni:** `<root>/data/` klasörü `0700` (yalnızca sahip okur/yazar — içinde `studio.sqlite` ve düz metin `oauth_tokens` vardır). `.env.local` dosyası `0600`.
- [ ] **`/api/media` Kısıtı:**
  - Yalnızca `projects/`, `assets/`, `library/music/` alt yollarına izin verilir; `studio.sqlite` asla servis edilemez.
  - `fs.realpathSync` ile **symlink kaçışı** kontrol edilir (çözümlenen gerçek yol da izinli alt kök içinde olmalıdır).
  - Katı uzantı allowlist'i: `.mp4`, `.mov`, `.webm`, `.mp3`, `.wav`, `.m4a`, `.png`, `.jpg`, `.jpeg`, `.webp` (**`.svg` yasaktır** — stored XSS riski sıfırlanır; demo placeholder'lar PNG üretir).
  - Tüm `/api/media` yanıtlarında `X-Content-Type-Options: nosniff` ve `Content-Security-Policy: sandbox; default-src 'none'` header'ları zorunludur.
- [ ] **Upload Doğrulaması:** Kullanıcı dosya adları asla doğrudan diske yazılmaz (`<prefix>_<id>_<uuid><validatedExt>`). Uzantı strict allowlist ile doğrulanır; video ≤ 200 MB, görsel ≤ 20 MB, müzik ≤ 25 MB.

## 3. Headless Chromium & FFmpeg Enjeksiyon Koruması (`CARD-00a`, `CARD-09`)
- [ ] **SSRF & Host Header Zehirlenmesi:** `runFinalRender` headless Remotion tarayıcısına asla `req.nextUrl.origin` geçirmez; sabit `http://127.0.0.1:${process.env.PORT || 3000}` kullanılır. `TimelineSpec` içindeki tüm medya yolları yalnızca `/api/media?file=...` yerel yollarıdır (dış untrusted URL render edilmez).
- [ ] **FFmpeg Komut Enjeksiyonu:** FFmpeg her zaman `child_process.execFile` (shell=`false`) ile argüman dizisi olarak çağrılır; dosya yolları asla `-` ile başlamayacak şekilde tam mutlak yol (`path.resolve`) verilir.

## 4. Gizli Anahtarlar, OAuth Token'ları & Log Redaction (`CARD-01`, `CARD-11`)
- [ ] **Zero-Plaintext API:** `GET /api/settings/env` ve `GET /api/status` gizli alanlarda yalnızca `••••••••1234` döner.
- [ ] **URL'de Anahtar Yok:** Gemini `x-goog-api-key`, Instagram/TikTok `Authorization: Bearer` header'ı kullanır.
- [ ] **Autofill Koruması:** `/settings` gizli input'ları `autoComplete="new-password"` taşır.
- [ ] **OAuth Token İzolasyonu:** Dönen TikTok/Instagram token'ları `.env.local` yerine `oauth_tokens` tablosunda tutulur; token refresh tekil (serialized) çalışır; PKCE + CSRF `state` zorunludur; HTTPS tünel açılmaz.
- [ ] **Log & DB Redaction:** `redactSecrets(text)` tüm `console.error`, `jobs.error_log` ve `publications.error_message` kayıtlarına yazmadan önce uygulanır (`05-COST-LEDGER.md`).
- [ ] **Git Pre-Commit Hook:** `.githooks/pre-commit` `.env.local`, `data/`, `*.sqlite*` ve secret pattern'larını (`AIza`, `sk-`, `ghp_`, `gho_`, `AKIA`, `PRIVATE KEY`) commit öncesi engeller.

## 5. Faz 2 Python Worker Güvenliği (`CARD-12`)
- [ ] `workers/python-clipper` yalnızca `127.0.0.1:8100` dinler; `Host`/`Origin` allowlist veya yerel paylaşımlı `X-Clipper-Token` header'ı ile korunur.
