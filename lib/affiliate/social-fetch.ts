import { SocialError, oauthTokenExpired, type FacebookPageSecret, type TikTokConnectionSecret, type YouTubeConnectionSecret } from "./social-store";
import type { SocialPost } from "./social-match";

const GRAPH = "https://graph.facebook.com/v21.0";
const INSTAGRAM_GRAPH = "https://graph.instagram.com/v21.0";

const FACEBOOK_POST_FIELDS = "id,message,permalink_url,created_time,shares,comments.summary(true).limit(0),reactions.type(LIKE).limit(0).summary(true)";

export async function fetchFacebookVideos(page: FacebookPageSecret) {
  const posts = await graphList(`/${page.accountId}/videos`, page.accessToken, "id,description,permalink_url,created_time,comments.summary(true).limit(0)");
  return mapPool(posts, 4, (item) => facebookPost(page, { ...item, message: text(item.description) || text(item.message) }));
}

export async function fetchFacebookPosts(page: FacebookPageSecret) {
  const fallback = "id,message,permalink_url,created_time,shares,comments.summary(true).limit(0)";
  const posts = await graphList(`/${page.accountId}/published_posts`, page.accessToken, FACEBOOK_POST_FIELDS, fallback);
  return mapPool(posts, 4, (item) => facebookPost(page, item));
}

export type YouTubeVideoSnapshot = {
  id: string;
  channelId: string;
  caption: string;
  views: number;
  likes: number;
  comments: number;
};

export async function fetchYouTubePosts(connection: Pick<YouTubeConnectionSecret, "accountId" | "accountName" | "accessToken">) {
  const playlistId = await youtubeUploadsPlaylist(connection.accessToken, connection.accountId);
  if (!playlistId) return [];
  const ids = await youtubePlaylistVideoIds(connection.accessToken, playlistId);
  const videos: Record<string, unknown>[] = [];
  for (let index = 0; index < ids.length; index += 50) {
    videos.push(...(await youtubeVideos(connection.accessToken, ids.slice(index, index + 50))));
  }
  return youtubeSocialPosts(videos, connection);
}

export function youtubeSocialPosts(
  videos: readonly Record<string, unknown>[],
  connection: Pick<YouTubeConnectionSecret, "accountId" | "accountName">,
) {
  return videos.flatMap((video) => {
    const id = text(video.id);
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return [];
    const snippet = video.snippet && typeof video.snippet === "object" ? (video.snippet as Record<string, unknown>) : null;
    const statistics = video.statistics && typeof video.statistics === "object" ? (video.statistics as Record<string, unknown>) : null;
    const caption = [text(snippet?.title), text(snippet?.description)].filter(Boolean).join("\n");
    const post: SocialPost = {
      id,
      network: "youtube",
      accountId: connection.accountId,
      accountName: connection.accountName,
      caption,
      links: urlsIn(caption),
      permalink: `https://www.youtube.com/watch?v=${id}`,
      createdAt: text(snippet?.publishedAt),
      impressions: count(Number(text(statistics?.viewCount))),
      reach: 0,
      likes: count(Number(text(statistics?.likeCount))),
      comments: count(Number(text(statistics?.commentCount))),
      shares: 0,
      saves: 0,
    };
    return [post];
  });
}

async function youtubeUploadsPlaylist(token: string, channelId: string) {
  const url = new URL("https://www.googleapis.com/youtube/v3/channels");
  url.searchParams.set("part", "contentDetails");
  url.searchParams.set("id", channelId);
  const body = await youtubeJson(token, url);
  const channel = youtubeItems(body)[0];
  const details = channel?.contentDetails && typeof channel.contentDetails === "object" ? (channel.contentDetails as Record<string, unknown>) : null;
  const playlists = details?.relatedPlaylists && typeof details.relatedPlaylists === "object" ? (details.relatedPlaylists as Record<string, unknown>) : null;
  return text(playlists?.uploads);
}

async function youtubePlaylistVideoIds(token: string, playlistId: string) {
  const ids: string[] = [];
  let pageToken = "";
  for (let page = 0; page < 3; page += 1) {
    const url = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
    url.searchParams.set("part", "contentDetails");
    url.searchParams.set("playlistId", playlistId);
    url.searchParams.set("maxResults", "50");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const body = await youtubeJson(token, url);
    for (const item of youtubeItems(body)) {
      const details = item.contentDetails && typeof item.contentDetails === "object" ? (item.contentDetails as Record<string, unknown>) : null;
      const id = text(details?.videoId);
      if (id) ids.push(id);
    }
    pageToken = text(body.nextPageToken);
    if (!pageToken) break;
  }
  return ids;
}

