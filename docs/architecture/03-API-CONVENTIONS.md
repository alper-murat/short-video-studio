# 03 — API Conventions (1-Page Spec)

**Status:** `ACCEPTED` (2026-12-04)  
Uç bazlı Request/Response Zod şemaları tek doğruluk kaynağı olarak **`packages/core/src/contracts/`** altında yaşar; bu doküman tüm `/api/*` uçlarının ortak HTTP zarfını ve durum kodu sözleşmesini kilitler.

---

## 1. Tek Tip Hata Zarfı (Error Envelope)

```json
{
  "error": {
    "code": "STATE_CONFLICT",
    "message": "Bu sahne üzerinde aktif bir iş çalışıyor; bitmeden düzenlenemez.",
    "retryable": false,
    "details": {
      "currentState": "GATE_2_KEYFRAMES_AUDIO",
      "activeJobId": "job_9f1a2b3c4d5e"
    }
  }
}
```

| HTTP | `error.code` | Kullanım | `retryable` |
| :---: | :--- | :--- | :---: |
| `400` | `VALIDATION_ERROR` | Zod şema hatası, izin listesi dışı env anahtarı, geçersiz dosya uzantısı | `false` |
| `403` | `SECURITY_REJECTED` | `Host` allowlist dışı (DNS rebinding), `Origin`/`Sec-Fetch-Site` CSRF reddi, OAuth `state` uyuşmazlığı | `false` |
| `404` | `NOT_FOUND` | Proje, sahne, job veya `/api/media` medya dosyası bulunamadı / yasaklı yol | `false` |
| `409` | `STATE_CONFLICT` | CAS durum çakışması, aktif iş (`queued/running/cancelling`) varken yeni iş / edit / proje silme / orphan temizliği | `false` |
| `413` | `PAYLOAD_TOO_LARGE` | Yüklenen video (> 200 MB) veya müzik (> 25 MB) limit aşımı | `false` |
| `422` | `DOMAIN_PRECONDITION` | İş kuralı önkoşulu eksik (ör. `final_video_stale = 1` iken yayınlama denemesi, bayat ses/keyframe/video ile render, bayat keyframe ile Gate 3, sahnesiz Gate 2) | `false` |
| `429` | `PROVIDER_RATE_LIMIT` | Dış API kota/hız sınırı (max 3 otomatik retry sonrası) | `true` |
| `502` | `PROVIDER_ERROR` | Dış API 5xx / ağ hatası (`redactSecrets` uygulanmış mesaj) | `true` |
| `500` | `INTERNAL_ERROR` | Beklenmeyen sunucu hatası (stack trace / secret dönmez) | `false` |

---

## 2. Asenkron İş (Job), Polling & İptal Sözleşmesi

* **İş Başlatma (`202 Accepted`):** POST handler içinde **tek `BEGIN IMMEDIATE` transaction** ile CAS (gerekiyorsa) + `INSERT INTO jobs` yapılır; aktif proje/sahne/idempotency çakışması `409 STATE_CONFLICT` döner.
  ```json
  {
    "job": {
      "id": "job_a1b2c3d4e5f6",
      "projectId": "proj_01",
      "sceneId": null,
      "scope": "project",
      "jobType": "gate3_videos",
      "status": "queued",
      "progressPct": 0,
      "message": "Kuyruğa alındı",
      "createdAt": "2026-12-04T13:00:00.000Z"
    }
  }
  ```
* **Polling (`GET /api/jobs/[jobId]`):** `queued | running | cancelling` süresince 1.5–2 sn aralıkla poll edilir; terminal durumlarda (`succeeded | failed | interrupted | cancelled`) durur ve `GET /api/projects/[id]` tazelenir.
* **İptal (`POST /api/jobs/[jobId]/cancel`) — Cancel Race Korumalı:**
  - `queued` iş → tek transaction'da doğrudan `cancelled` + proje `last_safe_state` (`200 OK`).
  - `running` iş → `status = 'cancelling'` olarak işaretlenir (`202 Accepted`), `AbortSignal` + harici `fal.ai` iptali tetiklenir. İş **aktif slotunu** (`idx_jobs_active_*` ve concurrency limiti) runner tam duruşu onaylayana kadar tutar; runner durduğunda tek transaction'da `cancelled` + proje `last_safe_state` yapılır.
  - `cancelling` iş → idempotent `202 Accepted`; terminal iş → `409 STATE_CONFLICT`.
* **Güvenlik Başlıkları:** Gövdeli non-upload mutating rotalarda `application/json` zorunludur (gövdesiz POST'larda CSRF `Host` + `Origin` + `Sec-Fetch-Site` ile sağlanır). Upload rotaları yalnızca `multipart/form-data` kabul eder.
