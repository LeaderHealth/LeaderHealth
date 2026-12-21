import { facebookLinkToken } from "./social-match";
import { youtubeVideoId } from "./compliance-rules";
import {
  exactIdMatches,
  facebookStoryMatches,
  googleVideoRows,
  impressionsFor,
  metaAdRows,
  tiktokSparkRows,
  type AdsNetwork,
} from "./ads-match";
import { refreshGoogleAdsToken, refreshTikTokAdsToken } from "./social-oauth";
import {
  SocialError,
  loadAdsConnection,
  markAdsReconnect,
  oauthTokenExpired,
  saveAdsConnection,
  type AdsConnectionSecret,
} from "./social-store";

const GRAPH = "https://graph.facebook.com/v21.0";
const TIKTOK_ADS = "https://business-api.tiktok.com/open_api/v1.3";
const GOOGLE_ADS = "https://googleads.googleapis.com/v21";

export type PaidViewTarget = {
  format: string | null;
  postUrl: string | null;
  instagramMediaId: string | null;
  tiktokVideoId: string | null;
};

export async function currentAdsConnection(connection: AdsConnectionSecret) {
  if (tokenFresh(connection.expiresAt)) return connection;
  if (connection.network === "meta" || !connection.refreshToken) throw new SocialError("expired");
  if (connection.network === "tiktok") {
    const next = await refreshTikTokAdsToken(connection.refreshToken);
    const saved = { ...connection, accessToken: next.accessToken, refreshToken: next.refreshToken || connection.refreshToken, expiresAt: next.expiresAt };
    await saveAdsConnection(saved);
    return saved;
  }
  const next = await refreshGoogleAdsToken(connection.refreshToken);
  const saved = { ...connection, accessToken: next.accessToken, refreshToken: next.refreshToken || connection.refreshToken, expiresAt: next.expiresAt };
  await saveAdsConnection(saved);
  return saved;
}

export async function paidViewsForPost(connection: AdsConnectionSecret, target: PaidViewTarget) {
  if (connection.network === "meta") return metaPaidViews(connection, target);
  if (connection.network === "tiktok") return tiktokPaidViews(connection, target.tiktokVideoId);
  return googlePaidViews(connection, target.postUrl ? youtubeVideoId(target.postUrl) : null);
}

export async function refreshPaidViews(code: string, network: AdsNetwork, target: PaidViewTarget) {
  const connection = await loadAdsConnection(code, network);
  if (!connection) return null;
  try {
    const current = await currentAdsConnection(connection);
    const paid = await paidViewsForPost(current, target);
    await markAdsReconnect(code, network, false);
    return paid;
  } catch (error) {
    if (error instanceof SocialError && error.code === "expired") await markAdsReconnect(code, network, true);
    throw error;
  }
}

async function metaPaidViews(connection: AdsConnectionSecret, target: PaidViewTarget) {
  const rows = metaAdRows(await metaAdsBody(connection));
  if (target.format?.startsWith("instagram")) {
    const mediaId = target.instagramMediaId ?? "";
    return impressionsFor(rows.instagram, (id) => exactIdMatches(id, mediaId));
  }
  const token = target.postUrl ? facebookLinkToken(target.postUrl) ?? "" : "";
  return impressionsFor(rows.facebook, (id) => facebookStoryMatches(id, token));
}

async function tiktokPaidViews(connection: AdsConnectionSecret, videoId: string | null) {
  const [adsBody, reportBody] = await Promise.all([tiktokAdsBody(connection), tiktokReportBody(connection)]);
  const rows = tiktokSparkRows(adsBody, reportBody);
  return impressionsFor(rows, (id) => exactIdMatches(id, videoId ?? ""));
}

async function googlePaidViews(connection: AdsConnectionSecret, videoId: string | null) {
  const rows = googleVideoRows(await googleAdsBody(connection));
  return impressionsFor(rows, (id) => exactIdMatches(id, videoId ?? ""));
}

async function metaAdsBody(connection: AdsConnectionSecret) {
  const accountId = connection.accountId.startsWith("act_") ? connection.accountId : `act_${connection.accountId}`;
  let next: string | null = `${GRAPH}/${encodeURIComponent(accountId)}/ads?fields=creative{object_story_id,effective_object_story_id,source_instagram_media_id},insights.date_preset(maximum){impressions}&limit=100`;
  const data: unknown[] = [];
  for (let page = 0; page < 5 && next; page += 1) {
    const body = await readJson(next, { Authorization: `Bearer ${connection.accessToken}` });
    if (Array.isArray(body.data)) data.push(...body.data);
    next = body.paging && typeof body.paging === "object" && "next" in body.paging && typeof body.paging.next === "string" ? body.paging.next : null;
  }
  return { data };
}

async function tiktokAdsBody(connection: AdsConnectionSecret) {
  const url = new URL(`${TIKTOK_ADS}/ad/get/`);
  url.searchParams.set("advertiser_id", connection.accountId);
  url.searchParams.set("page_size", "100");
  return readJson(url, { "Access-Token": connection.accessToken });
}

async function tiktokReportBody(connection: AdsConnectionSecret) {
  const today = new Date().toISOString().slice(0, 10);
  return readJson(`${TIKTOK_ADS}/report/integrated/get/`, {
    "Access-Token": connection.accessToken,
    "Content-Type": "application/json",
  }, {
    advertiser_id: connection.accountId,
    service_type: "AUCTION",
    report_type: "BASIC",
    data_level: "AUCTION_AD",
    dimensions: ["ad_id"],
    metrics: ["impressions"],
    query_lifetime: true,
    start_date: "2020-01-01",
    end_date: today,
    page_size: 1000,
  });
}

async function googleAdsBody(connection: AdsConnectionSecret) {
  const today = new Date().toISOString().slice(0, 10);
  return readJson(`${GOOGLE_ADS}/customers/${encodeURIComponent(connection.accountId)}/googleAds:searchStream`, {
    Authorization: `Bearer ${connection.accessToken}`,
    "developer-token": process.env.GOOGLE_ADS_DEVELOPER_TOKEN?.trim() ?? "",
    "Content-Type": "application/json",
  }, {
    query: `SELECT video.id, metrics.impressions FROM video WHERE segments.date BETWEEN '2016-01-01' AND '${today}'`,
  });
}

async function readJson(url: string | URL, headers: Record<string, string>, body?: unknown) {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (response.status === 401 || oauthTokenExpired(payload)) throw new SocialError("expired");
  if (!response.ok || payload == null || typeof payload !== "object") throw new SocialError("unavailable");
  return payload as Record<string, unknown> & { data?: unknown; paging?: { next?: unknown } };
}

function tokenFresh(expiresAt: string | null) {
  if (!expiresAt) return true;
  const time = Date.parse(expiresAt);
  return Number.isFinite(time) && time - Date.now() > 60_000;
}
