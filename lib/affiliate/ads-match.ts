export type AdsNetwork = "meta" | "tiktok" | "google";

export type CountedAd = {
  id: string;
  impressions: number;
};

const YOUTUBE_VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

export function adsNetworkForFormat(format: string | null): AdsNetwork | null {
  if (!format) return null;
  if (format.startsWith("facebook") || format.startsWith("instagram")) return "meta";
  if (format === "tiktok") return "tiktok";
  if (format.startsWith("youtube")) return "google";
  return null;
}

export function paidViewsWhen(connected: boolean, impressions: number) {
  if (!connected) return null;
  if (!Number.isFinite(impressions) || impressions < 0) return 0;
  return Math.floor(impressions);
}

export function snapchatPaidField(kind: "spotlight" | "story") {
  return kind === "spotlight" ? "SPOTLIGHT_PAID_VIEWS" : "SNAP_PAID_VIEWS";
}

export function snapchatPaidViews(kind: "spotlight" | "story", fields: Readonly<Record<string, number | null | undefined>>) {
  const value = fields[snapchatPaidField(kind)];
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  return Math.floor(value);
}

export function facebookStoryMatches(storyId: string, postToken: string) {
  const story = storyId.trim();
  const token = postToken.trim();
  if (!story || !token) return false;
  if (story === token) return true;
  const marker = `_${token}`;
  return story.endsWith(marker) && story.length > marker.length;
}

export function exactIdMatches(adId: string, postId: string) {
  const ad = adId.trim();
  const post = postId.trim();
  return Boolean(ad) && ad === post;
}

export function impressionsFor(rows: readonly CountedAd[], matches: (id: string) => boolean) {
  return rows.reduce((sum, row) => sum + (matches(row.id) ? wholeCount(row.impressions) : 0), 0);
}

export function metaAdRows(body: unknown) {
  const facebook: CountedAd[] = [];
  const instagram: CountedAd[] = [];
  for (const item of arrayOf(recordOf(body)?.data)) {
    const creative = recordOf(recordOf(item)?.creative);
    const impressions = insightImpressions(recordOf(recordOf(item)?.insights));
    const storyId = text(creative?.object_story_id) || text(creative?.effective_object_story_id);
    const mediaId = text(creative?.source_instagram_media_id);
    if (storyId) facebook.push({ id: storyId, impressions });
    if (mediaId) instagram.push({ id: mediaId, impressions });
  }
  return { facebook, instagram };
}

export function tiktokSparkRows(adsBody: unknown, reportBody: unknown) {
  const impressions = new Map<string, number>();
  for (const item of arrayOf(recordOf(recordOf(reportBody)?.data)?.list)) {
    const dimensions = recordOf(recordOf(item)?.dimensions);
    const adId = text(dimensions?.ad_id) || text(recordOf(item)?.ad_id);
    if (!adId) continue;
    impressions.set(adId, metricImpressions(recordOf(recordOf(item)?.metrics)));
  }
  const rows: CountedAd[] = [];
  for (const item of arrayOf(recordOf(recordOf(adsBody)?.data)?.list)) {
    const record = recordOf(item);
    const itemId = text(record?.tiktok_item_id);
    const adId = text(record?.ad_id);
    if (!itemId || !adId) continue;
    rows.push({ id: itemId, impressions: impressions.get(adId) ?? 0 });
  }
  return rows;
}

export function googleVideoRows(body: unknown) {
  const rows: CountedAd[] = [];
  const batches = Array.isArray(body) ? body : [body];
  for (const batch of batches) {
    for (const item of arrayOf(recordOf(batch)?.results)) {
      const record = recordOf(item);
      const video = recordOf(record?.video);
      const asset = recordOf(recordOf(record?.asset)?.youtubeVideoAsset);
      const id = text(video?.id) || text(asset?.youtubeVideoId);
      if (!id || !YOUTUBE_VIDEO_ID.test(id)) continue;
      rows.push({ id, impressions: metricImpressions(recordOf(record?.metrics)) });
    }
  }
  return rows;
}

function insightImpressions(insights: Record<string, unknown> | null) {
  const first = arrayOf(insights?.data)[0];
  return metricImpressions(recordOf(first));
}

function metricImpressions(metrics: Record<string, unknown> | null) {
  return wholeCount(metrics?.impressions);
}

function wholeCount(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return Math.floor(value);
  if (typeof value === "string" && /^\d+$/.test(value)) return Number(value);
  return 0;
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function recordOf(value: unknown) {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function arrayOf(value: unknown) {
  return Array.isArray(value) ? value : [];
}
