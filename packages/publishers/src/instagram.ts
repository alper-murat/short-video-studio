export interface InstagramReelsPublishInput {
  videoPublicUrl: string;
  coverPublicUrl?: string | null;
  caption: string;
  hashtags: string[];
  shareToFeed?: boolean;
}

export interface InstagramReelsPublishResult {
  creationId: string;
  mediaId: string;
  status: string;
  raw: Record<string, unknown>;
}

const GRAPH_VERSION = "v21.0";

/**
 * Meta Instagram Graph API — Reels Yayınlama Akışı:
 * 1. Container oluştur (`media_type=REELS`)
 * 2. İşleme durumu `FINISHED` olana kadar bekle
 * 3. `media_publish` çağır
 */
export async function publishToInstagramReels(
  input: InstagramReelsPublishInput
): Promise<InstagramReelsPublishResult> {
  const accessToken = process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
  const igUserId = process.env.INSTAGRAM_USER_ID?.trim();
  if (!accessToken || !igUserId) {
    throw new Error("INSTAGRAM_ACCESS_TOKEN veya INSTAGRAM_USER_ID tanımlı değil.");
  }

  const fullCaption = `${input.caption.trim()}\n\n${input.hashtags.join(" ")}`.trim().slice(0, 2200);
  const createParams = new URLSearchParams({
    media_type: "REELS",
    video_url: input.videoPublicUrl,
    caption: fullCaption,
    share_to_feed: String(input.shareToFeed ?? true),
    access_token: accessToken,
  });
  if (input.coverPublicUrl) {
    createParams.set("cover_url", input.coverPublicUrl);
  }

  const createRes = await fetch(
    `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(igUserId)}/media`,
    { method: "POST", body: createParams }
  );
  const createData = (await createRes.json()) as {
    id?: string;
    error?: { message?: string };
  };
  if (!createRes.ok || !createData.id) {
    throw new Error(
      `Instagram Container hatası (${createRes.status}): ${createData.error?.message || JSON.stringify(createData)}`
    );
  }

  const creationId = createData.id;

  // Container işlenmesini bekle (max ~2.5 dk)
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const statusRes = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(creationId)}?fields=status_code,status&access_token=${encodeURIComponent(accessToken)}`
    );
    const statusData = (await statusRes.json()) as { status_code?: string; status?: string };
    if (statusData.status_code === "FINISHED") break;
    if (statusData.status_code === "ERROR") {
      throw new Error(`Instagram video işleme hatası: ${statusData.status ?? "ERROR"}`);
    }
  }

  const pubParams = new URLSearchParams({
    creation_id: creationId,
    access_token: accessToken,
  });
  const pubRes = await fetch(
    `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(igUserId)}/media_publish`,
    { method: "POST", body: pubParams }
  );
  const pubData = (await pubRes.json()) as {
    id?: string;
    error?: { message?: string };
  };
  if (!pubRes.ok || !pubData.id) {
    throw new Error(
      `Instagram yayınlama hatası (${pubRes.status}): ${pubData.error?.message || JSON.stringify(pubData)}`
    );
  }

  return {
    creationId,
    mediaId: pubData.id,
    status: "published",
    raw: pubData as unknown as Record<string, unknown>,
  };
}
