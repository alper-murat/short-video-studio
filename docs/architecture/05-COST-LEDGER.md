# 05 — Cost Ledger, Soft Thresholds, Retry Cap & Secret Redaction

**Status:** `ACCEPTED` (2026-12-04) (Proje Sahibi Kararı C + Submitted/Actual Mutabakatı)

---

## 1. Tasarım İlkeleri (Karar C)
1. **Sert Bütçe Engeli (Hard Cap) Yoktur:** Hiçbir işlem sabit dolar tavanıyla bloklanmaz ve dokümanlarda sabit tutar kodlanmaz.
2. **3 Aşamalı Maliyet Defteri (`cost_ledger`: `estimate` → `submitted` → `actual`):**
   - **`estimate`:** Harcama onay diyaloğu açıldığında / onaylandığında kaydedilen aşama tahmini.
   - **`submitted`:** Harici ücretli istek (`fal.ai`, `ElevenLabs`, `Gemini/Claude`) gönderildiği **anda** `external_request_id` ile birlikte kaydedilir (iptal edilen veya sonradan fail olan `fal.ai` istekleri yine de faturalandırılabildiği için harcama görünür kalır!).
   - **`actual`:** Harici istek tamamlandığında, fail olduğunda veya iptal edilip mutabık kalındığında gerçekleşen tutar (`billedUsd` / birim hesap) ile `submitted` kaydı mutabakat altına alınır (cache hit ise `amount_usd = 0`).
3. **Ayarlanabilir Yumuşak Uyarı Eşikleri (`/settings`):** `studio_settings` içinde iki opsiyonel eşik:
   - `budget.softWarnPerProjectUsd`: `number | null` (varsayılan `null`)
   - `budget.softWarnMonthlyUsd`: `number | null` (varsayılan `null`)
   - Harcama öncesi tahmine göre kontrol edilir; aşılırsa maliyet onay diyaloğunda uyarı gösterilir ancak **kullanıcı isterse devam edebilir**.
4. **Bağımsız Otomatik Retry Tavanı:** Bütçeden bağımsız olarak her sağlayıcı çağrısı/sahne için **en fazla 3 otomatik retry** (`2s -> 4s -> 8s`, yalnızca `429` / geçici `5xx` / ağ hatasında) uygulanır.

---

## 2. Proje & Aylık Özet Hesabı
* Proje toplamı (`projects.cost_usd`) ve aylık toplam (`billing_month = 'YYYY-MM'`): mutabakatı tamamlanmış `actual` kayıtları + henüz `actual` karşılığı oluşmamış açık `submitted` kayıtlarının toplamı üzerinden raporlanır (böylece devam eden veya iptal edilmiş ücretli istekler bütçe göstergesinden gizlenmez).

---

## 3. Yapılandırılmış Loglama & Zorunlu Secret Redaction

Her iş ve sağlayıcı çağrısı `{ ts, level, bootId, projectId, jobId, sceneId, externalRequestId, provider, event, latencyMs }` formatında JSON log üretir.

### `redactSecrets(input: string): string` (`packages/core/src/security/redact.ts`)
`console.error`, `jobs.error_log`, `projects.error_message` ve `publications.error_message` yazımlarından **önce** uygulanır:
1. Bilinen desenler: `AIza[0-9A-Za-z_-]{20,}`, `sk-[0-9A-Za-z_-]{16,}`, `sk_...`, `ghp_...`, `gho_...`, `Bearer\s+\S+`, `Key\s+\S+`, `x-api-key:\s*\S+`, `x-goog-api-key:\s*\S+`, `access_token=[^&\s]+`, `key=[^&\s]+`.
2. Aktif `process.env` içindeki gizli anahtar değerlerinin (`length >= 8`) birebir eşleşmeleri → `[REDACTED]`.
3. `oauth_tokens` tablosundaki aktif access/refresh token değerleri → `[REDACTED]`.
