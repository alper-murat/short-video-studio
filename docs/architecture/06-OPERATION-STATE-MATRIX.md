# 06 — Canonical State Machine, Staleness Rules, Operation Matrix & Sequences

**Status:** `ACCEPTED` (2026-12-04)  
**Önemli (`CARD-00a`):** `packages/core/src/workflow/state-machine.ts` içindeki `ALLOWED_TRANSITIONS` tablosu aşağıdaki **Bölüm 1 Kanonik Durum Geçiş Tablosu** ile birebir değiştirilmelidir.

---

## 1. Kanonik Proje Durum Geçiş Tablosu (`ALLOWED_TRANSITIONS`)

| Mevcut Durum | İzin Verilen Sonraki Durumlar | Tetikleyici / Kural |
| :--- | :--- | :--- |
| *(Yeni: `source_kind='story'`)* | `DRAFT` | `POST /api/projects` (`last_safe_state = 'DRAFT'`) |
| *(Yeni: `source_kind='clipper'`)* | `GATE_3_TIMELINE` | Faz 2 `POST /api/projects/from-clipper` (`last_safe_state = 'GATE_3_TIMELINE'`) |
| `DRAFT` | `SCRIPT_GENERATING`, `ERROR` | `POST /gate1` (`topic.length >= 3`) |
| `SCRIPT_GENERATING` | `GATE_1_SCRIPT`, `DRAFT`, `ERROR` | Başarı → `GATE_1_SCRIPT` (`last_safe_state` güncellenir); Cancel → `last_safe_state` (`DRAFT`) |
| `GATE_1_SCRIPT` | `SCRIPT_GENERATING`, `KEYFRAMES_AUDIO_GEN`, `ERROR` | Revize veya Durak 1 onayı (`≥ 1` sahne) |
| `KEYFRAMES_AUDIO_GEN` | `GATE_2_KEYFRAMES_AUDIO`, `GATE_1_SCRIPT`, `GATE_2_KEYFRAMES_AUDIO` *(cancel)*, `ERROR` | Başarı → `GATE_2_KEYFRAMES_AUDIO` (`last_safe_state` güncellenir); Runner cancel onayı → `last_safe_state` |
| `GATE_2_KEYFRAMES_AUDIO` | `KEYFRAMES_AUDIO_GEN`, `VIDEOS_GENERATING`, `GATE_1_SCRIPT`, `ERROR` | Geri dönüş (`GATE_1`), tekrar Gate 2 veya maliyet onaylı Durak 3 |
| `VIDEOS_GENERATING` | `GATE_3_TIMELINE`, `GATE_2_KEYFRAMES_AUDIO` *(cancel)*, `GATE_3_TIMELINE` *(cancel)*, `ERROR` | Başarı → `GATE_3_TIMELINE` (`last_safe_state` güncellenir); Runner cancel onayı → `last_safe_state` |
| `GATE_3_TIMELINE` | `VIDEOS_GENERATING`, `RENDERING`, `GATE_2_KEYFRAMES_AUDIO`, `ERROR` | Geri dönüş (`GATE_2`), eksik videoları üretme veya Final Render |
| `RENDERING` | `READY`, `GATE_3_TIMELINE` *(cancel)*, `READY` *(cancel)*, `PUBLISHED` *(cancel)*, `ERROR` | Başarı → `READY` (`last_safe_state = 'READY'`, `final_video_stale = 0` — girdi tazeliği `POST /render` önkoşuluyla garanti); Runner cancel onayı → `last_safe_state` |
| `READY` | `RENDERING`, `PUBLISHING`, `GATE_3_TIMELINE`, `ERROR` | Yayınla (`final_video_stale = 0` şartı), yeniden render, veya **Karar F içerik düzenlemesi → `GATE_3_TIMELINE` (`final_video_stale = 1`)** |
| `PUBLISHING` | `PUBLISHED`, `READY`, `ERROR` | En az 1 platform başarılı → `PUBLISHED` (`last_safe_state = 'PUBLISHED'`); cancel/kısmi hata → `last_safe_state` |
| `PUBLISHED` | `PUBLISHING`, `RENDERING`, `GATE_3_TIMELINE` | Ek platform yayını (`final_video_stale = 0`), yeniden render, veya **Karar F içerik düzenlemesi → `GATE_3_TIMELINE` (`final_video_stale = 1`, yayın geçmişi korunur)** |
| `ERROR` | **Yalnızca `project.last_safe_state`** (veya `DRAFT`) | `POST /error/recover` — hiçbir çalışma durumuna doğrudan atlanamaz |

---

## 2. Staleness (Bayatlama) & Geçersizleştirme Kuralları (Karar F Dahil)

