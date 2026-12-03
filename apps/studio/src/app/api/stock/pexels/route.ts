import { NextRequest, NextResponse } from "next/server";
import { searchPexelsPortraitVideos } from "@studio/providers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const q = req.nextUrl.searchParams.get("q")?.trim();
    if (!q) {
      return NextResponse.json({ items: [], configured: Boolean(process.env.PEXELS_API_KEY) });
    }
    const result = await searchPexelsPortraitVideos(q, 6);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Pexels arama hatası" },
      { status: 500 }
    );
  }
}
