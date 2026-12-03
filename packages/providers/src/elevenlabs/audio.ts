import fs from "node:fs";
import path from "node:path";
import { UNIT_COSTS_USD, type WordTimestamp } from "@studio/core";

export interface GenerateNarrationInput {
  text: string;
  voiceId?: string;
  outputPath: string;
  emphasisWords?: string[];
}

export interface GenerateNarrationResult {
  localPath: string;
  durationSec: number;
  words: WordTimestamp[];
  costUsd: number;
  demoMode: boolean;
}

interface ElevenAlignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}

function normalizeWord(word: string): string {
  return word
    .toLocaleLowerCase("tr-TR")
    .replace(/[.,!?;:"'()\[\]—–-]/g, "")
    .trim();
}

function convertCharAlignmentToWords(
  alignment: ElevenAlignment,
  emphasisWords: string[]
): WordTimestamp[] {
  const emphasisSet = new Set(
    emphasisWords.flatMap((phrase) => phrase.split(/\s+/).map(normalizeWord)).filter(Boolean)
  );

  const words: WordTimestamp[] = [];
  let current = "";
  let wordStart = 0;
  let wordEnd = 0;

  for (let i = 0; i < alignment.characters.length; i++) {
    const ch = alignment.characters[i];
    const s = alignment.character_start_times_seconds[i] ?? 0;
    const e = alignment.character_end_times_seconds[i] ?? s + 0.05;

    if (/\s/.test(ch)) {
      if (current.trim().length > 0) {
        words.push({
          text: current.trim(),
          startSec: Number(wordStart.toFixed(3)),
          endSec: Number(wordEnd.toFixed(3)),
          emphasis: emphasisSet.has(normalizeWord(current)),
        });
        current = "";
      }
    } else {
      if (current.length === 0) wordStart = s;
      current += ch;
      wordEnd = e;
    }
  }

  if (current.trim().length > 0) {
    words.push({
      text: current.trim(),
      startSec: Number(wordStart.toFixed(3)),
      endSec: Number(wordEnd.toFixed(3)),
      emphasis: emphasisSet.has(normalizeWord(current)),
    });
  }

  return words;
}

/**
 * Demo modunda geçerli bir sessiz/yumuşak WAV üretir ve Türkçe konuşma hızına (~2.6 kelime/sn)
 * göre kelime zaman damgalarını hesaplar; böylece @remotion/player ve FFmpeg mikseri uçtan uca test edilir.
 */
function writeSilentWav(durationSec: number, outputPath: string): void {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const sampleRate = 44100;
  const numChannels = 1;
  const bitsPerSample = 16;
  const numSamples = Math.max(sampleRate, Math.round(durationSec * sampleRate));
  const dataSize = numSamples * numChannels * (bitsPerSample / 8);
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * numChannels * (bitsPerSample / 8), 28);
  buffer.writeUInt16LE(numChannels * (bitsPerSample / 8), 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);

  fs.writeFileSync(outputPath, buffer);
}

function estimateWordsTiming(text: string, emphasisWords: string[]): {
  words: WordTimestamp[];
  durationSec: number;
} {
  const emphasisSet = new Set(
    emphasisWords.flatMap((p) => p.split(/\s+/).map(normalizeWord)).filter(Boolean)
  );
  const tokens = text.split(/\s+/).filter(Boolean);
  let cursor = 0.15;
  const words: WordTimestamp[] = [];

  for (const token of tokens) {
    const baseDur = Math.max(0.22, Math.min(0.65, token.length * 0.055));
    const pause = /[.!?]$/.test(token) ? 0.28 : /[,;:]$/.test(token) ? 0.14 : 0.04;
    words.push({
      text: token,
      startSec: Number(cursor.toFixed(3)),
      endSec: Number((cursor + baseDur).toFixed(3)),
      emphasis: emphasisSet.has(normalizeWord(token)),
    });
    cursor += baseDur + pause;
  }

  return { words, durationSec: Number(Math.max(3, cursor + 0.3).toFixed(2)) };
}

export async function generateTurkishNarration(
  input: GenerateNarrationInput
): Promise<GenerateNarrationResult> {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  const voiceId = input.voiceId?.trim() || process.env.ELEVENLABS_DEFAULT_VOICE_ID?.trim() || "pNInz6obpgDQGcFmaJgB";

  if (!apiKey) {
    const wavPath = input.outputPath.replace(/\.(mp3|wav)$/i, ".wav");
    const est = estimateWordsTiming(input.text, input.emphasisWords ?? []);
    writeSilentWav(est.durationSec, wavPath);
    return {
      localPath: wavPath,
      durationSec: est.durationSec,
      words: est.words,
      costUsd: 0,
      demoMode: true,
    };
  }

  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: {
        "xi-api-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: input.text,
        model_id: process.env.ELEVENLABS_MODEL_ID?.trim() || "eleven_multilingual_v2",
        voice_settings: {
          stability: 0.45,
          similarity_boost: 0.78,
          style: 0.35,
          use_speaker_boost: true,
        },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`ElevenLabs TTS hatası (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    audio_base64: string;
    alignment?: ElevenAlignment;
    normalized_alignment?: ElevenAlignment;
  };

  fs.mkdirSync(path.dirname(input.outputPath), { recursive: true });
  fs.writeFileSync(input.outputPath, Buffer.from(data.audio_base64, "base64"));

  const alignment = data.alignment ?? data.normalized_alignment;
  const words = alignment
    ? convertCharAlignmentToWords(alignment, input.emphasisWords ?? [])
    : estimateWordsTiming(input.text, input.emphasisWords ?? []).words;

  const durationSec =
    words.length > 0 ? Number((words[words.length - 1].endSec + 0.35).toFixed(2)) : 5;
  const costUsd = Number(((input.text.length / 1000) * UNIT_COSTS_USD.ttsPer1kChars).toFixed(4));

  return {
    localPath: input.outputPath,
    durationSec,
    words,
    costUsd,
    demoMode: false,
  };
}

export async function generateAmbientSfx(params: {
  prompt: string;
  durationSec: number;
  outputPath: string;
}): Promise<{ localPath: string; costUsd: number; demoMode: boolean }> {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) {
    const wavPath = params.outputPath.replace(/\.mp3$/i, ".wav");
    writeSilentWav(params.durationSec, wavPath);
    return { localPath: wavPath, costUsd: 0, demoMode: true };
  }

  const res = await fetch("https://api.elevenlabs.io/v1/sound-generation", {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      text: params.prompt,
      duration_seconds: Math.min(22, Math.max(1, params.durationSec)),
      prompt_influence: 0.4,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`ElevenLabs SFX hatası (${res.status}): ${errText.slice(0, 250)}`);
  }

  fs.mkdirSync(path.dirname(params.outputPath), { recursive: true });
  fs.writeFileSync(params.outputPath, Buffer.from(await res.arrayBuffer()));
  return { localPath: params.outputPath, costUsd: UNIT_COSTS_USD.sfxPerClip, demoMode: false };
}

export async function listElevenLabsVoices(): Promise<Array<{ voiceId: string; name: string; category: string }>> {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) return [];

  const res = await fetch("https://api.elevenlabs.io/v1/voices", {
    headers: { "xi-api-key": apiKey },
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    voices?: Array<{ voice_id: string; name: string; category?: string }>;
  };
  return (data.voices ?? []).map((v) => ({
    voiceId: v.voice_id,
    name: v.name,
    category: v.category ?? "premade",
  }));
}
