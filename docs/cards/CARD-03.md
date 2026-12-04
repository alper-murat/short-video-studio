# CARD-03 — Durak 1: Gerçek LLM Storyboard, Düzenlenebilir İnciller & Tek Sahne AI İşi

* **Epic:** Epic 1 — Durak 1: Ana Hikaye & İnteraktif Storyboard
* **Öncelik:** P0
* **Bağımlılıklar:** `CARD-01`
* **İlgili Dokümanlar:** `ADR-002`, `ADR-008`, `05-COST-LEDGER.md`, `06-OPERATION-STATE-MATRIX.md`, `08-PROVIDER-PORTS.md`
* **Durum:** `TODO`

---

## 1. Hedef ve Kapsam

Ana hikayeyi gerçek Gemini veya Claude API ile retansiyon odaklı Türkçe storyboard'a dönüştürmek, bozuk LLM JSON yanıtlarına karşı otomatik repair retry eklemek, Durak 1'de Kanca/Stil/Karakter incillerini tamamen düzenlenebilir yapmak ve tek sahne AI önerisini sahne-düzeyi iş olarak güvenceye almak.

### In-Scope
1. **`LlmStoryboardPort` Gerçek Adaptörleri (`packages/providers/src/llm/storyboard.ts`):**
   - Gemini → `x-goog-api-key` header; Claude → `x-api-key` header.
   - `AbortSignal` desteği, **max 3 otomatik retry** (`429`/`5xx`, `05-COST-LEDGER.md`) + Zod hatasında 1 kez JSON repair promptu.
   - Gerçek token kullanımını `cost_ledger` (`entry_kind='actual'`) içine yazar.
   - Her sahnede `"ambient sound effects only, strictly no speech, no dialogue, no music"` kısıtı post-validation ile garantilenir.
2. **State Machine Kuralları (Düzeltilmiş):**
   - `POST /gate1` yalnızca `DRAFT` ve `GATE_1_SCRIPT` durumlarında kabul edilir (`ERROR` doğrudan `SCRIPT_GENERATING`'e atlayamaz; önce `POST /error/recover` ile `last_safe_state`'e dönülür!).
   - Çalışma durumlarında tüm sahne/karakter/incil düzenlemeleri `409 STATE_CONFLICT` döner.
3. **Düzenlenebilir Kanca, Stil İncili & Karakter İncili:**
   - `POST/PATCH/DELETE /api/projects/[id]/characters/[charId]` (düzenlenince `ref_image_path` / `ref_image_sha256` temizlenir).
   - Durak 1 UI'da `hookText`, `loopBridgeNote`, `styleBible`, `emphasisWords` ve `transitionIn` kalıcı düzenlenebilir.
4. **Tek Sahne AI Önerisi:**
   - `ai_propose_scene` aksiyonu `06-OPERATION-STATE-MATRIX.md` uyarınca proje işi çalışmıyorken kabul edilir (`CARD-00b` kurulduktan sonra sahne-düzeyi job + `idempotency_key` olarak yürütülür).

### Out-of-Scope
- Keyframe görsel veya ses üretimi (`CARD-04`, `CARD-05`).

---

## 2. Test Planı (`node --test`)
1. `packages/providers/test/storyboard-llm.test.ts` (mock HTTP):
   - Gemini `x-goog-api-key` header, bozuk JSON repair retry, max 3 retry tavanı, `ambientSfxPrompt` enjeksiyonu, `cost_ledger` kaydı.
2. `packages/core/test/characters-crud.test.ts`: Karakter CRUD + `ERROR -> SCRIPT_GENERATING` doğrudan geçişinin reddedilmesi.

---

## 3. Definition of Done (DoD)
- [ ] Gerçek Gemini/Claude ile Türkçe ana hikaye tutarlı sahnelere bölünüyor ve `cost_ledger`'a yazılıyor.
- [ ] Durak 1'de Kanca, Stil İncili, Karakter İncili ve Sahne vurgu/geçişleri düzenlenebiliyor.
- [ ] `ERROR` doğrudan `SCRIPT_GENERATING`'e atlayamıyor; çalışma durumunda düzenleme `409` dönüyor.
- [ ] Tüm testler ve `build` yeşil.
