export interface StockVideoItem {
  id: string;
  url: string;
  previewImage: string;
  durationSec: number;
  width: number;
  height: number;
  author: string;
}

export async function searchPexelsPortraitVideos(
  query: string,
  perPage = 6
): Promise<{ items: StockVideoItem[]; configured: boolean }> {
  const apiKey = process.env.PEXELS_API_KEY?.trim();
  if (!apiKey) {
    return { items: [], configured: false };
  }

  const url = `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&orientation=portrait&per_page=${perPage}`;
  const res = await fetch(url, {
    headers: { Authorization: apiKey },
  });

  if (!res.ok) {
    throw new Error(`Pexels API hatası (${res.status})`);
  }

  const data = (await res.json()) as {
    videos?: Array<{
      id: number;
      image: string;
      duration: number;
      user?: { name?: string };
      video_files?: Array<{ link: string; width: number; height: number; quality?: string }>;
    }>;
  };

  const items: StockVideoItem[] = (data.videos ?? [])
    .map((v) => {
      const hd =
        v.video_files?.find((f) => f.height >= 1280 && f.height <= 2160) ??
        v.video_files?.[0];
      if (!hd) return null;
      return {
        id: String(v.id),
        url: hd.link,
        previewImage: v.image,
        durationSec: v.duration,
        width: hd.width,
        height: hd.height,
        author: v.user?.name ?? "Pexels",
      };
    })
    .filter((x): x is StockVideoItem => x !== null);

  return { items, configured: true };
}
