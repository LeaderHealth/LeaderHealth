import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { absoluteUrl } from "@/lib/seo/schema";
import { normalizeAffiliateCode } from "./code";
import {
  SocialError,
  oauthTokenExpired,
  type AdsConnectionSecret,
  type FacebookPageSecret,
  type InstagramConnectionSecret,
  type SnapchatConnectionSecret,
  type TikTokConnectionSecret,
  type YouTubeConnectionSecret,
} from "./social-store";

const GRAPH = "https://graph.facebook.com/v21.0";
const STATE_MS = 10 * 60 * 1000;
const ACCOUNT_ID = /^[A-Za-z0-9._-]{1,128}$/;
const VERIFIER = /^[A-Za-z0-9\-._~]{43,128}$/;
export const TIKTOK_PKCE_COOKIE = "lh_tiktok_pkce";

export function metaConfigured() {
  return Boolean(process.env.FACEBOOK_APP_ID?.trim() && process.env.FACEBOOK_APP_SECRET?.trim() && process.env.FACEBOOK_CONFIG_ID?.trim());
}

export function profileConfigured() {
  return Boolean(process.env.FACEBOOK_PROFILE_APP_ID?.trim() && process.env.FACEBOOK_PROFILE_APP_SECRET?.trim());
}

export function instagramConfigured() {
  return Boolean(process.env.INSTAGRAM_APP_ID?.trim() && process.env.INSTAGRAM_APP_SECRET?.trim() && process.env.INSTAGRAM_CONFIG_ID?.trim());
}

export function youtubeConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
}

export function tiktokConfigured() {
  return Boolean(process.env.TIKTOK_CLIENT_KEY?.trim() && process.env.TIKTOK_CLIENT_SECRET?.trim());
}

export function snapchatConfigured() {
  return Boolean(process.env.SNAPCHAT_CLIENT_ID?.trim() && process.env.SNAPCHAT_CLIENT_SECRET?.trim());
}

export function metaAdsConfigured() {
  const app = metaAdsApp();
  return Boolean(app.id && app.secret);
}

export function tiktokAdsConfigured() {
  const app = tiktokAdsApp();
  return Boolean(app.id && app.secret);
}

export function googleAdsConfigured() {
  const app = googleAdsApp();
  return Boolean(app.id && app.secret);
}

export function metaRedirectUri() {
  return absoluteUrl("/api/affiliate/social/meta/callback");
}

export function instagramRedirectUri() {
  const configured = process.env.INSTAGRAM_REDIRECT_URI?.trim();
  return configured || metaRedirectUri();
}

export function tiktokRedirectUri() {
  return absoluteUrl("/api/affiliate/social/tiktok/callback");
}

export function youtubeRedirectUri() {
  return absoluteUrl("/api/affiliate/social/youtube/callback");
}

export function snapchatRedirectUri() {
  return absoluteUrl("/api/affiliate/social/snapchat/callback");
}

