# Short Video Studio — Mimari Kartlar (Master Index)

**Mimari Paket (`ACCEPTED` — 2026-12-04):**
- [00-SYSTEM-OVERVIEW.md](./architecture/00-SYSTEM-OVERVIEW.md) · [01-ADRS.md](./architecture/01-ADRS.md) · [02-DATA-AND-CONTRACTS.md](./architecture/02-DATA-AND-CONTRACTS.md)
- [03-API-CONVENTIONS.md](./architecture/03-API-CONVENTIONS.md) · [04-THREAT-CHECKLIST.md](./architecture/04-THREAT-CHECKLIST.md) · [05-COST-LEDGER.md](./architecture/05-COST-LEDGER.md) · [06-OPERATION-STATE-MATRIX.md](./architecture/06-OPERATION-STATE-MATRIX.md)
- [07-V1-SCHEMA.sql](./architecture/07-V1-SCHEMA.sql) · [08-PROVIDER-PORTS.md](./architecture/08-PROVIDER-PORTS.md) · [VERIFY-LIST.md](./architecture/VERIFY-LIST.md)
- [timeline-v1.schema.json](./contracts/timeline-v1.schema.json) · [timeline-v1.fixture.json](./contracts/timeline-v1.fixture.json)

**Doküman Onayı Sonrası Uygulama Sırası:**
1. ✅ Mimari dokümanlar → `ACCEPTED` + temiz commit (yalnızca `docs/`).
2. `VERIFY-LIST.md` spike doğrulamaları (`V-01..V-08`, paralel yürütülebilir).
3. `CARD-00a` → `CARD-01` (sertleştirme & testler) → `CARD-00b` / `CARD-00c` → `CARD-03` … (her turda yalnızca tek kart, `What is the next card?`).

---

## Uygulama Sırası ve Bağımlılık Grafiği

```mermaid
flowchart LR
    C0A["CARD-00a<br/>Çekirdek, v1 SQL,<br/>Guard, Test & Hook"] --> C1["CARD-01<br/>API Key UI & Test<br/>(IN REVIEW)"]
    C0A --> C0B["CARD-00b<br/>Durable Job Runner<br/>(bootId Lease)"]
    C0A --> C0C["CARD-00c<br/>20 GB Content-Hash<br/>Asset Store"]
    C1 --> C2["CARD-02<br/>Marka Şablonları &<br/>data/library/music"]
    C1 --> C3["CARD-03<br/>Durak 1: Gerçek LLM<br/>& İncil Editörü"]
    C3 & C0B & C0C --> C4["CARD-04<br/>Durak 2: FLUX<br/>Keyframe Motoru"]
    C2 & C3 & C0B & C0C --> C5["CARD-05<br/>Durak 2: ElevenLabs PCM<br/>& Kesin Sessizlik Kesimi"]
    C4 --> C6["CARD-06<br/>Hibrit Stok &<br/>Kullanıcı Klibi"]
    C5 --> C8["CARD-08<br/>Canlı Player &<br/>Altyazı Overlay Editör"]
    C4 & C5 & C6 & C0B --> C7["CARD-07<br/>Durak 3: Paralel I2V<br/>& Klip Süre Uyumu"]
    C7 & C8 --> C9["CARD-09<br/>Final Render, Bundle Cache,<br/>2-Pass -14 LUFS & Freeze v1.0"]
    C9 --> C10["CARD-10<br/>Cloudflare R2<br/>(Opsiyonel IG Fallback)"]
    C1 & C9 --> C11["CARD-11<br/>TikTok FILE_UPLOAD +<br/>IG Login (graph.instagram.com)"]
    C10 -. "IG Fallback Gerekirse" .-> C11
    C8 & C9 -. "Frozen TimelineSpec v1.0" .-> C12["CARD-12<br/>Faz 2: Python Clipper<br/>Worker (GATE_3 Girişi)"]
```

---

## Kart Tablosu (15 Kart)

