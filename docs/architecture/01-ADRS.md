# 01 — Architecture Decision Records (ADRs)

**Status:** `ACCEPTED` (2026-12-04) (Proje Sahibi Kararları A–E + 16 Review Düzeltmesi İşlendi)

---

## ADR-001: Kalıcılık Katmanı — Senkron `node:sqlite` (WAL) + Eksiksiz `v1` Şema & `PRAGMA user_version`
* **Status:** `Accepted (v2)`
* **Context:** Uygulama mevcut fazda yalnızca proje sahibinin lokal Mac'inde çalışacaktır. Önceki kurulumda göreli `STUDIO_DATA_DIR=./data` yüzünden `<root>/data/studio.sqlite` ve `apps/studio/data/studio.sqlite` şeklinde ikili bölünme oluşmuştur.
* **Decision:**
  - Node 24 yerleşik `node:sqlite` (`DatabaseSync`, `PRAGMA journal_mode = WAL`, `PRAGMA foreign_keys = ON`, `PRAGMA busy_timeout = 5000`) senkron repository katmanı arkasında kullanılır (`engines.node >= 24.0.0`).
  - `CARD-00a`'da mevcut iki veritabanının ikisi de temizlenir/arşivlenir ve tek kanonik `<root>/data/studio.sqlite` (`data/` klasörü `0700` izniyle) eksiksiz **`v1` taban SQL şemasıyla** (`07-V1-SCHEMA.sql`, yalnızca DDL + `PRAGMA user_version = 1`, tek `BEGIN IMMEDIATE` transaction'ında) sıfırdan başlatılır. Bağlantı PRAGMA'ları (`journal_mode=WAL`, `foreign_keys=ON`, `busy_timeout=5000`) her `getDb()` açılışında uygulanır; SQL `CHECK` yalnızca kararlı domain enum'larında tutulur (değişken kataloglar Zod'da).
  - Çok ifadeli tüm yazmalar `withTransaction()` (`BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK`) içinde çalışır.
* **Consequences & Trade-offs:** Sıfır dış bağımlılık ve tam ACID bütünlüğü. Repository arayüzü senkron olduğu için ileride bulut/PostgreSQL geçişi yapılırsa tüm repository call-site'larının `async/await` olarak yeniden yazılacağı açıkça kabul edilir.

---

## ADR-002: İş Akışı Kontrolü — Atomik CAS + Tek Transaction Job Insert + Sahne İşi Kuralları
* **Status:** `Accepted (v2)`
* **Context:** Çift tıklama, çalışma durumunda yapılan sahne düzenlemeleri veya eşzamanlı tek-sahne ücretli çağrıları veri tutarsızlığına ve çift faturalandırmaya yol açar.
* **Decision:**
  - Tüm durum geçişleri ve iş ekleme (CAS `UPDATE projects` + `INSERT INTO jobs`) **POST handler içinde tek bir `BEGIN IMMEDIATE` transaction'ında** yapılır (`changes === 1` değilse `409 Conflict`).
  - Proje herhangi bir çalışma durumundayken (`SCRIPT_GENERATING`, `KEYFRAMES_AUDIO_GEN`, `VIDEOS_GENERATING`, `RENDERING`, `PUBLISHING`) veya çakışan aktif bir iş (`queued/running/cancelling`) varken ilgili sahne/karakter düzenlemeleri ve aksiyonlar **`409 Conflict`** ile reddedilir.
  - Herhangi bir scope'taki aktif iş, yeni proje-düzeyi işi ve proje silmeyi bloklar; aktif sahne işi o sahnedeki edit/delete/yeni işi bloklar (SQL partial unique indeksleriyle zorlanır). `project_audio` proje genelini etkilediği için `scope = 'project'` çalışır, proje durumunu değiştirmez ve tüm sahne işlerini bloklar.
  - **Karar F (`READY`/`PUBLISHED` Sonrası İçerik Düzenleme):** Düzenlemeler asla kilitlenmez; içerik düzenlendiğinde proje otomatik `GATE_3_TIMELINE`'a döner, `final_video_stale = 1` işaretlenir (`final_video_path` geçmiş için kalır, yeniden render alınana kadar yayınlama `422` ile engellenir; yayın geçmişi korunur).
  - `ERROR` durumu **yalnızca `project.last_safe_state`'e (veya `DRAFT`'a)** dönebilir; hiçbir doğrudan atlama yapılamaz.
  - **İptal (Cancel Race Korumalı):** `running` iş iptal edildiğinde önce **`cancelling`** ara durumuna geçer (aktif slotunu korur), `AbortSignal` + fal cancel tetiklenir; runner tam duruşu onayladığında `cancelled` + `working -> last_safe_state` yapılır.

