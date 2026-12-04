# CARD-06 — Hibrit Sahne Kaynakları (Kendi Klibin + Pexels 9:16 Stok + Görsel Hareket)

* **Epic:** Epic 2 — Durak 2: Görsel Tutarlılık, Hibrit Medya & Türkçe Ses
* **Öncelik:** P1
* **Bağımlılıklar:** `CARD-04`
* **İlgili Dokümanlar:** `ADR-003`, `ADR-004`, `ADR-007`, `04-THREAT-CHECKLIST.md`
* **Durum:** `TODO`

---

## 1. Hedef ve Kapsam

Tek bir 9:16 zaman çizelgesinde AI sahnelerle kullanıcı yüklemelerini, Pexels dikey stok B-roll kliplerini ve `image_motion` (Ken Burns) sahnelerini sorunsuz ve öngörülebilir maliyetle harmanlamak.

### In-Scope
1. **Kullanıcı Klibi Yükleme (`POST /api/projects/[id]/scenes/[sceneId]/upload`):**
   - Next 15.5 `10 MB` middleware limitinden hariç tutulur; handler başında **`evaluateRequestSecurity` inline çağrılır** (`CARD-00a`).
   - Çalışma durumundaysa `409 STATE_CONFLICT`.
   - Strict uzantı allowlist (`.mp4,.mov,.webm,.png,.jpg,.jpeg,.webp` — `.svg` yasak), boyut sınırı (video ≤ 200 MB, görsel ≤ 20 MB), `ffprobe` ile süre/çözünürlük okuma.
   - `data/projects/{id}/uploads/` içine güvenli rastgele dosya adıyla yazılır (20 GB AI cache tavanına sayılmaz).
   - Yatay/uzun kliplerde `clip_trim_start_sec` seçimi ve 9:16 kırpma desteği.
2. **Pexels 9:16 Stok B-Roll:**
   - Durak 2'de arama + hover/tıkla video önizleme + tek tıkla sahneye indirme; indirilen stok klipler `data/assets/stock_video/<contentSha256>.mp4` deposuna yazılır.
3. **`image_motion` (Ken Burns) & Doğru Maliyet Tahmini:**
   - Sahne bazında `cameraMotion` (`ken_burns_in`, `ken_burns_out`, `pan_left`, `pan_right`) seçimi.
   - Durak 2→3 maliyet hesaplayıcı yalnızca `sourceType === 'ai_video'` ve videosu eksik veya `video_stale = 1` olan sahneleri faturalanabilir sayar.

### Out-of-Scope
- Uzun videodan otomatik aktif konuşmacı kesme (`CARD-12`).

---

## 2. Test Planı (`node --test`)
1. `packages/core/test/cost-estimator.test.ts`: 4 `sourceType` + cache hit + yumuşak eşik uyarı hesabı testi.
2. Upload uzantı allowlist + boyut sınırı + çalışma durumunda `409` testi.

---

## 3. Definition of Done (DoD)
- [ ] 200 MB'a kadar kullanıcı klibi yükleme Next 15.5 middleware limitine takılmadan ve inline güvenlik guard'ıyla çalışıyor.
- [ ] 4 `sourceType` aynı projede hatasız önizleniyor ve maliyet hesaplayıcı doğru tutar gösteriyor.
- [ ] Tüm testler ve `build` yeşil.
