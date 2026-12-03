import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

function getRemotionCompositorDir(): string | null {
  const pkgName = `compositor-${process.platform}-${process.arch}`;
  const roots = [
    process.cwd(),
    path.resolve(process.cwd(), "..", ".."),
    path.resolve(process.cwd(), ".."),
  ];
  for (const root of roots) {
    const candidate = path.join(root, "node_modules", "@remotion", pkgName);
    if (fs.existsSync(path.join(candidate, "ffmpeg"))) {
      return candidate;
    }
  }
  return null;
}

function buildExecEnv(binPath: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  const dir = path.dirname(binPath);
  if (path.isAbsolute(binPath) && fs.existsSync(dir)) {
    if (process.platform === "darwin") {
      env.DYLD_LIBRARY_PATH = env.DYLD_LIBRARY_PATH
        ? `${dir}:${env.DYLD_LIBRARY_PATH}`
        : dir;
    } else if (process.platform === "linux") {
      env.LD_LIBRARY_PATH = env.LD_LIBRARY_PATH
        ? `${dir}:${env.LD_LIBRARY_PATH}`
        : dir;
    }
  }
  return env;
}

export function resolveFfmpegPath(): string | null {
  const remotionDir = getRemotionCompositorDir();
  const candidates = [
    process.env.FFMPEG_PATH?.trim(),
    "/opt/homebrew/bin/ffmpeg",
    "/usr/local/bin/ffmpeg",
    "/usr/bin/ffmpeg",
    remotionDir ? path.join(remotionDir, "ffmpeg") : null,
  ].filter((x): x is string => Boolean(x));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

export function resolveFfprobePath(): string | null {
  const remotionDir = getRemotionCompositorDir();
  const candidates = [
    process.env.FFPROBE_PATH?.trim(),
    "/opt/homebrew/bin/ffprobe",
    "/usr/local/bin/ffprobe",
    "/usr/bin/ffprobe",
    remotionDir ? path.join(remotionDir, "ffprobe") : null,
  ].filter((x): x is string => Boolean(x));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

export interface FfmpegCapabilities {
  available: boolean;
  ffmpegPath: string | null;
  version: string | null;
  hasVideoToolbox: boolean;
  isBundledRemotion: boolean;
  supportedFilters: string[];
}

export async function checkFfmpegAvailability(): Promise<FfmpegCapabilities> {
  const ffmpegPath = resolveFfmpegPath();
  if (!ffmpegPath) {
    return {
      available: false,
      ffmpegPath: null,
      version: null,
      hasVideoToolbox: false,
      isBundledRemotion: false,
      supportedFilters: [],
    };
  }

  try {
    const env = buildExecEnv(ffmpegPath);
    const { stdout } = await execFileAsync(ffmpegPath, ["-version"], { timeout: 5000, env });
    const firstLine = stdout.split("\n")[0] ?? null;
    const { stdout: encOut } = await execFileAsync(ffmpegPath, ["-encoders"], { timeout: 5000, env });
    const { stdout: fltOut } = await execFileAsync(ffmpegPath, ["-filters"], { timeout: 5000, env });

    const checkList = [
      "highpass",
      "acompressor",
      "sidechaincompress",
      "afade",
      "asplit",
      "amix",
      "adelay",
      "loudnorm",
      "silenceremove",
    ];
    const supportedFilters = checkList.filter((name) =>
      new RegExp(`\\b${name}\\b`).test(fltOut)
    );

    return {
      available: true,
      ffmpegPath,
      version: firstLine,
      hasVideoToolbox: encOut.includes("h264_videotoolbox"),
      isBundledRemotion: ffmpegPath.includes("@remotion"),
      supportedFilters,
    };
  } catch {
    return {
      available: false,
      ffmpegPath: null,
      version: null,
      hasVideoToolbox: false,
      isBundledRemotion: false,
      supportedFilters: [],
    };
  }
}

export async function runFfmpeg(args: string[]): Promise<{ stdout: string; stderr: string }> {
  const ffmpegPath = resolveFfmpegPath();
  if (!ffmpegPath) {
    throw new Error(
      "FFmpeg bulunamadı. Mac'te `brew install ffmpeg` çalıştırın veya .env.local içinde FFMPEG_PATH belirtin."
    );
  }
  return execFileAsync(ffmpegPath, args, {
    maxBuffer: 20 * 1024 * 1024,
    env: buildExecEnv(ffmpegPath),
  });
}

export async function probeMediaDurationSec(filePath: string): Promise<number | null> {
  const ffprobePath = resolveFfprobePath();
  if (!ffprobePath || !fs.existsSync(filePath)) return null;

  try {
    const { stdout } = await execFileAsync(
      ffprobePath,
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        filePath,
      ],
      { timeout: 10000, env: buildExecEnv(ffprobePath) }
    );
    const val = Number.parseFloat(stdout.trim());
    return Number.isFinite(val) ? Number(val.toFixed(3)) : null;
  } catch {
    return null;
  }
}
