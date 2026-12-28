import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { absoluteUrl } from "@/lib/seo/schema";
import { affiliateFirestore } from "./firebase";
import { creatorProfileLink, researchBrands, researchPersonName, researchQueryAllowed } from "./research-record";

const MCP = "https://darkugc.com/mcp";
export const DARKUGC_PKCE_COOKIE = "lh_darkugc_pkce";
const STATE_MS = 10 * 60 * 1000;
const MCP_TIMEOUT_MS = 45_000;
const SEARCH_BUDGET_MS = 55_000;

export type DarkUgcVideoStat = { url: string; thumbUrl: string; views: string; posted: string; format: string; openingLine: string; engagement: string };
export type DarkUgcCreator = {
  name: string;
  profileUrl: string;
  brands: string[];
  platform: string;
  country: string;
  followers: string;
  darkugcUrl: string;
  libraryVideos: string;
  libraryViews: string;
  typicalViews: string;
  videosOver100k: string;
  lastPost: string;
  matchingVideos: string;
  matchingViews: string;
  avatarUrl: string;
  topVideos: DarkUgcVideoStat[];
};
export type DarkUgcSearch<T> = { ok: true; rows: T[] } | { ok: false; reason: "signed-out" | "blocked" | "unavailable" | "timeout" };

type Connection = {
  clientId: string;
  clientSecret: string;
  tokenEndpoint: string;
  refreshToken: string;
  accessToken: string;
  accessExpiresAt: number;
};

type AuthServer = { authorizationEndpoint: string; tokenEndpoint: string; registrationEndpoint: string };

function sessionSecret() {
  return process.env.AFFILIATE_SESSION_SECRET?.trim() ?? "";
}

function connectionRef() {
  return affiliateFirestore().collection("researchConnections").doc("darkugc");
}

export function darkugcRedirectUri() {
  return absoluteUrl("/api/affiliate/research/darkugc/callback");
}

function seal(payload: Record<string, unknown>) {
  const secret = sessionSecret();
  if (!secret) return "";
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;
}