| Kart | Epic | Başlık | Öncelik | Bağımlılık | Durum | Spec |
| :--- | :--- | :--- | :---: | :--- | :---: | :--- |
| **CARD-00a** | Epic 0 | Çekirdek Sertleştirme, `v1` SQL, `instrumentation.ts`, Security Guard, CAS, Test & Hook | P0 | — | `TODO` | [CARD-00a.md](./cards/CARD-00a.md) |
| **CARD-01** | Epic 0 | Güvenli API Anahtarı Yönetimi, Bütçe Eşikleri & Canlı Bağlantı Testi (`/settings`) | P0 | CARD-00a | `IN REVIEW` | [CARD-01.md](./cards/CARD-01.md) |
| **CARD-00b** | Epic 0 | SQLite Dayanıklı İş Kuyruğu (`bootId` Lease, Tek-Tx CAS+Job, Sahne İşleri, Cancel) | P0 | CARD-00a | `TODO` | [CARD-00b.md](./cards/CARD-00b.md) |
| **CARD-00c** | Epic 0 | İçerik-Hash Asset Deposu (`20 GB` Onaylı Temizlik), Varyant Güvenliği & Disk Temizliği | P1 | CARD-00a | `TODO` | [CARD-00c.md](./cards/CARD-00c.md) |
| **CARD-02** | Epic 0 | Marka Şablonları, ElevenLabs Ses Seçici & `data/library/music` Kütüphanesi | P1 | CARD-01 | `TODO` | [CARD-02.md](./cards/CARD-02.md) |
| **CARD-03** | Epic 1 | Durak 1: Gerçek LLM Storyboard, Düzenlenebilir İnciller & Tek Sahne AI İşi | P0 | CARD-01 | `TODO` | [CARD-03.md](./cards/CARD-03.md) |
| **CARD-04** | Epic 2 | Durak 2: Karakter Referansları & Tutarlı 9:16 Keyframe Motoru (`fal.ai` FLUX) | P0 | CARD-03, CARD-00b, CARD-00c | `TODO` | [CARD-04.md](./cards/CARD-04.md) |
| **CARD-05** | Epic 2 | Durak 2: ElevenLabs PCM Ses, Kesin Kelime-Boşluğu Kesimi (`atrim/concat`) & Hizalama | P0 | CARD-02, CARD-03, CARD-00b, CARD-00c | `TODO` | [CARD-05.md](./cards/CARD-05.md) |
| **CARD-06** | Epic 2 | Hibrit Sahne Kaynakları (Kendi Klibin + Pexels 9:16 Stok + Görsel Hareket) | P1 | CARD-04 | `TODO` | [CARD-06.md](./cards/CARD-06.md) |
| **CARD-07** | Epic 3 | Durak 3: Paralel Image-to-Video, Klip Fit Politikası & Last-Frame Chaining | P0 | CARD-04, CARD-05, CARD-06, CARD-00b | `TODO` | [CARD-07.md](./cards/CARD-07.md) |
| **CARD-08** | Epic 3 | Canlı `@remotion/player` Editörü & Kinetik Türkçe Altyazı Overlay (`bottomPct >= 38`) | P1 | CARD-05 | `TODO` | [CARD-08.md](./cards/CARD-08.md) |
| **CARD-09** | Epic 3 | Final 9:16 Render, Bundle Cache, 2-Pass `-14 LUFS`, SFX Fit & `TimelineSpec v1.0` Freeze | P0 | CARD-07, CARD-08 | `TODO` | [CARD-09.md](./cards/CARD-09.md) |
| **CARD-10** | Epic 4 | Cloudflare R2 Yükleme & Temizleme *(Opsiyonel — Yalnızca Instagram Fallback)* | P2 | CARD-01, CARD-09 | `TODO` | [CARD-10.md](./cards/CARD-10.md) |
| **CARD-11** | Epic 4 | TikTok Desktop OAuth (`FILE_UPLOAD`) & Instagram Login (`graph.instagram.com`) | P1 | CARD-01, CARD-09 *(CARD-10 opsiyonel)* | `TODO` | [CARD-11.md](./cards/CARD-11.md) |
| **CARD-12** | Epic 5 | Faz 2 Python Clipper Worker (`127.0.0.1:8100`, `GATE_3` Girişi & Kontrat Testi) | P2 | CARD-08, CARD-09 | `TODO` | [CARD-12.md](./cards/CARD-12.md) |
