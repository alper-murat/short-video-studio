import { NextRequest, NextResponse } from "next/server";
import {
  addSceneToProject,
  getProjectWithRelations,
  updateProjectFields,
} from "@studio/core";
import { buildProjectTimeline } from "@/lib/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json().catch(() => ({}))) as {
      afterOrderIndex?: number;
      sceneSummaryTr?: string;
      narrationText?: string;
      targetDurationSec?: number;
    };

    const scene = addSceneToProject(id, body);
    const rel = getProjectWithRelations(id);
    if (rel) {
      updateProjectFields(id, { timeline: buildProjectTimeline(rel) });
    }
    return NextResponse.json({ scene, data: getProjectWithRelations(id) }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sahne eklenemedi" },
      { status: 400 }
    );
  }
}
