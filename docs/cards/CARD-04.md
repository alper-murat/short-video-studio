# CARD-04 — Durak 2: Karakter Referansları & Tutarlı 9:16 Keyframe Motoru (`fal.ai` FLUX)

* **Epic:** Epic 2 — Durak 2: Görsel Tutarlılık, Hibrit Medya & Türkçe Ses
* **Öncelik:** P0
* **Bağımlılıklar:** `CARD-03`, `CARD-00b`, `CARD-00c`
* **İlgili Dokümanlar:** `ADR-003`, `ADR-006`, `ADR-008`, `05-COST-LEDGER.md`, `08-PROVIDER-PORTS.md`, `VERIFY-LIST.md` (`V-04`)
* **Durum:** `TODO`

---

## 1. Hedef ve Kapsam

Karakter referans portrelerini ve tüm AI sahne `9:16` başlangıç karelerini (keyframes) `CARD-00b` Job Runner + `CARD-00c` içerik-hash deposu üzerinde tutarlı, önbellekli ve iptal edilebilir şekilde üretmek.

### In-Scope
1. **Karakter Referans Portresi & Güvenli Manuel Yükleme:**
   - FLUX ile `9:16` referans portre üretimi + `POST /api/projects/[id]/characters/[charId]/upload` (Next 15.5 10 MB middleware matcher dışı → inline `evaluateRequestSecurity`, strict `.png/.jpg/.jpeg/.webp` allowlist, ≤ 20 MB, `.svg` yasak).
   - Referans portre için fal `submit` döner dönmez `characters.pending_external_provider/endpoint/request_id` yazılır; retry/resume'da önce `getStatus` sorgulanır (çift ödeme yok), başarıda temizlenir.
   - Dosya içeriğinden `ref_image_sha256` hesaplanır; fal.ai'ye aktarım `VERIFY-LIST.md` `V-04` ile doğrulanan fal storage upload (veya `data:` URI) üzerinden yapılır.
2. **Tutarlı 9:16 Keyframe Üretimi & İçerik-Hash Varyantları:**
   - Karakterli sahnelerde `flux_kontext` (referans görsel + `consistencyTokens` + `StyleBible`), karaktersiz sahnelerde `flux_pro`.
   - Prompt cache anahtarı: `SHA-256({ kind: "keyframe", model, prompt, refImageSha256 })`. Fiziksel dosya: `data/assets/keyframe/<contentSha256>.png`.
   - Demo Modu placeholder'ları da geçerli `.png` üretir (`.svg` yok — `04-THREAT-CHECKLIST.md`).
   - Her çağrı öncesi `assertJobOwned(jobId, bootId)`, max **3 otomatik retry**, `AbortSignal` + fal cancel desteği ve `cost_ledger` (`actual`) kaydı.
3. **Tek Sahne "Görseli Yenile" (Sahne Düzeyi İş):**
   - `scope='scene'`, `jobType='scene_keyframe'`, `idempotency_key=(project, scene, 'keyframe', hash)`; `bypassCache: true` ile yeni `contentSha256` varyantı yazar (başka projelerin eski varyant dosyasını asla ezmez!).
   - Proje işi çalışıyorsa `409 STATE_CONFLICT`.
4. **Durak 2 Ön-Harcama Klip Süre Uyarıları (Karar B):**
   - Seslendirme tamamlandığında (veya hedef sahne süreleri üzerinden) seçili video modelinin izinli klip süreleriyle (`VERIFY-LIST.md` `V-05`) karşılaştırma yapılır: `playbackRate >= 0.8` + `freezeTailSec <= 0.5` limitlerini aşan sahneler için **Durak 2'de hiç AI video parası harcanmadan önce** açık uyarı gösterilir.

### Out-of-Scope
- Türkçe seslendirme (`CARD-05`).

---

## 2. Test Planı (`node --test`)
1. `packages/providers/test/fal-keyframe.test.ts` (mock HTTP): `flux_kontext` payload, max 3 retry, `AbortSignal`/fal cancel, `cost_ledger` kaydı.
2. Integration testi: 5 sahneden 1'i fail olduğunda 4'ünün `data/assets/keyframe/<contentSha256>.png` olarak kaydedilip 2. çalıştırmada cache hit (`$0`) vermesi; "Görseli Yenile"nin eski varyant dosyasını ezmemesi.

---

## 3. Definition of Done (DoD)
- [ ] Karakter referansı üretimi + inline-guarded manuel yükleme çalışıyor.
- [ ] Keyframe üretimi `202 Accepted` Job Runner, içerik-hash varyant deposu ve `cost_ledger` ile çalışıyor.
- [ ] Demo modu `.png` üretiyor (`.svg` sıfır).
- [ ] Tüm testler ve `build` yeşil.
