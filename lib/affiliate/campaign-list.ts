import { whenPostsVerified } from "./agreement-pay";
import { campaignRequirementLine } from "./campaign-mix";
import type { MarketingCampaignRecord } from "./campaign-record";

export type CampaignListStatus = "draft" | "sent" | "active" | "completed" | "cancelled";
export type CampaignAffiliateState = "invited" | "progress" | "completed" | "declined";
export type CampaignPostState = "todo" | "pending" | "changes" | "ready" | "published" | "verified" | "rejected" | "failed";

export type CampaignListPost = {
  id: string;
  code: string;
  campaign: string;
  contentStatus: string;
  publicationStatus: string | null;
  createdAt: string | null;
  postUrl?: string | null;
  publishedAt?: string | null;
  caption?: string;
  liveFixNote?: string;
};

export type CampaignPayout = {
  name: string;
  requiredPosts: number;
  verifiedPosts: number;
  rateCents: number;
  earnedCents: number;
  earnedOn: string;
  performance: boolean;
};

export type CampaignLivePost = {
  id: string;
  code: string;
  name: string;
  caption: string;
  url: string;
  published: string;
  state: CampaignPostState;
};

export type CampaignListAffiliate = {
  code: string;
  name: string;
};

export type CampaignListModel = {
  id: string;
  name: string;
  dates: string;
  affiliateLine: string;
  progress: string;
  progressPct: number;
  budgetLabel: string;
  status: CampaignListStatus;
  statusText: string;
  meta: string;
  pending: number;
  performance: "On" | "Off";
  stats: { label: string; value: string }[];
  livePosts: CampaignLivePost[];
  affiliates: {
    code: string;
    name: string;
    initials: string;
    state: CampaignAffiliateState;
    posts: { text: string; state: CampaignPostState }[];
    terms: string;
    earnedLabel: string;
    invited: boolean;
  }[];
};

const FILTERS: CampaignListStatus[] = ["draft", "sent", "active", "completed", "cancelled"];

export function campaignListFilters(rows: CampaignListModel[]) {
  return (["all", ...FILTERS] as const).map((id) => ({
    id,
    label: id === "all" ? "All" : statusLabel(id),
    count: id === "all" ? rows.length : rows.filter((row) => row.status === id).length,
  }));
}

export function statusLabel(status: CampaignListStatus) {
  if (status === "draft") return "Draft";
  if (status === "sent") return "Sent";
  if (status === "active") return "Active";
  if (status === "completed") return "Completed";
  return "Cancelled";
}

export function affiliateStateLabel(state: CampaignAffiliateState) {
  if (state === "invited") return "New invitation";
  if (state === "progress") return "In progress";
  if (state === "declined") return "Declined";
  return "Completed";
}

export function postStateLabel(state: CampaignPostState) {
  if (state === "todo") return "Not started";
  if (state === "pending") return "In review";
  if (state === "changes") return "Changes requested";
  if (state === "ready") return "Ready to publish";
  if (state === "published") return "Checking the link";
  if (state === "verified") return "Verified";
  if (state === "rejected") return "Rejected";
  return "Needs a fix";
}

export function campaignPostState(post: { contentStatus: string; publicationStatus: string | null }): CampaignPostState {
  if (post.contentStatus === "submitted") return "pending";
  if (post.contentStatus === "revision_requested") return "changes";
  if (post.contentStatus === "rejected") return "rejected";
  if (post.contentStatus === "approved") {
    if (post.publicationStatus === "tracking_active") return "verified";
    if (post.publicationStatus === "verification_pending") return "published";
    if (post.publicationStatus === "verification_failed") return "failed";
    return "ready";
  }
  return "todo";
}

