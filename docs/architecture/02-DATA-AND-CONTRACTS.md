# 02 — Data Model, Contracts, Failure Modes & Test Strategy

**Status:** `ACCEPTED` (2026-12-04)  
**Tam SQL DDL:** [07-V1-SCHEMA.sql](./07-V1-SCHEMA.sql) · **Kanonik State Tablosu & İşlem Matrisi:** [06-OPERATION-STATE-MATRIX.md](./06-OPERATION-STATE-MATRIX.md) · **Maliyet Defteri:** [05-COST-LEDGER.md](./05-COST-LEDGER.md)

---

## 1. Veritabanı Bağlantı, Migration & Şema Kuralları

* **Bağlantı PRAGMA'ları vs Migration Ayrımı:**
  - `PRAGMA journal_mode = WAL`, `PRAGMA foreign_keys = ON` ve `PRAGMA busy_timeout = 5000` migration SQL dosyasında **yer almaz**; `getDb()` içinde **HER bağlantı açılışında** çalıştırılır.
  - [07-V1-SCHEMA.sql](./07-V1-SCHEMA.sql) yalnızca saf DDL + `PRAGMA user_version = 1` içerir ve tek bir `BEGIN IMMEDIATE` transaction içinde uygulanır.
* **SQL `CHECK` vs Zod Kuralı:**
  - SQLite `ALTER TABLE` ile mevcut `CHECK` kısıtlarını değiştiremediği için SQL `CHECK` yalnızca kararlı domain enum'larında (`state`, `last_safe_state`, `status`, `scope`, `source_kind`, `entry_kind`, `platform`, boolean `0/1`, sayısal aralıklar ve `CHECK((scope = 'scene') = (scene_id IS NOT NULL))`) tutulur.
  - Değişken kataloglar (AI video/görsel modelleri, LLM sağlayıcıları, altyazı stilleri, `assets.kind`, `jobs.job_type`, `transition_in` vb.) **Zod** katmanında doğrulanır.
* **Aktif İş Kilitleme İndeksleri (`queued | running | cancelling`):**
  - `idx_jobs_active_project`: `UNIQUE ON jobs(project_id) WHERE scope = 'project' AND status IN ('queued','running','cancelling')`
  - `idx_jobs_active_scene`: `UNIQUE ON jobs(scene_id) WHERE scope = 'scene' AND status IN ('queued','running','cancelling')`
  - `idx_jobs_active_idempotency`: `UNIQUE ON jobs(idempotency_key) WHERE idempotency_key IS NOT NULL AND status IN ('queued','running','cancelling')`
* **Staleness & Karar F Bayrakları:**
  - `projects.audio_stale`, `projects.final_video_stale`, `scenes.keyframe_stale`, `scenes.video_stale`.
  - `READY`/`PUBLISHED` sonrasında içerik düzenlenirse proje otomatik `GATE_3_TIMELINE` durumuna döner, `final_video_stale = 1` işaretlenir (`final_video_path` geçmiş için korunur ancak yeniden render alınana kadar yayınlama `422` ile engellenir; yayın geçmişi korunur).
