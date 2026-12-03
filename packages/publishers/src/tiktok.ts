export interface TikTokPublishInput {
  videoPublicUrl: string;
  caption: string;
  hashtags: string[];
  isAiGenerated: boolean;
  mode?: "draft" | "direct";
}

export interface TikTokPublishResult {
  publishId: string;
  mode: "draft" | "direct";
  status: string;
  raw: Record<string, unknown>;
}

/**
 * TikTok Content Posting API v2 (PULL_FROM_URL).
 * - mode="draft": Inbox taslak olarak gönderir (App Audit öncesi hemen çalışır).
 * - mode="direct": Doğrudan profil akışına yayınlar (App Audit + video.publish scope gerekir).
 */
export async function publishToTikTok(input: TikTokPublishInput): Promise<TikTokPublishResult> {
  const accessToken = process.env.TIKTOK_ACCESS_TOKEN?.trim();
  if (!accessToken) {
    throw new Error("TIKTOK_ACCESS_TOKEN tanımlı değil.");
  }

  const mode = input.mode ?? (process.env.TIKTOK_POST_MODE === "direct" ? "direct" : "draft");
  const fullCaption = `${input.caption.trim()} ${input.hashtags.join(" ")}`.trim().slice(0, 2200);

  const endpoint =
    mode === "direct"
      ? "https://open.tiktokapis.com/v2/post/publish/video/init/"
      : "https://open.tiktokapis.com/v2/post/publish/inbox/video/init/";

  const body =
    mode === "direct"
      ? {
          post_info: {
            title: fullCaption,
            privacy_level: "PUBLIC_TO_EVERYONE",
            disable_duet: false,
            disable_comment: false,
            disable_stitch: false,
            is_aigc: input.isAiGenerated,
          },
          source_info: {
            source: "PULL_FROM_URL",
            video_url: input.videoPublicUrl,
          },
        }
      : {
          source_info: {
            source: "PULL_FROM_URL",
            video_url: input.videoPublicUrl,
          },
        };

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
    },
    body: JSON.stringify(body),
  });

  const raw = (await res.json()) as {
    data?: { publish_id?: string };
    error?: { code?: string; message?: string };
  };

  if (!res.ok || (raw.error && raw.error.code && raw.error.code !== "ok")) {
    throw new Error(
      `TikTok API hatası (${res.status}): ${raw.error?.message || JSON.stringify(raw).slice(0, 300)}`
    );
  }

  return {
    publishId: raw.data?.publish_id ?? "unknown",
    mode,
    status: mode === "draft" ? "sent_to_inbox" : "processing",
    raw: raw as unknown as Record<string, unknown>,
  };
}
