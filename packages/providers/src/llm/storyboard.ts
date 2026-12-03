import {
  StoryboardSpecSchema,
  type LlmProviderId,
  type StoryboardSpec,
  type VideoModelId,
} from "@studio/core";

export interface GenerateStoryboardInput {
  topic: string;
  targetDurationSec: number;
  language: string;
  artDirection: string;
  defaultVideoModel: VideoModelId;
  llmProvider: LlmProviderId;
  revisionNotes?: string;
}

export interface GenerateStoryboardResult {
  storyboard: StoryboardSpec;
  providerUsed: string;
  demoMode: boolean;
  costUsd: number;
}

function buildSystemPrompt(input: GenerateStoryboardInput): string {
  const targetScenes = Math.max(5, Math.min(12, Math.round(input.targetDurationSec / 4.5)));

  return `Sen TikTok ve Instagram Reels için viral Türkçe hikayeleştirme videoları yöneten ödüllü bir kreatif yönetmen ve senaryo mimarısın.

GÖREVİN: Verilen konu hakkında izleyiciyi ilk 0.3–3 saniyede ekrana kilitleyen, görsel sürekliliği kusursuz ve tamamen JSON formatında bir Storyboard üretmek.

KRİTİK KURALLAR:
1. DİL: Anlatıcı metni ("narrationText"), "hookText", "title" ve "socialCopy" doğal, akıcı, sinematik TÜRKÇE olmalıdır. Asla "Merhaba arkadaşlar", "Bugün size..." gibi girişler yapma; doğrudan gerilimin veya şaşırtıcı gerçeğin ortasından başla!
2. GÖRSEL PROMPTLAR: "imagePrompt", "videoMotionPrompt", "ambientSfxPrompt" ve "styleBible" alanları yapay zeka görsel/video modellerinin en yüksek kalitede anlaması için İNGİLİZCE olmalıdır.
3. KARAKTER TUTARLILIĞI: Hikayedeki ana karakter(ler) için "characters" dizisinde yüz, yaş, saç, kıyafet ve sabit tanımlayıcı token'lar ("consistencyTokens") yaz ve her sahnedeki "imagePrompt" içinde bu karakter tarifini tutarlı kullan.
4. TEMPO & RETANSİYON:
   - Yaklaşık ${targetScenes} sahne üret (toplam ~${input.targetDurationSec} saniye).
   - Her sahne 3–5 saniye uzunluğunda olsun (her 2–4 saniyede görsel aksiyon değişimi).
   - Son sahne cümlesi ilk sahneye anlamca bağlanacak şekilde kesintisiz döngü ("loopBridgeNote") tasarla.
   - Her sahnede "emphasisWords" olarak Türkçe anlatımdan vurgulanacak 1-2 anahtar kelime seç.
5. ORTAM SFX KURALI: Her sahnenin "ambientSfxPrompt" alanında mutlaka "ambient sound effects only, strictly no speech, no dialogue, no music" ifadesini ekle.
6. VİDEO MODELİ ÖNERİSİ: Varsayılan video modeli "${input.defaultVideoModel}" olsun; insan yüzü yakın planlarında "kling_3", sinematik geniş sahne ve zengin ortam sesinde "veo_3_1", hızlı çok-sahnelli akışta "seedance_2_5" öner.
7. SADECE geçerli JSON döndür (markdown kod bloğu veya açıklama ekleme).

JSON ŞEMASI:
{
  "title": "string",
  "hookText": "string (ilk 3 saniye kanca cümlesi)",
  "loopBridgeNote": "string (son cümlenin başa nasıl bağlandığı)",
  "styleBible": {
    "artDirection": "string (English)",
    "colorPalette": "string (English)",
    "lightingAndLens": "string (English)",
    "negativePrompt": "string (English)"
  },
  "characters": [
    {
      "name": "string",
      "role": "string",
      "visualDescription": "string (English)",
      "wardrobe": "string (English)",
      "consistencyTokens": "string (English)"
    }
  ],
  "scenes": [
    {
      "orderIndex": 0,
      "narrationText": "string (Türkçe, kısa ve vurucu)",
      "emphasisWords": ["string"],
      "targetDurationSec": 4,
      "shotType": "close-up | wide shot | over-the-shoulder | macro",
      "cameraMovement": "slow cinematic push-in | tracking shot | subtle handheld",
      "imagePrompt": "string (English, vertical 9:16 composition, no text)",
      "videoMotionPrompt": "string (English, natural physical motion + camera movement)",
      "ambientSfxPrompt": "string (English, ambient sound effects only, strictly no speech, no dialogue, no music)",
      "characterNames": ["string"],
      "recommendedVideoModel": "kling_3 | veo_3_1 | seedance_2_5",
      "recommendedSourceType": "ai_video",
      "transitionIn": "cut | crossfade | zoom_in | whip_pan",
      "stockSearchQuery": "string (English short query for fallback stock B-roll)"
    }
  ],
  "socialCopy": {
    "tiktokCaption": "string (Türkçe)",
    "instagramCaption": "string (Türkçe)",
    "hashtags": ["#etiket1", "#etiket2"],
    "coverHeadline": "string (kapak için 2-4 kelimelik vurucu Türkçe başlık)"
  }
}`;
}

