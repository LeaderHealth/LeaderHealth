"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { usePopupEnter } from "./usePopupMotion";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { acceptAdRightsAction, cancelMetricChangeAction, confirmManualMetricsAction, declineAdRightsAction, refreshLivePostMetrics, requestMetricChangeAction, saveManualMetricsAction, submitLiveLinkAction, submitPostsAction, withdrawPostAction } from "@/app/affiliates/post-actions";
import { MediaExpand, MediaPreview } from "@/components/affiliate/MediaExpand";
import { SocialConnectLink } from "@/components/affiliate/SocialConnectPrompt";
import { SlidingTabs } from "@/components/affiliate/SlidingTabs";
import { POST_FILE_ACCEPT, VIDEO_FILE_ACCEPT, postUploadIssue } from "@/lib/affiliate/post-files";
import { applyLiveMetricTick, type LiveMetricView } from "@/lib/affiliate/live-metrics";
import { awaitsManualLinkCheck, captionHasAd, captionHasFacebookChoice, captionHasFacebookPage, captionHasFacebookPageName, FACEBOOK_PAGE_URL, facebookFormat, formatTitle, formatUploadIssue, liveLinkFor, singleMediaFormat, storyFormat, type PostFormat } from "@/lib/affiliate/post-format";
import { AgreementMonthPosts } from "@/components/affiliate/MyAgreement";
import { TimedNotice } from "@/components/affiliate/TimedNotice";
import { agreementKindFormat, kindUsedCount, mixSentence, openPostingMonth, postKindTitle, postPlaceLabel, postTypeLabel, postingMonthDateBounds, postingMonthOption, type AgreementBoardSlot, type PostingAgreement } from "@/lib/affiliate/post-agreement";

const POST_BATCH_LIMIT = 10;
const SLIDE_LIMIT = 20;
const CAPTION_LIMIT = 2200;
const ease = [0.22, 1, 0.36, 1] as const;
const STEPS = ["1 Write", "2 Review", "3 Publish", "4 Live"];

function useSoftMotion() {
  const reduced = useReducedMotion();
  if (reduced) return { reduced: true, fade: { duration: 0 } };
  return { reduced: false, fade: { duration: 0.22, ease } };
}

const quietButtonClass =
  "inline-flex h-10 items-center justify-center rounded-full border border-[#CDBDBA] bg-white px-4 text-sm font-medium text-ink transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-reduce:transition-none";
const fieldClass =
  "w-full rounded-xl border border-[#DCCFCC] bg-white px-3.5 py-3 text-sm leading-relaxed text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

function CountField({ name, label, hint, value, onChange }: { name: string; label: string; hint?: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block text-sm font-medium text-ink">
      {label}
      {hint ? <span className="mt-0.5 block text-[13px] font-normal leading-snug text-[#7A5C58]">{hint}</span> : null}
      <input name={name} inputMode="numeric" autoComplete="off" value={value} onChange={(event) => onChange(event.target.value)} className={`${fieldClass} mt-1`} />
    </label>
  );
}

function CountReadout({ label, hint, value }: { label: string; hint?: string; value: string }) {
  return (
    <div>
      <dt className="text-[#7A5C58]">{label}</dt>
      {hint ? <p className="text-[13px] leading-snug text-[#7A5C58]">{hint}</p> : null}
      <dd className="mt-1">{countText(value)}</dd>
    </div>
  );
}

function countText(value: string) {
  return value.trim() ? value.trim() : "Blank";
}

type ChangeDraft = { views: string; likes: string; comments: string; shares: string; saves: string; note: string };

function countFieldValue(value: number | null) {
  return value == null ? "" : String(value);
}

function MetricChangeForm({ post }: { post: HubPost }) {
  const [values, setValues] = useState<ChangeDraft>(() => ({
    views: countFieldValue(post.changeRequest?.views ?? post.counts.views),
    likes: countFieldValue(post.changeRequest?.likes ?? post.counts.likes),
    comments: countFieldValue(post.changeRequest?.comments ?? post.counts.comments),
    shares: countFieldValue(post.changeRequest?.shares ?? post.counts.shares),
    saves: countFieldValue(post.changeRequest?.saves ?? post.counts.saves),
    note: post.changeRequest?.note ?? "",
  }));
  const [draft, setDraft] = useState<ChangeDraft | null>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  usePopupEnter(draft != null, confirmRef);
  if (draft) {
    return (
      <div ref={confirmRef} className="flex flex-col gap-3 rounded-2xl bg-white p-4" role="dialog" aria-labelledby="confirm-change-title">
        <h4 id="confirm-change-title" className="text-base font-semibold">Are you sure?</h4>
        <p className="text-sm leading-relaxed text-[#4A3A37]">This sends a change request. The numbers stay as entered until a sub-admin or admin updates them.</p>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <CountReadout label="Views" hint={post.countHints.Views} value={draft.views} />
          <CountReadout label="Likes" hint={post.countHints.Likes} value={draft.likes} />
          <CountReadout label="Comments" hint={post.countHints.Comments} value={draft.comments} />
          <CountReadout label="Shares" hint={post.countHints.Shares} value={draft.shares} />
          <CountReadout label="Saves" hint={post.countHints.Saves} value={draft.saves} />
        </dl>
        {draft.note.trim() ? <p className="text-sm text-[#4A3A37]">{draft.note.trim()}</p> : null}
        <form action={requestMetricChangeAction} className="flex flex-col gap-2.5 sm:flex-row">
          <input type="hidden" name="id" value={post.id} />
          <input type="hidden" name="views" value={draft.views} />
          <input type="hidden" name="likes" value={draft.likes} />
          <input type="hidden" name="comments" value={draft.comments} />
          <input type="hidden" name="shares" value={draft.shares} />
          <input type="hidden" name="note" value={draft.note} />
          <button type="submit" className="inline-flex h-11 items-center justify-center rounded-full bg-ink px-[22px] text-sm font-medium text-white">Confirm</button>
          <input type="hidden" name="saves" value={draft.saves} />
          <button type="button" onClick={() => setDraft(null)} className="inline-flex h-11 items-center justify-center rounded-full border border-[#CDBDBA] bg-white px-[22px] text-sm font-medium text-ink">Cancel</button>
        </form>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {post.changeRequest ? <p className="text-sm leading-relaxed text-[#4A3A37]">A change is waiting for a sub-admin or admin. The numbers on this post stay as entered until then.</p> : null}
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setDraft(values);
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <CountField name="views" label="Views" hint={post.countHints.Views} value={values.views} onChange={(value) => setValues((current) => ({ ...current, views: value }))} />
          <CountField name="likes" label="Likes" hint={post.countHints.Likes} value={values.likes} onChange={(value) => setValues((current) => ({ ...current, likes: value }))} />
          <CountField name="comments" label="Comments" hint={post.countHints.Comments} value={values.comments} onChange={(value) => setValues((current) => ({ ...current, comments: value }))} />
          <CountField name="shares" label="Shares" hint={post.countHints.Shares} value={values.shares} onChange={(value) => setValues((current) => ({ ...current, shares: value }))} />
          <CountField name="saves" label="Saves" hint={post.countHints.Saves} value={values.saves} onChange={(value) => setValues((current) => ({ ...current, saves: value }))} />
        </div>
        <label className="block text-sm font-medium text-ink">
          Note
          <textarea name="note" value={values.note} onChange={(event) => setValues((current) => ({ ...current, note: event.target.value }))} rows={3} className={`${fieldClass} mt-1`} />
        </label>
        <button type="submit" className="inline-flex h-11 w-full items-center justify-center rounded-full border border-[#CDBDBA] bg-white px-[22px] text-sm font-medium text-ink sm:w-auto sm:self-start">Request a change</button>
      </form>
      {post.changeRequest ? (
        <form action={cancelMetricChangeAction}>
          <input type="hidden" name="id" value={post.id} />
          <button type="submit" className="inline-flex h-11 w-full items-center justify-center rounded-full border border-[#CDBDBA] bg-white px-[22px] text-sm font-medium text-ink sm:w-auto">Cancel request</button>
        </form>
      ) : null}
    </div>
  );
}

type LinkCheck = { label: string; state: "pass" | "fail" | "unknown" };
type HistoryEvent = { label: string; when: string; note: string; tone: "good" | "bad" | "neutral" };
type Filter = "all" | "action" | "review" | "live" | "closed";
type Stage = Filter | "draft" | "checking";

export type HubPost = {
  id: string;
  title: string;
  excerpt: string;
  caption: string;
  status: "draft" | "submitted" | "revision_requested" | "rejected" | "approved" | "withdrawn";
  publication: "awaiting_publication" | "verification_pending" | "tracking_active" | "verification_failed" | null;
  sent: string;
  reviewNote: string;
  liveFixNote: string;
  requests: { note: string; when: string }[];
  postUrl: string | null;
  fileHref: string;
  downloadHref: string;
  hasFile: boolean;
  media: "photo" | "video";
  checks: LinkCheck[];
  headline: string;
  detail: string;
  metrics: { label: string; value: string; hint?: string }[];
  countHints: { Views: string; Likes: string; Comments: string; Shares: string; Saves: string };
  metricsNote: string;
  automaticMetrics: boolean;
  counts: { views: number | null; likes: number | null; comments: number | null; shares: number | null; saves: number | null };
  hasManual: boolean;
  changeRequest: { views: number | null; likes: number | null; comments: number | null; shares: number | null; saves: number | null; note: string } | null;
  askManual: boolean;
  connectHref: string | null;
  history: HistoryEvent[];
  slides: { href: string; downloadHref: string; media: "photo" | "video"; caption: string }[];
  batchId: string;
  campaign: string;
  mediaKey: string;
  format: PostFormat | null;
  payLabel: string;
  payDetail: string;
  payAmount: string;
  adRights: {
    id: string;
    amountLabel: string;
    daysLabel: string;
    note: string;
    requestStatus: "requested" | "accepted" | "declined" | "withdrawn";
    payoutLabel: string;
  } | null;
  trackingDays: number;
  source: string;
  agreement: string;
  offerId: string;
  offerBrief: string;
  publishBy: string;
  proposedOn: string;
  postingMonth: string;
  agreementSlot: number | null;
  agreementId: string;
  agreementPlatform: string;
  agreementPostType: string;
};

type Slide = {
  key: string;
  file: File | null;
  fileName: string;
  fileIssue: string;
  caption: string;
  previewUrl: string;
  storedIndex: number | null;
};

type Card = {
  key: string;
  id: string;
  caption: string;
  slides: Slide[];
  format: PostFormat | null;
};

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "action", label: "Action needed" },
  { id: "review", label: "In review" },
  { id: "live", label: "Verified" },
  { id: "closed", label: "Closed" },
];

function hasDisclosure(caption: string, line: string) {
  return caption.toLowerCase().includes(line.toLowerCase());
}

function hasTracking(caption: string, url: string, code: string) {
  return caption.includes(url) || caption.toLowerCase().includes(`ref=${code.toLowerCase()}`);
}

function hasBrandTag(caption: string) {
  return caption.toLowerCase().includes("@myleaderhealth");
}

function captionHasRequiredTag(caption: string, format: PostFormat | null) {
  if (facebookFormat(format)) return captionHasFacebookChoice(caption);
  return hasBrandTag(caption);
}

function networkOfFormat(format: PostFormat | null) {
  if (format === "tiktok") return "tiktok";
  if (format === "facebook_post" || format === "facebook_reel" || format === "facebook_video" || format === "facebook_story") return "facebook";
  if (format === "youtube_short" || format === "youtube_video" || format === "youtube_post") return "youtube";
  if (format === "snapchat_spotlight" || format === "snapchat_story") return "snapchat";
  if (format === "instagram_post" || format === "instagram_reel" || format === "instagram_story") return "instagram";
  return "";
}

function accountConnected(format: PostFormat | null, networks: readonly string[]) {
  const network = networkOfFormat(format);
  return network !== "" && networks.includes(network);
}

function brandTagLine(connected: boolean, carousel: boolean, campaign = false, facebook = false) {
  if (facebook) {
    const where = carousel ? "in a slide caption" : "in the caption";
    const reason = connected ? "so the post can track." : campaign ? "This campaign requires the Leader Health page." : "Your agreement requires the Leader Health page.";
    return `Tag the Leader Health page or add its link ${where} ${reason}`;
  }
  if (connected) {
    return carousel
      ? "Tag @myleaderhealth in a slide caption so the post can track."
      : "Tag @myleaderhealth in the caption so the post can track.";
  }
  const reason = campaign ? "This campaign requires this tag." : "Your agreement requires this tag.";
  return carousel ? `Tag @myleaderhealth in a slide caption. ${reason}` : `Tag @myleaderhealth in the caption. ${reason}`;
}

function sameCampaignName(left: string, right: string) {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

function openCampaignNumbers(required: number, posts: HubPost[], campaign: string) {
  const limit = required > 0 ? required : 1;
  const taken = new Set(
    posts
      .filter((post) => sameCampaignName(post.campaign, campaign) && post.status !== "withdrawn" && post.status !== "rejected" && !post.agreementId && post.agreementSlot)
      .map((post) => post.agreementSlot),
  );
  return Array.from({ length: limit }, (_, index) => index + 1).filter((number) => !taken.has(number));
}

function campaignDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)));
}

function campaignWhen(starts: string, ends: string) {
  const start = campaignDay(starts);
  const end = campaignDay(ends);
  if (start && end) return `${start} – ${end}`;
  return end ? `Due ${end}` : start ? `Starts ${start}` : "";
}

type CampaignComposeBrief = {
  name: string;
  guidelines: string;
  disclosure: string;
  startsOn: string;
  endsOn: string;
  postsRequired: number;
  content: string;
  kinds: { platform: string; type: string; format: PostFormat }[];
  slots: { platform: string; type: string; format: PostFormat }[];
};

function campaignKindOptions(brief: CampaignComposeBrief, posts: HubPost[], campaign: string) {
  const open = new Set(openCampaignNumbers(brief.postsRequired, posts, campaign));
  return brief.kinds.map((kind) => {
    const numbers = brief.slots.flatMap((slot, index) => (slot.platform === kind.platform && slot.type === kind.type ? [index + 1] : []));
    return {
      ...kind,
      count: numbers.length,
      left: numbers.filter((number) => open.has(number)).length,
      title: kindTitle(kind.platform, kind.type),
      detail: kindDetail(kind.platform, kind.type),
    };
  });
}

function campaignSlotGroups(brief: CampaignComposeBrief, open: number[]) {
  const total = Math.max(1, brief.postsRequired);
  const keyOf = (number: number) => {
    const slot = brief.slots[number - 1];
    return slot ? `${slot.platform}:${slot.type}` : "";
  };
  const groups: { key: string; title: string; numbers: number[]; total: number }[] = [];
  for (const number of open) {
    const key = keyOf(number);
    const group = groups.find((item) => item.key === key);
    if (group) {
      group.numbers.push(number);
      continue;
    }
    const slot = brief.slots[number - 1];
    groups.push({
      key,
      title: slot ? postKindTitle(slot.platform, slot.type) : "Campaign posts",
      numbers: [number],
      total: Array.from({ length: total }, (_, index) => index + 1).filter((item) => keyOf(item) === key).length,
    });
  }
  const firstSlot = (key: string) => Array.from({ length: total }, (_, index) => index + 1).find((item) => keyOf(item) === key) ?? total;
  return groups.sort((left, right) => firstSlot(left.key) - firstSlot(right.key));
}

function insertLine(caption: string, line: string, gap: "\n" | "\n\n") {
  if (caption.toLowerCase().includes(line.toLowerCase())) return caption;
  const trimmed = caption.replace(/\s+$/, "");
  return trimmed ? `${trimmed}${gap}${line}` : line;
}

function stageOf(post: HubPost): Stage {
  if (post.status === "draft") return "draft";
  if (post.status === "withdrawn" || post.status === "rejected") return "closed";
  if (post.liveFixNote && post.publication !== "verification_pending") return "action";
  if (post.publication === "tracking_active") return "live";
  if (post.publication === "verification_failed") return "action";
  if (post.publication === "verification_pending") return "checking";
  if (post.status === "submitted") return "review";
  if (post.status === "revision_requested" || post.status === "approved") return "action";
  return "closed";
}

function stageRank(stage: Stage) {
  if (stage === "action") return 0;
  if (stage === "review") return 1;
  if (stage === "checking") return 2;
  if (stage === "live") return 3;
  if (stage === "draft") return 5;
  return 4;
}

function carouselKey(post: HubPost) {
  if (post.status !== "submitted" && post.status !== "revision_requested") return "";
  if (post.slides.length < 2 || !post.mediaKey) return "";
  return `${post.mediaKey}\n${post.caption}`;
}

function submissionGroups(posts: HubPost[]) {
  const groups: HubPost[][] = [];
  const seen = new Map<string, number>();
  for (const post of posts) {
    const key = carouselKey(post);
    if (!key) {
      groups.push([post]);
      continue;
    }
    const index = seen.get(key);
    if (index == null) {
      seen.set(key, groups.length);
      groups.push([post]);
    } else {
      groups[index].push(post);
    }
  }
  return groups;
}

function groupLead(group: HubPost[]) {
  return [...group].sort((left, right) => stageRank(stageOf(left)) - stageRank(stageOf(right)))[0];
}

function slideTotal(group: HubPost[]) {
  return Math.max(...group.map((post) => Math.max(post.slides.length, post.hasFile ? 1 : 0)));
}

function asOnePost(group: HubPost[]): HubPost {
  return groupLead(group);
}

