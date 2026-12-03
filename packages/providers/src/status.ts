export interface ProviderStatusItem {
  id: string;
  name: string;
  category: "llm" | "media_ai" | "audio" | "stock" | "storage" | "social";
  configured: boolean;
  requiredForLive: boolean;
  envVars: string[];
  description: string;
  signupUrl: string;
}

export function getProviderStatuses(): ProviderStatusItem[] {
  const has = (key: string) => Boolean(process.env[key]?.trim());

  return [
    {
      id: "gemini",
      name: "Google Gemini API",
      category: "llm",
      configured: has("GEMINI_API_KEY"),
      requiredForLive: true,
      envVars: ["GEMINI_API_KEY"],
      description: "Türkçe hikayeleştirme senaryosu, kanca/tempo planı ve JSON storyboard üretimi",
      signupUrl: "https://aistudio.google.com/apikey",
    },
    {
      id: "claude",
      name: "Anthropic Claude API",
      category: "llm",
      configured: has("ANTHROPIC_API_KEY"),
      requiredForLive: false,
      envVars: ["ANTHROPIC_API_KEY"],
      description: "Alternatif senaryo ve yaratıcı Türkçe hikaye yazım motoru",
      signupUrl: "https://console.anthropic.com/",
    },
    {
      id: "fal",
      name: "fal.ai Gateway",
      category: "media_ai",
      configured: has("FAL_KEY"),
      requiredForLive: true,
      envVars: ["FAL_KEY"],
      description: "Tek anahtarla FLUX (Keyframe), Kling 3.0, Veo 3.1, Seedance 2.x ve WhisperX",
      signupUrl: "https://fal.ai/dashboard/keys",
    },
    {
      id: "elevenlabs",
      name: "ElevenLabs",
      category: "audio",
      configured: has("ELEVENLABS_API_KEY"),
      requiredForLive: true,
      envVars: ["ELEVENLABS_API_KEY", "ELEVENLABS_DEFAULT_VOICE_ID"],
      description: "En doğal Türkçe anlatıcı sesi, ses klonlama ve ek ortam SFX üretimi",
      signupUrl: "https://elevenlabs.io/app/settings/api-keys",
    },
    {
      id: "pexels",
      name: "Pexels Video API (Ücretsiz)",
      category: "stock",
      configured: has("PEXELS_API_KEY"),
      requiredForLive: false,
      envVars: ["PEXELS_API_KEY"],
      description: "Hibrit sahnelerde ücretsiz 9:16 dikey stok B-roll araması",
      signupUrl: "https://www.pexels.com/api/",
    },
    {
      id: "r2",
      name: "Cloudflare R2",
      category: "storage",
      configured:
        has("R2_ACCOUNT_ID") &&
        has("R2_ACCESS_KEY_ID") &&
        has("R2_SECRET_ACCESS_KEY") &&
        has("R2_BUCKET_NAME") &&
        has("R2_PUBLIC_BASE_URL"),
      requiredForLive: true,
      envVars: [
        "R2_ACCOUNT_ID",
        "R2_ACCESS_KEY_ID",
        "R2_SECRET_ACCESS_KEY",
        "R2_BUCKET_NAME",
        "R2_PUBLIC_BASE_URL",
      ],
      description: "TikTok ve Instagram API'lerinin MP4 ve kapak çekmesi için sıfır egress depolama",
      signupUrl: "https://dash.cloudflare.com/",
    },
    {
      id: "tiktok",
      name: "TikTok Content Posting API",
      category: "social",
      configured: has("TIKTOK_ACCESS_TOKEN"),
      requiredForLive: false,
      envVars: ["TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET", "TIKTOK_ACCESS_TOKEN"],
      description: "Draft (Inbox) veya Direct Post ile otomatik TikTok paylaşımı + AIGC etiketi",
      signupUrl: "https://developers.tiktok.com/",
    },
    {
      id: "instagram",
      name: "Instagram Reels Graph API",
      category: "social",
      configured: has("INSTAGRAM_ACCESS_TOKEN") && has("INSTAGRAM_USER_ID"),
      requiredForLive: false,
      envVars: ["INSTAGRAM_ACCESS_TOKEN", "INSTAGRAM_USER_ID"],
      description: "Business/Creator hesabına otomatik Reels ve 3:4 kapak yayınlama",
      signupUrl: "https://developers.facebook.com/",
    },
  ];
}
