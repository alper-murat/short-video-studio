import {
  StoryboardSceneSchema,
  StoryboardSpecSchema,
  type CharacterSpec,
  type LlmProviderId,
  type StoryboardScene,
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

GÖREVİN: Kullanıcının verdiği ANA HİKAYEYİ (kısa fikir veya tam hikaye metni olabilir) TikTok/Reels ritmine uygun 3–5 saniyelik görsel sahnelere bölmek, her sahne için Türkçe sahne önerisi ("sceneSummaryTr"), vurucu Türkçe anlatıcı metni ve İngilizce görsel/video/SFX promptları üretmek.

KRİTİK KURALLAR:
1. ANA HİKAYEYE SADAKAT & DİL: Kullanıcı tam bir ana hikaye verdiyse olay örgüsünü ve ana mesajı koruyarak görsel sahnelere böl; kısa bir fikir verdiyse sürükleyici şekilde hikayeleştir. "sceneSummaryTr", "narrationText", "hookText", "title" ve "socialCopy" doğal, akıcı, sinematik TÜRKÇE olmalıdır. Asla "Merhaba arkadaşlar", "Bugün size..." gibi girişler yapma; doğrudan gerilimin veya şaşırtıcı gerçeğin ortasından başla!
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
      "sceneSummaryTr": "string (Kullanıcının sahneyi hemen gözünde canlandırması için 1-2 cümlelik Türkçe sahne ve kamera önerisi)",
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
  // Kullanıcı birden fazla cümlelik ana hikaye girdiyse kendi cümlelerini sahnelere böl
  const rawSentences = cleanTopic
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);

  const shotTemplates = [
    {
      summaryTr: "Açılış kancası: Yağmurlu gece atmosferinde karaktere dramatik yakın plan ve gözlere doğru yavaş kamera yaklaşması.",
      shotType: "extreme close-up",
      cameraMovement: "dramatic slow push-in toward eyes",
      model: "kling_3" as VideoModelId,
      transition: "cut" as const,
      visualHint: "extreme close-up portrait of protagonist in moody atmospheric lighting, intense gaze",
      motionHint: "Slow intense push-in toward subject's eyes, realistic blinking, atmospheric particles drifting",
      sfxHint: "deep moody atmospheric tension, soft night wind, ambient sound effects only, strictly no speech, no dialogue, no music",
    },
    {
      summaryTr: "Detay sahnesi: Hikayenin kırılma noktasını simgeleyen obje/mekana makro kamera kayması ve sıcak ışık vurgusu.",
      shotType: "macro insert shot",
      cameraMovement: "slow overhead glide",
      model: "veo_3_1" as VideoModelId,
      transition: "crossfade" as const,
      visualHint: "cinematic macro insert shot of key symbolic artifact and environment details with volumetric light",
      motionHint: "Smooth macro camera glide over textured details, warm light subtly flickering, floating dust motes",
      sfxHint: "subtle textured foley ambience, quiet suspenseful room tone, ambient sound effects only, strictly no speech, no dialogue, no music",
    },
    {
      summaryTr: "Gelişme sahnesi: Omuz üstü çekimle karakterin ortamı incelemesi ve gerilimin tırmanması.",
      shotType: "over-the-shoulder",
      cameraMovement: "slow orbital pan right",
      model: "kling_3" as VideoModelId,
      transition: "cut" as const,
      visualHint: "over-the-shoulder cinematic framing of protagonist discovering crucial clues in shadowed room",
      motionHint: "Smooth orbital pan around shoulder as protagonist reacts subtly, realistic natural movement",
      sfxHint: "soft footsteps, subtle ambient rustle, ambient sound effects only, strictly no speech, no dialogue, no music",
    },
    {
      summaryTr: "Doruk sahnesi: Geniş sinematik açıyla sisli/ışıklı mekanda ileri takip çekimi.",
      shotType: "wide shot",
      cameraMovement: "cinematic forward tracking shot",
      model: "veo_3_1" as VideoModelId,
      transition: "zoom_in" as const,
      visualHint: "epic atmospheric wide shot showing protagonist silhouette moving toward dramatic glowing horizon",
      motionHint: "Forward cinematic tracking shot with swirling fog and rich depth parallax",
      sfxHint: "echoing footsteps, cinematic low wind swell, ambient sound effects only, strictly no speech, no dialogue, no music",
    },
    {
      summaryTr: "Kapanış & Döngü: Kameraya dönen etkileyici orta yakın plan ve izleyicide merak bırakan yavaş geri çekilme.",
      shotType: "medium close-up",
      cameraMovement: "slow pull-back reveal",
      model: "seedance_2_5" as VideoModelId,
      transition: "crossfade" as const,
      visualHint: "dramatic medium close-up under twilight rim lighting, bokeh city lights, enigmatic expression",
      motionHint: "Slow cinematic pull-back reveal as subject turns toward lens, soft wind moving coat and hair",
      sfxHint: "gentle night breeze fading into silence, ambient sound effects only, strictly no speech, no dialogue, no music",
    },
  ];

  const narrations =
    rawSentences.length >= 3
      ? rawSentences.slice(0, 10)
      : [
          "Kimsenin fark etmediği o tek ayrıntı, bütün hikayeyi sonsuza dek değiştirdi.",
          `Her şey ${cleanTopic} ile ilgili beklenmedik bir keşifle başladı.`,
          "İlk bakışta sıradan görünüyordu; ama yakından baktığında zaman durmuş gibiydi.",
          "Herkes kolay cevaba inandı. Gerçeği arayanlar ise bambaşka bir kapı açtı.",
          "Peki sen olsaydın bu gerçeği saklar mıydın, yoksa dünyaya anlatır mıydın?",
        ];

  const scenes = narrations.map((text, idx) => {
    const tpl = shotTemplates[idx % shotTemplates.length];
    const words = text.split(/\s+/).filter((w) => w.length > 4);
    const emphasis = words.slice(0, 2);
    return {
      orderIndex: idx,
      sceneSummaryTr: `${tpl.summaryTr} (Anlatı odağı: "${text.slice(0, 65)}${text.length > 65 ? "..." : ""}")`,
      narrationText: text,
      emphasisWords: emphasis,
      targetDurationSec: Math.min(6, Math.max(3, Math.round(text.split(/\s+/).length / 2.6))),
      shotType: tpl.shotType,
      cameraMovement: tpl.cameraMovement,
      imagePrompt: `Vertical 9:16 cinematic frame, ${tpl.visualHint}, story context: ${text.slice(0, 110)}, ${input.artDirection}`,
      videoMotionPrompt: tpl.motionHint,
      ambientSfxPrompt: tpl.sfxHint,
      characterNames: idx === 1 ? [] : ["Ana Karakter"],
      recommendedVideoModel: tpl.model,
      recommendedSourceType: "ai_video" as const,
      transitionIn: tpl.transition,
      stockSearchQuery: "cinematic moody dark street",
    };
  });

  return StoryboardSpecSchema.parse({
    title: `${cleanTopic.split(/[.!?\n]/)[0].slice(0, 52)} — Hikaye`,
    hookText: narrations[0],
    loopBridgeNote: "Son sahnedeki vurucu kapanış açılış kancasına bağlanacak şekilde kurgulandı.",
    styleBible: {
      artDirection: input.artDirection,
      colorPalette: "Deep midnight teal shadows, warm amber tungsten highlights, muted slate stone",
      lightingAndLens: "35mm anamorphic prime lens, shallow depth of field f/1.8, volumetric mist, cinematic rim light",
      negativePrompt: "text, subtitles, watermark, logo, blurry, distorted face, extra fingers, low resolution",
    },
    characters: [
      {
        name: "Ana Karakter",
        role: "Hikaye Kahramanı",
        visualDescription: "32-year-old Turkish protagonist with expressive dark eyes, natural cinematic lighting, subtle intensity",
        wardrobe: "Weathered dark charcoal wool coat over a black turtleneck sweater",
        consistencyTokens: "32yo Turkish protagonist, dark expressive eyes, charcoal wool coat, black turtleneck",
      },
    ],
    scenes,
    socialCopy: {
      tiktokCaption: `${cleanTopic.slice(0, 120)} — Sence hikayenin kırılma noktası neresiydi? 👇`,
      instagramCaption: `${cleanTopic.slice(0, 180)}\n\nKaydedip bir arkadaşına göndermeyi unutma.`,
      hashtags: ["#hikaye", "#sinematik", "#shorts", "#reels", "#tiktoktürkiye"],
      coverHeadline: "O TEK AYRINTI",
    },
  });
}

