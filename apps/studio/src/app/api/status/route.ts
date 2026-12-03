import { NextResponse } from "next/server";
import { listBrandPresets } from "@studio/core";
import { getProviderStatuses } from "@studio/providers";
import { checkFfmpegAvailability } from "@studio/media-ffmpeg";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const [ffmpeg, providers, presets] = await Promise.all([
    checkFfmpegAvailability(),
    Promise.resolve(getProviderStatuses()),
    Promise.resolve(listBrandPresets()),
  ]);

  return NextResponse.json({
    ffmpeg,
    providers,
    presets,
    runtime: {
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
    },
  });
}
