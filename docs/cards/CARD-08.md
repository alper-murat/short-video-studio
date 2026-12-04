# CARD-08 — Canlı `@remotion/player` Editörü & Kinetik Türkçe Altyazı Overlay (`bottomPct >= 38`)

* **Epic:** Epic 3 — Durak 3: AI Video, Canlı Önizleme & Sinematik Render
* **Öncelik:** P1 (`CARD-05` sonrası `CARD-07` ile paralel geliştirilebilir)
* **Bağımlılıklar:** `CARD-05`
* **İlgili Dokümanlar:** `ADR-004`, `ADR-005`, `02-DATA-AND-CONTRACTS.md`, `timeline-v1.schema.json`
* **Durum:** `TODO`

---

## 1. Hedef ve Kapsam

Render almadan önce `@remotion/player` üzerinde sahne atlama, **ayrı overlay olarak saklanan** Türkçe kelime/vurgu düzeltmeleri, Safe Zone uyumlu altyazı konum/stil ayarı ve klip fit önizlemesini gerçek zamanlı sunmak.

### In-Scope
1. **Etkileşimli `@remotion/player` & Klip Fit Önizleme:**
   - `PlayerRef` bağlantısı: sahne kartına tıklayınca o sahnenin başlangıç karesine (`seekTo`) atlar; aktif sahne listede vurgulanır.
   - `ShortVideoComposition` artık `VisualSegment` içindeki `trimStartSec`, `playbackRate` (`[0.8, 1.0]`) ve `freezeTailSec` (`[0, 0.5]`) alanlarını önizlemede birebir uygular (canlı önizleme = final render birebir tutarlılığı).
   - TikTok + Instagram Reels Safe Zone katmanı (üst %14, **alt %38**, sağ %14, 3:4 profil kılavuzu) aç/kapa.
2. **Ayrı Altyazı Düzenleme Overlay'i (`projects.caption_edits_json`):**
   - Ham ElevenLabs kelime zamanlaması (`projects.narration_words_json`) bozulmadan korunur; kullanıcının kelime metni, `emphasis` vurgu bayrağı veya ince zamanlama düzenlemeleri ayrı **`caption_edits_json`** overlay'inde saklanır ve `applyCaptionEdits(rawWords, edits)` ile birleştirilir.
   - Ses yeniden üretildiğinde kullanıcıya overlay'i koruma veya sıfırlama seçeneği sunulur.
3. **Çelişkisiz Safe Zone Konum Kısıtı:**
   - Altyazı dikey konum ayarı (`projects.caption_bottom_pct` & `TimelineSpec.tracks.captions.safeZone.bottomPct`) kesin olarak **`[38, 48]`** aralığında sınırlandırılır (02-DATA ve JSON Schema ile %100 tutarlı — alt %38 UI alanına asla taşmaz).
   - 4 stil preset'i (`hormozi_tr_gold`, `cinematic_tr_white`, `neon_tr_cyan`, `minimal_tr_clean`), `maxWordsPerLine` (`2|3|4`), geçişler (`cut`, `crossfade`, `zoom_in`, `whip_pan`) ve fon müziği seçimi/seviyesi.
   - Çalışma durumlarında tüm altyazı/geçiş düzenleme uçları `409 STATE_CONFLICT` döner.

### Out-of-Scope
- Final MP4 render & 2-pass `-14 LUFS` mastering (`CARD-09`).

---

## 2. Test Planı (`node --test`)
1. `packages/remotion/test/caption-chunker.test.ts`:
   - `chunkTurkishCaptions`: `maxWords`, `maxChars`, noktalama ve `> 0.38s` boşluk bölmesi, Türkçe `i -> İ` / `ı -> I` dönüşümü.
   - `applyCaptionEdits`: ham kelimeler bozulmadan overlay'in uygulanması ve `bottomPct < 38` değerinin reddedilmesi (`[38, 48]` invariantı).

---

## 3. Definition of Done (DoD)
- [ ] Sahne tıklama → Player `seekTo` ve `trimStartSec`/`playbackRate`/`freezeTailSec` canlı önizlemesi çalışıyor.
- [ ] Altyazı düzenlemeleri `caption_edits_json` overlay'inde tutuluyor; `bottomPct` her katmanda `>= 38`.
- [ ] Tüm testler ve `build` yeşil.
