import { facebookPostUrl, tiktokPostUrl } from "./post-format";
import { SocialError, oauthTokenExpired, type FacebookPageSecret, type TikTokConnectionSecret, type YouTubeConnectionSecret } from "./social-store";
import { facebookLinkToken, type SocialPost } from "./social-match";

const GRAPH = "https://graph.facebook.com/v21.0";
const INSTAGRAM_GRAPH = "https://graph.instagram.com/v21.0";

const FACEBOOK_COUNT_FIELDS = "shares,comments.summary(true).limit(0),reactions.limit(0).summary(true)";
const FACEBOOK_POST_FIELDS = `id,message,description,message_tags,permalink_url,created_time,${FACEBOOK_COUNT_FIELDS}`;
const FACEBOOK_PROFILE_FIELDS = `id,message,message_tags,permalink_url,created_time,${FACEBOOK_COUNT_FIELDS}`;

export async function fetchFacebookVideos(page: FacebookPageSecret) {
  const posts = await graphList(
    `/${page.accountId}/videos`,
    page.accessToken,
    `id,description,permalink_url,created_time,${FACEBOOK_COUNT_FIELDS}`,
    "id,description,permalink_url,created_time,comments.summary(true).limit(0)",
  );
  return mapPool(posts, 4, (item) => facebookPost(page, item));
}

