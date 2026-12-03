import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import {
  addProjectCost,
  deleteSceneFromProject,
  ensureProjectDirs,
  getProjectWithRelations,
  reorderScene,
  updateProjectFields,
  updateSceneFields,
  type VideoModelId,
} from "@studio/core";
import { regenerateSingleSceneProposal } from "@studio/providers";
import {
  buildProjectTimeline,
  regenerateSingleSceneKeyframe,
  regenerateSingleSceneVideo,
} from "@/lib/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; sceneId: string }> }
) {
  try {
    const { id, sceneId } = await context.params;
    const body = (await req.json()) as Record<string, unknown>;

    if (body.action === "reorder" && (body.direction === "up" || body.direction === "down")) {
      reorderScene(id, sceneId, body.direction);
      const rel = getProjectWithRelations(id);
      if (rel) updateProjectFields(id, { timeline: buildProjectTimeline(rel) });
      return NextResponse.json({ data: getProjectWithRelations(id) });
    }

    if (body.action === "ai_propose_scene") {
      const rel = getProjectWithRelations(id);
      if (!rel) throw new Error("Proje bulunamadı.");
      const idx = rel.scenes.findIndex((s) => s.id === sceneId);
      if (idx === -1) throw new Error("Sahne bulunamadı.");
      const cur = rel.scenes[idx];

      const proposal = await regenerateSingleSceneProposal({
        mainStory: rel.project.topic,
        orderIndex: cur.orderIndex,
        currentScene: {
          sceneSummaryTr: cur.sceneSummaryTr,
          narrationText: cur.narrationText,
          imagePrompt: cur.imagePrompt,
          videoMotionPrompt: cur.videoMotionPrompt,
        },
        prevSceneNarration: rel.scenes[idx - 1]?.narrationText,
        nextSceneNarration: rel.scenes[idx + 1]?.narrationText,
        styleBible: rel.project.styleBible,
        characters: rel.characters,
        defaultVideoModel: rel.project.defaultVideoModel,
        llmProvider: rel.project.llmProvider,
        userInstruction: typeof body.instruction === "string" ? body.instruction : undefined,
      });

      const sc = proposal.scene;
      updateSceneFields(sceneId, {
        sceneSummaryTr: sc.sceneSummaryTr,
        narrationText: sc.narrationText,
        emphasisWords: sc.emphasisWords,
        targetDurationSec: sc.targetDurationSec,
        shotType: sc.shotType,
        cameraMovement: sc.cameraMovement,
        imagePrompt: sc.imagePrompt,
        videoMotionPrompt: sc.videoMotionPrompt,
        ambientSfxPrompt: sc.ambientSfxPrompt,
        characterNames: sc.characterNames,
        videoModel: sc.recommendedVideoModel,
        transitionIn: sc.transitionIn,
        stockSearchQuery: sc.stockSearchQuery ?? null,
        keyframePath: null,
        keyframeUrl: null,
        videoPath: null,
        videoUrl: null,
        status: "script_ready",
      });
      addProjectCost(id, proposal.costUsd);

      const refreshed = getProjectWithRelations(id)!;
      updateProjectFields(id, { timeline: buildProjectTimeline(refreshed) });
      return NextResponse.json({
        data: getProjectWithRelations(id),
        demoMode: proposal.demoMode,
      });
    }

    if (body.action === "regenerate_keyframe") {
      const data = await regenerateSingleSceneKeyframe(id, sceneId);
      return NextResponse.json({ data });
    }

    if (body.action === "regenerate_video") {
      const data = await regenerateSingleSceneVideo(
        id,
        sceneId,
        body.videoModel as VideoModelId | undefined
      );
      return NextResponse.json({ data });
    }

    if (body.action === "attach_stock_video" && typeof body.stockVideoUrl === "string") {
      const dirs = ensureProjectDirs(id);
      const res = await fetch(body.stockVideoUrl);
      if (!res.ok) throw new Error("Stok video indirilemedi.");
      const outPath = path.join(dirs.uploads, `stock_${sceneId}_${Date.now()}.mp4`);
      fs.writeFileSync(outPath, Buffer.from(await res.arrayBuffer()));

      updateSceneFields(sceneId, {
        sourceType: "stock_video",
        videoPath: outPath,
        videoUrl: body.stockVideoUrl,
        hasNativeSfx: false,
        status: "video_ready",
      });
      const rel = getProjectWithRelations(id)!;
      updateProjectFields(id, { timeline: buildProjectTimeline(rel) });
      return NextResponse.json({ data: getProjectWithRelations(id) });
    }

    const scene = updateSceneFields(sceneId, body);
    const rel = getProjectWithRelations(id);
    if (rel) {
      updateProjectFields(id, { timeline: buildProjectTimeline(rel) });
    }
    return NextResponse.json({ scene });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sahne güncellenemedi" },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string; sceneId: string }> }
) {
  try {
    const { id, sceneId } = await context.params;
    deleteSceneFromProject(id, sceneId);
    const rel = getProjectWithRelations(id);
    if (rel) {
      updateProjectFields(id, { timeline: buildProjectTimeline(rel) });
    }
    return NextResponse.json({ ok: true, data: getProjectWithRelations(id) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sahne silinemedi" },
      { status: 400 }
    );
  }
}
