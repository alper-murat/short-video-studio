import { NextRequest, NextResponse } from "next/server";
import { runGate3GenerateVideos } from "@/lib/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const result = await runGate3GenerateVideos(id);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Durak 3 hatası" },
      { status: 500 }
    );
  }
}