export interface RegenerateSingleSceneInput {
  mainStory: string;
  orderIndex: number;
  currentScene: {
    sceneSummaryTr: string;
    narrationText: string;
    imagePrompt: string;
    videoMotionPrompt: string;
  };
  prevSceneNarration?: string;
  nextSceneNarration?: string;
  styleBible: StoryboardSpec["styleBible"] | null;
  characters: CharacterSpec[];
  defaultVideoModel: VideoModelId;
  llmProvider: LlmProviderId;
  userInstruction?: string;
}

export async function regenerateSingleSceneProposal(
  input: RegenerateSingleSceneInput
): Promise<{ scene: StoryboardScene; demoMode: boolean; costUsd: number }> {
  const instruction =
    input.userInstruction?.trim() ||
    "Mevcut sahne önerisini beğenmedim; hikayenin bu noktası için bambaşka, daha sinematik ve dikkat çekici alternatif bir sahne öner.";

  const systemPrompt = `Sen kısa video (9:16 TikTok/Reels) kreatif yönetmenisin.
Kullanıcı ana hikayenin ${input.orderIndex + 1}. sahnesini değiştirmek istiyor.
SADECE bu tek sahne için geçerli JSON döndür (markdown bloğu ekleme).
"sceneSummaryTr" ve "narrationText" TÜRKÇE; "imagePrompt", "videoMotionPrompt", "ambientSfxPrompt" İNGİLİZCE olmalıdır.
"ambientSfxPrompt" mutlaka "ambient sound effects only, strictly no speech, no dialogue, no music" içermelidir.

JSON ŞEMASI:
{
  "orderIndex": ${input.orderIndex},
  "sceneSummaryTr": "string (Türkçe net sahne önerisi)",
  "narrationText": "string (Türkçe anlatıcı cümlesi)",
  "emphasisWords": ["string"],
  "targetDurationSec": 4,
  "shotType": "string",
  "cameraMovement": "string",
  "imagePrompt": "string (English, vertical 9:16, no text)",
  "videoMotionPrompt": "string (English)",
  "ambientSfxPrompt": "string (English)",
  "characterNames": ["string"],
  "recommendedVideoModel": "kling_3 | veo_3_1 | seedance_2_5",
  "recommendedSourceType": "ai_video",
  "transitionIn": "cut | crossfade | zoom_in | whip_pan",
  "stockSearchQuery": "string (English)"
}`;

  const userPrompt = `ANA HİKAYE: ${input.mainStory}
STİL İNCİLİ: ${JSON.stringify(input.styleBible ?? {})}
KARAKTERLER: ${JSON.stringify(input.characters)}
ÖNCEKİ SAHNE: ${input.prevSceneNarration ?? "(İlk sahne)"}
SONRAKİ SAHNE: ${input.nextSceneNarration ?? "(Son sahne)"}
MEVCUT SAHNE: ${JSON.stringify(input.currentScene)}
KULLANICI DEĞİŞİKLİK İSTEĞİ: ${instruction}`;

  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const hasClaude = Boolean(process.env.ANTHROPIC_API_KEY?.trim());

  if (input.llmProvider === "claude" && hasClaude) {
    const raw = await callClaude(systemPrompt, userPrompt);
    return {
      scene: StoryboardSceneSchema.parse(extractJsonObject(raw)),
      demoMode: false,
      costUsd: 0.008,
    };
  }
  if (hasGemini) {
    const raw = await callGemini(systemPrompt, userPrompt);
    return {
      scene: StoryboardSceneSchema.parse(extractJsonObject(raw)),
      demoMode: false,
      costUsd: 0.005,
    };
  }
  if (hasClaude) {
    const raw = await callClaude(systemPrompt, userPrompt);
    return {
      scene: StoryboardSceneSchema.parse(extractJsonObject(raw)),
      demoMode: false,
      costUsd: 0.008,
    };
  }

  // Demo Modu alternatif sahne üretimi
  const altAngles = [
    {
      shotType: "low-angle dramatic shot",
      cameraMovement: "slow crane upward reveal",
      label: "Alt açıdan dramatik yükselen kamera",
    },
    {
      shotType: "tight cinematic profile",
      cameraMovement: "handheld subtle tracking",
      label: "Yakın profil çekim ve dinamik takip",
    },
    {
      shotType: "atmospheric silhouette wide",
      cameraMovement: "slow dolly zoom-in",
      label: "Siluet geniş açı ve gerilimli dolly zoom",
    },
  ];
  const pick = altAngles[Math.floor(Math.random() * altAngles.length)];
  const customNote = input.userInstruction?.trim();
  const artDir = input.styleBible?.artDirection || "cinematic dark realism, vertical 9:16";

  const demoScene = StoryboardSceneSchema.parse({
    orderIndex: input.orderIndex,
    sceneSummaryTr: customNote
      ? `Yeni Öneri (${pick.label}): ${customNote}`
      : `Alternatif Sahne Önerisi (${pick.label}): Hikayenin bu anında gerilimi artıran farklı bir görsel kompozisyon.`,
    narrationText: input.currentScene.narrationText,
    emphasisWords: input.currentScene.narrationText.split(/\s+/).filter((w) => w.length > 4).slice(0, 2),
    targetDurationSec: 4,
    shotType: pick.shotType,
    cameraMovement: pick.cameraMovement,
    imagePrompt: `Vertical 9:16 ${pick.shotType}, ${customNote || "dramatic alternative visual angle for the story moment"}, ${artDir}`,
    videoMotionPrompt: `${pick.cameraMovement}, natural cinematic motion, rich atmospheric depth`,
    ambientSfxPrompt: "dramatic atmospheric ambience, subtle environmental texture, ambient sound effects only, strictly no speech, no dialogue, no music",
    characterNames: input.characters.map((c) => c.name),
    recommendedVideoModel: input.defaultVideoModel,
    recommendedSourceType: "ai_video",
    transitionIn: "crossfade",
    stockSearchQuery: "cinematic dramatic moody scene",
  });

  return { scene: demoScene, demoMode: true, costUsd: 0 };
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