function statusMark(post: HubPost) {
  const stage = stageOf(post);
  if (post.liveFixNote && post.publication === "tracking_active") return { label: "Live but changes requested", bg: "#FBE3DF", fg: "#9B2C1F" };
  if (post.liveFixNote && post.publication === "verification_pending") return { label: "Checking the update", bg: "#FBEFD6", fg: "#7A4E00" };
  if (post.liveFixNote) return { label: "Paste the updated link", bg: "#FBE3DF", fg: "#9B2C1F" };
  if (stage === "live") return { label: "Verified", bg: "#DDF0E4", fg: "#1D6340" };
  if (post.publication === "verification_failed") return { label: "Needs a fix", bg: "#FBE3DF", fg: "#9B2C1F" };
  if (post.status === "revision_requested") return { label: "Changes requested", bg: "#FBE3DF", fg: "#9B2C1F" };
  if (post.publication === "verification_pending") return { label: "Checking the link", bg: "#FBEFD6", fg: "#7A4E00" };
  if (post.status === "approved" && (post.publication === "awaiting_publication" || post.publication == null)) return { label: "Ready to publish", bg: "#33130F", fg: "#FFFFFF" };
  if (post.status === "submitted") return { label: "In review", bg: "#FBEFD6", fg: "#7A4E00" };
  if (post.status === "draft") return { label: "Draft", bg: "#EFEAE9", fg: "#4A3A37" };
  if (post.status === "withdrawn") return { label: "Withdrawn", bg: "#EFEAE9", fg: "#4A3A37" };
  return { label: "Not approved", bg: "#EFEAE9", fg: "#4A3A37" };
}

function actionCopy(post: HubPost) {
  if (post.liveFixNote && post.publication !== "verification_pending") return { hint: "Update the live post, then paste the link", cta: "Paste the link", color: "#9B2C1F" };
  if (post.status === "revision_requested") return { hint: "Changes requested · see the note", cta: "Edit and resubmit", color: "#9B2C1F" };
  if (post.publication === "verification_failed") {
    const headline = post.headline.toLowerCase();
    const hint = headline.includes("#ad")
      ? "Link check failed · the caption needs #ad"
      : headline.includes("tracking link")
        ? "Link check failed · tracking link missing"
        : headline.includes("sponsorship")
          ? "Link check failed · sponsorship line missing"
          : "Link check failed · see what to fix";
    return { hint, cta: "Fix and check again", color: "#9B2C1F" };
  }
  return { hint: "Ready to publish · publish it, then add the link", cta: publishGuide(post.format).cta, color: "#4A3A37" };
}

function isRedirect(error: unknown) {
  return typeof error === "object" && error !== null && "digest" in error && String((error as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT");
}

function stepIndex(post: HubPost) {
  const stage = stageOf(post);
  if (stage === "live") return 3;
  if (post.status === "revision_requested" || post.status === "draft") return 0;
  if (stage === "review") return 1;
  return 2;
}

function fileLabel(post: HubPost) {
  if (!post.hasFile) return "No file yet";
  if (post.format === "tiktok") return "TikTok video";
  if (post.format === "instagram_reel") return "Instagram reel";
  if (post.format === "instagram_post") return post.slides.length > 1 ? "Carousel" : post.media === "video" ? "Instagram video" : "Instagram photo";
  if (post.format) return formatTitle(post.format);
  return post.media === "video" ? "Approved video" : "Approved photo";
}

function fileIssue(file: File) {
  return postUploadIssue(file);
}

function blankCard(partial?: Partial<Card>): Card {
  return { key: `card-${Math.random().toString(36).slice(2, 10)}`, id: "", caption: "", slides: [], format: null, ...partial };
}

function isCarousel(card: Card) {
  return card.slides.length >= 2;
}

function joinedCaption(card: Card) {
  const parts = (isCarousel(card) ? card.slides.map((slide) => slide.caption) : [card.caption]).map((text) => text.trim()).filter(Boolean);
  return parts.join("\n\n");
}

function makeSlide(file: File): Slide {
  return {
    key: `slide-${Math.random().toString(36).slice(2, 10)}`,
    file,
    fileName: file.name,
    fileIssue: fileIssue(file),
    caption: "",
    previewUrl: URL.createObjectURL(file),
    storedIndex: null,
  };
}

function releaseSlides(slides: Slide[]) {
  for (const slide of slides) {
    if (slide.previewUrl) URL.revokeObjectURL(slide.previewUrl);
  }
}

function applySlides(card: Card, slides: Slide[]): Card {
  const wasCarousel = isCarousel(card);
  const carousel = slides.length >= 2;
  if (!wasCarousel && carousel) {
    const next = slides.map((slide, index) => (index === 0 && !slide.caption.trim() ? { ...slide, caption: card.caption } : slide));
    return { ...card, slides: next, caption: "" };
  }
  if (wasCarousel && !carousel) {
    const caption = card.slides.map((slide) => slide.caption.trim()).filter(Boolean).join("\n\n");
    return { ...card, slides: slides.map((slide) => ({ ...slide, caption: "" })), caption };
  }
  return { ...card, slides };
}

function includesLabel(text: string, disclosureLine: string, trackingUrl: string, code: string, format: PostFormat | null = null) {
  const parts: string[] = [];
  if (facebookFormat(format) ? captionHasFacebookChoice(text) : hasBrandTag(text)) parts.push(facebookFormat(format) ? "the Leader Health page" : "@myleaderhealth");
  if (captionHasAd(text)) parts.push("#ad");
  if (hasDisclosure(text, disclosureLine)) parts.push("the sponsorship line");
  if (hasTracking(text, trackingUrl, code)) parts.push("your tracking link");
  if (parts.length === 0) return "";
  if (parts.length === 1) return `Includes ${parts[0]}.`;
  return `Includes ${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}.`;
}

function slideIsVideo(slide: Slide) {
  if (slide.file?.type.startsWith("video/")) return true;
  return /\.(mp4|m4v|webm|mov)$/i.test(slide.fileName) || /video/i.test(slide.fileName);
}

function cardProblem(card: Card, kind: string | null = null) {
  if (!card.format) return "needs a type";
  const issue = card.slides.find((slide) => slide.fileIssue)?.fileIssue ?? "";
  if (issue) return issue;
  if (singleMediaFormat(card.format) && card.slides.length > 1) return "needs to be one photo or video";
  if (card.format !== "instagram_post" && card.slides.length > 1) return "needs to be one video";
  if (kind === "Image post" && card.slides.length > 1) return "needs to be one photo";
  const joined = joinedCaption(card);
  if (joined.length > CAPTION_LIMIT) return "These captions together need to stay under 2,200 characters.";
  const missing: string[] = [];
  if (!captionHasRequiredTag(joined, card.format)) missing.push(facebookFormat(card.format) ? "the Leader Health tag or its page link" : "@myleaderhealth");
  if (!captionHasAd(joined)) missing.push("#ad");
  if (card.slides.length === 0) missing.push(kind === "Carousel" ? "at least two photos or videos" : kind === "Image post" ? "a photo" : card.format === "instagram_post" ? "at least one photo or video" : singleMediaFormat(card.format) ? "a photo or video" : "a video");
  else if (kind === "Carousel" && card.slides.length < 2) missing.push("at least two photos or videos");
  return missing.length ? `needs ${joinList(missing)}` : "";
}

function cardReady(card: Card, kind: string | null = null) {
  return cardProblem(card, kind) === "";
}

function joinList(parts: string[]) {
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = value;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

function looksLikePublishedLink(format: PostFormat | null, value: string) {
  return Boolean(liveLinkFor(format, value));
}

function kindTitle(platform: string, type: string) {
  return postKindTitle(platform, type);
}

function kindDetail(platform: string, type: string) {
  if (type === "Carousel") return "Several photos or videos posted together. The first one is the cover.";
  if (type === "Image post") return `One photo you’ll post on ${platform}.`;
  if (type === "Story") return `One photo or video you’ll share to your ${platform} story.`;
  if (platform === "Facebook" && type === "Post") return "One photo or video you’ll post on Facebook.";
  return `One video you’ll post on ${platform}.`;
}

function firstOpenKindSlot(posting: PostingAgreement, platform: string, type: string, open: readonly number[]) {
  let number = 0;
  for (const item of posting.mix) {
    for (let index = 0; index < item.count; index += 1) {
      number += 1;
      if (item.platform === platform && item.type === type && open.includes(number)) return number;
    }
  }
  return null;
}

function agreementKinds(posting: PostingAgreement | null, sent: HubPost[], period: string) {
  return agreementKindRows(posting, sent, period).filter((kind) => kind.left > 0);
}

function agreementKindRows(posting: PostingAgreement | null, sent: HubPost[], period: string) {
  if (!posting) return [];
  const uses = sent.map((post) => ({
    id: post.id,
    agreementId: post.agreementId,
    contentStatus: post.status,
    offerId: post.offerId,
    publishedAt: null,
    submittedAt: null,
    postingMonth: post.postingMonth,
    format: post.format,
    fileCount: post.slides.length || (post.hasFile ? 1 : 0),
    agreementPlatform: post.agreementPlatform,
    agreementPostType: post.agreementPostType,
  }));
  return posting.mix.flatMap((item) => {
    const format = agreementKindFormat(item.platform, item.type);
    if (!format) return [];
    const left = Math.max(0, item.count - kindUsedCount(uses, posting.id, period, item.platform, item.type));
    return [{ platform: item.platform, type: item.type, count: item.count, left, title: kindTitle(item.platform, item.type), detail: kindDetail(item.platform, item.type) }];
  });
}

const FORMAT_CHOICES: { id: PostFormat; title: string; detail: string }[] = [
  { id: "tiktok", title: "TikTok", detail: "One video you’ll post on TikTok." },
  { id: "instagram_post", title: "Instagram post or carousel", detail: "One photo or video, or several together in a carousel." },
  { id: "instagram_reel", title: "Instagram reel", detail: "One video you’ll post as a reel." },
];

function publishGuide(format: PostFormat | null) {
  if (format === "instagram_story" || format === "facebook_story") {
    const platform = format === "instagram_story" ? "Instagram" : "Facebook";
    return {
      step: `Share the story on ${platform}`,
      href: format === "instagram_story" ? "https://www.instagram.com/" : "https://www.facebook.com/",
      open: `Open ${platform}`,
      label: `Paste your ${platform} story link`,
      hint: "Open your story, tap ···, then Copy link. Stories disappear after 24 hours, so add the link the day you share it.",
      placeholder: format === "instagram_story" ? "instagram.com/stories/you/…" : "facebook.com/stories/…",
      error: format === "instagram_story"
        ? "That doesn’t look like an Instagram story link. It should look like instagram.com/stories/you/…"
        : "That doesn’t look like a Facebook story link. It should look like facebook.com/stories/…",
      hold: `Don’t share it on ${platform} yet.`,
      pending: `An admin confirms the ${platform} story. This stays here until that check is done.`,
      cta: "Add story link",
    };
  }
  if (format === "tiktok") {
    return {
      step: "Publish it on TikTok",
      href: "https://www.tiktok.com/upload",
      open: "Open TikTok",
      label: "Paste your TikTok link",
      hint: "Open the video, tap Share, then Copy link.",
      placeholder: "vm.tiktok.com/… or tiktok.com/@you/video/…",
      error: "That doesn’t look like a TikTok link. It should look like tiktok.com/@you/video/… or vm.tiktok.com/…",
      hold: "Don’t post it on TikTok yet.",
      pending: "An admin confirms the TikTok link. This stays here until that check is done.",
      cta: "Add TikTok link",
    };
  }
  if (format === "facebook_post" || format === "facebook_reel" || format === "facebook_video") {
    const kind = format === "facebook_reel" ? "reel" : format === "facebook_video" ? "video" : "post";
    return {
      step: "Publish it on Facebook",
      href: "https://www.facebook.com/",
      open: "Open Facebook",
      label: `Paste your Facebook ${kind} link`,
      hint: "Open the post, then copy its link.",
      placeholder: "facebook.com/…, m.facebook.com/…, or fb.watch/…",
      error: "That doesn’t look like a Facebook post, reel, or video link.",
      hold: "Don’t post it on Facebook yet.",
      pending: "An admin confirms the Facebook link. This stays here until that check is done.",
      cta: "Add Facebook link",
    };
  }
  if (format === "youtube_post") {
    return {
      step: "Publish the community post on YouTube",
      href: "https://studio.youtube.com/",
      open: "Open YouTube",
      label: "Paste your YouTube community post link",
      hint: "Open the community post, tap Share, then Copy link.",
      placeholder: "youtube.com/post/…",
      error: "That doesn’t look like a YouTube community post link. It should look like youtube.com/post/…",
      hold: "Don’t post it on YouTube yet.",
      pending: "An admin confirms the YouTube link. This stays here until that check is done.",
      cta: "Add YouTube community post link",
    };
  }
  if (format === "youtube_short" || format === "youtube_video") {
    const short = format === "youtube_short";
    return {
      step: short ? "Publish the Short on YouTube" : "Publish it on YouTube",
      href: "https://studio.youtube.com/",
      open: "Open YouTube",
      label: short ? "Paste your YouTube Short link" : "Paste your YouTube link",
      hint: short ? "Open the Short, tap Share, then Copy link." : "Open the video, tap Share, then Copy link.",
      placeholder: short ? "youtube.com/shorts/…" : "youtube.com/watch?v=… or youtu.be/…",
      error: short ? "That doesn’t look like a YouTube Short link. It should look like youtube.com/shorts/…" : "That doesn’t look like a YouTube link. It should look like youtube.com/watch?v=… or youtu.be/…",
      hold: "Don’t post it on YouTube yet.",
      pending: "An admin confirms the YouTube link. This stays here until that check is done.",
      cta: short ? "Add YouTube Short link" : "Add YouTube link",
    };
  }
  if (format === "snapchat_spotlight" || format === "snapchat_story") {
    const story = format === "snapchat_story";
    return {
      step: story ? "Share the story on Snapchat" : "Publish the Spotlight on Snapchat",
      href: "https://www.snapchat.com/",
      open: "Open Snapchat",
      label: story ? "Paste your Snapchat story link" : "Paste your Spotlight link",
      hint: story ? "Open the story, tap Share, then Copy link. Stories disappear after 24 hours, so add the link the day you share it." : "Open the Spotlight, tap Share, then Copy link.",
      placeholder: story ? "snapchat.com/@you, snapchat.com/t/…, or t.snapchat.com/…" : "snapchat.com/spotlight/…, snapchat.com/@you/spotlight/…, or t.snapchat.com/…",
      error: story ? "That doesn’t look like a Snapchat story link." : "That doesn’t look like a Snapchat Spotlight link. It should look like snapchat.com/spotlight/… or snapchat.com/@you/spotlight/…",
      hold: "Don’t share it on Snapchat yet.",
      pending: "An admin confirms the Snapchat link. This stays here until that check is done.",
      cta: story ? "Add story link" : "Add Spotlight link",
    };
  }
  if (format === "instagram_reel") {
    return {
      step: "Publish the reel on Instagram",
      href: "https://www.instagram.com/",
      open: "Open Instagram",
      label: "Paste your reel link",
      hint: "Open the reel, tap ···, then Copy link.",
      placeholder: "instagram.com/reel/… or instagram.com/reels/…",
      error: "That doesn’t look like an Instagram reel link. It should look like instagram.com/reel/…",
      hold: "Don’t post it on Instagram yet.",
      pending: "This stays here until the caption on Instagram tags @myleaderhealth.",
      cta: "Add reel link",
    };
  }
  return {
    step: "Publish it on Instagram",
    href: "https://www.instagram.com/",
    open: "Open Instagram",
    label: "Paste your post link",
    hint: "On Instagram, tap ··· on your post, then Copy link.",
    placeholder: format === "instagram_post" ? "instagram.com/p/…" : "instagram.com/p/… or instagram.com/reel/…",
    error: format === "instagram_post"
      ? "That doesn’t look like an Instagram post link. It should look like instagram.com/p/…"
      : "That doesn’t look like an Instagram post link. It should look like instagram.com/p/… or instagram.com/reel/…",
    hold: "Don’t post it on Instagram yet.",
    pending: "This stays here until the caption on Instagram tags @myleaderhealth.",
    cta: "Add Instagram link",
  };
}

function submissionLabel(post: HubPost, slides: number) {
  return postTypeLabel({
    agreementPlatform: post.agreementPlatform,
    agreementPostType: post.agreementPostType,
    format: post.format,
    fileCount: slides,
  });
}

function submissionPlace(post: HubPost, slots: AgreementBoardSlot[] | undefined, matchIds: string[]) {
  const slotNumber = slots?.find((slot) => matchIds.includes(slot.id))?.number ?? null;
  return postPlaceLabel(post, slotNumber, post.source);
}

function monthWord(period: string) {
  const [year, month] = period.split("-").map(Number);
  if (!year || !month) return "";
  return new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, 1)));
}

function externalHref(value: string) {
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

function PlusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </svg>
  );
}

function Chevron({ direction }: { direction: "left" | "right" }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={direction === "left" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
    </svg>
  );
}

function CheckMark() {
  return (
    <span className="grid size-[22px] shrink-0 place-items-center rounded-full bg-[#DDF0E4] text-[#1D6340]">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 12l5 5L20 7" />
      </svg>
    </span>
  );
}

function EmptyMark() {
  return <span className="size-[22px] shrink-0 rounded-full border-2 border-dashed border-[#B9A8A5]" />;
}

function RequestLog({ requests }: { requests: { note: string; when: string }[] }) {
  if (!requests.length) return null;
  const rows = [...requests].reverse();
  return (
    <ol className="flex flex-col gap-2">
      {rows.map((entry, index) => (
        <li key={`${entry.when}-${index}`} className="rounded-xl border border-[#E8DEDC] bg-white px-3.5 py-3">
          <p className="text-xs font-medium text-brown">{index === 0 ? "Latest request" : "Earlier request"}{entry.when ? ` · ${entry.when}` : ""}</p>
          <p className="mt-1 whitespace-pre-line text-sm leading-normal text-[#4A3A37]">{entry.note}</p>
        </li>
      ))}
    </ol>
  );
}

