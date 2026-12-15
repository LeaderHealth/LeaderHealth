import { campaignContentKinds, campaignRequirementLine, campaignSlotPlan, campaignUploadFormats, type CampaignContentKind } from "./campaign-mix";
import { campaignAnswer, type MarketingCampaignRecord } from "./campaign-record";
import { campaignFeeCents, campaignPayTerms, campaignVerifiedCount } from "./campaign-list";
import type { PostFormat } from "./post-format";
import { postKindTitle } from "./post-agreement";
import { PROGRESS_ACTION, PROGRESS_LABEL, postProgress, progressAdminNote, progressNote, type PostProgress } from "./post-progress";
import { DISCLOSURE_LINE } from "./post-review";

export { campaignContentKinds, campaignRequirementLine, campaignSlotPlan, campaignUploadFormats };
export type { CampaignContentKind };

export type AffiliateCampaignPost = {
  id: string;
  campaign: string;
  caption: string;
  contentStatus: string;
  publicationStatus: string | null;
  format: PostFormat | null;
  reviewNote: string;
  liveFixNote: string;
  hasFile: boolean;
  createdAt: string | null;
  slot?: number | null;
  platform?: string;
  type?: string;
};

export type AffiliateCampaignSlot = {
  key: string;
  postId: string;
  number: string;
  title: string;
  note: string;
  adminNote: string;
  label: string;
  tone: PostProgress;
  actionLabel: string;
  hasFile: boolean;
  format: PostFormat | null;
};

export type AffiliateCampaignInvite = {
  name: string;
  description: string;
  content: string;
  due: string;
  guidelines: string;
  terms: string;
  total: string;
  postsRequired: number;
  performance: string;
};

export type AffiliateActiveCampaign = {
  name: string;
  content: string;
  due: string;
  terms: string;
  performance: string;
  status: string;
  progressText: string;
  progressPct: number;
  earned: string;
  formats: { value: PostFormat; label: string }[];
  posts: AffiliateCampaignSlot[];
};

export type AffiliatePastCampaign = {
  name: string;
  meta: string;
  label: string;
  tone: "completed" | "declined";
};

const FORMAT_LABEL: Record<PostFormat, string> = {
  tiktok: "TikTok",
  instagram_reel: "Instagram reel",
  instagram_post: "Instagram post",
  facebook_post: "Facebook post",
  facebook_reel: "Facebook reel",
  facebook_video: "Facebook video",
  instagram_story: "Instagram story",
  facebook_story: "Facebook story",
  youtube_short: "YouTube Short",
  youtube_video: "YouTube video",
  youtube_post: "YouTube community post",
  snapchat_spotlight: "Snapchat Spotlight",
  snapchat_story: "Snapchat story",
};

function money(cents: number) {
  const whole = cents % 100 === 0;
  return (cents / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

function dueLabel(value: string) {
  if (!value) return "No deadline";
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)));
}

