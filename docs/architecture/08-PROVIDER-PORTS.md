# 08 — Provider Port Interfaces (Hexagonal Contracts)

**Status:** `ACCEPTED` (2026-12-04)  
Tüm dış sağlayıcılar (`packages/providers`, `packages/publishers`) aşağıdaki ortak port sözleşmelerini uygular. Crash-safe dış yan etki kuralı gereği tüm asenkron/ücretli dış çağrılar **submit/init** ile **status/result** aşamalarına ayrılır; dış ID (`fal request_id`, TikTok `publish_id`, IG `container_id`) alındığı **anda** SQLite'a kaydedilir.

---

## 1. Ortak Yürütme Bağlamı (`ProviderCallContext`)

```ts
export interface ProviderCallContext {
  /** İstek bazlı deterministik anahtar (destekleyen API'lerde header/metadata olarak geçer) */
  idempotencyKey: string;
  /** Job iptali (cancel) veya timeout durumunda HTTP/kuyruk çağrısını durdurur */
  signal: AbortSignal;
  /** Anahtar yoksa veya test çalıştırılıyorsa sıfır maliyetli demo çıktı üret */
  demoMode?: boolean;
  /** Sağlayıcı çağrısı başına otomatik retry tavanı (05-COST-LEDGER.md: en fazla 3) */
  maxRetries?: number;
}

export interface ProviderCostResult {
  amountUsd: number;
  units: Record<string, number | string>;
  demoMode: boolean;
}

export interface ExternalSubmissionHandle {
  provider: string;
  endpoint: string;
  requestId: string;
  statusUrl?: string;
  responseUrl?: string;
}
```

---

## 2. Çekirdek Port Arayüzleri

### 2.1. `LlmStoryboardPort`
```ts
export interface LlmStoryboardPort {
  readonly providerId: "gemini" | "claude";
  estimateCost(input: { approxInputChars: number; targetScenes: number }): number;
  generateStoryboard(
    input: GenerateStoryboardInput,
    ctx: ProviderCallContext
  ): Promise<{ storyboard: StoryboardSpec; cost: ProviderCostResult }>;
  proposeSingleScene(
    input: RegenerateSingleSceneInput,
    ctx: ProviderCallContext
  ): Promise<{ scene: StoryboardScene; cost: ProviderCostResult }>;
}
```

### 2.2. `ImageGenerationPort` (Crash-Safe Submit / Poll / Cancel)
```ts
export interface ImageGenerationPort {
  readonly providerId: "fal";
  estimateCost(input: { model: ImageModelId; count: number }): number;
  /** 1. Submit — dönen requestId HEMEN SQLite'a ve cost_ledger('submitted') içine yazılır */
  submitKeyframe(
    input: {
      model: ImageModelId;
      prompt: string;
      negativePrompt?: string;
      referenceImagePath?: string | null;
      width: number;
      height: number;
    },
    ctx: ProviderCallContext
  ): Promise<ExternalSubmissionHandle>;
  /** 2. Status / Result — retry veya resume'da önce bu çağrılır; gerçekten fail olmadıysa re-submit YOK */
  getKeyframeStatus(
    handle: ExternalSubmissionHandle,
    ctx: Pick<ProviderCallContext, "signal">
  ): Promise<
    | { status: "in_queue" | "in_progress" }
    | { status: "completed"; bytes: Buffer; ext: "png" | "jpg" | "webp"; cost: ProviderCostResult }
    | { status: "failed"; error: string; billedUsd?: number }
  >;
  cancelRequest(handle: ExternalSubmissionHandle): Promise<void>;
}
```

### 2.3. `VideoGenerationPort` (Crash-Safe Submit / Poll / Cancel)
```ts
export interface VideoGenerationPort {
  readonly providerId: "fal";
  /** Her modelin desteklediği klip uzunluklarını döner (Karar B önleme hesabı) */
  getSupportedDurationsSec(model: VideoModelId): readonly number[];
  estimateCost(input: { model: VideoModelId; requestedClipSec: number }): number;
  /** 1. Submit — dönen requestId HEMEN SQLite'a + cost_ledger('submitted') içine yazılır */
  submitVideo(
    input: {
      model: VideoModelId;
      keyframeLocalPath: string;
      motionPrompt: string;
      ambientSfxPrompt: string;
      requestedClipSec: number;
    },
    ctx: ProviderCallContext
  ): Promise<ExternalSubmissionHandle>;
  /** 2. Status / Result — resume/retry sırasında önce mevcut requestId sorgulanır */
  getVideoStatus(
    handle: ExternalSubmissionHandle,
    ctx: Pick<ProviderCallContext, "signal">
  ): Promise<
    | { status: "in_queue" | "in_progress" }
    | {
        status: "completed";
        bytes: Buffer;
        ext: "mp4";
        hasNativeSfx: boolean;
        actualDurationSec: number;
        cost: ProviderCostResult;
      }
    | { status: "failed"; error: string; billedUsd?: number }
  >;
  cancelRequest(handle: ExternalSubmissionHandle): Promise<void>;
}
```

