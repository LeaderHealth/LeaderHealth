import { postUploadIssue, postUploadKind } from "./post-files";

export const SUPPORT_CATEGORIES = ["payouts", "posts", "agreement", "tracking", "account", "other"] as const;
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

export const SUPPORT_STATUSES = ["open", "answered", "closed"] as const;
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];

export type SupportSide = "affiliate" | "admin";

export const SUPPORT_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type SupportPriority = (typeof SUPPORT_PRIORITIES)[number];

const PRIORITY_COPY: Record<SupportPriority, { label: string; detail: string }> = {
  low: { label: "Low", detail: "A general question. No rush." },
  normal: { label: "Normal", detail: "Something needs a look, and I can keep working." },
  high: { label: "High", detail: "It affects a payout, a post, or a deadline." },
  urgent: { label: "Urgent", detail: "I’m blocked and can’t continue." },
};

export function supportPriorityLabel(priority: SupportPriority) {
  return PRIORITY_COPY[priority].label;
}

export function supportPriorityDetail(priority: SupportPriority) {
  return PRIORITY_COPY[priority].detail;
}

export function supportPriority(value: unknown): SupportPriority | null {
  return SUPPORT_PRIORITIES.find((item) => item === value) ?? null;
}

const PRIORITY_RANK: Record<SupportPriority, number> = { urgent: 0, high: 1, normal: 2, low: 3 };

export const SUBJECT_LIMIT = 120;
export const MESSAGE_LIMIT = 4000;
export const MESSAGE_COUNT_LIMIT = 200;
export const OPEN_TICKET_LIMIT = 10;
export const SUPPORT_FILE_LIMIT = 5;
/** Server actions accept 220 MB per request, so the files in one message share this budget. */
export const SUPPORT_UPLOAD_BYTES = 200 * 1024 * 1024;

export type SupportFile = {
  path: string;
  contentType: string;
  name: string;
  size: number;
  video: boolean;
};

export type SupportMessage = {
  id: string;
  from: SupportSide;
  author: string;
  text: string;
  at: string;
  files: SupportFile[];
};

export type SupportTicket = {
  id: string;
  code: string;
  affiliateName: string;
  subject: string;
  category: SupportCategory;
  priority: SupportPriority;
  status: SupportStatus;
  messages: SupportMessage[];
  createdAt: string;
  updatedAt: string;
  adminUnread: boolean;
  affiliateUnread: boolean;
  closedBy: SupportSide | null;
};

export function supportCategoryLabel(category: SupportCategory) {
  if (category === "payouts") return "Payouts";
  if (category === "posts") return "Posts and content";
  if (category === "agreement") return "My agreement";
  if (category === "tracking") return "Tracking link or promo code";
  if (category === "account") return "Account and sign-in";
  return "Something else";
}

export function supportStatusLabel(status: SupportStatus, side: SupportSide) {
  if (status === "closed") return "Closed";
  if (side === "affiliate") return status === "open" ? "Waiting on Leader Health" : "Leader Health replied";
  return status === "open" ? "Needs reply" : "Waiting on affiliate";
}

export function supportCategory(value: unknown): SupportCategory | null {
  return SUPPORT_CATEGORIES.find((item) => item === value) ?? null;
}

export function supportStatus(value: unknown): SupportStatus | null {
  return SUPPORT_STATUSES.find((item) => item === value) ?? null;
}

export function supportText(value: unknown, max: number) {
  if (typeof value !== "string") return null;
  const text = value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!text) return null;
  return text.slice(0, max);
}

export function supportSubject(value: unknown) {
  const text = supportText(value, SUBJECT_LIMIT * 2);
  if (!text) return null;
  return text.replace(/\s+/g, " ").slice(0, SUBJECT_LIMIT);
}

/** Status and unread flags after one side writes. A new message reopens a closed ticket. */
export function supportAfterMessage(from: SupportSide, closeAfter = false) {
  if (from === "affiliate") {
    return { status: "open" as const, adminUnread: true, affiliateUnread: false, closedBy: null };
  }
  return {
    status: closeAfter ? ("closed" as const) : ("answered" as const),
    adminUnread: false,
    affiliateUnread: true,
    closedBy: closeAfter ? ("admin" as const) : null,
  };
}