### Bağımlılık Zincirleri
1. **Ses Zinciri:** `narration` (sahne anlatıcı metni / sırası / ekle-sil) → `audio` (`projects.audio_stale = 1`) → `timeline` → `render` (`projects.final_video_stale = 1`)
2. **Görsel Zinciri:** `character` / `styleBible` / `image_prompt` → `keyframe` (`scenes.keyframe_stale = 1`) → `video` (`scenes.video_stale = 1`) → `render` (`projects.final_video_stale = 1`)
3. **Zaman Çizelgesi / Altyazı Zinciri:** `video_motion_prompt` → `video_stale = 1` → `final_video_stale = 1`; `caption_edits` / `caption_style` / `music` / `transition_in` → yalnızca `final_video_stale = 1`.

### Zorunlu Davranışlar
* **Düzenlemeler Asla Kilitlenmez (Karar F):** `READY` veya `PUBLISHED` durumundaki bir projede herhangi bir içerik düzenlemesi (narration, image prompt, character, sahne ekle/sil/sırala, altyazı/müzik/geçiş) yapıldığında:
  1. Proje tek transaction'da otomatik **`GATE_3_TIMELINE`** (`last_safe_state = 'GATE_3_TIMELINE'`) durumuna döner.
  2. `projects.final_video_stale = 1` işaretlenir; mevcut `final_video_path` geçmiş/önizleme için korunur ancak **yeniden render alınana kadar `POST /publish` `422 DOMAIN_PRECONDITION` ile engellenir**.
  3. Mevcut `publications` yayın geçmişi olduğu gibi korunur.
* **Bayatlama Varlıkları Silmez:** Bir düzenleme bağımlı keyframe/video/ses dosyalarını diskten silmez; `*_stale = 1` bayrağıyla kullanıcıya görsel uyarı verir.
* **Bayat Girdi Aşağı Akışı Engeller (Önkoşullar):** `POST /gate3` herhangi bir `ai_video` sahnesinde `keyframe_stale = 1` veya eksik keyframe varken `422 DOMAIN_PRECONDITION` döner ve yalnızca videosu eksik veya `video_stale = 1` olan `ai_video` sahnelerini üretir. `POST /render` `audio_stale = 1` iken, herhangi bir sahnenin videosu eksikken veya herhangi bir `ai_video` sahnesinde `keyframe_stale = 1` / `video_stale = 1` varken `422 DOMAIN_PRECONDITION` döner. Böylece `final_video_stale = 0` yalnızca taze girdilerden üretilmiş bir render için yazılır. Ücretli yeniden üretim asla otomatik tetiklenmez; kullanıcı ilgili durak/sahne aksiyonunu onaylar.
* **"Sadece Sesi Yenile" (`project_audio`) Kuralı:** Ses yeniden üretildiğinde her sahnenin klip–sahne süre fit planı (Karar B) yeniden hesaplanır ve `playbackRate >= 0.8` + `freezeTailSec <= 0.5` limitlerini aşan sahnelere `scenes.clip_fit_warning` yazılır. **Asla otomatik ücretli video yeniden üretimi başlatılmaz!**

---

## 3. İş Kilitleme & Operation × State × Job Matrisi

### Kilitleme Kuralları (SQL Partial Unique İndekslerle Zorlanır)
* **Aktif Durumlar:** `status IN ('queued', 'running', 'cancelling')`.
* **Herhangi bir scope'ta aktif bir iş (`project` veya `scene`) varken:**
  - Yeni bir `scope = 'project'` işi başlatılamaz (`409`).
  - `DELETE /api/projects/[id]` yapılamaz (`409`).
  - `POST /api/storage/cache-cleanup` yapılamaz (`409`).
* **Aktif bir `scope = 'project'` işi varken:**
  - Hiçbir `scope = 'scene'` işi başlatılamaz (`409`).
  - Proje çalışma durumundaysa (veya `project_audio` aktifse) ilgili sahne/karakter/metin düzenlemeleri **`409`** döner.
* **Aktif bir `scope = 'scene'` işi varken:**
  - Yalnızca **o sahne** üzerinde düzenleme, silme ve yeni iş başlatma **`409`** döner; başka sahneler bağımsız düzenlenebilir veya ayrı sahne işi açabilir.
* **`project_audio` Özel Kuralı:** Proje genelini etkilediği için **`scope = 'project'`** olarak çalışır, **proje durumunu değiştirmez** (proje bulunduğu durakta kalır), ancak aktif olduğu sürece tüm diğer proje ve sahne işlerini bloklar.

