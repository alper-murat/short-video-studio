# CARD-07 — Durak 3: Paralel Image-to-Video, Klip Fit Politikası & Last-Frame Chaining

* **Epic:** Epic 3 — Durak 3: AI Video, Canlı Önizleme & Sinematik Render
* **Öncelik:** P0
* **Bağımlılıklar:** `CARD-04`, `CARD-05`, `CARD-06`, `CARD-00b`
* **İlgili Dokümanlar:** `ADR-003`, `ADR-004`, `ADR-006`, `ADR-008`, `05-COST-LEDGER.md`, `06-OPERATION-STATE-MATRIX.md`, `VERIFY-LIST.md` (`V-04`, `V-05`)
* **Durum:** `TODO`

---

## 1. Hedef ve Kapsam

Onaylı keyframe'lerden `CARD-00b` Job Runner üzerinde paralel **Image-to-Video** (Kling 3.0 / Veo 3.1 / Seedance 2.5) üretmek; **Karar B Klip–Sahne Süre Fit Politikasını** uygulamak; bütçe yumuşak uyarı eşiklerini kontrol etmek; kısmi hata kurtarma, iptal (`fal` cancel), tek sahne model değişimi ve opsiyonel **Last-Frame Chaining** sunmak.

### In-Scope
1. **Klip–Sahne Süre Politikası (Karar B):**
   - `computeClipFitPlan(sceneDurationSec, modelSupportedDurations)`:
     - **Önleme:** Modelden her zaman `requestedClipSec >= sceneDurationSec` olan en küçük desteklenen blok seçilir (ör. 6 sn sahne → 10 sn klip; `VERIFY-LIST.md` `V-05`).
     - **Klip Uzun:** `fitPolicy = 'trim'`, `trimStartSec = 0`, `playbackRate = 1.0`, `freezeTailSec = 0`.
     - **Klip Kısa:** Önce en fazla %20 yavaşlatma (`playbackRate = max(0.8, clipDur / sceneDur)`), hâlâ kısa ise son karede en fazla `freezeTailSec <= 0.5`. **Loop yasaktır.**
     - **Sınır Aşımı:** Sığmıyorsa Durak 2 maliyet diyaloğunda para harcanmadan önce kırmızı/sarı uyarı döner.
2. **Yumuşak Bütçe Uyarı Kontrolü & `estimate -> submitted -> actual` Ledger (Karar C):**
   - Durak 2→3 maliyet onay diyaloğu `studio_settings` yumuşak eşiklerini (`softWarnPerProjectUsd`, `softWarnMonthlyUsd`) tahmini tutara göre denetler; aşılırsa uyarı gösterir ama kullanıcı devam edebilir.
   - İş başlatıldığında `estimate`, her harici `submitVideo()` çağrısında **`submitted`** (`external_request_id` ile — iptal/fail olsa da faturalandırılabildiği için), tamamlanınca/mutabık kalınınca **`actual`** satırı `cost_ledger`'a yazılır.
3. **Crash-Safe Harici ID, Paralel I2V, `bootId` Sahiplik & Cancel (`cancelling`):**
   - `POST /gate3` → önkoşul: hiçbir `ai_video` sahnesinde `keyframe_stale = 1` veya eksik keyframe yok (aksi halde **`422 DOMAIN_PRECONDITION`**; kullanıcı "Görseli Yenile" veya Durak 2 ile yeniler) → Tek Tx aktif iş yok + CAS + Job (`202 Accepted`).
   - İş yalnızca videosu eksik veya `video_stale = 1` olan `ai_video` sahnelerini üretir; taze videolar korunur (yeniden ödeme yok).
   - Her sahne için `submitVideo()` döner dönmez `scenes.pending_external_request_id` kaydedilir; retry/resume'da önce `getVideoStatus(pending_external_request_id)` sorgulanır ve yalnızca gerçekten fail ise yeniden submit edilir (çift ödeme imkansız).
   - Her sahne öncesi `assertJobOwned(jobId, bootId)`; max **3 otomatik retry**; iptalde `cancelling` ara durumu + `AbortSignal` + fal cancel.
   - Çıktı `data/assets/scene_video/<contentSha256>.mp4` deposuna atomik yazılır (`video_stale = 0`); 8 sahneden 2'si fail olursa 6'sı korunur.
4. **Tek Sahne Video Yenile / Model Değiştir & Last-Frame Chaining:**
   - Tek sahne yenileme `scope='scene'`, `jobType='scene_video'` olarak çalışır (`proje işi çalışıyorsa 409`); yeni `contentSha256` varyantı yazar.
   - `chain_from_prev_frame = 1` olan sahneler sıralı yürütülüp önceki videonun son karesinden başlatılır.

### Out-of-Scope
- Job Runner çekirdeği (`CARD-00b`).
- Final MP4 render & native SFX fit (`CARD-09`).

---

## 2. Test Planı (`node --test`)
1. `packages/core/test/clip-fit.test.ts`:
   - 6s sahne + `[5, 10]` model → `requestedClipSec = 10`, `fitPolicy = 'trim'`.
   - 5.8s sahne + 5s klip → `playbackRate ≈ 0.862`, `freezeTailSec = 0`.
   - 6.5s sahne + 5s klip → `playbackRate = 0.8` (6.25s) + `freezeTailSec = 0.25`.
   - 7.5s sahne + 5s klip → limit aşımı uyarısı (`exceedsFitLimits = true`, asla loop önermez).
2. `packages/providers/test/fal-video.test.ts` (mock fal queue): polling, max 3 retry, cancel çağrısı, kısmi hata sonrası cache hit, yumuşak eşik uyarı testi.
3. `apps/studio/test/gate3-stale.test.ts`: `keyframe_stale = 1` sahne varken `POST /gate3` `422 DOMAIN_PRECONDITION` döner ve proje durumu değişmez; `video_stale = 1` sahne yeniden üretilir, taze sahne üretilmez.

---

## 3. Definition of Done (DoD)
- [ ] Klip fit politikası ve Durak 2 öncesi sınır aşımı + yumuşak bütçe uyarıları testli ve çalışır durumda.
- [ ] Kısmi hata, iptal ve tek sahne model değişimi `cost_ledger` ile eksiksiz çalışıyor.
- [ ] `npm run typecheck && npm run test && npm run build` yeşil.
