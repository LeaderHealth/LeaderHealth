import { agreementMonthPeriods, agreementPostMonth } from "./agreement-earnings";
import { AGREEMENT_COUNT_LIMIT, AGREEMENT_PLATFORMS, AGREEMENT_POST_TYPES, agreementPostTotal, type AgreementPostCount } from "./agreement-partnership";
import type { PostFormat } from "./post-format";
import { PROGRESS_ACTION, PROGRESS_LABEL, postProgress, progressAdminNote, progressNote, type PostProgress } from "./post-progress";

export const POST_SLOT_LIMIT = AGREEMENT_PLATFORMS.reduce((sum, platform) => sum + AGREEMENT_POST_TYPES[platform].length * AGREEMENT_COUNT_LIMIT, 0);

export function postSlotNumber(value: unknown) {
  const slot = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : Number.NaN;
  return Number.isInteger(slot) && slot >= 1 && slot <= POST_SLOT_LIMIT ? slot : null;
}

export function slotKindIssue(slot: { platform: string; type: string } | null | undefined, platform: string, type: string, format: string | null) {
  if (!slot?.platform || !slot.type) return "";
  const expected = agreementKindFormat(slot.platform, slot.type);
  if (platform === slot.platform && type === slot.type && expected && format === expected) return "";
  return "kind" as const;
}

export type AgreementForPost = {
  id: string;
  code: string;
  status: "draft" | "awaiting_signature" | "signed" | "ended" | "declined";
  current: boolean;
  effectiveOn: string | null;
  expiresOn: string | null;
  deliverables: { description: string }[];
  posts?: AgreementPostCount[];
};

export type PostingMonthSlot = {
  period: string;
  label: string;
  used: number;
  limit: number | null;
};

export type PostingAgreement = {
  id: string;
  label: string;
  postTotal: number;
  startsOn: string | null;
  endsOn: string | null;
  months: PostingMonthSlot[];
  mix: AgreementPostCount[];
};

export type AgreementKindUse = MonthFillPost & {
  format: string | null;
  fileCount: number;
  agreementPlatform: string;
  agreementPostType: string;
};

export function agreementKindFormat(platform: string, type: string): PostFormat | null {
  if (platform === "TikTok" && type === "Video") return "tiktok";
  if (platform === "Instagram" && type === "Reel") return "instagram_reel";
  if (platform === "Instagram" && (type === "Image post" || type === "Carousel")) return "instagram_post";
  if (platform === "Instagram" && type === "Story") return "instagram_story";
  if (platform === "Facebook" && type === "Post") return "facebook_post";
  if (platform === "Facebook" && type === "Reel") return "facebook_reel";
  if (platform === "Facebook" && type === "Video") return "facebook_video";
  if (platform === "Facebook" && type === "Story") return "facebook_story";
  if (platform === "YouTube" && type === "Short") return "youtube_short";
  if (platform === "YouTube" && type === "Video") return "youtube_video";
  if (platform === "YouTube" && type === "Community post") return "youtube_post";
  if (platform === "Snapchat" && type === "Spotlight") return "snapchat_spotlight";
  if (platform === "Snapchat" && type === "Story") return "snapchat_story";
  return null;
}

export function postMatchesKind(post: Pick<AgreementKindUse, "format" | "fileCount" | "agreementPlatform" | "agreementPostType">, platform: string, type: string) {
  if (post.agreementPlatform && post.agreementPostType) return post.agreementPlatform === platform && post.agreementPostType === type;
  if (platform === "TikTok" && type === "Video") return post.format === "tiktok";
  if (platform === "Instagram" && type === "Reel") return post.format === "instagram_reel";
  if (platform === "Instagram" && type === "Carousel") return post.format === "instagram_post" && post.fileCount >= 2;
  if (platform === "Instagram" && type === "Image post") return post.format === "instagram_post" && post.fileCount <= 1;
  if (platform === "Facebook" && type === "Post") return post.format === "facebook_post";
  if (platform === "Facebook" && type === "Reel") return post.format === "facebook_reel";
  if (platform === "Facebook" && type === "Video") return post.format === "facebook_video";
  if (platform === "Instagram" && type === "Story") return post.format === "instagram_story";
  if (platform === "Facebook" && type === "Story") return post.format === "facebook_story";
  if (platform === "YouTube" && type === "Short") return post.format === "youtube_short";
  if (platform === "YouTube" && type === "Video") return post.format === "youtube_video";
  if (platform === "YouTube" && type === "Community post") return post.format === "youtube_post";
  if (platform === "Snapchat" && type === "Spotlight") return post.format === "snapchat_spotlight";
  if (platform === "Snapchat" && type === "Story") return post.format === "snapchat_story";
  return false;
}

