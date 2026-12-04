import {
  SUPPORT_PRIORITIES,
  sortSupportTickets,
  supportFilter,
  supportMatchesFilter,
  supportPriority,
  supportPriorityLabel,
  type SupportFilter,
  type SupportPriority,
  type SupportSide,
  type SupportStatus,
} from "./support-rules";

export const SUPPORT_SORTS = ["attention", "updated", "newest", "oldest", "urgency"] as const;
export type SupportSort = (typeof SUPPORT_SORTS)[number];

const SORT_LABELS: Record<SupportSort, string> = {
  attention: "Needs attention",
  updated: "Last updated",
  newest: "Newest first",
  oldest: "Oldest first",
  urgency: "Most urgent",
};

export function supportSortLabel(sort: SupportSort) {
  return SORT_LABELS[sort];
}

export const SUPPORT_CREATED = ["any", "7d", "30d", "90d", "365d"] as const;
export type SupportCreated = (typeof SUPPORT_CREATED)[number];

const CREATED_COPY: Record<SupportCreated, { label: string; days: number }> = {
  any: { label: "Any time", days: 0 },
  "7d": { label: "Last 7 days", days: 7 },
  "30d": { label: "Last 30 days", days: 30 },
  "90d": { label: "Last 3 months", days: 90 },
  "365d": { label: "Last 12 months", days: 365 },
};

export function supportCreatedLabel(created: SupportCreated) {
  return CREATED_COPY[created].label;
}

export type SupportUrgencyFilter = SupportPriority | "any";

export type SupportTableState = {
  filter: SupportFilter;
  q: string;
  created: SupportCreated;
  urgency: SupportUrgencyFilter;
  sort: SupportSort;
};

export const SUPPORT_TABLE_DEFAULT: SupportTableState = { filter: "active", q: "", created: "any", urgency: "any", sort: "attention" };

export const SUPPORT_SEARCH_LIMIT = 100;

export function supportSearchText(value: unknown) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, SUPPORT_SEARCH_LIMIT) : "";
}

/** Reads the list's search, filters, and sort from URL params or form fields. Anything unknown falls back to the default. */
export function supportTableState(get: (key: string) => unknown): SupportTableState {
  return {
    filter: supportFilter(get("filter")),
    q: supportSearchText(get("q")),
    created: SUPPORT_CREATED.find((item) => item === get("created")) ?? "any",
    urgency: supportPriority(get("urgency")) ?? "any",
    sort: SUPPORT_SORTS.find((item) => item === get("sort")) ?? "attention",
  };
}

/** Only the values that differ from the default, so plain links stay short. */
export function supportTableParams(state: SupportTableState): Record<string, string> {
  const params: Record<string, string> = {};
  for (const key of ["filter", "q", "created", "urgency", "sort"] as const) {
    if (state[key] !== SUPPORT_TABLE_DEFAULT[key]) params[key] = state[key];
  }
  return params;
}

export function supportTableHref(base: string, state: SupportTableState, extra: Record<string, string> = {}) {
  const text = new URLSearchParams({ ...supportTableParams(state), ...extra }).toString();
  return text ? `${base}?${text}` : base;
}

export function supportTableFiltered(state: SupportTableState) {
  return state.filter !== SUPPORT_TABLE_DEFAULT.filter || state.q !== "" || state.created !== "any" || state.urgency !== "any";
}

export type SupportRow = {
  id: string;
  subject: string;
  /** Who opened the ticket. Empty on the affiliate's own list. */
  affiliate: string;
  topic: string;
  preview: string;
  /** Lowercased ticket text the search box matches against. */
  search: string;
  status: SupportStatus;
  statusLabel: string;
  tone: "action" | "waiting" | "closed";
  priority: SupportPriority;
  unread: boolean;
  createdAt: string;
  updatedAt: string;
  created: string;
  updated: string;
  messages: number;
};

export function supportFold(text: string) {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

function matchesSearch(row: Pick<SupportRow, "search">, q: string) {
  if (!q) return true;
  return supportFold(q)
    .split(" ")
    .every((word) => row.search.includes(word));
}

function matchesCreated(row: Pick<SupportRow, "createdAt">, created: SupportCreated, now: number) {
  const days = CREATED_COPY[created].days;
  if (!days) return true;
  return Date.parse(row.createdAt) >= now - days * 24 * 60 * 60 * 1000;
}

type Matchable = Pick<SupportRow, "status" | "priority" | "createdAt" | "search" | "unread">;

/** A ticket Leader Health just closed stays in Active until it's read, so the menu badge always has a visible ticket behind it. */
export function supportRowInFilter(row: Pick<SupportRow, "status" | "unread">, filter: SupportFilter) {
  if (filter === "active") return row.status !== "closed" || row.unread;
  return supportMatchesFilter(row, filter);
}

/** Every filter except status. The status chip counts tickets with these applied. */
export function supportRowMatchesExtras(row: Matchable, state: SupportTableState, now: number) {
  return matchesSearch(row, state.q) && matchesCreated(row, state.created, now) && (state.urgency === "any" || row.priority === state.urgency);
}

export function supportRowMatches(row: Matchable, state: SupportTableState, now: number) {
  return supportRowInFilter(row, state.filter) && supportRowMatchesExtras(row, state, now);
}

function urgencyRank(row: Pick<SupportRow, "status" | "priority">) {
  if (row.status === "closed") return SUPPORT_PRIORITIES.length;
  return SUPPORT_PRIORITIES.length - 1 - SUPPORT_PRIORITIES.indexOf(row.priority);
}

/** "Needs attention" puts unread updates first, then the usual status and urgency order. */
export function sortSupportRows<T extends Pick<SupportRow, "id" | "status" | "priority" | "createdAt" | "updatedAt" | "unread">>(rows: T[], sort: SupportSort, side: SupportSide = "affiliate") {
  if (sort === "attention") {
    const sorted = sortSupportTickets(rows, side);
    return [...sorted.filter((row) => row.unread), ...sorted.filter((row) => !row.unread)];
  }
  return [...rows].sort((left, right) => {
    let order = 0;
    if (sort === "newest") order = right.createdAt.localeCompare(left.createdAt);
    if (sort === "oldest") order = left.createdAt.localeCompare(right.createdAt);
    if (sort === "urgency") order = urgencyRank(left) - urgencyRank(right);
    if (order === 0) order = right.updatedAt.localeCompare(left.updatedAt);
    return order || left.id.localeCompare(right.id);
  });
}

function csvCell(value: string | number) {
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Spreadsheet-safe CSV of the rows on screen. Cells that start like a formula are kept as text. */
export function supportCsv(rows: SupportRow[], formatDate: (iso: string) => string = (iso) => iso, side: SupportSide = "affiliate") {
  const admin = side === "admin";
  const header = ["Ticket ID", "Subject", ...(admin ? ["Affiliate"] : []), "Topic", "Status", "Urgency", "Created", "Last updated", "Messages", "Latest message"];
  const lines = rows.map((row) =>
    [row.id, row.subject, ...(admin ? [row.affiliate] : []), row.topic, row.statusLabel, supportPriorityLabel(row.priority), formatDate(row.createdAt), formatDate(row.updatedAt), row.messages, row.preview]
      .map(csvCell)
      .join(","),
  );
  return `\uFEFF${[header.join(","), ...lines].join("\r\n")}\r\n`;
}
