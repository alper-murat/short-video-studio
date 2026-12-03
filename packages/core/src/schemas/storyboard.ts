import { z } from "zod";
import { CaptionStylePresetSchema, TransitionTypeSchema, VisualSourceTypeSchema } from "./timeline.ts";

export const VideoModelIdSchema = z.enum([
  "kling_3",
  "veo_3_1",
  "seedance_2_5",
]);

export type VideoModelId = z.infer<typeof VideoModelIdSchema>;

export const ImageModelIdSchema = z.enum([
  "flux_pro",
  "flux_kontext",
  "flux_schnell",
]);

export type ImageModelId = z.infer<typeof ImageModelIdSchema>;

export const LlmProviderIdSchema = z.enum(["gemini", "claude"]);
export type LlmProviderId = z.infer<typeof LlmProviderIdSchema>;

export const ProjectStateSchema = z.enum([
  "DRAFT",
  "SCRIPT_GENERATING",
  "GATE_1_SCRIPT",
  "KEYFRAMES_AUDIO_GEN",
  "GATE_2_KEYFRAMES_AUDIO",
  "VIDEOS_GENERATING",
  "GATE_3_TIMELINE",
  "RENDERING",
  "READY",
  "PUBLISHING",
  "PUBLISHED",
  "ERROR",
]);

export type ProjectState = z.infer<typeof ProjectStateSchema>;

export const CharacterSpecSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  role: z.string().min(1),
  visualDescription: z.string().min(10),
  wardrobe: z.string().min(3),
  consistencyTokens: z.string().min(5),
});

export type CharacterSpec = z.infer<typeof CharacterSpecSchema>;

export const StoryboardSceneSchema = z.object({
  orderIndex: z.number().int().nonnegative(),
  sceneSummaryTr: z.string().optional().default(""),
  narrationText: z.string().min(2),
  emphasisWords: z.array(z.string()).default([]),
  targetDurationSec: z.number().min(2).max(10).default(4),
  shotType: z.string().default("medium close-up"),
  cameraMovement: z.string().default("slow cinematic push-in"),
  imagePrompt: z.string().min(10),
  videoMotionPrompt: z.string().min(10),
  ambientSfxPrompt: z.string().default("subtle cinematic atmospheric ambience, no speech, no music"),
  characterNames: z.array(z.string()).default([]),
  recommendedVideoModel: VideoModelIdSchema.default("kling_3"),
  recommendedSourceType: VisualSourceTypeSchema.default("ai_video"),
  transitionIn: TransitionTypeSchema.default("cut"),
  stockSearchQuery: z.string().optional(),
});

export type StoryboardScene = z.infer<typeof StoryboardSceneSchema>;

export const StoryboardSpecSchema = z.object({
  title: z.string().min(3),
  hookText: z.string().min(5),
  loopBridgeNote: z.string().optional(),
  styleBible: z.object({
    artDirection: z.string().min(10),
    colorPalette: z.string().min(5),
    lightingAndLens: z.string().min(5),
    negativePrompt: z.string().default("text, watermark, logo, blurry, deformed hands, extra fingers, low quality"),
  }),
  characters: z.array(CharacterSpecSchema).default([]),
  scenes: z.array(StoryboardSceneSchema).min(3).max(20),
  socialCopy: z.object({
    tiktokCaption: z.string(),
    instagramCaption: z.string(),
    hashtags: z.array(z.string()).default([]),
    coverHeadline: z.string(),
  }),
});

export type StoryboardSpec = z.infer<typeof StoryboardSpecSchema>;

export const BrandPresetSchema = z.object({
  id: z.string(),
  name: z.string(),
  language: z.string().default("tr"),
  defaultLlm: LlmProviderIdSchema.default("gemini"),
  defaultVideoModel: VideoModelIdSchema.default("kling_3"),
  defaultImageModel: ImageModelIdSchema.default("flux_pro"),
  voiceId: z.string().default(""),
  voiceName: z.string().default("Varsayılan Türkçe Anlatıcı"),
  captionStyle: CaptionStylePresetSchema.default("hormozi_tr_gold"),
  defaultArtDirection: z.string(),
  defaultHashtags: z.array(z.string()).default([]),
  musicTrack: z.string().nullable().default(null),
  createdAt: z.string(),
});

export type BrandPreset = z.infer<typeof BrandPresetSchema>;