export function kindUsedCount(posts: readonly AgreementKindUse[], agreementId: string, period: string, platform: string, type: string, excludeIds: ReadonlySet<string> = new Set()) {
  return posts.filter((post) => post.agreementId === agreementId && !excludeIds.has(post.id) && reservedPostMonth(post) === period && postMatchesKind(post, platform, type)).length;
}

export function postKindTitle(platform: string, type: string) {
  if (platform === "TikTok" && type === "Video") return "TikTok video";
  if (platform === "Instagram" && type === "Reel") return "Instagram reel";
  if (platform === "Instagram" && type === "Carousel") return "Instagram carousel";
  if (platform === "Instagram" && type === "Image post") return "Instagram image";
  if (platform === "Snapchat" && type === "Spotlight") return "Snapchat Spotlight";
  if (platform === "Snapchat" && type === "Story") return "Snapchat story";
  return `${platform} ${type.toLowerCase()}`;
}

export function postTypeLabel(post: { agreementPlatform: string; agreementPostType: string; format: string | null; fileCount: number }) {
  if (post.agreementPlatform && post.agreementPostType) return postKindTitle(post.agreementPlatform, post.agreementPostType);
  if (post.format === "tiktok") return "TikTok video";
  if (post.format === "instagram_reel") return "Instagram reel";
  if (post.format === "instagram_post") return post.fileCount > 1 ? "Instagram carousel" : "Instagram image";
  if (post.format === "facebook_post") return "Facebook post";
  if (post.format === "facebook_reel") return "Facebook reel";
  if (post.format === "facebook_video") return "Facebook video";
  if (post.format === "instagram_story") return "Instagram story";
  if (post.format === "facebook_story") return "Facebook story";
  if (post.format === "youtube_short") return "YouTube Short";
  if (post.format === "youtube_video") return "YouTube video";
  if (post.format === "youtube_post") return "YouTube community post";
  if (post.format === "snapchat_spotlight") return "Snapchat Spotlight";
  if (post.format === "snapchat_story") return "Snapchat story";
  return post.fileCount > 1 ? `Carousel · ${post.fileCount}` : "";
}

export function postPlaceLabel(post: { offerId: string; agreementId: string; agreementSlot: number | null }, slotNumber: number | null, source = "") {
  if (post.offerId) return source || "Marketing offer";
  const number = slotNumber ?? post.agreementSlot;
  if (number) return `Post ${number}`;
  if (post.agreementId) return "Agreement post";
  return source;
}

export function postIdentity(place: string, type: string) {
  return [place, type].filter(Boolean).join(" · ");
}

export function placedSlotNumber(posts: readonly AgreementBoardPost[], agreementId: string, period: string, total: number, postId: string, kinds: readonly { platform: string; type: string; count: number }[] = []) {
  if (!agreementId || !period) return null;
  return agreementSlotRows(posts, agreementId, period, total, kinds).find((row) => row.post?.id === postId)?.number ?? null;
}

export function agreementSlotState(post: Pick<AgreementBoardPost, "contentStatus" | "publicationStatus" | "liveFixNote"> | null) {
  if (!post) return "Not posted";
  if (post.publicationStatus === "tracking_active" && post.liveFixNote) return "Live but changes requested";
  if (post.publicationStatus === "tracking_active") return "Verified";
  if (post.publicationStatus === "verification_failed") return "Needs a fix";
  if (post.publicationStatus === "verification_pending" && post.liveFixNote) return "Checking the update";
  if (post.publicationStatus === "verification_pending") return "Checking the link";
  if (post.contentStatus === "revision_requested") return "Changes requested";
  if (post.contentStatus === "approved" && (post.publicationStatus === "awaiting_publication" || post.publicationStatus == null)) return "Ready to publish";
  return "In review";
}

