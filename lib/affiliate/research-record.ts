import { normalizeAffiliateEmail } from "./code";

const EMAIL = /@/;
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;
const PRIVATE_SEARCH = /\b(patient|mrn|order\s*id|prescription)\b/i;
const OUTCOME = /\b(lost\s+\d+|pounds|symptom|cured|disappeared)\b/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TRYBE_ID = /^[A-Za-z0-9]{4,16}$/;

export const RESEARCH_STATUSES = ["saved", "contacted", "invited", "applied", "onboarded"] as const;
export type ResearchStatus = (typeof RESEARCH_STATUSES)[number];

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

export function researchEmail(value: unknown) {
  return normalizeAffiliateEmail(value) ?? "";
}

export function researchStatus(value: unknown): ResearchStatus {
  return RESEARCH_STATUSES.find((status) => status === value) ?? "saved";
}

export function researchStatusLabel(status: ResearchStatus) {
  if (status === "contacted") return "Contacted";
  if (status === "invited") return "Invited";
  if (status === "applied") return "Applied";
  if (status === "onboarded") return "Onboarded";
  return "Saved";
}

export function researchProfileKey(value: string) {
  const href = creatorProfileLink(value);
  if (!href) return "";
  try {
    const url = new URL(href);
    url.hash = "";
    const path = url.pathname.replace(/\/+$/, "") || "/";
    return `${url.protocol}//${url.host.toLowerCase()}${path}${url.search}`.slice(0, 300);
  } catch {
    return "";
  }
}

export function researchProfilePlatform(value: string) {
  const href = creatorProfileLink(value);
  if (!href) return "";
  try {
    const host = new URL(href).hostname.toLowerCase();
    if (host === "tiktok.com" || host.endsWith(".tiktok.com")) return "TikTok";
    if (host === "instagram.com" || host.endsWith(".instagram.com")) return "Instagram";
    return "";
  } catch {
    return "";
  }
}

export function researchProfileHandle(value: string) {
  const href = creatorProfileLink(value);
  if (!href) return "";
  try {
    const url = new URL(href);
    const platform = researchProfilePlatform(href);
    const part = url.pathname.split("/").filter(Boolean)[0] ?? "";
    const handle = (platform === "TikTok" ? part.replace(/^@/, "") : part).trim();
    return /^[A-Za-z0-9._]{1,60}$/.test(handle) ? handle : "";
  } catch {
    return "";
  }
}

export function researchCreatorOpenHref(value: string) {
  const href = creatorProfileLink(value);
  if (!href) return "";
  if (researchProfilePlatform(href) !== "TikTok") return href;
  return `/admin/affiliates/research/creator?url=${encodeURIComponent(href)}`;
}

export function researchCreatorAvatarHref(value: string) {
  const platform = researchProfilePlatform(value);
  const handle = researchProfileHandle(value);
  if (!platform || !handle) return "";
  return creatorProfileLink(`https://darkugc.com/api/library/creator-avatar?platform=${platform}&handle=${encodeURIComponent(handle)}`);
}

export function researchHttpsUrl(value: string) {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}

export function researchTrybeId(value: string) {
  const id = value.trim();
  return TRYBE_ID.test(id) ? id : "";
}

export function taggedAdName(name: string, trybeId: string) {
  const id = researchTrybeId(trybeId);
  if (!id) return "";
  const tag = `trybe=${id}`;
  const base = name.trim() || "Leader Health";
  return base.includes(tag) ? base : `${base} ${tag}`;
}

export function taggedDestinationUrl(base: string, trybeId: string) {
  const id = researchTrybeId(trybeId);
  if (!id) return "";
  try {
    const url = new URL(base.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    url.searchParams.set("trybe", id);
    return url.toString();
  } catch {
    return "";
  }
}

export function researchQuerySuffix(query: string) {
  const topic = researchQueryAllowed(query);
  return topic ? `&q=${encodeURIComponent(topic)}` : "";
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
