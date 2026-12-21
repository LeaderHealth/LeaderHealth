const TRYBE = "https://api.jointrybe.com";

export type TrybeRead = "creators" | "submissions" | "creator_performance";

export type TrybeCreator = {
  id: string;
  name: string;
  email: string;
  hasSample: boolean;
  overdue: boolean;
};

export type TrybeSubmission = {
  id: string;
  trybeId: string;
  creator: string;
  thumbnail: string;
  transcript: string;
};

export type TrybeScore = {
  id: string;
  name: string;
  spendCents: number | null;
  purchases: number | null;
  returnRatio: number | null;
};

export type TrybeResult<T> = { ok: true; rows: T[] } | { ok: false; reason: "missing" | "unavailable" };

export function trybeConfigured() {
  return Boolean(process.env.TRYBE_API_KEY?.trim().startsWith("tk_live_"));
}

export function trybeReadPath(kind: TrybeRead) {
  if (kind === "creators") return "/v1/creators";
  if (kind === "submissions") return "/v1/submissions";
  return "/v1/creator_performance";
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

export function mapTrybeCreators(body: unknown): TrybeCreator[] {
  return rowsOf(body).flatMap((item) => {
    const row = record(item);
    const samples = record(row.samples);
    const id = text(row.id);
    const name = text(row.name) || text(row.display_name) || "Creator";
    if (!id) return [];
    const fulfilled = numberOrNull(samples.fulfilled) ?? 0;
    const requested = numberOrNull(samples.requested) ?? 0;
    const overdueCount = numberOrNull(samples.overdue) ?? 0;
    const obligation = text(row.sample_obligation);
    return [{
      id,
      name: name.slice(0, 80),
      email: text(row.email),
      hasSample: fulfilled > 0 || requested > 0 || obligation === "overdue",
      overdue: overdueCount > 0 || obligation === "overdue",
    }];
  });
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
      thumbnail: text(row.thumbnail_url) || text(asset.thumbnail_url) || text(asset.thumbnail),
      transcript: text(row.transcript).slice(0, 4000),
    }];
  });
}

export function mapTrybeScores(body: unknown): TrybeScore[] {
  return rowsOf(body).flatMap((item) => {
    const row = record(item);
    const id = text(row.creator_id) || text(row.id);
    const name = text(row.creator_name) || text(row.name) || "Creator";
    if (!id) return [];
    const purchases = numberOrNull(row.purchases) ?? numberOrNull(row.purchase_count);
    return [{
      id,
      name: name.slice(0, 80),
      spendCents: numberOrNull(row.spend_cents),
      purchases,
      returnRatio: numberOrNull(row.roas),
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

export async function loadTrybeCreators(): Promise<TrybeResult<TrybeCreator>> {
  const [roster, overdue] = await Promise.all([
    trybeGet("creators", { limit: "100" }),
    trybeGet("creators", { sample_obligation: "overdue", limit: "100" }),
  ]);
  if (!roster.ok) return roster;
  const overdueIds = new Set(overdue.ok ? mapTrybeCreators(overdue.rows).map((creator) => creator.id) : []);
  const rows = mapTrybeCreators(roster.rows).map((creator) => (overdueIds.has(creator.id) ? { ...creator, overdue: true, hasSample: true } : creator));
  return { ok: true, rows: rows.filter((creator) => creator.hasSample || creator.overdue) };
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