function openSeal(value: string) {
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
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function readConnection(): Promise<Connection | null> {
  const snap = await connectionRef().get();
  if (!snap.exists) return null;
  const data = snap.data() ?? {};
  const clientId = typeof data.clientId === "string" ? data.clientId : "";
  const tokenEndpoint = typeof data.tokenEndpoint === "string" ? data.tokenEndpoint : "";
  if (!clientId || !tokenEndpoint) return null;
  return {
    clientId,
    clientSecret: typeof data.clientSecret === "string" ? data.clientSecret : "",
    tokenEndpoint,
    refreshToken: typeof data.refreshToken === "string" ? data.refreshToken : "",
    accessToken: typeof data.accessToken === "string" ? data.accessToken : "",
    accessExpiresAt: typeof data.accessExpiresAt === "number" ? data.accessExpiresAt : 0,
  };
}

export async function darkugcConnected() {
  const connection = await readConnection().catch(() => null);
  return Boolean(connection?.refreshToken);
}

async function discover(): Promise<AuthServer | null> {
  try {
    let issuer = "https://darkugc.com";
    const resource = await fetch("https://darkugc.com/.well-known/oauth-protected-resource", { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (resource.ok) {
      const body = (await resource.json()) as { authorization_servers?: unknown };
      const first = Array.isArray(body.authorization_servers) ? body.authorization_servers.find((item) => typeof item === "string") : "";
      if (typeof first === "string" && first.startsWith("https://")) issuer = first;
    }
    const metadata = await fetch(new URL("/.well-known/oauth-authorization-server", issuer), { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (!metadata.ok) return null;
    const body = (await metadata.json()) as { authorization_endpoint?: unknown; token_endpoint?: unknown; registration_endpoint?: unknown };
    if (typeof body.authorization_endpoint !== "string" || typeof body.token_endpoint !== "string" || typeof body.registration_endpoint !== "string") return null;
    return { authorizationEndpoint: body.authorization_endpoint, tokenEndpoint: body.token_endpoint, registrationEndpoint: body.registration_endpoint };
  } catch (error) {
    console.error("[affiliate] darkugc discovery failed", error instanceof Error ? error.message : "unknown");
    return null;
  }
}

async function registerClient(server: AuthServer, existing: Connection | null) {
  if (existing?.clientId) return existing;
  const response = await fetch(server.registrationEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      client_name: "Leader Health Research",
      redirect_uris: [darkugcRedirectUri()],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { client_id?: unknown; client_secret?: unknown };
  if (typeof body.client_id !== "string" || !body.client_id) return null;
  const next: Connection = {
    clientId: body.client_id,
    clientSecret: typeof body.client_secret === "string" ? body.client_secret : "",
    tokenEndpoint: server.tokenEndpoint,
    refreshToken: "",
    accessToken: "",
    accessExpiresAt: 0,
  };
  await connectionRef().set(next, { merge: true });
  return next;
}

export async function beginDarkUgcConnect() {
  const server = await discover();
  if (!server) return null;
  const existing = await readConnection().catch(() => null);
  const client = await registerClient(server, existing);
  if (!client) return null;
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const state = seal({ exp: Date.now() + STATE_MS, verifier });
  if (!state) return null;
  const url = new URL(server.authorizationEndpoint);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", client.clientId);
  url.searchParams.set("redirect_uri", darkugcRedirectUri());
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("resource", MCP);
  url.searchParams.set("state", state);
  return { url: url.toString(), state };
}

export function darkugcVerifier(state: string, now = Date.now()) {
  const parsed = openSeal(state);
  if (!parsed || typeof parsed.verifier !== "string" || typeof parsed.exp !== "number" || parsed.exp < now) return "";
  return parsed.verifier;
}

export async function finishDarkUgcConnect(code: string, verifier: string) {
  const connection = await readConnection();
  if (!connection || !code || !verifier) return false;
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: darkugcRedirectUri(),
    client_id: connection.clientId,
    code_verifier: verifier,
    resource: MCP,
  });
  if (connection.clientSecret) body.set("client_secret", connection.clientSecret);
  const response = await fetch(connection.tokenEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body,
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return false;
  const token = (await response.json()) as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown };
  if (typeof token.access_token !== "string" || typeof token.refresh_token !== "string") return false;
  const expiresIn = typeof token.expires_in === "number" ? token.expires_in : 3600;
  await connectionRef().set({
    accessToken: token.access_token,
    refreshToken: token.refresh_token,
    accessExpiresAt: Date.now() + expiresIn * 1000,
  }, { merge: true });
  return true;
}

async function accessToken() {
  const connection = await readConnection();
  if (!connection?.refreshToken) return "";
  if (connection.accessToken && connection.accessExpiresAt > Date.now() + 60_000) return connection.accessToken;
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: connection.refreshToken,
    client_id: connection.clientId,
    resource: MCP,
  });
  if (connection.clientSecret) body.set("client_secret", connection.clientSecret);
  const response = await fetch(connection.tokenEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body,
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return "";
  const token = (await response.json()) as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown };
  if (typeof token.access_token !== "string") return "";
  const expiresIn = typeof token.expires_in === "number" ? token.expires_in : 3600;
  await connectionRef().set({
    accessToken: token.access_token,
    refreshToken: typeof token.refresh_token === "string" ? token.refresh_token : connection.refreshToken,
    accessExpiresAt: Date.now() + expiresIn * 1000,
  }, { merge: true });
  return token.access_token;
}

function rpcPayload(text: string) {
  const data = text.split("\n").map((line) => line.trim()).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim());
  const raw = data.length ? data[data.length - 1] : text;
  try {
    return JSON.parse(raw) as { result?: unknown; error?: unknown };
  } catch {
    return null;
  }
}

function mcpHeaders(token: string, session = "") {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  if (session) headers["Mcp-Session-Id"] = session;
  return headers;
}

function searchTimedOut(error: unknown) {
  if (!(error instanceof Error)) return false;
  return error.name === "TimeoutError" || error.name === "AbortError" || /timeout/i.test(error.message);
}

function remainingTimeout(started: number) {
  return Math.max(1_000, Math.min(MCP_TIMEOUT_MS, SEARCH_BUDGET_MS - (Date.now() - started)));
}

async function openMcpSession(token: string, started: number) {
  const headers = mcpHeaders(token);
  const opened = await fetch(MCP, {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "leader-health", version: "1" } },
    }),
    signal: AbortSignal.timeout(remainingTimeout(started)),
  });
  await opened.text().catch(() => "");
  if (!opened.ok) return null;
  const callHeaders = mcpHeaders(token, opened.headers.get("mcp-session-id") ?? "");
  await fetch(MCP, {
    method: "POST",
    headers: callHeaders,
    body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
    signal: AbortSignal.timeout(8000),
  }).catch(() => undefined);
  return callHeaders;
}

