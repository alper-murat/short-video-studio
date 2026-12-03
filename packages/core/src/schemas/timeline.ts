import { z } from "zod";

export const WordTimestampSchema = z.object({
  text: z.string(),
  startSec: z.number().nonnegative(),
  endSec: z.number().nonnegative(),
  emphasis: z.boolean().optional().default(false),
});

export type WordTimestamp = z.infer<typeof WordTimestampSchema>;

export const VisualSourceTypeSchema = z.enum([
  "ai_video",
  "stock_video",
  "user_clip",
  "image_motion",
]);

export type VisualSourceType = z.infer<typeof VisualSourceTypeSchema>;

export const TransitionTypeSchema = z.enum([
  "cut",
  "crossfade",
  "zoom_in",
  "whip_pan",
]);

export type TransitionType = z.infer<typeof TransitionTypeSchema>;

export const VisualSegmentSchema = z.object({
  sceneId: z.string(),
  orderIndex: z.number().int().nonnegative(),
  sourceType: VisualSourceTypeSchema,
  src: z.string(),
  fallbackImageSrc: z.string().optional(),
  startSec: z.number().nonnegative(),
  endSec: z.number().positive(),
  transitionIn: TransitionTypeSchema.default("cut"),
  hasNativeSfx: z.boolean().default(true),
  sfxGainDb: z.number().min(-40).max(0).default(-18),
  cameraMotion: z.enum(["none", "ken_burns_in", "ken_burns_out", "pan_left", "pan_right"]).default("none"),
});

export type VisualSegment = z.infer<typeof VisualSegmentSchema>;

export const SfxEventSchema = z.object({
  id: z.string(),
  src: z.string(),
  startSec: z.number().nonnegative(),
  gainDb: z.number().min(-40).max(0).default(-16),
  label: z.string().optional(),
});

export type SfxEvent = z.infer<typeof SfxEventSchema>;

export const CaptionStylePresetSchema = z.enum([
  "hormozi_tr_gold",
  "cinematic_tr_white",
  "neon_tr_cyan",
  "minimal_tr_clean",
]);

export type CaptionStylePreset = z.infer<typeof CaptionStylePresetSchema>;

export const SafeZoneSchema = z.object({
  topPct: z.number().min(0).max(40).default(14),
  bottomPct: z.number().min(0).max(50).default(38),
  leftPct: z.number().min(0).max(25).default(6),
  rightPct: z.number().min(0).max(25).default(14),
});

export type SafeZone = z.infer<typeof SafeZoneSchema>;

/**
 * Ortak TimelineSpec Sözleşmesi (Faz 1 Hikayeleştirme + Faz 2 Uzun Video Klip Kesme)
 * Hem Remotion Player/Renderer hem de FFmpeg 3-katmanlı ses miksajı bu şemayı tüketir.
 */
export const TimelineSpecSchema = z.object({
  version: z.literal("1.0").default("1.0"),
  projectId: z.string(),
  meta: z.object({
    title: z.string(),
    aspectRatio: z.literal("9:16").default("9:16"),
    width: z.number().int().default(1080),
    height: z.number().int().default(1920),
    fps: z.number().int().default(30),
    durationSec: z.number().positive(),
    language: z.string().default("tr"),
    isAiGenerated: z.boolean().default(true),
  }),
  tracks: z.object({
    visuals: z.array(VisualSegmentSchema),
    narration: z.object({
      src: z.string(),
      words: z.array(WordTimestampSchema),
    }),
    sfx: z.array(SfxEventSchema).default([]),
    music: z
      .object({
        src: z.string(),
        title: z.string().optional(),
        baseGainDb: z.number().min(-40).max(0).default(-22),
        duckingEnabled: z.boolean().default(true),
      })
      .nullable()
      .default(null),
    captions: z.object({
      enabled: z.boolean().default(true),
      stylePreset: CaptionStylePresetSchema.default("hormozi_tr_gold"),
      maxWordsPerLine: z.number().int().min(1).max(6).default(3),
      safeZone: SafeZoneSchema.default({
        topPct: 14,
        bottomPct: 38,
        leftPct: 6,
        rightPct: 14,
      }),
    }),
  }),
});

export type TimelineSpec = z.infer<typeof TimelineSpecSchema>;
