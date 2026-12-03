import { NextRequest, NextResponse } from "next/server";
import { runGate1GenerateScript } from "@/lib/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json().catch(() => ({}))) as { revisionNotes?: string };
    const result = await runGate1GenerateScript(id, body.revisionNotes);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Durak 1 hatası" },
      { status: 500 }
    );
  }
}
