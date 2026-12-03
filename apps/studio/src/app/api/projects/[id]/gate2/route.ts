import { NextRequest, NextResponse } from "next/server";
import { runGate2GenerateKeyframesAndAudio } from "@/lib/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const result = await runGate2GenerateKeyframesAndAudio(id);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Durak 2 hatası" },
      { status: 500 }
    );
  }
}
