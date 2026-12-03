import crypto from "node:crypto";
import { getDb } from "./client.ts";
import type {
  BrandPreset,
  CharacterSpec,
  ImageModelId,
  LlmProviderId,
  ProjectState,
  StoryboardSpec,
  VideoModelId,
} from "../schemas/storyboard.ts";
import type { CaptionStylePreset, TimelineSpec, TransitionType, VisualSourceType, WordTimestamp } from "../schemas/timeline.ts";

export interface ProjectRecord {
  id: string;
  title: string;
  topic: string;
  targetDurationSec: number;
  language: string;
  brandPresetId: string | null;
  llmProvider: LlmProviderId;
  imageModel: ImageModelId;
  defaultVideoModel: VideoModelId;
  state: ProjectState;
  errorMessage: string | null;
  hookText: string | null;
  loopBridgeNote: string | null;
  styleBible: StoryboardSpec["styleBible"] | null;
  socialCopy: StoryboardSpec["socialCopy"] | null;
  narrationAudioPath: string | null;
  narrationWords: WordTimestamp[];
  musicTrackPath: string | null;
  captionStyle: CaptionStylePreset;
  timeline: TimelineSpec | null;
  finalVideoPath: string | null;
  coverImagePath: string | null;
  cover3x4Path: string | null;
  isAiGenerated: boolean;
  costUsd: number;
  createdAt: string;
  updatedAt: string;
}

export interface CharacterRecord extends CharacterSpec {
  id: string;
  projectId: string;
  refImagePath: string | null;
  refImageUrl: string | null;
  createdAt: string;
}

export interface SceneRecord {
  id: string;
  projectId: string;
  orderIndex: number;
  sceneSummaryTr: string;
  narrationText: string;
  emphasisWords: string[];
  targetDurationSec: number;
  actualStartSec: number | null;
  actualEndSec: number | null;
  shotType: string;
  cameraMovement: string;
  imagePrompt: string;
  videoMotionPrompt: string;
  ambientSfxPrompt: string;
  characterNames: string[];
  sourceType: VisualSourceType;
  videoModel: VideoModelId;
  transitionIn: TransitionType;
  stockSearchQuery: string | null;
  keyframePath: string | null;
  keyframeUrl: string | null;
  videoPath: string | null;
  videoUrl: string | null;
  sfxPath: string | null;
  hasNativeSfx: boolean;
  sfxGainDb: number;
  status: string;
  errorMessage: string | null;
  costUsd: number;
  updatedAt: string;
}