async function youtubeVideos(token: string, ids: readonly string[]) {
  if (ids.length === 0) return [];
  const url = new URL("https://www.googleapis.com/youtube/v3/videos");
  url.searchParams.set("part", "snippet,statistics");
  url.searchParams.set("id", ids.join(","));
  return youtubeItems(await youtubeJson(token, url));
}

async function youtubeJson(token: string, url: URL) {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15000),
  });
  const body: unknown = await response.json().catch(() => null);
  if (response.status === 401 || oauthTokenExpired(body)) throw new SocialError("expired");
  if (!response.ok || !body || typeof body !== "object") throw new SocialError("unavailable");
  return body as Record<string, unknown>;
}

function youtubeItems(body: Record<string, unknown>) {
  return Array.isArray(body.items) ? body.items.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object") : [];
}

export async function readYouTubeVideo(token: string, videoId: string): Promise<YouTubeVideoSnapshot | null> {
  const url = new URL("https://www.googleapis.com/youtube/v3/videos");
  url.searchParams.set("part", "snippet,statistics");
  url.searchParams.set("id", videoId);
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15000),
  });
  const body: unknown = await response.json().catch(() => null);
  if (response.status === 401 || oauthTokenExpired(body)) throw new SocialError("expired");
  if (!response.ok || !body || typeof body !== "object") throw new SocialError("unavailable");
  const items = "items" in body && Array.isArray(body.items) ? body.items : [];
  const first = items[0];
  if (!first || typeof first !== "object") return null;
  const record = first as Record<string, unknown>;
  const snippet = record.snippet && typeof record.snippet === "object" ? (record.snippet as Record<string, unknown>) : null;
  const statistics = record.statistics && typeof record.statistics === "object" ? (record.statistics as Record<string, unknown>) : null;
  const id = text(record.id);
  const channelId = text(snippet?.channelId);
  if (!id || !channelId) return null;
  return {
    id,
    channelId,
    caption: [text(snippet?.title), text(snippet?.description)].filter(Boolean).join("\n"),
    views: count(Number(text(statistics?.viewCount))),
    likes: count(Number(text(statistics?.likeCount))),
    comments: count(Number(text(statistics?.commentCount))),
  };
}

export async function readFacebookPost(page: FacebookPageSecret, postId: string) {
  if (!/^[0-9_]{5,128}$/.test(postId)) return null;
  const url = new URL(`${GRAPH}/${postId}`);
  url.searchParams.set("fields", FACEBOOK_POST_FIELDS);
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${page.accessToken}` },
    signal: AbortSignal.timeout(15000),
  });
  const body: unknown = await response.json().catch(() => null);
  if (oauthTokenExpired(body)) throw new SocialError("expired");
  if (!response.ok || !body || typeof body !== "object") return null;
  return facebookPost(page, body as Record<string, unknown>);
}

async function facebookPost(page: FacebookPageSecret, item: Record<string, unknown>): Promise<SocialPost | null> {
  const id = text(item.id);
  if (!id) return null;
  const insights = await insightValues(id, page.accessToken, ["post_impressions", "post_impressions_unique"], ["post_media_view", "post_total_media_view_unique"]);
  const caption = text(item.message);
  return {
    id,
    network: "facebook",
    accountId: page.accountId,
    accountName: page.accountName,
    caption,
    links: urlsIn(caption),
    permalink: text(item.permalink_url),
    createdAt: text(item.created_time),
    impressions: insights.get("post_impressions") ?? insights.get("post_media_view") ?? 0,
    reach: insights.get("post_impressions_unique") ?? insights.get("post_total_media_view_unique") ?? 0,
    likes: summaryCount(item.reactions),
    comments: summaryCount(item.comments),
    shares: nestedCount(item.shares),
    saves: 0,
  };
}

export type InstagramMediaSnapshot = {
  id: string;
  permalink: string;
  caption: string;
  likes: number;
  comments: number;
  shares: number | null;
  saves: number | null;
  reach: number | null;
  views: number | null;
};

function mediaHost(page: FacebookPageSecret) {
  return page.graphHost === "instagram" ? INSTAGRAM_GRAPH : GRAPH;
}

export async function fetchInstagramMedia(page: FacebookPageSecret) {
  if (!page.instagramAccountId) return [];
  const posts = await graphList(`/${page.instagramAccountId}/media`, page.accessToken, "id,caption,permalink,like_count,comments_count", undefined, mediaHost(page));
  const results: (InstagramMediaSnapshot | null)[] = [];
  let index = 0;
  async function worker() {
    while (index < posts.length) {
      const current = index;
      index += 1;
      results[current] = await mediaSnapshot(posts[current], page);
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, posts.length) }, () => worker()));
  return results.flatMap((item) => (item ? [item] : []));
}

export async function readInstagramMedia(page: FacebookPageSecret, mediaId: string) {
  if (!page.instagramAccountId || !/^[0-9]{5,32}$/.test(mediaId)) return null;
  const url = new URL(`${mediaHost(page)}/${mediaId}`);
  url.searchParams.set("fields", "id,caption,permalink,like_count,comments_count,owner");
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${page.accessToken}` },
    signal: AbortSignal.timeout(15000),
  });
  const body: unknown = await response.json().catch(() => null);
  if (oauthTokenExpired(body)) throw new SocialError("expired");
  if (!response.ok || !body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  if (text(record.id) !== mediaId) return null;
  const owner = record.owner && typeof record.owner === "object" && "id" in record.owner ? text((record.owner as { id?: unknown }).id) : "";
  if (owner && owner !== page.instagramAccountId) return null;
  return mediaSnapshot(record, page);
}

