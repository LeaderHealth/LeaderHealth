const EMAIL = /@/;
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;
const PRIVATE_SEARCH = /\b(patient|mrn|order\s*id|prescription)\b/i;
const OUTCOME = /\b(lost\s+\d+|pounds|symptom|cured|disappeared)\b/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function researchQueryAllowed(value: string) {
  const query = value.trim().replace(/\s+/g, " ");
  if (query.length < 2 || query.length > 80) return "";
  if (EMAIL.test(query) || UUID.test(query) || PRIVATE_SEARCH.test(query)) return "";
  return query;
}

export function researchNoteTextAllowed(value: string) {
  const text = value.trim().replace(/\s+/g, " ");
  if (!text || text.length > 80 || OUTCOME.test(text) || EMAIL.test(text)) return "";
  return text;
}

export function researchDisplayTitle(value: string) {
  const text = value.trim().replace(/\s+/g, " ").slice(0, 80);
  if (!text || OUTCOME.test(text)) return "Video";
  return text;
}

export function darkugcLink(value: string) {
  try {
    const url = new URL(value.trim());
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || (host !== "darkugc.com" && !host.endsWith(".darkugc.com"))) return "";
    return url.toString().slice(0, 400);
  } catch {
    return "";
  }
}

export function creatorProfileLink(value: string) {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:") return "";
    return url.toString().slice(0, 300);
  } catch {
    return "";
  }
}

export function researchPersonName(value: string) {
  const name = value.trim().replace(/\s+/g, " ");
  if (!name || name.length > 80 || EMAIL.test(name)) return "";
  return name;
}

export function researchBrands(value: string) {
  const brands: string[] = [];
  for (const part of value.split(",")) {
    const brand = researchNoteTextAllowed(part);
    if (!brand || brands.includes(brand)) continue;
    brands.push(brand);
    if (brands.length === 12) break;
  }
  return brands;
}

export function researchFace(value: string): "" | "face" | "faceless" {
  if (value === "face" || value === "faceless") return value;
  return "";
}

function utcDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function defaultScoreboardWindow(now = new Date()) {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
  const start = new Date(end.getTime() - 29 * 86400000);
  return { start: utcDay(start), end: utcDay(end) };
}

export function scoreboardWindow(start: string, end: string, now = new Date()) {
  if (!DAY.test(start) || !DAY.test(end)) return null;
  const startMs = Date.parse(`${start}T00:00:00Z`);
  const endMs = Date.parse(`${end}T00:00:00Z`);
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return null;
  if (endMs < startMs || endMs >= today) return null;
  const days = Math.round((endMs - startMs) / 86400000) + 1;
  if (days < 1 || days > 90) return null;
  return { start, end };
}

export function researchMoney(cents: number | null) {
  if (cents == null) return "Not collected";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

export function researchReturn(value: number | null) {
  if (value == null || !Number.isFinite(value)) return "Not collected";
  return value.toFixed(2);
}
