# CARD-02 — Marka Şablonları, ElevenLabs Ses Seçici & `data/library/music` Kütüphanesi

* **Epic:** Epic 0 — Altyapı, Güvenlik & Test Temeli
* **Öncelik:** P1
* **Bağımlılıklar:** `CARD-01`
* **İlgili Dokümanlar:** `ADR-003`, `ADR-007`, `04-THREAT-CHECKLIST.md`
* **Durum:** `TODO`

---

## 1. Hedef ve Kapsam

Marka Şablonları (Brand Presets) CRUD yönetimi, ElevenLabs hesabındaki gerçek/klonlanmış Türkçe sesleri dinleyip seçme ve AI cache temizliğinden izole **`data/library/music/`** fon müziği kütüphanesini oluşturmak.

### In-Scope
1. **Marka Şablonları CRUD (`/api/presets`, `/api/presets/[id]`):**
   - Ekleme, düzenleme, silme (`ON DELETE SET NULL` proje güvenliği).
2. **ElevenLabs Canlı Ses Seçici (`/api/providers/elevenlabs/voices`):**
   - Hesaptaki sesleri (`premade`, `cloned`, `generated`) listeler, `preview_url` ile anında dinletir ve seçilen `voiceId`/`voiceName`'i şablona kaydeder.
3. **İzole Fon Müziği Kütüphanesi (`data/library/music/`):**
   - `<root>/data/library/music/` altında saklanır (**`CARD-00c` 20 GB AI cache tavanı ve yetim temizliği kapsamı dışındadır**).
   - `GET/POST /api/assets/music`, `DELETE /api/assets/music/[name]`.
   - Upload rotası Next 15.5 `10 MB` middleware limitinden hariç tutulur; handler başında **`evaluateRequestSecurity` inline çağrılır**; uzantı allowlist (`.mp3`, `.wav`, `.m4a`) ve boyut sınırı (≤ 25 MB) zorlanır.

### Out-of-Scope
- AI müzik üretimi.

---

## 2. Test Planı (`node --test`)
1. `packages/core/test/presets.test.ts`: CRUD + `ON DELETE SET NULL`.
2. Müzik upload uzantı/boyut doğrulama + `data/library/music/` yolunun `/api/media` üzerinden güvenli servisi.

---

## 3. Definition of Done (DoD)
- [ ] Marka şablonları UI'dan oluşturulup düzenlenip silinebiliyor.
- [ ] ElevenLabs sesleri listelenip önizleme dinlenebiliyor.
- [ ] 25 MB'a kadar müzik yükleme çalışıyor, `data/library/music/` altında saklanıyor ve yetim temizliğinden etkilenmiyor.