export function supportAfterClose(by: SupportSide) {
  return by === "affiliate"
    ? { status: "closed" as const, closedBy: "affiliate" as const, adminUnread: false }
    : { status: "closed" as const, closedBy: "admin" as const, affiliateUnread: true };
}

/** An admin reopening a ticket they had the last word on is still waiting on the affiliate. */
export function supportAfterReopen(by: SupportSide, lastFrom: SupportSide = "affiliate") {
  return by === "affiliate"
    ? { status: "open" as const, closedBy: null, adminUnread: true }
    : { status: lastFrom === "admin" ? ("answered" as const) : ("open" as const), closedBy: null, affiliateUnread: false };
}

export function supportNeedsAffiliate(ticket: Pick<SupportTicket, "affiliateUnread">) {
  return ticket.affiliateUnread;
}

export function supportNeedsAdmin(ticket: Pick<SupportTicket, "status">) {
  return ticket.status === "open";
}

const STATUS_ORDER: Record<SupportSide, Record<SupportStatus, number>> = {
  admin: { open: 0, answered: 1, closed: 2 },
  affiliate: { answered: 0, open: 1, closed: 2 },
};

/** Status first, then the most urgent open tickets, then the newest. Closed tickets ignore urgency. */
export function sortSupportTickets<T extends Pick<SupportTicket, "status" | "updatedAt" | "priority">>(tickets: T[], side: SupportSide) {
  return [...tickets].sort((left, right) => {
    const order = STATUS_ORDER[side][left.status] - STATUS_ORDER[side][right.status];
    if (order !== 0) return order;
    if (left.status !== "closed") {
      const urgency = PRIORITY_RANK[left.priority] - PRIORITY_RANK[right.priority];
      if (urgency !== 0) return urgency;
    }
    return right.updatedAt.localeCompare(left.updatedAt);
  });
}

export const SUPPORT_FILTERS = ["active", "open", "answered", "closed", "all"] as const;
export type SupportFilter = (typeof SUPPORT_FILTERS)[number];

export function supportFilter(value: unknown): SupportFilter {
  return SUPPORT_FILTERS.find((item) => item === value) ?? "active";
}

export function supportMatchesFilter(ticket: Pick<SupportTicket, "status">, filter: SupportFilter) {
  if (filter === "all") return true;
  if (filter === "active") return ticket.status !== "closed";
  return ticket.status === filter;
}

/** Filter chips in the order each side reads them. The status that needs the viewer comes first. */
export function supportFilterOrder(side: SupportSide): SupportFilter[] {
  return side === "admin" ? ["active", "open", "answered", "closed", "all"] : ["active", "answered", "open", "closed", "all"];
}

export function supportFilterLabel(filter: SupportFilter, side: SupportSide) {
  if (filter === "active") return "Active";
  if (filter === "all") return "All";
  return supportStatusLabel(filter, side);
}

export function supportFileFrom(file: { type: string; name: string; size: number }) {
  const kind = postUploadKind(file);
  return kind ? { ...kind, size: file.size } : null;
}

/** The first problem with a set of attachments, or an empty string when they can be sent. */
export function supportFilesIssue(files: { type: string; name: string; size: number }[]) {
  if (files.length > SUPPORT_FILE_LIMIT) return `Attach up to ${SUPPORT_FILE_LIMIT} files per message.`;
  for (const file of files) {
    const issue = postUploadIssue(file);
    if (issue) return `${file.name || "This file"}: ${issue}`;
  }
  const total = files.reduce((sum, file) => sum + file.size, 0);
  if (total > SUPPORT_UPLOAD_BYTES) return "Files in one message need to add up to under 200 MB. Send the rest in another message.";
  return "";
}

export function supportFilePath(path: string) {
  return /^support\/[a-z0-9-]{3,24}\/[A-Za-z0-9]{10,40}\/[A-Za-z0-9]{10,40}-[1-5]\.(png|jpg|webp|mp4|webm|mov)$/.test(path);
}

