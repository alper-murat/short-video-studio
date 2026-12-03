import type { ProjectState } from "../schemas/storyboard.ts";

export const ALLOWED_TRANSITIONS: Record<ProjectState, ProjectState[]> = {
  DRAFT: ["SCRIPT_GENERATING", "ERROR"],
  SCRIPT_GENERATING: ["GATE_1_SCRIPT", "ERROR"],
  GATE_1_SCRIPT: ["SCRIPT_GENERATING", "KEYFRAMES_AUDIO_GEN", "ERROR"],
  KEYFRAMES_AUDIO_GEN: ["GATE_2_KEYFRAMES_AUDIO", "GATE_1_SCRIPT", "ERROR"],
  GATE_2_KEYFRAMES_AUDIO: ["KEYFRAMES_AUDIO_GEN", "VIDEOS_GENERATING", "GATE_1_SCRIPT", "ERROR"],
  VIDEOS_GENERATING: ["GATE_3_TIMELINE", "GATE_2_KEYFRAMES_AUDIO", "ERROR"],
  GATE_3_TIMELINE: ["VIDEOS_GENERATING", "RENDERING", "GATE_2_KEYFRAMES_AUDIO", "ERROR"],
  RENDERING: ["READY", "GATE_3_TIMELINE", "ERROR"],
  READY: ["RENDERING", "PUBLISHING", "GATE_3_TIMELINE", "ERROR"],
  PUBLISHING: ["PUBLISHED", "READY", "ERROR"],
  PUBLISHED: ["PUBLISHING", "READY"],
  ERROR: [
    "DRAFT",
    "SCRIPT_GENERATING",
    "GATE_1_SCRIPT",
    "KEYFRAMES_AUDIO_GEN",
    "GATE_2_KEYFRAMES_AUDIO",
    "VIDEOS_GENERATING",
    "GATE_3_TIMELINE",
    "RENDERING",
    "READY",
  ],
};

export function canTransition(from: ProjectState, to: ProjectState): boolean {
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertTransition(from: ProjectState, to: ProjectState): void {
  if (!canTransition(from, to)) {
    throw new Error(`Geçersiz proje durum geçişi: ${from} -> ${to}`);
  }
}

export const STATE_LABELS_TR: Record<ProjectState, { label: string; gateNumber: number | null; description: string }> = {
  DRAFT: { label: "Taslak", gateNumber: null, description: "Konu ve ayarlar bekleniyor" },
  SCRIPT_GENERATING: { label: "Senaryo Üretiliyor", gateNumber: 1, description: "LLM storyboard ve karakter incili yazıyor" },
  GATE_1_SCRIPT: { label: "Durak 1: Senaryo Onayı", gateNumber: 1, description: "Senaryo, kanca ve karakter planını gözden geçirin" },
  KEYFRAMES_AUDIO_GEN: { label: "Görsel & Ses Üretiliyor", gateNumber: 2, description: "FLUX keyframe görselleri ve ElevenLabs Türkçe ses hazırlanıyor" },
  GATE_2_KEYFRAMES_AUDIO: { label: "Durak 2: Keyframe & Ses Onayı", gateNumber: 2, description: "Sahne karelerini, sesi ve AI video maliyetini onaylayın" },
  VIDEOS_GENERATING: { label: "AI Videolar Üretiliyor", gateNumber: 3, description: "Onaylı kareler paralel Image-to-Video ile canlandırılıyor" },
  GATE_3_TIMELINE: { label: "Durak 3: Canlı Önizleme", gateNumber: 3, description: "Remotion Player ile altyazı, ses ve güvenli alanı kontrol edin" },
  RENDERING: { label: "Final Render Alınıyor", gateNumber: 4, description: "3 katmanlı ses miksajı (-14 LUFS) ve 9:16 H.264 encode" },
  READY: { label: "Yayına Hazır", gateNumber: 4, description: "MP4 ve kapaklar hazır, TikTok/Instagram'a gönderilebilir" },
  PUBLISHING: { label: "Yayınlanıyor", gateNumber: 4, description: "Cloudflare R2 yükleme ve sosyal medya API gönderimi" },
  PUBLISHED: { label: "Yayınlandı", gateNumber: 4, description: "Seçili platformlara gönderim tamamlandı" },
  ERROR: { label: "Hata", gateNumber: null, description: "Son adımda hata oluştu, önbellek korunarak tekrar denenebilir" },
};
