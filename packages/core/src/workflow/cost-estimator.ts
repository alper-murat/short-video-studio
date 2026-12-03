import type { ImageModelId, VideoModelId } from "../schemas/storyboard.ts";
import type { VisualSourceType } from "../schemas/timeline.ts";

/**
 * 2026 güncel yaklaşık birim maliyet tablosu (USD).
 * Kullanıcıya Durak 2 -> Durak 3 geçişinde şeffaf maliyet onayı göstermek için kullanılır.
 */
export const UNIT_COSTS_USD = {
  llmStoryboard: 0.025,
  image: {
    flux_pro: 0.045,
    flux_kontext: 0.05,
    flux_schnell: 0.008,
  } satisfies Record<ImageModelId, number>,
  videoPer5Sec: {
    kling_3: 0.45,
    veo_3_1: 0.75,
    seedance_2_5: 0.28,
  } satisfies Record<VideoModelId, number>,
  ttsPer1kChars: 0.18,
  sfxPerClip: 0.02,
  whisperxPerMin: 0.015,
} as const;

export interface SceneCostInput {
  sourceType: VisualSourceType;
  videoModel: VideoModelId;
  targetDurationSec: number;
  hasCachedVideo?: boolean;
}

export interface VideoStageCostEstimate {
  totalUsd: number;
  billableSceneCount: number;
  cachedOrNonAiCount: number;
  breakdown: Array<{
    model: VideoModelId | "non_ai_or_cached";
    count: number;
    subtotalUsd: number;
  }>;
}

export function estimateImageStageCost(params: {
  sceneCount: number;
  characterCount: number;
  imageModel: ImageModelId;
  totalNarrationChars: number;
}): number {
  const imageUnit = UNIT_COSTS_USD.image[params.imageModel];
  const imagesTotal = (params.sceneCount + params.characterCount) * imageUnit;
  const ttsTotal = (params.totalNarrationChars / 1000) * UNIT_COSTS_USD.ttsPer1kChars;
  return Number((imagesTotal + ttsTotal + UNIT_COSTS_USD.whisperxPerMin).toFixed(4));
}

export function estimateVideoStageCost(scenes: SceneCostInput[]): VideoStageCostEstimate {
  const byModel = new Map<VideoModelId | "non_ai_or_cached", { count: number; subtotalUsd: number }>();
  let totalUsd = 0;
  let billableSceneCount = 0;
  let cachedOrNonAiCount = 0;

  for (const scene of scenes) {
    if (scene.sourceType !== "ai_video" || scene.hasCachedVideo) {
      cachedOrNonAiCount += 1;
      const cur = byModel.get("non_ai_or_cached") ?? { count: 0, subtotalUsd: 0 };
      cur.count += 1;
      byModel.set("non_ai_or_cached", cur);
      continue;
    }

    billableSceneCount += 1;
    const blocks = scene.targetDurationSec > 5.5 ? 2 : 1;
    const cost = UNIT_COSTS_USD.videoPer5Sec[scene.videoModel] * blocks;
    totalUsd += cost;
    const cur = byModel.get(scene.videoModel) ?? { count: 0, subtotalUsd: 0 };
    cur.count += 1;
    cur.subtotalUsd = Number((cur.subtotalUsd + cost).toFixed(4));
    byModel.set(scene.videoModel, cur);
  }

  return {
    totalUsd: Number(totalUsd.toFixed(3)),
    billableSceneCount,
    cachedOrNonAiCount,
    breakdown: Array.from(byModel.entries()).map(([model, info]) => ({
      model,
      count: info.count,
      subtotalUsd: info.subtotalUsd,
    })),
  };
}
