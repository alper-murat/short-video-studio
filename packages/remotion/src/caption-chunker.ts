import type { WordTimestamp } from "@studio/core";

export interface CaptionChunk {
  words: WordTimestamp[];
  startSec: number;
  endSec: number;
}

/**
 * Türkçe kinetik altyazı parçalama algoritması:
 * - Ekranda aynı anda en fazla `maxWords` kelime (varsayılan 3) ve ~20 karakter.
 * - Nokta/soru/ünlem/virgül ve > 0.35 sn nefes boşluklarında yeni satıra böler.
 */
export function chunkTurkishCaptions(
  words: WordTimestamp[],
  maxWords = 3,
  maxChars = 22
): CaptionChunk[] {
  if (!words.length) return [];

  const chunks: CaptionChunk[] = [];
  let bucket: WordTimestamp[] = [];
  let charCount = 0;

  const flush = () => {
    if (!bucket.length) return;
    chunks.push({
      words: bucket,
      startSec: bucket[0].startSec,
      endSec: bucket[bucket.length - 1].endSec,
    });
    bucket = [];
    charCount = 0;
  };

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const prev = bucket[bucket.length - 1];
    const gap = prev ? word.startSec - prev.endSec : 0;
    const nextCharCount = charCount + (bucket.length ? 1 : 0) + word.text.length;

    if (
      bucket.length > 0 &&
      (bucket.length >= maxWords || nextCharCount > maxChars || gap > 0.38)
    ) {
      flush();
    }

    bucket.push(word);
    charCount += (bucket.length > 1 ? 1 : 0) + word.text.length;

    if (/[.!?;:]$/.test(word.text)) {
      flush();
    }
  }

  flush();
  return chunks;
}
