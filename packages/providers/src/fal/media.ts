import fs from "node:fs";
import path from "node:path";
import {
  UNIT_COSTS_USD,
  type ImageModelId,
  type VideoModelId,
  type WordTimestamp,
} from "@studio/core";

const FAL_IMAGE_ENDPOINTS: Record<ImageModelId, string> = {
  flux_pro: process.env.FAL_FLUX_PRO_MODEL || "fal-ai/flux-pro/v1.1",
  flux_kontext: process.env.FAL_FLUX_KONTEXT_MODEL || "fal-ai/flux-pro/kontext",
  flux_schnell: process.env.FAL_FLUX_SCHNELL_MODEL || "fal-ai/flux/schnell",
};

const FAL_VIDEO_ENDPOINTS: Record<VideoModelId, string> = {
  kling_3: process.env.FAL_KLING_MODEL || "fal-ai/kling-video/v2.1/pro/image-to-video",
  veo_3_1: process.env.FAL_VEO_MODEL || "fal-ai/veo3.1/image-to-video",
  seedance_2_5: process.env.FAL_SEEDANCE_MODEL || "fal-ai/bytedance/seedance/v1.5/pro/image-to-video",
};

async function submitAndPollFal<T>(endpoint: string, payload: Record<string, unknown>): Promise<T> {
  const apiKey = process.env.FAL_KEY?.trim();
  if (!apiKey) throw new Error("FAL_KEY tanımlı değil.");

  const submitRes = await fetch(`https://queue.fal.run/${endpoint}`, {
    method: "POST",
    headers: {
      Authorization: `Key ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!submitRes.ok) {
    const errText = await submitRes.text();
    throw new Error(`fal.ai kuyruk hatası (${endpoint} - ${submitRes.status}): ${errText.slice(0, 350)}`);
  }

  const submitted = (await submitRes.json()) as {
    request_id?: string;
    status_url?: string;
    response_url?: string;
  };

  if (!submitted.status_url || !submitted.response_url) {
    return submitted as unknown as T;
  }

  const maxPolls = 180; // ~9 dakika (video modelleri için güvenli)
  for (let i = 0; i < maxPolls; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    const statusRes = await fetch(submitted.status_url, {
      headers: { Authorization: `Key ${apiKey}` },
    });
    if (!statusRes.ok) continue;
    const statusData = (await statusRes.json()) as { status?: string; error?: string };

    if (statusData.status === "COMPLETED") {
      const resultRes = await fetch(submitted.response_url, {
        headers: { Authorization: `Key ${apiKey}` },
      });
      if (!resultRes.ok) {
        throw new Error(`fal.ai sonuç alma hatası (${resultRes.status})`);
      }
      return (await resultRes.json()) as T;
    }

    if (statusData.status === "FAILED") {
      throw new Error(`fal.ai iş başarısız (${endpoint}): ${statusData.error ?? "bilinmeyen hata"}`);
    }
  }

  throw new Error(`fal.ai zaman aşımı (${endpoint})`);
}

async function downloadFile(url: string, targetPath: string): Promise<string> {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Dosya indirilemedi (${res.status}): ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(targetPath, buf);
  return targetPath;
}

function createDemoSvgPoster(title: string, subtitle: string, accent: string, targetPath: string): string {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const safeTitle = title.replace(/[<>&"]/g, "").slice(0, 42);
  const safeSub = subtitle.replace(/[<>&"]/g, "").slice(0, 95);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b1020"/>
      <stop offset="55%" stop-color="#132238"/>
      <stop offset="100%" stop-color="${accent}"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="38%" r="48%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1080" height="1920" fill="url(#bg)"/>
  <rect width="1080" height="1920" fill="url(#glow)"/>
  <rect x="80" y="280" width="920" height="920" rx="36" fill="#ffffff" fill-opacity="0.06" stroke="#ffffff" stroke-opacity="0.18" stroke-width="2"/>
  <text x="540" y="690" text-anchor="middle" fill="#ffffff" font-family="system-ui, -apple-system, sans-serif" font-size="56" font-weight="800">${safeTitle}</text>
  <text x="540" y="790" text-anchor="middle" fill="#cbd5e1" font-family="system-ui, -apple-system, sans-serif" font-size="30">${safeSub}</text>
  <text x="540" y="1090" text-anchor="middle" fill="#f59e0b" font-family="system-ui, -apple-system, sans-serif" font-size="26" font-weight="700">DEMO MODU — FAL_KEY EKLENDİĞİNDE GERÇEK AI ÜRETİR</text>
</svg>`;
  fs.writeFileSync(targetPath, svg, "utf8");
  return targetPath;
}

export interface GenerateKeyframeInput {
  prompt: string;
  negativePrompt?: string;
  imageModel: ImageModelId;
  referenceImageUrl?: string | null;
  outputPath: string;
  demoLabel?: string;
  demoAccent?: string;
}

export interface GenerateKeyframeResult {
  localPath: string;
  remoteUrl: string | null;
  costUsd: number;
  demoMode: boolean;
}

export async function generateKeyframeImage(
  input: GenerateKeyframeInput
): Promise<GenerateKeyframeResult> {
  if (!process.env.FAL_KEY?.trim()) {
    const svgPath = input.outputPath.replace(/\.(png|jpg|jpeg|webp)$/i, ".svg");
    createDemoSvgPoster(
      input.demoLabel || "SAHNE KEYFRAME",
      input.prompt,
      input.demoAccent || "#1e3a5f",
      svgPath
    );
    return { localPath: svgPath, remoteUrl: null, costUsd: 0, demoMode: true };
  }

  const useKontext = Boolean(input.referenceImageUrl) && input.imageModel === "flux_kontext";
  const endpoint = useKontext ? FAL_IMAGE_ENDPOINTS.flux_kontext : FAL_IMAGE_ENDPOINTS[input.imageModel];

  const payload: Record<string, unknown> = useKontext
    ? {
        prompt: input.prompt,
        image_url: input.referenceImageUrl,
        aspect_ratio: "9:16",
        output_format: "png",
      }
    : {
        prompt: input.prompt,
        image_size: { width: 1080, height: 1920 },
        num_images: 1,
        output_format: "png",
        safety_tolerance: "2",
      };

  const result = await submitAndPollFal<{ images?: Array<{ url: string }> }>(endpoint, payload);
  const remoteUrl = result.images?.[0]?.url;
  if (!remoteUrl) throw new Error("fal.ai görsel URL döndürmedi.");

  await downloadFile(remoteUrl, input.outputPath);
  return {
    localPath: input.outputPath,
    remoteUrl,
    costUsd: UNIT_COSTS_USD.image[input.imageModel],
    demoMode: false,
  };
}

export interface GenerateSceneVideoInput {
  model: VideoModelId;
  keyframeUrl: string | null;
  keyframeLocalPath: string;
  motionPrompt: string;
  ambientSfxPrompt: string;
  durationSec: number;
  outputPath: string;
}

export interface GenerateSceneVideoResult {
  localPath: string;
  remoteUrl: string | null;
  hasNativeSfx: boolean;
  costUsd: number;
  demoMode: boolean;
}

export async function generateSceneVideo(
  input: GenerateSceneVideoInput
): Promise<GenerateSceneVideoResult> {
  if (!process.env.FAL_KEY?.trim() || !input.keyframeUrl) {
    // Demo modunda veya keyframeUrl yoksa keyframe'i image_motion fallback olarak döndür
    return {
      localPath: input.keyframeLocalPath,
      remoteUrl: input.keyframeUrl,
      hasNativeSfx: false,
      costUsd: 0,
      demoMode: true,
    };
  }

  const endpoint = FAL_VIDEO_ENDPOINTS[input.model];
  const fullPrompt = `${input.motionPrompt}. Sound design: ${input.ambientSfxPrompt}`;
  const durationStr = input.durationSec > 5.5 ? "10" : "5";

  const payload: Record<string, unknown> =
    input.model === "veo_3_1"
      ? {
          prompt: fullPrompt,
          image_url: input.keyframeUrl,
          aspect_ratio: "9:16",
          duration: input.durationSec > 6 ? "8s" : "6s",
          generate_audio: true,
        }
      : {
          prompt: fullPrompt,
          image_url: input.keyframeUrl,
          duration: durationStr,
          aspect_ratio: "9:16",
        };

  const result = await submitAndPollFal<{ video?: { url: string } }>(endpoint, payload);
  const remoteUrl = result.video?.url;
  if (!remoteUrl) throw new Error(`fal.ai video URL döndürmedi (${input.model}).`);

  await downloadFile(remoteUrl, input.outputPath);
  const blocks = input.durationSec > 5.5 ? 2 : 1;
  return {
    localPath: input.outputPath,
    remoteUrl,
    hasNativeSfx: input.model === "veo_3_1" || input.model === "kling_3",
    costUsd: Number((UNIT_COSTS_USD.videoPer5Sec[input.model] * blocks).toFixed(4)),
    demoMode: false,
  };
}

export async function transcribeWithFalWhisperX(audioUrl: string, language = "tr"): Promise<WordTimestamp[]> {
  if (!process.env.FAL_KEY?.trim()) return [];

  const result = await submitAndPollFal<{
    chunks?: Array<{ text: string; timestamp: [number, number | null] }>;
  }>("fal-ai/whisper", {
    audio_url: audioUrl,
    language,
    chunk_level: "word",
    task: "transcribe",
  });

  return (result.chunks ?? [])
    .filter((c) => c.text.trim().length > 0 && Array.isArray(c.timestamp))
    .map((c) => ({
      text: c.text.trim(),
      startSec: Number((c.timestamp[0] ?? 0).toFixed(3)),
      endSec: Number((c.timestamp[1] ?? (c.timestamp[0] ?? 0) + 0.25).toFixed(3)),
      emphasis: false,
    }));
}
