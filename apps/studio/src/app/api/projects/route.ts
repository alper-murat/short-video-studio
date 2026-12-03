import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createProject,
  listBrandPresets,
  listProjects,
  LlmProviderIdSchema,
  ImageModelIdSchema,
  VideoModelIdSchema,
  CaptionStylePresetSchema,
} from "@studio/core";
import { runGate1GenerateScript } from "@/lib/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CreateProjectSchema = z.object({
  title: z.string().optional(),
  topic: z.string().min(3, "Konu en az 3 karakter olmalıdır"),
  targetDurationSec: z.number().int().min(15).max(120).optional().default(40),
  language: z.string().optional().default("tr"),
  brandPresetId: z.string().nullable().optional(),
  llmProvider: LlmProviderIdSchema.optional(),
  imageModel: ImageModelIdSchema.optional(),
  defaultVideoModel: VideoModelIdSchema.optional(),
  captionStyle: CaptionStylePresetSchema.optional(),
  autoGenerateScript: z.boolean().optional().default(true),
});

export async function GET() {
  return NextResponse.json({
    projects: listProjects(),
    presets: listBrandPresets(),
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = CreateProjectSchema.parse(body);
    const project = createProject(parsed);

    if (parsed.autoGenerateScript) {
      const scriptRes = await runGate1GenerateScript(project.id);
      return NextResponse.json(
        {
          project: scriptRes.data.project,
          demoMode: scriptRes.demoMode,
          providerUsed: scriptRes.providerUsed,
        },
        { status: 201 }
      );
    }

    return NextResponse.json({ project }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Proje oluşturulamadı";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
