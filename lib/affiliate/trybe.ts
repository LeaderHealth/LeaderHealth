const TRYBE = "https://api.jointrybe.com";

export type TrybeRead = "submissions" | "creator_performance" | "creators";

export type TrybeSubmission = {
  id: string;
  trybeId: string;
  creator: string;
  creatorId: string;
  status: string;
  thumbnail: string;
  transcript: string;
};

export type TrybeScore = {
  id: string;
  name: string;
  spendCents: number | null;
  purchases: number | null;
  returnRatio: number | null;
  earningsCents: number | null;
};

export type TrybeCreator = {
  id: string;
  name: string;
};

export type TrybeResult<T> = { ok: true; rows: T[] } | { ok: false; reason: "missing" | "unavailable" };

export function trybeConfigured() {
  return Boolean(process.env.TRYBE_API_KEY?.trim().startsWith("tk_live_"));
}

export function trybeReadPath(kind: TrybeRead) {
  if (kind === "submissions") return "/v1/submissions";
  if (kind === "creators") return "/v1/creators";
  return "/v1/creator-performance";
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function numberOrNull(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function record(value: unknown) {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function rowsOf(body: unknown) {
  if (Array.isArray(body)) return body;
  const data = record(body).data;
  return Array.isArray(data) ? data : [];
}

export function mapTrybeSubmissions(body: unknown): TrybeSubmission[] {
  return rowsOf(body).flatMap((item) => {
    const row = record(item);
    const id = text(row.id);
    if (!id) return [];
    const creator = record(row.creator);
    const asset = record(row.asset);
    const trybeId = text(row.trybe_id) || id.slice(-8);
    return [{
      id,
      trybeId: trybeId.slice(0, 16),
      creator: (text(creator.name) || text(row.creator_name) || "Creator").slice(0, 80),
      creatorId: text(row.creator_id) || text(creator.id),
      status: text(row.status).slice(0, 40),
      thumbnail: text(row.thumbnail_url) || text(asset.thumbnail_url) || text(asset.thumbnail),
      transcript: text(row.transcript).slice(0, 4000),
    }];
  });
}

export function mapTrybeScores(body: unknown): TrybeScore[] {
  return rowsOf(body).flatMap((item) => {
    const row = record(item);
    const creator = record(row.creator);
    const performance = record(row.performance);
    const id = text(creator.id) || text(row.creator_id) || text(row.id);
    const name = text(creator.name) || text(row.creator_name) || text(row.name) || "Creator";
    if (!id) return [];
    const purchases = numberOrNull(performance.purchases) ?? numberOrNull(row.purchases) ?? numberOrNull(row.purchase_count);
    return [{
      id,
      name: name.slice(0, 80),
      spendCents: numberOrNull(performance.spend_cents) ?? numberOrNull(row.spend_cents),
      purchases,
      returnRatio: numberOrNull(performance.roas) ?? numberOrNull(row.roas),
      earningsCents: numberOrNull(performance.earnings_cents) ?? numberOrNull(row.earnings_cents),
    }];
  });
}

export function mapTrybeCreators(body: unknown): TrybeCreator[] {
  return rowsOf(body).flatMap((item) => {
    const row = record(item);
    const id = text(row.id) || text(row.creator_id);
    if (!id) return [];
    return [{
      id,
      name: (text(row.name) || text(row.creator_name) || "Creator").slice(0, 80),
    }];
  });
}

async function trybeGet(kind: TrybeRead, params: Record<string, string>): Promise<TrybeResult<unknown>> {
  const key = process.env.TRYBE_API_KEY?.trim() ?? "";
  if (!key.startsWith("tk_live_")) return { ok: false, reason: "missing" };
  const url = new URL(trybeReadPath(kind), TRYBE);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return { ok: false, reason: "unavailable" };
    return { ok: true, rows: await response.json() };
  } catch (error) {
    console.error("[affiliate] trybe read failed", kind, error instanceof Error ? error.message : "unknown");
    return { ok: false, reason: "unavailable" };
  }
}

export async function loadTrybeSubmissions(): Promise<TrybeResult<TrybeSubmission>> {
  const result = await trybeGet("submissions", { limit: "50" });
  if (!result.ok) return result;
  return { ok: true, rows: mapTrybeSubmissions(result.rows) };
}

export async function loadTrybeScores(window: { start: string; end: string }): Promise<TrybeResult<TrybeScore>> {
  const result = await trybeGet("creator_performance", { start_date: window.start, end_date: window.end, limit: "100" });
  if (!result.ok) return result;
  return { ok: true, rows: mapTrybeScores(result.rows) };
}

export async function loadTrybeCreators(): Promise<TrybeResult<TrybeCreator>> {
  const result = await trybeGet("creators", { limit: "100" });
  if (!result.ok) return result;
  return { ok: true, rows: mapTrybeCreators(result.rows) };
}