function buildUserPrompt(input: GenerateStoryboardInput): string {
  const rev = input.revisionNotes?.trim()
    ? `\n\nKULLANICI REVİZE NOTU (MUTLAKA UYGULA):\n${input.revisionNotes}`
    : "";
  return `KONU: ${input.topic}\nHEDEF SÜRE: ${input.targetDurationSec} saniye\nSANAT YÖNETİMİ STİLİ: ${input.artDirection}${rev}`;
}

function extractJsonObject(raw: string): unknown {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "");
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error("LLM çıktısında geçerli JSON nesnesi bulunamadı.");
  }
  return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
}

async function callGemini(systemPrompt: string, userPrompt: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-pro";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey!)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.75,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API hatası (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Gemini API boş yanıt döndürdü.");
  return text;
}

async function callClaude(systemPrompt: string, userPrompt: string): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  const model = process.env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-4-5-20250929";

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey!,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      temperature: 0.75,
      system: systemPrompt,
      messages: [{ role: "user", content: userPrompt }],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Claude API hatası (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    content?: Array<{ type: string; text?: string }>;
  };
  const text = data.content?.find((c) => c.type === "text")?.text;
  if (!text) throw new Error("Claude API boş yanıt döndürdü.");
  return text;
}

function buildDemoStoryboard(input: GenerateStoryboardInput): StoryboardSpec {
  const cleanTopic = input.topic.trim();
  return StoryboardSpecSchema.parse({
    title: `${cleanTopic.slice(0, 48)} — Sinematik Hikaye`,
    hookText: "Kimsenin fark etmediği o tek ayrıntı, bütün hikayeyi sonsuza dek değiştirdi.",
    loopBridgeNote: "Son cümledeki 've her şey o gece yeniden başladı' ifadesi açılış kancasına bağlanır.",
    styleBible: {
      artDirection: input.artDirection,
      colorPalette: "Deep midnight teal shadows, warm amber tungsten highlights, muted slate stone",
      lightingAndLens: "35mm anamorphic prime lens, shallow depth of field f/1.8, volumetric mist, cinematic rim light",
      negativePrompt: "text, subtitles, watermark, logo, blurry, distorted face, extra fingers, low resolution",
    },
    characters: [
      {
        name: "Kerem",
        role: "Ana Karakter / Gözlemci",
        visualDescription: "32-year-old Turkish man with sharp dark eyes, short tousled dark hair, subtle stubble, intense thoughtful expression",
        wardrobe: "Weathered dark charcoal wool trench coat over a black turtleneck sweater",
        consistencyTokens: "32yo Turkish man, short dark hair, charcoal wool coat, black turtleneck, expressive dark eyes",
      },
    ],
    scenes: [
      {
        orderIndex: 0,
        narrationText: "Kimsenin fark etmediği o tek ayrıntı, bütün hikayeyi sonsuza dek değiştirdi.",
        emphasisWords: ["tek ayrıntı", "sonsuza dek"],
        targetDurationSec: 4.5,
        shotType: "extreme close-up",
        cameraMovement: "dramatic slow push-in toward eyes",
        imagePrompt: `Vertical 9:16 cinematic frame, extreme close-up of Kerem (32yo Turkish man, short dark hair, charcoal wool coat) standing in rain-slicked Istanbul alley at night, neon amber reflection in his eyes, dramatic rain droplets, ${input.artDirection}`,
        videoMotionPrompt: "Slow intense push-in toward the man's eyes, subtle rain falling in slow motion, flickering warm street lamp reflections on wet coat, realistic blinking",
        ambientSfxPrompt: "heavy night rain on cobblestones, distant low thunder rumble, ambient sound effects only, strictly no speech, no dialogue, no music",
        characterNames: ["Kerem"],
        recommendedVideoModel: "kling_3",
        recommendedSourceType: "ai_video",
        transitionIn: "cut",
        stockSearchQuery: "rainy night city street moody",
      },
      {
        orderIndex: 1,
        narrationText: `Her şey ${cleanTopic} hakkında bulunan eski bir kayıtla başladı.`,
        emphasisWords: ["eski bir kayıtla"],
        targetDurationSec: 4.5,
        shotType: "macro insert shot",
        cameraMovement: "slow overhead tilt down",
        imagePrompt: `Vertical 9:16 macro shot of weathered leather journal and vintage brass key resting on a dark oak desk illuminated by a single warm desk lamp, floating dust motes, ${input.artDirection}`,
        videoMotionPrompt: "Camera glides smoothly across the weathered desk, warm lamp light gently flickers, tiny dust particles drift slowly through the amber light beam",
        ambientSfxPrompt: "old paper rustling softly, subtle wooden desk creak, quiet ticking clock, ambient sound effects only, strictly no speech, no dialogue, no music",
        characterNames: [],
        recommendedVideoModel: "veo_3_1",
        recommendedSourceType: "ai_video",
        transitionIn: "crossfade",
        stockSearchQuery: "vintage journal candle dark desk",
      },
      {
        orderIndex: 2,
        narrationText: "İlk bakışta sıradan görünüyordu; ama yakından baktığında zaman durmuş gibiydi.",
        emphasisWords: ["zaman durmuş"],
        targetDurationSec: 4.5,
        shotType: "over-the-shoulder",
        cameraMovement: "slow orbital pan right",
        imagePrompt: `Vertical 9:16 over-the-shoulder shot of Kerem (charcoal wool coat, black turtleneck) inspecting glowing archival photographs pinned to a dark studio wall, dramatic shadows, ${input.artDirection}`,
        videoMotionPrompt: "Smooth cinematic orbital pan around the man's shoulder as he leans closer to examine the archival photographs, subtle breathing and coat movement",
        ambientSfxPrompt: "low atmospheric room hum, soft footsteps on hardwood floor, ambient sound effects only, strictly no speech, no dialogue, no music",
        characterNames: ["Kerem"],
        recommendedVideoModel: "kling_3",
        recommendedSourceType: "ai_video",
        transitionIn: "cut",
        stockSearchQuery: "detective wall moody lighting",
      },
      {
        orderIndex: 3,
        narrationText: "Herkes kolay cevaba inandı. Gerçeği arayanlar ise bambaşka bir kapı açtı.",
        emphasisWords: ["Gerçeği arayanlar", "bambaşka bir kapı"],
        targetDurationSec: 4.5,
        shotType: "wide shot",
        cameraMovement: "cinematic forward tracking shot",
        imagePrompt: `Vertical 9:16 atmospheric wide shot of Kerem silhouette walking through a grand foggy historic stone archway glowing with warm golden light at the end of a dark corridor, ${input.artDirection}`,
        videoMotionPrompt: "Forward tracking shot following the man walking steadily into the misty illuminated stone corridor, swirling volumetric fog around his footsteps",
        ambientSfxPrompt: "echoing footsteps in stone hallway, soft wind draft through archway, ambient sound effects only, strictly no speech, no dialogue, no music",
        characterNames: ["Kerem"],
        recommendedVideoModel: "veo_3_1",
        recommendedSourceType: "ai_video",
        transitionIn: "zoom_in",
        stockSearchQuery: "foggy historic corridor light",
      },
      {
        orderIndex: 4,
        narrationText: "Peki sen olsaydın bu gerçeği saklar mıydın, yoksa dünyaya anlatır mıydın?",
        emphasisWords: ["saklar mıydın", "anlatır mıydın"],
        targetDurationSec: 4.5,
        shotType: "medium close-up",
        cameraMovement: "slow pull-back reveal",
        imagePrompt: `Vertical 9:16 dramatic medium close-up of Kerem turning directly toward camera under dramatic twilight skyline lights, sharp rim lighting, enigmatic expression, ${input.artDirection}`,
        videoMotionPrompt: "Slow cinematic pull-back as the man turns his gaze directly to the lens, city lights softly twinkling in bokeh background, wind gently moving hair and coat collar",
        ambientSfxPrompt: "gentle night breeze, subtle cinematic sub-bass swell fading out, ambient sound effects only, strictly no speech, no dialogue, no music",
        characterNames: ["Kerem"],
        recommendedVideoModel: "seedance_2_5",
        recommendedSourceType: "ai_video",
        transitionIn: "crossfade",
        stockSearchQuery: "night city skyline portrait",
      },
    ],
    socialCopy: {
      tiktokCaption: `${cleanTopic} — Sonuna kadar izleyenlerin fark ettiği detay neydi? Yorumlarda buluşalım 👇`,
      instagramCaption: `${cleanTopic}\n\nSiz olsaydınız ne yapardınız? Kaydedip arkadaşınıza göndermeyi unutmayın.`,
      hashtags: ["#hikaye", "#sinematik", "#shorts", "#reels", "#tiktoktürkiye"],
      coverHeadline: "O TEK AYRINTI",
    },
  });
}