export async function facebookAccountIsProfile(page: FacebookPageSecret) {
  const url = new URL(`${GRAPH}/${page.accountId}/published_posts`);
  url.searchParams.set("fields", "id");
  url.searchParams.set("limit", "1");
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${page.accessToken}` },
    signal: AbortSignal.timeout(15000),
  });
  const body: unknown = await response.json().catch(() => null);
  if (oauthTokenExpired(body)) throw new SocialError("expired");
  if (response.ok) return false;
  if (!body || typeof body !== "object" || !("error" in body)) return false;
  const error = (body as { error?: { code?: unknown; message?: unknown } }).error;
  return error?.code === 100 && typeof error.message === "string" && error.message.includes("published_posts");
}

export async function fetchFacebookPosts(page: FacebookPageSecret) {
  const fallback = "id,message,permalink_url,created_time,shares,comments.summary(true).limit(0)";
  const posts = await graphList(`/${page.accountId}/published_posts`, page.accessToken, FACEBOOK_POST_FIELDS, fallback);
  return mapPool(posts, 4, (item) => facebookPost(page, item));
}

export async function fetchFacebookProfilePosts(profile: { accountId: string; accountName: string; accessToken: string }) {
  const posts = await profileFeed(profile.accessToken);
  const videos = await profileVideos(profile.accessToken);
  const seen = new Set(posts.map((item) => text(item.id)));
  const items = [...posts, ...videos.filter((item) => !seen.has(text(item.id)))];
  return mapPool(items, 4, async (item) => facebookProfilePost(profile, item, await profileInsightMap(profile.accessToken, item)));
}

export type TrackedCounts = {
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  reach: number | null;
  views: number | null;
};

export type YouTubeVideoSnapshot = {
  id: string;
  channelId: string;
  caption: string;
  views: number | null;
  likes: number | null;
  comments: number | null;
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

export type YouTubeCommunityPost = {
  id: string;
  caption: string;
};

export function youtubeCommunityMatch(postId: string, items: readonly Record<string, unknown>[]) {
  for (const item of items) {
    const snippet = item.snippet && typeof item.snippet === "object" ? item.snippet as Record<string, unknown> : null;
    const id = text(item.id);
    if (!snippet || text(snippet.type) !== "bulletin" || id !== postId) continue;
    return { id, caption: [text(snippet.title), text(snippet.description)].filter(Boolean).join("\n") };
  }
  return null;
}

export async function readYouTubeCommunityPost(token: string, postId: string): Promise<YouTubeCommunityPost | null> {
  let pageToken = "";
  for (let page = 0; page < 3; page += 1) {
    const url = new URL("https://www.googleapis.com/youtube/v3/activities");
    url.searchParams.set("part", "snippet");
    url.searchParams.set("mine", "true");
    url.searchParams.set("maxResults", "50");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const body = await youtubeJson(token, url);
    const match = youtubeCommunityMatch(postId, youtubeItems(body));
    if (match) return match;
    pageToken = text(body.nextPageToken);
    if (!pageToken) return null;
  }
  return null;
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
    ...youtubeStatisticCounts(statistics),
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

export type CountedPost = SocialPost & { counts: TrackedCounts };

export function trackedCounts(post: SocialPost): TrackedCounts | null {
  return "counts" in post ? (post as CountedPost).counts : null;
}

function facebookProfilePost(profile: { accountId: string; accountName: string }, item: Record<string, unknown>, insights: Map<string, number>): CountedPost | null {
  const id = text(item.id);
  if (!id) return null;
  const caption = text(item.message) || text(item.description);
  const counts = facebookTrackedCounts(item, insights);
  return {
    id,
    network: "facebook",
    accountId: profile.accountId,
    accountName: profile.accountName,
    caption,
    tagIds: facebookTagIds(item),
    links: urlsIn(caption),
    permalink: text(item.permalink_url),
    createdAt: text(item.created_time),
    impressions: counts.views ?? 0,
    reach: counts.reach ?? 0,
    likes: counts.likes ?? 0,
    comments: counts.comments ?? 0,
    shares: counts.shares ?? 0,
    saves: 0,
    counts,
  };
}

async function facebookPost(page: FacebookPageSecret, item: Record<string, unknown>): Promise<CountedPost | null> {
  const id = text(item.id);
  if (!id) return null;
  const insights = await insightValues(id, page.accessToken, ["post_media_view", "post_total_media_view_unique"], ["post_impressions", "post_impressions_unique"]);
  const caption = text(item.message) || text(item.description);
  const counts = facebookTrackedCounts(item, insights);
  return {
    id,
    network: "facebook",
    accountId: page.accountId,
    accountName: page.accountName,
    caption,
    tagIds: facebookTagIds(item),
    links: urlsIn(caption),
    permalink: text(item.permalink_url),
    createdAt: text(item.created_time),
    impressions: counts.views ?? 0,
    reach: counts.reach ?? 0,
    likes: counts.likes ?? 0,
    comments: counts.comments ?? 0,
    shares: counts.shares ?? 0,
    saves: 0,
    counts,
  };
}

export type InstagramMediaSnapshot = {
  id: string;
  permalink: string;
  caption: string;
  likes: number | null;
  comments: number | null;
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
  const posts = await graphList(`/${page.instagramAccountId}/media`, page.accessToken, "id,caption,permalink", undefined, mediaHost(page));
  return posts.flatMap((item) => {
    const id = text(item.id);
    if (!id) return [];
    const media: InstagramMediaSnapshot = {
      id,
      permalink: text(item.permalink),
      caption: text(item.caption),
      likes: null,
      comments: null,
      shares: null,
      saves: null,
      reach: null,
      views: null,
    };
    return [media];
  });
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
    ...instagramTrackedCounts(item, insights),
  };
}

async function insightKnown(id: string, token: string, host = GRAPH) {
  const [primary, engagement] = await Promise.all([
    insightMap(id, token, ["views", "reach", "saved", "shares"], host),
    insightMap(id, token, ["likes", "comments"], host),
  ]);
  const base = primary.size > 0 ? primary : await insightMap(id, token, ["reach", "saved"], host);
  for (const [key, value] of engagement) base.set(key, value);
  return base;
}

function insightMetric(map: Map<string, number>, key: string) {
  return map.has(key) ? (map.get(key) ?? null) : null;
}

export function instagramTrackedCounts(item: { like_count?: unknown; comments_count?: unknown }, insights: Map<string, number>): TrackedCounts {
  return {
    likes: givenCount(item.like_count) ?? insightMetric(insights, "likes"),
    comments: givenCount(item.comments_count) ?? insightMetric(insights, "comments"),
    shares: insightMetric(insights, "shares"),
    saves: insightMetric(insights, "saved"),
    reach: insightMetric(insights, "reach"),
    views: insightMetric(insights, "views"),
  };
}

export function facebookTrackedCounts(item: { reactions?: unknown; comments?: unknown; shares?: unknown }, insights: Map<string, number>): TrackedCounts {
  return {
    likes: summaryCount(item.reactions),
    comments: summaryCount(item.comments),
    shares: nestedCount(item.shares),
    saves: null,
    reach: mappedCount(insights, "post_total_media_view_unique", "post_impressions_unique", "total_video_views_unique"),
    views: mappedCount(insights, "post_media_view", "post_video_views", "post_impressions", "fb_reels_total_plays", "total_video_views", "blue_reels_play_count"),
  };
}

export function tiktokVideoCounts(video: { like_count?: unknown; comment_count?: unknown; share_count?: unknown; view_count?: unknown }): TrackedCounts {
  return {
    likes: givenCount(video.like_count),
    comments: givenCount(video.comment_count),
    shares: givenCount(video.share_count),
    saves: null,
    reach: null,
    views: givenCount(video.view_count),
  };
}

export function youtubeStatisticCounts(statistics: { viewCount?: unknown; likeCount?: unknown; commentCount?: unknown } | null | undefined) {
  return {
    views: givenCount(statistics?.viewCount),
    likes: givenCount(statistics?.likeCount),
    comments: givenCount(statistics?.commentCount),
  };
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

export function tiktokVideoPageUrl(value: string) {
  const canonical = tiktokPostUrl(value);
  if (!canonical || !/\/(?:video|photo)\/[0-9]{8,30}\/$/.test(new URL(canonical).pathname)) return null;
  return canonical;
}

function tiktokPageHost(value: string) {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return host === "tiktok.com" || host.endsWith(".tiktok.com");
  } catch {
    return false;
  }
}

function videoPageInText(body: string) {
  const match = body.replace(/\\\//g, "/").match(/https:\/\/(?:www\.)?tiktok\.com\/@[A-Za-z0-9._]{2,24}\/video\/[0-9]{8,30}/);
  return match ? tiktokVideoPageUrl(match[0]) : null;
}

export function settledTikTokVideoUrl(start: string, landed: { url: string; body: string } | null) {
  const accepted = tiktokPostUrl(start);
  if (!accepted) return null;
  const direct = tiktokVideoPageUrl(accepted);
  if (direct) return direct;
  if (!landed) return null;
  const fromFinal = tiktokVideoPageUrl(landed.url);
  if (fromFinal) return fromFinal;
  if (!tiktokPageHost(landed.url)) return null;
  return videoPageInText(landed.body);
}

export function settledFacebookWatchUrl(start: string, landed: { url: string } | null) {
  const accepted = facebookPostUrl(start);
  if (!accepted) return null;
  if (!facebookShortLink(accepted)) return accepted;
  if (!landed) return null;
  const resolved = facebookPostUrl(landed.url);
  if (!resolved || facebookShortLink(resolved) || !facebookLinkToken(resolved)) return null;
  return resolved;
}

function facebookShortLink(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (host === "fb.watch" || host === "fb.me") return true;
    return url.pathname.split("/").filter(Boolean)[0] === "share";
  } catch {
    return false;
  }
}

export async function resolveFacebookWatchUrl(url: string, fetchPage: (url: string, init: RequestInit) => Promise<Response> = fetch) {
  const accepted = facebookPostUrl(url);
  if (!accepted || !facebookShortLink(accepted)) return accepted;
  try {
    const response = await fetchPage(accepted, {
      redirect: "follow",
      headers: { "user-agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(8000),
    });
    return settledFacebookWatchUrl(accepted, { url: response.url || "" });
  } catch {
    return null;
  }
}

export async function resolveTikTokVideoUrl(url: string, fetchPage: (url: string, init: RequestInit) => Promise<Response> = fetch) {
  const accepted = tiktokPostUrl(url);
  if (!accepted) return null;
  if (tiktokVideoPageUrl(accepted)) return tiktokVideoPageUrl(accepted);
  try {
    const response = await fetchPage(accepted, {
      redirect: "follow",
      headers: { "user-agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(8000),
    });
    const landedUrl = response.url || "";
    const body = tiktokVideoPageUrl(landedUrl) || !tiktokPageHost(landedUrl) ? "" : (await response.text()).slice(0, 200_000);
    return settledTikTokVideoUrl(accepted, { url: landedUrl, body });
  } catch {
    return null;
  }
}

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
    const counts = tiktokVideoCounts(video);
    const post: CountedPost = {
      id,
      network: "tiktok",
      accountId: connection.accountId,
      accountName: connection.accountName,
      caption,
      links: urlsIn(caption),
      permalink: text(video.share_url),
      createdAt: created,
      impressions: counts.views ?? 0,
      reach: 0,
      likes: counts.likes ?? 0,
      comments: counts.comments ?? 0,
      shares: counts.shares ?? 0,
      saves: 0,
      counts,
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

async function profileFeed(token: string) {
  const url = new URL(`${GRAPH}/me`);
  url.searchParams.set("fields", `feed.limit(100){${FACEBOOK_PROFILE_FIELDS},attachments{media_type,type,target{id}}}`);
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15000),
  });
  const body: unknown = await response.json().catch(() => null);
  if (oauthTokenExpired(body)) throw new SocialError("expired");
  if (!response.ok || !body || typeof body !== "object") throw new SocialError("unavailable");
  const feed = "feed" in body ? body.feed : null;
  if (feed && typeof feed === "object" && "error" in feed) throw new SocialError("unavailable");
  const data = feed && typeof feed === "object" && "data" in feed && Array.isArray(feed.data) ? feed.data : [];
  return data.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object");
}

async function profileVideos(token: string) {
  try {
    return await graphList("/me/videos", token, `id,description,permalink_url,created_time,${FACEBOOK_COUNT_FIELDS}`);
  } catch (error) {
    if (error instanceof SocialError && error.code === "expired") throw error;
    return [];
  }
}

async function profileInsightMap(token: string, item: Record<string, unknown>) {
  const id = text(item.id);
  const insights = id
    ? await insightValues(id, token, ["post_media_view", "post_total_media_view_unique"], ["post_video_views", "post_impressions", "post_impressions_unique"])
    : new Map<string, number>();
  if (mappedCount(insights, "post_media_view", "post_video_views", "post_impressions") != null) return insights;
  const videoId = profileVideoId(item) || id;
  if (!videoId) return insights;
  const video = await insightMap(videoId, token, ["fb_reels_total_plays", "total_video_views", "blue_reels_play_count", "total_video_views_unique", "post_impressions_unique"], GRAPH, "video_insights", "lifetime");
  for (const [key, value] of video) {
    if (!insights.has(key)) insights.set(key, value);
  }
  return insights;
}

function profileVideoId(item: Record<string, unknown>) {
  const attachments = item.attachments;
  const data = attachments && typeof attachments === "object" && "data" in attachments && Array.isArray((attachments as { data?: unknown }).data) ? (attachments as { data: unknown[] }).data : [];
  for (const entry of data) {
    if (!entry || typeof entry !== "object" || !("target" in entry)) continue;
    const target = (entry as { target?: unknown }).target;
    if (!target || typeof target !== "object" || !("id" in target)) continue;
    const id = text((target as { id?: unknown }).id);
    if (id && id !== text(item.id)) return id;
  }
  return "";
}

async function insightMap(id: string, token: string, metrics: string[], host = GRAPH, edge = "insights", period?: string) {
  const url = new URL(`${host}/${id}/${edge}`);
  url.searchParams.set("metric", metrics.join(","));
  if (period) url.searchParams.set("period", period);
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
    const record = item as { name?: unknown; values?: unknown; total_value?: unknown };
    const name = text(record.name);
    const value = insightValue(record);
    if (name && value != null) values.set(name, value);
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
  if (!value || typeof value !== "object" || !("summary" in value)) return null;
  const summary = (value as { summary?: unknown }).summary;
  if (!summary || typeof summary !== "object" || !("total_count" in summary)) return null;
  return givenCount((summary as { total_count?: unknown }).total_count);
}

function nestedCount(value: unknown) {
  if (!value || typeof value !== "object" || !("count" in value)) return null;
  return givenCount((value as { count?: unknown }).count);
}

function mappedCount(map: Map<string, number>, ...keys: string[]) {
  for (const key of keys) {
    if (map.has(key)) return map.get(key) ?? null;
  }
  return null;
}

/** A count the network sent, including 0. An omitted or non-numeric field stays missing. */
export function givenCount(value: unknown): number | null {
  if (typeof value === "string" && /^\d+$/.test(value)) return givenCount(Number(value));
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1_000_000_000) return null;
  return Math.floor(value);
}

/** Reads an insights row from either the lifetime values list or total_value. */
export function insightValue(record: { values?: unknown; total_value?: unknown }): number | null {
  const total = record.total_value;
  if (total && typeof total === "object" && "value" in total) {
    const parsed = givenCount((total as { value?: unknown }).value);
    if (parsed != null) return parsed;
  }
  const list = Array.isArray(record.values) ? record.values : [];
  const latest = list.at(-1);
  if (latest && typeof latest === "object" && "value" in latest) return givenCount((latest as { value?: unknown }).value);
  return null;
}

function count(value: unknown) {
  return givenCount(value) ?? 0;
}

function facebookTagIds(item: Record<string, unknown>) {
  const ids: string[] = [];
  for (const key of ["message_tags", "description_tags"]) {
    const tags = item[key];
    if (!Array.isArray(tags)) continue;
    for (const tag of tags) {
      if (!tag || typeof tag !== "object") continue;
      const id = text((tag as { id?: unknown }).id);
      if (id) ids.push(id);
    }
  }
  return ids;
}

function text(value: unknown) {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(Math.trunc(value));
  return "";
}