function BackButton({ onClick, href, label = "All posts" }: { onClick?: () => void; href?: string; label?: string }) {
  const className = "inline-flex h-8 items-center gap-1.5 self-start text-[13px] text-ink";
  const content = (
    <>
      <Chevron direction="left" />
      {label}
    </>
  );
  if (href) return <Link href={href} className={className}>{content}</Link>;
  return (
    <button type="button" onClick={onClick} className={className}>
      {content}
    </button>
  );
}

function Progress({ current, live }: { current: number; live?: boolean }) {
  return (
    <ol aria-label="Post progress" className="grid grid-cols-4 gap-2">
      {STEPS.map((label, index) => {
        const active = index === current;
        const filled = index <= current;
        return (
          <li key={label} className="flex flex-col gap-2">
            <div className={`h-1 rounded-full transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${filled ? (active && live ? "bg-[#1D6340]" : "bg-ink") : "bg-[#E8DEDC]"}`} />
            <span className={`text-[13px] ${active ? "font-semibold text-ink" : "text-brown"}`}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Thumb({ post }: { post: HubPost }) {
  const slide = post.slides[0];
  const src = slide?.href || (post.hasFile ? post.fileHref : "");
  const media = slide?.media ?? post.media;
  if (!src) return <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#F7F3F2] text-[10px] text-brown">File</span>;
  return (
    <MediaExpand src={src} media={media} label={post.title || "Post"}>
      <MediaPreview src={src} media={media} className="size-11 shrink-0 rounded-xl object-cover" />
    </MediaExpand>
  );
}

function CopyControl({ value, label, copiedLabel = "Copied" }: { value: string; label: string; copiedLabel?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={quietButtonClass}
      onClick={async () => {
        if (!(await copyText(value))) return;
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? copiedLabel : label}
    </button>
  );
}

export function PostsHub({
  posts,
  trackingUrl,
  disclosureLine,
  affiliateCode,
  email,
  notice,
  noticeTone,
  agreedFeeCents,
  campaigns,
  focusPostId,
  startCompose = false,
  startCampaign = "",
  startSlot = 0,
  campaignBriefs = [],
  returnTo = "",
  posting = null,
  agreementsUnavailable = false,
  agreementPosts = null,
  connectedNetworks = [],
}: {
  posts: HubPost[];
  trackingUrl: string;
  disclosureLine: string;
  affiliateCode: string;
  email: string;
  notice: string;
  noticeTone: "ok" | "warn";
  agreedFeeCents: number | null;
  campaigns: string[];
  focusPostId: string;
  startCompose?: boolean;
  startCampaign?: string;
  startSlot?: number;
  campaignBriefs?: CampaignComposeBrief[];
  returnTo?: string;
  posting?: PostingAgreement | null;
  agreementsUnavailable?: boolean;
  agreementPosts?: { id: string; monthName: string; period: string; noMonth: boolean; slots: AgreementBoardSlot[]; months?: { period: string; monthName: string; slots: AgreementBoardSlot[] }[] } | null;
  connectedNetworks?: string[];
}) {
  const boardMonths = agreementPosts?.months ?? [];
  const [boardPeriod, setBoardPeriod] = useState(agreementPosts?.period ?? "");
  const board = agreementPosts
    ? { ...agreementPosts, ...(boardMonths.find((month) => month.period === boardPeriod) ?? {}) }
    : null;
  const allBoardSlots = boardMonths.length ? boardMonths.flatMap((month) => month.slots) : agreementPosts?.slots;
  const router = useRouter();
  const motionEase = useSoftMotion();
  const [filter, setFilter] = useState<Filter>("all");
  const [screen, setScreen] = useState<"hub" | "compose" | "detail">(startCompose ? "compose" : focusPostId ? "detail" : "hub");
  const [selectedId, setSelectedId] = useState<string | null>(focusPostId || null);
  const openingName = campaigns.includes(startCampaign) ? startCampaign : "";
  const openingBrief = openingName ? campaignBriefs.find((item) => sameCampaignName(item.name, openingName)) ?? null : null;
  const openingNumbers = openingBrief ? openCampaignNumbers(openingBrief.postsRequired, posts, openingName) : [];
  const openingSlot = openingBrief && openingNumbers.includes(startSlot) ? openingBrief.slots[startSlot - 1] ?? null : null;
  const [cards, setCards] = useState<Card[]>([blankCard(openingSlot ? { format: openingSlot.format } : undefined)]);
  const [composeCampaign, setComposeCampaign] = useState(openingName);
  const [composePlace, setComposePlace] = useState<"" | "agreement" | "campaign">(openingName ? "campaign" : startSlot > 0 || campaignBriefs.length === 0 ? "agreement" : "");
  const [composeMonth, setComposeMonth] = useState(() => openPostingMonth(posting?.months ?? [], new Date().toISOString().slice(0, 10)));
  const [requirement, setRequirement] = useState<number | null>(openingSlot ? startSlot : null);
  const [postKind, setPostKind] = useState<{ platform: string; type: string } | null>(openingSlot ? { platform: openingSlot.platform, type: openingSlot.type } : null);
  const [entered, setEntered] = useState(startSlot > 0);
  const [direct, setDirect] = useState(startSlot > 0);
  const [campaignPicked, setCampaignPicked] = useState(campaigns.includes(startCampaign) || campaignBriefs.length <= 1);
  const groups = submissionGroups(posts);
  const selected = (() => {
    const group = groups.find((item) => item.some((post) => post.id === selectedId));
    return group ? asOnePost(group) : null;
  })();
  const actionPosts = groups.filter((group) => stageOf(groupLead(group)) === "action").map(asOnePost);

  function openNumbers(period: string) {
    const boardMonth = agreementPosts && !agreementPosts.noMonth
      ? boardMonths.find((item) => item.period === period) ?? (period === agreementPosts.period ? agreementPosts : null)
      : null;
    if (boardMonth) return boardMonth.slots.filter((slot) => slot.id.startsWith("empty-")).map((slot) => slot.number);
    const month = posting?.months.find((item) => item.period === period);
    if (!month || month.limit == null) return [];
    return Array.from({ length: Math.max(0, month.limit - month.used) }, (_, index) => month.used + 1 + index);
  }

  const briefFor = (name: string) => campaignBriefs.find((item) => sameCampaignName(item.name, name)) ?? null;

  if (screen === "compose" && entered && composePlace && requirement == null) {
    const brief = composePlace === "campaign" ? briefFor(composeCampaign) : null;
    const open = brief ? openCampaignNumbers(brief.postsRequired, posts, composeCampaign) : openNumbers(composeMonth);
    const pick = brief && open.includes(startSlot) ? startSlot : open[0];
    if (pick) {
      setRequirement(pick);
      const slot = brief?.slots[pick - 1];
      if (slot) {
        setPostKind({ platform: slot.platform, type: slot.type });
        setCards((current) => current.map((card, index) => (index === 0 && !card.format ? { ...card, format: slot.format } : card)));
      }
    }
  }

  function openCompose(seed?: HubPost, campaign = seed?.campaign ?? "", slotNumber?: number, kind?: { platform: string; type: string }) {
    const months = posting?.months ?? [];
    const today = new Date().toISOString().slice(0, 10);
    const replacement = seed?.status === "rejected" && months.some((month) => month.period === seed.postingMonth) ? seed.postingMonth : "";
    const period = replacement || (slotNumber && board?.period) || openPostingMonth(months, today);
    const open = openNumbers(period);
    setComposeMonth(period);
    const kept = seed?.agreementSlot && seed.agreementSlot >= 1 ? seed.agreementSlot : null;
    setRequirement(slotNumber && open.includes(slotNumber) ? slotNumber : kept && (open.includes(kept) || seed?.status === "revision_requested" || seed?.status === "draft") ? kept : open[0] ?? null);
    const keptKind = seed?.agreementPlatform && seed.agreementPostType ? { platform: seed.agreementPlatform, type: seed.agreementPostType } : kind ?? null;
    setPostKind(keptKind);
    const named = campaigns.includes(campaign) ? campaign : "";
    const locked = Boolean(slotNumber) || Boolean(seed);
    setComposeCampaign(named);
    setComposePlace(named ? "campaign" : slotNumber || seed || campaignBriefs.length === 0 ? "agreement" : "");
    setEntered(locked);
    setDirect(locked);
    setCampaignPicked(Boolean(named) || campaignBriefs.length <= 1);
    if (!locked) setRequirement(null);
    setCards((current) => {
      for (const card of current) releaseSlides(card.slides);
      return [
        blankCard(
          seed
            ? {
                caption: seed.caption,
                id: seed.status === "draft" ? seed.id : "",
                format: keptKind ? agreementKindFormat(keptKind.platform, keptKind.type) : posting?.mix.length ? null : seed.format ?? (seed.media === "photo" || seed.slides.length > 1 ? "instagram_post" : null),
                slides:
                  seed.status === "draft" && seed.hasFile
                    ? [
                        {
                          key: `slide-${Math.random().toString(36).slice(2, 10)}`,
                          file: null,
                          fileName: fileLabel(seed),
                          fileIssue: "",
                          caption: "",
                          previewUrl: "",
                          storedIndex: 0,
                        },
                      ]
                    : [],
              }
            : kind
              ? { format: agreementKindFormat(kind.platform, kind.type) }
              : undefined,
        ),
      ];
    });
    setScreen("compose");
  }

  function resetComposeCards() {
    setPostKind(null);
    setCards((current) => {
      for (const card of current) releaseSlides(card.slides);
      return [blankCard()];
    });
  }

  function choosePlace(next: "agreement" | "campaign") {
    if (next === composePlace && !entered) return;
    resetComposeCards();
    setEntered(false);
    setDirect(false);
    setRequirement(null);
    if (next === "agreement") {
      setComposeCampaign("");
      setComposePlace("agreement");
      return;
    }
    const only = campaignBriefs.length === 1 ? campaignBriefs[0]?.name ?? "" : "";
    setComposeCampaign(only);
    setCampaignPicked(Boolean(only));
    setComposePlace("campaign");
  }

  function chooseCampaign(name: string) {
    if (sameCampaignName(name, composeCampaign) && composePlace === "campaign" && campaignPicked && !entered) return;
    resetComposeCards();
    setComposeCampaign(name);
    setComposePlace("campaign");
    setCampaignPicked(true);
    setEntered(false);
    setRequirement(null);
  }

  function enterPost(period: string, number: number, kind?: { platform: string; type: string }) {
    if (period) setComposeMonth(period);
    setRequirement(number);
    const campaignSlot = composePlace === "campaign" ? briefFor(composeCampaign)?.slots[number - 1] : null;
    const kindFormat = kind ? agreementKindFormat(kind.platform, kind.type) : null;
    const slot = campaignSlot ?? (kind && kindFormat ? { ...kind, format: kindFormat } : null);
    if (slot) {
      setPostKind({ platform: slot.platform, type: slot.type });
      setCards((current) => current.map((card, index) => (index === 0 ? { ...card, format: card.format ?? slot.format } : card)));
    }
    setEntered(true);
  }

  function leavePost() {
    resetComposeCards();
    setEntered(false);
    setRequirement(null);
  }

  function showCampaigns() {
    resetComposeCards();
    setEntered(false);
    setRequirement(null);
    setCampaignPicked(false);
    setComposeCampaign("");
  }

  function clearPlace() {
    resetComposeCards();
    setEntered(false);
    setRequirement(null);
    setComposePlace("");
    setComposeCampaign("");
    setCampaignPicked(campaignBriefs.length <= 1);
  }

  function openDetail(id: string) {
    setSelectedId(id);
    setScreen("detail");
  }

  function openAgreementSlot(slot: AgreementBoardSlot) {
    if (slot.id.startsWith("empty-") || slot.href.includes("compose=1")) openCompose(undefined, "", slot.number, slot.platform && slot.type ? { platform: slot.platform, type: slot.type } : undefined);
    else openDetail(slot.id);
  }

  const screenKey = screen === "detail" ? `detail-${selectedId}` : screen;

  return (
    <AnimatePresence mode="wait" initial={false}>
      {screen === "hub" || (screen === "detail" && !selected) ? (
        <motion.div key="hub" initial={motionEase.reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={motionEase.fade} className="flex flex-col gap-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 flex-1 basis-80 flex-col gap-1.5">
              <h2 className="text-[28px] font-medium tracking-tight">Posts</h2>
              <p className="text-sm leading-normal text-brown">
                {posting && mixSentence(posting.mix) ? `Each month: ${mixSentence(posting.mix)}. ` : ""}
                Publish a post after it’s approved, then add the link.
              </p>
            </div>
            <div className="flex flex-wrap items-end justify-end gap-3">
              <button type="button" onClick={() => openCompose()} className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-white transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-brown focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-reduce:transition-none">
                <PlusIcon />
                New post
              </button>
            </div>
          </div>

          {notice ? <TimedNotice message={notice} tone={noticeTone === "warn" ? "warn" : "ok"} query="notice" /> : null}

          {board ? (
            <AgreementMonthPosts
              id={board.id}
              monthName={board.monthName}
              noMonth={board.noMonth}
              slots={board.slots}
              guidelines=""
              pdfHref={null}
              showFooter={false}
              embedded
              onSlot={openAgreementSlot}
              months={boardMonths.map((month) => ({ period: month.period, monthName: month.monthName }))}
              period={board.period}
              onMonth={setBoardPeriod}
            />
          ) : null}

          {actionPosts.length > 0 ? (
            <section className="flex flex-col gap-2.5">
              <h3 className="text-base font-semibold">Needs your action</h3>
              {actionPosts.map((post) => {
                const action = actionCopy(post);
                const mark = statusMark(post);
                const slides = post.slides.length;
                return (
                  <div key={post.id} className="border-t border-[#F0E8E6]">
                    <div className="group flex flex-wrap items-center gap-3.5 rounded-2xl px-3 py-3.5 transition-colors duration-200 hover:bg-[#EFEAE9] motion-reduce:transition-none">
                      <Thumb post={post} />
                      <div className="flex min-w-[200px] flex-1 flex-col gap-0.5">
                        <p className="truncate text-base font-semibold">{post.title}</p>
                        <p className="text-sm text-[#4A3A37]">{submissionLabel(post, slides) ? `${submissionLabel(post, slides)} · ${action.hint}` : action.hint}</p>
                      </div>
                      <span className="rounded-full px-3 py-1 text-[13px] font-semibold whitespace-nowrap" style={{ background: mark.bg, color: mark.fg }}>{mark.label}</span>
                      <button type="button" onClick={() => openDetail(post.id)} className="inline-flex h-[42px] items-center rounded-full bg-ink px-[18px] text-sm font-medium text-white transition-colors duration-200 hover:bg-brown motion-reduce:transition-none">
                        {action.cta}
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          ) : null}

          <section className="flex flex-col gap-3.5">
            <h3 className="text-base font-semibold">All submissions</h3>
            <SlidingTabs
              variant="track"
              label="Filter by status"
              items={FILTERS.map((item) => ({
                id: item.id,
                label: item.label,
                note: String(item.id === "all" ? groups.length : groups.filter((group) => stageOf(groupLead(group)) === item.id).length),
                current: filter === item.id,
                onSelect: () => setFilter(item.id),
              }))}
            />
            <div className="flex flex-col">
              <AnimatePresence initial={false}>
                {groups.filter((group) => filter === "all" || stageOf(groupLead(group)) === filter).map((group) => {
                  const post = asOnePost(group);
                  const mark = statusMark(post);
                  const slides = slideTotal(group);
                  const label = submissionLabel(post, slides);
                  const sent = post.status === "draft" ? "Not sent yet" : post.sent ? `Sent ${post.sent}` : "";
                  const place = submissionPlace(post, allBoardSlots, group.map((item) => item.id));
                  const meta = [place, label, post.postingMonth ? monthWord(post.postingMonth) : "", post.campaign, sent].filter(Boolean).join(" · ");
                  return (
                    <motion.div key={post.batchId || post.id} layout initial={motionEase.reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={motionEase.fade}>
                      <div className="border-t border-[#F0E8E6]">
                        <div className="group rounded-2xl transition-colors duration-200 hover:bg-[#EFEAE9] motion-reduce:transition-none">
                        <div className="flex min-h-11 w-full items-center gap-3.5 px-3 py-3.5 text-left text-ink">
                          <Thumb post={post} />
                          <div
                            className="flex min-w-0 flex-1 cursor-pointer items-center gap-3.5 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                            role="link"
                            tabIndex={0}
                            onClick={() => (post.status === "draft" ? openCompose(post) : openDetail(post.id))}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                if (post.status === "draft") openCompose(post);
                                else openDetail(post.id);
                              }
                            }}
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-base font-semibold underline-offset-2 group-hover:underline">{post.title}</span>
                              <span className="mt-0.5 block text-sm text-[#4A3A37]">{meta}</span>
                              {post.payLabel ? <span className="mt-0.5 block text-sm text-[#4A3A37]">{post.payLabel}{post.payAmount ? ` · ${post.payAmount}` : ""}</span> : null}
                              {post.adRights?.requestStatus === "requested" ? <span className="mt-0.5 block text-sm text-[#7A4E00]">Advertising rights to review</span> : null}
                            </span>
                            <span className="shrink-0 rounded-full px-3 py-1 text-[13px] font-semibold whitespace-nowrap" style={{ background: mark.bg, color: mark.fg }}>{mark.label}</span>
                            <span className="transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none">
                              <Chevron direction="right" />
                            </span>
                          </div>
                        </div>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
              {groups.filter((group) => filter === "all" || stageOf(groupLead(group)) === filter).length === 0 ? (
                <p className="border-t border-[#F0E8E6] px-1 py-7 text-sm text-brown">
                  {filter === "all" && board && !board.noMonth && board.slots.some((slot) => slot.id.startsWith("empty-"))
                    ? `Nothing sent yet. Create the ${board.monthName} posts above and send each one for approval.`
                    : "Nothing here yet."}
                </p>
              ) : null}
            </div>
          </section>
        </motion.div>
      ) : screen === "compose" ? (
        <motion.div key={screenKey} initial={motionEase.reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={motionEase.fade}>
          <Composer
            cards={cards}
            setCards={setCards}
            trackingUrl={trackingUrl}
            disclosureLine={disclosureLine}
            affiliateCode={affiliateCode}
            agreedFeeCents={agreedFeeCents}
            campaign={composeCampaign}
            initialMonth={composeMonth}
            posting={posting}
            agreementsUnavailable={agreementsUnavailable}
            requirement={requirement}
            openNumbers={openNumbers}
            monthName={boardMonths.find((month) => month.period === composeMonth)?.monthName ?? (agreementPosts?.period === composeMonth ? agreementPosts.monthName : "")}
            postKind={postKind}
            onPostKind={setPostKind}
            posts={posts}
            connectedNetworks={connectedNetworks}
            returnTo={returnTo}
            place={composePlace}
            campaignBriefs={campaignBriefs}
            onPlace={choosePlace}
            onCampaign={chooseCampaign}
            campaignBrief={composePlace === "campaign" ? briefFor(composeCampaign) : null}
            entered={entered}
            direct={direct}
            campaignPicked={campaignPicked}
            onEnter={enterPost}
            onLeave={leavePost}
            onShowCampaigns={showCampaigns}
            onClearPlace={clearPlace}
            onBack={() => (returnTo === "campaigns" ? router.push("/affiliates/campaigns") : startCompose ? router.push("/affiliates/posts") : setScreen("hub"))}
          />
        </motion.div>
      ) : selected ? (
        <motion.div key={screenKey} initial={motionEase.reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={motionEase.fade}>
          <PostDetail
            key={selected.id}
            post={selected}
            email={email}
            trackingUrl={trackingUrl}
            disclosureLine={disclosureLine}
            affiliateCode={affiliateCode}
            onBack={() => setScreen("hub")}
            returnTo={returnTo}
            onReuse={() => openCompose(selected)}
            campaigns={campaigns}
            posting={posting}
            agreementsUnavailable={agreementsUnavailable}
            slots={allBoardSlots}
            connectedNetworks={connectedNetworks}
            onComposeCampaign={(name) => openCompose(undefined, name)}
          />
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function Composer({
  cards,
  setCards,
  trackingUrl,
  disclosureLine,
  affiliateCode,
  agreedFeeCents,
  campaign,
  returnTo = "",
  place = "",
  campaignBriefs = [],
  onPlace,
  onCampaign,
  campaignBrief = null,
  entered = false,
  direct = false,
  campaignPicked = false,
  onEnter,
  onLeave,
  onShowCampaigns,
  onClearPlace,
  initialMonth,
  posting,
  agreementsUnavailable,
  requirement,
  openNumbers,
  monthName,
  postKind,
  onPostKind,
  posts,
  connectedNetworks,
  onBack,
}: {
  cards: Card[];
  setCards: (cards: Card[]) => void;
  trackingUrl: string;
  disclosureLine: string;
  affiliateCode: string;
  agreedFeeCents: number | null;
  campaign: string;
  returnTo?: string;
  place?: "" | "agreement" | "campaign";
  campaignBriefs?: CampaignComposeBrief[];
  onPlace?: (place: "agreement" | "campaign") => void;
  onCampaign?: (name: string) => void;
  campaignBrief?: CampaignComposeBrief | null;
  entered?: boolean;
  direct?: boolean;
  campaignPicked?: boolean;
  onEnter?: (period: string, number: number, kind?: { platform: string; type: string }) => void;
  onLeave?: () => void;
  onShowCampaigns?: () => void;
  onClearPlace?: () => void;
  initialMonth: string;
  posting: PostingAgreement | null;
  agreementsUnavailable: boolean;
  requirement: number | null;
  openNumbers: (period: string) => number[];
  monthName: string;
  postKind: { platform: string; type: string } | null;
  onPostKind: (value: { platform: string; type: string } | null) => void;
  posts: HubPost[];
  connectedNetworks: readonly string[];
  onBack: () => void;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [postingMonth, setPostingMonth] = useState(() => {
    const months = posting?.months ?? [];
    return months.some((month) => month.period === initialMonth) ? initialMonth : openPostingMonth(months, new Date().toISOString().slice(0, 10));
  });
  const [proposedOn, setProposedOn] = useState("");
  const placeKey = `${place}:${campaign}:${initialMonth}:${requirement ?? ""}`;
  const [dateKey, setDateKey] = useState(placeKey);
  if (dateKey !== placeKey) {
    setDateKey(placeKey);
    setProposedOn("");
    if (initialMonth) setPostingMonth(initialMonth);
  }
  const [limitNote, setLimitNote] = useState("");
  const campaignMode = place === "campaign" && Boolean(campaignBrief);
  const monthSlot = posting?.months.find((month) => month.period === postingMonth) ?? null;
  const monthRoom = monthSlot == null || monthSlot.limit == null ? POST_BATCH_LIMIT : Math.max(0, monthSlot.limit - monthSlot.used);
  const monthBlocked = campaignMode ? false : monthSlot != null && monthSlot.limit != null && cards.length > monthRoom;
  const noFullMonth = campaignMode ? false : posting != null && posting.months.length === 0;
  const dateBounds = campaignBrief
    ? { min: campaignBrief.startsOn, max: campaignBrief.endsOn }
    : monthSlot
      ? postingMonthDateBounds(monthSlot.period, posting?.startsOn ?? null, posting?.endsOn ?? null)
      : null;
  const readyCount = cards.filter((card) => cardReady(card, postKind?.type ?? null)).length;
  const blocked = cards
    .map((card, index) => ({ card, index, problem: cardProblem(card, postKind?.type ?? null) }))
    .find((item) => item.problem);
  const hint = noFullMonth
    ? "These dates don't include a full month, so posts can't be sent under this agreement."
    : monthBlocked
    ? monthRoom === 0
      ? `${monthSlot?.label ?? "This month"} already has its ${monthSlot?.limit ?? 0} posts. Choose another month.`
      : `This send is ${cards.length} ${cards.length === 1 ? "post" : "posts"}. ${monthSlot?.label ?? "This month"} can take ${monthRoom} more.`
    : blocked
      ? blocked.problem.startsWith("needs ")
        ? `Post ${requirement && cards.length === 1 ? requirement : blocked.index + 1} ${blocked.problem}.`
        : `Post ${requirement && cards.length === 1 ? requirement : blocked.index + 1}: ${blocked.problem}`
      : agreementsUnavailable
        ? "Your agreement could not be loaded. Try again before sending."
        : !posting
          ? "A signed agreement has to be on your account before you can send a post."
          : agreedFeeCents == null
          ? "A full admin needs to set your rate per 1,000 views before you can send a post."
          : !requirement
            ? campaignMode
              ? "Choose the campaign post you are filling in."
              : "Choose the agreement post you are filling in."
          : (campaignMode ? (campaignBrief?.kinds.length ?? 0) > 0 : (posting?.mix.length ?? 0) > 0) && !postKind
            ? campaignMode
              ? "Choose the type of post this campaign asks for."
              : "Choose the type of post this agreement asks for."
          : !proposedOn
            ? "Choose a proposed publishing date."
            : "";
  const needsKind = campaignMode ? (campaignBrief?.kinds.length ?? 0) > 0 : Boolean(posting?.mix.some((item) => agreementKindFormat(item.platform, item.type)));
  const canSend = cards.length > 0 && !blocked && !monthBlocked && !noFullMonth && !pending && posting != null && agreedFeeCents != null && requirement != null && proposedOn !== "" && (!needsKind || postKind != null);

  function update(key: string, patch: Partial<Card>) {
    setCards(cards.map((card) => (card.key === key ? { ...card, ...patch } : card)));
  }

  function clearFormat(key: string) {
    const card = cards.find((item) => item.key === key);
    if (card) releaseSlides(card.slides);
    setCards(cards.map((item) => (item.key === key ? { ...item, format: null, slides: [] } : item)));
    onPostKind(null);
    setLimitNote("");
  }

  function currentSlotMatches(platform: string, type: string) {
    if (!requirement) return false;
    if (campaignBrief) {
      const slot = campaignBrief.slots[requirement - 1];
      return slot?.platform === platform && slot?.type === type;
    }
    if (!posting) return false;
    let number = 0;
    for (const item of posting.mix) {
      for (let index = 0; index < item.count; index += 1) {
        number += 1;
        if (number === requirement) return item.platform === platform && item.type === type;
      }
    }
    return false;
  }

  function openSlotFor(platform: string, type: string) {
    if (campaignBrief) {
      const open = new Set(openCampaignNumbers(campaignBrief.postsRequired, posts, campaign));
      const index = campaignBrief.slots.findIndex((slot, slotIndex) => slot.platform === platform && slot.type === type && open.has(slotIndex + 1));
      return index >= 0 ? index + 1 : null;
    }
    if (!posting) return null;
    return firstOpenKindSlot(posting, platform, type, openNumbers(postingMonth));
  }

  function chooseKind(key: string, platform: string, type: string, format?: PostFormat | null) {
    const resolved = format ?? agreementKindFormat(platform, type);
    if (!resolved) return;
    if (!currentSlotMatches(platform, type)) {
      const number = openSlotFor(platform, type);
      if (number) onEnter?.(campaignBrief ? "" : postingMonth, number, { platform, type });
    }
    onPostKind({ platform, type });
    chooseFormat(key, resolved);
  }

  function chooseFormat(key: string, format: PostFormat) {
    setCards(cards.map((item) => {
      if (item.key !== key) return item;
      const keep = item.slides.length > 0
        && (format === "instagram_post" || item.slides.length === 1)
        && item.slides.every((slide) => (format === "instagram_post" || singleMediaFormat(format) || slideIsVideo(slide)) && !slide.fileIssue);
      if (!keep) releaseSlides(item.slides);
      return { ...item, format, slides: keep ? item.slides : [] };
    }));
    setLimitNote("");
  }

  function addFiles(key: string, list: File[]) {
    const incoming = list.filter((file) => file.size > 0);
    if (!incoming.length) return;
    const card = cards.find((item) => item.key === key);
    if (!card?.format) return;
    if (card.format !== "instagram_post" || postKind?.type === "Image post") {
      const file = incoming[0];
      const slide = makeSlide(file);
      slide.fileIssue = postKind?.type === "Image post" && slideIsVideo(slide) ? "An image post needs a PNG, JPEG, or WebP photo under 200 MB." : formatUploadIssue(card.format, file);
      releaseSlides(card.slides);
      setCards(cards.map((item) => (item.key === key ? { ...item, slides: [slide] } : item)));
      setLimitNote(incoming.length > 1 ? `${postKind?.type === "Image post" ? "An image post is one photo" : formatTitle(card.format) + (singleMediaFormat(card.format) ? " is one photo or video" : " is one video")}. The first file was kept.` : "");
      return;
    }
    const room = SLIDE_LIMIT - card.slides.length;
    const accepted = incoming.slice(0, Math.max(room, 0));
    if (!accepted.length) {
      setLimitNote("A carousel can hold 20 photos or videos.");
      return;
    }
    const added = accepted.map((file) => {
      const slide = makeSlide(file);
      slide.fileIssue = formatUploadIssue("instagram_post", file);
      return slide;
    });
    setCards(cards.map((item) => (item.key === key ? applySlides(item, [...item.slides, ...added]) : item)));
    setLimitNote(incoming.length > room ? "A carousel can hold 20 photos or videos. The extra files were left out." : "");
  }

  function removeSlide(key: string, slideKey: string) {
    const card = cards.find((item) => item.key === key);
    const removed = card?.slides.find((slide) => slide.key === slideKey);
    if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl);
    setCards(cards.map((item) => (item.key === key ? applySlides(item, item.slides.filter((slide) => slide.key !== slideKey)) : item)));
  }

  function moveSlide(key: string, index: number, direction: -1 | 1) {
    setCards(
      cards.map((card) => {
        if (card.key !== key) return card;
        const target = index + direction;
        if (target < 0 || target >= card.slides.length) return card;
        const slides = card.slides.slice();
        const [item] = slides.splice(index, 1);
        slides.splice(target, 0, item);
        return { ...card, slides };
      }),
    );
  }

  function updateSlide(key: string, slideKey: string, caption: string) {
    setCards(
      cards.map((card) =>
        card.key === key ? { ...card, slides: card.slides.map((slide) => (slide.key === slideKey ? { ...slide, caption } : slide)) } : card,
      ),
    );
  }

  function insertRequirement(key: string, line: string, gap: "\n" | "\n\n") {
    setCards(
      cards.map((card) => {
        if (card.key !== key) return card;
        if (!isCarousel(card)) return { ...card, caption: insertLine(card.caption, line, gap) };
        return {
          ...card,
          slides: card.slides.map((slide, index) => (index === 0 ? { ...slide, caption: insertLine(slide.caption, line, gap) } : slide)),
        };
      }),
    );
  }

  async function send() {
    if (!canSend) return;
    const data = new FormData();
    data.set("count", String(cards.length));
    if (posting) data.set("agreement", posting.id);
    if (!campaignMode && postingMonth) data.set("postingMonth", postingMonth);
    if (campaignMode) data.set("campaignPost", "yes");
    if (requirement) data.set("requirement", String(requirement));
    if (postKind) {
      data.set("agreementPlatform", postKind.platform);
      data.set("agreementPostType", postKind.type);
    }
    if (agreedFeeCents != null) data.set("terms", "yes");
    data.set("proposedPublishOn", proposedOn);
    if (returnTo) data.set("returnTo", returnTo);
    cards.forEach((card, index) => {
      const slideCaptions = isCarousel(card) ? card.slides.map((slide) => slide.caption) : [card.caption];
      data.set(`caption${index}`, joinedCaption(card));
      data.set(`id${index}`, card.id);
      data.set(`format${index}`, card.format ?? "");
      data.set("campaign", campaign);
      data.set(`slots${index}`, String(card.slides.length));
      data.set(`slideCount${index}`, String(slideCaptions.length));
      slideCaptions.forEach((caption, slideIndex) => data.set(`slideCaption${index}_${slideIndex}`, caption));
      card.slides.forEach((slide, slideIndex) => {
        if (slide.file && slide.file.size > 0) data.set(`file${index}_${slideIndex}`, slide.file);
        else if (slide.storedIndex != null) data.set(`slot${index}_${slideIndex}`, `existing:${slide.storedIndex}`);
      });
    });
    setPending(true);
    try {
      await submitPostsAction(data);
      router.refresh();
    } catch (error) {
      if (isRedirect(error)) throw error;
      setPending(false);
    }
  }
  const showAnother = false;

  const campaignBack = returnTo === "campaigns";
  const step = !posting
    ? "write"
    : place === ""
      ? "place"
      : place === "campaign" && campaignBriefs.length > 1 && !campaignPicked
        ? "campaigns"
        : !entered
          ? "posts"
          : "write";

  function stepBack() {
    if (step === "write" && !direct && place !== "") {
      onLeave?.();
      return;
    }
    if (step === "posts" && place === "campaign" && campaignBriefs.length > 1) {
      onShowCampaigns?.();
      return;
    }
    if (step === "posts" || step === "campaigns") {
      onClearPlace?.();
      return;
    }
    onBack();
  }

  if (!posting) {
    return (
      <div className="flex flex-col gap-[22px]">
        <BackButton onClick={onBack} href={campaignBack ? "/affiliates/campaigns" : undefined} label={campaignBack ? "My campaigns" : undefined} />
        <div className="flex flex-col gap-1.5">
          <h2 className="text-[28px] font-medium tracking-tight">New posts</h2>
          <p className="text-sm leading-normal text-brown">Sign an agreement before you can send a post.</p>
        </div>
        <AgreementLine posting={posting} unavailable={agreementsUnavailable} />
      </div>
    );
  }

  if (step !== "write") {
    const agreementRows = (posting.months ?? []).flatMap((month) => openNumbers(month.period).map((number) => ({ month, number })));
    const pickMonths = (posting.months ?? []).filter((month) => openNumbers(month.period).length > 0);
    const pickMonth = pickMonths.find((month) => month.period === postingMonth) ?? pickMonths[0] ?? null;
    const pickNumbers = pickMonth ? openNumbers(pickMonth.period) : [];
    const pickKinds = pickMonth ? agreementKindRows(posting, posts, pickMonth.period) : [];
    const campaignNumbers = campaignBrief ? openCampaignNumbers(campaignBrief.postsRequired, posts, campaign) : [];
    const campaignGroups = campaignBrief ? campaignSlotGroups(campaignBrief, campaignNumbers) : [];
    const openIn = (brief: CampaignComposeBrief) => openCampaignNumbers(brief.postsRequired, posts, brief.name).length;
    return (
      <div className="flex flex-col gap-[22px]">
        <BackButton onClick={stepBack} href={step === "place" && campaignBack ? "/affiliates/campaigns" : undefined} label={step === "place" && campaignBack ? "My campaigns" : "Back"} />
        {step === "place" ? (
          <>
            <div className="flex flex-col gap-1.5">
              <h2 className="text-[28px] font-medium tracking-tight">New post</h2>
              <p className="text-sm leading-normal text-brown">Choose whether this counts toward your agreement or a campaign. That choice opens the posts you can fill in.</p>
            </div>
            {campaignBriefs.length > 0 && onPlace ? (
              <PlaceChoice place={place} posting={posting} briefs={campaignBriefs} campaignOpen={campaignBriefs.reduce((sum, brief) => sum + openIn(brief), 0)} agreementOpen={agreementRows.length} onChoose={onPlace} />
            ) : (
              <button type="button" onClick={() => onPlace?.("agreement")} className={placeClass(false)}>
                <span className="text-[15px] font-semibold">Agreement</span>
                <span className="text-sm leading-normal text-brown">{posting.label || "Your monthly posts"}</span>
              </button>
            )}
          </>
        ) : null}
        {step === "campaigns" ? (
          <>
            <div className="flex flex-col gap-1.5">
              <h2 className="text-[28px] font-medium tracking-tight">Choose a campaign</h2>
              <p className="text-sm leading-normal text-brown">Each campaign opens its own posts.</p>
            </div>
            <div className="grid gap-3">
              {campaignBriefs.map((brief) => {
                const open = openIn(brief);
                const total = Math.max(1, brief.postsRequired);
                return (
                  <button key={brief.name} type="button" disabled={open === 0} onClick={() => onCampaign?.(brief.name)} className={placeClass(false, open === 0)}>
                    <span className="text-[15px] font-semibold">{brief.name}</span>
                    <span className="text-sm leading-normal text-brown">{[brief.content, campaignWhen(brief.startsOn, brief.endsOn)].filter(Boolean).join(" · ")}</span>
                    <span className="text-[13px] font-medium">{open === 0 ? "Every post is sent" : `${open} of ${total} ${total === 1 ? "post" : "posts"} open`}</span>
                  </button>
                );
              })}
            </div>
          </>
        ) : null}
        {step === "posts" ? (
          <>
            <div className="flex flex-col gap-1.5">
              <h2 className="text-[28px] font-medium tracking-tight">{campaignBrief ? campaignBrief.name : "Agreement posts"}</h2>
              <p className="text-sm leading-normal text-brown">
                {campaignBrief
                  ? [campaignBrief.content, campaignWhen(campaignBrief.startsOn, campaignBrief.endsOn)].filter(Boolean).join(" · ") || "Choose a post. It opens its own form."
                  : posting.mix.length
                    ? "Choose what you’re posting. The next open post opens with that type set."
                    : "Choose a post. It opens its own form."}
              </p>
            </div>
            <div className="grid gap-3">
              {campaignBrief ? (
                campaignGroups.length ? (
                  <div className="flex flex-col gap-5">
                    {campaignGroups.map((group) => (
                      <section key={group.key} aria-label={group.title} className="flex flex-col gap-2.5">
                        <div className="flex items-baseline justify-between gap-3">
                          <h3 className="text-[15px] font-semibold">{group.title}</h3>
                          <span className="text-[13px] text-brown">{group.numbers.length} of {group.total} open</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                          {group.numbers.map((number) => (
                            <button key={number} type="button" aria-label={`Post ${number}, ${group.title}`} onClick={() => onEnter?.("", number)} className={postTileClass}>
                              Post {number}
                            </button>
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>
                ) : <p className="rounded-[18px] bg-background px-4 py-3.5 text-sm text-ink">Every post in this campaign is sent. Track them in My posts.</p>
              ) : agreementRows.length ? (
                <div className="flex flex-col gap-4">
                  {pickMonths.length > 1 ? (
                    <SlidingTabs
                      variant="segment"
                      label="Agreement month"
                      items={pickMonths.map((month) => ({
                        id: month.period,
                        label: monthWord(month.period) || month.label,
                        current: month.period === pickMonth?.period,
                        onSelect: () => setPostingMonth(month.period),
                      }))}
                    />
                  ) : null}
                  {pickMonth ? (
                    <>
                      <p className="text-sm text-brown">{postingMonthOption(pickMonth)}</p>
                      {pickKinds.some((kind) => kind.left > 0) ? (
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          {pickKinds.map((kind) => (
                            <button
                              key={`${pickMonth.period}-${kind.platform}-${kind.type}`}
                              type="button"
                              disabled={kind.left === 0}
                              onClick={() => {
                                const number = firstOpenKindSlot(posting, kind.platform, kind.type, pickNumbers);
                                if (!number) return;
                                setPostingMonth(pickMonth.period);
                                onEnter?.(pickMonth.period, number, { platform: kind.platform, type: kind.type });
                              }}
                              className={placeClass(false, kind.left === 0)}
                            >
                              <span className="text-[15px] font-semibold">{kind.title}</span>
                              <span className="text-sm leading-normal text-brown">{kind.detail}</span>
                              <span className="text-[13px] font-medium">{kind.left === 0 ? `All ${kind.count} sent` : `${kind.left} of ${kind.count} left`}</span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                          {pickNumbers.map((number) => (
                            <button key={`${pickMonth.period}-${number}`} type="button" onClick={() => { setPostingMonth(pickMonth.period); onEnter?.(pickMonth.period, number); }} className={postTileClass}>
                              Post {number}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  ) : null}
                </div>
              ) : <p className="text-sm text-brown">No open posts in this agreement.</p>}
            </div>
          </>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[22px]">
      <BackButton onClick={stepBack} href={direct && campaignBack ? "/affiliates/campaigns" : undefined} label={direct && campaignBack ? "My campaigns" : direct ? "All posts" : "Back"} />
      <div className="flex flex-col gap-1.5">
        <h2 className="text-[28px] font-medium tracking-tight">{requirement ? `Post ${requirement}` : "Choose a post"}</h2>
        <p className="text-sm leading-normal text-brown">{campaignBrief ? `Fill in this ${campaignBrief.name} post and send it for approval.` : `Fill in this ${monthName || monthSlot?.label || "agreement"} post and send it for approval.`}</p>
      </div>
      {campaignBrief ? <CampaignLine brief={campaignBrief} /> : <AgreementLine posting={posting} unavailable={agreementsUnavailable} />}
      {campaignMode || posting.months.length ? (
        <label className="flex max-w-xs flex-col gap-2 text-sm font-medium" htmlFor="proposed-publish-on">
          Proposed publishing date
          <input id="proposed-publish-on" type="date" required min={dateBounds?.min || undefined} max={dateBounds?.max || undefined} value={proposedOn} onChange={(event) => setProposedOn(event.target.value)} className={fieldClass} />
          <span className="text-sm font-normal leading-normal text-brown">{campaignBrief ? `Required. The date has to fall in this campaign${campaignWhen(campaignBrief.startsOn, campaignBrief.endsOn) ? `, ${campaignWhen(campaignBrief.startsOn, campaignBrief.endsOn)}` : ""}.` : `Required. The date has to fall in ${monthName || monthSlot?.label || "this month"}.`}</span>
        </label>
      ) : null}
      {cards.length === 1 && !cards[0]?.format ? (
        needsKind ? <KindChoices kinds={campaignBrief ? campaignKindOptions(campaignBrief, posts, campaign) : agreementKinds(posting, posts, postingMonth)} source={campaignBrief ? "campaign" : "agreement"} onChoose={(kind) => chooseKind(cards[0].key, kind.platform, kind.type, kind.format)} /> : <FormatPicker onChoose={(format) => chooseFormat(cards[0].key, format)} />
      ) : (
      <>
      <Progress current={0} />
      {cards.map((card, index) => {
        const carousel = isCarousel(card);
        const ready = cardReady(card, postKind?.type ?? null);
        const single = singleMediaFormat(card.format);
        const videoPost = card.format != null && card.format !== "instagram_post" && !single;
        const fileTitle = postKind ? kindTitle(postKind.platform, postKind.type) : card.format === "tiktok" ? "TikTok video" : card.format === "instagram_reel" ? "Reel" : "Photos or videos";
        const addLabel = !card.slides.length
          ? postKind?.type === "Carousel"
            ? "Add the carousel"
            : postKind?.type === "Image post"
              ? "Add the photo"
              : single
                ? "Add the photo or video"
                : videoPost && card.format
                  ? `Add the ${postKind ? kindTitle(postKind.platform, postKind.type) : formatTitle(card.format)}`
                  : "Add photos or videos"
          : postKind?.type === "Image post"
            ? "Replace the photo"
            : "Add another photo or video";
        const addHint = postKind?.type === "Carousel"
          ? "At least two. The first one is the cover."
          : postKind?.type === "Image post"
            ? "One PNG, JPEG, or WebP under 200 MB."
          : videoPost
          ? "One MP4, MOV, or WebM, up to 200 MB."
          : single
          ? "One PNG, JPEG, or WebP photo, or one MP4, MOV, or WebM video, up to 200 MB."
          : "Select one photo or video, or several for a carousel. The first one is the cover.";
        const limitCopy = videoPost && card.format
          ? `${formatTitle(card.format)} is one MP4, MOV, or WebM, and it can be up to 200 MB.`
          : "Photos need to be PNG, JPEG, or WebP under 200 MB. A video can be an MP4, MOV, or WebM up to 200 MB.";
        return (
          <article key={card.key} className="flex flex-col gap-4 rounded-[18px] bg-background p-5">
            <div className="flex items-center gap-2.5">
              <span className="text-[15px] font-semibold">{requirement ? `Post ${requirement}` : `Post ${index + 1}`}</span>
              {card.format ? <span className="text-[13px] text-brown">{postKind ? kindTitle(postKind.platform, postKind.type) : carousel ? `Carousel · ${card.slides.length}` : formatTitle(card.format)}</span> : null}
              {card.format && !(campaignBrief && requirement && campaignBrief.slots[requirement - 1]) ? (
                <button type="button" onClick={() => clearFormat(card.key)} className="text-[13px] text-brown underline underline-offset-4">Change</button>
              ) : null}
              {ready ? <span className="rounded-full bg-[#DDF0E4] px-2 py-0.5 text-xs font-semibold text-[#1D6340]">Ready</span> : null}
              <span className="flex-1" />
              {cards.length > 1 ? (
                <button
                  type="button"
                  aria-label={`Remove post ${index + 1}`}
                  onClick={() => {
                    releaseSlides(card.slides);
                    setCards(cards.filter((item) => item.key !== card.key));
                  }}
                  className="grid size-9 place-items-center rounded-full text-brown hover:bg-white"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 7h16" />
                    <path d="M10 11v6" />
                    <path d="M14 11v6" />
                    <path d="M6 7l1 13h10l1-13" />
                    <path d="M9 7V4h6v3" />
                  </svg>
                </button>
              ) : null}
            </div>
            {card.format ? (
            <>
            <div className="flex flex-col gap-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-medium">{fileTitle}</span>
                <span className="text-[13px] text-brown">{videoPost ? (card.slides.length ? "1 video" : "One video") : single ? (card.slides.length ? "1 file" : "One photo or video") : card.slides.length ? `${card.slides.length} of ${SLIDE_LIMIT}` : `Up to ${SLIDE_LIMIT}`}</span>
              </div>
              {carousel ? (
                <div className="flex flex-col gap-3">
                  {card.slides.map((slide, slideIndex) => {
                    const label = includesLabel(slide.caption, disclosureLine, trackingUrl, affiliateCode, card.format);
                    return (
                      <div key={slide.key} className="flex flex-col gap-3 rounded-2xl border border-[#E8DEDC] bg-white p-3">
                        <div className="flex items-center gap-2.5">
                          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ink text-xs font-semibold text-white">{slideIndex + 1}</span>
                          {slide.previewUrl ? (
                            <MediaExpand src={slide.previewUrl} media={slideIsVideo(slide) ? "video" : "photo"} label={`Slide ${slideIndex + 1}`}>
                              {slideIsVideo(slide) ? (
                                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#E8DEDC] text-[10px] text-brown">Video</span>
                              ) : (
                                <Image src={slide.previewUrl} alt="" width={40} height={40} className="size-10 shrink-0 rounded-lg object-cover" />
                              )}
                            </MediaExpand>
                          ) : (
                            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#E8DEDC] text-[10px] text-brown">{slideIsVideo(slide) ? "Video" : "File"}</span>
                          )}
                          <span className="min-w-0 flex-1 truncate text-sm">{slide.fileName}</span>
                          {slideIndex === 0 ? <span className="rounded-full bg-[#EFEAE9] px-2 py-0.5 text-[11px] font-medium text-[#4A3A37]">Cover</span> : null}
                          <button type="button" aria-label={`Move slide ${slideIndex + 1} earlier`} disabled={slideIndex === 0} onClick={() => moveSlide(card.key, slideIndex, -1)} className="grid size-8 place-items-center rounded-full text-brown enabled:hover:bg-background disabled:opacity-30">
                            <Chevron direction="left" />
                          </button>
                          <button type="button" aria-label={`Move slide ${slideIndex + 1} later`} disabled={slideIndex === card.slides.length - 1} onClick={() => moveSlide(card.key, slideIndex, 1)} className="grid size-8 place-items-center rounded-full text-brown enabled:hover:bg-background disabled:opacity-30">
                            <Chevron direction="right" />
                          </button>
                          <button type="button" aria-label={`Remove slide ${slideIndex + 1}`} onClick={() => removeSlide(card.key, slide.key)} className="grid size-8 place-items-center rounded-full text-brown hover:bg-background">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                              <path d="M6 6l12 12" />
                              <path d="M18 6L6 18" />
                            </svg>
                          </button>
                        </div>
                        <label className="flex flex-col gap-2 text-sm font-medium" htmlFor={`slide-${slide.key}`}>
                          Caption for slide {slideIndex + 1}
                          <textarea id={`slide-${slide.key}`} rows={3} value={slide.caption} placeholder="Write the caption for this slide…" onChange={(event) => updateSlide(card.key, slide.key, event.target.value)} className={`${fieldClass} resize-y`} />
                        </label>
                        {label ? <p className="text-[13px] text-brown">{label}</p> : null}
                        {slide.fileIssue ? <p className="text-[13px] text-[#9B2C1F]">{slide.fileIssue}</p> : null}
                      </div>
                    );
                  })}
                </div>
              ) : card.slides[0] ? (
                <div className="flex items-center gap-2.5 rounded-2xl border border-[#E8DEDC] bg-white p-3">
                  {card.slides[0].previewUrl ? (
                    <MediaExpand src={card.slides[0].previewUrl} media={slideIsVideo(card.slides[0]) ? "video" : "photo"} label="Photo or video">
                      {slideIsVideo(card.slides[0]) ? (
                        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#E8DEDC] text-[10px] text-brown">Video</span>
                      ) : (
                        <Image src={card.slides[0].previewUrl} alt="" width={40} height={40} className="size-10 shrink-0 rounded-lg object-cover" />
                      )}
                    </MediaExpand>
                  ) : (
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#E8DEDC] text-[10px] text-brown">{slideIsVideo(card.slides[0]) ? "Video" : "File"}</span>
                  )}
                  <span className="min-w-0 flex-1 truncate text-sm">{card.slides[0].fileName}</span>
                  <button type="button" aria-label={videoPost ? "Remove video" : "Remove photo or video"} onClick={() => removeSlide(card.key, card.slides[0].key)} className="grid size-8 place-items-center rounded-full text-brown hover:bg-background">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                      <path d="M6 6l12 12" />
                      <path d="M18 6L6 18" />
                    </svg>
                  </button>
                </div>
              ) : null}
              {(videoPost || single ? card.slides.length === 0 : card.slides.length < SLIDE_LIMIT) ? (
                <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-[1.5px] border-dashed border-[#CDBDBA] bg-white px-4 py-4 text-center hover:bg-background">
                  <input
                    type="file"
                    multiple={!videoPost && !single}
                    accept={videoPost ? VIDEO_FILE_ACCEPT : POST_FILE_ACCEPT}
                    className="sr-only"
                    onChange={(event) => {
                      addFiles(card.key, Array.from(event.target.files ?? []));
                      event.target.value = "";
                    }}
                  />
                  <span className="inline-flex items-center gap-2 text-sm font-medium text-ink">
                    <UploadIcon />
                    {addLabel}
                  </span>
                  <span className="text-[13px] text-brown">{addHint}</span>
                </label>
              ) : null}
              {single && !card.slides.length ? null : <p className="text-[13px] leading-relaxed text-brown">{limitCopy}</p>}
              {!carousel && card.slides[0]?.fileIssue ? <p className="text-[13px] text-[#9B2C1F]">{card.slides[0].fileIssue}</p> : null}
              {carousel ? (
                <p className="text-[13px] leading-relaxed text-brown">{facebookFormat(card.format) ? (accountConnected(card.format, connectedNetworks) ? "Each slide has its own caption, and every slide caption is reviewed. Tag the Leader Health Facebook page or add its link so the post can track. The sponsorship line and tracking link are optional. Slide 1 is best, since the cover is seen first." : `Each slide has its own caption, and every slide caption is reviewed. Tag the Leader Health Facebook page or add its link. ${campaignMode ? "This campaign requires the Leader Health page." : "Your agreement requires the Leader Health page."} The sponsorship line and tracking link are optional. Slide 1 is best, since the cover is seen first.`) : accountConnected(card.format, connectedNetworks) ? "Each slide has its own caption, and every slide caption is reviewed. Tag @myleaderhealth so the post can track. The sponsorship line and tracking link are optional. Slide 1 is best, since the cover is seen first." : `Each slide has its own caption, and every slide caption is reviewed. Tag @myleaderhealth. ${campaignMode ? "This campaign requires this tag." : "Your agreement requires this tag."} The sponsorship line and tracking link are optional. Slide 1 is best, since the cover is seen first.`}</p>
              ) : null}
            </div>
            {carousel ? null : (
              <label className="flex flex-col gap-2 text-sm font-medium" htmlFor={`caption-${card.key}`}>
                {storyFormat(card.format) ? "Story text" : "Caption"}
                <textarea id={`caption-${card.key}`} rows={5} value={card.caption} placeholder={storyFormat(card.format) ? "Write the text and mentions you’ll put on the story…" : "Write your caption…"} onChange={(event) => update(card.key, { caption: event.target.value })} className={`${fieldClass} resize-y`} />
              </label>
            )}
            <CaptionChecker
              story={storyFormat(card.format)}
              facebook={facebookFormat(card.format)}
              carousel={carousel}
              connected={accountConnected(card.format, connectedNetworks)}
              campaign={campaignMode}
              captions={carousel ? card.slides.map((slide) => slide.caption) : [card.caption]}
              disclosureLine={campaignBrief?.disclosure.trim() || disclosureLine}
              trackingUrl={trackingUrl}
              code={affiliateCode}
              onInsert={(line, gap) => insertRequirement(card.key, line, gap)}
            />
            </>
            ) : (
              needsKind ? <KindChoices kinds={campaignBrief ? campaignKindOptions(campaignBrief, posts, campaign) : agreementKinds(posting, posts, postingMonth)} source={campaignBrief ? "campaign" : "agreement"} onChoose={(kind) => chooseKind(card.key, kind.platform, kind.type, kind.format)} /> : <FormatPicker onChoose={(format) => chooseFormat(card.key, format)} />
            )}
          </article>
        );
      })}
      {showAnother ? (
        <button type="button" onClick={() => setCards(cards.concat(blankCard()))} className="inline-flex h-14 items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed border-[#CDBDBA] bg-white text-sm font-medium text-ink hover:bg-background">
          <PlusIcon />
          Add another post
        </button>
      ) : null}
      <div className="flex flex-wrap items-center gap-3 border-t border-[#E8DEDC] pt-5">
        <div className="min-w-0 flex-1 basis-60">
          <p className="text-sm font-semibold">{cards.length === 1 ? "1 post" : `${cards.length} posts`} · {readyCount} ready</p>
          {limitNote ? <p className="text-[13px] text-[#9B2C1F]">{limitNote}</p> : null}
          {hint ? <p className={`text-[13px] ${blocked || !requirement || !proposedOn ? "text-[#9B2C1F]" : "text-[#1D6340]"}`}>{hint}</p> : null}
        </div>
        <button type="button" onClick={send} disabled={!canSend} className={`inline-flex h-11 items-center rounded-full px-[22px] text-sm font-medium ${canSend ? "bg-ink text-white hover:bg-brown" : "cursor-not-allowed bg-[#E8DEDC] text-[#5E4E4B]"}`}>
          {pending ? "Sending…" : cards.length === 1 ? "Send for review" : `Send ${cards.length} for review`}
        </button>
      </div>
      </>
      )}
    </div>
  );
}

function PlaceChoice({
  place,
  posting,
  briefs,
  campaignOpen,
  agreementOpen,
  onChoose,
}: {
  place: "" | "agreement" | "campaign";
  posting: PostingAgreement | null;
  briefs: CampaignComposeBrief[];
  campaignOpen: number;
  agreementOpen: number;
  onChoose: (place: "agreement" | "campaign") => void;
}) {
  const campaignNames = briefs.length === 1 ? [briefs[0]?.name, briefs[0]?.content].filter(Boolean).join(" · ") : briefs.map((brief) => brief.name).join(", ");
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium">Where does this post count?</p>
        <p className="text-sm leading-normal text-brown">Choose your agreement or a campaign. The post number and file type follow that choice.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <button type="button" aria-pressed={place === "agreement"} onClick={() => onChoose("agreement")} className={placeClass(place === "agreement")}>
          <span className="text-[15px] font-semibold">Agreement</span>
          <span className="text-sm leading-normal text-brown">{posting?.label || "Your monthly posts"}</span>
          {posting?.months.length && posting.months.every((month) => month.limit != null) ? <span className="text-[13px] font-medium">{agreementOpen === 0 ? "Every agreement post is sent" : `${agreementOpen} ${agreementOpen === 1 ? "post" : "posts"} open`}</span> : null}
        </button>
        <button type="button" aria-pressed={place === "campaign"} disabled={campaignOpen === 0} onClick={() => onChoose("campaign")} className={placeClass(place === "campaign", campaignOpen === 0)}>
          <span className="text-[15px] font-semibold">Campaign</span>
          <span className="text-sm leading-normal text-brown">{campaignNames}</span>
          <span className="text-[13px] font-medium">{campaignOpen === 0 ? "Every campaign post is sent" : `${campaignOpen} ${campaignOpen === 1 ? "post" : "posts"} open`}</span>
        </button>
      </div>
    </div>
  );
}

const postTileClass = "inline-flex h-12 items-center justify-center rounded-[14px] border border-[#E8DEDC] bg-white text-[15px] font-semibold text-ink transition-colors duration-200 hover:border-ink hover:bg-[#EFEAE9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-reduce:transition-none";

function placeClass(selected: boolean, disabled = false) {
  return `flex min-h-28 flex-col gap-1.5 rounded-[18px] border p-4 text-left transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-reduce:transition-none ${disabled ? "cursor-default border-[#E8DEDC] bg-[#F7F3F2] text-[#6B5A57]" : selected ? "border-ink bg-[#EFEAE9]" : "border-[#E8DEDC] bg-white hover:border-ink hover:bg-[#EFEAE9]"}`;
}

function AgreementLine({ posting, unavailable }: { posting: PostingAgreement | null; unavailable: boolean }) {
  if (unavailable) {
    return <p className="rounded-[18px] bg-background px-4 py-3.5 text-sm text-ink">Your agreement could not be loaded. Try again before sending.</p>;
  }
  if (!posting) {
    return (
      <p className="rounded-[18px] bg-background px-4 py-3.5 text-sm leading-normal text-ink">
        A signed agreement has to be on your account before you can send a post.{" "}
        <Link href="/affiliates/contracts" className="font-medium underline underline-offset-4">Open agreements</Link>
      </p>
    );
  }
  return (
    <section className="rounded-[18px] bg-background px-4 py-3.5">
      <p className="text-[13px] font-semibold text-brown">Posting under your agreement</p>
      <p className="mt-1 text-sm font-medium">{posting.label}</p>
      {posting.postTotal > 0 ? (
        <p className="mt-1 text-sm leading-normal text-brown">
          {mixSentence(posting.mix)
            ? `Each month: ${mixSentence(posting.mix)}.`
            : posting.months.length > 1
              ? `Each month of this agreement has its own ${posting.postTotal} posts.`
              : `${posting.postTotal} posts this month.`}
        </p>
      ) : null}
    </section>
  );
}

function CampaignLine({ brief }: { brief: CampaignComposeBrief }) {
  const when = campaignWhen(brief.startsOn, brief.endsOn);
  return (
    <section className="rounded-[18px] bg-background px-4 py-3.5">
      <p className="text-[13px] font-semibold text-brown">Campaign requirements</p>
      <p className="mt-1 text-sm font-medium">{brief.name}</p>
      <p className="mt-1 text-sm leading-normal text-brown">{[brief.content, when].filter(Boolean).join(" · ")}</p>
      {brief.guidelines ? <p className="mt-2 text-sm leading-normal text-ink">{brief.guidelines}</p> : null}
    </section>
  );
}

function KindChoices({
  kinds,
  source,
  onChoose,
}: {
  kinds: { platform: string; type: string; title: string; detail: string; left: number; count: number; format?: PostFormat }[];
  source: "campaign" | "agreement";
  onChoose: (kind: { platform: string; type: string; format?: PostFormat }) => void;
}) {
  if (!kinds.length) return <p className="rounded-[18px] bg-background px-4 py-3.5 text-sm text-ink">{source === "campaign" ? "This campaign does not have an open post type." : "This month already has every post type in the agreement."}</p>;
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium">What are you posting?</p>
        <p className="text-sm leading-normal text-brown">{source === "campaign" ? "Choose a type from this campaign. The file you add has to match it." : "Choose a type from this agreement. The file you add has to match it."}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {kinds.map((kind) => (
          <button key={`${kind.platform}-${kind.type}`} type="button" disabled={kind.left === 0} onClick={() => onChoose(kind)} className="flex min-h-28 flex-col gap-1.5 rounded-[18px] border border-[#E8DEDC] bg-white p-4 text-left transition-colors duration-200 hover:bg-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-60">
            <span className="text-[15px] font-semibold">{kind.title}</span>
            <span className="text-sm leading-normal text-brown">{kind.detail}</span>
            <span className="text-[13px] font-medium">{kind.left} of {kind.count} left{source === "campaign" ? "" : " this month"}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function FormatPicker({ onChoose }: { onChoose: (format: PostFormat) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {FORMAT_CHOICES.map((choice) => (
        <button key={choice.id} type="button" onClick={() => onChoose(choice.id)} className="flex min-h-28 flex-col gap-1.5 rounded-[18px] border border-[#E8DEDC] bg-white p-4 text-left transition-colors duration-200 hover:bg-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
          <span className="text-[15px] font-semibold">{choice.title}</span>
          <span className="text-sm leading-normal text-brown">{choice.detail}</span>
        </button>
      ))}
    </div>
  );
}

function CaptionChecker({
  story = false,
  facebook = false,
  carousel,
  connected,
  campaign = false,
  captions,
  disclosureLine,
  trackingUrl,
  code,
  onInsert,
}: {
  story?: boolean;
  facebook?: boolean;
  carousel: boolean;
  connected: boolean;
  campaign?: boolean;
  captions: string[];
  disclosureLine: string;
  trackingUrl: string;
  code: string;
  onInsert: (line: string, gap: "\n" | "\n\n") => void;
}) {
  const tagAt = captions.findIndex((text) => facebook ? captionHasFacebookChoice(text) : hasBrandTag(text));
  const pageNameAt = captions.findIndex((text) => captionHasFacebookPageName(text));
  const pageLinkAt = captions.findIndex((text) => captionHasFacebookPage(text));
  const adAt = captions.findIndex((text) => captionHasAd(text));
  const disclosureAt = captions.findIndex((text) => hasDisclosure(text, disclosureLine));
  const trackingAt = captions.findIndex((text) => hasTracking(text, trackingUrl, code));
  const storyLine = facebook
    ? `Tag Leader Health or add its page link on the story. At least one is required. ${campaign ? "This campaign requires it." : "Your agreement requires it."}`
    : `Add an @myleaderhealth mention to the story. ${campaign ? "This campaign requires this tag." : "Your agreement requires this tag."}`;
  const insertLabel = carousel ? "Add to slide 1" : "Insert";
  return (
    <div className="flex flex-col gap-1 rounded-[14px] bg-white px-4 py-3">
      <p className="text-sm font-medium">{story ? storyLine : brandTagLine(connected, carousel, campaign, facebook)}</p>
      {facebook ? (
        <>
          <p className="text-[13px] text-brown">At least one is required.</p>
          <RequirementRow
            ok={pageNameAt >= 0}
            optional={tagAt >= 0 && pageNameAt < 0}
            label="Leader Health"
            found={carousel && pageNameAt >= 0 ? `Found in slide ${pageNameAt + 1}’s caption.` : ""}
            caution={carousel && pageNameAt > 0 ? "Slide 1 is better, so it’s seen first." : ""}
            action={
              pageNameAt >= 0 ? null : (
                <button type="button" className={`${quietButtonClass} h-9 px-3.5 text-[13px]`} onClick={() => onInsert("Leader Health", "\n")}>
                  {insertLabel}
                </button>
              )
            }
          />
          <RequirementRow
            ok={pageLinkAt >= 0}
            optional={tagAt >= 0 && pageLinkAt < 0}
            label={FACEBOOK_PAGE_URL}
            mono
            found={carousel && pageLinkAt >= 0 ? `Found in slide ${pageLinkAt + 1}’s caption.` : ""}
            caution={carousel && pageLinkAt > 0 ? "Slide 1 is better, so it’s seen first." : ""}
            action={
              pageLinkAt >= 0 ? null : (
                <button type="button" className={`${quietButtonClass} h-9 px-3.5 text-[13px]`} onClick={() => onInsert(FACEBOOK_PAGE_URL, "\n")}>
                  {insertLabel}
                </button>
              )
            }
          />
        </>
      ) : (
        <RequirementRow
          ok={tagAt >= 0}
          label="@myleaderhealth"
          found={carousel && tagAt >= 0 ? `Found in slide ${tagAt + 1}’s caption.` : ""}
          caution={carousel && tagAt > 0 ? "Slide 1 is better, so it’s seen first." : ""}
          action={
            tagAt >= 0 ? null : (
              <button type="button" className={`${quietButtonClass} h-9 px-3.5 text-[13px]`} onClick={() => onInsert("@myleaderhealth", "\n")}>
                {carousel ? "Add to slide 1" : "Insert"}
              </button>
            )
          }
        />
      )}
      <div className="h-px bg-[#F0E8E6]" />
      <RequirementRow
        ok={adAt >= 0}
        label="#ad"
        found={carousel && adAt >= 0 ? `Found in slide ${adAt + 1}’s caption.` : ""}
        caution={carousel && adAt > 0 ? "Slide 1 is better, so it’s seen first." : ""}
        action={
          adAt >= 0 ? null : (
            <button type="button" className={`${quietButtonClass} h-9 px-3.5 text-[13px]`} onClick={() => onInsert("#ad", "\n")}>
              {insertLabel}
            </button>
          )
        }
      />
      <div className="h-px bg-[#F0E8E6]" />
      <RequirementRow
        ok={disclosureAt >= 0}
        optional
        label={disclosureLine}
        found={carousel && disclosureAt >= 0 ? `Found in slide ${disclosureAt + 1}’s caption.` : ""}
        caution=""
        action={
          disclosureAt >= 0 ? null : (
            <button type="button" className={`${quietButtonClass} h-9 px-3.5 text-[13px]`} onClick={() => onInsert(disclosureLine, "\n\n")}>
              {carousel ? "Add to slide 1" : "Insert"}
            </button>
          )
        }
      />
      <div className="h-px bg-[#F0E8E6]" />
      <RequirementRow
        ok={trackingAt >= 0}
        optional
        label={trackingUrl}
        mono
        found={carousel && trackingAt >= 0 ? `Found in slide ${trackingAt + 1}’s caption.` : ""}
        caution=""
        action={
          trackingAt >= 0 ? null : (
            <button type="button" className={`${quietButtonClass} h-9 px-3.5 text-[13px]`} onClick={() => onInsert(trackingUrl, "\n")}>
              {carousel ? "Add to slide 1" : "Insert"}
            </button>
          )
        }
      />
    </div>
  );
}

function RequirementRow({ ok, label, detail, mono, optional = false, found, caution, action }: { ok: boolean; label: string; detail?: string; mono?: boolean; optional?: boolean; found: string; caution: string; action: ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <span className="mt-0.5">{ok ? <CheckMark /> : optional ? <span className="grid size-5 place-items-center text-sm text-[#B3A5A2]">–</span> : <EmptyMark />}</span>
      <div className="min-w-0 flex-1">
        <p className={mono ? "break-all font-mono text-sm" : "text-sm"}>{label}{optional ? " · optional" : ""}</p>
        {detail ? <p className="mt-0.5 break-all text-[13px] text-brown">{detail}</p> : null}
        {found ? <p className="mt-0.5 text-[13px] text-brown">{found}</p> : null}
        {caution ? <p className="mt-0.5 text-[13px] text-[#7A4E00]">{caution}</p> : null}
      </div>
      {action}
    </div>
  );
}

function UploadIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 16V5" />
      <path d="M7 9l5-5 5 5" />
      <path d="M5 19h14" />
    </svg>
  );
}

type EditSlide = { caption: string; file: File | null; previewUrl: string; issue: string };

function editSlidesFrom(post: HubPost): EditSlide[] {
  return post.slides.map((slide) => ({ caption: slide.caption, file: null, previewUrl: "", issue: "" }));
}

function releaseEditSlides(slides: EditSlide[]) {
  for (const slide of slides) {
    if (slide.previewUrl) URL.revokeObjectURL(slide.previewUrl);
  }
}

function PostDetail({
  post,
  email,
  trackingUrl,
  disclosureLine,
  affiliateCode,
  campaigns,
  posting,
  agreementsUnavailable,
  slots,
  connectedNetworks,
  onBack,
  returnTo = "",
  onReuse,
  onComposeCampaign,
}: {
  post: HubPost;
  email: string;
  trackingUrl: string;
  disclosureLine: string;
  affiliateCode: string;
  campaigns: string[];
  posting: PostingAgreement | null;
  agreementsUnavailable: boolean;
  slots?: AgreementBoardSlot[];
  connectedNetworks: readonly string[];
  onBack: () => void;
  returnTo?: string;
  onReuse: () => void;
  onComposeCampaign: (campaign: string) => void;
}) {
  const mark = statusMark(post);
  const identity = [submissionPlace(post, slots, [post.id]), submissionLabel(post, post.slides.length)].filter(Boolean).join(" · ");
  const stage = stageOf(post);
  const closed = stage === "closed";
  const carousel = post.slides.length > 1;
  const guide = publishGuide(post.format);
  const fileAccept = post.format === "instagram_post" || singleMediaFormat(post.format) || !post.format ? POST_FILE_ACCEPT : VIDEO_FILE_ACCEPT;
  const [editing, setEditing] = useState(false);
  const [editCaption, setEditCaption] = useState(post.caption);
  const [editFile, setEditFile] = useState<File | null>(null);
  const [editSlides, setEditSlides] = useState<EditSlide[]>(() => editSlidesFrom(post));
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [linkError, setLinkError] = useState("");
  const [counts, setCounts] = useState(() => ({
    views: post.counts.views == null ? "" : String(post.counts.views),
    likes: post.counts.likes == null ? "" : String(post.counts.likes),
    comments: post.counts.comments == null ? "" : String(post.counts.comments),
    shares: post.counts.shares == null ? "" : String(post.counts.shares),
    saves: post.counts.saves == null ? "" : String(post.counts.saves),
  }));
  const [countDraft, setCountDraft] = useState<{ views: string; likes: string; comments: string; shares: string; saves: string } | null>(null);
  const [liveView, setLiveView] = useState<{ id: string; view: LiveMetricView } | null>(null);
  const countConfirmRef = useRef<HTMLDivElement>(null);
  const livePull = post.publication === "tracking_active" && post.automaticMetrics && !post.askManual;
  const shownMetrics = liveView?.id === post.id ? liveView.view.metrics : post.metrics;
  const shownNote = liveView?.id === post.id ? liveView.view.metricsNote : post.metricsNote;
  useEffect(() => {
    if (!livePull) return;
    let stopped = false;
    let running = false;
    async function tick() {
      if (stopped || running) return;
      running = true;
      try {
        const next = await refreshLivePostMetrics(post.id);
        if (stopped) return;
        setLiveView((current) => {
          const base = current?.id === post.id ? current.view : { metrics: post.metrics, metricsNote: post.metricsNote };
          return { id: post.id, view: applyLiveMetricTick(base, next) };
        });
      } catch {
        // A failed tick keeps the figures already on screen.
      } finally {
        running = false;
      }
    }
    void tick();
    const timer = setInterval(() => void tick(), 30_000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [livePull, post.id, post.metrics, post.metricsNote]);
  usePopupEnter(countDraft != null, countConfirmRef);
  const joinedEdit = carousel
    ? editSlides.map((slide) => slide.caption.trim()).filter(Boolean).join("\n\n")
    : editCaption;
  const tagged = captionHasRequiredTag(joinedEdit, post.format);
  const hasAd = captionHasAd(joinedEdit);
  const singleIssue = !carousel && editFile ? (post.format ? formatUploadIssue(post.format, editFile) : fileIssue(editFile)) : "";
  const fileProblem = carousel ? editSlides.find((slide) => slide.issue)?.issue ?? "" : singleIssue;
  const changed = carousel
    ? editSlides.some((slide, index) => slide.caption !== (post.slides[index]?.caption ?? "") || Boolean(slide.file))
    : editCaption !== post.caption || Boolean(editFile);
  const canResubmit = tagged && hasAd && changed && !pending && !fileProblem && joinedEdit.length <= CAPTION_LIMIT && posting != null;
  const editHint = agreementsUnavailable
    ? "Your agreement could not be loaded. Try again before resubmitting."
    : !posting
      ? "A signed agreement has to be on your account before you can resubmit."
      : fileProblem
    ? fileProblem
    : joinedEdit.length > CAPTION_LIMIT
      ? "These captions together need to stay under 2,200 characters."
      : !tagged
        ? brandTagLine(accountConnected(post.format, connectedNetworks), carousel, false, facebookFormat(post.format))
        : !hasAd
          ? "Add #ad in the caption."
        : changed
          ? "Ready to resubmit."
          : "Make the requested change before resubmitting.";
  const waitingToPublish = post.status === "approved" && (post.publication === "awaiting_publication" || post.publication === null);
  const contentVisible = !waitingToPublish && !(post.status === "revision_requested" && editing);

  function replaceSlide(index: number, file: File | null) {
    setEditSlides((current) => current.map((slide, place) => {
      if (place !== index) return slide;
      if (slide.previewUrl) URL.revokeObjectURL(slide.previewUrl);
      if (!file) return { ...slide, file: null, previewUrl: "", issue: "" };
      return {
        ...slide,
        file,
        issue: post.format ? formatUploadIssue(post.format, file) : fileIssue(file),
        previewUrl: URL.createObjectURL(file),
      };
    }));
  }

  function cancelEdit() {
    setEditSlides((current) => {
      releaseEditSlides(current);
      return editSlidesFrom(post);
    });
    setEditCaption(post.caption);
    setEditFile(null);
    setEditing(false);
  }

  async function resubmit() {
    if (!canResubmit) return;
    const data = new FormData();
    data.set("count", "1");
    data.set("id0", post.id);
    if (posting) data.set("agreement", posting.id);
    if (!post.offerId) {
      const filed = /^\d{4}-\d{2}$/.test(post.postingMonth) ? post.postingMonth : "";
      const month = filed || openPostingMonth(posting?.months ?? [], new Date().toISOString().slice(0, 10));
      if (month) data.set("postingMonth", month);
      if (post.agreementSlot) data.set("requirement", String(post.agreementSlot));
      if (post.agreementPlatform) data.set("agreementPlatform", post.agreementPlatform);
      if (post.agreementPostType) data.set("agreementPostType", post.agreementPostType);
    }
    if (post.format) data.set("format0", post.format);
    if (carousel) {
      data.set("caption0", joinedEdit);
      data.set("slots0", String(editSlides.length));
      data.set("slideCount0", String(editSlides.length));
      editSlides.forEach((slide, index) => {
        data.set(`slideCaption0_${index}`, slide.caption);
        if (slide.file) data.set(`file0_${index}`, slide.file);
        else data.set(`slot0_${index}`, `existing:${index}`);
      });
    } else {
      data.set("caption0", editCaption);
      if (editFile) data.set("file0", editFile);
    }
    setPending(true);
    try {
      await submitPostsAction(data);
      router.refresh();
    } catch (error) {
      if (isRedirect(error)) throw error;
      setPending(false);
    }
  }

  function onLinkSubmit(event: FormEvent<HTMLFormElement>) {
    const url = String(new FormData(event.currentTarget).get("postUrl") ?? "");
    if (!looksLikePublishedLink(post.format, url)) {
      event.preventDefault();
      setLinkError(guide.error);
    }
  }

  return (
    <div className="flex flex-col gap-[22px]">
      <BackButton onClick={onBack} href={returnTo === "campaigns" ? "/affiliates/campaigns" : undefined} label={returnTo === "campaigns" ? "My campaigns" : undefined} />
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: mark.bg, color: mark.fg }}>{mark.label}</span>
          {identity ? <span className="rounded-full bg-[#EFECE1] px-2.5 py-1 text-xs font-semibold text-ink">{identity}</span> : null}
          {post.sent ? <span className="text-[13px] text-brown">Sent {post.sent}</span> : null}
        </div>
        <h2 className="text-2xl font-medium tracking-tight">{post.title}</h2>
        {post.agreement ? (
          <section className="rounded-[18px] bg-background p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-brown">Agreement</p>
            <p className="mt-1 text-sm font-medium">{post.agreement}</p>
          </section>
        ) : null}
        {post.campaign && !post.offerId ? (
          <section className="rounded-[18px] bg-background p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-brown">Campaign</p>
            <p className="mt-1 text-sm font-medium">{post.campaign}</p>
          </section>
        ) : null}
        {post.payLabel ? (
          <section className="rounded-[18px] bg-background p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-brown">Marketing pay</p>
            <p className="mt-1 text-sm font-medium">{post.payLabel}{post.payAmount ? ` · ${post.payAmount}` : ""}</p>
            <p className="mt-1 text-sm text-brown">{post.payDetail}</p>
          </section>
        ) : null}
        {post.adRights ? (
          <section className="rounded-[18px] bg-background p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-brown">Advertising rights</p>
            <p className="mt-1 text-sm font-medium">{post.adRights.amountLabel} for {post.adRights.daysLabel}</p>
            {post.adRights.note ? <p className="mt-1 text-sm text-[#4A3A37]">{post.adRights.note}</p> : null}
            <p className="mt-1 text-sm text-brown">{post.adRights.payoutLabel}</p>
            {post.adRights.requestStatus === "requested" ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <form action={acceptAdRightsAction}>
                  <input type="hidden" name="rightsId" value={post.adRights.id} />
                  <input type="hidden" name="postId" value={post.id} />
                  <input type="hidden" name="returnTo" value={returnTo} />
                  <button type="submit" className="inline-flex h-10 items-center rounded-full bg-ink px-4 text-sm font-medium text-white">Accept</button>
                </form>
                <form action={declineAdRightsAction}>
                  <input type="hidden" name="rightsId" value={post.adRights.id} />
                  <input type="hidden" name="postId" value={post.id} />
                  <input type="hidden" name="returnTo" value={returnTo} />
                  <button type="submit" className="inline-flex h-10 items-center rounded-full border border-[#CDBDBA] bg-white px-4 text-sm font-medium text-ink">Decline</button>
                </form>
              </div>
            ) : null}
          </section>
        ) : null}
        {post.offerId ? (
          <>
            <p className="text-sm text-brown">{[post.campaign, post.publishBy ? `Publish by ${post.publishBy}` : ""].filter(Boolean).join(" · ") || "Marketing offer"}</p>
            {post.offerBrief ? <p className="text-sm leading-normal text-[#4A3A37]">{post.offerBrief}</p> : null}
          </>
        ) : null}
        {post.proposedOn ? <p className="text-sm text-brown">Proposed publishing date {post.proposedOn}</p> : null}
        {post.campaign && campaigns.includes(post.campaign) ? (
          <button type="button" onClick={() => onComposeCampaign(post.campaign)} className="inline-flex h-11 w-fit items-center rounded-full bg-ink px-5 text-sm font-medium text-white">New posts in this campaign</button>
        ) : null}
      </div>
      {closed ? null : <Progress current={stepIndex(post)} live={stage === "live"} />}

      {post.status === "submitted" ? (
        <section className="flex flex-col gap-3 rounded-[18px] bg-background p-5">
          <h3 className="text-[17px] font-semibold">We’re reviewing this post</h3>
          <p className="text-sm leading-relaxed text-[#4A3A37]">Our team checks the caption and file. We’ll email {email} when it’s approved or needs changes. {guide.hold}</p>
          <form action={withdrawPostAction}>
            <input type="hidden" name="id" value={post.id} />
            <button type="submit" className="h-9 text-sm text-brown underline">Withdraw this post</button>
          </form>
        </section>
      ) : null}

      {post.status === "revision_requested" ? (
        <section className="flex flex-col gap-3 rounded-[18px] bg-[#FBF1EF] p-5">
          <h3 className="text-[17px] font-semibold">A few changes needed</h3>
          {post.requests.length ? <RequestLog requests={post.requests} /> : post.reviewNote ? <blockquote className="whitespace-pre-line rounded-xl bg-white px-3.5 py-3 text-sm leading-normal text-[#4A3A37]">{post.reviewNote}</blockquote> : null}
          {editing ? (
            <div className="flex flex-col gap-2.5">
              {carousel ? (
                <div className="flex flex-col gap-3">
                  {editSlides.map((slide, index) => {
                    const source = post.slides[index];
                    const media = slide.file ? (slide.file.type.startsWith("video/") ? "video" : "photo") : (source?.media ?? "photo");
                    const preview = slide.file ? slide.previewUrl : (source?.href ?? "");
                    const label = includesLabel(slide.caption, disclosureLine, trackingUrl, affiliateCode, post.format);
                    return (
                      <div key={source?.href ?? index} className="flex flex-col gap-3 rounded-2xl border border-[#E8DEDC] bg-white p-3">
                        <div className="flex items-center gap-2.5">
                          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ink text-xs font-semibold text-white">{index + 1}</span>
                          {preview ? (
                            <MediaExpand src={preview} media={media} label={`Slide ${index + 1}`}>
                              <MediaPreview src={preview} media={media} className="size-10 shrink-0 rounded-lg object-cover" />
                            </MediaExpand>
                          ) : (
                            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#E8DEDC] text-[10px] text-brown">File</span>
                          )}
                          <span className="min-w-0 flex-1 text-sm">Slide {index + 1}{index === 0 ? " · cover" : ""}{slide.file ? ` · ${slide.file.name}` : ""}</span>
                        </div>
                        <label className="flex flex-col gap-2 text-sm font-medium" htmlFor={`edit-slide-${index}`}>
                          Caption for slide {index + 1}
                          <textarea id={`edit-slide-${index}`} rows={4} value={slide.caption} onChange={(event) => setEditSlides((current) => current.map((item, place) => place === index ? { ...item, caption: event.target.value } : item))} className={`${fieldClass} resize-y`} />
                        </label>
                        {label ? <p className="text-[13px] text-brown">{label}</p> : null}
                        <label className="flex flex-col gap-2 text-sm font-medium" htmlFor={`edit-file-${index}`}>
                          {post.format === "instagram_post" ? `Replace the photo or video on slide ${index + 1}` : `Replace the file on slide ${index + 1}`}
                          <input id={`edit-file-${index}`} type="file" accept={fileAccept} className={fieldClass} onChange={(event) => replaceSlide(index, event.target.files?.[0] ?? null)} />
                        </label>
                        {slide.issue ? <p className="text-[13px] text-[#9B2C1F]">{slide.issue}</p> : null}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <>
                  <label htmlFor="editcap" className="text-sm font-medium">Caption</label>
                  <textarea id="editcap" rows={6} value={editCaption} onChange={(event) => setEditCaption(event.target.value)} className={`${fieldClass} resize-y`} />
                  <label htmlFor="editfile" className="text-sm font-medium">{post.format === "tiktok" ? "Replace the TikTok video" : post.format === "instagram_reel" ? "Replace the reel" : "Replace the photo or video"}</label>
                  <input id="editfile" type="file" accept={fileAccept} className={fieldClass} onChange={(event) => setEditFile(event.target.files?.[0] ?? null)} />
                </>
              )}
              <span className={`text-[13px] ${canResubmit ? "text-[#1D6340]" : "text-brown"}`}>{editHint}</span>
              <div className="flex flex-wrap gap-2.5">
                <button type="button" onClick={resubmit} disabled={!canResubmit} className={`inline-flex h-11 items-center rounded-full px-[22px] text-sm font-medium ${canResubmit ? "bg-ink text-white" : "cursor-not-allowed bg-[#E8DEDC] text-[#5E4E4B]"}`}>
                  {pending ? "Sending…" : "Resubmit for review"}
                </button>
                <button type="button" onClick={cancelEdit} className={`${quietButtonClass} h-11 px-5`}>Cancel</button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setEditing(true)} className="inline-flex h-11 items-center self-start rounded-full bg-ink px-[22px] text-sm font-medium text-white">Edit and resubmit</button>
          )}
        </section>
      ) : null}

      {post.liveFixNote && post.publication === "tracking_active" ? (
        <section className="flex flex-col gap-3 rounded-[18px] bg-[#FBF1EF] p-5">
          <h3 className="text-[17px] font-semibold">Update the live post</h3>
          <p className="text-sm leading-relaxed text-[#4A3A37]">This post stays published. Update the live post, then paste the link so we can see the request is fixed.</p>
          {post.requests.length ? <RequestLog requests={post.requests} /> : <blockquote className="whitespace-pre-line rounded-xl bg-white px-3.5 py-3 text-sm leading-normal text-[#4A3A37]">{post.liveFixNote}</blockquote>}
          <form action={submitLiveLinkAction} onSubmit={onLinkSubmit} className="flex flex-col gap-2.5">
            <input type="hidden" name="id" value={post.id} />
            <label htmlFor="fix-link" className="text-sm font-medium">Paste the updated post link</label>
            <div className="flex flex-wrap gap-2.5">
              <input id="fix-link" name="postUrl" type="url" inputMode="url" required defaultValue={post.postUrl ?? ""} placeholder={guide.placeholder} onChange={() => setLinkError("")} className={`h-11 min-w-0 flex-1 rounded-full border bg-white px-[18px] text-sm ${linkError ? "border-[#9B2C1F]" : "border-[#CDBDBA]"}`} />
              <button type="submit" className="inline-flex h-11 items-center rounded-full bg-ink px-[22px] text-sm font-medium text-white">Submit link</button>
            </div>
            {linkError ? <span role="alert" className="text-[13px] text-[#9B2C1F]">{linkError}</span> : null}
          </form>
        </section>
      ) : null}

      {waitingToPublish ? (
        <section className="flex flex-col gap-3 rounded-[18px] bg-background p-5">
          <div>
            <h3 className="text-lg font-semibold">You’re cleared to post</h3>
            <p className="mt-1 text-sm text-[#4A3A37]">Post it exactly as approved. Changing the caption or file means a new review.</p>
          </div>
          <div className="flex gap-3.5 rounded-[14px] bg-white p-4">
            <StepNumber n={1} />
            {carousel ? (
              <div className="flex min-w-0 flex-1 flex-col gap-3">
                <span className="text-[15px] font-semibold">Copy the caption for each slide</span>
                {post.slides.map((slide, index) => (
                  <div key={slide.href} className="flex items-start gap-3">
                    <MediaExpand src={slide.href} media={slide.media} label={`Slide ${index + 1}`}>
                      <MediaPreview src={slide.href} media={slide.media} className="size-10 shrink-0 rounded-lg object-cover" />
                    </MediaExpand>
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <span className="text-sm font-medium">Caption for slide {index + 1}{index === 0 ? " · cover" : ""}</span>
                      <p className="rounded-[10px] bg-background px-3.5 py-3 text-sm leading-relaxed whitespace-pre-line">{slide.caption || "No caption on this slide."}</p>
                      {slide.caption ? <CopyControl value={slide.caption} label={`Copy slide ${index + 1} caption`} /> : null}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                <span className="text-[15px] font-semibold">Copy the approved caption</span>
                <p className="rounded-[10px] bg-background px-3.5 py-3 text-sm leading-relaxed whitespace-pre-line">{post.caption}</p>
                <CopyControl value={post.caption} label="Copy caption" />
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3.5 rounded-[14px] bg-white p-4">
            <StepNumber n={2} />
            {post.slides.length > 1 ? (
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <span className="text-[15px] font-semibold">Save your files · <span className="font-normal text-[#4A3A37]">Carousel · {post.slides.length}</span></span>
                {post.slides.map((slide, index) => (
                  <div key={slide.downloadHref} className="flex flex-wrap items-center gap-3">
                    <span className="min-w-0 flex-1 text-sm text-[#4A3A37]">Slide {index + 1}{index === 0 ? " · cover" : ""}</span>
                    <a href={slide.downloadHref} className={quietButtonClass}>Download</a>
                  </div>
                ))}
              </div>
            ) : (
              <>
                <span className="min-w-0 flex-1 text-[15px] font-semibold">Save your file · <span className="font-normal text-[#4A3A37]">{fileLabel(post)}</span></span>
                {post.hasFile ? <a href={post.downloadHref} className={quietButtonClass}>Download</a> : null}
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3.5 rounded-[14px] bg-white p-4">
            <StepNumber n={3} />
            <span className="min-w-0 flex-1 text-[15px] font-semibold">{guide.step}</span>
            <a href={guide.href} className={quietButtonClass}>{guide.open}</a>
          </div>
          <div className="flex gap-3.5 rounded-[14px] bg-white p-4 outline-2 outline-ink">
            <StepNumber n={4} />
            <form action={submitLiveLinkAction} onSubmit={onLinkSubmit} className="flex min-w-0 flex-1 flex-col gap-2.5">
              <input type="hidden" name="id" value={post.id} />
              <label htmlFor="iglink" className="text-[15px] font-semibold">{guide.label}</label>
              <span className="text-[13px] text-brown">{guide.hint}</span>
              <div className="flex flex-wrap gap-2.5">
                <input id="iglink" name="postUrl" type="url" inputMode="url" required placeholder={guide.placeholder} onChange={() => setLinkError("")} className={`h-11 min-w-0 flex-1 rounded-full border bg-white px-[18px] text-sm ${linkError ? "border-[#9B2C1F]" : "border-[#CDBDBA]"}`} />
                <button type="submit" className="inline-flex h-11 items-center rounded-full bg-ink px-[22px] text-sm font-medium text-white">Submit link</button>
              </div>
              {linkError ? <span role="alert" className="text-[13px] text-[#9B2C1F]">{linkError}</span> : null}
            </form>
          </div>
        </section>
      ) : null}

      {post.publication === "verification_pending" ? (
        <section className="flex flex-col gap-3 rounded-[18px] bg-background p-5">
          <h3 className="text-[17px] font-semibold">{post.liveFixNote ? "An admin is checking this update" : "We’re checking the link you added"}</h3>
          {post.liveFixNote ? (post.requests.length ? <RequestLog requests={post.requests} /> : <blockquote className="whitespace-pre-line rounded-xl bg-white px-3.5 py-3 text-sm leading-normal text-[#4A3A37]">{post.liveFixNote}</blockquote>) : null}
          <p className="text-sm leading-relaxed text-[#4A3A37]">{post.liveFixNote ? "This post stays published. It counts toward your agreement again after an admin confirms the change. If more changes are needed, you’ll get another note and paste the link again." : guide.pending}</p>
          {awaitsManualLinkCheck(post.format) ? (
            <form action={submitLiveLinkAction} onSubmit={onLinkSubmit} className="flex flex-col gap-2.5">
              <input type="hidden" name="id" value={post.id} />
              <label htmlFor="tiktok-link" className="text-sm font-medium">Paste a different link</label>
              <div className="flex flex-wrap gap-2.5">
                <input id="tiktok-link" name="postUrl" type="url" inputMode="url" required defaultValue={post.postUrl ?? ""} placeholder={guide.placeholder} onChange={() => setLinkError("")} className={`h-11 min-w-0 flex-1 rounded-full border bg-white px-[18px] text-sm ${linkError ? "border-[#9B2C1F]" : "border-[#CDBDBA]"}`} />
                <button type="submit" className="inline-flex h-11 items-center rounded-full bg-ink px-[22px] text-sm font-medium text-white">Update link</button>
              </div>
              {linkError ? <span role="alert" className="text-[13px] text-[#9B2C1F]">{linkError}</span> : null}
            </form>
          ) : null}
        </section>
      ) : null}

      {post.publication === "verification_failed" ? (
        <section className="flex flex-col gap-3 rounded-[18px] border border-[#F0CFC9] bg-white p-5">
          <h3 className="text-[17px] font-semibold">{post.headline}</h3>
          {post.liveFixNote ? (
            <>
              <p className="text-sm leading-relaxed text-[#4A3A37]">This post stays published. Update the live post, then paste the link so we can see the request is fixed.</p>
              {post.requests.length ? <RequestLog requests={post.requests} /> : <blockquote className="whitespace-pre-line rounded-xl bg-[#FBF1EF] px-3.5 py-3 text-sm leading-normal text-[#4A3A37]">{post.liveFixNote}</blockquote>}
            </>
          ) : null}
          <p className="text-sm leading-relaxed text-[#4A3A37]">{post.detail}</p>
          <div className="flex flex-wrap gap-2.5">
            <CopyControl value={post.headline.toLowerCase().includes("#ad") ? "#ad" : post.headline.toLowerCase().includes("sponsorship") ? disclosureLine : trackingUrl} label={post.headline.toLowerCase().includes("#ad") ? "Copy #ad" : post.headline.toLowerCase().includes("sponsorship") ? "Copy sponsorship line" : "Copy tracking link"} />
            {post.postUrl && !post.headline.toLowerCase().includes("not found") ? (
              <form action={submitLiveLinkAction}>
                <input type="hidden" name="id" value={post.id} />
                <input type="hidden" name="postUrl" value={post.postUrl} />
                <button type="submit" className="inline-flex h-11 items-center rounded-full bg-ink px-[22px] text-sm font-medium text-white">Check again</button>
              </form>
            ) : null}
          </div>
          {!post.postUrl || post.headline.toLowerCase().includes("not found") ? (
            <form action={submitLiveLinkAction} onSubmit={onLinkSubmit} className="flex flex-col gap-2.5">
              <input type="hidden" name="id" value={post.id} />
              <label htmlFor="iglink-fix" className="text-sm font-medium">{guide.label}</label>
              <div className="flex flex-wrap gap-2.5">
                <input id="iglink-fix" name="postUrl" type="url" inputMode="url" required defaultValue={post.postUrl ?? ""} placeholder={guide.placeholder} onChange={() => setLinkError("")} className={`h-11 min-w-0 flex-1 rounded-full border bg-white px-[18px] text-sm ${linkError ? "border-[#9B2C1F]" : "border-[#CDBDBA]"}`} />
                <button type="submit" className="inline-flex h-11 items-center rounded-full bg-ink px-[22px] text-sm font-medium text-white">Check again</button>
              </div>
              {linkError ? <span role="alert" className="text-[13px] text-[#9B2C1F]">{linkError}</span> : null}
            </form>
          ) : null}
        </section>
      ) : null}

      {stage === "live" && post.requests.length && !post.liveFixNote ? (
        <section className="flex flex-col gap-3 rounded-[18px] bg-background p-5">
          <h3 className="text-[17px] font-semibold">Requests</h3>
          <RequestLog requests={post.requests} />
        </section>
      ) : null}

      {stage === "live" ? (
        <section className="flex flex-col gap-3 rounded-[18px] bg-background p-5">
          <h3 className="text-[17px] font-semibold">{post.headline}</h3>
          {post.postUrl ? <a href={externalHref(post.postUrl)} className="text-sm underline underline-offset-4">{post.postUrl}</a> : null}
          <p className="text-sm text-[#4A3A37]">{post.detail}</p>
          {shownMetrics.length > 0 && !post.askManual ? (
            <>
            {post.format === "snapchat_spotlight" || post.format === "snapchat_story" ? <p className="text-sm font-medium text-ink">Snapchat metrics</p> : null}
            <dl className="grid grid-cols-2 gap-3 text-sm">
              {shownMetrics.map((metric) => (
                <div key={metric.label}>
                  <dt className="text-[#7A5C58]">{metric.label}</dt>
                  {metric.hint && metric.hint !== metric.value ? <p className="text-[13px] leading-snug text-[#7A5C58]">{metric.hint}</p> : null}
                  <dd className="mt-1 text-ink">{metric.value}</dd>
                </div>
              ))}
            </dl>
            </>
          ) : null}
          {post.askManual ? (
            post.hasManual ? (
              <div className="flex flex-col gap-3">
                {post.metricsNote ? <p className="text-sm text-[#4A3A37]">{post.metricsNote}</p> : null}
                <p className="text-sm leading-relaxed text-[#4A3A37]">An update is due. These numbers are the marketing performance record for this post because the account is not connected. Updates run weekly until {post.trackingDays} days after the link was saved. These numbers stay as entered. Request a change if they need to be updated. A sub-admin or admin makes that change.</p>
                {post.metrics.length > 0 ? (
                  <>
                  {post.format === "snapchat_spotlight" || post.format === "snapchat_story" ? <p className="text-sm font-medium text-ink">Snapchat metrics</p> : null}
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    {post.metrics.map((metric) => (
                      <div key={metric.label}>
                        <dt className="text-[#7A5C58]">{metric.label}</dt>
                        {metric.hint && metric.hint !== metric.value ? <p className="text-[13px] leading-snug text-[#7A5C58]">{metric.hint}</p> : null}
                        <dd className="mt-1 text-ink">{metric.value}</dd>
                      </div>
                    ))}
                  </dl>
                  </>
                ) : null}
                {post.changeRequest ? null : (
                  <form action={confirmManualMetricsAction}>
                    <input type="hidden" name="id" value={post.id} />
                    <button type="submit" className="inline-flex h-11 w-full items-center justify-center rounded-full bg-ink px-[22px] text-sm font-medium text-white sm:w-auto">These numbers are unchanged</button>
                  </form>
                )}
                <MetricChangeForm post={post} />
                {post.connectHref ? (
                  <SocialConnectLink href={post.connectHref} className="inline-flex h-11 w-full items-center justify-center rounded-full border border-[#CDBDBA] bg-white px-[22px] text-sm font-medium text-ink sm:w-auto sm:self-start">Connect account</SocialConnectLink>
                ) : (
                  <p className="text-sm text-[#4A3A37]">Connect is not available for this network yet.</p>
                )}
              </div>
            ) : (
            <>
              {countDraft ? (
                <div ref={countConfirmRef} className="flex flex-col gap-3 rounded-2xl bg-white p-4" role="dialog" aria-labelledby="confirm-counts-title">
                  <h4 id="confirm-counts-title" className="text-base font-semibold">Are you sure?</h4>
                  <p className="text-sm leading-relaxed text-[#4A3A37]">These counts will be saved on this post. A later change has to be requested.</p>
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    <CountReadout label="Views" hint={post.countHints.Views} value={countDraft.views} />
                    <CountReadout label="Likes" hint={post.countHints.Likes} value={countDraft.likes} />
                    <CountReadout label="Comments" hint={post.countHints.Comments} value={countDraft.comments} />
                    <CountReadout label="Shares" hint={post.countHints.Shares} value={countDraft.shares} />
                    <CountReadout label="Saves" hint={post.countHints.Saves} value={countDraft.saves} />
                  </dl>
                  <form action={saveManualMetricsAction} className="flex flex-col gap-2.5 sm:flex-row">
                    <input type="hidden" name="id" value={post.id} />
                    <input type="hidden" name="views" value={countDraft.views} />
                    <input type="hidden" name="likes" value={countDraft.likes} />
                    <input type="hidden" name="comments" value={countDraft.comments} />
                    <input type="hidden" name="shares" value={countDraft.shares} />
                    <input type="hidden" name="saves" value={countDraft.saves} />
                    <button type="submit" className="inline-flex h-11 items-center justify-center rounded-full bg-ink px-[22px] text-sm font-medium text-white">Confirm</button>
                    <button type="button" onClick={() => setCountDraft(null)} className="inline-flex h-11 items-center justify-center rounded-full border border-[#CDBDBA] bg-white px-[22px] text-sm font-medium text-ink">Cancel</button>
                  </form>
                </div>
              ) : null}
              <div className={countDraft ? "hidden" : "flex flex-col gap-3"}>
                <p className="text-sm leading-relaxed text-[#4A3A37]">An update is due. These numbers are the marketing performance record for this post because the account is not connected. Updates run weekly until {post.trackingDays} days after the link was saved.</p>
                <form
                  className="flex flex-col gap-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    setCountDraft(counts);
                  }}
                >
                  <div className="grid grid-cols-2 gap-3">
                    <CountField name="views" label="Views" hint={post.countHints.Views} value={counts.views} onChange={(value) => setCounts((current) => ({ ...current, views: value }))} />
                    <CountField name="likes" label="Likes" hint={post.countHints.Likes} value={counts.likes} onChange={(value) => setCounts((current) => ({ ...current, likes: value }))} />
                    <CountField name="comments" label="Comments" hint={post.countHints.Comments} value={counts.comments} onChange={(value) => setCounts((current) => ({ ...current, comments: value }))} />
                    <CountField name="shares" label="Shares" hint={post.countHints.Shares} value={counts.shares} onChange={(value) => setCounts((current) => ({ ...current, shares: value }))} />
                    <CountField name="saves" label="Saves" hint={post.countHints.Saves} value={counts.saves} onChange={(value) => setCounts((current) => ({ ...current, saves: value }))} />
                  </div>
                  <button type="submit" className="inline-flex h-11 w-full items-center justify-center rounded-full bg-ink px-[22px] text-sm font-medium text-white sm:w-auto sm:self-start">Save numbers</button>
                </form>
                {post.connectHref ? (
                  <SocialConnectLink href={post.connectHref} className="inline-flex h-11 w-full items-center justify-center rounded-full border border-[#CDBDBA] bg-white px-[22px] text-sm font-medium text-ink sm:w-auto sm:self-start">Connect account</SocialConnectLink>
                ) : (
                  <p className="text-sm text-[#4A3A37]">Connect is not available for this network yet.</p>
                )}
              </div>
            </>
            )
          ) : (
            <>
              {shownNote ? <p className="text-sm text-[#4A3A37]">{shownNote}</p> : null}
              <Link href="/affiliates/stats" className="inline-flex h-11 items-center self-start rounded-full bg-ink px-[22px] text-sm font-medium text-white">View stats</Link>
              {post.hasManual ? <MetricChangeForm post={post} /> : null}
            </>
          )}
        </section>
      ) : null}

      {closed ? (
        <section className="flex flex-col gap-3 rounded-[18px] bg-background p-5">
          <h3 className="text-[17px] font-semibold">{post.status === "rejected" ? "This post wasn’t approved" : "You withdrew this post"}</h3>
          {post.requests.length ? <RequestLog requests={post.requests} /> : post.reviewNote ? <blockquote className="whitespace-pre-line rounded-xl bg-white px-3.5 py-3 text-sm leading-normal text-[#4A3A37]">{post.reviewNote}</blockquote> : null}
          <button type="button" onClick={onReuse} className={`${quietButtonClass} h-11 self-start px-5`}>{post.status === "rejected" ? "Create Replacement Post" : "Use as a starting point"}</button>
        </section>
      ) : null}

      {contentVisible ? (
        carousel ? (
          <section className="flex flex-col gap-3">
            {post.slides.map((slide, index) => (
              <div key={slide.href} className="flex items-start gap-3 rounded-[14px] bg-background p-3">
                <MediaExpand src={slide.href} media={slide.media} label={`Slide ${index + 1}`}>
                  <MediaPreview src={slide.href} media={slide.media} className="size-[72px] shrink-0 rounded-lg object-cover" />
                </MediaExpand>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-brown">Slide {index + 1}{index === 0 ? " · cover" : ""}</p>
                  <p className="mt-1 text-sm leading-relaxed whitespace-pre-line">{slide.caption || "No caption on this slide."}</p>
                </div>
              </div>
            ))}
          </section>
        ) : (
          <section className="flex flex-wrap items-start gap-4">
            {post.hasFile ? (
              <MediaExpand src={post.fileHref} media={post.media} label={post.title || "Post"}>
                <MediaPreview src={post.fileHref} media={post.media} className="size-[120px] rounded-[14px] object-cover" />
              </MediaExpand>
            ) : (
              <div className="grid size-[120px] place-items-center rounded-[14px] bg-[#E8DEDC] px-2 text-center text-[11px] text-[#5E4E4B]">{fileLabel(post)}</div>
            )}
            <div className="min-w-0 flex-1 basis-[260px]">
              <p className="text-sm leading-relaxed whitespace-pre-line">{post.caption || "No caption yet."}</p>
            </div>
          </section>
        )
      ) : null}

      <section className="flex flex-col gap-3">
        <h3 className="text-base font-semibold">History</h3>
        <ol className="flex flex-col">
          {post.history.map((event, index) => (
            <li key={`${event.label}-${event.when}-${index}`} className="flex gap-3.5">
              <div className="flex w-3.5 shrink-0 flex-col items-center">
                <span className={`mt-[5px] size-2.5 rounded-full ${event.tone === "good" ? "bg-[#1D6340]" : event.tone === "bad" ? "bg-[#9B2C1F]" : "bg-ink"}`} />
                <span className={`w-0.5 flex-1 ${index === post.history.length - 1 ? "bg-transparent" : "bg-[#E8DEDC]"}`} />
              </div>
              <div className="flex flex-col gap-0.5 pb-4">
                <span className="text-sm font-medium">{event.label}</span>
                {event.when ? <span className="text-xs text-brown">{event.when}</span> : null}
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function StepNumber({ n }: { n: number }) {
  return <span className="grid size-[26px] shrink-0 place-items-center rounded-full bg-ink text-[13px] font-semibold text-white">{n}</span>;
}