function sameCampaign(left: string, right: string) {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

function rateCents(record: MarketingCampaignRecord, code: string) {
  return record.affiliatePay.find((row) => row.code === code)?.amountCents ?? record.baseAmountCents;
}

export function campaignPostIssue(input: {
  startsOn: string;
  endsOn: string;
  postsRequired: number;
  proposedOn: string;
  platform: string;
  type: string;
  format: string | null;
  slot: number | null;
  takenSlots: readonly number[];
  kinds: readonly { platform: string; type: string; format: string }[];
}) {
  if (!input.proposedOn || (input.startsOn && input.proposedOn < input.startsOn) || (input.endsOn && input.proposedOn > input.endsOn)) return "date" as const;
  const needed = input.postsRequired > 0 ? input.postsRequired : 1;
  const limit = Math.max(needed, input.kinds.length);
  if (input.slot == null || input.slot < 1 || input.slot > limit) return "requirement" as const;
  const direct = input.kinds[input.slot - 1] ?? null;
  const first = input.kinds[0];
  const repeated = Boolean(first) && input.kinds.every((kind) => kind.platform === first.platform && kind.type === first.type && kind.format === first.format);
  const assigned = direct ?? (repeated ? input.kinds[(input.slot - 1) % input.kinds.length] : null);
  if (!assigned) return "requirement" as const;
  const match = assigned.platform === input.platform && assigned.type === input.type && assigned.format === input.format;
  if (!match) return "kind" as const;
  if (input.takenSlots.includes(input.slot)) return "requirement" as const;
  return "";
}

function slotTitle(post: AffiliateCampaignPost | null, index: number, kind?: CampaignContentKind) {
  const fallback = kind ? postKindTitle(kind.platform, kind.type) : `Post ${index + 1}`;
  if (!post) return fallback;
  const line = post.caption
    .split("\n")
    .map((part) => part.trim())
    .find((part) => part && part.toLowerCase() !== DISCLOSURE_LINE.toLowerCase() && !/^https?:\/\//i.test(part));
  if (!line) return fallback;
  return line.length > 80 ? `${line.slice(0, 77)}...` : line;
}

function slotFor(post: AffiliateCampaignPost | null, index: number, campaign: string, kind?: CampaignContentKind): AffiliateCampaignSlot {
  const progress = postProgress(post);
  return {
    key: post?.id || `${campaign}-${index}`,
    postId: post?.id ?? "",
    number: `#${index + 1}`,
    title: slotTitle(post, index, kind),
    note: progressNote(progress, "this campaign"),
    adminNote: progressAdminNote(progress, post),
    label: PROGRESS_LABEL[progress],
    tone: progress,
    actionLabel: PROGRESS_ACTION[progress],
    hasFile: Boolean(post?.hasFile),
    format: post?.format ?? null,
  };
}

function postMatchesCampaignKind(post: AffiliateCampaignPost, kind: CampaignContentKind) {
  if (post.platform && post.type) return post.platform === kind.platform && post.type === kind.type;
  return Boolean(post.format) && post.format === kind.format;
}

function orderedCampaignPosts(own: AffiliateCampaignPost[], plan: readonly CampaignContentKind[]) {
  const placed: (AffiliateCampaignPost | null)[] = Array.from({ length: plan.length }, () => null);
  const rest: AffiliateCampaignPost[] = [];
  for (const post of own) {
    const slot = post.slot ?? 0;
    const kind = plan[slot - 1];
    if (slot >= 1 && slot <= plan.length && kind && !placed[slot - 1] && postMatchesCampaignKind(post, kind)) placed[slot - 1] = post;
    else rest.push(post);
  }
  for (const post of rest) {
    const hole = placed.findIndex((item, index) => !item && postMatchesCampaignKind(post, plan[index]));
    if (hole >= 0) placed[hole] = post;
  }
  return placed;
}

export function newCampaignInvitations(records: MarketingCampaignRecord[], code: string, posts: { campaign: string; contentStatus: string }[]) {
  return records.filter((record) => {
    if (record.status === "draft" || !record.assignedCodes.includes(code)) return false;
    if (campaignAnswer(record, code)) return false;
    return !posts.some((post) => post.contentStatus !== "withdrawn" && sameCampaign(post.campaign, record.name));
  }).length;
}

export function affiliateCampaignBoard(input: { records: MarketingCampaignRecord[]; posts: AffiliateCampaignPost[]; code: string; today?: string }) {
  const today = input.today ?? new Date().toISOString().slice(0, 10);
  const invites: AffiliateCampaignInvite[] = [];
  const active: AffiliateActiveCampaign[] = [];
  const past: AffiliatePastCampaign[] = [];
  for (const record of [...input.records].sort((left, right) => left.name.localeCompare(right.name))) {
    if (record.status === "draft" || !record.assignedCodes.includes(input.code)) continue;
    const own = input.posts
      .filter((post) => post.contentStatus !== "withdrawn" && sameCampaign(post.campaign, record.name))
      .sort((left, right) => (left.createdAt ?? "").localeCompare(right.createdAt ?? "") || left.id.localeCompare(right.id));
    const answer = campaignAnswer(record, input.code);
    const rate = rateCents(record, input.code);
    const required = record.postsRequired;
    const totalCents = rate;
    const terms = campaignPayTerms(rate, required);
    const performance = record.performancePay
      ? "Views, engagements, verified link clicks, and page views are paid on their own rates and are not part of the campaign price."
      : "";
    const content = campaignRequirementLine(record);
    const due = dueLabel(record.endsOn);
    if (answer === "declined" && own.length === 0) {
      past.push({ name: record.name, meta: `${content} · ${due}`, label: "Declined", tone: "declined" });
      continue;
    }
    const joined = answer === "accepted" || own.length > 0;
    if (!joined) {
      invites.push({
        name: record.name,
        description: record.description,
        content,
        due,
        guidelines: record.guidelines,
        terms: `${terms} · total`,
        total: money(totalCents),
        postsRequired: required,
        performance,
      });
      continue;
    }
    const verified = campaignVerifiedCount(own);
    const goal = required > 0 ? required : Math.max(own.length, 1);
    const ended = Boolean(record.endsOn && record.endsOn < today);
    const finished = required > 0 ? verified >= required : own.length > 0 && verified >= own.length;
    if ((ended && (required === 0 || finished)) || (!record.endsOn && required > 0 && finished)) {
      past.push({ name: record.name, meta: `${content} · ${due} · ${money(totalCents)} earned`, label: "Completed", tone: "completed" });
      continue;
    }
    const plan = campaignSlotPlan(record);
    const slots = orderedCampaignPosts(own.filter((post) => post.contentStatus !== "rejected"), plan).map((post, index) => slotFor(post, index, record.name, plan[index]));
    const earned = campaignFeeCents(required, verified, rate);
    active.push({
      name: record.name,
      content,
      due,
      terms,
      performance,
      status: goal > 0 && verified >= goal ? "Completed" : "In progress",
      progressText: `${verified} of ${goal} posts verified`,
      progressPct: goal > 0 ? Math.min(100, Math.round((verified / goal) * 100)) : 0,
      earned: `${money(earned)} of ${money(totalCents)} earned`,
      formats: campaignUploadFormats(record).map((value) => ({ value, label: FORMAT_LABEL[value] })),
      posts: slots,
    });
  }
  return { invites, active, past, newCount: invites.length };
}