async function mediaSnapshot(item: Record<string, unknown>, page: FacebookPageSecret): Promise<InstagramMediaSnapshot | null> {
  const id = text(item.id);
  if (!id || !page.instagramAccountId) return null;
  const insights = await insightKnown(id, page.accessToken, mediaHost(page));
  return {
    id,
    permalink: text(item.permalink),
    caption: text(item.caption),
    likes: count(item.like_count),
    comments: count(item.comments_count),
    shares: insightMetric(insights, "shares"),
    saves: insightMetric(insights, "saved"),
    reach: insightMetric(insights, "reach"),
    views: insightMetric(insights, "views"),
  };
}

async function insightKnown(id: string, token: string, host = GRAPH) {
  const primary = await insightMap(id, token, ["views", "reach", "saved", "shares"], host);
  if (primary.size > 0) return primary;
  return insightMap(id, token, ["reach", "saved"], host);
}

function insightMetric(map: Map<string, number>, key: string) {
  return map.has(key) ? (map.get(key) ?? null) : null;
}

export async function fetchInstagramPosts(page: FacebookPageSecret) {
  if (!page.instagramAccountId) return [];
  const accountId = page.instagramAccountId;
  const accountName = page.instagramAccountName ?? accountId;
  const host = mediaHost(page);
  const posts = await graphList(`/${accountId}/media`, page.accessToken, "id,caption,permalink,timestamp,like_count,comments_count", undefined, host);
  return mapPool(posts, 4, async (item) => {
    const id = text(item.id);
    if (!id) return null;
    const insights = await insightValues(id, page.accessToken, ["views", "reach", "saved", "shares"], ["reach", "saved"], host);
    const caption = text(item.caption);
    return {
      id,
      network: "instagram" as const,
      accountId,
      accountName,
      caption,
      links: urlsIn(caption),
      permalink: text(item.permalink),
      createdAt: text(item.timestamp),
      impressions: insights.get("views") ?? 0,
      reach: insights.get("reach") ?? 0,
      likes: count(item.like_count),
      comments: count(item.comments_count),
      shares: insights.get("shares") ?? 0,
      saves: insights.get("saved") ?? 0,
    } satisfies SocialPost;
  });
}

const TIKTOK_VIDEO_FIELDS = "id,title,video_description,share_url,create_time,like_count,comment_count,share_count,view_count";

export async function fetchTikTokPosts(connection: Pick<TikTokConnectionSecret, "accountId" | "accountName" | "accessToken">) {
  const videos: Record<string, unknown>[] = [];
  let cursor: number | null = 0;
  for (let page = 0; page < 3 && cursor != null; page += 1) {
    const data = await tiktokVideoRequest(connection.accessToken, "https://open.tiktokapis.com/v2/video/list/", { max_count: 20, cursor });
    const batch = Array.isArray(data.videos) ? data.videos : [];
    for (const video of batch) {
      if (video && typeof video === "object") videos.push(video as Record<string, unknown>);
    }
    cursor = data.has_more === true && typeof data.cursor === "number" ? data.cursor : null;
  }
  return tiktokPosts(videos, connection);
}

export async function queryTikTokVideos(connection: Pick<TikTokConnectionSecret, "accountId" | "accountName" | "accessToken">, videoIds: readonly string[]) {
  const ids = [...new Set(videoIds.filter((id) => /^[0-9]{8,30}$/.test(id)))].slice(0, 20);
  if (ids.length === 0) return [];
  const data = await tiktokVideoRequest(connection.accessToken, "https://open.tiktokapis.com/v2/video/query/", { filters: { video_ids: ids } });
  const videos = Array.isArray(data.videos) ? data.videos : [];
  return tiktokPosts(
    videos.filter((video): video is Record<string, unknown> => Boolean(video) && typeof video === "object"),
    connection,
  );
}