export function supportFileName(name: string, fallback: string) {
  const cleaned = name.split(/[/\\]/).pop()?.replace(/[^\w.\- ()]+/g, "").trim().slice(0, 80) ?? "";
  return cleaned || fallback;
}

function countLabel(count: number, word: string) {
  return count === 1 ? `a ${word}` : `${count} ${word}s`;
}

/** Describes attachments in a sentence, for previews and emails when a message has no text. */
export function supportFilesSummary(files: Pick<SupportFile, "video">[]) {
  const videos = files.filter((file) => file.video).length;
  const photos = files.length - videos;
  if (photos && videos) return `Sent ${countLabel(photos, "photo")} and ${countLabel(videos, "video")}`;
  if (videos) return `Sent ${countLabel(videos, "video")}`;
  if (photos) return `Sent ${countLabel(photos, "photo")}`;
  return "";
}

export function supportMessageSummary(message: Pick<SupportMessage, "text" | "files">) {
  return message.text || supportFilesSummary(message.files);
}

function isoText(value: unknown) {
  if (typeof value === "string" && !Number.isNaN(Date.parse(value))) return new Date(value).toISOString();
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  if (value && typeof value === "object" && "toDate" in value && typeof value.toDate === "function") {
    const date = (value as { toDate: () => Date }).toDate();
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  return null;
}

function storedSupportFile(value: unknown): SupportFile | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const path = typeof raw.path === "string" ? raw.path : "";
  if (!supportFilePath(path)) return null;
  const contentType = typeof raw.contentType === "string" ? raw.contentType : "";
  const size = typeof raw.size === "number" && Number.isFinite(raw.size) && raw.size > 0 ? raw.size : 0;
  return {
    path,
    contentType,
    name: supportFileName(typeof raw.name === "string" ? raw.name : "", path.split("/").pop() ?? "file"),
    size,
    video: contentType.startsWith("video/") || /\.(mp4|webm|mov)$/.test(path),
  };
}

function supportMessage(value: unknown): SupportMessage | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const from = raw.from === "affiliate" || raw.from === "admin" ? raw.from : null;
  const text = supportText(raw.text, MESSAGE_LIMIT) ?? "";
  const files = Array.isArray(raw.files) ? raw.files.flatMap((item) => storedSupportFile(item) ?? []).slice(0, SUPPORT_FILE_LIMIT) : [];
  const at = isoText(raw.at);
  const id = typeof raw.id === "string" && raw.id ? raw.id : null;
  if (!from || (!text && files.length === 0) || !at || !id) return null;
  const author = typeof raw.author === "string" && raw.author.trim() ? raw.author.trim().slice(0, 120) : from === "admin" ? "Leader Health" : "Affiliate";
  return { id, from, author, text, at, files };
}

/** Reads a stored ticket. Returns null when the record is missing the fields every ticket needs. */
export function supportTicketFrom(id: string, data: Record<string, unknown>): SupportTicket | null {
  const code = typeof data.code === "string" && data.code ? data.code : null;
  const subject = supportSubject(data.subject);
  const status = supportStatus(data.status);
  const createdAt = isoText(data.createdAt);
  if (!code || !subject || !status || !createdAt) return null;
  const messages = Array.isArray(data.messages) ? data.messages.flatMap((item) => supportMessage(item) ?? []) : [];
  if (messages.length === 0) return null;
  return {
    id,
    code,
    affiliateName: typeof data.affiliateName === "string" && data.affiliateName.trim() ? data.affiliateName.trim() : code,
    subject,
    category: supportCategory(data.category) ?? "other",
    priority: supportPriority(data.priority) ?? "normal",
    status,
    messages,
    createdAt,
    updatedAt: isoText(data.updatedAt) ?? messages[messages.length - 1].at,
    adminUnread: data.adminUnread === true,
    affiliateUnread: data.affiliateUnread === true,
    closedBy: data.closedBy === "affiliate" || data.closedBy === "admin" ? data.closedBy : null,
  };
}

export function supportPreview(text: string, max = 110) {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).trimEnd()}…`;
}
