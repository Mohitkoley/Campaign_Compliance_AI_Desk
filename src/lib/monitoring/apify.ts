import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

export type ApifyWebhookPayload = {
  resource?: {
    actorTaskId?: string;
    defaultDatasetId?: string;
    status?: string;
  };
  actorTaskId?: string;
  defaultDatasetId?: string;
};

export type NormalizedPublicContent = {
  externalKey: string;
  sourceUrl: string | null;
  publicHandle: string | null;
  contentType: "post" | "image" | "video" | "meme" | "article" | "other";
  caption: string | null;
  mediaUrls: string[];
  engagementSummary: Record<string, number>;
  sourceMetadata: Record<string, string | number | boolean>;
  publishedAt: string | null;
};

function firstString(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function nestedString(value: unknown, ...keys: string[]) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  return firstString(...keys.map((key) => record[key]));
}

function urlList(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && /^https?:\/\//.test(item));
}

function contentType(record: Record<string, unknown>): NormalizedPublicContent["contentType"] {
  if (record.isVideo === true) return "video";
  const media = Array.isArray(record.media) ? record.media : [];
  if (media.some((item) => nestedString(item, "__typename", "type")?.toLowerCase().includes("video"))) {
    return "video";
  }
  if (media.some((item) => nestedString(item, "__typename", "type")?.toLowerCase().includes("photo"))) {
    return "image";
  }
  const value = firstString(record.contentType, record.type, record.mediaType)?.toLowerCase() ?? "";
  if (value.includes("video") || value.includes("reel")) return "video";
  if (value.includes("meme")) return "meme";
  if (value.includes("image") || value.includes("photo")) return "image";
  if (value.includes("article") || value.includes("link")) return "article";
  return "post";
}

/**
 * Minimizes arbitrary Actor output to public, reviewable evidence fields.
 * Profile data, private identifiers, and follower lists are deliberately not
 * carried across the integration boundary.
 */
export function normalizeApifyItem(item: unknown): NormalizedPublicContent | null {
  if (!item || typeof item !== "object" || Array.isArray(item)) return null;
  const record = item as Record<string, unknown>;
  const sourceUrl = firstString(record.url, record.postUrl, record.topLevelUrl, record.link, record.permalink);
  const id = firstString(record.id, record.postId, record.shortCode, record.code);
  const caption = firstString(record.text, record.caption, record.description, record.title);
  const externalKey = id ?? sourceUrl ?? (caption ? createHash("sha256").update(caption).digest("hex") : null);
  if (!externalKey) return null;

  const engagementSummary: Record<string, number> = {};
  for (const [target, candidates] of Object.entries({
    likes: [record.likesCount, record.likes],
    comments: [record.commentsCount, record.comments],
    shares: [record.sharesCount, record.shares],
    views: [record.viewsCount, record.videoViewCount, record.views],
  })) {
    const value = candidates.find((candidate) => typeof candidate === "number" && Number.isFinite(candidate));
    if (typeof value === "number") engagementSummary[target] = value;
  }

  const published = firstString(record.timestamp, record.publishedAt, record.date, record.createdAt);
  const publishedAt = published && !Number.isNaN(Date.parse(published)) ? new Date(published).toISOString() : null;
  const mediaUrls = Array.from(new Set([
    ...urlList(record.mediaUrls),
    ...urlList(record.images),
    ...urlList(record.videoUrls),
    ...[firstString(record.videoUrl, record.imageUrl, record.displayUrl)].filter((value): value is string => Boolean(value)),
    ...(Array.isArray(record.media)
      ? record.media.flatMap((medium) => [
          nestedString(medium, "url", "videoUrl", "thumbnail"),
        ]).filter((value): value is string => value !== null && /^https?:\/\//.test(value))
      : []),
  ]));

  return {
    externalKey,
    sourceUrl,
    publicHandle: firstString(
      record.ownerUsername,
      record.username,
      record.pageName,
      record.handle,
      nestedString(record.user, "username", "handle", "name"),
    ),
    contentType: contentType(record),
    caption: caption?.slice(0, 20_000) ?? null,
    mediaUrls: mediaUrls.slice(0, 10),
    engagementSummary,
    sourceMetadata: {
      collector: "apify",
      ...(typeof record.platform === "string" ? { source_platform: record.platform.slice(0, 80) } : {}),
    },
    publishedAt,
  };
}

export function isValidMonitoringWebhookSecret(requestSecret: string | null) {
  const configured = process.env.APIFY_WEBHOOK_SECRET;
  if (!configured || !requestSecret) return false;
  const expected = Buffer.from(configured);
  const received = Buffer.from(requestSecret);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export async function fetchApifyDataset(datasetId: string) {
  const token = process.env.APIFY_API_TOKEN;
  if (!token) throw new Error("APIFY_API_TOKEN is not configured.");

  const response = await fetch(`https://api.apify.com/v2/datasets/${encodeURIComponent(datasetId)}/items?clean=true`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Apify dataset request failed (${response.status}).`);
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}
