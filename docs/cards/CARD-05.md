# CARD-05 — Durak 2: ElevenLabs PCM Ses, Kesin Kelime-Boşluğu Kesimi (`atrim/concat`) & Hizalama

* **Epic:** Epic 2 — Durak 2: Görsel Tutarlılık, Hibrit Medya & Türkçe Ses
* **Öncelik:** P0
* **Bağımlılıklar:** `CARD-02`, `CARD-03`, `CARD-00b`, `CARD-00c`
* **İlgili Dokümanlar:** `ADR-004`, `ADR-005`, `05-COST-LEDGER.md`, `06-OPERATION-STATE-MATRIX.md`, `08-PROVIDER-PORTS.md`, `VERIFY-LIST.md` (`V-06`)
* **Durum:** `TODO`

---

## 1. Hedef ve Kapsam

ElevenLabs'tan **MP3 encoder padding kayması olmadan** ham **PCM** Türkçe anlatıcı sesi ve kelime zaman damgaları almak, ölü sessizlikleri kelime boşluklarından deterministik hesaplayıp `atrim/concat` + kısa fade ile tam kesmek, sahne sınırlarını oturtmak ve *"Sadece Sesi Yenile"* sonrası klip fit uyarılarını otomatik yenilemeden hesaplamak.

### In-Scope
1. **ElevenLabs PCM + Tam Cache Anahtarı (`packages/providers/src/elevenlabs/audio.ts`):**
   - `VERIFY-LIST.md` `V-06` doğrultusunda `output_format=pcm_44100` (veya desteklenen PCM oranı) istenir.
   - **Narration Cache Anahtarı:** `prompt_hash = SHA-256({ kind: "narration", voiceId, modelId, format: "pcm", language, speed, voiceSettings, text })` → `data/assets/narration/<contentSha256>.wav`.
   - `cost_ledger` (`submitted` → `actual`) kaydı ve max 3 otomatik retry + `AbortSignal`.
2. **Kesin Kelime-Boşluğu Sessizlik Kesimi (`packages/media-ffmpeg/src/silence.ts`):**
   - Doğrudan ElevenLabs kelime boşluklarından (`words[i+1].startSec - words[i].endSec > 0.35s`) tutulacak aralıklar (`keepSegments`, kesimde 0.12s doğal nefes) hesaplanır.
   - FFmpeg `atrim` + kısa `afade` (5–10 ms) + `concat` filtresiyle kesilip birleştirilir; tüm `WordTimestamp` değerleri aynı deterministik offset haritasıyla kaydırılır.
3. **Sahne–Kelime Monoton Eşleştirme & Klip-Fit Yeniden Hesaplama:**
   - Her sahnenin `narrationText` cümlesi normalize Türkçe kelime dizisi (`tr-TR`) üzerinde monoton pencere hizalamasıyla `actual_start_sec` / `actual_end_sec` olarak kaydedilir.
   - **Staleness & Karar B Kuralı:** Ses yeniden üretildiğinde `projects.audio_stale = 0` yapılır, her sahnenin klip–sahne süre fit planı (Karar B: `trim / playbackRate >= 0.8 / freezeTailSec <= 0.5`) yeniden hesaplanır ve limit dışı kalan sahnelere `scenes.clip_fit_warning` yazılır — **asla otomatik ücretli video yeniden üretimi başlatılmaz!**
4. **"Sadece Sesi Yenile" (`POST /api/projects/[id]/audio/regenerate`):**
   - **`scope = 'project'`, `jobType = 'project_audio'`** olarak çalışır (`202 Accepted`), **proje durumunu değiştirmez** (ancak proje `READY`/`PUBLISHED` ise Karar F gereği `GATE_3_TIMELINE` + `final_video_stale = 1` olur) ve aktifken tüm sahne işlerini `409` ile bloklar.

### Out-of-Scope
- Final 3 katmanlı ses miksajı ve 2-pass `-14 LUFS` mastering (`CARD-09`).

---

## 2. Test Planı (`node --test`)
1. `packages/core/test/silence-and-alignment.test.ts`:
   - `voiceSettings`, `speed` veya `language` değiştiğinde narration `prompt_hash`'inin değiştiğinin doğrulanması.
   - 0.8s boşluk kesiminde offset haritasının monotonluk ve toplam süre eşitliği testi.
   - Ses yenileme sonrası limit dışı sahneye `clip_fit_warning` yazılıp otomatik video işi açılmadığının testi.
2. `packages/media-ffmpeg/test/pcm-trim-concat.test.ts` (gerçek FFmpeg + sentetik WAV): `atrim/concat` çıktısının `ffprobe` süresinin ±20 ms eşleşmesi.

---

## 3. Definition of Done (DoD)
- [ ] ElevenLabs PCM + `voiceSettings/speed/language` cache anahtarı + kesin `atrim/concat` kesimi testlerden geçiyor.
- [ ] `project_audio` `scope='project'` çalışıyor (durum değiştirmeden tüm sahne işlerini bloklar) ve Karar B uyarılarını otomatik harcama yapmadan güncelliyor.
- [ ] `npm run typecheck && npm run test && npm run build` yeşil.
