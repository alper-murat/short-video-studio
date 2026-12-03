import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import {
  ensureProjectDirs,
  getProjectWithRelations,
  updateProjectFields,
  updateSceneFields,
} from "@studio/core";
import { buildProjectTimeline } from "@/lib/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string; sceneId: string }> }
) {
  try {
    const { id, sceneId } = await context.params;
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Dosya bulunamadı" }, { status: 400 });
    }

    const dirs = ensureProjectDirs(id);
    const ext = path.extname(file.name).toLowerCase() || ".mp4";
    const isImage = [".png", ".jpg", ".jpeg", ".webp"].includes(ext);
    const outPath = path.join(dirs.uploads, `user_${sceneId}_${Date.now()}${ext}`);
    const bytes = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(outPath, bytes);

    if (isImage) {
      updateSceneFields(sceneId, {
        sourceType: "image_motion",
        keyframePath: outPath,
        videoPath: null,
        status: "keyframe_ready",
      });
    } else {
      updateSceneFields(sceneId, {
        sourceType: "user_clip",
        videoPath: outPath,
        status: "video_ready",
      });
    }

    const rel = getProjectWithRelations(id)!;
    updateProjectFields(id, { timeline: buildProjectTimeline(rel) });
    return NextResponse.json({ data: getProjectWithRelations(id) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Dosya yüklenemedi" },
      { status: 500 }
    );
  }
}