export function mixSentence(mix: readonly AgreementPostCount[]) {
  const parts = mix.filter((item) => agreementKindFormat(item.platform, item.type)).map((item) => {
    const name = item.type.toLowerCase();
    const word = item.count === 1 ? name : name.endsWith("y") && !/[aeiou]y$/.test(name) ? `${name.slice(0, -1)}ies` : `${name}s`;
    return `${item.count} ${item.platform} ${word}`;
  });
  if (parts.length <= 1) return parts[0] ?? "";
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;
}

export type MonthFillPost = {
  id: string;
  agreementId: string;
  contentStatus: string;
  offerId: string;
  publishedAt: string | null;
  submittedAt: string | null;
  postingMonth: string;
};

function dayLabel(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month - 1, day)),
  );
}

function signedLive(agreement: AgreementForPost, today: string) {
  return agreement.status === "signed" && !(agreement.expiresOn != null && agreement.expiresOn < today);
}

function monthName(period: string) {
  const [year, month] = period.split("-").map(Number);
  if (!year || !month) return period;
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export function reservedPostMonth(post: Pick<MonthFillPost, "contentStatus" | "offerId" | "publishedAt" | "submittedAt" | "postingMonth">) {
  if (post.offerId || post.contentStatus === "draft" || post.contentStatus === "rejected" || post.contentStatus === "withdrawn") return "";
  if (post.postingMonth && /^\d{4}-\d{2}$/.test(post.postingMonth)) return post.postingMonth;
  return agreementPostMonth(post);
}

export type AgreementFiling = {
  postingMonth: string;
  agreementSlot: number | null;
  agreementPlatform: string;
  agreementPostType: string;
};

export function keptAgreementFiling(
  existing: { postingMonth?: string | null; agreementSlot?: number | null; agreementPlatform?: string | null; agreementPostType?: string | null } | null,
  requested: AgreementFiling,
): AgreementFiling {
  const filed = existing?.postingMonth && /^\d{4}-\d{2}$/.test(existing.postingMonth) ? existing.postingMonth : "";
  if (!filed) return requested;
  const slot = existing?.agreementSlot;
  return {
    postingMonth: filed,
    agreementSlot: slot != null && slot >= 1 ? slot : requested.agreementSlot,
    agreementPlatform: existing?.agreementPlatform?.trim() || requested.agreementPlatform,
    agreementPostType: existing?.agreementPostType?.trim() || requested.agreementPostType,
  };
}

export function livePublicationFields(post: { publishedAt: string | null; postingMonth: string }, now = new Date()) {
  const filed = /^\d{4}-\d{2}$/.test(post.postingMonth) ? post.postingMonth : "";
  return {
    ...(post.publishedAt ? {} : { publishedAt: now }),
    ...(filed ? { postingMonth: filed } : {}),
  };
}

export type AgreementBoardPost = MonthFillPost & {
  publicationStatus: string | null;
  reviewNote: string;
  title: string;
  agreementSlot?: number | null;
  format?: string | null;
  fileCount?: number;
  agreementPlatform?: string;
  agreementPostType?: string;
  liveFixNote?: string;
};

function fillingPosts(posts: readonly AgreementBoardPost[], agreementId: string, period: string) {
  return posts
    .filter((post) => post.agreementId === agreementId && reservedPostMonth(post) === period)
    .sort((left, right) => (left.submittedAt ?? "").localeCompare(right.submittedAt ?? ""));
}

type AgreementSlotRow = {
  number: number;
  platform: string;
  type: string;
  post: AgreementBoardPost | null;
};

function looseSlotRows(filling: readonly AgreementBoardPost[], total: number): AgreementSlotRow[] {
  const placed = new Map<number, AgreementBoardPost>();
  const loose: AgreementBoardPost[] = [];
  const room = Math.max(total, filling.length);
  for (const post of filling) {
    const slot = post.agreementSlot ?? 0;
    if (slot >= 1 && slot <= room && !placed.has(slot)) placed.set(slot, post);
    else loose.push(post);
  }
  let looseAt = 0;
  const rows: AgreementSlotRow[] = [];
  for (let number = 1; number <= room; number += 1) {
    const claimed = placed.get(number);
    if (claimed) rows.push({ number, platform: "", type: "", post: claimed });
    else if (looseAt < loose.length) rows.push({ number, platform: "", type: "", post: loose[looseAt++] });
    else rows.push({ number, platform: "", type: "", post: null });
  }
  return rows;
}

function kindFields(post: AgreementBoardPost) {
  return {
    format: post.format ?? null,
    fileCount: post.fileCount ?? 0,
    agreementPlatform: post.agreementPlatform ?? "",
    agreementPostType: post.agreementPostType ?? "",
  };
}

function kindSlotRows(filling: readonly AgreementBoardPost[], kinds: readonly { platform: string; type: string; count: number }[]) {
  const slots: { number: number; platform: string; type: string }[] = [];
  for (const kind of kinds) {
    for (let index = 0; index < kind.count; index += 1) slots.push({ number: slots.length + 1, platform: kind.platform, type: kind.type });
  }
  const placed = new Map<number, AgreementBoardPost>();
  const taken = new Set<string>();
  const verified = filling.filter((post) => post.publicationStatus === "tracking_active");
  const rest = filling.filter((post) => post.publicationStatus !== "tracking_active");
  for (const post of [...verified, ...rest]) {
    if (taken.has(post.id)) continue;
    const preferred = post.agreementSlot ?? 0;
    const preferredSlot = slots.find((slot) => slot.number === preferred && !placed.has(slot.number) && postMatchesKind(kindFields(post), slot.platform, slot.type));
    const slot = preferredSlot ?? slots.find((item) => !placed.has(item.number) && postMatchesKind(kindFields(post), item.platform, item.type));
    if (!slot) continue;
    placed.set(slot.number, post);
    taken.add(post.id);
  }
  return slots.map((slot) => ({ number: slot.number, platform: slot.platform, type: slot.type, post: placed.get(slot.number) ?? null }));
}

export function agreementSlotRows(posts: readonly AgreementBoardPost[], agreementId: string, period: string, total: number, kinds: readonly { platform: string; type: string; count: number }[] = []) {
  const filling = fillingPosts(posts, agreementId, period);
  const typed = kinds.filter((kind) => kind.count > 0);
  if (!typed.length) return looseSlotRows(filling, total);
  return kindSlotRows(filling, typed);
}

export type AgreementBoardSlot = {
  id: string;
  number: number;
  platform: string;
  type: string;
  title: string;
  note: string;
  label: string;
  bg: string;
  fg: string;
  actionLabel: string;
  href: string;
  adminNote: string;
  pip: string;
};

export function agreementBoardPeriod(periods: readonly string[], today: string) {
  const month = today.slice(0, 7);
  if (periods.includes(month)) return month;
  return periods.find((period) => period > month) ?? periods.at(-1) ?? "";
}

const BOARD_COLORS: Record<PostProgress, [bg: string, fg: string, pip: string]> = {
  todo: ["#EFEAE9", "#4A3A37", "#E8DEDC"],
  review: ["#FBEFD6", "#7A4E00", "#E9C98A"],
  changes: ["#FBE3DF", "#9B2C1F", "#E9C98A"],
  ready: ["#33130F", "#FFFFFF", "#E9C98A"],
  checking: ["#EFECE1", "#5A2A24", "#E9C98A"],
  checkingFix: ["#EFECE1", "#5A2A24", "#E9C98A"],
  verified: ["#DDF0E4", "#1D6340", "#1D6340"],
  liveChanges: ["#FBE3DF", "#9B2C1F", "#9B2C1F"],
  pasteUpdate: ["#FBE3DF", "#9B2C1F", "#9B2C1F"],
  fix: ["#FBE3DF", "#9B2C1F", "#E9C98A"],
};

export function agreementMonthBoard(input: { agreementId: string; postTotal: number; period: string; monthLabel: string; posts: readonly AgreementBoardPost[]; kinds?: readonly { platform: string; type: string; count: number }[] }): AgreementBoardSlot[] {
  return agreementSlotRows(input.posts, input.agreementId, input.period, input.postTotal, input.kinds ?? []).map((row) => {
    const progress = postProgress(row.post);
    const [bg, fg, pip] = BOARD_COLORS[progress];
    const actionLabel = PROGRESS_ACTION[progress];
    const kindTitle = row.platform && row.type ? postKindTitle(row.platform, row.type) : "";
    const shared = {
      number: row.number,
      platform: row.platform,
      type: row.type,
      note: progressNote(progress, input.monthLabel || "this month"),
      label: PROGRESS_LABEL[progress],
      bg,
      fg,
      actionLabel,
      adminNote: progressAdminNote(progress, row.post),
      pip,
    };
    if (!row.post) return { ...shared, id: `empty-${row.number}`, title: kindTitle || `Post ${row.number}`, href: "/affiliates/posts?compose=1" };
    return {
      ...shared,
      id: row.post.id,
      title: row.post.title || kindTitle || `Post ${row.number}`,
      href: actionLabel ? `/affiliates/posts?post=${encodeURIComponent(row.post.id)}` : "",
    };
  });
}

export function postsFillingMonth(posts: readonly MonthFillPost[], agreementId: string, period: string, excludeIds: ReadonlySet<string> = new Set()) {
  return posts.filter((post) => post.agreementId === agreementId && !excludeIds.has(post.id) && reservedPostMonth(post) === period).length;
}

export function monthCanTake(slot: { limit: number | null; used: number } | undefined, adding: number, batchLimit = 10) {
  if (!slot || adding < 1 || adding > batchLimit) return false;
  if (slot.limit == null) return true;
  return slot.used + adding <= slot.limit;
}

export function openPostingMonth(months: readonly PostingMonthSlot[], today: string) {
  const current = today.slice(0, 7);
  const open = (month: PostingMonthSlot) => month.limit == null || month.used < month.limit;
  return months.find((month) => month.period === current && open(month))?.period
    ?? months.find(open)?.period
    ?? months.find((month) => month.period === current)?.period
    ?? months[0]?.period
    ?? "";
}

export function postingMonthOption(month: PostingMonthSlot) {
  if (month.limit == null) return month.label;
  const left = Math.max(0, month.limit - month.used);
  return left === 0 ? `${month.label} · ${month.limit} of ${month.limit} sent` : `${month.label} · ${left} of ${month.limit} left`;
}

export function postingMonthDateBounds(period: string, startsOn: string | null, endsOn: string | null) {
  const [year, month] = period.split("-").map(Number);
  if (!year || !month) return null;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  let min = `${period}-01`;
  let max = `${period}-${String(last).padStart(2, "0")}`;
  if (startsOn && startsOn.slice(0, 7) === period && startsOn > min) min = startsOn;
  if (endsOn && endsOn.slice(0, 7) === period && endsOn < max) max = endsOn;
  if (min > max) return null;
  return { min, max };
}

function monthSlots(agreement: AgreementForPost, posts: readonly MonthFillPost[]): PostingMonthSlot[] {
  const periods = agreementMonthPeriods(agreement.effectiveOn, agreement.expiresOn);
  const total = agreementPostTotal(agreement.posts ?? []);
  return periods.map((period) => ({
    period,
    label: monthName(period),
    used: postsFillingMonth(posts, agreement.id, period),
    limit: total > 0 ? total : null,
  }));
}

export function postingAgreement(agreements: readonly AgreementForPost[], today: string, posts: readonly MonthFillPost[] = []): PostingAgreement | null {
  const live = agreements.filter((agreement) => signedLive(agreement, today));
  const current =
    live.find((agreement) => agreement.current) ??
    live.slice().sort((left, right) => (left.effectiveOn ?? "").localeCompare(right.effectiveOn ?? ""))[0] ??
    null;
  if (!current) return null;
  const name = current.deliverables.find((item) => item.description.trim())?.description.trim() || "Your sponsorship agreement";
  const start = dayLabel(current.effectiveOn) || "No start date";
  const end = current.expiresOn ? dayLabel(current.expiresOn) : "No end date";
  return {
    id: current.id,
    label: `${name} · ${start} – ${end}`,
    postTotal: agreementPostTotal(current.posts ?? []),
    startsOn: current.effectiveOn,
    endsOn: current.expiresOn,
    months: monthSlots(current, posts),
    mix: (current.posts ?? []).filter((post) => post.count > 0),
  };
}

export function agreementMatchesPost(agreement: AgreementForPost | null, code: string, id: string, today: string) {
  if (!agreement || agreement.id !== id || agreement.code !== code) return false;
  return signedLive(agreement, today);
}
