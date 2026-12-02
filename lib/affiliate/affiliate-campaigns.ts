import { campaignAnswer, type MarketingCampaignRecord } from "./campaign-record";
import { campaignFeeCents, campaignPayTerms, campaignPostState, campaignVerifiedCount, type CampaignPostState } from "./campaign-list";
import { awaitsManualLinkCheck, type PostFormat } from "./post-format";
import { postKindTitle } from "./post-agreement";
import { DISCLOSURE_LINE } from "./post-review";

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

export type CampaignContentKind = {
  platform: string;
  type: string;
  format: PostFormat;
};

export type AffiliateCampaignSlot = {
  key: string;
  postId: string;
  number: string;
  title: string;
  note: string;
  label: string;
  tone: CampaignPostState;
  action: "submit" | "link" | "";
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
  youtube_short: "YouTube Short",
  youtube_video: "YouTube video",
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

const CAMPAIGN_KIND_PLATFORMS = ["Instagram", "TikTok", "YouTube", "Facebook"];

function orderedCampaignKinds<T extends { platform: string; type: string }>(kinds: readonly T[]) {
  return [...kinds].sort((left, right) => {
    const platforms = CAMPAIGN_KIND_PLATFORMS.indexOf(left.platform) - CAMPAIGN_KIND_PLATFORMS.indexOf(right.platform);
    if (platforms !== 0) return platforms;
    return left.type.localeCompare(right.type);
  });
}

function countedKind(count: number, platform: string, type: string) {
  const word = type.toLowerCase();
  const plural = count === 1 ? word : word === "story" ? "stories" : word.endsWith("s") ? word : `${word}s`;
  return `${count} ${platform} ${plural}`.replace(/\s+/g, " ");
}

export function campaignSlotPlan(record: Pick<MarketingCampaignRecord, "postsRequired" | "platforms" | "contentTypes">): CampaignContentKind[] {
  const kinds = orderedCampaignKinds(campaignContentKinds(record));
  const count = record.postsRequired > 0 ? record.postsRequired : 1;
  if (kinds.length === 0) return [];
  if (kinds.length === 1) return Array.from({ length: count }, () => kinds[0]);
  return Array.from({ length: count }, (_, index) => kinds[index % kinds.length]);
}

export function campaignRequirementLine(record: Pick<MarketingCampaignRecord, "postsRequired" | "contentTypes" | "platforms">) {
  const groups: { platform: string; type: string; count: number }[] = [];
  for (const slot of campaignSlotPlan(record)) {
    const group = groups.find((item) => item.platform === slot.platform && item.type === slot.type);
    if (group) group.count += 1;
    else groups.push({ platform: slot.platform, type: slot.type, count: 1 });
  }
  if (groups.length === 0) return "Posts";
  return groups.map((group) => countedKind(group.count, group.platform, group.type)).join(" and ");
}

export function campaignContentKinds(record: Pick<MarketingCampaignRecord, "platforms" | "contentTypes">): CampaignContentKind[] {
  const kinds: CampaignContentKind[] = [];
  const add = (platform: string, type: string, format: PostFormat) => {
    if (!kinds.some((item) => item.platform === platform && item.type === type)) kinds.push({ platform, type, format });
  };
  const types = record.contentTypes;
  const platforms = record.platforms;
  if (types.includes("Reel")) {
    if (platforms.includes("Facebook")) add("Facebook", "Reel", "facebook_reel");
    if (platforms.includes("Instagram") || platforms.length === 0 || !platforms.includes("Facebook")) add("Instagram", "Reel", "instagram_reel");
  }
  if (types.includes("Video")) {
    if (platforms.includes("TikTok") || platforms.length === 0) add("TikTok", "Video", "tiktok");
    if (platforms.includes("Instagram") || platforms.length === 0) add("Instagram", "Video", "instagram_reel");
    if (platforms.includes("Facebook")) add("Facebook", "Video", "facebook_video");
    if (platforms.includes("YouTube")) add("YouTube", "Video", "youtube_video");
  }
  if (types.includes("Short") && (platforms.includes("YouTube") || platforms.length === 0)) add("YouTube", "Short", "youtube_short");
  if (types.includes("Post") && (platforms.includes("Facebook") || platforms.length === 0)) add("Facebook", "Post", "facebook_post");
  if (types.includes("Image post")) {
    if (platforms.includes("Instagram") || platforms.length === 0 || !platforms.includes("Facebook")) add("Instagram", "Image post", "instagram_post");
    if (platforms.includes("Facebook")) add("Facebook", "Image post", "facebook_post");
  }
  if (types.includes("Carousel")) add("Instagram", "Carousel", "instagram_post");
  if (types.includes("Story")) add(platforms.includes("Facebook") && !platforms.includes("Instagram") ? "Facebook" : "Instagram", "Story", "instagram_post");
  if (kinds.length === 0) {
    const format = campaignUploadFormats(record)[0] ?? "instagram_reel";
    add(platforms[0] || "Instagram", types[0] || "Reel", format);
  }
  return kinds;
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
  const limit = input.postsRequired > 0 ? input.postsRequired : 1;
  if (input.slot == null || input.slot < 1 || input.slot > limit) return "requirement" as const;
  const kinds = orderedCampaignKinds(input.kinds);
  const assigned = kinds.length > 0 ? kinds[(input.slot - 1) % kinds.length] : null;
  const match = Boolean(assigned && assigned.platform === input.platform && assigned.type === input.type && assigned.format === input.format);
  if (!match) return "kind" as const;
  if (input.takenSlots.includes(input.slot)) return "requirement" as const;
  return "";
}

export function campaignUploadFormats(record: Pick<MarketingCampaignRecord, "platforms" | "contentTypes">): PostFormat[] {
  const formats: PostFormat[] = [];
  const add = (format: PostFormat) => {
    if (!formats.includes(format)) formats.push(format);
  };
  const types = record.contentTypes;
  const platforms = record.platforms;
  if (types.includes("Reel")) {
    if (platforms.includes("Facebook")) add("facebook_reel");
    if (platforms.includes("Instagram") || platforms.length === 0 || !platforms.includes("Facebook")) add("instagram_reel");
  }
  if (types.includes("Video")) {
    if (platforms.includes("TikTok") || platforms.length === 0) add("tiktok");
    if (platforms.includes("Instagram") || platforms.length === 0) add("instagram_reel");
    if (platforms.includes("Facebook")) add("facebook_video");
    if (platforms.includes("YouTube")) add("youtube_video");
  }
  if (types.includes("Short") && (platforms.includes("YouTube") || platforms.length === 0)) add("youtube_short");
  if (types.includes("Post") && (platforms.includes("Facebook") || platforms.length === 0)) add("facebook_post");
  if (types.includes("Image post") || types.includes("Carousel") || types.includes("Story")) add("instagram_post");
  if (formats.length === 0) {
    if (platforms.length === 1 && platforms[0] === "TikTok") add("tiktok");
    else if (platforms.length === 1 && platforms[0] === "Facebook") add("facebook_post");
    else if (platforms.length === 1 && platforms[0] === "YouTube") add("youtube_video");
    else add("instagram_reel");
  }
  return formats;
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
  const state = post ? campaignPostState(post) : "todo";
  const fixing = Boolean(post?.liveFixNote) && (state === "verified" || state === "published" || state === "failed");
  const waitingOnCheck = fixing && state === "published";
  const note = fixing
    ? waitingOnCheck
      ? "An admin is confirming the change. If more changes are needed, you’ll paste the link again."
      : post?.liveFixNote || "Update the live post, then paste the link."
    :
    state === "pending"
      ? "Leader Health is checking it. Don’t publish yet."
      : state === "changes"
        ? post?.reviewNote || "See the note, then resubmit"
        : state === "ready"
          ? "Publish it with the disclosure and link, then add the URL"
          : state === "published"
            ? "We’re checking the live post"
            : state === "verified"
              ? "Counts toward payment"
              : state === "rejected"
                ? post?.reviewNote || "This post was not approved"
                : state === "failed"
                  ? post?.reviewNote || "Needs a fix"
                  : "Fill it in and send it for approval.";
  const action: AffiliateCampaignSlot["action"] = fixing
    ? waitingOnCheck ? "" : "link"
    : state === "todo" || state === "changes" ? "submit" : state === "ready" || state === "failed" || (state === "published" && awaitsManualLinkCheck(post?.format ?? null)) ? "link" : "";
  const actionLabel = fixing ? (waitingOnCheck ? "" : "Paste the updated link") : state === "changes" ? "Resubmit" : state === "ready" || state === "failed" || action === "link" ? "Add live link" : "Create post";
  return {
    key: post?.id || `${campaign}-${index}`,
    postId: post?.id ?? "",
    number: `#${index + 1}`,
    title: slotTitle(post, index, kind),
    note,
    label: fixing
      ? state === "published" ? "Waiting for a check" : state === "verified" ? "Live but changes requested" : "Paste the updated link"
      : state === "todo"
        ? "Not started"
        : state === "pending"
          ? "In review"
          : state === "changes"
            ? "Changes requested"
            : state === "ready"
              ? "Ready to publish"
              : state === "published"
                ? "Checking the link"
                : state === "verified"
                  ? "Verified"
                  : state === "rejected"
                    ? "Rejected"
                    : "Needs a fix",
    tone: fixing ? "failed" : state,
    action,
    actionLabel,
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
    const slots = orderedCampaignPosts(own, plan).map((post, index) => slotFor(post, index, record.name, plan[index]));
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
