# CARD-10 — Cloudflare R2 Yükleme & Temizleme *(Opsiyonel — Yalnızca Instagram Fallback)*

* **Epic:** Epic 4 — Dağıtım & Sosyal Medya Yayınlama
* **Öncelik:** P2 (Koşullu — `VERIFY-LIST.md` `V-03` Spike Sonucuna Bağlı)
* **Bağımlılıklar:** `CARD-01`, `CARD-09`
* **İlgili Dokümanlar:** `ADR-007`, `08-PROVIDER-PORTS.md`, `VERIFY-LIST.md` (`V-03`)
* **Durum:** `TODO`

---

## 1. Hedef ve Kapsam (Karar A)

* **TikTok** doğrudan Mac'ten chunked **`FILE_UPLOAD`** kullanır — R2'ye hiçbir zaman ihtiyaç duymaz.
* **Instagram (`graph.instagram.com`)** için önce `VERIFY-LIST.md` `V-03` spike'ı yapılır:
  - Eğer **Instagram Login** doğrudan/resumable Reels video upload'u destekliyorsa **bu kart opsiyonel/atılabilir** olur (R2 hesabı gerekmez).
  - Eğer Instagram Login yalnızca herkese açık `video_url` kabul ediyorsa bu kart **yalnızca Instagram fallback** amacıyla uygulanır.

### In-Scope (Fallback Gerekirse)
1. **Stream Tabanlı R2 Yükleme (`packages/publishers/src/r2.ts`):**
   - `fs.createReadStream` + `ContentLength` (RAM'e tek seferde yüklemez).
   - `final_video_sha256` aynıysa önceki başarılı R2 URL'si yeniden kullanılır (Instagram retry'ında tekrar upload yapılmaz).
2. **Erişilebilirlik Doğrulaması (`verifyPublicUrl`):**
   - Yükleme sonrası `HEAD <publicUrl>` ile `HTTP 200` + `Content-Type: video/mp4` doğrulaması.
3. **Temizleme:**
   - `deleteR2Object(key)` ve yayın tamamlandıktan sonra R2 nesnesini temizleme seçeneği.

### Out-of-Scope
- TikTok yükleme (TikTok `CARD-11`'de doğrudan `FILE_UPLOAD` kullanır).

---

## 2. Test Planı (`node --test`)
1. `packages/publishers/test/r2.test.ts` (mock S3 + mock HTTP `HEAD`): stream upload parametreleri, `HEAD 403/404` açıklayıcı hata, aynı `final_video_sha256` yeniden kullanım testi.

---

## 3. Definition of Done (DoD)
- [ ] `V-03` spike sonucu belgelendi (gerekiyorsa uygulandı, gerekmiyorsa `SKIPPED / OPTIONAL` işaretlendi).
- [ ] Uygulandıysa tüm R2 testleri ve `build` yeşil.
