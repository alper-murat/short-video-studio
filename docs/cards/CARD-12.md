# CARD-12 — Faz 2 Python Clipper Worker (`127.0.0.1:8100`, `GATE_3` Girişi & Kontrat Testi)

* **Epic:** Epic 5 — Faz 2: Uzun Videodan Kısa Klip (Repurposing)
* **Öncelik:** P2 (Faz 2)
* **Bağımlılıklar:** `CARD-08`, `CARD-09` (Dondurulmuş `TimelineSpec v1.0`)
* **İlgili Dokümanlar:** `ADR-005`, `ADR-006`, `04-THREAT-CHECKLIST.md`, `06-OPERATION-STATE-MATRIX.md`, `timeline-v1.schema.json`
* **Durum:** `TODO`

---

## 1. Hedef ve Kapsam

Uzun yatay videolardan (YouTube / Podcast / Röportaj) otomatik viral klip kesip Aktif Konuşmacı Tespiti (ASD) ile `9:16` reframing yapan Python mikroservisini (`workers/python-clipper`) devreye almak ve **dondurulmuş `TimelineSpec v1.0`** üzerinden Stüdyo'ya doğrudan `GATE_3_TIMELINE` girişiyle bağlamak.

### In-Scope
1. **Çift Taraflı Kontrat Testi (`TimelineSpec v1.0`):**
   - `workers/python-clipper/contract.py` (Pydantic v2) dondurulmuş [timeline-v1.schema.json](../contracts/timeline-v1.schema.json) ile birebir eşlenir (klip fit alanları + `bottomPct >= 38` dahil).
   - [timeline-v1.fixture.json](../contracts/timeline-v1.fixture.json) hem `node --test` (Zod) hem `pytest` (Pydantic) ile doğrulanır.
2. **Güvenli Lokal Python FastAPI Worker (`127.0.0.1:8100`):**
   - Yalnızca `127.0.0.1:8100` dinler.
   - **Host/Origin Guard veya Paylaşımlı Token (`04-THREAT-CHECKLIST.md`):** Tüm isteklerde `Host` allowlist (`localhost`, `127.0.0.1`) + Next.js ile paylaşılan rastgele `X-Clipper-Token` header doğrulaması zorunludur.
   - Boru hattı: WhisperX Türkçe transkript → LLM + RMS/pitch Highlight skorlama → TransNetV2 / PySceneDetect sahne sınırları → YOLO/MediaPipe + Pyannote + TalkNet ASD → Kalman/EMA `9:16` Reframing & Split-Screen.
3. **Tanımlı `GATE_3_TIMELINE` State Machine Girişi (`06-OPERATION-STATE-MATRIX.md`):**
   - `POST /api/projects/from-clipper` (`jobType = 'clipper_import'`): Python worker'dan dönen her klip için `source_kind = 'clipper'`, `state = 'GATE_3_TIMELINE'`, **`last_safe_state = 'GATE_3_TIMELINE'`** ile doğrudan yeni bir proje kaydı açar (Durak 1–2 atlanır).
   - Bu projeler mevcut `@remotion/player` (`CARD-08`), 2-pass `-14 LUFS` Final Render (`CARD-09`) ve TikTok/IG Yayınlama (`CARD-11`) hattını sıfır değişiklikle kullanır.

### Out-of-Scope
- Bulut GPU (Modal/RunPod) dağıtımı.

---

## 2. Test Planı
1. Çift taraflı `timeline-v1.fixture.json` kontrat testi (`node --test` + `pytest`).
2. `packages/core/test/clipper-entry.test.ts`: `source_kind = 'clipper'` projenin `GATE_3_TIMELINE` + `last_safe_state = 'GATE_3_TIMELINE'` ile oluşup `RENDERING -> READY` ve `ERROR -> GATE_3_TIMELINE` geçişlerinin doğrulanması.
3. Python worker `X-Clipper-Token` eksik/yanlışsa `403` reddi testi.

---

## 3. Definition of Done (DoD)
- [ ] Zod ↔ Pydantic `TimelineSpec v1.0` kontrat testi yeşil.
- [ ] `workers/python-clipper` yalnızca `127.0.0.1:8100` + `Host`/`X-Clipper-Token` korumasıyla çalışıyor.
- [ ] `source_kind = 'clipper'` projeleri `GATE_3_TIMELINE`'da açılıp render ve yayınlamadan geçiyor.
