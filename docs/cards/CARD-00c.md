# CARD-00c — İçerik-Hash Asset Deposu (`20 GB` Onaylı Temizlik), Varyant Pin'leme & Disk Temizliği

* **Epic:** Epic 0 — Altyapı, Güvenlik & Test Temeli
* **Öncelik:** P1 (`CARD-04` ve `CARD-05` öncesinde tamamlanmalı; `CARD-00b` ile paralel ilerleyebilir)
* **Bağımlılıklar:** `CARD-00a`
* **İlgili Dokümanlar:** `ADR-003`, `02-DATA-AND-CONTRACTS.md`, `07-V1-SCHEMA.sql`
* **Durum:** `TODO`

---

## 1. Hedef ve Kapsam

AI üretim önbelleğini proje klasörlerinden ayırmak, dosyaları **içerik hash'iyle (`contentSha256`)** adlandırıp sahnelerin seçtiği varyantları pin'li korumak, **20 GB AI cache tavanı + aktif iş korumalı kullanıcı onaylı yetim temizliği** sunmak ve proje silindiğinde disk temizliğini güvenle yapmak.

### In-Scope
1. **İçerik-Hash Depo & Varyant Pin'leme (`packages/core/src/storage/asset-store.ts`):**
   - Fiziksel dosya yolu: `<root>/data/assets/<kind>/<contentSha256>.<ext>` (atomik temp yazma + `fs.renameSync`).
   - `assets` tablosu aynı `prompt_hash` altında birden fazla varyant tutabilir (`idx_assets_prompt_created`).
   - **Varyant Pin'leme Kuralı:** Bir sahne zaten bir varyant seçtiyse (`scenes.keyframe_sha256` / `scenes.video_sha256`), önbellek sorgusu o sahnenin seçtiği varyantı korur — başka bir projenin ürettiği daha yeni bir varyantla sessizce değiştirmez! Yalnızca henüz varyant seçmemiş yeni sahneler en güncel geçerli `prompt_hash` varyantını devralır; *"Yenile (Regenerate)"* yeni `contentSha256` dosyası yazar ve eski varyantı asla ezmez.
   - Cache anahtarları geçici uzak URL yerine **dosya içerik `SHA-256`** kullanır.
2. **20 GB AI Cache Tavanı & Onaylı Yetim Temizliği (Karar E + Yarış Koruması):**
   - Yalnızca `<root>/data/assets/` toplam boyutunu ölçer (`data/projects/` ve `data/library/music/` **sayılmaz**).
   - **Yetim (Orphan) Tespiti:** Hiçbir `projects`, `characters`, `scenes` kaydının referans etmediği ve **minimum dosya yaşını (≥ 5 dakika)** doldurmuş `assets` satırları `last_used_at ASC` sıralanır.
   - **Aktif İş Koruması:** `POST /api/storage/cache-cleanup`, sistemde herhangi bir aktif iş (`status IN ('queued','running','cancelling')`) varken **`409 STATE_CONFLICT`** ile reddedilir.
   - Yalnızca kullanıcının görüp onayladığı `assetIds` silinir (**asla otomatik silinmez**). Referanslı dosyalar tek başına 20 GB'ı aşarsa yalnızca uyarı döner.
3. **Proje Silme Disk Temizliği:**
   - `deleteProjectWithFiles(projectId)`: Projede herhangi bir scope'ta aktif iş (`queued/running/cancelling`) varsa `409`; yoksa DB `CASCADE` + yalnızca `<root>/data/projects/<projectId>/` silinir.

### Out-of-Scope
- Müzik kütüphanesi (`CARD-02` — `data/library/music/`).

---

## 2. Test Planı (`node --test`)
1. `packages/core/test/asset-store.test.ts`:
   - Atomik yazım, çoklu varyantta eski dosyanın ezilmemesi ve **varyant pin'leme** (Proje B yeni varyant ürettiğinde Proje A'nın sahnesi kendi `keyframe_sha256` varyantında kalır).
   - Aktif iş varken `cache-cleanup` `409` reddi; minimum dosya yaşından yeni yetim dosyanın aday dışı kalması; `data/library/music` ve `data/projects/`'in 20 GB hesabına katılmaması; yalnızca onaylı yetimlerin silinmesi.
   - Proje silmede aktif iş varsa `409`, yoksa disk + DB temizliği.

---

## 3. Definition of Done (DoD)
- [ ] Tüm `asset-store` testleri yeşil.
- [ ] Varyant pin'leme, aktif iş korumalı 20 GB onaylı yetim temizliği ve proje disk temizliği çalışıyor.
- [ ] `npm run typecheck && npm run test && npm run build` yeşil.