### 2.4. `TtsNarrationPort`
```ts
export interface TtsNarrationPort {
  readonly providerId: "elevenlabs";
  estimateCost(input: { charCount: number }): number;
  /** CARD-05: Encoder padding kaymasını önlemek için PCM çıktı + kelime zaman damgaları */
  generateNarrationPcm(
    input: {
      text: string;
      voiceId: string;
      language: string;
      speed?: number;
      voiceSettings?: Record<string, unknown>;
      emphasisWords: string[];
    },
    ctx: ProviderCallContext
  ): Promise<{
    pcmBuffer: Buffer;
    sampleRate: number;
    words: WordTimestamp[];
    cost: ProviderCostResult;
  }>;
  listVoices(ctx: Pick<ProviderCallContext, "signal">): Promise<VoiceInfo[]>;
}
```

### 2.5. `ObjectStoragePort` (Opsiyonel IG Fallback) & Crash-Safe `SocialPublisherPort` (`init / upload / getStatus / commit`)
```ts
export interface ObjectStoragePort {
  readonly providerId: "r2";
  uploadStream(
    input: { localPath: string; objectKey: string; contentType: string },
    ctx: ProviderCallContext
  ): Promise<{ key: string; publicUrl: string }>;
  verifyPublicUrl(publicUrl: string, signal: AbortSignal): Promise<void>;
  deleteObject(key: string, signal: AbortSignal): Promise<void>;
}

export interface PublishInitHandle {
  platform: "tiktok" | "instagram";
  /** TikTok publish_id veya IG container creation_id — init anında publications satırına yazılır */
  externalInitId: string;
  uploadMethod: "file_upload" | "direct_resumable" | "r2_fallback";
  uploadUrl?: string;
  chunkSizeBytes?: number;
  raw: Record<string, unknown>;
}

/**
 * Crash-Safe 4 Aşamalı Yayın Portu:
 * 1. init()      -> publications satırı status='processing' + external_init_id ile HEMEN yazılır.
 * 2. upload()    -> TikTok chunked FILE_UPLOAD veya IG direct upload (r2_fallback ise no-op).
 * 3. getStatus() -> Retry/resume anında ÖNCE bu çağrılır; gerçekten fail olmadıysa tekrar init/upload/commit YOK!
 *    IG container status_code: IN_PROGRESS -> 'processing', FINISHED -> 'ready_to_commit',
 *    PUBLISHED -> 'published' (media_publish zaten yapılmış; ASLA tekrar çağrılmaz), ERROR/EXPIRED -> 'failed'.
 *    TikTok: PUBLISH_COMPLETE -> 'published', SEND_TO_USER_INBOX -> 'sent_to_inbox', FAILED -> 'failed'.
 * 4. commit()    -> Yalnızca getStatus() 'ready_to_commit' döndürdüğünde çağrılır.
 *    IG: POST /{ig-user-id}/media_publish (creation_id = externalInitId); dönen media id HEMEN platform_post_id'ye yazılır.
 *    TikTok: no-op (yayın upload tamamlanınca platform tarafında başlar; getStatus 'ready_to_commit' döndürmez).
 *    commit() sırasında çökme/timeout olursa retry'da önce getStatus(): PUBLISHED ise çift Reels oluşmaz.
 */
export interface SocialPublisherPort {
  readonly platform: "tiktok" | "instagram";
  init(
    input: {
      localVideoPath: string;
      videoSizeBytes: number;
      localCoverPath?: string | null;
      fallbackVideoUrl?: string | null;
      fallbackCoverUrl?: string | null;
      caption: string;
      hashtags: string[];
      isAiGenerated: boolean;
      mode: "draft" | "direct";
    },
    ctx: ProviderCallContext
  ): Promise<PublishInitHandle>;
  upload(
    handle: PublishInitHandle,
    input: { localVideoPath: string },
    ctx: ProviderCallContext
  ): Promise<void>;
  getStatus(
    handle: Pick<PublishInitHandle, "platform" | "externalInitId">,
    ctx: Pick<ProviderCallContext, "signal">
  ): Promise<
    | { status: "processing" }
    | { status: "ready_to_commit" }
    /** platformPostId: media_publish yanıtı kaydedilemeden çökme olduysa IG'de null olabilir; yayın yine 'published' sayılır */
    | { status: "sent_to_inbox" | "published"; platformPostId: string | null; raw: Record<string, unknown> }
    | { status: "failed"; error: string; raw?: Record<string, unknown> }
  >;
  commit(
    handle: Pick<PublishInitHandle, "platform" | "externalInitId">,
    ctx: ProviderCallContext
  ): Promise<{ platformPostId: string; raw: Record<string, unknown> }>;
}
```