export function signSocialState(input: { code: string; network: "facebook" | "instagram" | "tiktok" | "youtube" | "snapchat" | "meta-ads" | "tiktok-ads" | "google-ads"; profile?: boolean; now?: number }) {
  const code = normalizeAffiliateCode(input.code);
  const secret = sessionSecret();
  if (!code || !secret) return null;
  const payload: { code: string; network: typeof input.network; exp: number; profile?: true } = { code, network: input.network, exp: (input.now ?? Date.now()) + STATE_MS };
  if (input.profile) payload.profile = true;
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${signature}`;
}

export function readSocialState(value: string, now = Date.now()) {
  const secret = sessionSecret();
  const separator = value.lastIndexOf(".");
  if (!secret || separator <= 0) return null;
  const body = value.slice(0, separator);
  const signature = value.slice(separator + 1);
  const expected = createHmac("sha256", secret).update(body).digest("base64url");
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { code?: unknown; network?: unknown; exp?: unknown; profile?: unknown };
    const code = normalizeAffiliateCode(parsed.code);
    const network = parsed.network === "facebook" || parsed.network === "instagram" || parsed.network === "tiktok" || parsed.network === "youtube" || parsed.network === "snapchat" || parsed.network === "meta-ads" || parsed.network === "tiktok-ads" || parsed.network === "google-ads" ? parsed.network : null;
    if (!code || !network || typeof parsed.exp !== "number" || parsed.exp < now) return null;
    const result: { code: string; network: typeof network; profile?: true } = { code, network };
    if (parsed.profile === true) result.profile = true;
    return result;
  } catch {
    return null;
  }
}

export function metaAuthorizeUrl(state: string) {
  const url = new URL("https://www.facebook.com/v21.0/dialog/oauth");
  url.searchParams.set("client_id", process.env.FACEBOOK_APP_ID?.trim() ?? "");
  url.searchParams.set("redirect_uri", metaRedirectUri());
  url.searchParams.set("state", state);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("config_id", env("FACEBOOK_CONFIG_ID"));
  return url.toString();
}

export function profileAuthorizeUrl(state: string) {
  const url = new URL("https://www.facebook.com/v21.0/dialog/oauth");
  url.searchParams.set("client_id", env("FACEBOOK_PROFILE_APP_ID"));
  url.searchParams.set("redirect_uri", metaRedirectUri());
  url.searchParams.set("state", state);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "user_posts,public_profile");
  return url.toString();
}

export function instagramAuthorizeUrl(state: string) {
  const url = new URL("https://www.facebook.com/dialog/oauth");
  url.searchParams.set("client_id", env("INSTAGRAM_APP_ID"));
  url.searchParams.set("config_id", env("INSTAGRAM_CONFIG_ID"));
  url.searchParams.set("redirect_uri", instagramRedirectUri());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "login");
  return url.toString();
}

export function tiktokCodeVerifier() {
  return randomBytes(48).toString("base64url");
}

export function tiktokCodeChallenge(verifier: string) {
  return createHash("sha256").update(verifier).digest("hex");
}

export function sealTikTokVerifier(verifier: string, now = Date.now()) {
  const secret = sessionSecret();
  if (!secret || !VERIFIER.test(verifier)) return null;
  const body = Buffer.from(JSON.stringify({ verifier, exp: now + STATE_MS })).toString("base64url");
  return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;
}

export function openTikTokVerifier(value: string, now = Date.now()) {
  const secret = sessionSecret();
  const separator = value.lastIndexOf(".");
  if (!secret || separator <= 0) return null;
  const body = value.slice(0, separator);
  const signature = value.slice(separator + 1);
  const expected = createHmac("sha256", secret).update(body).digest("base64url");
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { verifier?: unknown; exp?: unknown };
    if (typeof parsed.verifier !== "string" || !VERIFIER.test(parsed.verifier) || typeof parsed.exp !== "number" || parsed.exp < now) return null;
    return parsed.verifier;
  } catch {
    return null;
  }
}

export function snapchatAuthorizeUrl(state: string) {
  const url = new URL("https://accounts.snapchat.com/login/oauth2/authorize");
  url.searchParams.set("client_id", env("SNAPCHAT_CLIENT_ID"));
  url.searchParams.set("redirect_uri", snapchatRedirectUri());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "snapchat-profile-api");
  url.searchParams.set("state", state);
  return url.toString();
}

export function youtubeAuthorizeUrl(state: string) {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", env("GOOGLE_CLIENT_ID"));
  url.searchParams.set("redirect_uri", youtubeRedirectUri());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "https://www.googleapis.com/auth/youtube.readonly");
  url.searchParams.set("state", state);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  return url.toString();
}

export function tiktokAuthorizeUrl(state: string, verifier: string) {
  const url = new URL("https://www.tiktok.com/v2/auth/authorize/");
  url.searchParams.set("client_key", process.env.TIKTOK_CLIENT_KEY?.trim() ?? "");
  url.searchParams.set("redirect_uri", tiktokRedirectUri());
  url.searchParams.set("state", state);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "user.info.basic,video.list");
  url.searchParams.set("code_challenge", tiktokCodeChallenge(verifier));
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

export async function exchangeMetaCode(oauthCode: string) {
  if (!metaConfigured()) throw new SocialError("setup");
  return exchangeMetaApp(env("FACEBOOK_APP_ID"), env("FACEBOOK_APP_SECRET"), metaRedirectUri(), oauthCode);
}

export async function exchangeFacebookProfileCode(oauthCode: string) {
  if (!profileConfigured()) throw new SocialError("setup");
  const shortToken = await metaAccessToken({
    client_id: env("FACEBOOK_PROFILE_APP_ID"),
    client_secret: env("FACEBOOK_PROFILE_APP_SECRET"),
    redirect_uri: metaRedirectUri(),
    code: oauthCode,
  });
  const durable = await metaAccessToken({
    grant_type: "fb_exchange_token",
    client_id: env("FACEBOOK_PROFILE_APP_ID"),
    client_secret: env("FACEBOOK_PROFILE_APP_SECRET"),
    fb_exchange_token: shortToken.accessToken,
  });
  const profile = await facebookProfile(durable.accessToken);
  if (!profile) throw new SocialError("unavailable");
  return { accountId: profile.accountId, accountName: profile.accountName, accessToken: durable.accessToken };
}

export async function exchangeInstagramCode(oauthCode: string): Promise<Omit<InstagramConnectionSecret, "code" | "network">> {
  if (!instagramConfigured()) throw new SocialError("setup");
  const token = await metaAccessToken({
    client_id: env("INSTAGRAM_APP_ID"),
    client_secret: env("INSTAGRAM_APP_SECRET"),
    redirect_uri: instagramRedirectUri(),
    code: oauthCode,
  });
  const account = await assignedInstagramAccount(token.accessToken);
  if (!account) throw new SocialError("unavailable");
  return {
    accountId: account.accountId,
    accountName: account.accountName,
    accessToken: token.accessToken,
    expiresAt: token.expiresAt,
  };
}

async function exchangeMetaApp(clientId: string, clientSecret: string, redirectUri: string, oauthCode: string) {
  const shortToken = await metaAccessToken({
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    code: oauthCode,
  });
  const durable = await metaAccessToken({
    grant_type: "fb_exchange_token",
    client_id: clientId,
    client_secret: clientSecret,
    fb_exchange_token: shortToken.accessToken,
  });
  const userToken = durable.accessToken;
  const pages = await facebookPages(userToken);
  if (pages.length > 0) return { userAccessToken: userToken, pages };
  const profile = await facebookProfile(userToken);
  if (!profile) throw new SocialError("unavailable");
  return {
    userAccessToken: userToken,
    pages: [{
      accountId: profile.accountId,
      accountName: profile.accountName,
      accessToken: userToken,
      instagramAccountId: null,
      instagramAccountName: null,
    }],
  };
}

async function facebookPages(userToken: string) {
  try {
    return await metaPages(userToken);
  } catch (error) {
    if (error instanceof SocialError && error.code === "unavailable") return [];
    throw error;
  }
}

async function facebookProfile(token: string) {
  const url = new URL(`${GRAPH}/me`);
  url.searchParams.set("fields", "id,name");
  const body = await readJson(url, token);
  const accountId = asAccountId(body.id);
  if (!accountId) return null;
  return { accountId, accountName: label(body.name) ?? accountId };
}

export async function exchangeTikTokCode(oauthCode: string, verifier: string): Promise<Omit<TikTokConnectionSecret, "code">> {
  if (!tiktokConfigured() || !VERIFIER.test(verifier)) throw new SocialError("setup");
  const token = await tiktokToken({
    client_key: env("TIKTOK_CLIENT_KEY"),
    client_secret: env("TIKTOK_CLIENT_SECRET"),
    code: oauthCode,
    grant_type: "authorization_code",
    redirect_uri: tiktokRedirectUri(),
    code_verifier: verifier,
  });
  const profile = await tiktokProfile(token.accessToken);
  return {
    network: "tiktok",
    accountId: profile.accountId ?? token.accountId,
    accountName: profile.accountName ?? token.accountId,
    accessToken: token.accessToken,
    refreshToken: token.refreshToken,
    expiresAt: token.expiresAt,
  };
}

export async function exchangeSnapchatCode(oauthCode: string): Promise<Omit<SnapchatConnectionSecret, "code">> {
  if (!snapchatConfigured()) throw new SocialError("setup");
  const token = await snapchatToken({
    grant_type: "authorization_code",
    client_id: env("SNAPCHAT_CLIENT_ID"),
    client_secret: env("SNAPCHAT_CLIENT_SECRET"),
    code: oauthCode,
    redirect_uri: snapchatRedirectUri(),
  });
  const profile = await snapchatProfile(token.accessToken);
  if (!profile) throw new SocialError("profile");
  return {
    network: "snapchat",
    accountId: profile.accountId,
    accountName: profile.accountName,
    accessToken: token.accessToken,
    refreshToken: token.refreshToken,
    expiresAt: token.expiresAt,
  };
}

export async function exchangeYouTubeCode(oauthCode: string): Promise<Omit<YouTubeConnectionSecret, "code">> {
  if (!youtubeConfigured()) throw new SocialError("setup");
  const token = await googleToken({
    code: oauthCode,
    client_id: env("GOOGLE_CLIENT_ID"),
    client_secret: env("GOOGLE_CLIENT_SECRET"),
    redirect_uri: youtubeRedirectUri(),
    grant_type: "authorization_code",
  });
  const channel = await youtubeChannel(token.accessToken);
  if (!channel) throw new SocialError("channel");
  return {
    network: "youtube",
    accountId: channel.accountId,
    accountName: channel.accountName,
    accessToken: token.accessToken,
    refreshToken: token.refreshToken,
    expiresAt: token.expiresAt,
  };
}

export async function refreshSnapchatToken(refreshToken: string) {
  if (!snapchatConfigured()) throw new SocialError("setup");
  return snapchatToken({
    grant_type: "refresh_token",
    client_id: env("SNAPCHAT_CLIENT_ID"),
    client_secret: env("SNAPCHAT_CLIENT_SECRET"),
    refresh_token: refreshToken,
  });
}

export async function refreshYouTubeToken(refreshToken: string) {
  if (!youtubeConfigured()) throw new SocialError("setup");
  return googleToken({
    client_id: env("GOOGLE_CLIENT_ID"),
    client_secret: env("GOOGLE_CLIENT_SECRET"),
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
}

export async function refreshTikTokToken(refreshToken: string) {
  if (!tiktokConfigured()) throw new SocialError("setup");
  return tiktokToken({
    client_key: env("TIKTOK_CLIENT_KEY"),
    client_secret: env("TIKTOK_CLIENT_SECRET"),
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
}

export async function revokeTikTokToken(token: string) {
  if (!tiktokConfigured() || !token.trim()) return false;
  try {
    const response = await fetch("https://open.tiktokapis.com/v2/oauth/revoke/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_key: env("TIKTOK_CLIENT_KEY"),
        client_secret: env("TIKTOK_CLIENT_SECRET"),
        token,
      }),
      signal: AbortSignal.timeout(15000),
    });
    const body = await response.json().catch(() => null);
    const error = body && typeof body === "object" && "error" in body ? body.error : null;
    if (!response.ok) return false;
    return typeof error !== "string" || error === "" || error === "ok";
  } catch {
    return false;
  }
}

export async function revokeYouTubeToken(token: string) {
  if (!token.trim()) return false;
  try {
    const response = await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }),
      signal: AbortSignal.timeout(15000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function revokeMetaPermissions(userToken: string) {
  if (!metaConfigured() || !userToken.trim()) return false;
  try {
    const url = new URL(`${GRAPH}/me/permissions`);
    url.searchParams.set("access_token", userToken);
    const response = await fetch(url, { method: "DELETE", signal: AbortSignal.timeout(15000) });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body || typeof body !== "object") return false;
    return "success" in body && body.success === true;
  } catch {
    return false;
  }
}

async function metaAccessToken(params: Record<string, string>) {
  const url = new URL(`${GRAPH}/oauth/access_token`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const body = await readJson(url);
  const accessToken = typeof body.access_token === "string" ? body.access_token : "";
  if (!accessToken) throw new SocialError("unavailable");
  const expiresIn = typeof body.expires_in === "number" ? body.expires_in : 0;
  return {
    accessToken,
    expiresAt: expiresIn > 0 ? new Date(Date.now() + expiresIn * 1000).toISOString() : null,
  };
}

async function assignedInstagramAccount(token: string) {
  const url = new URL(`${GRAPH}/me/assigned_instagram_accounts`);
  url.searchParams.set("fields", "id,username");
  const body = await readJson(url, token);
  const data = Array.isArray(body.data) ? body.data : [];
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const accountId = accountIdFrom(record.id);
    if (!accountId) continue;
    return { accountId, accountName: label(record.username) ?? accountId };
  }
  return null;
}

async function metaPages(userToken: string) {
  const pages: FacebookPageSecret[] = [];
  let next: string | null = `${GRAPH}/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}&limit=50`;
  for (let page = 0; page < 5 && next; page += 1) {
    const body = await readJson(next, userToken);
    const data = Array.isArray(body.data) ? body.data : [];
    for (const item of data) pages.push(...pageFromGraph(item));
    next = typeof body.paging === "object" && body.paging && "next" in body.paging && typeof body.paging.next === "string" ? body.paging.next : null;
  }
  return pages;
}

function pageFromGraph(value: unknown): FacebookPageSecret[] {
  if (!value || typeof value !== "object") return [];
  const page = value as Record<string, unknown>;
  const accountId = asAccountId(page.id);
  const accessToken = typeof page.access_token === "string" ? page.access_token : "";
  if (!accountId || !accessToken) return [];
  const instagram = page.instagram_business_account;
  const instagramRecord = instagram && typeof instagram === "object" ? (instagram as Record<string, unknown>) : null;
  return [
    {
      accountId,
      accountName: label(page.name) ?? accountId,
      accessToken,
      instagramAccountId: instagramRecord ? asAccountId(instagramRecord.id) : null,
      instagramAccountName: instagramRecord ? label(instagramRecord.username) : null,
    },
  ];
}

function accountIdFrom(value: unknown) {
  if (typeof value === "number" && Number.isSafeInteger(value)) return asAccountId(String(value));
  return asAccountId(value);
}

async function snapchatToken(params: Record<string, string>) {
  const response = await fetch("https://accounts.snapchat.com/login/oauth2/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.json().catch(() => null);
  if (oauthTokenExpired(body)) throw new SocialError("expired");
  if (!response.ok || !body || typeof body !== "object") throw new SocialError("unavailable");
  const record = body as Record<string, unknown>;
  const accessToken = typeof record.access_token === "string" ? record.access_token : "";
  if (!accessToken) throw new SocialError("unavailable");
  const expiresIn = typeof record.expires_in === "number" ? record.expires_in : 0;
  return {
    accessToken,
    refreshToken: typeof record.refresh_token === "string" ? record.refresh_token : "",
    expiresAt: expiresIn > 0 ? new Date(Date.now() + expiresIn * 1000).toISOString() : null,
  };
}

async function snapchatProfile(token: string) {
  const response = await fetch("https://businessapi.snapchat.com/v1/public_profiles/my_profile", {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.json().catch(() => null);
  if (response.status === 401 || oauthTokenExpired(body)) throw new SocialError("expired");
  if (!response.ok || !body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  const profile = record.public_profile && typeof record.public_profile === "object" ? (record.public_profile as Record<string, unknown>) : null;
  const accountId = asAccountId(profile?.id);
  if (!accountId) return null;
  return { accountId, accountName: label(profile?.display_name) ?? label(profile?.snap_user_name) ?? accountId };
}

async function googleToken(params: Record<string, string>) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.json().catch(() => null);
  if (oauthTokenExpired(body)) throw new SocialError("expired");
  if (!response.ok || !body || typeof body !== "object") throw new SocialError("unavailable");
  const record = body as Record<string, unknown>;
  const accessToken = typeof record.access_token === "string" ? record.access_token : "";
  if (!accessToken) throw new SocialError("unavailable");
  const expiresIn = typeof record.expires_in === "number" ? record.expires_in : 0;
  return {
    accessToken,
    refreshToken: typeof record.refresh_token === "string" ? record.refresh_token : "",
    expiresAt: expiresIn > 0 ? new Date(Date.now() + expiresIn * 1000).toISOString() : null,
  };
}

async function youtubeChannel(token: string) {
  const url = new URL("https://www.googleapis.com/youtube/v3/channels");
  url.searchParams.set("part", "snippet");
  url.searchParams.set("mine", "true");
  const body = await readJson(url, token);
  const items = Array.isArray(body.items) ? body.items : [];
  const first = items[0];
  if (!first || typeof first !== "object") return null;
  const record = first as Record<string, unknown>;
  const accountId = asAccountId(record.id);
  if (!accountId) return null;
  const snippet = record.snippet && typeof record.snippet === "object" ? (record.snippet as Record<string, unknown>) : null;
  return { accountId, accountName: label(snippet?.title) ?? accountId };
}

async function tiktokToken(params: Record<string, string>) {
  const response = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.json().catch(() => null);
  if (oauthTokenExpired(body)) throw new SocialError("expired");
  if (!response.ok || !body || typeof body !== "object") throw new SocialError("unavailable");
  const record = body as Record<string, unknown>;
  const accessToken = typeof record.access_token === "string" ? record.access_token : "";
  const account = asAccountId(record.open_id);
  if (!accessToken || !account) throw new SocialError("unavailable");
  const expiresIn = typeof record.expires_in === "number" ? record.expires_in : 0;
  return {
    accessToken,
    refreshToken: typeof record.refresh_token === "string" ? record.refresh_token : "",
    accountId: account,
    expiresAt: expiresIn > 0 ? new Date(Date.now() + expiresIn * 1000).toISOString() : null,
  };
}

async function tiktokProfile(token: string) {
  const url = new URL("https://open.tiktokapis.com/v2/user/info/");
  url.searchParams.set("fields", "open_id,display_name");
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.json().catch(() => null);
  const user = body && typeof body === "object" && "data" in body && body.data && typeof body.data === "object" && "user" in body.data ? body.data.user : null;
  if (!user || typeof user !== "object") return { accountId: null, accountName: null };
  const record = user as Record<string, unknown>;
  return { accountId: asAccountId(record.open_id), accountName: label(record.display_name) };
}

async function readJson(url: string | URL, token?: string) {
  const response = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.json().catch(() => null);
  if (oauthTokenExpired(body)) throw new SocialError("expired");
  if (!response.ok || !body || typeof body !== "object") throw new SocialError("unavailable");
  return body as Record<string, unknown> & { data?: unknown; paging?: { next?: unknown } };
}

const GOOGLE_ADS = "https://googleads.googleapis.com/v21";
const TIKTOK_ADS = "https://business-api.tiktok.com/open_api/v1.3";

function metaAdsApp() {
  return {
    id: env("META_ADS_APP_ID") || env("FACEBOOK_APP_ID"),
    secret: env("META_ADS_APP_SECRET") || env("FACEBOOK_APP_SECRET"),
  };
}

function tiktokAdsApp() {
  return {
    id: env("TIKTOK_ADS_APP_ID") || env("TIKTOK_CLIENT_KEY"),
    secret: env("TIKTOK_ADS_SECRET") || env("TIKTOK_CLIENT_SECRET"),
  };
}

function googleAdsApp() {
  return {
    id: env("GOOGLE_ADS_CLIENT_ID") || env("GOOGLE_CLIENT_ID"),
    secret: env("GOOGLE_ADS_CLIENT_SECRET") || env("GOOGLE_CLIENT_SECRET"),
  };
}

export function metaAdsAuthorizeUrl(state: string) {
  const url = new URL("https://www.facebook.com/v21.0/dialog/oauth");
  url.searchParams.set("client_id", metaAdsApp().id);
  url.searchParams.set("redirect_uri", absoluteUrl("/api/affiliate/social/meta-ads/callback"));
  url.searchParams.set("state", state);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "ads_read");
  return url.toString();
}

export function tiktokAdsAuthorizeUrl(state: string) {
  const url = new URL("https://ads.tiktok.com/marketing_api/auth");
  url.searchParams.set("app_id", tiktokAdsApp().id);
  url.searchParams.set("redirect_uri", absoluteUrl("/api/affiliate/social/tiktok-ads/callback"));
  url.searchParams.set("state", state);
  return url.toString();
}

export function googleAdsAuthorizeUrl(state: string) {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", googleAdsApp().id);
  url.searchParams.set("redirect_uri", absoluteUrl("/api/affiliate/social/google-ads/callback"));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "https://www.googleapis.com/auth/adwords");
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("state", state);
  return url.toString();
}

export async function exchangeMetaAdsCode(oauthCode: string): Promise<Omit<AdsConnectionSecret, "code">> {
  if (!metaAdsConfigured()) throw new SocialError("setup");
  const app = metaAdsApp();
  const shortToken = await metaAccessToken({
    client_id: app.id,
    client_secret: app.secret,
    redirect_uri: absoluteUrl("/api/affiliate/social/meta-ads/callback"),
    code: oauthCode,
  });
  const durable = await metaAccessToken({
    grant_type: "fb_exchange_token",
    client_id: app.id,
    client_secret: app.secret,
    fb_exchange_token: shortToken.accessToken,
  });
  const account = await metaAdAccount(durable.accessToken);
  if (!account) throw new SocialError("unavailable");
  return {
    network: "meta",
    accountId: account.accountId,
    accountName: account.accountName,
    accessToken: durable.accessToken,
    refreshToken: "",
    expiresAt: durable.expiresAt,
  };
}

export async function exchangeTikTokAdsCode(oauthCode: string): Promise<Omit<AdsConnectionSecret, "code">> {
  if (!tiktokAdsConfigured()) throw new SocialError("setup");
  const app = tiktokAdsApp();
  const token = await tiktokAdsToken({ app_id: app.id, secret: app.secret, auth_code: oauthCode });
  return token;
}

export async function refreshTikTokAdsToken(refreshToken: string) {
  if (!tiktokAdsConfigured()) throw new SocialError("setup");
  const app = tiktokAdsApp();
  const token = await tiktokAdsToken({ app_id: app.id, secret: app.secret, grant_type: "refresh_token", refresh_token: refreshToken });
  return { accessToken: token.accessToken, refreshToken: token.refreshToken, expiresAt: token.expiresAt };
}

export async function exchangeGoogleAdsCode(oauthCode: string): Promise<Omit<AdsConnectionSecret, "code">> {
  if (!googleAdsConfigured()) throw new SocialError("setup");
  const app = googleAdsApp();
  const token = await googleToken({
    code: oauthCode,
    client_id: app.id,
    client_secret: app.secret,
    redirect_uri: absoluteUrl("/api/affiliate/social/google-ads/callback"),
    grant_type: "authorization_code",
  });
  const account = await googleAdsCustomer(token.accessToken);
  if (!account) throw new SocialError("unavailable");
  return {
    network: "google",
    accountId: account.accountId,
    accountName: account.accountName,
    accessToken: token.accessToken,
    refreshToken: token.refreshToken,
    expiresAt: token.expiresAt,
  };
}

export async function refreshGoogleAdsToken(refreshToken: string) {
  if (!googleAdsConfigured()) throw new SocialError("setup");
  const app = googleAdsApp();
  return googleToken({
    client_id: app.id,
    client_secret: app.secret,
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
}

async function metaAdAccount(token: string) {
  const url = new URL(`${GRAPH}/me/adaccounts`);
  url.searchParams.set("fields", "id,name");
  url.searchParams.set("limit", "25");
  const body = await readJson(url, token);
  const data = Array.isArray(body.data) ? body.data : [];
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const accountId = asAccountId(record.id);
    if (!accountId) continue;
    return { accountId, accountName: label(record.name) ?? accountId };
  }
  return null;
}

async function tiktokAdsToken(params: Record<string, string>): Promise<Omit<AdsConnectionSecret, "code">> {
  const refresh = params.grant_type === "refresh_token";
  const response = await fetch(`${TIKTOK_ADS}/oauth2/${refresh ? "refresh_token" : "access_token"}/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.json().catch(() => null);
  if (oauthTokenExpired(body)) throw new SocialError("expired");
  if (!response.ok || !body || typeof body !== "object") throw new SocialError("unavailable");
  const record = body as Record<string, unknown>;
  if (record.code !== 0 && record.code !== "0" && record.code !== undefined) throw new SocialError("unavailable");
  const data = record.data && typeof record.data === "object" ? (record.data as Record<string, unknown>) : record;
  const accessToken = typeof data.access_token === "string" ? data.access_token : "";
  const advertiserIds = Array.isArray(data.advertiser_ids) ? data.advertiser_ids : [];
  const accountId = asAccountId(typeof advertiserIds[0] === "string" || typeof advertiserIds[0] === "number" ? String(advertiserIds[0]) : data.advertiser_id);
  if (!accessToken || (!refresh && !accountId)) throw new SocialError("unavailable");
  const expiresIn = typeof data.expires_in === "number" ? data.expires_in : 0;
  const accountName = accountId ? await tiktokAdvertiserName(accessToken, accountId) : accountId;
  return {
    network: "tiktok",
    accountId: accountId ?? "",
    accountName: accountName ?? accountId ?? "",
    accessToken,
    refreshToken: typeof data.refresh_token === "string" ? data.refresh_token : "",
    expiresAt: expiresIn > 0 ? new Date(Date.now() + expiresIn * 1000).toISOString() : null,
  };
}