async function toolCall(headers: Record<string, string>, name: "find_creators" | "get_creator", args: Record<string, unknown>, id: number, started: number) {
  const response = await fetch(MCP, {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } }),
    signal: AbortSignal.timeout(remainingTimeout(started)),
  });
  if (!response.ok) return null;
  return rpcPayload(await response.text());
}

function walk(value: unknown, visit: (row: Record<string, unknown>) => void) {
  if (Array.isArray(value)) {
    for (const item of value) walk(item, visit);
    return;
  }
  if (!value || typeof value !== "object") return;
  const row = value as Record<string, unknown>;
  visit(row);
  for (const nested of Object.values(row)) walk(nested, visit);
}

function toolText(payload: { result?: unknown } | null) {
  const result = payload?.result;
  if (!result || typeof result !== "object") return "";
  const content = (result as { content?: unknown }).content;
  if (!Array.isArray(content)) return "";
  return content.map((item) => (item && typeof item === "object" && typeof (item as { text?: unknown }).text === "string" ? (item as { text: string }).text : "")).join("\n");
}

function statText(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return "";
  return value.trim().slice(0, 40);
}

function darkugcPageLink(value: unknown) {
  if (typeof value !== "string") return "";
  const url = creatorProfileLink(value);
  return url.startsWith("https://darkugc.com/") ? url : "";
}

function creatorAvatarLink(platform: string, handle: string) {
  if (platform !== "TikTok" && platform !== "Instagram") return "";
  const clean = handle.replace(/^@/, "").trim();
  if (!/^[A-Za-z0-9._]{1,60}$/.test(clean)) return "";
  return creatorProfileLink(`https://darkugc.com/api/library/creator-avatar?platform=${platform}&handle=${encodeURIComponent(clean)}`);
}

function profileFromPlatformHandle(platform: string, handle: string) {
  const clean = handle.replace(/^@/, "").trim();
  if (!/^[A-Za-z0-9._]{1,60}$/.test(clean)) return "";
  if (platform === "TikTok") return creatorProfileLink(`https://www.tiktok.com/@${clean}`);
  if (platform === "Instagram") return creatorProfileLink(`https://www.instagram.com/${clean}/`);
  return "";
}

function darkugcVideoId(row: Record<string, unknown>, pageUrl: string) {
  const fromRow = typeof row.id === "string" ? row.id.trim() : "";
  if (/^(tt|ig)-[A-Za-z0-9._-]+$/.test(fromRow)) return fromRow;
  try {
    const path = new URL(pageUrl).pathname;
    const id = path.startsWith("/video/") ? path.slice("/video/".length) : "";
    return /^(tt|ig)-[A-Za-z0-9._-]+$/.test(id) ? id : "";
  } catch {
    return "";
  }
}

function darkugcThumbLink(id: string) {
  if (!id) return "";
  const url = creatorProfileLink(`https://darkugc.com/api/library/media/${id}/thumb`);
  return url.startsWith("https://darkugc.com/api/library/media/") ? url : "";
}

function topVideos(value: unknown): DarkUgcVideoStat[] {
  if (!Array.isArray(value)) return [];
  const videos: DarkUgcVideoStat[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const url = darkugcPageLink(row.darkugc_url);
    if (!url || videos.some((video) => video.url === url)) continue;
    const engagement = typeof row.engagement_rate === "number" && Number.isFinite(row.engagement_rate) ? `${row.engagement_rate}%` : statText(row.engagement_rate);
    videos.push({
      url,
      thumbUrl: darkugcThumbLink(darkugcVideoId(row, url)),
      views: statText(row.views),
      posted: statText(row.posted),
      format: typeof row.format_family === "string" ? row.format_family.trim().slice(0, 80) : "",
      openingLine: typeof row.opening_line === "string" ? row.opening_line.trim().slice(0, 160) : "",
      engagement,
    });
    if (videos.length === 5) break;
  }
  return videos;
}

