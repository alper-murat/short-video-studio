import fs from "node:fs";
import path from "node:path";
import { checkFfmpegAvailability, runFfmpeg } from "./binary.ts";

export interface SfxTrackInput {
  filePath: string;
  startSec: number;
  gainDb?: number;
}

export interface ThreeLayerMixInput {
  /** Katman 1: ElevenLabs Türkçe anlatıcı */
  narrationPath: string;
  /** Katman 2: Ortam SFX (AI video native ses veya ElevenLabs SFX) */
  sfxTracks?: SfxTrackInput[];
  /** Katman 3: Fon müziği (opsiyonel) */
  musicPath?: string | null;
  musicBaseGainDb?: number;
  duckingEnabled?: boolean;
  totalDurationSec: number;
  outputPath: string;
}

/**
 * 3 Katmanlı Sinematik Ses Miksaj Motoru:
 * - Tam FFmpeg kuruluysa: HPF 80Hz + acompressor + sidechaincompress audio ducking + afade + EBU R128 -14 LUFS
 * - Remotion yerleşik FFmpeg kullanılıyorsa: aformat + volume + adelay + amix + EBU R128 -14 LUFS
 */
export async function mixThreeLayerAudio(input: ThreeLayerMixInput): Promise<string> {
  fs.mkdirSync(path.dirname(input.outputPath), { recursive: true });

  const caps = await checkFfmpegAvailability();
  const has = (name: string) => caps.supportedFilters.includes(name);

  const canFullPolish = has("highpass") && has("acompressor");
  const canSidechain = has("sidechaincompress") && has("asplit");
  const canFade = has("afade");

  const args: string[] = ["-y", "-i", input.narrationPath];
  const filterParts: string[] = [];

  const hasMusic = Boolean(input.musicPath && fs.existsSync(input.musicPath));
  const validSfx = (input.sfxTracks ?? []).filter((s) => fs.existsSync(s.filePath));
  const useDucking = hasMusic && input.duckingEnabled !== false && canSidechain;

  // Katman 1: Anlatıcı
  const narrChain = canFullPolish
    ? "aformat=sample_rates=48000:channel_layouts=stereo,highpass=f=80,acompressor=threshold=-18dB:ratio=2.5:attack=10:release=120"
    : "aformat=sample_rates=48000:channel_layouts=stereo";

  if (useDucking) {
    filterParts.push(`[0:a]${narrChain},asplit=2[narr_mix][narr_sc]`);
  } else {
    filterParts.push(`[0:a]${narrChain}[narr_mix]`);
  }

  const mixInputs: string[] = ["[narr_mix]"];
  let inputIdx = 1;

  // Katman 2: Ortam SFX
  for (const sfx of validSfx) {
    args.push("-i", sfx.filePath);
    const delayMs = Math.max(0, Math.round(sfx.startSec * 1000));
    const gainDb = sfx.gainDb ?? -18;
    const tag = `sfx_${inputIdx}`;
    filterParts.push(
      `[${inputIdx}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=${gainDb}dB,adelay=${delayMs}|${delayMs}[${tag}]`
    );
    mixInputs.push(`[${tag}]`);
    inputIdx += 1;
  }

  // Katman 3: Fon Müziği + Sidechain Ducking
  if (hasMusic && input.musicPath) {
    args.push("-stream_loop", "-1", "-i", input.musicPath);
    const musicGainDb = useDucking
      ? (input.musicBaseGainDb ?? -22)
      : (input.musicBaseGainDb ?? -24);
    const fadeStart = Math.max(0.5, input.totalDurationSec - 1.5);
    const fadeSegment = canFade
      ? `,afade=t=in:st=0:d=0.6,afade=t=out:st=${fadeStart.toFixed(2)}:d=1.4`
      : "";

    if (useDucking) {
      filterParts.push(
        `[${inputIdx}:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:${input.totalDurationSec.toFixed(2)},volume=${musicGainDb}dB${fadeSegment}[music_pre]`,
        `[music_pre][narr_sc]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=350[music_ducked]`
      );
      mixInputs.push("[music_ducked]");
    } else {
      filterParts.push(
        `[${inputIdx}:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:${input.totalDurationSec.toFixed(2)},volume=${musicGainDb}dB${fadeSegment}[music_plain]`
      );
      mixInputs.push("[music_plain]");
    }
  }

  // Final EBU R128 -14 LUFS mastering
  const loudnormSuffix = has("loudnorm") ? ",loudnorm=I=-14:TP=-1.0:LRA=11" : "";
  if (mixInputs.length === 1) {
    filterParts.push(
      has("loudnorm")
        ? `${mixInputs[0]}loudnorm=I=-14:TP=-1.0:LRA=11[master]`
        : `${mixInputs[0]}volume=0dB[master]`
    );
  } else {
    filterParts.push(
      `${mixInputs.join("")}amix=inputs=${mixInputs.length}:duration=longest:dropout_transition=2:normalize=0${loudnormSuffix}[master]`
    );
  }

  args.push(
    "-filter_complex",
    filterParts.join(";"),
    "-map",
    "[master]",
    "-t",
    input.totalDurationSec.toFixed(2),
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-ar",
    "48000",
    "-f",
    "mp4",
    input.outputPath
  );

  await runFfmpeg(args);
  return input.outputPath;
}

/**
 * Anlatıcı sesindeki > 350ms ölü sessizlikleri kırpar (silenceremove destekliyse).
 */
export async function trimDeadAir(inputPath: string, outputPath: string): Promise<string> {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const caps = await checkFfmpegAvailability();
  if (!caps.supportedFilters.includes("silenceremove")) {
    fs.copyFileSync(inputPath, outputPath);
    return outputPath;
  }

  await runFfmpeg([
    "-y",
    "-i",
    inputPath,
    "-af",
    "silenceremove=stop_periods=-1:stop_duration=0.35:stop_threshold=-42dB",
    outputPath,
  ]);
  return outputPath;
}
