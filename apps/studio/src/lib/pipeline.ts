import fs from "node:fs";
import path from "node:path";
import {
  addProjectCost,
  computePromptHash,
  createPublication,
  ensureProjectDirs,
  findCachedAsset,
  getBrandPreset,
  getProjectWithRelations,
  saveCachedAsset,
  saveStoryboardToProject,
  updateCharacterRef,
  updateProjectFields,
  updateSceneFields,
  type ProjectWithRelations,
  type SceneRecord,
  type TimelineSpec,
  type VideoModelId,
  type WordTimestamp,
} from "@studio/core";
import {
  generateKeyframeImage,
  generateSceneVideo,
  generateStoryboard,
  generateTurkishNarration,
} from "@studio/providers";
import {
  checkFfmpegAvailability,
  extractPlatformCovers,
  mixThreeLayerAudio,
  muxFinalVideoWithMasterAudio,
  probeMediaDurationSec,
} from "@studio/media-ffmpeg";
import {
  buildR2Key,
  publishToInstagramReels,
  publishToTikTok,
  uploadFileToR2,
} from "@studio/publishers";
import { toMediaApiUrl } from "./media-url";

/**
 * Sahne başına kelime zaman aralıklarını hesaplayıp tüm TimelineSpec nesnesini kurar.
 */
export function buildProjectTimeline(rel: ProjectWithRelations): TimelineSpec {
  const { project, scenes } = rel;
  const words = project.narrationWords ?? [];
  const totalWordsDuration =
    words.length > 0 ? words[words.length - 1].endSec + 0.4 : 0;

  let cursor = 0;
  const visuals: TimelineSpec["tracks"]["visuals"] = [];

  for (const sc of scenes) {
    const startSec = sc.actualStartSec ?? cursor;
    const endSec = sc.actualEndSec ?? Number((startSec + sc.targetDurationSec).toFixed(3));
    const safeEnd = Math.max(startSec + 1.5, endSec);
    cursor = safeEnd;

    const chosenLocal = sc.videoPath || sc.keyframePath || "";
    const mediaUrl = toMediaApiUrl(chosenLocal) || sc.videoUrl || sc.keyframeUrl || "";
    const fallbackImg = toMediaApiUrl(sc.keyframePath) || sc.keyframeUrl || undefined;

    visuals.push({
      sceneId: sc.id,
      orderIndex: sc.orderIndex,
      sourceType: sc.videoPath ? sc.sourceType : "image_motion",
      src: mediaUrl,
      fallbackImageSrc: fallbackImg,
      startSec: Number(startSec.toFixed(3)),
      endSec: Number(safeEnd.toFixed(3)),
      transitionIn: sc.transitionIn,
      hasNativeSfx: sc.hasNativeSfx,
      sfxGainDb: sc.sfxGainDb,
      cameraMotion: sc.videoPath ? "none" : "ken_burns_in",
    });
  }

  const totalDurationSec = Number(Math.max(cursor, totalWordsDuration, 5).toFixed(2));

  return {
    version: "1.0",
    projectId: project.id,
    meta: {
      title: project.title,
      aspectRatio: "9:16",
      width: 1080,
      height: 1920,
      fps: 30,
      durationSec: totalDurationSec,
      language: project.language,
      isAiGenerated: project.isAiGenerated,
    },
    tracks: {
      visuals,
      narration: {
        src: toMediaApiUrl(project.narrationAudioPath),
        words,
      },
      sfx: scenes
        .filter((s) => Boolean(s.sfxPath))
        .map((s) => ({
          id: `sfx_${s.id}`,
          src: toMediaApiUrl(s.sfxPath),
          startSec: s.actualStartSec ?? 0,
          gainDb: s.sfxGainDb,
          label: `Sahne ${s.orderIndex + 1} SFX`,
        })),
      music: project.musicTrackPath
        ? {
            src: toMediaApiUrl(project.musicTrackPath),
            baseGainDb: -22,
            duckingEnabled: true,
          }
        : null,
      captions: {
        enabled: true,
        stylePreset: project.captionStyle,
        maxWordsPerLine: 3,
        safeZone: { topPct: 14, bottomPct: 38, leftPct: 6, rightPct: 14 },
      },
    },
  };
}

/**
 * Kelime zaman damgalarını sahnelerin anlatıcı metin uzunluğuna göre sahnelere eşleştirir.
 */
