# CARD-00b — SQLite Dayanıklı İş Kuyruğu (`bootId` Lease, Aktif Kilit İndeksleri, `cancelling`, Crash-Safe External ID)

* **Epic:** Epic 0 — Altyapı, Güvenlik & Test Temeli
* **Öncelik:** P0 (`CARD-04` ve `CARD-05` öncesinde tamamlanmalı)
* **Bağımlılıklar:** `CARD-00a`
* **İlgili Dokümanlar:** `ADR-002`, `ADR-006`, `03-API-CONVENTIONS.md`, `06-OPERATION-STATE-MATRIX.md`, `07-V1-SCHEMA.sql`, `08-PROVIDER-PORTS.md`
* **Durum:** `TODO`

---

## 1. Hedef ve Kapsam

Tüm uzun süren ve ücretli proje/sahne işlemlerini tek-süreç güvenli, `bootId` lease'li, SQL partial unique indeksleriyle kilitli, cancel-race korumalı ve crash-safe harici ID takipli SQLite Durable Job Runner üzerine taşımak.

### In-Scope
1. **Tek Transaction CAS + Job Insert & SQL Aktif Kilitleme:**
   - Aktif iş durumları: `status IN ('queued', 'running', 'cancelling')`.
   - Herhangi bir scope'ta aktif bir iş varken yeni `scope = 'project'` işi ve `DELETE /api/projects/[id]` **`409 STATE_CONFLICT`** ile reddedilir.
   - Aktif bir `scope = 'scene'` işi o sahnede edit, delete ve yeni sahne işini `409` ile reddeder.
   - SQL partial unique indeksleri (`idx_jobs_active_project`, `idx_jobs_active_scene`, `idx_jobs_active_idempotency`) + `CHECK((scope = 'scene') = (scene_id IS NOT NULL))` yarış durumlarını veritabanı düzeyinde engeller.
   - **`project_audio` Özel Kuralı:** `scope = 'project'` çalışır, proje durumunu değiştirmez, tüm diğer proje ve sahne işlerini bloklar.
2. **Single-Process `bootId` Lease & Startup-Only Expiry:**
   - `instrumentation.ts` (`NEXT_RUNTIME === 'nodejs'`) tekil `JobRunner`'ı `globalThis.__shortVideoJobRunner` üzerinde başlatır ve süreç kimliği `bootId` atar.
   - Claim sırasında `lease_owner = bootId`, `status = 'running'`, `started_at` yazılır. Wall-clock lease expiry kullanılmaz.
   - Job insert sırasında `created_boot_id = currentBootId` yazılır.
   - **Startup Sweep Ayrımı (yalnızca açılışta, runner claim'e başlamadan önce tek `BEGIN IMMEDIATE` içinde):**
     - `status = 'queued' AND created_boot_id != currentBootId` → **`interrupted`** (önceki oturumdan kalan kuyruk işi **asla otomatik başlamaz**, kullanıcı onayı bekler).
     - `status = 'running' AND lease_owner != currentBootId` → **`interrupted`**.
     - `interrupted` yapılan iş `scope = 'project'` ise ve proje çalışma durumundaysa → proje `ERROR` (`last_safe_state` korunur); `scope = 'scene'` ise → **yalnızca kendi sahnesi `status = 'error'` olur; proje bulunduğu durakta kalır!**
     - `status = 'cancelling' AND lease_owner != currentBootId` → **`cancelled`** (kullanıcı zaten iptal etmişti): proje işiyse proje `ERROR` değil **`last_safe_state`**'e döner; sahne işiyse sahne `error` yapılmaz. Kayıtlı harici ID'ler yalnızca `cost_ledger` mutabakatı için `getStatus` ile sorgulanır, asla yeniden submit edilmez.
   - Her ücretli adımdan önce `assertJobOwned(jobId, bootId)` (`lease_owner === bootId && status === 'running'`) kontrol edilir.
3. **Crash-Safe Dış Yan Etki Protokolü:**
   - Harici submit/init çağrısı döner dönmez `external_provider`, `external_endpoint`, `external_request_id` (veya `scenes.pending_external_request_id` / `characters.pending_external_request_id` / `publications.external_init_id`) + `cost_ledger('submitted')` hemen SQLite'a yazılır.
   - Retry/resume'da önce kayıtlı harici ID'nin durumu sorgulanır; yalnızca gerçekten fail olduğu doğrulandıysa yeniden gönderilir (çift ödeme & çift paylaşım imkansız).
4. **Cancel Race Koruması (`cancelling -> cancelled`):**
   - `POST /api/jobs/[jobId]/cancel`:
     - `queued` iş → tek transaction'da `cancelled` + proje `last_safe_state` (`200`).
     - `running` iş → `status = 'cancelling'` (`202 Accepted`) + `AbortSignal` + harici `fal.ai` cancel çağrısı. İş, runner tam duruşu onaylayana kadar aktif slotunu (`idx_jobs_active_*` ve concurrency limiti) tutar; runner durduğunda tek transaction'da `cancelled` + proje `last_safe_state` yapılır.
5. **Per-Job-Type Concurrency Limitleri & Polling UI:**
   - Limitler: `final_render: 1`, `gate3_videos: 1`, `gate2_assets: 1`, `publish_social: 1`, `project_audio: 1`, sahne işleri toplam `2`.
   - `GET /api/jobs/[jobId]` + `GET /api/projects/[id]` (`activeJob`, `latestJobs`); UI'da canlı progress bar, **İptal Et** (`cancelling` durumu dahil) ve `interrupted` onaylı devam akışı.

### Out-of-Scope
- SSE / WebSocket (polling yeterli).

---

## 2. Test Planı (`node --test`)
1. `packages/core/test/job-runner.test.ts`:
   - `idx_jobs_active_project`, `idx_jobs_active_scene`, `idx_jobs_active_idempotency` + `CHECK((scope='scene')=(scene_id IS NOT NULL))` zorlamaları.
   - Aktif sahne işi varken yeni proje işi ve proje silme `409`; `project_audio` (`scope='project'`) aktifken sahne işi `409` ama proje durumu sabit.
   - `cancelling` ara durumu: `cancelling` iken ikinci işin bloklanması (`409`), runner durunca `cancelled` + `last_safe_state` geçişi.
   - Startup sweep: kesilen `scope='project'` işi projeyi `ERROR` yapar, kesilen `scope='scene'` işi yalnızca sahneyi `error` yapıp projeyi durağında bırakır.
   - Startup sweep (queued): önceki `bootId` ile oluşturulmuş `queued` iş yeni açılışta `interrupted` olur ve runner tarafından **claim edilmez** (`$0` harcama).
   - Startup sweep (cancelling): önceki oturumdan kalan `cancelling` iş `cancelled` olur; proje `ERROR` değil `last_safe_state`'e döner.
   - Crash-safe external ID: kayıtlı `pending_external_request_id` varsa resume'da yeniden `submit` yerine `getStatus` çağrılması.

---

## 3. Definition of Done (DoD)
- [ ] Tüm `job-runner` testleri yeşil.
- [ ] `cancelling -> cancelled` cancel-race koruması ve SQL partial unique kilitleri çalışıyor.
- [ ] Kesilen sahne işi projeyi `ERROR`'a düşürmüyor; crash-safe external ID çift ödemeyi önlüyor.
- [ ] `npm run typecheck && npm run test && npm run build` yeşil.