async function tiktokVideoRequest(accessToken: string, endpoint: string, body: unknown) {
  const url = new URL(endpoint);
  url.searchParams.set("fields", TIKTOK_VIDEO_FIELDS);
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (oauthTokenExpired(payload)) throw new SocialError("expired");
  if (!response.ok || !payload || typeof payload !== "object") throw new SocialError("unavailable");
  return "data" in payload && payload.data && typeof payload.data === "object" ? (payload.data as Record<string, unknown>) : {};
}

function tiktokPosts(videos: Record<string, unknown>[], connection: Pick<TikTokConnectionSecret, "accountId" | "accountName">) {
  return videos.flatMap((video) => {
    const id = text(video.id);
    if (!id) return [];
    const caption = [text(video.title), text(video.video_description)].filter(Boolean).join("\n");
    const created = typeof video.create_time === "number" ? new Date(video.create_time * 1000).toISOString() : "";
    const post: SocialPost = {
      id,
      network: "tiktok",
      accountId: connection.accountId,
      accountName: connection.accountName,
      caption,
      links: urlsIn(caption),
      permalink: text(video.share_url),
      createdAt: created,
      impressions: count(video.view_count),
      reach: 0,
      likes: count(video.like_count),
      comments: count(video.comment_count),
      shares: count(video.share_count),
      saves: 0,
    };
    return [post];
  });
}

async function graphList(path: string, token: string, fields: string, fallback?: string, host = GRAPH) {
  try {
    return await graphPages(path, token, fields, host);
  } catch (error) {
    if (!fallback) throw error;
    return graphPages(path, token, fallback, host);
  }
}

async function graphPages(path: string, token: string, fields: string, host = GRAPH) {
  const items: Record<string, unknown>[] = [];
  const first = new URL(`${host}${path}`);
  first.searchParams.set("fields", fields);
  first.searchParams.set("limit", "25");
  let next: string | null = first.toString();
  for (let page = 0; page < 3 && next; page += 1) {
    const response: Response = await fetch(next, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15000),
    });
    const body: unknown = await response.json().catch(() => null);
    if (oauthTokenExpired(body)) throw new SocialError("expired");
    if (!response.ok || !body || typeof body !== "object") throw new SocialError("unavailable");
    const data = "data" in body && Array.isArray(body.data) ? body.data : [];
    for (const item of data) {
      if (item && typeof item === "object") items.push(item as Record<string, unknown>);
    }
    const paging: { next?: unknown } = "paging" in body && body.paging && typeof body.paging === "object" ? (body.paging as { next?: unknown }) : {};
    next = typeof paging.next === "string" ? paging.next : null;
  }
  return items;
}

async function insightValues(id: string, token: string, metrics: string[], fallback: string[], host = GRAPH) {
  const primary = await insightMap(id, token, metrics, host);
  if (primary.size > 0) return primary;
  return insightMap(id, token, fallback, host);
}

async function insightMap(id: string, token: string, metrics: string[], host = GRAPH) {
  const url = new URL(`${host}/${id}/insights`);
  url.searchParams.set("metric", metrics.join(","));
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.json().catch(() => null);
  if (oauthTokenExpired(body)) throw new SocialError("expired");
  const values = new Map<string, number>();
  if (!response.ok || !body || typeof body !== "object" || !("data" in body) || !Array.isArray(body.data)) return values;
  for (const item of body.data) {
    if (!item || typeof item !== "object") continue;
    const record = item as { name?: unknown; values?: unknown };
    const name = text(record.name);
    const list = Array.isArray(record.values) ? record.values : [];
    const latest = list.at(-1);
    const value = latest && typeof latest === "object" && "value" in latest ? count((latest as { value?: unknown }).value) : 0;
    if (name) values.set(name, value);
  }
  return values;
}

async function mapPool(items: Record<string, unknown>[], limit: number, map: (item: Record<string, unknown>) => Promise<SocialPost | null>) {
  const results: (SocialPost | null)[] = [];
  let index = 0;
  async function worker() {
    while (index < items.length) {
      const current = index;
      index += 1;
      results[current] = await map(items[current]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return results.flatMap((item) => (item ? [item] : []));
}

function urlsIn(text: string) {
  return text.match(/https?:\/\/[^\s<>"']+/gi)?.map((url) => url.replace(/[),.;]+$/g, "")) ?? [];
}

function summaryCount(value: unknown) {
  if (!value || typeof value !== "object" || !("summary" in value)) return 0;
  const summary = (value as { summary?: unknown }).summary;
  if (!summary || typeof summary !== "object" || !("total_count" in summary)) return 0;
  return count((summary as { total_count?: unknown }).total_count);
}

function nestedCount(value: unknown) {
  if (!value || typeof value !== "object" || !("count" in value)) return 0;
  return count((value as { count?: unknown }).count);
}

function count(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function text(value: unknown) {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(Math.trunc(value));
  return "";
}
