# CARD-00a — Çekirdek Sertleştirme, `v1` SQL, `instrumentation.ts`, Security Guard, CAS, Test & Hook

* **Epic:** Epic 0 — Altyapı, Güvenlik & Test Temeli
* **Öncelik:** P0 (İlk Uygulanacak Kart)
* **Bağımlılıklar:** Yok
* **İlgili Dokümanlar:** `ADR-001`, `ADR-002`, `ADR-004`, `ADR-007`, `03-API-CONVENTIONS.md`, `04-THREAT-CHECKLIST.md`, `05-COST-LEDGER.md`, `07-V1-SCHEMA.sql`
* **Durum:** `TODO`

---

## 1. Hedef ve Kapsam

Tüm projenin güvenlik, veri bütünlüğü, tek kanonik kök, log redaction, hata zarfı ve `node --test` test omurgasını kurmak; mevcut ikili DB ve güvenlik açıklarını kapatmak.

### In-Scope
1. **Tek Kanonik Kök, `data/` `0700` & Temiz `v1` DB:**
   - `packages/core/src/paths.ts`: Tekil `resolveWorkspaceRoot()` ve `resolveDataDir()` (göreli `STUDIO_DATA_DIR` her zaman `resolveWorkspaceRoot()` bazlı çözülür).
   - Mevcut iki demo veritabanının ikisi de (`<root>/data/` ve `apps/studio/data/`) arşivlenir/temizlenir; tek kanonik `<root>/data/studio.sqlite` (`<root>/data` izni `0700`) eksiksiz [07-V1-SCHEMA.sql](../architecture/07-V1-SCHEMA.sql) (yalnızca DDL + `PRAGMA user_version = 1`, tek `BEGIN IMMEDIATE` transaction'ında) ile sıfırdan açılır. Bağlantı PRAGMA'ları (`journal_mode=WAL`, `foreign_keys=ON`, `busy_timeout=5000`) `getDb()` içinde **her açılışta** çalıştırılır.
   - Kök `package.json` `engines.node = ">=24.0.0"`.
2. **`apps/studio/src/instrumentation.ts` (İlk Kurulum):**
   - `if (process.env.NEXT_RUNTIME === "nodejs")` koruması + dinamik import ile açılır.
   - **Sıra:** (1) `.env.local` ilk DB erişiminden önce yüklenir, (2) `bootId = crypto.randomUUID()` üretilir, (3) `sweepStuckWorkingProjects()` çalışır.
3. **Kanonik State Machine, Transaction, Karar F & Cost Ledger Temeli:**
   - **`packages/core/src/workflow/state-machine.ts` içindeki `ALLOWED_TRANSITIONS` tablosu [06-OPERATION-STATE-MATRIX.md](../architecture/06-OPERATION-STATE-MATRIX.md) §1 Kanonik Geçiş Tablosu ile birebir değiştirilir** (cancel yolları, `ERROR -> last_safe_state` kısıtı, Faz 2 `clipper` `GATE_3_TIMELINE` girişi, geri dönüşler ve Karar F `READY/PUBLISHED -> GATE_3_TIMELINE` dahil).
   - `withTransaction(db, fn)` (`BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK`) — `saveStoryboardToProject` ve tüm sahne ekle/sil/sırala işlemleri transaction içinde çalışır.
   - `READY`/`PUBLISHED` durumundayken yapılan içerik düzenlemeleri projeyi otomatik `GATE_3_TIMELINE`'a çeker ve `final_video_stale = 1` işaretler (yayın geçmişi korunur, `final_video_path` kalır ama `POST /publish` `422` ile engellenir — Karar F).
   - Çalışma durumlarında tüm sahne/karakter düzenlemeleri **`409 STATE_CONFLICT`** döner.
   - Tek tip hata zarfı (`03-API-CONVENTIONS.md`), `redactSecrets()` (`05-COST-LEDGER.md`) ve `cost_ledger` (`estimate`/`submitted`/`actual`) + `studio_settings` temel repository fonksiyonları.
4. **Lokal Güvenlik Sınırı (`127.0.0.1` + Middleware + Upload Inline Guard + `/api/media`):**
   - `apps/studio/package.json`: `next dev -H 127.0.0.1 -p 3000` ve `next start -H 127.0.0.1 -p 3000`.
   - `apps/studio/src/lib/security-guard.ts` (`evaluateRequestSecurity`):
     - **Tüm isteklerde (GET dahil):** Hostname-only `Host` allowlist (`localhost`, `127.0.0.1`, `[::1]`).
     - **Mutating `/api/*` isteklerinde:** `Origin` allowlist + `Sec-Fetch-Site` (`cross-site`/`same-site` → `403`); gövdeli non-upload isteklerde `application/json`.
   - **Next 15.5 `10 MB` Limiti Çözümü:** Upload rotaları (`/api/projects/*/scenes/*/upload`, `/api/projects/*/characters/*/upload`, `/api/assets/music`) `middleware.ts` `matcher`'ından hariç tutulur ve handler başında `evaluateRequestSecurity` **inline** çağrılır + strict upload uzantı allowlist'i uygulanır.
   - **`/api/media` Sertleştirme:** Yalnızca `projects/`, `assets/`, `library/music/` alt yolları + `fs.realpathSync` symlink kontrolü + **`.svg` hariç** medya uzantı allowlist'i + `X-Content-Type-Options: nosniff` + `Content-Security-Policy: sandbox; default-src 'none'`. Demo keyframe placeholder'ları `.png` üretir.
   - `runFinalRender` sabit `http://127.0.0.1:${process.env.PORT || 3000}` medya taban URL'si kullanır.
5. **Test Omurgası (`node --test`) & Pre-Commit Secret Hook:**
   - Kök `"test"` scripti (`node --test`), Next bağımsız `packages/*` ve saf `apps/studio/src/lib/*` modüllerini çalıştırır.
   - `.githooks/pre-commit` + `npm run setup:hooks`.

### Out-of-Scope
- Arka plan Job Runner yürütmesi (`CARD-00b`).
- 20 GB içerik-hash asset store & yetim temizliği (`CARD-00c`).
- `/settings` UI & `env-store` iyileştirmeleri (`CARD-01`).

---

## 2. Test Planı (`node --test`)
1. `packages/core/test/schema-v1.test.ts`: `07-V1-SCHEMA.sql` uygulaması, `PRAGMA user_version === 1`, `CHECK` kısıtları, `jobs` partial unique index testi.
2. `packages/core/test/transactions-cas.test.ts`: `withTransaction` rollback, CAS `409`, `ERROR -> last_safe_state` kısıtı, çalışma durumunda sahne edit `409`, `sweepStuckWorkingProjects`, `redactSecrets`.
3. `apps/studio/test/security-guard.test.ts`: Hostname-only DNS rebinding (`evil.com`, `127.0.0.1:3000`, `[::1]:3000`), gövdesiz `POST` CSRF (`Sec-Fetch-Site: cross-site`), upload inline guard, `resolveSafeMediaPath` (`studio.sqlite`, symlink, `.svg`, `../.env.local` reddi).

---

## 3. Definition of Done (DoD)
- [ ] İki eski demo DB temizlendi; `<root>/data/studio.sqlite` (`data/` `0700`) `v1` şemasıyla açılıyor.
- [ ] `instrumentation.ts` (`NEXT_RUNTIME === 'nodejs'`) aktif.
- [ ] Upload rotaları Next 15.5 10 MB limitine takılmıyor ve inline `evaluateRequestSecurity` ile korunuyor.
- [ ] `/api/media?file=studio.sqlite` ve `.svg` `404` dönüyor; medya yanıtlarında `nosniff` + `CSP: sandbox` var.
- [ ] `.githooks/pre-commit`, `npm run typecheck`, `npm run test`, `npm run build` yeşil.