* **Disk Bölgeleri (`<root>/data/`, `0700`):**
  - `data/assets/<kind>/<contentSha256>.<ext>` → Yalnızca AI önbelleği (**20 GB tavan** + onaylı yetim temizliği; sahne seçtiği `sha256` varyantına pin'lidir, başka projenin yeni varyantıyla sessizce değişmez).
  - `data/library/music/` → Müzik kütüphanesi (tavan & sweep dışı).
  - `data/projects/{id}/` → Kullanıcı yüklemeleri & final export'lar (tavan & sweep dışı; proje silinince silinir).

---

## 2. Kanonik Sözleşme İnvariantları (`TimelineSpec v1.0`)

Tam JSON Schema ve doğrulanmış fixture: [timeline-v1.schema.json](../contracts/timeline-v1.schema.json) · [timeline-v1.fixture.json](../contracts/timeline-v1.fixture.json).

1. **Medya URI Deseni:** Tüm `src` / `fallbackImageSrc` alanları `^/api/media\?file=(projects|assets|library)%2F.+` desenine uymak zorundadır (boş `narration.src` hariç).
2. **Geçiş Süre İnvariantı:** `transitionIn` (`cut`, `crossfade`, `zoom_in`, `whip_pan`) kesim noktasında bindirme/efekt olarak uygulanır ve **toplam video süresini asla kısaltmaz** (Remotion `TransitionSeries` süre kısaltması yasaktır).
3. **Klip–Sahne Süre Fit Politikası (Karar B):** `trimStartSec >= 0`, `playbackRate ∈ [0.8, 1.0]`, `freezeTailSec ∈ [0, 0.5]`, `fitPolicy ∈ {'trim', 'slow_then_freeze'}` — **looping yasaktır**. Native SFX katmanı (`CARD-09`) video ile tam aynı `trimStartSec`, `playbackRate` (`atempo`) ve `freezeTailSec` sessizlik dolgusunu uygular.
4. **Çapraz-Alan Zod `.superRefine()` & Pydantic Doğrulamaları:**
   - Her görsel segment için `seg.startSec < seg.endSec`.
   - Görsel segmentler `orderIndex = 0..N-1` sırasıyla **kesintisiz ve bitişik** (`visuals[0].startSec === 0`, `visuals[i].endSec === visuals[i+1].startSec`).
   - `Math.abs(meta.durationSec - visuals[visuals.length - 1].endSec) <= 0.01`.
   - `narration.words` dizisi monoton artan (`w[i].startSec <= w[i].endSec` ve `w[i].startSec <= w[i+1].startSec`) ve son kelime `endSec <= meta.durationSec`.
5. **Birleştirilmiş Safe Zone Kuralı:** `topPct >= 14`, **`bottomPct ∈ [38, 48]`**, `leftPct >= 6`, `rightPct >= 14`.
6. **Dondurma:** `TimelineSpec v1.0` `CARD-09` sonunda dondurulur, `CARD-12` öncesinde Zod ↔ Pydantic kontrat testiyle kilitlenir.

---

## 3. Kanonik State Machine & Staleness Kuralları

Tam geçiş tablosu, iptal (`cancelling -> cancelled`), `ERROR -> last_safe_state`, Faz 2 `GATE_3_TIMELINE` girişi, geri dönüşler, Karar F (`READY/PUBLISHED -> GATE_3_TIMELINE`) ve bağımlılık geçersizleştirme zincirleri için bkz: **[06-OPERATION-STATE-MATRIX.md](./06-OPERATION-STATE-MATRIX.md)**.

---

## 4. Hata Modları ve Kurtarma Matrisi (FMEA)

| Hata Senaryosu | Beklenen Sistem Davranışı | Kurtarma Stratejisi |
| :--- | :--- | :--- |
| **Yabancı sekme CSRF / DNS rebinding** | Hostname-only `Host` allowlist (GET dahil) + `Origin`/`Sec-Fetch-Site` → `403` | Upload rotaları inline `evaluateRequestSecurity` çağırır (Next 15.5 10 MB middleware limitine takılmaz) |
| **`/api/media` dosya/symlink/SVG kaçışı** | `realpath` + `projects/`/`assets/`/`library/music/` + `.svg` yasak + `nosniff` + `CSP: sandbox` | `404` reddi |
| **Çift tıklama / aktif iş varken yeni iş veya edit** | SQL partial unique indeksleri (`queued/running/cancelling`) + tek-Tx CAS + job insert → `409` | Çift faturalandırma ve kirli durum imkansız |
| **İptal yarışı (Cancel Race)** | Cancel → `status='cancelling'` (slot korunur); runner duruşu doğrulayınca `cancelled` + `working -> last_safe_state` | Yeni iş eski iş tam durmadan başlayamaz |
| **Dış çağrı sonrası çökme (fal / TikTok / IG)** | `external_request_id` / `external_init_id` submit/init anında DB'ye yazılır + `cost_ledger('submitted')` | Retry/resume önce dış durum sorgular; gerçekten fail olmadıysa tekrar submit/post yapılmaz |
| **Sunucu çökmesi (Crash)** | Açılışta önceki oturumdan kalan `queued` (`created_boot_id != bootId`) ve `running` (`lease_owner != bootId`) işler → `interrupted`; `cancelling` → `cancelled` + `last_safe_state`. Proje işi: proje `ERROR` (`last_safe_state` korunur). Sahne işi: yalnızca o sahne `error`, proje durağında kalır | Asla otomatik para harcanmaz; kullanıcı onayıyla devam |
| **Orphan temizliği aktif iş sırasında çağrılır** | Aktif (`queued/running/cancelling`) iş varsa `409` reddi + minimum dosya yaşı şartı | Yazılmakta olan dosya asla silinmez |

---

## 5. Test Stratejisi (`node --test`)

* **Ön Doğrulama (`V-07`):** Node 24 `node --test` + TS type stripping + `@studio/core` workspace symlink import'u kodlama öncesi doğrulanır.
* **Unit:** `evaluateRequestSecurity`, `resolveSafeMediaPath` (symlink + `.svg` + `studio.sqlite`), `env-store`, `clip-fit`, `cost-ledger` (`estimate/submitted/actual` + yumuşak eşik), `redactSecrets`, `chunkTurkishCaptions`, `TimelineSpec` Zod `.superRefine()` + fixture testi.
* **Integration:** `07-V1-SCHEMA.sql` (tek transaction + bağlantı PRAGMA'ları `getDb()` içinde), partial unique aktif proje/sahne/idempotency testleri, `cancelling -> cancelled` yarışı, `bootId` startup sweep (proje vs sahne işi ayrımı), staleness + Karar F (`READY -> GATE_3_TIMELINE`), varyant pin'leme + aktif iş varken yetim temizlik `409`, FFmpeg 2-pass `loudnorm` + `atrim/concat` PCM + native SFX `atempo`.