function money(cents: number) {
  const whole = cents % 100 === 0;
  return (cents / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

function dayLabel(value: string, withYear: boolean) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function joinFields(items: string[]) {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function missingCampaignFields(record: MarketingCampaignRecord) {
  if (record.status === "draft") return [];
  const missing: string[] = [];
  if (!record.startsOn) missing.push("start date");
  if (!record.endsOn) missing.push("end date");
  if (record.assignedCodes.length === 0) missing.push("invited affiliates");
  return missing;
}

function missingPhrase(fields: string[]) {
  if (fields.length === 0) return "";
  return `Incomplete · missing ${joinFields(fields)}`;
}

function dateSpan(startsOn: string, endsOn: string) {
  if (startsOn && endsOn) {
    const sameYear = startsOn.slice(0, 4) === endsOn.slice(0, 4);
    return `${dayLabel(startsOn, !sameYear)} – ${dayLabel(endsOn, true)}`;
  }
  if (startsOn) return `Starts ${dayLabel(startsOn, true)}`;
  if (endsOn) return `Ends ${dayLabel(endsOn, true)}`;
  return "—";
}

function initials(name: string) {
  const letters = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return letters || "?";
}

function rateCents(record: MarketingCampaignRecord, code: string) {
  return record.affiliatePay.find((row) => row.code === code)?.amountCents ?? record.baseAmountCents;
}

export function campaignPayTerms(cents: number, required: number) {
  const amount = money(cents);
  if (required >= 1) return `${amount} for the campaign, ${whenPostsVerified(required)}`;
  return `${amount} for the campaign`;
}

export function campaignVerifiedCount(posts: { contentStatus: string; publicationStatus: string | null; liveFixNote?: string }[]) {
  return posts.filter((post) => campaignPostState(post) === "verified" && !post.liveFixNote?.trim()).length;
}

export function campaignFeeCents(required: number, verified: number, rate: number) {
  if (required < 1 || verified < required || rate <= 0) return 0;
  return rate;
}

export function campaignPayouts(input: {
  records: MarketingCampaignRecord[];
  code: string;
  posts: { code: string; campaign: string; contentStatus: string; publicationStatus: string | null; publishedAt?: string | null; liveFixNote?: string }[];
}): CampaignPayout[] {
  return input.records.flatMap((record) => {
    if (record.status === "draft") return [];
    const own = input.posts.filter((post) => post.code === input.code && sameCampaign(post.campaign, record.name));
    const invited = record.assignedCodes.includes(input.code);
    const answer = record.responses.find((row) => row.code === input.code)?.status ?? null;
    if (!invited || (answer === "declined" && own.length === 0)) return [];
    const verifiedPosts = campaignVerifiedCount(own);
    const requiredPosts = record.postsRequired;
    const rate = rateCents(record, input.code);
    const earnedCents = campaignFeeCents(requiredPosts, verifiedPosts, rate);
    const earnedOn = earnedCents > 0
      ? own
          .filter((post) => campaignPostState(post) === "verified" && !post.liveFixNote?.trim())
          .map((post) => (post.publishedAt ?? "").slice(0, 10))
          .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day))
          .sort()
          .at(-1) ?? ""
      : "";
    return [{
      name: record.name,
      requiredPosts,
      verifiedPosts,
      rateCents: rate,
      earnedCents,
      earnedOn,
      performance: record.performancePay,
    }];
  });
}

function earnedDay(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

export function campaignCentsInRange(rows: readonly CampaignPayout[], start: string, end: string) {
  const from = earnedDay(start);
  const to = earnedDay(end);
  if (!from || !to || from > to) return 0;
  return rows.reduce((sum, row) => sum + (row.earnedCents > 0 && earnedDay(row.earnedOn) && row.earnedOn >= from && row.earnedOn <= to ? row.earnedCents : 0), 0);
}

export function campaignEarnedCents(rows: readonly CampaignPayout[]) {
  return rows.reduce((sum, row) => sum + (row.earnedCents > 0 && earnedDay(row.earnedOn) ? row.earnedCents : 0), 0);
}

export function campaignPerformanceUnlocked(rows: CampaignPayout[], campaign: string) {
  const name = campaign.trim().toLowerCase();
  if (!name) return true;
  const row = rows.find((item) => item.name.trim().toLowerCase() === name);
  return Boolean(row && row.performance && row.earnedCents > 0);
}

function sameCampaign(left: string, right: string) {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

const LIVE_STATES: CampaignPostState[] = ["verified", "published", "failed"];

function safeUrl(value: string | null | undefined) {
  if (!value) return "";
  try {
    return new URL(value).protocol === "https:" ? value : "";
  } catch {
    return "";
  }
}

function shortCaption(value: string | undefined) {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  return text.length > 80 ? `${text.slice(0, 79)}…` : text;
}

export function campaignListRows(input: {
  records: MarketingCampaignRecord[];
  posts: CampaignListPost[];
  affiliates: CampaignListAffiliate[];
  today?: string;
}): CampaignListModel[] {
  const today = input.today ?? new Date().toISOString().slice(0, 10);
  const names = new Map(input.affiliates.map((affiliate) => [affiliate.code, affiliate.name]));
  return [...input.records]
    .sort((left, right) => left.name.localeCompare(right.name))
    .map((record) => {
      const posts = input.posts
        .filter((post) => post.campaign && sameCampaign(post.campaign, record.name))
        .sort((left, right) => (left.createdAt ?? "").localeCompare(right.createdAt ?? "") || left.id.localeCompare(right.id));
      const byCode = new Map<string, CampaignListPost[]>();
      for (const post of posts) {
        const list = byCode.get(post.code) ?? [];
        list.push(post);
        byCode.set(post.code, list);
      }
      const assigned = new Set(record.assignedCodes);
      const posters = [...byCode.keys()].filter((code) => !assigned.has(code));
      const affiliates = [...record.assignedCodes, ...posters].map((code) => {
        const invited = assigned.has(code);
        const own = byCode.get(code) ?? [];
        const states = own.map(campaignPostState);
        const verified = campaignVerifiedCount(own);
        const required = record.postsRequired;
        const answer = record.responses.find((row) => row.code === code)?.status ?? null;
        const state: CampaignAffiliateState =
          answer === "declined" && own.length === 0 ? "declined" : own.length === 0 && answer !== "accepted" ? "invited" : required > 0 && verified >= required ? "completed" : "progress";
        const chips = states.map((item, index) => ({ text: `#${index + 1} ${postStateLabel(item)}`, state: item }));
        if (invited && (state === "progress" || state === "completed")) {
          for (let index = chips.length; index < required; index += 1) chips.push({ text: `#${index + 1} Not started`, state: "todo" });
        }
        if (chips.length === 0) chips.push({ text: state === "declined" ? "Declined" : "Waiting for answer", state: "todo" });
        const rate = rateCents(record, code);
        const earned = invited ? campaignFeeCents(required, verified, rate) : 0;
        return {
          code,
          invited,
          name: names.get(code) ?? code,
          initials: initials(names.get(code) ?? code),
          state,
          posts: chips,
          terms: invited ? campaignPayTerms(rate, required) : "Not invited · no campaign pay",
          earned,
          verified,
        };
      });
      const joined = affiliates.filter((affiliate) => affiliate.invited && (affiliate.state === "progress" || affiliate.state === "completed"));
      const verified = joined.reduce((sum, affiliate) => sum + affiliate.verified, 0);
      const livePosts = posts
        .map((post) => ({ post, state: campaignPostState(post) }))
        .filter(({ state }) => LIVE_STATES.includes(state))
        .map(({ post, state }) => ({
          id: post.id,
          code: post.code,
          name: names.get(post.code) ?? post.code,
          caption: shortCaption(post.caption),
          url: safeUrl(post.postUrl),
          published: post.publishedAt ? dayLabel(post.publishedAt.slice(0, 10), true) : "",
          state,
        }))
        .reverse();
      const required = joined.length * record.postsRequired;
      const pending = posts.filter((post) => campaignPostState(post) === "pending").length;
      const ended = Boolean(record.endsOn && record.endsOn < today);
      const done = record.postsRequired > 0 && verified >= required && required > 0;
      const status: CampaignListStatus =
        record.status === "draft" ? "draft" : (ended && (required === 0 || done)) || (!record.endsOn && done) ? "completed" : joined.length > 0 ? "active" : "sent";
      const gaps = missingCampaignFields(record);
      const dateGaps = gaps.filter((field) => field === "start date" || field === "end date");
      const dates = dateGaps.length > 0 ? missingPhrase(dateGaps) : dateSpan(record.startsOn, record.endsOn);
      const budget = joined.reduce((sum, affiliate) => {
        const rate = rateCents(record, affiliate.code);
        return sum + rate;
      }, 0);
      const earned = affiliates.reduce((sum, affiliate) => sum + affiliate.earned, 0);
      const platforms = record.platforms.join(", ");
      const content = record.postsRequired > 0 ? campaignRequirementLine(record) : "";
      const pay = record.baseAmountCents > 0 ? `${money(record.baseAmountCents)} per campaign` : "";
      return {
        id: record.name.toLowerCase(),
        name: record.name,
        dates,
        affiliateLine: record.assignedCodes.length
          ? `${joined.length} of ${record.assignedCodes.length} joined`
          : gaps.includes("invited affiliates")
            ? "Incomplete · missing invited affiliates"
            : "—",
        progress: required > 0 ? `${verified} of ${required}` : gaps.length > 0 ? "Incomplete" : "—",
        progressPct: required > 0 ? Math.round((verified / required) * 100) : 0,
        budgetLabel: money(budget),
        status,
        statusText: gaps.length > 0 ? "Incomplete" : statusLabel(status),
        meta: [dates, platforms, content, pay].filter((part) => part && part !== "—").join(" · "),
        pending,
        performance: record.performancePay ? "On" : "Off",
        stats: [
          { label: "Affiliates joined", value: record.assignedCodes.length ? `${joined.length} of ${record.assignedCodes.length}` : gaps.includes("invited affiliates") ? "Missing invited affiliates" : "0 of 0" },
          { label: "Posts verified", value: `${verified} of ${required}` },
          { label: "In review", value: String(pending) },
          { label: "Campaign earned", value: money(earned) },
        ],
        livePosts,
        affiliates: affiliates.map((affiliate) => ({
          code: affiliate.code,
          name: affiliate.name,
          initials: affiliate.initials,
          state: affiliate.state,
          posts: affiliate.posts,
          terms: affiliate.terms,
          earnedLabel: money(affiliate.earned),
          invited: affiliate.invited,
        })),
      };
    });
}

function countPair(value: string) {
  const match = /^(\d+) of (\d+)/.exec(value);
  return { current: match ? Number(match[1]) : 0, total: match ? Number(match[2]) : 0 };
}

export function campaignOverviewCounts(rows: readonly CampaignListModel[]) {
  const active = rows.filter((row) => row.status === "active");
  const joined = active.reduce(
    (sum, row) => {
      const pair = countPair(row.affiliateLine);
      return { current: sum.current + pair.current, total: sum.total + pair.total };
    },
    { current: 0, total: 0 },
  );
  const posts = active.reduce(
    (sum, row) => {
      const pair = countPair(row.progress);
      return { current: sum.current + pair.current, total: sum.total + pair.total };
    },
    { current: 0, total: 0 },
  );
  return {
    active: active.length,
    waiting: rows.filter((row) => row.status === "sent").length,
    joined: joined.current,
    invited: joined.total,
    verified: posts.current,
    required: posts.total,
  };
}