| İşlem (API / Aksiyon) | İzin Verilen Proje Durumları | Durum Değişimi / Yanıt | Job Tipi & Scope |
| :--- | :--- | :--- | :--- |
| `POST /gate1` | `DRAFT`, `GATE_1_SCRIPT` | CAS → `SCRIPT_GENERATING` → `GATE_1_SCRIPT` (`200`) | Senkron HTTP |
| `POST /error/recover` | `ERROR` | CAS → `last_safe_state` (`200`) | Yok |
| İçerik Düzenle (Sahne / Karakter / Stil / Kanca / Altyazı) | Tüm güvenli duraklar + `ERROR` *(çalışma durumu veya aktif çakışan iş varsa **`409`**)* | `READY/PUBLISHED` ise → **`GATE_3_TIMELINE`** + `final_video_stale=1`; diğerlerinde durum sabit + ilgili `*_stale=1` | Yok |
| `POST /gate2` | `GATE_1_SCRIPT`, `GATE_2_KEYFRAMES_AUDIO` | Tek Tx: CAS → `KEYFRAMES_AUDIO_GEN` + Job (`202`); iş eksik veya `keyframe_stale = 1` keyframe'leri ve eksik/`audio_stale = 1` sesi üretir (taze varlıklar cache hit, `$0`) | `gate2_assets` (`project`) |
| `POST /audio/regenerate` ("Sadece Sesi Yenile") | `GATE_2_KEYFRAMES_AUDIO`, `GATE_3_TIMELINE`, `READY`, `PUBLISHED` | Durum değişmez (`READY/PUBLISHED` ise Karar F → `GATE_3_TIMELINE` + `final_video_stale=1`); Tek Tx Job (`202`) | `project_audio` (**`project`**) |
| Tek Sahne AI Önerisi (`ai_propose_scene`) | `GATE_1_SCRIPT`, `GATE_2_KEYFRAMES_AUDIO` | Durum sabit (`202`); aktif proje işi veya aynı sahne işi varsa `409` | `scene_ai_propose` (`scene`) |
| Tek Sahne "Görseli Yenile" (`regenerate_keyframe`) | `GATE_2_KEYFRAMES_AUDIO`, `GATE_3_TIMELINE`, `READY`, `PUBLISHED` | `202` (`READY/PUBLISHED` → `GATE_3_TIMELINE` + stale); çakışmada `409` | `scene_keyframe` (`scene`) |
| `POST /gate3` | `GATE_2_KEYFRAMES_AUDIO`, `GATE_3_TIMELINE` (**hiçbir `ai_video` sahnesinde `keyframe_stale = 1` / eksik keyframe yok**, yoksa `422`) | Tek Tx: CAS → `VIDEOS_GENERATING` + Job (`202`); yalnızca videosu eksik veya `video_stale = 1` olan `ai_video` sahneleri üretilir | `gate3_videos` (`project`) |
| Tek Sahne Video Yenile / Model Değiştir | `GATE_3_TIMELINE`, `READY`, `PUBLISHED` | `202` (`READY/PUBLISHED` → `GATE_3_TIMELINE` + stale); çakışmada `409` | `scene_video` (`scene`) |
| `POST /render` | `GATE_3_TIMELINE`, `READY`, `PUBLISHED` (**`audio_stale = 0`, tüm sahnelerde video mevcut, `ai_video` sahnelerinde `keyframe_stale = 0` + `video_stale = 0` zorunlu**, yoksa `422`) | Tek Tx: CAS → `RENDERING` + Job (`202`) | `final_render` (`project`, limit `1`) |
| `POST /publish` | `READY`, `PUBLISHED` (**`final_video_stale = 0` zorunlu**, yoksa `422`) | Tek Tx: CAS → `PUBLISHING` + Job (`202`) | `publish_social` (`project`) |
| `POST /api/jobs/[jobId]/cancel` | Çalışan/kuyruktaki iş | `queued` → `cancelled` (`200`); `running` → **`cancelling`** (`202`), runner durunca `cancelled` + `last_safe_state` | Aktif Job |
| `DELETE /api/projects/[id]` | Çalışma durumu **yok** ve **hiçbir aktif iş yok** (aksi halde `409`) | DB `CASCADE` + `data/projects/{id}` silme (`200`) | Yok |

---

## 4. Kritik Sequence Diyagramları

### 4.1. Gate 3 Kısmi Hata, Crash-Safe External ID & Tekrar Deneme