async function tiktokAdvertiserName(token: string, accountId: string) {
  try {
    const url = new URL(`${TIKTOK_ADS}/advertiser/info/`);
    url.searchParams.set("advertiser_ids", JSON.stringify([accountId]));
    const response = await fetch(url, { headers: { "Access-Token": token }, signal: AbortSignal.timeout(15000) });
    const body = await response.json().catch(() => null);
    const list = body && typeof body === "object" && "data" in body && body.data && typeof body.data === "object" && "list" in body.data && Array.isArray(body.data.list) ? body.data.list : [];
    const first = list[0];
    if (!first || typeof first !== "object") return accountId;
    return label((first as Record<string, unknown>).name) ?? accountId;
  } catch {
    return accountId;
  }
}

async function googleAdsCustomer(token: string) {
  if (!env("GOOGLE_ADS_DEVELOPER_TOKEN")) throw new SocialError("setup");
  const response = await fetch(`${GOOGLE_ADS}/customers:listAccessibleCustomers`, {
    headers: { Authorization: `Bearer ${token}`, "developer-token": env("GOOGLE_ADS_DEVELOPER_TOKEN") },
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.json().catch(() => null);
  if (oauthTokenExpired(body)) throw new SocialError("expired");
  if (!response.ok || !body || typeof body !== "object") throw new SocialError("unavailable");
  const names = Array.isArray((body as { resourceNames?: unknown }).resourceNames) ? (body as { resourceNames: unknown[] }).resourceNames : [];
  const resource = names.find((item) => typeof item === "string" && /^customers\/\d{1,20}$/.test(item));
  if (typeof resource !== "string") return null;
  const accountId = asAccountId(resource.slice("customers/".length));
  if (!accountId) return null;
  const accountName = await googleAdsCustomerName(token, accountId);
  return { accountId, accountName: accountName ?? accountId };
}

async function googleAdsCustomerName(token: string, accountId: string) {
  try {
    const response = await fetch(`${GOOGLE_ADS}/customers/${accountId}/googleAds:searchStream`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "developer-token": env("GOOGLE_ADS_DEVELOPER_TOKEN"),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query: "SELECT customer.descriptive_name FROM customer LIMIT 1" }),
      signal: AbortSignal.timeout(15000),
    });
    const body = await response.json().catch(() => null);
    const batches = Array.isArray(body) ? body : [];
    for (const batch of batches) {
      if (!batch || typeof batch !== "object" || !("results" in batch) || !Array.isArray(batch.results)) continue;
      const first = batch.results[0];
      if (!first || typeof first !== "object" || !("customer" in first) || !first.customer || typeof first.customer !== "object") continue;
      return label((first.customer as Record<string, unknown>).descriptiveName) ?? accountId;
    }
  } catch {
    return accountId;
  }
  return accountId;
}

function sessionSecret() {
  return process.env.AFFILIATE_SESSION_SECRET?.trim() ?? "";
}

function env(name: string) {
  return process.env[name]?.trim() ?? "";
}

function asAccountId(value: unknown) {
  return typeof value === "string" && ACCOUNT_ID.test(value) ? value : null;
}

function label(value: unknown) {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f]/g, "").trim();
  if (!text || text.length > 120) return null;
  return text;
}