function alignScenesToNarrationWords(scenes: SceneRecord[], words: WordTimestamp[]): void {
  if (!scenes.length) return;
  if (!words.length) {
    let cursor = 0;
    for (const sc of scenes) {
      updateSceneFields(sc.id, {
        actualStartSec: Number(cursor.toFixed(3)),
        actualEndSec: Number((cursor + sc.targetDurationSec).toFixed(3)),
      });
      cursor += sc.targetDurationSec;
    }
    return;
  }

  let wordIdx = 0;
  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    const sceneWordCount = Math.max(1, sc.narrationText.trim().split(/\s+/).length);
    const startWord = words[Math.min(wordIdx, words.length - 1)];
    const endIdx =
      i === scenes.length - 1
        ? words.length - 1
        : Math.min(words.length - 1, wordIdx + sceneWordCount - 1);
    const endWord = words[endIdx];

    const startSec = i === 0 ? 0 : startWord.startSec;
    const nextStart = words[endIdx + 1]?.startSec;
    const endSec =
      i === scenes.length - 1
        ? Number((endWord.endSec + 0.45).toFixed(3))
        : nextStart
          ? Number(((endWord.endSec + nextStart) / 2).toFixed(3))
          : Number((endWord.endSec + 0.2).toFixed(3));

    updateSceneFields(sc.id, {
      actualStartSec: Number(startSec.toFixed(3)),
      actualEndSec: Number(Math.max(startSec + 1.5, endSec).toFixed(3)),
    });

    wordIdx = endIdx + 1;
  }
}

