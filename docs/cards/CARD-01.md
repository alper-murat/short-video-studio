# CARD-01 — Güvenli API Anahtarı Yönetimi, Bütçe Eşikleri & Canlı Bağlantı Testi (`/settings`)

* **Epic:** Epic 0 — Altyapı, Güvenlik & Test Temeli
* **Öncelik:** P0
* **Bağımlılıklar:** `CARD-00a`
* **İlgili Dokümanlar:** `ADR-007`, `04-THREAT-CHECKLIST.md`, `05-COST-LEDGER.md`, `VERIFY-LIST.md` (`V-04`)
* **Durum:** `IN REVIEW` (`CARD-00a` üzerine tüm review bulguları ve testler tamamlanıp kapatılacak)

---

## 1. Hedef ve Kapsam

`/settings` üzerinden tüm API anahtarlarını güvenle kaydetmek/test etmek ve `05-COST-LEDGER.md` uyarınca ayarlanabilir yumuşak bütçe eşiklerini (proje bazlı & aylık) yönetmek.

### In-Scope
1. **`env-store.ts` Sertleştirme:**
   - **Tüm `.env.local` anahtarlarını yükle:** `syncRootEnvIntoProcess()` dosyadaki **TÜM** anahtarları yükler (`STUDIO_DATA_DIR`, `FFMPEG_PATH`, `DEFAULT_LLM_PROVIDER`, `PYTHON_CLIPPER_URL` dahil); allowlist **yalnızca UI yazmalarını** kısıtlar.
   - `next.config.ts` içindeki `process.loadEnvFile` kaldırılır; ilk DB erişiminden önce `instrumentation.ts` (`CARD-00a`) `env-store` yüklemesini çağırır.
   - Başlangıçta mevcut `.env.local` `0600` değilse `fs.chmodSync(envPath, 0o600)` zorlanır.
   - `sanitizeEnvValue` ↔ `parseEnvContent` tam **escape/unescape simetrisi** (`\\`, `\"`).
   - `ino + mtimeMs + size` parmak izi + `globalThis` önbellek (dosya değişmediyse 0 disk okuma, her erişimde `process.env` senkronu; yalnızca `loadedFromFile` setindeki silinen anahtarlar kaldırılır, shell'den export edilenlere dokunulmaz).
   - Serialized yazma kuyruğu + `crypto.randomUUID()` atomik rename.
2. **Header Tabanlı Canlı Bağlantı Testleri (`/api/settings/test`):**
   - Gemini → `x-goog-api-key` header; Instagram → `Authorization: Bearer` header (URL'de anahtar yok).
   - `fal.ai` → `VERIFY-LIST.md` `V-04` ile doğrulanan gerçek auth-checking endpoint (404 false-positive yok).
   - ElevenLabs & TikTok → kısıtlı scope'lar için açıklayıcı Türkçe teşhis mesajı; hata çıktıları `redactSecrets()`'ten geçer.
3. **Yumuşak Bütçe Uyarı Eşikleri (Karar C — `05-COST-LEDGER.md`):**
   - `/settings` içinde `studio_settings` tablosuna yazılan opsiyonel iki alan: **Proje Başına Yumuşak Uyarı (\$)** ve **Aylık Yumuşak Uyarı (\$)** (sert engel yok, sabit tutar yok; boş bırakılabilir).
   - Aylık gerçekleşen toplam harcama (`cost_ledger`) özeti gösterilir.
4. **UI Düzeltmeleri (`/settings`):**
   - Tüm gizli alanlarda `autoComplete="new-password"`.
   - Dropdown alanlarında (`GEMINI_MODEL`, `TIKTOK_POST_MODE`) varsayılan görünen değer ile draft state'i eşitlenir (`null` kaydetme bug'ı giderilir).
   - Sıfır açık metin yanıtı (`••••••••1234`).

### Out-of-Scope
- Dönen TikTok/Instagram OAuth token yönetimi (`CARD-11` — `oauth_tokens` tablosu).
- Marka şablonları CRUD (`CARD-02`).

---

## 2. Test Planı (`node --test`)
1. `apps/studio/test/env-store.test.ts` (temp dir üzerinde):
   - Unmanaged anahtarların (`STUDIO_DATA_DIR`, `FFMPEG_PATH`) okunup korunduğu, ancak UI `updateManagedEnvKeys` ile değiştirilemediği (allowlist reddi).
   - Escape/unescape round-trip, satır sonu enjeksiyon reddi, `ino+mtime+size` yenileme, shell env koruması, 5 eşzamanlı yazmanın serialized queue ile kayıpsız işlenmesi, `0600` izin ve zero-plaintext maskeleme testi.
2. Mock HTTP sunucusuyla `x-goog-api-key` / `Authorization: Bearer` header testi ve `fal.ai` geçersiz anahtar `ok: false` testi.

---

## 3. Definition of Done (DoD)
- [ ] `apps/studio/test/env-store.test.ts` tüm testleri yeşil.
- [ ] `next.config.ts` `process.loadEnvFile` kaldırıldı; `env-store` `instrumentation.ts`'te DB'den önce yükleniyor.
- [ ] `/settings` üzerinden yumuşak bütçe eşikleri kaydedilebiliyor ve aylık gerçekleşen harcama görünüyor.
- [ ] `npm run typecheck && npm run test && npm run build` yeşil.