---

## ADR-003: Ortak İçerik-Hash Asset Deposu (`20 GB` Onaylı Tavan) & Varyant Güvenliği
* **Status:** `Accepted (v2)`
* **Context:** Prompt hash'iyle dosya adlandırmak, kullanıcı *"Görseli Yenile"* dediğinde başka bir projenin kullandığı aynı dosya yolunu ezme riski doğurur. Ayrıca sınırsız disk büyümesi önlenmeli, ancak hiçbir dosya kullanıcı onayı olmadan silinmemelidir.
* **Decision (`CARD-00c`, Karar E):**
  - Fiziksel önbellek dosyaları **içerik hash'iyle** adlandırılır: `data/assets/<kind>/<contentSha256>.<ext>` (atomik temp yazma + `fs.renameSync`).
  - `assets` tablosunda aynı `prompt_hash` için **birden fazla varyant** satırı bulunabilir (önbellek okuma, sahnenin zaten seçtiği `keyframe_sha256`/`video_sha256` varyantını pin'li korur — başka projenin yeni varyantıyla sessizce değiştirmez; `regenerate` yeni `contentSha256` dosyası yazar, eski projelerin referanslarını asla ezmez).
  - Referans görsel/keyframe cache anahtarlarında süresi dolan uzak URL yerine **dosya içerik `SHA-256`** kullanılır.
  - **20 GB Tavanı & Onaylı Temizlik:** Tavan yalnızca `data/assets/` (AI önbelleği) boyutunu ölçer; `data/projects/` (export & upload) ve `data/library/music/` kapsam dışındadır. Temizlik adayları yalnızca hiçbir projenin/sahnenin/karakterin referans etmediği yetim dosyalardır (`last_used_at ASC`, minimum dosya yaşı şartıyla). Herhangi bir iş aktifken (`queued/running/cancelling`) temizlik `409` ile reddedilir. Liste kullanıcıya gösterilir ve **yalnızca kullanıcı onayından sonra silinir** (asla otomatik silinmez). Referanslı dosyalar tek başına 20 GB'ı aşarsa yalnızca uyarı gösterilir.

---

## ADR-004: İki Aşamalı Hibrit Render, Klip–Sahne Süre Politikası & Bundle Cache
* **Status:** `Accepted (v2)`
* **Context:** AI video modellerinin ürettiği sabit klip süreleri (ör. 5 sn / 10 sn) Türkçe anlatımın gerçek sahne süresiyle birebir eşleşmez. Ayrıca Remotion `bundle()` temp klasör sızıntısı üretir ve MP3 encoder padding zaman damgalarını kaydırır.
* **Decision (Karar B + Review Düzeltmeleri):**
  - **Klip–Sahne Süre Eşleştirme Politikası (Karar B):**
    1. *Önleme:* Modelden her zaman `requestedClipSec >= sceneDurationSec` istenir (ör. 6 sn sahne için 10 sn klip).
    2. *Klip Uzun:* `trimStartSec` + hedef süreye kırpma (`trim`).
    3. *Klip Kısa:* En fazla **%15–20 yavaşlatma** (`playbackRate >= 0.8`), hâlâ kısa kalırsa son karede en fazla **0.5 sn dondurma** (`freezeTailSec <= 0.5`). **Döngü (loop) yasaktır.**
    4. *Sınır Aşımı:* Bu limitlerle sığmayan sahneler için **Durak 2'de, hiç para harcanmadan önce** kullanıcıya açık uyarı gösterilir.
    5. `CARD-09` native SFX katmanı video ile tam aynı `trimStartSec`, `playbackRate` (`atempo`) ve `freezeTailSec` (sessizlik dolgusu) işlemini uygular.
  - **Ses Hassasiyeti & Mastering:** ElevenLabs'tan zaman damgası kaymasını önlemek için **PCM çıktı** istenir (`CARD-05`); ölü sessizlikler ElevenLabs kelime boşluklarından deterministik hesaplanıp `atrim/concat` + kısa fade ile kesilir. Final mastering **2-pass EBU R128 `-14 LUFS`** ile yapılır (`CARD-09`).
  - **Remotion Bundle Cache:** `globalThis` üzerinde in-flight Promise cache (`packages/remotion/src`, `packages/core/src`, `packages/remotion/package.json` izlenir); invalidation'da eski temp klasörü silinir. Render medya tabanı her zaman sabit `http://127.0.0.1:${PORT}` olur. Job Runner `render: 1` (eşzamanlı tek render) ile `renderMedia({ concurrency })` (tek render içi Chromium sekme sayısı) ayrı tutulur.

---

## ADR-005: Kanonik `TimelineSpec v1.0` Sözleşmesi & Dondurma Zamanlaması
* **Status:** `Accepted (v2)`
* **Context:** Faz 1 Hikayeleştirme ve Faz 2 Python Clipper Worker (`workers/python-clipper`) aynı zaman çizelgesi sözleşmesini paylaşacaktır.
* **Decision:**
  - `TimelineSpec v1.0` içine `trimStartSec`, `playbackRate`, `freezeTailSec`, `fitPolicy` ve güvenli alan (`bottomPct >= 38`) alanları eklenir; taslak JSON Schema ve fixture `docs/contracts/` altında tutulur.
  - `TimelineSpec v1.0` **`CARD-09` sonunda** (gerçek render ve klip fit politikası doğrulandıktan sonra) dondurulur ve `CARD-12` öncesinde Zod ↔ Pydantic kontrat testiyle kilitlenir.
  - Faz 2'den gelen klipler için State Machine'e tanımlı `source_kind = 'clipper'` giriş yolu eklenir (`NEW(clipper) -> GATE_3_TIMELINE`, `last_safe_state = 'GATE_3_TIMELINE'`).

---

## ADR-006: Dayanıklı Lokal İş Kuyruğu (`jobs`) — `bootId` Lease, Partial Unique, `cancelling` & Crash-Safe Dış ID
* **Status:** `Accepted (v2)`
* **Context:** Tek Node sürecinde senkron SQLite veya ağır FFmpeg işi event loop'u > 60 sn bloklayabileceğinden duvar saati tabanlı periyodik lease zaman aşımı çalışan işi yanlışlıkla öldürebilir. Ayrıca `idempotency_key` tam `UNIQUE` olursa `interrupted`/`failed` sonrası tekrar denemeyi engeller; iptal sırasında slot hemen serbest kalırsa yarış oluşur.
* **Decision (`CARD-00b`):**
  - `apps/studio/src/instrumentation.ts` (`CARD-00a`'da oluşturulur) `if (process.env.NEXT_RUNTIME === 'nodejs')` koruması + dinamik import ile açılır; süreç başına benzersiz `bootId` üretilir ve `JobRunner` `globalThis` singleton'da tutulur.
  - **Single-Process Lease & Startup Sweep:** Her iş oluşturulurken `created_boot_id = bootId`, claim edildiğinde `lease_owner = bootId` yazılır. Temizlik **yalnızca sunucu açılışında** yapılır: önceki oturumdan kalan `queued` (`created_boot_id != currentBootId`) ve `running` (`lease_owner != currentBootId`) işler `interrupted` olur — proje işi kesilirse proje `ERROR` (`last_safe_state` korunarak) olur; **sahne işi kesilirse yalnızca kendi sahnesi `error` olur, proje durağında kalır**. Önceki oturumdan kalan `cancelling` işler ise `cancelled` olur ve proje `last_safe_state`'e döner (kullanıcı zaten iptal etmişti). Her ücretli adımdan önce iş kendi `lease_owner === bootId && status === 'running'` sahipliğini kontrol eder.
  - **SQL Aktif Kilitleme İndeksleri (`queued/running/cancelling`):** `jobs(project_id)` (`scope='project'`), `jobs(scene_id)` (`scope='scene'`) ve `jobs(idempotency_key)` kısmi benzersiz indeksleri + `CHECK((scope = 'scene') = (scene_id IS NOT NULL))`.
  - **Crash-Safe Dış ID:** Harici ID'ler (`fal request_id`, TikTok `publish_id`, IG `container_id`) submit/init anında DB'ye kaydedilir; retry/resume'da önce harici durum sorgulanır, yalnızca gerçekten fail ise yeniden gönderilir.
  - **Kurtarma:** Çökmede kuyruktaki ve çalışan tüm yarım işler `interrupted` olur (iptal edilmekte olanlar `cancelled`); asla otomatik para harcanmaz, kullanıcı onayıyla devam edilir.

---

## ADR-007: Lokal Güvenlik Sınırı, Upload Guard, Secret & OAuth Token İzolasyonu
* **Status:** `Accepted (v2)`
* **Context:** Uygulama yalnızca bu Mac'te (`127.0.0.1`) çalışacak; Next 15.5 middleware gövde limiti varsayılan 10 MB'dır (200 MB upload'u kırar); TikTok direct `FILE_UPLOAD` + Desktop OAuth, Instagram ise Facebook Sayfası gerektirmeyen **Instagram Login (`graph.instagram.com`)** kullanacaktır.
* **Decision (Karar A & D + Güvenlik Düzeltmeleri):**
  1. **Host, CSRF & Upload Guard (`CARD-00a`):**
     - `next dev/start -H 127.0.0.1 -p 3000`.
     - `Host` kontrolü **her istekte (GET dahil)** yalnızca hostname bazlı allowlist (`localhost`, `127.0.0.1`, `[::1]`).
     - Tüm mutating `/api/*` isteklerinde `Origin` (varsa allowlist) + `Sec-Fetch-Site` (`cross-site` / `same-site` reddi).
     - Next 15.5'in `10 MB` `middlewareClientMaxBodySize` limitine takılmamak için upload rotaları (`/api/projects/*/scenes/*/upload`, `/api/projects/*/characters/*/upload`, `/api/assets/music`) middleware matcher'ından **hariç tutulur** ve `evaluateRequestSecurity` bu handler'ların en başında **inline** çağrılır (dosya uzantısı strict allowlist ile doğrulanır).
  2. **`/api/media` Sertleştirme:** Yalnızca `projects/`, `assets/`, `library/music/` alt yolları + `fs.realpathSync` symlink doğrulaması + `.svg` **hariç** katı medya uzantı listesi + tüm yanıtlarda `X-Content-Type-Options: nosniff` ve `Content-Security-Policy: sandbox; default-src 'none'`.
  3. **`env-store.ts` (`CARD-01`):** `.env.local` içindeki **TÜM anahtarları yükler** (allowlist yalnızca UI yazmalarını kısıtlar — böylece `STUDIO_DATA_DIR`, `FFMPEG_PATH`, `DEFAULT_LLM_PROVIDER`, `PYTHON_CLIPPER_URL` kaybolmaz). İlk DB erişiminden önce `instrumentation.ts`'te yüklenir; `next.config.ts`'teki `process.loadEnvFile` kaldırılır. `ino + mtimeMs + size` + `globalThis` önbellek + `loadedFromFile` takibi + serialized write queue.
  4. **OAuth & Yayınlama (Karar A & D — `CARD-11`):**
     - **TikTok:** Desktop Login Kit (`http://127.0.0.1:3000/api/auth/tiktok/callback` + PKCE + paste-code yedeği) + **`FILE_UPLOAD`** (doğrudan Mac'ten chunked upload, domain doğrulaması veya R2 gerekmez).
     - **Instagram:** **Instagram Login (`graph.instagram.com`)**, profesyonel Business/Creator hesabı (Facebook Sayfası gerekmez); mevcut `graph.facebook.com` kodu `CARD-11`'de yeniden yazılır. Doğrudan/resumable Reels upload bir spike ile doğrulanana kadar **Cloudflare R2 yalnızca Instagram fallback'i (opsiyonel)** olarak tutulur (`CARD-10`).
     - Dönen OAuth token'ları `.env.local` yerine `data/studio.sqlite` içindeki `oauth_tokens` tablosunda (`data/` klasörü `0700`, `/api/media` erişimsiz) saklanır; token refresh **tekil (serialized)** çalışır.
  5. **Log Redaction & Pre-Commit Hook:** Tüm loglar ve `jobs.error_log` yazılmadan önce secret pattern filtresinden geçirilir (`05-COST-LEDGER.md`); `.githooks/pre-commit` zorunludur.

---

## ADR-008: Görsel Tutarlılık, Bütçe Defteri & 3 Katmanlı Ses İzolasyonu
* **Status:** `Accepted (v2)`
* **Context:** Maliyetler modele ve sahneye göre değiştiği için sert bütçe limiti istenmiyor; ancak şeffaf harcama takibi, yumuşak uyarı ve hatalı döngülere karşı retry tavanı gerekiyor.
* **Decision (Karar C):**
  - Sabit `StyleBible` + `CharacterSheet` (içerik hash'li) + Keyframe → I2V + opsiyonel Last-Frame Chaining + `"ambient sound effects only, strictly no speech, no dialogue, no music"`.
  - **Sert bütçe limiti yok:** `cost_ledger` tablosunda proje ve aylık tahmin/gerçek kayıtları tutulur; `/settings` üzerinden ayarlanabilir yumuşak eşikler harcama öncesi tahmine karşı kontrol edilip uyarı verir (kullanıcı isterse devam eder). Bundan bağımsız olarak her sağlayıcı çağrısı/sahne için **max 3 otomatik retry** güvenlik tavanı uygulanır (`05-COST-LEDGER.md`).