export interface PublicationRecord {
  id: string;
  projectId: string;
  platform: "tiktok" | "instagram";
  mode: "draft" | "direct";
  r2VideoUrl: string | null;
  r2CoverUrl: string | null;
  caption: string;
  hashtags: string[];
  isAiGenerated: boolean;
  scheduledAt: string | null;
  platformPostId: string | null;
  status: string;
  responseJson: Record<string, unknown> | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectWithRelations {
  project: ProjectRecord;
  characters: CharacterRecord[];
  scenes: SceneRecord[];
  publications: PublicationRecord[];
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

export function computePromptHash(parts: Record<string, unknown>): string {
  return crypto.createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== "string" || !value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function mapProjectRow(r: Record<string, unknown>): ProjectRecord {
  return {
    id: String(r.id),
    title: String(r.title),
    topic: String(r.topic),
    targetDurationSec: Number(r.target_duration_sec),
    language: String(r.language),
    brandPresetId: r.brand_preset_id ? String(r.brand_preset_id) : null,
    llmProvider: r.llm_provider as LlmProviderId,
    imageModel: r.image_model as ImageModelId,
    defaultVideoModel: r.default_video_model as VideoModelId,
    state: r.state as ProjectState,
    errorMessage: r.error_message ? String(r.error_message) : null,
    hookText: r.hook_text ? String(r.hook_text) : null,
    loopBridgeNote: r.loop_bridge_note ? String(r.loop_bridge_note) : null,
    styleBible: parseJson(r.style_bible_json, null),
    socialCopy: parseJson(r.social_copy_json, null),
    narrationAudioPath: r.narration_audio_path ? String(r.narration_audio_path) : null,
    narrationWords: parseJson(r.narration_words_json, []),
    musicTrackPath: r.music_track_path ? String(r.music_track_path) : null,
    captionStyle: (r.caption_style as CaptionStylePreset) ?? "hormozi_tr_gold",
    timeline: parseJson(r.timeline_json, null),
    finalVideoPath: r.final_video_path ? String(r.final_video_path) : null,
    coverImagePath: r.cover_image_path ? String(r.cover_image_path) : null,
    cover3x4Path: r.cover_3x4_path ? String(r.cover_3x4_path) : null,
    isAiGenerated: Number(r.is_ai_generated) === 1,
    costUsd: Number(r.cost_usd ?? 0),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function mapCharacterRow(r: Record<string, unknown>): CharacterRecord {
  return {
    id: String(r.id),
    projectId: String(r.project_id),
    name: String(r.name),
    role: String(r.role),
    visualDescription: String(r.visual_description),
    wardrobe: String(r.wardrobe),
    consistencyTokens: String(r.consistency_tokens),
    refImagePath: r.ref_image_path ? String(r.ref_image_path) : null,
    refImageUrl: r.ref_image_url ? String(r.ref_image_url) : null,
    createdAt: String(r.created_at),
  };
}

function mapSceneRow(r: Record<string, unknown>): SceneRecord {
  return {
    id: String(r.id),
    projectId: String(r.project_id),
    orderIndex: Number(r.order_index),
    sceneSummaryTr: String(r.scene_summary_tr ?? ""),
    narrationText: String(r.narration_text),
    emphasisWords: parseJson(r.emphasis_words_json, []),
    targetDurationSec: Number(r.target_duration_sec),
    actualStartSec: r.actual_start_sec !== null && r.actual_start_sec !== undefined ? Number(r.actual_start_sec) : null,
    actualEndSec: r.actual_end_sec !== null && r.actual_end_sec !== undefined ? Number(r.actual_end_sec) : null,
    shotType: String(r.shot_type),
    cameraMovement: String(r.camera_movement),
    imagePrompt: String(r.image_prompt),
    videoMotionPrompt: String(r.video_motion_prompt),
    ambientSfxPrompt: String(r.ambient_sfx_prompt),
    characterNames: parseJson(r.character_names_json, []),
    sourceType: r.source_type as VisualSourceType,
    videoModel: r.video_model as VideoModelId,
    transitionIn: r.transition_in as TransitionType,
    stockSearchQuery: r.stock_search_query ? String(r.stock_search_query) : null,
    keyframePath: r.keyframe_path ? String(r.keyframe_path) : null,
    keyframeUrl: r.keyframe_url ? String(r.keyframe_url) : null,
    videoPath: r.video_path ? String(r.video_path) : null,
    videoUrl: r.video_url ? String(r.video_url) : null,
    sfxPath: r.sfx_path ? String(r.sfx_path) : null,
    hasNativeSfx: Number(r.has_native_sfx) === 1,
    sfxGainDb: Number(r.sfx_gain_db ?? -18),
    status: String(r.status),
    errorMessage: r.error_message ? String(r.error_message) : null,
    costUsd: Number(r.cost_usd ?? 0),
    updatedAt: String(r.updated_at),
  };
}

function mapPublicationRow(r: Record<string, unknown>): PublicationRecord {
  return {
    id: String(r.id),
    projectId: String(r.project_id),
    platform: r.platform as "tiktok" | "instagram",
    mode: r.mode as "draft" | "direct",
    r2VideoUrl: r.r2_video_url ? String(r.r2_video_url) : null,
    r2CoverUrl: r.r2_cover_url ? String(r.r2_cover_url) : null,
    caption: String(r.caption),
    hashtags: parseJson(r.hashtags_json, []),
    isAiGenerated: Number(r.is_ai_generated) === 1,
    scheduledAt: r.scheduled_at ? String(r.scheduled_at) : null,
    platformPostId: r.platform_post_id ? String(r.platform_post_id) : null,
    status: String(r.status),
    responseJson: parseJson(r.response_json, null),
    errorMessage: r.error_message ? String(r.error_message) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export function listBrandPresets(): BrandPreset[] {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM brand_presets ORDER BY created_at ASC").all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    language: String(r.language),
    defaultLlm: r.default_llm as LlmProviderId,
    defaultVideoModel: r.default_video_model as VideoModelId,
    defaultImageModel: r.default_image_model as ImageModelId,
    voiceId: String(r.voice_id ?? ""),
    voiceName: String(r.voice_name ?? ""),
    captionStyle: r.caption_style as CaptionStylePreset,
    defaultArtDirection: String(r.default_art_direction),
    defaultHashtags: parseJson(r.default_hashtags_json, []),
    musicTrack: r.music_track ? String(r.music_track) : null,
    createdAt: String(r.created_at),
  }));
}

export function getBrandPreset(id: string): BrandPreset | null {
  const all = listBrandPresets();
  return all.find((p) => p.id === id) ?? null;
}

export function listProjects(): ProjectRecord[] {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM projects ORDER BY updated_at DESC").all() as Record<string, unknown>[];
  return rows.map(mapProjectRow);
}

export function createProject(input: {
  title?: string;
  topic: string;
  targetDurationSec?: number;
  language?: string;
  brandPresetId?: string | null;
  llmProvider?: LlmProviderId;
  imageModel?: ImageModelId;
  defaultVideoModel?: VideoModelId;
  captionStyle?: CaptionStylePreset;
}): ProjectRecord {
  const db = getDb();
  const now = new Date().toISOString();
  const id = newId("proj");
  const preset = input.brandPresetId ? getBrandPreset(input.brandPresetId) : null;

  db.prepare(`
    INSERT INTO projects (
      id, title, topic, target_duration_sec, language, brand_preset_id,
      llm_provider, image_model, default_video_model, state, caption_style,
      music_track_path, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', ?, ?, ?, ?)
  `).run(
    id,
    input.title?.trim() || input.topic.slice(0, 60),
    input.topic.trim(),
    input.targetDurationSec ?? 40,
    input.language ?? preset?.language ?? "tr",
    preset?.id ?? null,
    input.llmProvider ?? preset?.defaultLlm ?? "gemini",
    input.imageModel ?? preset?.defaultImageModel ?? "flux_pro",
    input.defaultVideoModel ?? preset?.defaultVideoModel ?? "kling_3",
    input.captionStyle ?? preset?.captionStyle ?? "hormozi_tr_gold",
    preset?.musicTrack ?? null,
    now,
    now
  );

  return getProjectById(id)!;
}

export function getProjectById(id: string): ProjectRecord | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM projects WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return row ? mapProjectRow(row) : null;
}

export function getProjectWithRelations(id: string): ProjectWithRelations | null {
  const project = getProjectById(id);
  if (!project) return null;

  const db = getDb();
  const charRows = db
    .prepare("SELECT * FROM characters WHERE project_id = ? ORDER BY created_at ASC")
    .all(id) as Record<string, unknown>[];
  const sceneRows = db
    .prepare("SELECT * FROM scenes WHERE project_id = ? ORDER BY order_index ASC")
    .all(id) as Record<string, unknown>[];
  const pubRows = db
    .prepare("SELECT * FROM publications WHERE project_id = ? ORDER BY created_at DESC")
    .all(id) as Record<string, unknown>[];

  return {
    project,
    characters: charRows.map(mapCharacterRow),
    scenes: sceneRows.map(mapSceneRow),
    publications: pubRows.map(mapPublicationRow),
  };
}

export function updateProjectFields(
  id: string,
  fields: Partial<{
    title: string;
    state: ProjectState;
    errorMessage: string | null;
    hookText: string | null;
    loopBridgeNote: string | null;
    styleBible: StoryboardSpec["styleBible"] | null;
    socialCopy: StoryboardSpec["socialCopy"] | null;
    narrationAudioPath: string | null;
    narrationWords: WordTimestamp[];
    musicTrackPath: string | null;
    captionStyle: CaptionStylePreset;
    timeline: TimelineSpec | null;
    finalVideoPath: string | null;
    coverImagePath: string | null;
    cover3x4Path: string | null;
    isAiGenerated: boolean;
  }>
): ProjectRecord {
  const db = getDb();
  const sets: string[] = [];
  const values: Array<string | number | null> = [];

  const push = (col: string, val: string | number | null) => {
    sets.push(`${col} = ?`);
    values.push(val);
  };

  if (fields.title !== undefined) push("title", fields.title);
  if (fields.state !== undefined) push("state", fields.state);
  if (fields.errorMessage !== undefined) push("error_message", fields.errorMessage);
  if (fields.hookText !== undefined) push("hook_text", fields.hookText);
  if (fields.loopBridgeNote !== undefined) push("loop_bridge_note", fields.loopBridgeNote);
  if (fields.styleBible !== undefined) push("style_bible_json", fields.styleBible ? JSON.stringify(fields.styleBible) : null);
  if (fields.socialCopy !== undefined) push("social_copy_json", fields.socialCopy ? JSON.stringify(fields.socialCopy) : null);
  if (fields.narrationAudioPath !== undefined) push("narration_audio_path", fields.narrationAudioPath);
  if (fields.narrationWords !== undefined) push("narration_words_json", JSON.stringify(fields.narrationWords));
  if (fields.musicTrackPath !== undefined) push("music_track_path", fields.musicTrackPath);
  if (fields.captionStyle !== undefined) push("caption_style", fields.captionStyle);
  if (fields.timeline !== undefined) push("timeline_json", fields.timeline ? JSON.stringify(fields.timeline) : null);
  if (fields.finalVideoPath !== undefined) push("final_video_path", fields.finalVideoPath);
  if (fields.coverImagePath !== undefined) push("cover_image_path", fields.coverImagePath);
  if (fields.cover3x4Path !== undefined) push("cover_3x4_path", fields.cover3x4Path);
  if (fields.isAiGenerated !== undefined) push("is_ai_generated", fields.isAiGenerated ? 1 : 0);

  push("updated_at", new Date().toISOString());
  values.push(id);

  db.prepare(`UPDATE projects SET ${sets.join(", ")} WHERE id = ?`).run(...values);
  return getProjectById(id)!;
}

export function addProjectCost(projectId: string, deltaUsd: number): void {
  if (!deltaUsd || deltaUsd <= 0) return;
  const db = getDb();
  db.prepare("UPDATE projects SET cost_usd = ROUND(cost_usd + ?, 5), updated_at = ? WHERE id = ?").run(
    deltaUsd,
    new Date().toISOString(),
    projectId
  );
}

export function saveStoryboardToProject(projectId: string, storyboard: StoryboardSpec): ProjectWithRelations {
  const db = getDb();
  const now = new Date().toISOString();

  db.prepare("DELETE FROM characters WHERE project_id = ?").run(projectId);
  db.prepare("DELETE FROM scenes WHERE project_id = ?").run(projectId);

  const insertChar = db.prepare(`
    INSERT INTO characters (id, project_id, name, role, visual_description, wardrobe, consistency_tokens, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const ch of storyboard.characters) {
    insertChar.run(
      newId("char"),
      projectId,
      ch.name,
      ch.role,
      ch.visualDescription,
      ch.wardrobe,
      ch.consistencyTokens,
      now
    );
  }

  const insertScene = db.prepare(`
    INSERT INTO scenes (
      id, project_id, order_index, scene_summary_tr, narration_text, emphasis_words_json,
      target_duration_sec, shot_type, camera_movement, image_prompt,
      video_motion_prompt, ambient_sfx_prompt, character_names_json,
      source_type, video_model, transition_in, stock_search_query, status, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'script_ready', ?)
  `);

  for (const sc of storyboard.scenes) {
    insertScene.run(
      newId("sc"),
      projectId,
      sc.orderIndex,
      sc.sceneSummaryTr ?? "",
      sc.narrationText,
      JSON.stringify(sc.emphasisWords ?? []),
      sc.targetDurationSec,
      sc.shotType,
      sc.cameraMovement,
      sc.imagePrompt,
      sc.videoMotionPrompt,
      sc.ambientSfxPrompt,
      JSON.stringify(sc.characterNames ?? []),
      sc.recommendedSourceType,
      sc.recommendedVideoModel,
      sc.transitionIn,
      sc.stockSearchQuery ?? null,
      now
    );
  }

  updateProjectFields(projectId, {
    title: storyboard.title,
    hookText: storyboard.hookText,
    loopBridgeNote: storyboard.loopBridgeNote ?? null,
    styleBible: storyboard.styleBible,
    socialCopy: storyboard.socialCopy,
    state: "GATE_1_SCRIPT",
    errorMessage: null,
  });

  return getProjectWithRelations(projectId)!;
}

export function updateCharacterRef(
  characterId: string,
  refImagePath: string,
  refImageUrl?: string | null
): void {
  const db = getDb();
  db.prepare("UPDATE characters SET ref_image_path = ?, ref_image_url = ? WHERE id = ?").run(
    refImagePath,
    refImageUrl ?? null,
    characterId
  );
}

export function updateSceneFields(
  sceneId: string,
  fields: Partial<{
    sceneSummaryTr: string;
    narrationText: string;
    emphasisWords: string[];
    targetDurationSec: number;
    actualStartSec: number | null;
    actualEndSec: number | null;
    shotType: string;
    cameraMovement: string;
    imagePrompt: string;
    videoMotionPrompt: string;
    ambientSfxPrompt: string;
    characterNames: string[];
    sourceType: VisualSourceType;
    videoModel: VideoModelId;
    transitionIn: TransitionType;
    stockSearchQuery: string | null;
    keyframePath: string | null;
    keyframeUrl: string | null;
    videoPath: string | null;
    videoUrl: string | null;
    sfxPath: string | null;
    hasNativeSfx: boolean;
    sfxGainDb: number;
    status: string;
    errorMessage: string | null;
    costUsd: number;
  }>
): SceneRecord {
  const db = getDb();
  const sets: string[] = [];
  const values: Array<string | number | null> = [];
  const push = (col: string, val: string | number | null) => {
    sets.push(`${col} = ?`);
    values.push(val);
  };

  if (fields.sceneSummaryTr !== undefined) push("scene_summary_tr", fields.sceneSummaryTr);
  if (fields.narrationText !== undefined) push("narration_text", fields.narrationText);
  if (fields.emphasisWords !== undefined) push("emphasis_words_json", JSON.stringify(fields.emphasisWords));
  if (fields.targetDurationSec !== undefined) push("target_duration_sec", fields.targetDurationSec);
  if (fields.actualStartSec !== undefined) push("actual_start_sec", fields.actualStartSec);
  if (fields.actualEndSec !== undefined) push("actual_end_sec", fields.actualEndSec);
  if (fields.shotType !== undefined) push("shot_type", fields.shotType);
  if (fields.cameraMovement !== undefined) push("camera_movement", fields.cameraMovement);
  if (fields.imagePrompt !== undefined) push("image_prompt", fields.imagePrompt);
  if (fields.videoMotionPrompt !== undefined) push("video_motion_prompt", fields.videoMotionPrompt);
  if (fields.ambientSfxPrompt !== undefined) push("ambient_sfx_prompt", fields.ambientSfxPrompt);
  if (fields.characterNames !== undefined) push("character_names_json", JSON.stringify(fields.characterNames));
  if (fields.sourceType !== undefined) push("source_type", fields.sourceType);
  if (fields.videoModel !== undefined) push("video_model", fields.videoModel);
  if (fields.transitionIn !== undefined) push("transition_in", fields.transitionIn);
  if (fields.stockSearchQuery !== undefined) push("stock_search_query", fields.stockSearchQuery);
  if (fields.keyframePath !== undefined) push("keyframe_path", fields.keyframePath);
  if (fields.keyframeUrl !== undefined) push("keyframe_url", fields.keyframeUrl);
  if (fields.videoPath !== undefined) push("video_path", fields.videoPath);
  if (fields.videoUrl !== undefined) push("video_url", fields.videoUrl);
  if (fields.sfxPath !== undefined) push("sfx_path", fields.sfxPath);
  if (fields.hasNativeSfx !== undefined) push("has_native_sfx", fields.hasNativeSfx ? 1 : 0);
  if (fields.sfxGainDb !== undefined) push("sfx_gain_db", fields.sfxGainDb);
  if (fields.status !== undefined) push("status", fields.status);
  if (fields.errorMessage !== undefined) push("error_message", fields.errorMessage);
  if (fields.costUsd !== undefined) push("cost_usd", fields.costUsd);

  push("updated_at", new Date().toISOString());
  values.push(sceneId);

  db.prepare(`UPDATE scenes SET ${sets.join(", ")} WHERE id = ?`).run(...values);
  const row = db.prepare("SELECT * FROM scenes WHERE id = ?").get(sceneId) as Record<string, unknown>;
  return mapSceneRow(row);
}

function reindexProjectScenes(projectId: string): void {
  const db = getDb();
  const rows = db
    .prepare("SELECT id FROM scenes WHERE project_id = ? ORDER BY order_index ASC, updated_at ASC")
    .all(projectId) as Array<{ id: string }>;
  const upd = db.prepare("UPDATE scenes SET order_index = ? WHERE id = ?");
  rows.forEach((r, idx) => {
    upd.run(idx, r.id);
  });
}

export function addSceneToProject(
  projectId: string,
  input?: Partial<{
    afterOrderIndex: number;
    sceneSummaryTr: string;
    narrationText: string;
    imagePrompt: string;
    videoMotionPrompt: string;
    ambientSfxPrompt: string;
    targetDurationSec: number;
    videoModel: VideoModelId;
    sourceType: VisualSourceType;
  }>
): SceneRecord {
  const db = getDb();
  const project = getProjectById(projectId);
  if (!project) throw new Error("Proje bulunamadı.");

  const existing = db
    .prepare("SELECT id, order_index FROM scenes WHERE project_id = ? ORDER BY order_index ASC")
    .all(projectId) as Array<{ id: string; order_index: number }>;

  const insertIndex =
    input?.afterOrderIndex !== undefined
      ? Math.min(existing.length, Math.max(0, input.afterOrderIndex + 1))
      : existing.length;

  // Shift subsequent scenes down
  db.prepare(
    "UPDATE scenes SET order_index = order_index + 1 WHERE project_id = ? AND order_index >= ?"
  ).run(projectId, insertIndex);

  const id = newId("sc");
  const now = new Date().toISOString();
  const styleDesc = project.styleBible?.artDirection || "cinematic dark realism, vertical 9:16";

  db.prepare(`
    INSERT INTO scenes (
      id, project_id, order_index, scene_summary_tr, narration_text, emphasis_words_json,
      target_duration_sec, shot_type, camera_movement, image_prompt,
      video_motion_prompt, ambient_sfx_prompt, character_names_json,
      source_type, video_model, transition_in, stock_search_query, status, updated_at
    ) VALUES (?, ?, ?, ?, ?, '[]', ?, 'medium shot', 'slow cinematic push-in', ?, ?, ?, '[]', ?, ?, 'cut', NULL, 'script_ready', ?)
  `).run(
    id,
    projectId,
    insertIndex,
    input?.sceneSummaryTr ?? "Yeni sahne — burayı düzenleyebilir veya AI ile alternatif önerebilirsiniz.",
    input?.narrationText ?? "Yeni sahne anlatıcı metnini buraya yazın.",
    input?.targetDurationSec ?? 4,
    input?.imagePrompt ?? `Vertical 9:16 cinematic scene continuing the story, ${styleDesc}`,
    input?.videoMotionPrompt ?? "Smooth slow cinematic camera movement, realistic subtle motion",
    input?.ambientSfxPrompt ?? "subtle atmospheric ambience, ambient sound effects only, strictly no speech, no dialogue, no music",
    input?.sourceType ?? "ai_video",
    input?.videoModel ?? project.defaultVideoModel,
    now
  );

  reindexProjectScenes(projectId);
  const row = db.prepare("SELECT * FROM scenes WHERE id = ?").get(id) as Record<string, unknown>;
  return mapSceneRow(row);
}

export function deleteSceneFromProject(projectId: string, sceneId: string): void {
  const db = getDb();
  db.prepare("DELETE FROM scenes WHERE id = ? AND project_id = ?").run(sceneId, projectId);
  reindexProjectScenes(projectId);
}

export function reorderScene(
  projectId: string,
  sceneId: string,
  direction: "up" | "down"
): void {
  const db = getDb();
  const rows = db
    .prepare("SELECT id, order_index FROM scenes WHERE project_id = ? ORDER BY order_index ASC")
    .all(projectId) as Array<{ id: string; order_index: number }>;
  const idx = rows.findIndex((r) => r.id === sceneId);
  if (idx === -1) return;
  const swapIdx = direction === "up" ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= rows.length) return;

  const current = rows[idx];
  const target = rows[swapIdx];
  const upd = db.prepare("UPDATE scenes SET order_index = ? WHERE id = ?");
  upd.run(target.order_index, current.id);
  upd.run(current.order_index, target.id);
  reindexProjectScenes(projectId);
}

export function findCachedAsset(promptHash: string): {
  localPath: string;
  remoteUrl: string | null;
  costUsd: number;
} | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM assets WHERE prompt_hash = ?").get(promptHash) as
    | Record<string, unknown>
    | undefined;
  if (!row) return null;
  return {
    localPath: String(row.local_path),
    remoteUrl: row.remote_url ? String(row.remote_url) : null,
    costUsd: Number(row.cost_usd ?? 0),
  };
}

export function saveCachedAsset(input: {
  promptHash: string;
  kind: string;
  provider: string;
  model: string;
  localPath: string;
  remoteUrl?: string | null;
  costUsd: number;
  metadata?: Record<string, unknown>;
}): void {
  const db = getDb();
  db.prepare(`
    INSERT OR REPLACE INTO assets (
      id, prompt_hash, kind, provider, model, local_path, remote_url, cost_usd, metadata_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    newId("ast"),
    input.promptHash,
    input.kind,
    input.provider,
    input.model,
    input.localPath,
    input.remoteUrl ?? null,
    input.costUsd,
    input.metadata ? JSON.stringify(input.metadata) : null,
    new Date().toISOString()
  );
}

export function createPublication(input: {
  projectId: string;
  platform: "tiktok" | "instagram";
  mode: "draft" | "direct";
  r2VideoUrl: string | null;
  r2CoverUrl: string | null;
  caption: string;
  hashtags: string[];
  isAiGenerated: boolean;
  status: string;
  platformPostId?: string | null;
  responseJson?: Record<string, unknown> | null;
  errorMessage?: string | null;
}): PublicationRecord {
  const db = getDb();
  const id = newId("pub");
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO publications (
      id, project_id, platform, mode, r2_video_url, r2_cover_url,
      caption, hashtags_json, is_ai_generated, platform_post_id,
      status, response_json, error_message, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.projectId,
    input.platform,
    input.mode,
    input.r2VideoUrl,
    input.r2CoverUrl,
    input.caption,
    JSON.stringify(input.hashtags),
    input.isAiGenerated ? 1 : 0,
    input.platformPostId ?? null,
    input.status,
    input.responseJson ? JSON.stringify(input.responseJson) : null,
    input.errorMessage ?? null,
    now,
    now
  );
  const row = db.prepare("SELECT * FROM publications WHERE id = ?").get(id) as Record<string, unknown>;
  return mapPublicationRow(row);
}

export function deleteProject(projectId: string): void {
  const db = getDb();
  db.prepare("DELETE FROM projects WHERE id = ?").run(projectId);
}