export async function generateStoryboard(
  input: GenerateStoryboardInput
): Promise<GenerateStoryboardResult> {
  const systemPrompt = buildSystemPrompt(input);
  const userPrompt = buildUserPrompt(input);

  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const hasClaude = Boolean(process.env.ANTHROPIC_API_KEY?.trim());

  if (input.llmProvider === "claude" && hasClaude) {
    const raw = await callClaude(systemPrompt, userPrompt);
    const parsed = StoryboardSpecSchema.parse(extractJsonObject(raw));
    return { storyboard: parsed, providerUsed: "claude", demoMode: false, costUsd: 0.03 };
  }

  if (input.llmProvider === "gemini" && hasGemini) {
    const raw = await callGemini(systemPrompt, userPrompt);
    const parsed = StoryboardSpecSchema.parse(extractJsonObject(raw));
    return { storyboard: parsed, providerUsed: "gemini", demoMode: false, costUsd: 0.02 };
  }

  if (hasGemini) {
    const raw = await callGemini(systemPrompt, userPrompt);
    const parsed = StoryboardSpecSchema.parse(extractJsonObject(raw));
    return { storyboard: parsed, providerUsed: "gemini", demoMode: false, costUsd: 0.02 };
  }

  if (hasClaude) {
    const raw = await callClaude(systemPrompt, userPrompt);
    const parsed = StoryboardSpecSchema.parse(extractJsonObject(raw));
    return { storyboard: parsed, providerUsed: "claude", demoMode: false, costUsd: 0.03 };
  }

  return {
    storyboard: buildDemoStoryboard(input),
    providerUsed: "demo_storyboard",
    demoMode: true,
    costUsd: 0,
  };
}
