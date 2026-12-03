import { NextRequest, NextResponse } from "next/server";
import { runFinalRender } from "@/lib/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const data = await runFinalRender(id, req.nextUrl.origin);
    return NextResponse.json({ data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Final render hatası" },
      { status: 500 }
    );
  }
}
