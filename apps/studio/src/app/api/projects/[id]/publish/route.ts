import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runPublishProject } from "@/lib/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PublishSchema = z.object({
  platforms: z.array(z.enum(["tiktok", "instagram"])).min(1),
  tiktokMode: z.enum(["draft", "direct"]).default("draft"),
  caption: z.string().min(1),
  hashtags: z.array(z.string()).default([]),
  isAiGenerated: z.boolean().default(true),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = PublishSchema.parse(await req.json());
    const data = await runPublishProject(id, body);
    return NextResponse.json({ data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Yayınlama hatası" },
      { status: 400 }
    );
  }
}