```mermaid
sequenceDiagram
    actor User
    participant API as POST /gate3
    participant DB as SQLite (WAL)
    participant Runner as JobRunner (bootId)
    participant Fal as fal.ai Queue

    User->>API: Maliyet diyaloğunu onayla
    API->>DB: BEGIN IMMEDIATE: aktif job yok kontrolü + CAS -> VIDEOS_GENERATING + INSERT job(queued) + cost_ledger(estimate)
    API-->>User: 202 Accepted { jobId }

    Runner->>DB: Claim job (status=running, lease_owner=bootId)
    loop Her AI sahne (concurrency=2)
        Runner->>DB: Assert lease_owner=bootId & status=running
        alt scene.pending_external_request_id VARSA (resume/retry)
            Runner->>Fal: getVideoStatus(pending_external_request_id)
            Note over Runner,Fal: Tamamlandıysa sonucu indir (tekrar submit YOK);<br/>yalnızca gerçekten FAILED ise yeniden submit et
        else Yeni üretim
            Runner->>Fal: submitVideo() -> requestId
            Runner->>DB: HEMEN kaydet: scene.pending_external_request_id + cost_ledger(submitted)
            Runner->>Fal: Poll getVideoStatus(requestId) (max 3 retry)
        end
        alt Sahne 1..6 Başarılı
            Runner->>DB: Atomik write data/assets/scene_video/{contentSha}.mp4 + video_stale=0 + pending temizle + cost_ledger(actual)
        else Sahne 7..8 Fail
            Runner->>DB: scene=error (redacted) + cost_ledger(actual/reconciled)
        end
    end
    Runner->>DB: job=failed, project=ERROR (last_safe_state=GATE_2_KEYFRAMES_AUDIO)
```

### 4.2. Sunucu Çökmesi (Crash) → `interrupted` → Kullanıcı Onaylı Devam

```mermaid
sequenceDiagram
    participant Boot1 as Sunucu (bootId = A)
    participant DB as SQLite (WAL)
    participant Boot2 as Yeni Sunucu (bootId = B)
    actor User

    Boot1->>DB: job_proj running (lease_owner=A), Sahne 5 pending_external_request_id='req_55'
    Note over Boot1: Ani çökme / Ctrl+C / OOM
    Boot2->>Boot2: instrumentation.ts -> bootId = B
    Boot2->>DB: BEGIN IMMEDIATE: queued (created_boot_id != B) ve running (lease_owner != B) -> 'interrupted'; cancelling (lease_owner != B) -> 'cancelled'
    Boot2->>DB: interrupted proje işi -> project ERROR (last_safe_state korunur); interrupted sahne işi -> YALNIZCA scene error; cancelled proje işi -> project last_safe_state
    Note over Boot2: ASLA otomatik başlatmaz ($0 harcama)
    User->>Boot2: "Kaldığı Yerden Devam Et" onayı verir
    Note over Boot2,DB: Sahne 5 için önce 'req_55' durumu sorgulanır -> fal'da bitmişse indirilip çift ödeme önlenir
```

### 4.3. Yayınlama (`init / upload / getStatus / commit`) & Kısmi Hata Tekrarı

```mermaid
sequenceDiagram
    actor User
    participant API as POST /publish
    participant DB as SQLite
    participant Runner as JobRunner
    participant TT as TikTok FILE_UPLOAD
    participant IG as Instagram (graph.instagram.com)

    User->>API: TikTok + Instagram Yayınla (final_video_stale == 0)
    API->>DB: Tek Tx: CAS READY -> PUBLISHING + INSERT job(queued)
    API-->>User: 202 Accepted { jobId }
    Runner->>DB: Single-flight OAuth token refresh (oauth_tokens)

    Runner->>TT: init() -> publish_id
    Runner->>DB: HEMEN INSERT publications(tiktok, status='processing', external_init_id=publish_id)
    Runner->>TT: upload() (chunked FILE_UPLOAD) -> getStatus() -> sent_to_inbox/published
    Runner->>DB: UPDATE publications(tiktok, status='published')

    Runner->>IG: init() -> container_id (direct veya fallback R2)
    Runner->>DB: HEMEN INSERT publications(instagram, status='processing', external_init_id=container_id)
    Runner->>IG: upload() -> getStatus() FINISHED -> commit() (media_publish) -> Timeout / Fail
    Note over Runner,IG: Retry'da önce getStatus(container_id): PUBLISHED ise media_publish tekrar çağrılmaz (çift Reels yok)
    Runner->>DB: UPDATE publications(instagram, status='failed')
    Runner->>DB: project=PUBLISHED/READY, job=failed

    User->>API: Yalnızca Instagram için "Tekrar Dene"
    Note over Runner,IG: Önce mevcut external_init_id için IG getStatus() sorgulanır;<br/>gerçekten fail değilse ikinci kez yayınlanmaz!
```
