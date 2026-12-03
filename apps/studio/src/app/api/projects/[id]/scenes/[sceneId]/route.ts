import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import {
  ensureProjectDirs,
  getProjectWithRelations,
  updateProjectFields,
  updateSceneFields,
  type VideoModelId,
} from "@studio/core";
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