export function parseDarkUgcCreators(payload: { result?: unknown } | null): DarkUgcCreator[] {
  const found: DarkUgcCreator[] = [];
  const text = toolText(payload);
  let parsed: unknown = payload?.result ?? text;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = payload?.result ?? text;
  }
  walk(parsed, (row) => {
    const name = researchPersonName(typeof row.name === "string" ? row.name : typeof row.creator === "string" ? row.creator : typeof row.handle === "string" ? row.handle : "");
    const platform = statText(row.platform);
    const profileUrl = creatorProfileLink(typeof row.profile_url === "string" ? row.profile_url : typeof row.profile === "string" ? row.profile : typeof row.url === "string" ? row.url : "") || profileFromPlatformHandle(platform, name);
    if (!name || !profileUrl || found.some((item) => item.profileUrl === profileUrl) || found.length >= 10) return;
    const brandList = Array.isArray(row.brands) ? row.brands : Array.isArray(row.all_brands) ? row.all_brands : null;
    const brandNames = brandList
      ? brandList.flatMap((item) => (typeof item === "string" ? [item] : item && typeof item === "object" && typeof (item as { brand?: unknown }).brand === "string" ? [(item as { brand: string }).brand] : []))
      : [];
    const brandSource = brandNames.length ? brandNames.join(", ") : typeof row.brands === "string" ? row.brands : "";
    found.push({
      name,
      profileUrl,
      brands: researchBrands(brandSource),
      platform,
      country: statText(row.country),
      followers: statText(row.followers),
      darkugcUrl: darkugcPageLink(row.darkugc_url),
      libraryVideos: statText(row.library_videos),
      libraryViews: statText(row.library_total_views),
      typicalViews: statText(row.typical_views),
      videosOver100k: statText(row.videos_over_100k),
      lastPost: statText(row.last_post),
      matchingVideos: statText(row.matching_videos),
      matchingViews: statText(row.matching_views),
      avatarUrl: creatorAvatarLink(platform, name),
      topVideos: topVideos(row.top_videos),
    });
  });
  return found;
}

export async function searchDarkUgcCreators(query: string): Promise<DarkUgcSearch<DarkUgcCreator>> {
  const niche = researchQueryAllowed(query);
  if (!niche) return { ok: false, reason: "blocked" };
  const token = await accessToken().catch(() => "");
  if (!token) return { ok: false, reason: "signed-out" };
  try {
    const started = Date.now();
    const headers = await openMcpSession(token, started);
    if (!headers) return { ok: false, reason: "unavailable" };
    const payload = await toolCall(headers, "find_creators", { query: niche }, 2, started);
    if (!payload || payload.error) return { ok: false, reason: "unavailable" };
    const rows = parseDarkUgcCreators(payload);
    let id = 3;
    for (const row of rows) {
      if (row.brands.length) continue;
      if (Date.now() - started >= SEARCH_BUDGET_MS) break;
      const detail = await toolCall(headers, "get_creator", { handle: row.name, ...(row.platform === "TikTok" || row.platform === "Instagram" ? { platform: row.platform } : {}) }, id, started).catch(() => null);
      id += 1;
      const [extra] = detail ? parseDarkUgcCreators(detail) : [];
      if (extra?.brands.length) row.brands = extra.brands;
    }
    return { ok: true, rows };
  } catch (error) {
    console.error("[affiliate] darkugc creator search failed", error instanceof Error ? error.message : "unknown");
    return { ok: false, reason: searchTimedOut(error) ? "timeout" : "unavailable" };
  }
}

export async function getDarkUgcCreator(handle: string, platform: string): Promise<DarkUgcCreator | null> {
  const clean = handle.replace(/^@/, "").trim();
  if (!/^[A-Za-z0-9._]{1,60}$/.test(clean)) return null;
  const token = await accessToken().catch(() => "");
  if (!token) return null;
  try {
    const started = Date.now();
    const headers = await openMcpSession(token, started);
    if (!headers) return null;
    const payload = await toolCall(
      headers,
      "get_creator",
      { handle: clean, ...(platform === "TikTok" || platform === "Instagram" ? { platform } : {}) },
      2,
      started,
    );
    if (!payload || payload.error) return null;
    const rows = parseDarkUgcCreators(payload);
    return rows.find((row) => row.name.replace(/^@/, "").toLowerCase() === clean.toLowerCase()) ?? rows[0] ?? null;
  } catch (error) {
    console.error("[affiliate] darkugc creator lookup failed", error instanceof Error ? error.message : "unknown");
    return null;
  }
}

