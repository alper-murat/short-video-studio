# CARD-11 — TikTok Desktop OAuth (`FILE_UPLOAD`) & Instagram Login (`graph.instagram.com`)

* **Epic:** Epic 4 — Dağıtım & Sosyal Medya Yayınlama
* **Öncelik:** P1
* **Bağımlılıklar:** `CARD-01`, `CARD-09` *(Instagram direct upload desteklemezse `CARD-10`)*
* **İlgili Dokümanlar:** `ADR-006`, `ADR-007`, `04-THREAT-CHECKLIST.md`, `06-OPERATION-STATE-MATRIX.md`, `08-PROVIDER-PORTS.md`, `VERIFY-LIST.md` (`V-01`, `V-02`, `V-03`, `V-08`)
* **Durum:** `TODO`

---

## 1. Hedef ve Kapsam (Karar A & D)

Sıfır HTTPS tüneli ile `127.0.0.1` güvenliğini koruyarak:
1. **TikTok** için **Desktop Login Kit + PKCE** ve doğrudan Mac'ten chunked **`FILE_UPLOAD`** (domain doğrulaması ve R2 olmadan!),
2. **Instagram** için Facebook Sayfası gerektirmeyen **Instagram Login (`graph.instagram.com`)** profesyonel Business/Creator hesabı (mevcut `graph.facebook.com` kodu tamamen yeniden yazılır) entegrasyonlarını kurmak.

### In-Scope
1. **OAuth Token Deposu & Tekil (Serialized) Refresh (`packages/core` + `packages/publishers`):**
   - Dönen token'lar `.env.local` yerine `oauth_tokens` tablosunda (`data/` `0700`, `/api/media` erişimsiz) saklanır.
   - **Single-Flight Token Refresh:** Aynı sağlayıcı için eşzamanlı iki istek gelirse token yenileme tek bir in-flight Promise üzerinden seri çalışır (TikTok'un dönen `refresh_token`'ında yarış durumu ve token iptali engellenir); yeni `access_token` + `refresh_token` atomik transaction ile yazılır.
2. **TikTok Desktop OAuth & Chunked `FILE_UPLOAD` (`packages/publishers/src/tiktok.ts`):**
   - `VERIFY-LIST.md` `V-01` ve `V-02` doğrulaması sonrası:
     - Birincil OAuth: **Login Kit for Desktop** (`http://127.0.0.1:3000/api/auth/tiktok/callback`, PKCE `S256` + CSRF `state`).
     - Yedek OAuth: Manuel kod yapıştırma (**HTTPS tüneli açılmaz**).
     - **`FILE_UPLOAD` Akışı:** `video/init` (`source: "FILE_UPLOAD"`, `video_size`, `chunk_size`, `total_chunk_count`) → `PUT upload_url` ile doğrudan Mac diskinden chunked akış → `publish/status/fetch` polling.
     - **Unaudited App Kuralı (`V-02`):** `creator_info/query` yanıtındaki `privacy_level_options` okunur; unaudited app ise `direct` modda `SELF_ONLY` (veya `draft` inbox modu) otomatik seçilip kullanıcıya net bilgi verilir. `is_aigc: true` bayrağı korunur.
3. **Instagram Login (`graph.instagram.com`) Yeniden Yazımı (`packages/publishers/src/instagram.ts`):**
   - Eski `graph.facebook.com` çağrıları tamamen kaldırılır; **Instagram Login** (`api.instagram.com/oauth/authorize` → `graph.instagram.com`) akışı kurulur (Facebook Sayfası gerekmez, profesyonel Business/Creator hesap).
   - 60 günlük long-lived token değişimi ve bitişe < 7 gün kala serialized yenileme; token mümkün olan tüm çağrılarda `Authorization: Bearer` header'ında taşınır.
   - `V-03` spike sonucuna göre doğrudan/resumable Reels upload (birincil) veya `CARD-10` R2 `video_url` fallback (`upload_method: 'direct_resumable' | 'r2_fallback'`).
4. **Crash-Safe 4 Aşamalı Yayın (`init / upload / getStatus / commit`) & `final_video_stale` Engeli:**
   - `POST /publish` önce `projects.final_video_stale === 0` şartını denetler (Karar F: bayatsa **`422 DOMAIN_PRECONDITION`** ile reddedilir).
   - `SocialPublisherPort` 4 aşamalıdır (`init` → `upload` → `getStatus` → `commit`): `init()` döner dönmez `publications` satırı `status = 'processing'` ve `external_init_id` (`publish_id` / IG `container_id`) ile SQLite'a yazılır.
   - Retry/resume anında önce mevcut `external_init_id` için `getStatus()` sorgulanır; yalnızca gerçekten fail olduğu doğrulandıysa yeniden `init()` yapılır (çift paylaşım imkansız).
   - **IG `media_publish` commit adımı:** `getStatus()` container `FINISHED` için `ready_to_commit` dönerse `commit()` (`media_publish`) çağrılır ve dönen media id hemen `platform_post_id`'ye yazılır; container `PUBLISHED` ise yayın `published` sayılır ve `media_publish` **asla tekrar çağrılmaz** (çökme sonrası çift Reels imkansız). TikTok'ta `commit()` no-op'tur.
   - Her platform için ayrı `publications` satırı tutulur ve proje düzenlense dahi yayın geçmişi korunur.

### Out-of-Scope
- HTTPS tünel (`ngrok`/Cloudflare Tunnel).
- Analitik/izlenme çekme.

---

## 2. Test Planı (`node --test`)
1. `packages/publishers/test/oauth-and-publish.test.ts` (mock HTTP):
   - PKCE + CSRF `state` uyuşmazlığında `403` reddi.
   - Eşzamanlı 3 refresh isteğinin **tekil** HTTP refresh çağrısı yapması ve yeni `refresh_token`'ın atomik kaydedilmesi.
   - TikTok chunked `FILE_UPLOAD` (`Content-Range` hesabı + `is_aigc` + unaudited `SELF_ONLY` seçimi).
   - Instagram `graph.instagram.com` endpoint kullanımı (`graph.facebook.com` referansı 0!), `Authorization: Bearer` header ve kısmi platform retry testi.

---

## 3. Definition of Done (DoD)
- [ ] `V-01`, `V-02`, `V-03` doğrulanıp `VERIFY-LIST.md` güncellendi.
- [ ] TikTok Desktop OAuth + `FILE_UPLOAD` ve Instagram Login (`graph.instagram.com`) testleri yeşil.
- [ ] Token'lar yalnızca `oauth_tokens` tablosunda, single-flight refresh çalışıyor, `.env.local` veya loglara sızmıyor.
- [ ] `npm run typecheck && npm run test && npm run build` yeşil.
