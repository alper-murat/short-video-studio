import { NextRequest, NextResponse } from "next/server";
import {
  deleteProject,
  estimateVideoStageCost,
  getProjectWithRelations,
  updateProjectFields,
} from "@studio/core";
import { buildProjectTimeline } from "@/lib/pipeline";
import { toMediaApiUrl } from "@/lib/media-url";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const rel = getProjectWithRelations(id);
  if (!rel) {
    return NextResponse.json({ error: "Proje bulunamadı" }, { status: 404 });
  }

  const videoCostEstimate = estimateVideoStageCost(
    rel.scenes.map((s) => ({
      sourceType: s.sourceType,
      videoModel: s.videoModel,
      targetDurationSec: s.targetDurationSec,
      hasCachedVideo: Boolean(s.videoPath),
    }))
  );

  const timeline = rel.scenes.length > 0 ? buildProjectTimeline(rel) : rel.project.timeline;

  return NextResponse.json({
    ...rel,
    timeline,
    videoCostEstimate,
    mediaUrls: {
      narration: toMediaApiUrl(rel.project.narrationAudioPath),
      finalVideo: toMediaApiUrl(rel.project.finalVideoPath),
      cover9x16: toMediaApiUrl(rel.project.coverImagePath),
      cover3x4: toMediaApiUrl(rel.project.cover3x4Path),
      characters: Object.fromEntries(
        rel.characters.map((c) => [c.id, toMediaApiUrl(c.refImagePath)])
      ),
      scenes: Object.fromEntries(
        rel.scenes.map((s) => [
          s.id,
          {
            keyframe: toMediaApiUrl(s.keyframePath),
            video: toMediaApiUrl(s.videoPath),
          },
        ])
      ),
    },
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await req.json();
  const updated = updateProjectFields(id, body);
  const rel = getProjectWithRelations(id);
  if (rel && rel.scenes.length > 0) {
    updateProjectFields(id, { timeline: buildProjectTimeline(rel) });
  }
  return NextResponse.json({ project: updated });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  deleteProject(id);
  return NextResponse.json({ ok: true });
}
