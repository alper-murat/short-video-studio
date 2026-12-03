import fs from "node:fs";
import path from "node:path";
import { checkFfmpegAvailability, runFfmpeg } from "./binary.ts";

/**
 * Herhangi bir dikey/yatay videoyu 1080x1920 30fps standart forma getirir ve hedef süreye kırpar.
 */
export async function normalizeVerticalClip(params: {
  inputPath: string;
  outputPath: string;
  durationSec: number;
  stripAudio?: boolean;
}): Promise<string> {
  fs.mkdirSync(path.dirname(params.outputPath), { recursive: true });
  const env = await checkFfmpegAvailability();
  const vCodec = env.hasVideoToolbox ? "h264_videotoolbox" : "libx264";
  const qualityArgs = env.hasVideoToolbox ? ["-b:v", "8M"] : ["-preset", "fast", "-crf", "18"];

  const args = [
    "-y",
    "-i",
    params.inputPath,
    "-t",
    params.durationSec.toFixed(2),
    "-vf",
    "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p",
    "-c:v",
    vCodec,
    ...qualityArgs,
    ...(params.stripAudio ? ["-an"] : ["-c:a", "aac", "-b:a", "192k"]),
    "-movflags",
    "+faststart",
    params.outputPath,
  ];

  await runFfmpeg(args);
  return params.outputPath;
}

/**
 * Remotion video çıktısı ile 3 katmanlı master ses dosyasını (AAC -14 LUFS) birleştirir.
 */
export async function muxFinalVideoWithMasterAudio(params: {
  videoPath: string;
  masterAudioPath: string;
  outputPath: string;
}): Promise<string> {
  fs.mkdirSync(path.dirname(params.outputPath), { recursive: true });
  await runFfmpeg([
    "-y",
    "-i",
    params.videoPath,
    "-i",
    params.masterAudioPath,
    "-map",
    "0:v:0",
    "-map",
    "1:a:0",
    "-c:v",
    "copy",
    "-c:a",
    "copy",
    "-shortest",
    "-movflags",
    "+faststart",
    params.outputPath,
  ]);
  return params.outputPath;
}

/**
 * Final MP4'ten hem 9:16 Reels kapağı hem de Instagram profil ızgarası için 3:4 merkezli kapak çıkarır.
 */
export async function extractPlatformCovers(params: {
  videoPath: string;
  cover9x16Path: string;
  cover3x4Path: string;
  atSec?: number;
}): Promise<{ cover9x16Path: string; cover3x4Path: string }> {
  const ts = (params.atSec ?? 0.5).toFixed(2);
  fs.mkdirSync(path.dirname(params.cover9x16Path), { recursive: true });
  fs.mkdirSync(path.dirname(params.cover3x4Path), { recursive: true });

  await runFfmpeg([
    "-y",
    "-ss",
    ts,
    "-i",
    params.videoPath,
    "-vframes",
    "1",
    "-q:v",
    "2",
    params.cover9x16Path,
  ]);

  // 1080x1920 merkezinden 1080x1440 (3:4) Instagram grid kapağı kırp
  try {
    await runFfmpeg([
      "-y",
      "-i",
      params.cover9x16Path,
      "-vf",
      "crop=1080:1440:0:240",
      "-q:v",
      "2",
      params.cover3x4Path,
    ]);
  } catch {
    fs.copyFileSync(params.cover9x16Path, params.cover3x4Path);
  }

  return {
    cover9x16Path: params.cover9x16Path,
    cover3x4Path: params.cover3x4Path,
  };
}