/** DURAK 1: LLM Senaryo, Kanca, Karakter İncili ve Storyboard Üretimi */
export async function runGate1GenerateScript(
  projectId: string,
  revisionNotes?: string
): Promise<{ data: ProjectWithRelations; demoMode: boolean; providerUsed: string }> {
  const existing = getProjectWithRelations(projectId);
  if (!existing) throw new Error("Proje bulunamadı.");

  const { project } = existing;
  const preset = project.brandPresetId ? getBrandPreset(project.brandPresetId) : null;
  const artDirection =
    project.styleBible?.artDirection ||
    preset?.defaultArtDirection ||
    "Cinematic dark realism, 35mm anamorphic lens, dramatic lighting, vertical 9:16";

  updateProjectFields(projectId, { state: "SCRIPT_GENERATING", errorMessage: null });

  try {
    const res = await generateStoryboard({
      topic: project.topic,
      targetDurationSec: project.targetDurationSec,
      language: project.language,
      artDirection,
      defaultVideoModel: project.defaultVideoModel,
      llmProvider: project.llmProvider,
      revisionNotes,
    });

    const updated = saveStoryboardToProject(projectId, res.storyboard);
    addProjectCost(projectId, res.costUsd);
    return {
      data: getProjectWithRelations(projectId) ?? updated,
      demoMode: res.demoMode,
      providerUsed: res.providerUsed,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    updateProjectFields(projectId, { state: "ERROR", errorMessage: msg });
    throw err;
  }
}

function buildConsistentImagePrompt(
  scene: SceneRecord,
  rel: ProjectWithRelations
): { prompt: string; primaryRefUrl: string | null } {
  const style = rel.project.styleBible;
  const matchedChars = rel.characters.filter((c) =>
    scene.characterNames.some((n) => n.toLowerCase() === c.name.toLowerCase())
  );
  const charTokens = matchedChars.map((c) => `${c.name}: ${c.consistencyTokens}`).join("; ");
  const primaryRefUrl = matchedChars.find((c) => c.refImageUrl)?.refImageUrl ?? null;

  const parts = [
    scene.imagePrompt,
    charTokens ? `Character consistency: ${charTokens}` : "",
    style?.artDirection ? `Art direction: ${style.artDirection}` : "",
    style?.colorPalette ? `Color palette: ${style.colorPalette}` : "",
    style?.lightingAndLens ? `Cinematography: ${style.lightingAndLens}` : "",
    "Vertical 9:16 composition, no text, no subtitles, no watermark",
  ].filter(Boolean);

  return { prompt: parts.join(". "), primaryRefUrl };
}

/** DURAK 2: Karakter Referansları + Sahne Keyframe Görselleri + ElevenLabs Türkçe Ses */
export async function runGate2GenerateKeyframesAndAudio(
  projectId: string
): Promise<{ data: ProjectWithRelations; demoMode: boolean }> {
  const rel = getProjectWithRelations(projectId);
  if (!rel) throw new Error("Proje bulunamadı.");

  const dirs = ensureProjectDirs(projectId);
  updateProjectFields(projectId, { state: "KEYFRAMES_AUDIO_GEN", errorMessage: null });

  let anyDemo = false;

  try {
    // 1. Karakter referans görsellerini üret (önbellekli)
    for (const ch of rel.characters) {
      if (ch.refImagePath && fs.existsSync(ch.refImagePath)) continue;
      const charPrompt = `Vertical portrait character reference sheet, ${ch.visualDescription}, wearing ${ch.wardrobe}, ${rel.project.styleBible?.artDirection ?? "cinematic realism"}, neutral studio dark background, ultra-sharp facial features`;
      const hash = computePromptHash({ kind: "char_ref", prompt: charPrompt, model: rel.project.imageModel });
      const cached = findCachedAsset(hash);

      if (cached && fs.existsSync(cached.localPath)) {
        updateCharacterRef(ch.id, cached.localPath, cached.remoteUrl);
      } else {
        const outPath = path.join(dirs.characters, `${ch.id}.png`);
        const res = await generateKeyframeImage({
          prompt: charPrompt,
          imageModel: rel.project.imageModel,
          outputPath: outPath,
          demoLabel: `KARAKTER: ${ch.name}`,
          demoAccent: "#7c3aed",
        });
        if (res.demoMode) anyDemo = true;
        updateCharacterRef(ch.id, res.localPath, res.remoteUrl);
        addProjectCost(projectId, res.costUsd);
        if (!res.demoMode) {
          saveCachedAsset({
            promptHash: hash,
            kind: "char_ref",
            provider: "fal",
            model: rel.project.imageModel,
            localPath: res.localPath,
            remoteUrl: res.remoteUrl,
            costUsd: res.costUsd,
          });
        }
      }
    }

    const refreshedForChars = getProjectWithRelations(projectId)!;

    // 2. Türkçe Seslendirme (ElevenLabs) + kelime zamanlaması
    const fullNarrationText = refreshedForChars.scenes.map((s) => s.narrationText.trim()).join(" ");
    const allEmphasis = refreshedForChars.scenes.flatMap((s) => s.emphasisWords);
    const preset = refreshedForChars.project.brandPresetId
      ? getBrandPreset(refreshedForChars.project.brandPresetId)
      : null;

    const audioOut = path.join(dirs.audio, "narration.mp3");
    const ttsRes = await generateTurkishNarration({
      text: fullNarrationText,
      voiceId: preset?.voiceId || undefined,
      outputPath: audioOut,
      emphasisWords: allEmphasis,
    });
    if (ttsRes.demoMode) anyDemo = true;

    updateProjectFields(projectId, {
      narrationAudioPath: ttsRes.localPath,
      narrationWords: ttsRes.words,
    });
    addProjectCost(projectId, ttsRes.costUsd);
    alignScenesToNarrationWords(refreshedForChars.scenes, ttsRes.words);

    // 3. Sahne Keyframe'lerini paralel üret (max 3 eşzamanlı)
    const accents = ["#0ea5e9", "#f59e0b", "#8b5cf6", "#10b981", "#ec4899", "#3b82f6"];
    const scenesToGen = refreshedForChars.scenes.filter(
      (s) => s.sourceType === "ai_video" && (!s.keyframePath || !fs.existsSync(s.keyframePath))
    );

    const concurrency = 3;
    for (let i = 0; i < scenesToGen.length; i += concurrency) {
      const batch = scenesToGen.slice(i, i + concurrency);
      await Promise.all(
        batch.map(async (sc) => {
          const { prompt, primaryRefUrl } = buildConsistentImagePrompt(sc, refreshedForChars);
          const hash = computePromptHash({
            kind: "keyframe",
            prompt,
            ref: primaryRefUrl,
            model: refreshedForChars.project.imageModel,
          });
          const cached = findCachedAsset(hash);

          if (cached && fs.existsSync(cached.localPath)) {
            updateSceneFields(sc.id, {
              keyframePath: cached.localPath,
              keyframeUrl: cached.remoteUrl,
              status: "keyframe_ready",
            });
            return;
          }

          const outPath = path.join(dirs.keyframes, `scene_${sc.orderIndex + 1}_${sc.id}.png`);
          const res = await generateKeyframeImage({
            prompt,
            negativePrompt: refreshedForChars.project.styleBible?.negativePrompt,
            imageModel: refreshedForChars.project.imageModel,
            referenceImageUrl: primaryRefUrl,
            outputPath: outPath,
            demoLabel: `SAHNE ${sc.orderIndex + 1}`,
            demoAccent: accents[sc.orderIndex % accents.length],
          });

          if (res.demoMode) anyDemo = true;
          updateSceneFields(sc.id, {
            keyframePath: res.localPath,
            keyframeUrl: res.remoteUrl,
            status: "keyframe_ready",
            costUsd: Number((sc.costUsd + res.costUsd).toFixed(4)),
          });
          addProjectCost(projectId, res.costUsd);

          if (!res.demoMode) {
            saveCachedAsset({
              promptHash: hash,
              kind: "keyframe",
              provider: "fal",
              model: refreshedForChars.project.imageModel,
              localPath: res.localPath,
              remoteUrl: res.remoteUrl,
              costUsd: res.costUsd,
            });
          }
        })
      );
    }

    const finalRel = getProjectWithRelations(projectId)!;
    const timeline = buildProjectTimeline(finalRel);
    updateProjectFields(projectId, {
      timeline,
      state: "GATE_2_KEYFRAMES_AUDIO",
      errorMessage: null,
    });

    return { data: getProjectWithRelations(projectId)!, demoMode: anyDemo };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    updateProjectFields(projectId, { state: "ERROR", errorMessage: msg });
    throw err;
  }
}

export async function regenerateSingleSceneKeyframe(
  projectId: string,
  sceneId: string
): Promise<ProjectWithRelations> {
  const rel = getProjectWithRelations(projectId);
  if (!rel) throw new Error("Proje bulunamadı.");
  const scene = rel.scenes.find((s) => s.id === sceneId);
  if (!scene) throw new Error("Sahne bulunamadı.");

  const dirs = ensureProjectDirs(projectId);
  const { prompt, primaryRefUrl } = buildConsistentImagePrompt(scene, rel);
  const outPath = path.join(dirs.keyframes, `scene_${scene.orderIndex + 1}_${Date.now()}.png`);

  const res = await generateKeyframeImage({
    prompt,
    negativePrompt: rel.project.styleBible?.negativePrompt,
    imageModel: rel.project.imageModel,
    referenceImageUrl: primaryRefUrl,
    outputPath: outPath,
    demoLabel: `SAHNE ${scene.orderIndex + 1} (YENİ)`,
    demoAccent: "#f59e0b",
  });

  updateSceneFields(scene.id, {
    keyframePath: res.localPath,
    keyframeUrl: res.remoteUrl,
    videoPath: null, // Keyframe değiştiyse eski video geçersiz
    videoUrl: null,
    status: "keyframe_ready",
    costUsd: Number((scene.costUsd + res.costUsd).toFixed(4)),
  });
  addProjectCost(projectId, res.costUsd);

  const refreshed = getProjectWithRelations(projectId)!;
  updateProjectFields(projectId, { timeline: buildProjectTimeline(refreshed) });
  return getProjectWithRelations(projectId)!;
}

/** DURAK 3: Onaylı Keyframe'lerden Paralel Image-to-Video Üretimi */
export async function runGate3GenerateVideos(
  projectId: string
): Promise<{ data: ProjectWithRelations; demoMode: boolean }> {
  const rel = getProjectWithRelations(projectId);
  if (!rel) throw new Error("Proje bulunamadı.");

  const dirs = ensureProjectDirs(projectId);
  updateProjectFields(projectId, { state: "VIDEOS_GENERATING", errorMessage: null });

  let anyDemo = false;

  try {
    const scenesToVideo = rel.scenes.filter(
      (s) => s.sourceType === "ai_video" && (!s.videoPath || !fs.existsSync(s.videoPath))
    );

    const concurrency = 2;
    for (let i = 0; i < scenesToVideo.length; i += concurrency) {
      const batch = scenesToVideo.slice(i, i + concurrency);
      await Promise.all(
        batch.map(async (sc) => {
          const dur =
            sc.actualStartSec !== null && sc.actualEndSec !== null
              ? sc.actualEndSec - sc.actualStartSec
              : sc.targetDurationSec;

          const hash = computePromptHash({
            kind: "scene_video",
            model: sc.videoModel,
            keyframeUrl: sc.keyframeUrl,
            motion: sc.videoMotionPrompt,
            sfx: sc.ambientSfxPrompt,
          });
          const cached = findCachedAsset(hash);

          if (cached && fs.existsSync(cached.localPath)) {
            updateSceneFields(sc.id, {
              videoPath: cached.localPath,
              videoUrl: cached.remoteUrl,
              status: "video_ready",
            });
            return;
          }

          const outPath = path.join(dirs.videos, `scene_${sc.orderIndex + 1}_${sc.id}.mp4`);
          const res = await generateSceneVideo({
            model: sc.videoModel,
            keyframeUrl: sc.keyframeUrl,
            keyframeLocalPath: sc.keyframePath ?? "",
            motionPrompt: sc.videoMotionPrompt,
            ambientSfxPrompt: sc.ambientSfxPrompt,
            durationSec: dur,
            outputPath: outPath,
          });

          if (res.demoMode) anyDemo = true;
          updateSceneFields(sc.id, {
            videoPath: res.localPath,
            videoUrl: res.remoteUrl,
            hasNativeSfx: res.hasNativeSfx,
            status: "video_ready",
            costUsd: Number((sc.costUsd + res.costUsd).toFixed(4)),
          });
          addProjectCost(projectId, res.costUsd);

          if (!res.demoMode) {
            saveCachedAsset({
              promptHash: hash,
              kind: "scene_video",
              provider: "fal",
              model: sc.videoModel,
              localPath: res.localPath,
              remoteUrl: res.remoteUrl,
              costUsd: res.costUsd,
            });
          }
        })
      );
    }

    const refreshed = getProjectWithRelations(projectId)!;
    const timeline = buildProjectTimeline(refreshed);
    updateProjectFields(projectId, {
      timeline,
      state: "GATE_3_TIMELINE",
      errorMessage: null,
    });

    return { data: getProjectWithRelations(projectId)!, demoMode: anyDemo };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    updateProjectFields(projectId, { state: "ERROR", errorMessage: msg });
    throw err;
  }
}

export async function regenerateSingleSceneVideo(
  projectId: string,
  sceneId: string,
  modelOverride?: VideoModelId
): Promise<ProjectWithRelations> {
  const rel = getProjectWithRelations(projectId);
  if (!rel) throw new Error("Proje bulunamadı.");
  const scene = rel.scenes.find((s) => s.id === sceneId);
  if (!scene) throw new Error("Sahne bulunamadı.");

  const model = modelOverride ?? scene.videoModel;
  if (modelOverride) {
    updateSceneFields(scene.id, { videoModel: modelOverride });
  }

  const dirs = ensureProjectDirs(projectId);
  const dur =
    scene.actualStartSec !== null && scene.actualEndSec !== null
      ? scene.actualEndSec - scene.actualStartSec
      : scene.targetDurationSec;

  const outPath = path.join(dirs.videos, `scene_${scene.orderIndex + 1}_${Date.now()}.mp4`);
  const res = await generateSceneVideo({
    model,
    keyframeUrl: scene.keyframeUrl,
    keyframeLocalPath: scene.keyframePath ?? "",
    motionPrompt: scene.videoMotionPrompt,
    ambientSfxPrompt: scene.ambientSfxPrompt,
    durationSec: dur,
    outputPath: outPath,
  });

  updateSceneFields(scene.id, {
    videoPath: res.localPath,
    videoUrl: res.remoteUrl,
    hasNativeSfx: res.hasNativeSfx,
    status: "video_ready",
    costUsd: Number((scene.costUsd + res.costUsd).toFixed(4)),
  });
  addProjectCost(projectId, res.costUsd);

  const refreshed = getProjectWithRelations(projectId)!;
  updateProjectFields(projectId, { timeline: buildProjectTimeline(refreshed) });
  return getProjectWithRelations(projectId)!;
}

/** FİNAL RENDER: Remotion (1080x1920) + FFmpeg 3-Katmanlı Ses (-14 LUFS) + 3:4 & 9:16 Kapak */
export async function runFinalRender(
  projectId: string,
  requestOrigin?: string
): Promise<ProjectWithRelations> {
  const rel = getProjectWithRelations(projectId);
  if (!rel) throw new Error("Proje bulunamadı.");

  const ffmpegStatus = await checkFfmpegAvailability();
  if (!ffmpegStatus.available) {
    throw new Error(
      "Final MP4 render için FFmpeg bulunamadı. Mac terminalinde `brew install ffmpeg` çalıştırın veya .env.local içinde FFMPEG_PATH belirtin."
    );
  }

  const dirs = ensureProjectDirs(projectId);
  updateProjectFields(projectId, { state: "RENDERING", errorMessage: null });

  try {
    const timeline = buildProjectTimeline(rel);
    const visualOnlyMp4 = path.join(dirs.exports, "visual_remotion.mp4");
    const masterAudioM4a = path.join(dirs.exports, "master_audio_14lufs.m4a");
    const finalMp4 = path.join(dirs.exports, `final_${projectId}.mp4`);
    const cover9x16 = path.join(dirs.exports, "cover_9x16.jpg");
    const cover3x4 = path.join(dirs.exports, "cover_3x4.jpg");

    // 1. Remotion bundle & 1080x1920 görsel+kinetik altyazı render
    const { bundle } = await import("@remotion/bundler");
    const { renderMedia, selectComposition } = await import("@remotion/renderer");

    const entryCandidates = [
      path.resolve(process.cwd(), "packages", "remotion", "src", "index.ts"),
      path.resolve(process.cwd(), "..", "..", "packages", "remotion", "src", "index.ts"),
    ];
    const entryPoint = entryCandidates.find((p) => fs.existsSync(p));
    if (!entryPoint) {
      throw new Error("Remotion giriş dosyası bulunamadı (packages/remotion/src/index.ts).");
    }

    const serveUrl = await bundle({ entryPoint });
    const baseUrl = requestOrigin || process.env.STUDIO_INTERNAL_URL || "http://127.0.0.1:3000";

    // Remotion headless tarayıcının okuyabilmesi için göreceli /api/media yollarını tam URL yap
    const absoluteTimeline: TimelineSpec = {
      ...timeline,
      tracks: {
        ...timeline.tracks,
        visuals: timeline.tracks.visuals.map((v) => ({
          ...v,
          src: v.src.startsWith("/") ? `${baseUrl}${v.src}` : v.src,
          fallbackImageSrc: v.fallbackImageSrc?.startsWith("/")
            ? `${baseUrl}${v.fallbackImageSrc}`
            : v.fallbackImageSrc,
        })),
        narration: {
          ...timeline.tracks.narration,
          src: timeline.tracks.narration.src.startsWith("/")
            ? `${baseUrl}${timeline.tracks.narration.src}`
            : timeline.tracks.narration.src,
        },
      },
    };

    const composition = await selectComposition({
      serveUrl,
      id: "ShortVideo",
      inputProps: {
        timeline: absoluteTimeline,
        showSafeZone: false,
        includeAudio: false,
      },
    });

    await renderMedia({
      composition,
      serveUrl,
      codec: "h264",
      outputLocation: visualOnlyMp4,
      inputProps: {
        timeline: absoluteTimeline,
        showSafeZone: false,
        includeAudio: false,
      },
    });

    // 2. FFmpeg 3 Katmanlı Sinematik Ses Miksajı (-14 LUFS + Audio Ducking)
    const probedDur = (await probeMediaDurationSec(visualOnlyMp4)) ?? timeline.meta.durationSec;
    const sfxInputs = rel.scenes
      .filter((s) => Boolean(s.sfxPath && fs.existsSync(s.sfxPath)))
      .map((s) => ({
        filePath: s.sfxPath!,
        startSec: s.actualStartSec ?? 0,
        gainDb: s.sfxGainDb,
      }));

    if (rel.project.narrationAudioPath && fs.existsSync(rel.project.narrationAudioPath)) {
      await mixThreeLayerAudio({
        narrationPath: rel.project.narrationAudioPath,
        sfxTracks: sfxInputs,
        musicPath: rel.project.musicTrackPath,
        musicBaseGainDb: -22,
        duckingEnabled: true,
        totalDurationSec: probedDur,
        outputPath: masterAudioM4a,
      });

      await muxFinalVideoWithMasterAudio({
        videoPath: visualOnlyMp4,
        masterAudioPath: masterAudioM4a,
        outputPath: finalMp4,
      });
    } else {
      fs.copyFileSync(visualOnlyMp4, finalMp4);
    }

    // 3. 9:16 ve 3:4 Instagram profil kapağı çıkar
    await extractPlatformCovers({
      videoPath: finalMp4,
      cover9x16Path: cover9x16,
      cover3x4Path: cover3x4,
      atSec: 0.4,
    });

    updateProjectFields(projectId, {
      timeline,
      finalVideoPath: finalMp4,
      coverImagePath: cover9x16,
      cover3x4Path: cover3x4,
      state: "READY",
      errorMessage: null,
    });

    return getProjectWithRelations(projectId)!;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    updateProjectFields(projectId, { state: "ERROR", errorMessage: msg });
    throw err;
  }
}

/** YAYINLAMA: Cloudflare R2 + TikTok & Instagram Reels API */
export async function runPublishProject(
  projectId: string,
  params: {
    platforms: Array<"tiktok" | "instagram">;
    tiktokMode: "draft" | "direct";
    caption: string;
    hashtags: string[];
    isAiGenerated: boolean;
  }
): Promise<ProjectWithRelations> {
  const rel = getProjectWithRelations(projectId);
  if (!rel) throw new Error("Proje bulunamadı.");
  if (!rel.project.finalVideoPath || !fs.existsSync(rel.project.finalVideoPath)) {
    throw new Error("Önce final MP4 render alınmalıdır.");
  }

  updateProjectFields(projectId, { state: "PUBLISHING", errorMessage: null });

  try {
    // 1. Cloudflare R2'ye video ve kapağı yükle
    const videoUpload = await uploadFileToR2({
      localPath: rel.project.finalVideoPath,
      objectKey: buildR2Key(projectId, path.basename(rel.project.finalVideoPath)),
      contentType: "video/mp4",
    });

    let coverPublicUrl: string | null = null;
    if (rel.project.coverImagePath && fs.existsSync(rel.project.coverImagePath)) {
      const coverUpload = await uploadFileToR2({
        localPath: rel.project.coverImagePath,
        objectKey: buildR2Key(projectId, "cover_9x16.jpg"),
        contentType: "image/jpeg",
      });
      coverPublicUrl = coverUpload.publicUrl;
    }

    let anySuccess = false;

    for (const platform of params.platforms) {
      try {
        if (platform === "tiktok") {
          const tt = await publishToTikTok({
            videoPublicUrl: videoUpload.publicUrl,
            caption: params.caption,
            hashtags: params.hashtags,
            isAiGenerated: params.isAiGenerated,
            mode: params.tiktokMode,
          });
          createPublication({
            projectId,
            platform: "tiktok",
            mode: tt.mode,
            r2VideoUrl: videoUpload.publicUrl,
            r2CoverUrl: coverPublicUrl,
            caption: params.caption,
            hashtags: params.hashtags,
            isAiGenerated: params.isAiGenerated,
            status: tt.status,
            platformPostId: tt.publishId,
            responseJson: tt.raw,
          });
          anySuccess = true;
        } else if (platform === "instagram") {
          const ig = await publishToInstagramReels({
            videoPublicUrl: videoUpload.publicUrl,
            coverPublicUrl,
            caption: params.caption,
            hashtags: params.hashtags,
          });
          createPublication({
            projectId,
            platform: "instagram",
            mode: "direct",
            r2VideoUrl: videoUpload.publicUrl,
            r2CoverUrl: coverPublicUrl,
            caption: params.caption,
            hashtags: params.hashtags,
            isAiGenerated: params.isAiGenerated,
            status: ig.status,
            platformPostId: ig.mediaId,
            responseJson: ig.raw,
          });
          anySuccess = true;
        }
      } catch (platformErr) {
        createPublication({
          projectId,
          platform,
          mode: platform === "tiktok" ? params.tiktokMode : "direct",
          r2VideoUrl: videoUpload.publicUrl,
          r2CoverUrl: coverPublicUrl,
          caption: params.caption,
          hashtags: params.hashtags,
          isAiGenerated: params.isAiGenerated,
          status: "failed",
          errorMessage: platformErr instanceof Error ? platformErr.message : String(platformErr),
        });
      }
    }

    updateProjectFields(projectId, {
      state: anySuccess ? "PUBLISHED" : "READY",
      errorMessage: anySuccess ? null : "Seçilen platformlarda yayınlama hatası oluştu; detaylar yayın geçmişinde.",
    });

    return getProjectWithRelations(projectId)!;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    updateProjectFields(projectId, { state: "READY", errorMessage: msg });
    throw err;
  }
}
