import { getStorage } from "firebase-admin/storage";
import { FieldValue, type DocumentData, type Timestamp } from "firebase-admin/firestore";
import { normalizeAffiliateCode } from "./code";
import { affiliateFirebaseConfigured, affiliateFirestore } from "./firebase";
import { awaitsManualLinkCheck, captionHasAd, captionHasFacebookChoice, captionHasFacebookPage, facebookFormat, FACEBOOK_PAGE_URL, filesMatchFormat, formatPlatform, formatUploadIssue, instagramPostUrl, liveLinkFor, postFormat, storyFormat, youtubeCommunityUrl, type PostFormat } from "./post-format";
import { IMAGE_BYTES, VIDEO_BYTES, postUploadKind } from "./post-files";
import { deliverableFeeCents } from "./deliverable-payments";
import { formatForOfferKind, lockedPayTerms, offerSlideBounds, type LockedPayTerms } from "./offer-post";
import { loadMarketingOffer } from "./marketing-offers";
import { adsNetworkForFormat } from "./ads-match";
import { refreshPaidViews } from "./ads-fetch";
import { youtubeVideoId } from "./compliance-rules";
import { canonicalPostUrl, samePublishedPost, selectFacebookCaption, selectFacebookUpdate, selectTikTokUpdate, tiktokVideoId } from "./social-match";
import { facebookAccountIsProfile, fetchFacebookPosts, fetchFacebookProfilePosts, fetchFacebookVideos, fetchInstagramMedia, fetchTikTokPosts, queryTikTokVideos, readFacebookPost, readInstagramMedia, readSnapchatPost, readYouTubeCommunityPost, readYouTubeVideo, resolveFacebookWatchUrl, resolveTikTokVideoUrl, trackedCounts, type InstagramMediaSnapshot, type TrackedCounts } from "./social-fetch";
import { currentSnapchatConnection, currentTikTokConnection, currentYouTubeConnection } from "./social-sync";
import { SocialError, loadConnectionSecrets, loadSocialAccounts, markSocialReconnect, type SnapchatConnectionSecret, type TikTokConnectionSecret, type YouTubeConnectionSecret } from "./social-store";
import { formatWhen, publishDateValue } from "./format";
import { forgetAffiliateMemo } from "./memo";
import { applyLiveMetricTick, type LiveMetricView, type LivePostCounts } from "./live-metrics";
import { campaignPostIssue, campaignSlotPlan } from "./affiliate-campaigns";
import { affiliateCanAttachCampaign } from "./campaign-record";
import { loadMarketingCampaignRecords } from "./roi-store";
import { DEFAULT_TRACKING_DAYS, MANUAL_REPORT_MS, REPORT_WINDOW_MS, manualReportDue, networkConnectedForPost, trackingDaysOf, type MetricsOrigin } from "./manual-checkpoint";
import { rateFor, standingViewRateCents } from "./payment-rates";
import { loadPaymentRates } from "./payment-store";
import { agreementAccepted, loadAffiliateAgreement, utcAgreementToday } from "./agreements";
import { agreementKindFormat, agreementMatchesPost, agreementSlotRows, keptAgreementFiling, kindUsedCount, livePublicationFields, postingAgreement, postSlotNumber, postsFillingMonth, slotKindIssue, type PostingAgreement } from "./post-agreement";
export { MANUAL_REPORT_MS, REPORT_WINDOW_MS, manualReportDue, networkConnectedForPost };
export type { MetricsOrigin };

const CAPTION_LIMIT = 2200;
const SLIDE_LIMIT = 20;
const NOTE_LIMIT = 500;
export const DISCLOSURE_LINE = "Paid partnership with Leader Health";
export const BRAND_TAG = "@myleaderhealth";
export { FACEBOOK_PAGE_URL, captionHasAd, captionHasFacebookChoice, captionHasFacebookPage, facebookFormat };
const CONTENT_STATUSES = ["draft", "submitted", "revision_requested", "rejected", "approved", "withdrawn"] as const;
export const POST_BATCH_LIMIT = 10;
const PUBLICATION_STATUSES = ["awaiting_publication", "verification_pending", "tracking_active", "verification_failed"] as const;
const METRIC_KEYS = ["likes", "comments", "shares", "saves", "reach", "views"] as const;

export type ContentStatus = (typeof CONTENT_STATUSES)[number];
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];
export type PostMetrics = Record<(typeof METRIC_KEYS)[number], number | null>;

export type MetricChangeRequest = {
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  note: string;
  requestedAt: string | null;
};
export type ContentStep = "approve" | "request" | "reject" | "revise";
export type VerificationFailure = "not_connected" | "not_found" | "missing_disclosure" | "missing_tag" | "missing_link" | "unavailable";

export class PostReviewError extends Error {
  code: "invalid" | "file" | "storage" | "missing" | "unavailable" | "status" | "url" | "note" | "disclosure" | "tag" | "link" | "fee" | "campaign" | "offer" | "terms" | "date" | "agreement" | "month" | "requirement" | "kind";

  constructor(code: PostReviewError["code"]) {
    super(code);
    this.name = "PostReviewError";
    this.code = code;
  }
}

export type StoredPostFile = { path: string; contentType: string; name: string };

export type PostFileSlot = { kind: "upload"; file: File } | { kind: "existing"; index: number };

export type BatchPostInput = {
  id: string;
  caption: unknown;
  file: File | null;
  slots: PostFileSlot[] | null;
  slideCaptions: string[] | null;
  format: PostFormat | null;
  campaign: string | null;
  offerId: string;
  proposedPublishOn: string | null;
  agreementSlot: number | null;
  agreementPlatform: string;
  agreementPostType: string;
};

export type ContentRevision = {
  version: number;
  reviewNote: string;
  reviewedAt: string | null;
};

export type AdminRequestEntry = {
  note: string;
  at: string | null;
  by: string;
};

export type ContentSubmission = {
  id: string;
  code: string;
  caption: string;
  filePath: string;
  contentType: string;
  files: StoredPostFile[];
  slideCaptions: string[];
  format: PostFormat | null;
  batchId: string;
  campaign: string;
  proposedPublishOn: string;
  reviewedBy: string;
  revisions: ContentRevision[];
  adminRequests: AdminRequestEntry[];
  version: number;
  submittedAt: string | null;
  contentStatus: ContentStatus;
  publicationStatus: PublicationStatus | null;
  reviewNote: string;
  liveFixNote: string;
  postUrl: string | null;
  instagramMediaId: string | null;
  tiktokVideoId: string | null;
  verificationNote: string;
  metricsCheckedAt: string | null;
  createdAt: string | null;
  reviewedAt: string | null;
  publishedAt: string | null;
  metricsSource: MetricsOrigin | null;
  metricsRecordedAt: string | null;
  manualReportEmailedAt: string | null;
  metricChange: MetricChangeRequest | null;
  agreedFeeCents: number | null;
  viewRateCents: number | null;
  engagementRateCents: number | null;
  maxPayCents: number | null;
  trackingDays: number | null;
  offerId: string;
  agreementId: string;
  agreementLabel: string;
  postingMonth: string;
  agreementSlot: number | null;
  agreementPlatform: string;
  agreementPostType: string;
  offerKind: string;
  offerBrief: string;
  publishBy: string;
  deliverableHoldStartedAt: string | null;
  deliverableRecheckedAt: string | null;
  deliverableForfeitedAt: string | null;
  deliverableForfeitNote: string;
  paidViews: number | null;
} & PostMetrics;

export function contentStatusLabel(status: ContentStatus) {
  if (status === "draft") return "Draft";
  if (status === "submitted") return "In review";
  if (status === "revision_requested") return "Changes requested";
  if (status === "rejected") return "Rejected";
  if (status === "withdrawn") return "Withdrawn";
  return "Approved";
}

export function publicationStatusLabel(status: PublicationStatus | null) {
  if (status === "awaiting_publication") return "Awaiting publication";
  if (status === "verification_pending") return "Verification pending";
  if (status === "tracking_active") return "Tracking active";
  if (status === "verification_failed") return "Verification failed";
  return "";
}

export function nextContentStatus(status: ContentStatus, step: ContentStep): ContentStatus | null {
  if (step === "approve" && status === "submitted") return "approved";
  if (step === "request" && status === "submitted") return "revision_requested";
  if (step === "reject" && status === "submitted") return "rejected";
  if (step === "revise" && (status === "revision_requested" || status === "submitted")) return "submitted";
  return null;
}

export type LinkCheck = { label: string; state: "pass" | "fail" | "unknown" };

export function instagramLinkChecks(status: PublicationStatus | null, verificationNote: string, platform = "Instagram"): LinkCheck[] {
  const facebook = platform === "Facebook" || verificationNote === verificationFailureNote("missing_tag", "facebook_post");
  const found = "Post found on your account";
  const tag = facebook ? "Leader Health Facebook page" : "@myleaderhealth in caption";
  if (status === "tracking_active") return [
    { label: found, state: "pass" },
    { label: tag, state: "pass" },
  ];
  if (status !== "verification_failed") return [];
  if (verificationNote === verificationFailureNote("missing_tag") || verificationNote === verificationFailureNote("missing_tag", "facebook_post")) {
    return [
      { label: found, state: "pass" },
      { label: tag, state: "fail" },
    ];
  }
  if (verificationNote === verificationFailureNote("missing_disclosure")) {
    return [
      { label: found, state: "pass" },
      { label: tag, state: "pass" },
      { label: "#ad in caption", state: "fail" },
    ];
  }
  if (verificationNote === verificationFailureNote("not_found") || verificationNote === verificationFailureNote("missing_link")) {
    return [
      { label: found, state: verificationNote === verificationFailureNote("not_found") ? "fail" : "pass" },
      { label: tag, state: "unknown" },
    ];
  }
  return [];
}

const SNAPCHAT_METRIC_NAMES = {
  snapchat_spotlight: {
    Views: "Spotlight views",
    Likes: "Spotlight favorites",
    Comments: "replies",
    Shares: "Spotlight shares",
    Saves: "Not collected on Snapchat",
    "Paid views": "Spotlight paid views",
  },
  snapchat_story: {
    Views: "story views",
    Likes: "story favorites",
    Comments: "replies",
    Shares: "shares",
    Saves: "Not collected on Snapchat",
    "Paid views": "paid story views",
  },
} as const;

export function snapchatMetricHint(format: PostFormat | null, label: string) {
  if (format !== "snapchat_spotlight" && format !== "snapchat_story") return "";
  const name = SNAPCHAT_METRIC_NAMES[format][label as keyof (typeof SNAPCHAT_METRIC_NAMES)["snapchat_spotlight"]];
  if (!name) return "";
  if (label === "Saves") return name;
  return `Called ${name} on Snapchat`;
}

export function snapchatLiveDetail(format: PostFormat | null) {
  const likes = format === "snapchat_spotlight" ? "Spotlight favorites" : format === "snapchat_story" ? "story favorites" : "";
  if (!likes) return "";
  const paid = format === "snapchat_spotlight" ? "Spotlight paid views" : "paid story views";
  return `These are Snapchat metrics. Likes are ${likes}. Paid views are ${paid} and stay out of social pay.`;
}

export function instagramCheckCopy(status: PublicationStatus | null, verificationNote: string, platform = "Instagram", format: PostFormat | null = null) {
  if (status === "tracking_active") {
    return {
      headline: "Your post is live",
      detail: snapchatLiveDetail(format) || "Views, likes, comments, and the shares or saves that network stores show in Stats and are used for social pay.",
    };
  }
  if (verificationNote === verificationFailureNote("missing_tag") || verificationNote === verificationFailureNote("missing_tag", "facebook_post")) {
    if (verificationNote === verificationFailureNote("missing_tag", "facebook_post")) {
      return {
        headline: "The caption needs the Leader Health Facebook page",
        detail: "Tag Leader Health or add the page link, then check again. At least one is required.",
      };
    }
    return {
      headline: "The caption needs @myleaderhealth",
      detail: `Tag @myleaderhealth in the caption on ${platform}, then check again. The post does not track without that tag.`,
    };
  }
  if (verificationNote === verificationFailureNote("missing_link")) {
    return {
      headline: "We couldn't find your tracking link in this post",
      detail: `Edit the caption on ${platform} so it includes your tracking link, then check again. A link in your bio is not enough.`,
    };
  }
  if (verificationNote === verificationFailureNote("missing_disclosure")) {
    return {
      headline: "The caption needs #ad",
      detail: `Add #ad on ${platform}, then check again.`,
    };
  }
  if (verificationNote === verificationFailureNote("not_found")) {
    return {
      headline: `That post was not found on your ${platform} account`,
      detail: "Paste the link from the account you connected, then check again.",
    };
  }
  if (verificationNote === verificationFailureNote("not_connected")) {
    return {
      headline: `${platform} is not connected`,
      detail: "Connect it in Settings, then check again. Or ask an admin to check the link.",
    };
  }
  return {
    headline: status === "verification_failed" ? "Needs a fix" : `We couldn't check this ${platform} post`,
    detail: verificationNote || "Check the link again in a moment.",
  };
}

export function publicationAfterApproval(status: ContentStatus): "awaiting_publication" | null {
  return status === "submitted" ? "awaiting_publication" : null;
}

export function canPasteLiveUrl(status: ContentStatus, publication: PublicationStatus | null) {
  return status === "approved" && (publication === "awaiting_publication" || publication === "verification_failed");
}

export function keepsPublishedOnNote(status: ContentStatus, publication: PublicationStatus | null) {
  return status === "approved" && (publication === "tracking_active" || publication === "verification_failed" || publication === "verification_pending");
}

export function liveFixFollowUp(publication: PublicationStatus | null, liveFixNote: string) {
  if (!liveFixNote.trim()) return {};
  if (publication !== "verification_pending" && publication !== "verification_failed") return {};
  return { publicationStatus: "tracking_active" as const };
}

export function captionText(value: unknown) {
  if (typeof value !== "string") return null;
  const text = value.replace(/\u0000/g, "").trim();
  if (!text || text.length > CAPTION_LIMIT) return null;
  return text;
}

export function captionHasDisclosure(caption: string) {
  return caption.toLowerCase().includes(DISCLOSURE_LINE.toLowerCase());
}

export function captionHasBrandTag(caption: string) {
  return caption.toLowerCase().includes(BRAND_TAG.toLowerCase());
}

const CLAIM_PATTERNS = [
  /\bfixed my [a-z][a-z'’\- ]{0,40}/i,
  /\bcured(?: my)? [a-z][a-z'’\- ]{0,40}/i,
  /\bhealed my [a-z][a-z'’\- ]{0,40}/i,
  /\breversed my [a-z][a-z'’\- ]{0,40}/i,
  /\bno side effects\b/i,
  /\bguaranteed (?:results|to)\b/i,
  /\bclinically proven\b/i,
];

export function treatmentClaims(caption: string) {
  const found: string[] = [];
  for (const pattern of CLAIM_PATTERNS) {
    const match = caption.match(pattern);
    if (!match) continue;
    const phrase = match[0].replace(/\s+/g, " ").trim();
    if (!found.some((item) => item.toLowerCase() === phrase.toLowerCase())) found.push(phrase);
  }
  return found.slice(0, 3);
}

export function captionIssue(caption: string, format?: string | null) {
  const tagged = facebookFormat(format) ? captionHasFacebookChoice(caption) : captionHasBrandTag(caption);
  if (!tagged) return "tag" as const;
  if (!captionHasAd(caption)) return "disclosure" as const;
  return null;
}

export function formatReviewNote(value: string) {
  return value
    .replace(/\r\n/g, "\n")
    .replace(/[\u0000-\u0008\u000b-\u001f]/g, "")
    .replace(/[^\S\n]+/g, " ")
    .replace(/([^\s])(Please )/g, "$1\n\n$2")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function reviewNoteText(value: unknown) {
  if (typeof value !== "string") return null;
  const text = formatReviewNote(value);
  if (!text || text.length > NOTE_LIMIT) return null;
  return text;
}

export { instagramPostUrl } from "./post-format";

export function instagramShortcode(value: string) {
  const parsed = instagramPostUrl(value);
  if (!parsed) return null;
  return new URL(parsed).pathname.split("/").filter(Boolean)[1] ?? null;
}

export function matchInstagramPost(url: string, _code: string, posts: readonly InstagramMediaSnapshot[], submittedCaption = "") {
  const submitted = instagramPostUrl(url);
  const wanted = submitted ? canonicalPostUrl(submitted) : null;
  const shortcode = submitted ? instagramShortcode(submitted) : null;
  if (!wanted || !shortcode) return { ok: false as const, reason: "not_found" as const };
  const found = posts.find((post) => {
    const permalink = canonicalPostUrl(post.permalink);
    if (permalink && permalink === wanted) return true;
    return instagramShortcode(post.permalink) === shortcode;
  });
  if (!found || !/^[0-9]{5,32}$/.test(found.id)) return { ok: false as const, reason: "not_found" as const };
  if (!captionHasBrandTag(found.caption)) return { ok: false as const, reason: "missing_tag" as const };
  if (!captionHasAd(found.caption) && !captionHasAd(submittedCaption)) return { ok: false as const, reason: "missing_disclosure" as const };
  return { ok: true as const, mediaId: found.id, metrics: postMetricFields(found) };
}

export function storedMediaMatchesLink(postUrl: string | null, permalink: string | null) {
  if (!postUrl) return true;
  if (!permalink) return false;
  if (samePublishedPost(postUrl, permalink)) return true;
  const submitted = instagramShortcode(postUrl);
  const saved = instagramShortcode(permalink);
  return Boolean(submitted && submitted === saved);
}

export function verificationFailureNote(reason: VerificationFailure, format?: string | null) {
  if (reason === "not_connected") return "Instagram is not connected. Connect it from Stats, or ask an admin to check the link.";
  if (reason === "not_found") return "That post was not found on the connected Instagram account.";
  if (reason === "missing_disclosure") return "The caption needs #ad.";
  if (reason === "missing_tag" && facebookFormat(format)) return `Tag Leader Health or add ${FACEBOOK_PAGE_URL}. At least one is required so the post can track.`;
  if (reason === "missing_tag") return "The caption needs @myleaderhealth so the post can track.";
  if (reason === "missing_link") return "The caption needs your tracking link. A link in your bio is not enough.";
  return "Instagram could not be reached. Ask an admin to check the link.";
}

export function connectedLinkStaysWithAffiliate(verificationNote: string) {
  return verificationNote === verificationFailureNote("not_found")
    || verificationNote === verificationFailureNote("missing_tag")
    || verificationNote === verificationFailureNote("missing_tag", "facebook_post")
    || verificationNote === verificationFailureNote("missing_disclosure")
    || verificationNote === verificationFailureNote("missing_link")
    || verificationNote === verificationFailureNote("unavailable");
}

export function liveHistoryLabel(format: string | null, caption: string) {
  if (facebookFormat(format)) return "Live on Facebook";
  if (captionHasBrandTag(caption)) return "Live. @myleaderhealth found";
  const platform = formatPlatform(postFormat(format));
  return platform ? `Live on ${platform}` : "Live";
}

export function postMetricFields(metrics: PostMetrics): PostMetrics {
  const fields = {} as PostMetrics;
  for (const key of METRIC_KEYS) {
    const value = metrics[key];
    fields[key] = typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;
  }
  return fields;
}

export function metricText(value: number | null) {
  if (value == null) return "Not available from Instagram";
  return new Intl.NumberFormat("en-US").format(value);
}

const SHOWN_METRIC_KEYS = ["likes", "comments", "shares", "saves", "views"] as const;

const METRIC_LABELS: Record<(typeof SHOWN_METRIC_KEYS)[number], string> = {
  likes: "Likes",
  comments: "Comments",
  shares: "Shares",
  saves: "Saves",
  views: "Views",
};

const NEVER_STORED: Record<string, readonly (typeof SHOWN_METRIC_KEYS)[number][]> = {
  facebook: ["saves"],
  youtube: ["shares", "saves"],
  tiktok: ["saves"],
  snapchat: ["saves"],
};

function metricNetwork(format: PostFormat | null) {
  if (format === "tiktok") return "tiktok";
  if (format === "facebook_post" || format === "facebook_reel" || format === "facebook_video" || format === "facebook_story") return "facebook";
  if (format === "youtube_short" || format === "youtube_video" || format === "youtube_post") return "youtube";
  if (format === "snapchat_spotlight" || format === "snapchat_story") return "snapchat";
  return "instagram";
}

export function metricLines(metrics: PostMetrics, empty = "Not available from Instagram") {
  return SHOWN_METRIC_KEYS.map((key) => ({ label: METRIC_LABELS[key], value: metrics[key] == null ? empty : metricText(metrics[key]) }));
}

export function metricLinesForFormat(metrics: PostMetrics, format: PostFormat | null) {
  const network = metricNetwork(format);
  const unavailable = "—";
  const never = new Set(NEVER_STORED[network] ?? []);
  return SHOWN_METRIC_KEYS.map((key) => {
    const label = METRIC_LABELS[key];
    const hint = snapchatMetricHint(format, label);
    return {
      label,
      value: metrics[key] == null ? (never.has(key) ? "Not collected" : unavailable) : metricText(metrics[key]),
      ...(hint ? { hint } : {}),
    };
  });
}

export function snapchatPaidMetricLine(format: PostFormat | null, paidViews: number | null) {
  const hint = snapchatMetricHint(format, "Paid views");
  if (!hint) return null;
  return { label: "Paid views", value: paidViews == null ? "Not collected" : metricText(paidViews), hint };
}

export function metricsOriginLabel(source: MetricsOrigin | null, recordedAt: string | null) {
  if (source === "automatic") return `Imported ${formatWhen(recordedAt)}`;
  if (source === "manual") return `Entered by you ${formatWhen(recordedAt)}`;
  return "";
}

export type { LiveMetricView };
export { applyLiveMetricTick };

export type MetricRefreshCandidate = {
  publicationStatus: PublicationStatus | null;
  format: PostFormat | null;
  instagramMediaId: string | null;
  tiktokVideoId: string | null;
  postUrl: string | null;
};

export function postsDueForMetricRefresh<T extends MetricRefreshCandidate>(posts: readonly T[], limit: number) {
  return posts
    .filter((post) => post.publicationStatus === "tracking_active" && !otherNetworkStory(post.format) && (Boolean(post.instagramMediaId) || Boolean(post.tiktokVideoId) || Boolean(post.postUrl)))
    .slice(0, Math.max(0, limit));
}

function otherNetworkStory(format: PostFormat | null) {
  return storyFormat(format) && format !== "snapchat_story";
}

export function contentFilePath(path: string) {
  return /^content-post\/[a-z0-9-]{3,24}\/[A-Za-z0-9]{10,40}(?:-s(?:[1-9]|1\d|20))?(?:-\d{10,16})?\.(png|jpg|webp|mp4|webm|mov)$/.test(path);
}

function safeFileName(name: string, path: string) {
  const cleaned = name.split(/[/\\]/).pop()?.replace(/[^\w.\- ()]+/g, "").trim().slice(0, 80) ?? "";
  if (cleaned) return cleaned;
  return path.split("/").pop() ?? "file";
}

function storedFilesFrom(data: DocumentData): StoredPostFile[] {
  if (Array.isArray(data.files)) {
    const files = data.files.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const path = "path" in item && typeof item.path === "string" ? item.path : "";
      const contentType = "contentType" in item && typeof item.contentType === "string" ? item.contentType : "";
      const name = "name" in item && typeof item.name === "string" ? item.name : "";
      return contentFilePath(path) ? [{ path, contentType, name: safeFileName(name, path) }] : [];
    }).slice(0, SLIDE_LIMIT);
    if (files.length) return files;
  }
  const filePath = typeof data.filePath === "string" ? data.filePath : "";
  if (!contentFilePath(filePath)) return [];
  return [{ path: filePath, contentType: typeof data.contentType === "string" ? data.contentType : "", name: safeFileName("", filePath) }];
}

function slideCaptionList(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.replace(/\u0000/g, "").trim().slice(0, CAPTION_LIMIT))
    .slice(0, SLIDE_LIMIT);
}

export function submissionFile(post: Pick<ContentSubmission, "files" | "filePath" | "contentType">, slide: number) {
  const files = post.files.length ? post.files : post.filePath ? [{ path: post.filePath, contentType: post.contentType }] : [];
  if (!Number.isInteger(slide) || slide < 1 || slide > files.length) return null;
  return files[slide - 1] ?? null;
}

function asDate(value: unknown) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (value && typeof value === "object" && "toDate" in value && typeof value.toDate === "function") {
    const date = (value as Timestamp).toDate();
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

function storageBucket() {
  return process.env.FIREBASE_STORAGE_BUCKET?.trim() ?? "";
}

function requireDb() {
  if (!affiliateFirebaseConfigured()) throw new PostReviewError("unavailable");
  return affiliateFirestore();
}

function metricValue(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;
}

function metricChangeFrom(value: unknown): MetricChangeRequest | null {
  if (!value || typeof value !== "object") return null;
  const change = value as Record<string, unknown>;
  const views = metricValue(change.views);
  const likes = metricValue(change.likes);
  const comments = metricValue(change.comments);
  const shares = metricValue(change.shares);
  const saves = metricValue(change.saves);
  if (views == null && likes == null && comments == null && shares == null && saves == null) return null;
  const note = typeof change.note === "string" ? change.note.trim().slice(0, NOTE_LIMIT) : "";
  return { views, likes, comments, shares, saves, note, requestedAt: asDate(change.requestedAt)?.toISOString() ?? null };
}

function adminRequestsFrom(value: unknown): AdminRequestEntry[] {
  if (!Array.isArray(value)) return [];
  const items: AdminRequestEntry[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const note = typeof row.note === "string" ? formatReviewNote(row.note).slice(0, NOTE_LIMIT) : "";
    if (!note) continue;
    const at = asDate(row.at)?.toISOString() ?? null;
    items.push({ note, at, by: typeof row.by === "string" ? row.by.trim().slice(0, 120) : "" });
    if (items.length >= 20) break;
  }
  return items;
}

export function nextAdminRequests(existing: readonly AdminRequestEntry[], previousNote: string, previousAt: string | null, previousBy: string, next: AdminRequestEntry) {
  const items = existing.map((entry) => ({ note: entry.note, at: entry.at, by: entry.by }));
  const previous = formatReviewNote(previousNote);
  if (previous && items.at(-1)?.note !== previous) items.push({ note: previous, at: previousAt, by: previousBy.trim().slice(0, 120) });
  const note = formatReviewNote(next.note);
  if (note) items.push({ note, at: next.at, by: next.by.trim().slice(0, 120) });
  return items.slice(-20);
}

export function adminRequestLog(existing: readonly AdminRequestEntry[], currentNote: string, currentAt: string | null, currentBy: string) {
  const current = formatReviewNote(currentNote);
  if (!current || existing.at(-1)?.note === current) return existing.slice(-20);
  return [...existing, { note: current, at: currentAt, by: currentBy.trim().slice(0, 120) }].slice(-20);
}

function storedAdminRequests(entries: readonly AdminRequestEntry[]) {
  return entries.map((entry) => ({
    note: entry.note,
    at: entry.at && !Number.isNaN(Date.parse(entry.at)) ? new Date(entry.at) : null,
    by: entry.by,
  }));
}

function revisionsFrom(value: unknown): ContentRevision[] {
  if (!Array.isArray(value)) return [];
  const items: ContentRevision[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const version = typeof row.version === "number" && row.version >= 1 && row.version <= 99 ? Math.floor(row.version) : 0;
    if (!version) continue;
    items.push({
      version,
      reviewNote: typeof row.reviewNote === "string" ? row.reviewNote.slice(0, NOTE_LIMIT) : "",
      reviewedAt: asDate(row.reviewedAt)?.toISOString() ?? null,
    });
    if (items.length >= 20) break;
  }
  return items;
}

function submissionFrom(id: string, data: DocumentData | undefined): ContentSubmission | null {
  if (!data) return null;
  const code = normalizeAffiliateCode(data.code);
  const caption = typeof data.caption === "string" ? data.caption : "";
  const files = storedFilesFrom(data);
  const filePath = files[0]?.path ?? "";
  const contentStatus = CONTENT_STATUSES.find((status) => status === data.contentStatus);
  if (!code || !contentStatus) return null;
  if (contentStatus !== "draft" && (!caption || !contentFilePath(filePath))) return null;
  const publicationStatus = PUBLICATION_STATUSES.find((status) => status === data.publicationStatus) ?? null;
  return {
    id,
    code,
    caption,
    filePath,
    contentType: files[0]?.contentType ?? "",
    files,
    slideCaptions: slideCaptionList(data.slideCaptions),
    format: postFormat(data.format),
    batchId: typeof data.batchId === "string" && /^[0-9a-f-]{36}$/i.test(data.batchId) ? data.batchId : "",
    campaign: storedCampaign(data.campaign),
    proposedPublishOn: publishDateValue(data.proposedPublishOn) ?? "",
    reviewedBy: typeof data.reviewedBy === "string" ? data.reviewedBy.trim().slice(0, 120) : "",
    revisions: revisionsFrom(data.revisions),
    adminRequests: adminRequestsFrom(data.adminRequests),
    version: typeof data.version === "number" && data.version >= 1 && data.version <= 99 ? Math.floor(data.version) : 1,
    submittedAt: asDate(data.submittedAt)?.toISOString() ?? null,
    contentStatus,
    publicationStatus: contentStatus === "approved" ? publicationStatus : null,
    reviewNote: typeof data.reviewNote === "string" ? formatReviewNote(data.reviewNote).slice(0, NOTE_LIMIT) : "",
    liveFixNote: typeof data.liveFixNote === "string" ? formatReviewNote(data.liveFixNote).slice(0, NOTE_LIMIT) : "",
    postUrl: typeof data.postUrl === "string" && data.postUrl ? data.postUrl : null,
    instagramMediaId: typeof data.instagramMediaId === "string" && /^[0-9]{5,32}$/.test(data.instagramMediaId) ? data.instagramMediaId : null,
    tiktokVideoId: typeof data.tiktokVideoId === "string" ? tiktokVideoId(data.tiktokVideoId) : null,
    verificationNote: typeof data.verificationNote === "string" ? data.verificationNote : "",
    likes: metricValue(data.likes),
    comments: metricValue(data.comments),
    shares: metricValue(data.shares),
    saves: metricValue(data.saves),
    reach: metricValue(data.reach),
    views: metricValue(data.views),
    paidViews: metricValue(data.paidViews),
    metricsCheckedAt: asDate(data.metricsCheckedAt)?.toISOString() ?? null,
    createdAt: asDate(data.createdAt)?.toISOString() ?? null,
    reviewedAt: asDate(data.reviewedAt)?.toISOString() ?? null,
    publishedAt: asDate(data.publishedAt)?.toISOString() ?? null,
    metricsSource: data.metricsSource === "automatic" || data.metricsSource === "manual" ? data.metricsSource : null,
    metricsRecordedAt: asDate(data.metricsRecordedAt)?.toISOString() ?? null,
    manualReportEmailedAt: asDate(data.manualReportEmailedAt)?.toISOString() ?? null,
    metricChange: metricChangeFrom(data.metricChange),
    agreedFeeCents: deliverableFeeCents(data.agreedFeeCents),
    viewRateCents: deliverableFeeCents(data.viewRateCents),
    engagementRateCents: deliverableFeeCents(data.engagementRateCents),
    maxPayCents: deliverableFeeCents(data.maxPayCents),
    trackingDays: trackingDaysOf(data.trackingDays),
    offerId: typeof data.offerId === "string" && !data.offerId.includes("/") ? data.offerId : "",
    agreementId: typeof data.agreementId === "string" && !data.agreementId.includes("/") ? data.agreementId.slice(0, 128) : "",
    agreementLabel: typeof data.agreementLabel === "string" ? data.agreementLabel.trim().slice(0, 200) : "",
    postingMonth: typeof data.postingMonth === "string" && /^\d{4}-\d{2}$/.test(data.postingMonth) ? data.postingMonth : "",
    agreementSlot: postSlotNumber(data.agreementSlot),
    agreementPlatform: typeof data.agreementPlatform === "string" ? data.agreementPlatform : "",
    agreementPostType: typeof data.agreementPostType === "string" ? data.agreementPostType : "",
    offerKind: typeof data.offerKind === "string" ? data.offerKind : "",
    offerBrief: typeof data.offerBrief === "string" ? data.offerBrief.slice(0, 800) : "",
    publishBy: typeof data.publishBy === "string" ? data.publishBy : "",
    deliverableHoldStartedAt: asDate(data.deliverableHoldStartedAt)?.toISOString() ?? null,
    deliverableRecheckedAt: asDate(data.deliverableRecheckedAt)?.toISOString() ?? null,
    deliverableForfeitedAt: asDate(data.deliverableForfeitedAt)?.toISOString() ?? null,
    deliverableForfeitNote: typeof data.deliverableForfeitNote === "string" ? data.deliverableForfeitNote : "",
  };
}

export async function renameSubmissionCampaign(from: string, to: string) {
  const previous = from.trim();
  const next = to.trim();
  if (!previous || !next || previous === next || !affiliateFirebaseConfigured()) return;
  const db = affiliateFirestore();
  const snap = await db.collection("contentSubmissions").where("campaign", "==", previous).get();
  await Promise.all(snap.docs.map((doc) => doc.ref.update({ campaign: next })));
}

export async function loadContentSubmissions(code?: string) {
  if (!affiliateFirebaseConfigured()) return [];
  const normalized = code ? normalizeAffiliateCode(code) : null;
  if (code && !normalized) return [];
  const db = affiliateFirestore();
  const query = normalized ? db.collection("contentSubmissions").where("code", "==", normalized) : db.collection("contentSubmissions");
  const snap = await query.get();
  return snap.docs
    .map((doc) => submissionFrom(doc.id, doc.data()))
    .filter((post): post is ContentSubmission => post != null)
    .sort((left, right) => (right.createdAt ?? "").localeCompare(left.createdAt ?? ""));
}

export async function loadContentSubmission(id: string) {
  if (!affiliateFirebaseConfigured() || !id || id.includes("/")) return null;
  const snap = await affiliateFirestore().collection("contentSubmissions").doc(id).get();
  return submissionFrom(snap.id, snap.data());
}

async function requireOwned(id: string, code: string) {
  const post = await loadContentSubmission(id);
  if (!post || post.code !== code) throw new PostReviewError("missing");
  return post;
}

async function savePostFile(code: string, id: string, file: File, slide = 1) {
  const bucketName = storageBucket();
  if (!bucketName) throw new PostReviewError("storage");
  const kind = postUploadKind(file);
  if (!kind) throw new PostReviewError("file");
  const bytes = Buffer.from(await file.arrayBuffer());
  const limit = kind.video ? VIDEO_BYTES : IMAGE_BYTES;
  if (bytes.length === 0 || bytes.length > limit) throw new PostReviewError("file");
  affiliateFirestore();
  const bucket = getStorage().bucket(bucketName);
  const suffix = slide > 1 && slide <= SLIDE_LIMIT ? `-s${slide}` : "";
  let path = `content-post/${code}/${id}${suffix}.${kind.ext}`;
  const [primaryExists] = await bucket.file(path).exists();
  if (primaryExists) path = `content-post/${code}/${id}${suffix}-${Date.now()}.${kind.ext}`;
  const stored = bucket.file(path);
  const [exists] = await stored.exists();
  if (exists || !contentFilePath(path)) throw new PostReviewError("storage");
  await stored.save(bytes, { contentType: kind.contentType, resumable: false, metadata: { contentType: kind.contentType } });
  return { path, contentType: kind.contentType, name: safeFileName(file.name, path) };
}

function fileRecord(files: StoredPostFile[]) {
  return {
    filePath: files[0]?.path ?? "",
    contentType: files[0]?.contentType ?? "",
    files,
  };
}

function knownFiles(post: ContentSubmission | null): StoredPostFile[] {
  if (!post) return [];
  if (post.files.length) return post.files;
  return post.filePath ? [{ path: post.filePath, contentType: post.contentType, name: safeFileName("", post.filePath) }] : [];
}

function filesAfterLegacyUpload(existing: ContentSubmission | null, stored: StoredPostFile) {
  const current = knownFiles(existing);
  if (current.length > 1) return current.map((file, index) => (index === 0 ? stored : file));
  return [stored];
}

async function saveSlots(code: string, id: string, slots: PostFileSlot[], existing: ContentSubmission | null) {
  if (slots.length > SLIDE_LIMIT) throw new PostReviewError("file");
  const current = knownFiles(existing);
  const saved: StoredPostFile[] = [];
  for (let index = 0; index < slots.length; index += 1) {
    const slot = slots[index];
    if (slot.kind === "upload") {
      saved.push(await savePostFile(code, id, slot.file, index + 1));
      continue;
    }
    const kept = current[slot.index];
    if (!kept || !contentFilePath(kept.path)) throw new PostReviewError("file");
    saved.push(kept);
  }
  return saved;
}

function blankMetrics() {
  return postMetricFields({ likes: null, comments: null, shares: null, saves: null, reach: null, views: null });
}

async function preparedCaption(code: string, value: unknown, format?: string | null) {
  if (!(await agreementAccepted(code))) throw new PostReviewError("invalid");
  const caption = captionText(value);
  if (!caption) throw new PostReviewError("invalid");
  const issue = captionIssue(caption, format);
  if (issue) throw new PostReviewError(issue);
  return caption;
}

export async function submitContentPost(input: { code: string; caption: unknown; file: File | null }) {
  const code = normalizeAffiliateCode(input.code);
  if (!code) throw new PostReviewError("invalid");
  const caption = await preparedCaption(code, input.caption);
  const file = input.file && input.file.size > 0 ? input.file : null;
  if (!file) throw new PostReviewError("file");
  const db = requireDb();
  const standing = await requireStandingTerms(code);
  const ref = db.collection("contentSubmissions").doc();
  const stored = await savePostFile(code, ref.id, file);
  await ref.set({
    code,
    caption,
    filePath: stored.path,
    contentType: stored.contentType,
    files: [stored],
    slideCaptions: [caption],
    batchId: crypto.randomUUID(),
    version: 1,
    submittedAt: new Date(),
    contentStatus: "submitted",
    publicationStatus: null,
    reviewNote: null,
    postUrl: null,
    instagramMediaId: null,
    tiktokVideoId: null,
    verificationNote: null,
    ...blankMetrics(),
    metricsCheckedAt: null,
    createdAt: new Date(),
    reviewedAt: null,
    publishedAt: null,
    ...standing,
  });
  return ref.id;
}

export async function reviseContentPost(input: { id: string; code: string; caption: unknown; file: File | null }) {
  const code = normalizeAffiliateCode(input.code);
  if (!code) throw new PostReviewError("invalid");
  const file = input.file && input.file.size > 0 ? input.file : null;
  const post = await requireOwned(input.id, code);
  const caption = await preparedCaption(code, input.caption, post.format);
  if (!nextContentStatus(post.contentStatus, "revise")) throw new PostReviewError("status");
  const stored = file ? await savePostFile(code, post.id, file) : null;
  const files = stored ? filesAfterLegacyUpload(post, stored) : knownFiles(post);
  const standing = post.viewRateCents == null && post.agreedFeeCents == null ? await requireStandingTerms(code) : null;
  await requireDb().collection("contentSubmissions").doc(post.id).update({
    caption,
    ...(stored ? fileRecord(files) : {}),
    ...(files.length <= 1 ? { slideCaptions: [caption] } : {}),
    ...(standing ?? {}),
    version: Math.min(99, (post.version || 1) + 1),
    submittedAt: new Date(),
    contentStatus: "submitted",
    reviewNote: null,
    ...revisionFields(post),
  });
  return post;
}

function slideCaptionsFor(value: string[] | null, count: number, caption: string, previous: string[]) {
  const source = value ?? (previous.length === count ? previous : count === 1 ? [caption] : [caption, ...Array(count - 1).fill("")]);
  if (value && value.length !== count) throw new PostReviewError("invalid");
  const captions = source.slice(0, count).map((item) => item.replace(/\u0000/g, "").trim());
  while (captions.length < count) captions.push("");
  if (captions.some((text) => text.length > CAPTION_LIMIT)) throw new PostReviewError("invalid");
  return captions;
}

const CAMPAIGN_NAME = /^[A-Za-z0-9][A-Za-z0-9 '&.,-]{0,59}$/;

export function campaignName(value: unknown) {
  if (typeof value !== "string") throw new PostReviewError("campaign");
  const name = value.trim().replace(/\s+/g, " ");
  if (!name) return "";
  if (!CAMPAIGN_NAME.test(name)) throw new PostReviewError("campaign");
  return name;
}

export function assignedCampaignName(value: unknown, assigned: readonly string[]) {
  const name = campaignName(value);
  if (!name) return "";
  const match = assigned.find((item) => item.toLowerCase() === name.toLowerCase());
  if (!match) throw new PostReviewError("campaign");
  return match;
}

export function campaignChangeAllowed(status: ContentStatus) {
  return status === "draft" || status === "submitted" || status === "revision_requested";
}

export function proposedPublishDate(value: unknown) {
  if (value == null || value === "") return "";
  const date = publishDateValue(value);
  if (!date) throw new PostReviewError("date");
  return date;
}

export function revisionOnResubmit(existing: { contentStatus: ContentStatus; version: number; reviewNote: string; reviewedAt: string | null } | null) {
  if (!existing || existing.contentStatus === "draft") return null;
  return { version: existing.version, reviewNote: existing.reviewNote, reviewedAt: existing.reviewedAt };
}

export function appendContentRevision(existing: readonly ContentRevision[], entry: ContentRevision) {
  const next = [
    ...existing,
    {
      version: entry.version,
      reviewNote: entry.reviewNote.trim().slice(0, NOTE_LIMIT),
      reviewedAt: entry.reviewedAt,
    },
  ];
  return next.slice(-20);
}

function campaignFields(campaign: string | null, allowed: readonly string[], mode: "set" | "update") {
  if (campaign == null) return {};
  const name = assignedCampaignName(campaign, allowed);
  if (name) return { campaign: name };
  if (mode === "set") return {};
  return { campaign: FieldValue.delete() };
}

function proposedDateFields(value: string | null) {
  if (value == null) return {};
  const date = proposedPublishDate(value);
  if (!date) return { proposedPublishOn: FieldValue.delete() };
  return { proposedPublishOn: date };
}

function revisionFields(existing: ContentSubmission | null) {
  const entry = revisionOnResubmit(existing);
  if (!existing || !entry) return {};
  return { revisions: appendContentRevision(existing.revisions, entry), reviewedBy: FieldValue.delete() };
}

async function campaignNamesFor(code: string) {
  try {
    const records = await loadMarketingCampaignRecords();
    const posts = await loadContentSubmissions(code);
    return records
      .filter((record) => affiliateCanAttachCampaign(record, code, posts.some((post) => post.contentStatus !== "withdrawn" && post.campaign.trim().toLowerCase() === record.name.toLowerCase())))
      .map((record) => record.name);
  } catch (error) {
    if (error instanceof PostReviewError) throw error;
    throw new PostReviewError("unavailable");
  }
}

function reviewerName(value: unknown) {
  if (typeof value !== "string") return "admin";
  const name = value.trim().slice(0, 120);
  return name || "admin";
}

function storedCampaign(value: unknown) {
  if (typeof value !== "string") return "";
  const name = value.trim().replace(/\s+/g, " ");
  return CAMPAIGN_NAME.test(name) ? name : "";
}

function draftCaption(value: unknown) {
  if (typeof value !== "string") return "";
  const text = value.replace(/\u0000/g, "").trim();
  if (text.length > CAPTION_LIMIT) throw new PostReviewError("invalid");
  return text;
}

function newSubmissionFields(code: string, caption: string, files: StoredPostFile[], status: "draft" | "submitted") {
  return {
    code,
    caption,
    ...fileRecord(files),
    contentStatus: status,
    publicationStatus: null,
    reviewNote: null,
    postUrl: null,
    instagramMediaId: null,
    tiktokVideoId: null,
    verificationNote: null,
    ...blankMetrics(),
    metricsCheckedAt: null,
    createdAt: new Date(),
    reviewedAt: null,
    publishedAt: null,
  };
}

function payFieldsFor(existing: ContentSubmission | null, incoming: LockedPayTerms | null, standing: LockedPayTerms | null) {
  if (existing?.viewRateCents != null) return lockedPayTerms(existing, incoming ?? standingTerms(existing.viewRateCents, existing.maxPayCents, existing.trackingDays, existing.engagementRateCents));
  if (incoming) return incoming;
  if (existing?.agreedFeeCents != null) return { agreedFeeCents: existing.agreedFeeCents };
  return standing;
}

function standingTerms(viewRateCents: number, maxPayCents: number | null, trackingDays: number | null, engagementRateCents: number | null = 0): LockedPayTerms {
  return { viewRateCents, maxPayCents, trackingDays: trackingDays ?? DEFAULT_TRACKING_DAYS, engagementRateCents: engagementRateCents ?? 0 };
}

async function currentPaymentRates() {
  try {
    return await loadPaymentRates();
  } catch {
    return null;
  }
}

async function requirePostingAgreement(code: string, id: string): Promise<PostingAgreement> {
  const trimmed = id.trim();
  if (!trimmed || trimmed.includes("/") || trimmed.length > 128) throw new PostReviewError("agreement");
  const agreement = await loadAffiliateAgreement(trimmed);
  const today = utcAgreementToday();
  if (!agreement || !agreementMatchesPost(agreement, code, trimmed, today)) throw new PostReviewError("agreement");
  const choice = postingAgreement([agreement], today);
  if (!choice) throw new PostReviewError("agreement");
  return choice;
}

async function requireStandingTerms(code: string): Promise<LockedPayTerms> {
  const snap = await requireDb().collection("affiliates").doc(code).get();
  const data = snap.data();
  const rates = await currentPaymentRates();
  const viewRateCents = standingViewRateCents(rates);
  if (viewRateCents == null) throw new PostReviewError("fee");
  return standingTerms(
    viewRateCents,
    deliverableFeeCents(data?.deliverableMaxPayCents),
    trackingDaysOf(data?.deliverableTrackingDays),
    rates ? rateFor(rates, "engagements") : 0,
  );
}

async function ownedBatchPost(id: string, code: string, allowed: ContentStatus[]) {
  if (!id) return null;
  const post = await requireOwned(id, code);
  if (!allowed.includes(post.contentStatus)) throw new PostReviewError("status");
  return post;
}

function assertFormatUploads(format: PostFormat, item: BatchPostInput) {
  if (item.slots) {
    if (format !== "instagram_post" && item.slots.length !== 1) throw new PostReviewError("file");
    if (format === "instagram_post" && (item.slots.length < 1 || item.slots.length > SLIDE_LIMIT)) throw new PostReviewError("file");
  }
  const uploads = item.slots
    ? item.slots.flatMap((slot) => (slot.kind === "upload" ? [slot.file] : []))
    : item.file && item.file.size > 0
      ? [item.file]
      : [];
  if (uploads.some((file) => formatUploadIssue(format, file))) throw new PostReviewError("file");
}

async function filesForBatchItem(code: string, id: string, item: BatchPostInput, existing: ContentSubmission | null) {
  if (item.slots) return saveSlots(code, id, item.slots, existing);
  if (item.file && item.file.size > 0) return filesAfterLegacyUpload(existing, await savePostFile(code, id, item.file));
  return null;
}

export async function saveContentDrafts(input: { code: string; posts: BatchPostInput[] }) {
  const code = normalizeAffiliateCode(input.code);
  if (!code || input.posts.length < 1 || input.posts.length > POST_BATCH_LIMIT) throw new PostReviewError("invalid");
  if (!(await agreementAccepted(code))) throw new PostReviewError("invalid");
  const db = requireDb();
  const allowed = await campaignNamesFor(code);
  const ids: string[] = [];
  for (const item of input.posts) {
    const caption = draftCaption(item.caption);
    const existing = await ownedBatchPost(item.id, code, ["draft"]);
    if (item.slots && item.slots.some((slot) => slot.kind === "existing" && (slot.index < 0 || slot.index >= knownFiles(existing).length))) {
      throw new PostReviewError("file");
    }
    const ref = existing ? db.collection("contentSubmissions").doc(existing.id) : db.collection("contentSubmissions").doc();
    const files = await filesForBatchItem(code, ref.id, item, existing);
    if (existing) {
      await ref.update({
        caption,
        ...(files ? fileRecord(files) : {}),
        contentStatus: "draft",
        ...campaignFields(item.campaign, allowed, "update"),
        ...proposedDateFields(item.proposedPublishOn),
      });
    } else {
      await ref.set({
        ...newSubmissionFields(code, caption, files ?? [], "draft"),
        ...campaignFields(item.campaign, allowed, "set"),
        ...proposedDateFields(item.proposedPublishOn),
      });
    }
    ids.push(ref.id);
  }
  return ids;
}

export async function submitContentBatch(input: { code: string; posts: BatchPostInput[]; termsAccepted: boolean; agreementId: string; postingMonth?: string; campaignPost?: boolean }) {
  const code = normalizeAffiliateCode(input.code);
  if (!code || input.posts.length < 1 || input.posts.length > POST_BATCH_LIMIT) throw new PostReviewError("invalid");
  const db = requireDb();
  const ready: { caption: string; existing: ContentSubmission | null; item: BatchPostInput }[] = [];
  for (const item of input.posts) {
    const existing = await ownedBatchPost(item.id, code, ["draft", "submitted", "revision_requested"]);
    const caption = await preparedCaption(code, item.caption, item.format ?? existing?.format ?? null);
    const offerId = existing?.offerId || item.offerId.trim();
    if (existing?.offerId && item.offerId.trim() && item.offerId.trim() !== existing.offerId) throw new PostReviewError("offer");
    if (existing && !existing.offerId && item.offerId.trim()) throw new PostReviewError("offer");
    const linked = offerId ? await loadMarketingOffer(offerId) : null;
    if (offerId && (!linked || linked.code !== code || linked.status !== "accepted")) throw new PostReviewError("offer");
    const format = (linked ? formatForOfferKind(linked.kind) : null) ?? item.format ?? existing?.format ?? null;
    if (!existing && !format) throw new PostReviewError("invalid");
    if (linked && item.format && item.format !== format) throw new PostReviewError("invalid");
    if (format) assertFormatUploads(format, item);
    const available = knownFiles(existing).length;
    if (item.slideCaptions && item.slots && item.slideCaptions.length !== item.slots.length) throw new PostReviewError("invalid");
    if (item.slots) {
      if (item.slots.length < 1 || item.slots.length > SLIDE_LIMIT) throw new PostReviewError("file");
      if (item.slots.some((slot) => slot.kind === "existing" && (slot.index < 0 || slot.index >= available))) throw new PostReviewError("file");
    } else if (!(item.file && item.file.size > 0) && available < 1) {
      throw new PostReviewError("file");
    }
    ready.push({ caption, existing, item });
  }
  const needsStandingFee = ready.some((entry) => {
    const bound = entry.existing?.offerId || entry.item.offerId.trim();
    return !bound && entry.existing?.viewRateCents == null && entry.existing?.agreedFeeCents == null;
  });
  if (needsStandingFee && !input.termsAccepted) throw new PostReviewError("terms");
  const offerIds = new Set(ready.map((entry) => entry.existing?.offerId || entry.item.offerId.trim()).filter(Boolean));
  if (offerIds.size > 1 || (offerIds.size === 1 && ready.length > 1)) throw new PostReviewError("offer");
  const standing = needsStandingFee ? await requireStandingTerms(code) : null;
  const postedUnder = await requirePostingAgreement(code, input.agreementId);
  const offerBatch = offerIds.size === 1;
  let postingPeriod = "";
  let campaignMode = false;
  if (input.campaignPost && !offerBatch) {
    const name = ready[0]?.item.campaign?.trim() ?? "";
    if (!name || ready.some((entry) => (entry.item.campaign ?? "").trim().toLowerCase() !== name.toLowerCase())) throw new PostReviewError("campaign");
    const records = await loadMarketingCampaignRecords();
    const savedPosts = await loadContentSubmissions(code);
    const record = records.find((item) => item.name.toLowerCase() === name.toLowerCase()) ?? null;
    const hasPost = savedPosts.some((post) => post.contentStatus !== "withdrawn" && post.campaign.trim().toLowerCase() === name.toLowerCase());
    if (!record || !affiliateCanAttachCampaign(record, code, hasPost)) throw new PostReviewError("campaign");
    const exclude = new Set(ready.flatMap((entry) => (entry.existing ? [entry.existing.id] : [])));
    const taken = savedPosts
      .filter((post) => post.campaign.trim().toLowerCase() === name.toLowerCase() && post.contentStatus !== "withdrawn" && post.contentStatus !== "rejected" && !post.agreementId && post.agreementSlot != null && !exclude.has(post.id))
      .map((post) => post.agreementSlot as number);
    const chosen = ready.map((entry) => entry.item.agreementSlot);
    if (new Set(chosen).size !== chosen.length) throw new PostReviewError("requirement");
    const kinds = campaignSlotPlan(record);
    for (const entry of ready) {
      const date = proposedPublishDate(entry.item.proposedPublishOn);
      const issue = campaignPostIssue({
        startsOn: record.startsOn,
        endsOn: record.endsOn,
        postsRequired: kinds.length || record.postsRequired,
        proposedOn: date,
        platform: entry.item.agreementPlatform,
        type: entry.item.agreementPostType,
        format: entry.item.format,
        slot: entry.item.agreementSlot,
        takenSlots: taken,
        kinds,
      });
      if (issue) throw new PostReviewError(issue);
    }
    campaignMode = true;
  }
  if (!offerBatch && !campaignMode) {
    const filed = ready.length === 1 ? ready[0].existing : null;
    const filing = keptAgreementFiling(filed, {
      postingMonth: (input.postingMonth ?? "").trim(),
      agreementSlot: ready[0]?.item.agreementSlot ?? null,
      agreementPlatform: ready[0]?.item.agreementPlatform ?? "",
      agreementPostType: ready[0]?.item.agreementPostType ?? "",
    });
    if (ready[0]) {
      ready[0].item.agreementSlot = filing.agreementSlot;
      ready[0].item.agreementPlatform = filing.agreementPlatform;
      ready[0].item.agreementPostType = filing.agreementPostType;
    }
    const period = filing.postingMonth;
    const slot = postedUnder.months.find((month) => month.period === period);
    if (!slot) throw new PostReviewError("month");
    for (const entry of ready) {
      const date = proposedPublishDate(entry.item.proposedPublishOn) || entry.existing?.proposedPublishOn || "";
      if (!date || date.slice(0, 7) !== slot.period) throw new PostReviewError("date");
    }
    const savedPosts = await loadContentSubmissions(code);
    const exclude = new Set(ready.flatMap((entry) => (entry.existing ? [entry.existing.id] : [])));
    if (slot.limit != null) {
      const used = postsFillingMonth(savedPosts, postedUnder.id, slot.period, exclude);
      if (used + ready.length > slot.limit) throw new PostReviewError("month");
    }
    if (ready.length !== 1 || ready[0]?.item.agreementSlot == null) throw new PostReviewError("requirement");
    const chosen = ready[0].item.agreementSlot;
    const row = agreementSlotRows(
      savedPosts.map((post) => ({ ...post, title: "", reviewNote: post.reviewNote, publicationStatus: post.publicationStatus })),
      postedUnder.id,
      slot.period,
      postedUnder.postTotal,
      postedUnder.mix,
    ).find((item) => item.number === chosen);
    const occupant = row?.post && !exclude.has(row.post.id) ? row.post : null;
    if (!row || occupant) throw new PostReviewError("requirement");
    const slotIssue = slotKindIssue(row, ready[0].item.agreementPlatform, ready[0].item.agreementPostType, ready[0].item.format);
    if (slotIssue) throw new PostReviewError(slotIssue);
    if (postedUnder.mix.length > 0) {
      const chosenKind = ready[0].item;
      const kind = postedUnder.mix.find((item) => item.platform === chosenKind.agreementPlatform && item.type === chosenKind.agreementPostType);
      const format = kind ? agreementKindFormat(kind.platform, kind.type) : null;
      if (!kind || !format || chosenKind.format !== format) throw new PostReviewError("kind");
      const used = kindUsedCount(
        savedPosts.map((post) => ({
          id: post.id,
          agreementId: post.agreementId,
          contentStatus: post.contentStatus,
          offerId: post.offerId,
          publishedAt: post.publishedAt,
          submittedAt: post.submittedAt,
          postingMonth: post.postingMonth,
          format: post.format,
          fileCount: post.files.length || (post.filePath ? 1 : 0),
          agreementPlatform: post.agreementPlatform,
          agreementPostType: post.agreementPostType,
        })),
        postedUnder.id,
        slot.period,
        kind.platform,
        kind.type,
        exclude,
      );
      if (used >= kind.count) throw new PostReviewError("kind");
    }
    postingPeriod = slot.period;
  }
  const engagementRateCents = standing?.engagementRateCents ?? (await currentPaymentRates().then((rates) => (rates ? rateFor(rates, "engagements") : 0)));
  const allowed = await campaignNamesFor(code);
  const freshBatch = crypto.randomUUID();
  const ids: string[] = [];
  for (const entry of ready) {
    const ref = entry.existing ? db.collection("contentSubmissions").doc(entry.existing.id) : db.collection("contentSubmissions").doc();
    const uploaded = await filesForBatchItem(code, ref.id, entry.item, entry.existing);
    const files = uploaded ?? knownFiles(entry.existing);
    if (!files.length) throw new PostReviewError("file");
    const boundOffer = entry.existing?.offerId || entry.item.offerId.trim();
    if (!boundOffer && (postingPeriod || campaignMode)) {
      if (entry.item.agreementPostType === "Carousel" && files.length < 2) throw new PostReviewError("file");
      if (entry.item.agreementPostType === "Image post" && (files.length !== 1 || !files[0]?.contentType.startsWith("image/"))) throw new PostReviewError("file");
    }
    const offer = boundOffer ? await loadMarketingOffer(boundOffer) : null;
    if (boundOffer && (!offer || offer.code !== code || offer.status !== "accepted")) throw new PostReviewError("offer");
    const expectedFormat = offer ? formatForOfferKind(offer.kind) : null;
    const format = expectedFormat ?? entry.item.format ?? entry.existing?.format ?? null;
    if (offer && entry.item.format && entry.item.format !== expectedFormat) throw new PostReviewError("invalid");
    if (format && !filesMatchFormat(format, files)) throw new PostReviewError("file");
    if (offer) {
      const bounds = offerSlideBounds(offer.kind);
      if (!bounds || files.length < bounds.min || files.length > bounds.max) throw new PostReviewError("file");
    }
    const slideCaptions = slideCaptionsFor(entry.item.slideCaptions, files.length, entry.caption, entry.existing?.slideCaptions ?? []);
    const payFields = payFieldsFor(entry.existing, offer ? standingTerms(offer.amountCents, offer.maxPayCents, offer.trackingDays, engagementRateCents) : null, standing);
    if (!payFields) throw new PostReviewError("fee");
    const reviewMeta = {
      slideCaptions,
      ...(format ? { format } : {}),
      batchId: entry.existing?.batchId || freshBatch,
      version: entry.existing && entry.existing.contentStatus !== "draft" ? Math.min(99, (entry.existing.version || 1) + 1) : 1,
      submittedAt: new Date(),
      ...payFields,
      ...(offer
        ? {
            offerId: offer.id,
            offerKind: offer.kind,
            offerBrief: offer.brief,
            publishBy: offer.publishBy,
          }
        : {}),
    };
    const savedCampaign = offer?.campaign
      ? { campaign: offer.campaign }
      : campaignFields(entry.item.campaign, allowed, entry.existing ? "update" : "set");
    const extras = {
      ...savedCampaign,
      ...proposedDateFields(entry.item.proposedPublishOn),
      ...revisionFields(entry.existing),
      ...(campaignMode
        ? {
            agreementSlot: entry.item.agreementSlot,
            agreementPlatform: entry.item.agreementPlatform,
            agreementPostType: entry.item.agreementPostType,
            ...(entry.existing ? { postingMonth: FieldValue.delete(), agreementId: FieldValue.delete(), agreementLabel: FieldValue.delete() } : {}),
          }
        : {
            agreementId: postedUnder.id,
            agreementLabel: postedUnder.label,
            ...(postingPeriod ? { postingMonth: postingPeriod, agreementSlot: entry.item.agreementSlot, agreementPlatform: entry.item.agreementPlatform, agreementPostType: entry.item.agreementPostType } : {}),
          }),
    };
    if (offer) {
      await db.runTransaction(async (tx) => {
        const offerSnap = await tx.get(db.collection("marketingOffers").doc(offer.id));
        const siblings = await tx.get(db.collection("contentSubmissions").where("offerId", "==", offer.id));
        const others = siblings.docs.filter((doc) => doc.id !== ref.id);
        if (others.some((doc) => {
          const status = doc.data().contentStatus;
          return status !== "withdrawn" && status !== "rejected";
        })) throw new PostReviewError("offer");
        for (const doc of others) {
          const payment = await tx.get(db.collection("deliverablePayments").doc(doc.id));
          if (payment.exists) throw new PostReviewError("offer");
        }
        const fresh = offerSnap.data();
        if (fresh?.status !== "accepted" || normalizeAffiliateCode(fresh.code) !== code) throw new PostReviewError("offer");
        const freshRate = deliverableFeeCents(fresh?.amountCents);
        const freshPay = freshRate == null ? null : payFieldsFor(entry.existing, standingTerms(freshRate, deliverableFeeCents(fresh?.maxPayCents), trackingDaysOf(fresh?.trackingDays), engagementRateCents), null);
        if (!freshPay) throw new PostReviewError("fee");
        const saved = { ...reviewMeta, ...freshPay };
        if (entry.existing) {
          tx.update(ref, {
            caption: entry.caption,
            ...fileRecord(files),
            ...saved,
            contentStatus: "submitted",
            publicationStatus: null,
            reviewNote: null,
            reviewedAt: null,
            ...extras,
          });
        } else {
          tx.set(ref, { ...newSubmissionFields(code, entry.caption, files, "submitted"), ...saved, ...extras });
        }
      });
    } else if (entry.existing) {
      await ref.update({
        caption: entry.caption,
        ...fileRecord(files),
        ...reviewMeta,
        contentStatus: "submitted",
        publicationStatus: null,
        reviewNote: null,
        reviewedAt: null,
        ...extras,
      });
    } else {
      await ref.set({ ...newSubmissionFields(code, entry.caption, files, "submitted"), ...reviewMeta, ...extras });
    }
    ids.push(ref.id);
  }
  return ids;
}

export async function assignPostCampaign(input: { id: string; code: string; campaign: unknown }) {
  const code = normalizeAffiliateCode(input.code);
  if (!code) throw new PostReviewError("invalid");
  const post = await requireOwned(input.id, code);
  if (post.offerId) throw new PostReviewError("status");
  if (!campaignChangeAllowed(post.contentStatus)) throw new PostReviewError("status");
  const allowed = await campaignNamesFor(code);
  await requireDb().collection("contentSubmissions").doc(post.id).update(campaignFields(typeof input.campaign === "string" ? input.campaign : "", allowed, "update"));
}

export async function withdrawContentPost(input: { id: string; code: string }) {
  const code = normalizeAffiliateCode(input.code);
  if (!code) throw new PostReviewError("invalid");
  const post = await requireOwned(input.id, code);
  const mates = (await carouselMates(post)).filter((item) => item.code === code && item.contentStatus === "submitted");
  if (!mates.length) throw new PostReviewError("status");
  const reviewedAt = new Date();
  await Promise.all(mates.map((item) => requireDb().collection("contentSubmissions").doc(item.id).update({
    contentStatus: "withdrawn",
    reviewedAt,
  })));
  return post;
}

function carouselSignature(post: ContentSubmission) {
  if (post.files.length < 2) return "";
  const names = post.files.map((file) => file.name || file.path).join("\n");
  return names ? `${post.caption}\n${names}` : "";
}

async function carouselMates(post: ContentSubmission) {
  const signature = carouselSignature(post);
  if (!signature) return [post];
  const posts = await loadContentSubmissions(post.code);
  const mates = posts.filter((item) => carouselSignature(item) === signature);
  return mates.length ? mates : [post];
}

export function reviewableStatus(status: ContentStatus, step: "approve" | "request" | "reject") {
  if (status === "submitted" || status === "revision_requested") return true;
  return step !== "approve" && status === "approved";
}

async function review(id: string, step: "approve" | "request" | "reject", note: unknown, reviewer: unknown) {
  const post = await loadContentSubmission(id);
  if (!post) throw new PostReviewError("missing");
  const reviewNote = step === "approve" ? null : reviewNoteText(note);
  if (step !== "approve" && !reviewNote) throw new PostReviewError("note");
  const status = step === "approve" ? "approved" : step === "request" ? "revision_requested" : "rejected";
  const mates = (await carouselMates(post)).filter((item) => reviewableStatus(item.contentStatus, step));
  if (!mates.length) throw new PostReviewError("status");
  const reviewedAt = new Date();
  const reviewedBy = reviewerName(reviewer);
  const keptPublished = step === "request" && keepsPublishedOnNote(post.contentStatus, post.publicationStatus);
  await Promise.all(mates.map((item) => {
    const stayPublished = step === "request" && keepsPublishedOnNote(item.contentStatus, item.publicationStatus);
    const ref = requireDb().collection("contentSubmissions").doc(item.id);
    const adminRequests = reviewNote
      ? storedAdminRequests(nextAdminRequests(item.adminRequests, item.liveFixNote || item.reviewNote, item.reviewedAt, item.reviewedBy, {
        note: reviewNote,
        at: reviewedAt.toISOString(),
        by: reviewedBy,
      }))
      : item.adminRequests;
    if (stayPublished && reviewNote) {
      return ref.update({
        ...liveFixFollowUp(item.publicationStatus, item.liveFixNote),
        liveFixNote: reviewNote,
        reviewNote,
        reviewedAt,
        reviewedBy,
        adminRequests,
      });
    }
    return ref.update({
      contentStatus: status,
      publicationStatus: step === "approve" ? "awaiting_publication" : null,
      reviewNote,
      reviewedAt,
      reviewedBy,
      liveFixNote: FieldValue.delete(),
      ...(reviewNote ? { adminRequests } : {}),
    });
  }));
  return { ...post, keptPublished };
}

export function approveContentPost(id: string, reviewer: unknown) {
  return review(id, "approve", null, reviewer);
}

export function requestContentChange(id: string, note: unknown, reviewer: unknown) {
  return review(id, "request", note, reviewer);
}

export function rejectContentPost(id: string, note: unknown, reviewer: unknown) {
  return review(id, "reject", note, reviewer);
}

async function instagramPages(code: string) {
  try {
    const secrets = await loadConnectionSecrets(code);
    const linked = secrets.flatMap((secret) => (secret.network === "facebook" ? secret.pages.filter((page) => page.instagramAccountId).map((page) => ({ ...page, sourceNetwork: "facebook" as const })) : []));
    const direct = secrets.flatMap((secret) => (secret.network === "instagram" ? [{
      accountId: secret.accountId,
      accountName: secret.accountName,
      accessToken: secret.accessToken,
      instagramAccountId: secret.accountId,
      instagramAccountName: secret.accountName,
      sourceNetwork: "instagram" as const,
    }] : []));
    return [...linked, ...direct];
  } catch (error) {
    if (error instanceof SocialError && error.code === "expired") throw error;
    if (error instanceof SocialError) throw new PostReviewError("unavailable");
    throw error;
  }
}

async function rememberInstagramReconnect(code: string, pages: ReadonlyArray<{ sourceNetwork?: "facebook" | "instagram" }>, needed: boolean) {
  const networks = new Set<"facebook" | "instagram">();
  for (const page of pages) networks.add(page.sourceNetwork === "instagram" ? "instagram" : "facebook");
  await Promise.all([...networks].map((network) => markSocialReconnect(code, network, needed)));
}

async function finishVerification(id: string, code: string, url: string) {
  const ref = requireDb().collection("contentSubmissions").doc(id);
  let pages: Awaited<ReturnType<typeof instagramPages>> = [];
  try {
    pages = await instagramPages(code);
    if (pages.length === 0) {
      await ref.update({ publicationStatus: "verification_failed", verificationNote: verificationFailureNote("not_connected"), instagramMediaId: null });
      return "verification_failed" as const;
    }
    const posts = (await Promise.all(pages.map((page) => fetchInstagramMedia(page)))).flat();
    const saved = await loadContentSubmission(id);
    const match = matchInstagramPost(url, code, posts, saved?.caption ?? "");
    if (!match.ok) {
      await ref.update({ publicationStatus: "verification_failed", verificationNote: verificationFailureNote(match.reason), instagramMediaId: null });
      return "verification_failed" as const;
    }
    const media = await instagramDirectRead(pages, match.mediaId);
    if (!media) {
      await ref.update({ publicationStatus: "verification_failed", verificationNote: verificationFailureNote("unavailable"), instagramMediaId: null });
      return "verification_failed" as const;
    }
    await ref.update({
      publicationStatus: "tracking_active",
      verificationNote: null,
      instagramMediaId: match.mediaId,
      ...importedMetrics(media),
      deliverableHoldStartedAt: new Date(),
      deliverableRecheckedAt: FieldValue.delete(),
      deliverableForfeitedAt: FieldValue.delete(),
      deliverableForfeitNote: FieldValue.delete(),
    });
    await rememberInstagramReconnect(code, pages, false);
    return "tracking_active" as const;
  } catch (error) {
    if (error instanceof SocialError && error.code === "expired") {
      await rememberInstagramReconnect(code, pages, true);
    }
    await ref.update({ publicationStatus: "verification_failed", verificationNote: verificationFailureNote("unavailable"), instagramMediaId: null });
    if (!(error instanceof SocialError) && !(error instanceof PostReviewError)) {
      console.error("[affiliate] instagram post check failed", error instanceof Error ? error.message : "unknown");
    }
    return "verification_failed" as const;
  }
}

export async function submitLiveInstagramUrl(input: { id: string; code: string; url: unknown }) {
  const code = normalizeAffiliateCode(input.code);
  if (!code) throw new PostReviewError("invalid");
  const post = await requireOwned(input.id, code);
  const url = liveLinkFor(post.format, input.url);
  if (!url) throw new PostReviewError("url");
  const waitingOnManual = awaitsManualLinkCheck(post.format) && post.publicationStatus === "verification_pending";
  const fixingLive = keepsPublishedOnNote(post.contentStatus, post.publicationStatus) && Boolean(post.liveFixNote);
  if (!canPasteLiveUrl(post.contentStatus, post.publicationStatus) && !waitingOnManual && !fixingLive) throw new PostReviewError("status");
  await requireDb().collection("contentSubmissions").doc(post.id).update({
    postUrl: url,
    publicationStatus: "verification_pending",
    verificationNote: null,
    instagramMediaId: FieldValue.delete(),
    tiktokVideoId: FieldValue.delete(),
    ...livePublicationFields(post),
    ...(fixingLive ? {} : { liveFixNote: FieldValue.delete() }),
  });
  let publicationStatus: "verification_pending" | "verification_failed" | "tracking_active";
  if (post.format === "tiktok") publicationStatus = await finishTikTokVerification(post.id, code, url);
  else if (post.format === "facebook_post" || post.format === "facebook_reel" || post.format === "facebook_video") publicationStatus = await finishFacebookVerification(post.id, code, url);
  else if (post.format === "youtube_short" || post.format === "youtube_video") publicationStatus = await finishYouTubeVerification(post.id, code, url);
  else if (post.format === "youtube_post") publicationStatus = await finishYouTubeCommunityVerification(post.id, code, url);
  else if (awaitsManualLinkCheck(post.format)) publicationStatus = "verification_pending";
  else publicationStatus = await finishVerification(post.id, code, url);
  if (fixingLive && publicationStatus === "tracking_active") {
    await requireDb().collection("contentSubmissions").doc(post.id).update({
      publicationStatus: "verification_pending",
      liveFixNote: post.liveFixNote,
    });
    publicationStatus = "verification_pending";
  }
  return { ...post, postUrl: url, publicationStatus };
}

export async function markContentChecked(id: string) {
  const post = await loadContentSubmission(id);
  if (!post) throw new PostReviewError("missing");
  const manualWaiting = awaitsManualLinkCheck(post.format) && post.publicationStatus === "verification_pending";
  const changeReview = Boolean(post.liveFixNote) && (post.publicationStatus === "verification_pending" || post.publicationStatus === "verification_failed");
  if (post.publicationStatus !== "verification_failed" && !manualWaiting && !changeReview) throw new PostReviewError("status");
  const keepImported = changeReview && post.metricsSource === "automatic";
  await requireDb().collection("contentSubmissions").doc(post.id).update({
    publicationStatus: "tracking_active",
    verificationNote: changeReview ? "An admin checked this update." : "An admin checked this link.",
    liveFixNote: FieldValue.delete(),
    ...(keepImported ? {} : {
      instagramMediaId: null,
      ...blankMetrics(),
      metricsSource: null,
      metricsRecordedAt: null,
      metricsCheckedAt: null,
      metricChange: FieldValue.delete(),
    }),
    deliverableHoldStartedAt: new Date(),
    deliverableRecheckedAt: FieldValue.delete(),
    deliverableForfeitedAt: FieldValue.delete(),
    deliverableForfeitNote: FieldValue.delete(),
  });
  return post;
}

async function instagramDirectRead(pages: Awaited<ReturnType<typeof instagramPages>>, mediaId: string) {
  for (const page of pages) {
    const media = await readInstagramMedia(page, mediaId);
    if (media) return media;
  }
  return null;
}

async function facebookDirectCounts(pages: Parameters<typeof readFacebookPost>[0][], postId: string): Promise<TrackedCounts | null> {
  for (const page of pages) {
    const read = await readFacebookPost(page, postId);
    const counts = read ? trackedCounts(read) : null;
    if (counts) return counts;
  }
  return null;
}

async function tiktokDirectCounts(connection: TikTokConnectionSecret, videoId: string): Promise<TrackedCounts | null> {
  const queried = await queryTikTokVideos(connection, [videoId]);
  const video = queried.find((item) => item.id === videoId);
  return video ? trackedCounts(video) : null;
}

async function writeFreshMetrics(post: ContentSubmission) {
  try {
    const wrote = await writeNetworkMetrics(post);
    if (post.format !== "snapchat_spotlight" && post.format !== "snapchat_story") await writePaidViews(post);
    return wrote;
  } catch (error) {
    if (error instanceof SocialError && error.code === "expired") {
      const network = post.format === "tiktok" ? "tiktok" : post.format === "youtube_short" || post.format === "youtube_video" || post.format === "youtube_post" ? "youtube" : post.format === "snapchat_spotlight" || post.format === "snapchat_story" ? "snapchat" : "facebook";
      await markSocialReconnect(post.code, network, true);
      return false;
    }
    throw error;
  }
}

async function writeNetworkMetrics(post: ContentSubmission) {
  if (post.format === "tiktok") return await writeTikTokPostMetrics(post);
  if (post.format === "facebook_post" || post.format === "facebook_reel" || post.format === "facebook_video") return await writeFacebookPostMetrics(post);
  if (post.format === "youtube_short" || post.format === "youtube_video") return await writeYouTubePostMetrics(post);
  if (post.format === "youtube_post") return await writeYouTubeCommunityMetrics(post);
  if (post.format === "snapchat_spotlight" || post.format === "snapchat_story") return await writeSnapchatPostMetrics(post);
  if (awaitsManualLinkCheck(post.format)) return false;
  return await writeInstagramPostMetrics(post);
}

async function writePaidViews(post: ContentSubmission) {
  const network = adsNetworkForFormat(post.format);
  if (!network) return;
  try {
    const paidViews = await refreshPaidViews(post.code, network, {
      format: post.format,
      postUrl: post.postUrl,
      instagramMediaId: post.instagramMediaId,
      tiktokVideoId: post.tiktokVideoId,
    });
    await requireDb().collection("contentSubmissions").doc(post.id).update({ paidViews });
  } catch (error) {
    console.error("[affiliate] paid views refresh failed", error instanceof Error ? error.name : "unknown");
  }
}

function importedMetrics(metrics: PostMetrics) {
  return {
    ...postMetricFields(metrics),
    metricsSource: "automatic" as const,
    metricsRecordedAt: new Date(),
    metricsCheckedAt: new Date(),
    metricChange: FieldValue.delete(),
  };
}

export function connectionMissedCheck() {
  return { metricsCheckedAt: new Date() };
}

async function finishTikTokVerification(id: string, code: string, url: string) {
  const ref = requireDb().collection("contentSubmissions").doc(id);
  try {
    const secrets = await loadConnectionSecrets(code);
    const connection = secrets.find((item): item is TikTokConnectionSecret => item.network === "tiktok");
    if (!connection) return "verification_pending" as const;
    const current = await currentTikTokConnection(connection);
    const videos = await fetchTikTokPosts(current);
    const resolved = await resolveTikTokVideoUrl(url);
    const match = selectTikTokUpdate({ videoId: null, postUrl: resolved ?? url, videos });
    if (!match) {
      await ref.update({ publicationStatus: "verification_failed", verificationNote: verificationFailureNote("not_found"), tiktokVideoId: null });
      await markSocialReconnect(code, "tiktok", false);
      return "verification_failed" as const;
    }
    if (!captionHasBrandTag(match.video.caption)) {
      await ref.update({ publicationStatus: "verification_failed", verificationNote: verificationFailureNote("missing_tag"), tiktokVideoId: match.videoId });
      await markSocialReconnect(code, "tiktok", false);
      return "verification_failed" as const;
    }
    const saved = await loadContentSubmission(id);
    if (!captionHasAd(match.video.caption) && !captionHasAd(saved?.caption ?? "")) {
      await ref.update({ publicationStatus: "verification_failed", verificationNote: verificationFailureNote("missing_disclosure"), tiktokVideoId: match.videoId });
      await markSocialReconnect(code, "tiktok", false);
      return "verification_failed" as const;
    }
    const counts = await tiktokDirectCounts(current, match.videoId);
    if (!counts) {
      await ref.update({ publicationStatus: "verification_failed", verificationNote: verificationFailureNote("unavailable"), tiktokVideoId: match.videoId });
      await markSocialReconnect(code, "tiktok", false);
      return "verification_failed" as const;
    }
    await ref.update({
      publicationStatus: "tracking_active",
      verificationNote: null,
      postUrl: resolved ?? url,
      tiktokVideoId: match.videoId,
      ...importedMetrics(counts),
      deliverableHoldStartedAt: new Date(),
      deliverableRecheckedAt: FieldValue.delete(),
      deliverableForfeitedAt: FieldValue.delete(),
      deliverableForfeitNote: FieldValue.delete(),
    });
    await markSocialReconnect(code, "tiktok", false);
    return "tracking_active" as const;
  } catch (error) {
    if (error instanceof SocialError && error.code === "expired") {
      await markSocialReconnect(code, "tiktok", true);
    }
    await ref.update({ publicationStatus: "verification_pending", verificationNote: verificationFailureNote("not_connected"), tiktokVideoId: null });
    if (!(error instanceof SocialError)) {
      console.error("[affiliate] tiktok post check failed", error instanceof Error ? error.message : "unknown");
    }
    return "verification_pending" as const;
  }
}

async function finishFacebookVerification(id: string, code: string, url: string) {
  const ref = requireDb().collection("contentSubmissions").doc(id);
  try {
    const secrets = await loadConnectionSecrets(code);
    const pages = secrets.flatMap((secret) => (secret.network === "facebook" ? secret.pages : []));
    const profile = facebookProfileLogin(secrets);
    if (pages.length === 0 && !profile) return "verification_pending" as const;
    const pagePosts = pages.length === 0 ? [] : (await Promise.all(pages.map((page) => facebookPagePosts(page)))).flat();
    const profilePosts = profile ? await facebookProfileFeed(profile) : [];
    const posts = [...pagePosts, ...profilePosts];
    const savedForMatch = await loadContentSubmission(id);
    const lookupUrl = (await resolveFacebookWatchUrl(url)) ?? url;
    const match = selectFacebookUpdate({ postUrl: lookupUrl, posts }) ?? selectFacebookCaption({ caption: savedForMatch?.caption ?? "", posts });
    if (!match) {
      const profiles = pages.length === 0 ? [true] : await Promise.all(pages.map((page) => facebookAccountIsProfile(page)));
      if (profiles.every(Boolean)) {
        const saved = await loadContentSubmission(id);
        const caption = saved?.caption ?? "";
        if (!captionHasFacebookChoice(caption)) {
          await ref.update({ publicationStatus: "verification_failed", verificationNote: verificationFailureNote("missing_tag", "facebook_post") });
          await markSocialReconnect(code, "facebook", false);
          return "verification_failed" as const;
        }
        if (!captionHasAd(caption)) {
          await ref.update({ publicationStatus: "verification_failed", verificationNote: verificationFailureNote("missing_disclosure") });
          await markSocialReconnect(code, "facebook", false);
          return "verification_failed" as const;
        }
        await ref.update({
          publicationStatus: "tracking_active",
          verificationNote: null,
          deliverableHoldStartedAt: new Date(),
          deliverableRecheckedAt: FieldValue.delete(),
          deliverableForfeitedAt: FieldValue.delete(),
          deliverableForfeitNote: FieldValue.delete(),
        });
        await markSocialReconnect(code, "facebook", false);
        return "tracking_active" as const;
      }
      await ref.update({ publicationStatus: "verification_failed", verificationNote: verificationFailureNote("not_found") });
      await markSocialReconnect(code, "facebook", false);
      return "verification_failed" as const;
    }
    if (!captionHasFacebookChoice(match.caption, match.tagIds ?? [])) {
      await ref.update({ publicationStatus: "verification_failed", verificationNote: verificationFailureNote("missing_tag", "facebook_post") });
      await markSocialReconnect(code, "facebook", false);
      return "verification_failed" as const;
    }
    const saved = savedForMatch ?? await loadContentSubmission(id);
    if (!captionHasAd(match.caption) && !captionHasAd(saved?.caption ?? "")) {
      await ref.update({ publicationStatus: "verification_failed", verificationNote: verificationFailureNote("missing_disclosure") });
      await markSocialReconnect(code, "facebook", false);
      return "verification_failed" as const;
    }
    const fromProfile = profilePosts.some((post) => post.id === match.id);
    const counts = (fromProfile ? trackedCounts(match) : await facebookDirectCounts(pages, match.id)) ?? trackedCounts(match);
    if (!counts) {
      await ref.update({ publicationStatus: "verification_failed", verificationNote: verificationFailureNote("unavailable") });
      await markSocialReconnect(code, "facebook", false);
      return "verification_failed" as const;
    }
    await ref.update({
      publicationStatus: "tracking_active",
      verificationNote: null,
      ...importedMetrics(counts),
      deliverableHoldStartedAt: new Date(),
      deliverableRecheckedAt: FieldValue.delete(),
      deliverableForfeitedAt: FieldValue.delete(),
      deliverableForfeitNote: FieldValue.delete(),
    });
    await markSocialReconnect(code, "facebook", false);
    return "tracking_active" as const;
  } catch (error) {
    if (error instanceof SocialError && error.code === "expired") await markSocialReconnect(code, "facebook", true);
    await ref.update({ publicationStatus: "verification_pending", verificationNote: verificationFailureNote("not_connected") });
    if (!(error instanceof SocialError)) console.error("[affiliate] facebook post check failed", error instanceof Error ? error.message : "unknown");
    return "verification_pending" as const;
  }
}

function facebookProfileLogin(secrets: Awaited<ReturnType<typeof loadConnectionSecrets>>) {
  for (const secret of secrets) {
    if (secret.network !== "facebook" || !secret.profileAccessToken || !secret.profileAccountId) continue;
    return {
      accountId: secret.profileAccountId,
      accountName: secret.profileAccountName || secret.profileAccountId,
      accessToken: secret.profileAccessToken,
    };
  }
  return null;
}

async function facebookProfileFeed(profile: { accountId: string; accountName: string; accessToken: string }) {
  try {
    return await fetchFacebookProfilePosts(profile);
  } catch (error) {
    if (error instanceof SocialError && error.code === "expired") throw error;
    return [];
  }
}

async function facebookPagePosts(page: Parameters<typeof fetchFacebookPosts>[0]) {
  const [feed, videos] = await Promise.all([
    fetchFacebookPosts(page).catch((error) => {
      if (error instanceof SocialError && error.code === "expired") throw error;
      return [];
    }),
    fetchFacebookVideos(page).catch((error) => {
      if (error instanceof SocialError && error.code === "expired") throw error;
      return [];
    }),
  ]);
  return [...feed, ...videos];
}

function youtubeCommunityId(url: string) {
  const canonical = youtubeCommunityUrl(url);
  if (!canonical) return null;
  return new URL(canonical).pathname.split("/").filter(Boolean)[1] ?? null;
}

async function finishYouTubeCommunityVerification(id: string, code: string, url: string) {
  const ref = requireDb().collection("contentSubmissions").doc(id);
  const postId = youtubeCommunityId(url);
  if (!postId) return "verification_pending" as const;
  try {
    const secrets = await loadConnectionSecrets(code);
    const connection = secrets.find((item): item is YouTubeConnectionSecret => item.network === "youtube");
    if (!connection) return "verification_pending" as const;
    const current = await currentYouTubeConnection(connection);
    const community = await readYouTubeCommunityPost(current.accessToken, postId);
    if (!community) {
      await markSocialReconnect(code, "youtube", false);
      return "verification_pending" as const;
    }
    if (!captionHasBrandTag(community.caption)) {
      await ref.update({ publicationStatus: "verification_failed", verificationNote: verificationFailureNote("missing_tag") });
      await markSocialReconnect(code, "youtube", false);
      return "verification_failed" as const;
    }
    const saved = await loadContentSubmission(id);
    if (!captionHasAd(community.caption) && !captionHasAd(saved?.caption ?? "")) {
      await ref.update({ publicationStatus: "verification_failed", verificationNote: verificationFailureNote("missing_disclosure") });
      await markSocialReconnect(code, "youtube", false);
      return "verification_failed" as const;
    }
    await ref.update({
      publicationStatus: "tracking_active",
      verificationNote: null,
      ...importedMetrics({ likes: null, comments: null, shares: null, saves: null, reach: null, views: null }),
      deliverableHoldStartedAt: new Date(),
      deliverableRecheckedAt: FieldValue.delete(),
      deliverableForfeitedAt: FieldValue.delete(),
      deliverableForfeitNote: FieldValue.delete(),
    });
    await markSocialReconnect(code, "youtube", false);
    return "tracking_active" as const;
  } catch (error) {
    if (error instanceof SocialError && error.code === "expired") await markSocialReconnect(code, "youtube", true);
    await ref.update({ publicationStatus: "verification_pending", verificationNote: verificationFailureNote("not_connected") });
    if (!(error instanceof SocialError)) console.error("[affiliate] youtube community post check failed", error instanceof Error ? error.message : "unknown");
    return "verification_pending" as const;
  }
}

async function writeYouTubeCommunityMetrics(post: ContentSubmission) {
  const postId = post.postUrl ? youtubeCommunityId(post.postUrl) : null;
  if (!postId) return false;
  const secrets = await loadConnectionSecrets(post.code);
  const connection = secrets.find((item): item is YouTubeConnectionSecret => item.network === "youtube");
  if (!connection) {
    await requireDb().collection("contentSubmissions").doc(post.id).update(connectionMissedCheck());
    return false;
  }
  const current = await currentYouTubeConnection(connection);
  await readYouTubeCommunityPost(current.accessToken, postId);
  await requireDb().collection("contentSubmissions").doc(post.id).update({ metricsCheckedAt: new Date() });
  await markSocialReconnect(post.code, "youtube", false);
  return false;
}

async function finishYouTubeVerification(id: string, code: string, url: string) {
  const ref = requireDb().collection("contentSubmissions").doc(id);
  const videoId = youtubeVideoId(url);
  if (!videoId) {
    await ref.update({ publicationStatus: "verification_failed", verificationNote: verificationFailureNote("not_found") });
    return "verification_failed" as const;
  }
  try {
    const secrets = await loadConnectionSecrets(code);
    const connection = secrets.find((item): item is YouTubeConnectionSecret => item.network === "youtube");
    if (!connection) return "verification_pending" as const;
    const current = await currentYouTubeConnection(connection);
    const video = await readYouTubeVideo(current.accessToken, videoId);
    if (!video || video.channelId !== current.accountId) {
      await ref.update({ publicationStatus: "verification_failed", verificationNote: verificationFailureNote("not_found") });
      await markSocialReconnect(code, "youtube", false);
      return "verification_failed" as const;
    }
    if (!captionHasBrandTag(video.caption)) {
      await ref.update({ publicationStatus: "verification_failed", verificationNote: verificationFailureNote("missing_tag") });
      await markSocialReconnect(code, "youtube", false);
      return "verification_failed" as const;
    }
    const saved = await loadContentSubmission(id);
    if (!captionHasAd(video.caption) && !captionHasAd(saved?.caption ?? "")) {
      await ref.update({ publicationStatus: "verification_failed", verificationNote: verificationFailureNote("missing_disclosure") });
      await markSocialReconnect(code, "youtube", false);
      return "verification_failed" as const;
    }
    await ref.update({
      publicationStatus: "tracking_active",
      verificationNote: null,
      ...importedMetrics({
        likes: video.likes,
        comments: video.comments,
        shares: null,
        saves: null,
        reach: null,
        views: video.views,
      }),
      deliverableHoldStartedAt: new Date(),
      deliverableRecheckedAt: FieldValue.delete(),
      deliverableForfeitedAt: FieldValue.delete(),
      deliverableForfeitNote: FieldValue.delete(),
    });
    await markSocialReconnect(code, "youtube", false);
    return "tracking_active" as const;
  } catch (error) {
    if (error instanceof SocialError && error.code === "expired") await markSocialReconnect(code, "youtube", true);
    await ref.update({ publicationStatus: "verification_pending", verificationNote: verificationFailureNote("not_connected") });
    if (!(error instanceof SocialError)) console.error("[affiliate] youtube post check failed", error instanceof Error ? error.message : "unknown");
    return "verification_pending" as const;
  }
}

async function writeFacebookPostMetrics(post: ContentSubmission) {
  if (!post.postUrl) return false;
  const secrets = await loadConnectionSecrets(post.code);
  const pages = secrets.flatMap((secret) => (secret.network === "facebook" ? secret.pages : []));
  const profile = facebookProfileLogin(secrets);
  if (pages.length === 0 && !profile) {
    await requireDb().collection("contentSubmissions").doc(post.id).update(connectionMissedCheck());
    return false;
  }
  const pagePosts = pages.length === 0 ? [] : (await Promise.all(pages.map((page) => facebookPagePosts(page)))).flat();
  const profilePosts = profile ? await facebookProfileFeed(profile) : [];
  const posts = [...pagePosts, ...profilePosts];
  const lookupUrl = (await resolveFacebookWatchUrl(post.postUrl)) ?? post.postUrl;
  const match = selectFacebookUpdate({ postUrl: lookupUrl, posts }) ?? selectFacebookCaption({ caption: post.caption, posts });
  const fromProfile = match ? profilePosts.some((item) => item.id === match.id) : false;
  const counts = !match ? null : (fromProfile ? trackedCounts(match) : await facebookDirectCounts(pages, match.id)) ?? trackedCounts(match);
  if (!counts) {
    await requireDb().collection("contentSubmissions").doc(post.id).update({ metricsCheckedAt: new Date() });
    await markSocialReconnect(post.code, "facebook", false);
    return false;
  }
  await requireDb().collection("contentSubmissions").doc(post.id).update(importedMetrics(counts));
  await markSocialReconnect(post.code, "facebook", false);
  return true;
}

async function writeSnapchatPostMetrics(post: ContentSubmission) {
  if (!post.postUrl) return false;
  const kind = post.format === "snapchat_story" ? "story" : "spotlight";
  const secrets = await loadConnectionSecrets(post.code);
  const connection = secrets.find((item): item is SnapchatConnectionSecret => item.network === "snapchat");
  if (!connection) {
    await requireDb().collection("contentSubmissions").doc(post.id).update(connectionMissedCheck());
    return false;
  }
  const current = await currentSnapchatConnection(connection);
  const counts = await readSnapchatPost(current, post.postUrl, kind);
  if (!counts) {
    await requireDb().collection("contentSubmissions").doc(post.id).update({ metricsCheckedAt: new Date() });
    await markSocialReconnect(post.code, "snapchat", false);
    return false;
  }
  await requireDb().collection("contentSubmissions").doc(post.id).update({ ...importedMetrics(counts), paidViews: counts.paidViews });
  await markSocialReconnect(post.code, "snapchat", false);
  return true;
}

async function writeYouTubePostMetrics(post: ContentSubmission) {
  const videoId = post.postUrl ? youtubeVideoId(post.postUrl) : null;
  if (!videoId) return false;
  const secrets = await loadConnectionSecrets(post.code);
  const connection = secrets.find((item): item is YouTubeConnectionSecret => item.network === "youtube");
  if (!connection) {
    await requireDb().collection("contentSubmissions").doc(post.id).update(connectionMissedCheck());
    return false;
  }
  const current = await currentYouTubeConnection(connection);
  const video = await readYouTubeVideo(current.accessToken, videoId);
  if (!video || video.channelId !== current.accountId) {
    await requireDb().collection("contentSubmissions").doc(post.id).update({ metricsCheckedAt: new Date() });
    await markSocialReconnect(post.code, "youtube", false);
    return false;
  }
  await requireDb().collection("contentSubmissions").doc(post.id).update(importedMetrics({
    likes: video.likes,
    comments: video.comments,
    shares: null,
    saves: null,
    reach: null,
    views: video.views,
  }));
  await markSocialReconnect(post.code, "youtube", false);
  return true;
}

async function writeTikTokPostMetrics(post: ContentSubmission) {
  if (!post.tiktokVideoId && !post.postUrl) return false;
  const secrets = await loadConnectionSecrets(post.code);
  const connection = secrets.find((item): item is TikTokConnectionSecret => item.network === "tiktok");
  if (!connection) {
    await requireDb().collection("contentSubmissions").doc(post.id).update(connectionMissedCheck());
    return false;
  }
  const current = await currentTikTokConnection(connection);
  const resolvedUrl = post.postUrl ? await resolveTikTokVideoUrl(post.postUrl) : null;
  const postUrl = resolvedUrl ?? post.postUrl;
  const savedVideos = await loadTikTokVideos(current, post.tiktokVideoId);
  const saved = selectTikTokUpdate({ videoId: post.tiktokVideoId, postUrl, videos: savedVideos });
  const savedMatchesLink = Boolean(saved && (!postUrl || samePublishedPost(postUrl, saved.video.permalink)));
  const videos = savedMatchesLink ? savedVideos : await fetchTikTokPosts(current);
  const match = savedMatchesLink ? saved : selectTikTokUpdate({ videoId: null, postUrl, videos });
  const ref = requireDb().collection("contentSubmissions").doc(post.id);
  if (!match) {
    await ref.update({ metricsCheckedAt: new Date() });
    await markSocialReconnect(post.code, "tiktok", false);
    return false;
  }
  const counts = await tiktokDirectCounts(current, match.videoId);
  if (!counts) {
    await ref.update({ metricsCheckedAt: new Date() });
    await markSocialReconnect(post.code, "tiktok", false);
    return false;
  }
  await ref.update({
    tiktokVideoId: match.videoId,
    ...(resolvedUrl ? { postUrl: resolvedUrl } : {}),
    ...importedMetrics(counts),
  });
  await markSocialReconnect(post.code, "tiktok", false);
  return true;
}

async function loadTikTokVideos(connection: TikTokConnectionSecret, videoId: string | null) {
  if (!videoId) return fetchTikTokPosts(connection);
  try {
    const queried = await queryTikTokVideos(connection, [videoId]);
    if (queried.some((video) => video.id === videoId)) return queried;
  } catch (error) {
    if (error instanceof SocialError && error.code === "expired") throw error;
  }
  const listed = await fetchTikTokPosts(connection);
  return listed.filter((video) => video.id === videoId);
}

async function writeInstagramPostMetrics(post: ContentSubmission) {
  const pages = await instagramPages(post.code);
  if (pages.length === 0) {
    await requireDb().collection("contentSubmissions").doc(post.id).update(connectionMissedCheck());
    return false;
  }
  if (post.instagramMediaId) {
    for (const page of pages) {
      const media = await readInstagramMedia(page, post.instagramMediaId);
      if (!media || !storedMediaMatchesLink(post.postUrl, media.permalink)) continue;
      await requireDb().collection("contentSubmissions").doc(post.id).update(importedMetrics(media));
      await markSocialReconnect(post.code, "facebook", false);
      return true;
    }
    if (!post.postUrl) {
      await requireDb().collection("contentSubmissions").doc(post.id).update({ metricsCheckedAt: new Date() });
      return false;
    }
  }
  if (!post.postUrl) return false;
  const posts = (await Promise.all(pages.map((page) => fetchInstagramMedia(page)))).flat();
  const match = matchInstagramPost(post.postUrl, post.code, posts);
  if (!match.ok) {
    await requireDb().collection("contentSubmissions").doc(post.id).update({ metricsCheckedAt: new Date() });
    return false;
  }
  const media = await instagramDirectRead(pages, match.mediaId);
  if (!media || !storedMediaMatchesLink(post.postUrl, media.permalink)) {
    await requireDb().collection("contentSubmissions").doc(post.id).update({ metricsCheckedAt: new Date() });
    return false;
  }
  await requireDb().collection("contentSubmissions").doc(post.id).update({
    instagramMediaId: match.mediaId,
    ...importedMetrics(media),
  });
  await markSocialReconnect(post.code, "facebook", false);
  return true;
}

function manualCount(value: unknown) {
  if (typeof value !== "string") throw new PostReviewError("invalid");
  const text = value.trim();
  if (!text) return null;
  if (!/^\d+$/.test(text)) throw new PostReviewError("invalid");
  const count = Number(text);
  if (!Number.isSafeInteger(count) || count > 1_000_000_000) throw new PostReviewError("invalid");
  return count;
}

async function manualCheckpointOpen(post: ContentSubmission) {
  let accounts: { network: string; needsReconnect: boolean }[] = [];
  try {
    accounts = await loadSocialAccounts(post.code);
  } catch (error) {
    if (error instanceof SocialError) throw new PostReviewError("unavailable");
    throw error;
  }
  return manualReportDue({
    publicationStatus: post.publicationStatus,
    publishedAt: post.publishedAt,
    metricsRecordedAt: post.metricsRecordedAt,
    metricsSource: post.metricsSource,
    connected: networkConnectedForPost(post.format, accounts),
  });
}

export async function saveManualMetrics(input: { id: string; code: string; views: unknown; likes: unknown; comments: unknown; shares: unknown; saves: unknown }) {
  const code = normalizeAffiliateCode(input.code);
  if (!code) throw new PostReviewError("invalid");
  const post = await requireOwned(input.id, code);
  if (post.publicationStatus !== "tracking_active") throw new PostReviewError("status");
  if (post.metricsSource != null && post.metricsSource !== "automatic") throw new PostReviewError("status");
  if (!(await manualCheckpointOpen(post))) throw new PostReviewError("status");
  const views = manualCount(input.views);
  const likes = manualCount(input.likes);
  const comments = manualCount(input.comments);
  const shares = manualCount(input.shares);
  const saves = manualCount(input.saves);
  if (views == null && likes == null && comments == null && shares == null && saves == null) throw new PostReviewError("invalid");
  await requireDb().collection("contentSubmissions").doc(post.id).update({
    views,
    likes,
    comments,
    shares,
    saves,
    metricsSource: "manual",
    metricsRecordedAt: new Date(),
  });
}

export async function confirmManualMetrics(input: { id: string; code: string }) {
  const code = normalizeAffiliateCode(input.code);
  if (!code) throw new PostReviewError("invalid");
  const post = await requireOwned(input.id, code);
  if (post.metricsSource !== "manual" || post.publicationStatus !== "tracking_active" || post.metricChange) throw new PostReviewError("status");
  if (!(await manualCheckpointOpen(post))) throw new PostReviewError("status");
  if (post.views == null && post.likes == null && post.comments == null && post.shares == null && post.saves == null) throw new PostReviewError("invalid");
  await requireDb().collection("contentSubmissions").doc(post.id).update({
    metricsSource: "manual",
    metricsRecordedAt: new Date(),
  });
}

export async function requestMetricChange(input: { id: string; code: string; views: unknown; likes: unknown; comments: unknown; shares: unknown; saves: unknown; note: unknown }) {
  const code = normalizeAffiliateCode(input.code);
  if (!code) throw new PostReviewError("invalid");
  const post = await requireOwned(input.id, code);
  if (post.metricsSource !== "manual" || post.publicationStatus !== "tracking_active") throw new PostReviewError("status");
  const views = manualCount(input.views);
  const likes = manualCount(input.likes);
  const comments = manualCount(input.comments);
  const shares = manualCount(input.shares);
  const saves = manualCount(input.saves);
  if (views == null && likes == null && comments == null && shares == null && saves == null) throw new PostReviewError("invalid");
  const note = typeof input.note === "string" ? input.note.trim().slice(0, NOTE_LIMIT) : "";
  await requireDb().collection("contentSubmissions").doc(post.id).update({
    metricChange: { views, likes, comments, shares, saves, note, requestedAt: new Date() },
  });
}

export async function cancelMetricChange(input: { id: string; code: string }) {
  const code = normalizeAffiliateCode(input.code);
  if (!code) throw new PostReviewError("invalid");
  const post = await requireOwned(input.id, code);
  if (!post.metricChange) throw new PostReviewError("status");
  await requireDb().collection("contentSubmissions").doc(post.id).update({ metricChange: FieldValue.delete() });
}

export async function applyMetricChange(input: { id: string; views: unknown; likes: unknown; comments: unknown; shares: unknown; saves: unknown }) {
  const post = await loadContentSubmission(input.id);
  if (!post?.metricChange || post.metricsSource !== "manual" || post.publicationStatus !== "tracking_active") throw new PostReviewError("status");
  const views = manualCount(input.views);
  const likes = manualCount(input.likes);
  const comments = manualCount(input.comments);
  const shares = manualCount(input.shares);
  const saves = manualCount(input.saves);
  if (views == null && likes == null && comments == null && shares == null && saves == null) throw new PostReviewError("invalid");
  await requireDb().collection("contentSubmissions").doc(post.id).update({
    views,
    likes,
    comments,
    shares,
    saves,
    metricsSource: "manual",
    metricsRecordedAt: new Date(),
    metricChange: FieldValue.delete(),
  });
  return post;
}

export async function refreshPostMetricsNow(input: { id: string; code: string }): Promise<LiveMetricView | null> {
  try {
    const code = normalizeAffiliateCode(input.code);
    if (!code) return null;
    const post = await requireOwned(input.id, code);
    if (post.publicationStatus !== "tracking_active" || post.metricsSource !== "automatic") return null;
    if (!(await writeFreshMetrics(post))) return null;
    const fresh = await requireOwned(input.id, code);
    forgetAffiliateMemo([`submissions:${code}`, "submissions:all"]);
    const paid = snapchatPaidMetricLine(fresh.format, fresh.paidViews);
    return {
      metrics: paid ? [...metricLinesForFormat(fresh, fresh.format), paid] : metricLinesForFormat(fresh, fresh.format),
      metricsNote: metricsOriginLabel(fresh.metricsSource, fresh.metricsRecordedAt),
    };
  } catch (error) {
    console.error("[affiliate] post metrics refresh failed", error instanceof Error ? error.message : "unknown");
    return null;
  }
}

export async function refreshOwnedLiveMetrics(code: string): Promise<LivePostCounts[] | null> {
  try {
    const normalized = normalizeAffiliateCode(code);
    if (!normalized) return null;
    const posts = await loadContentSubmissions(normalized);
    const due = postsDueForMetricRefresh(posts, 40).filter((post) => post.metricsSource === "automatic");
    const updated: LivePostCounts[] = [];
    for (const post of due) {
      try {
        if (!(await writeFreshMetrics(post))) continue;
        const fresh = await requireOwned(post.id, normalized);
        updated.push({
          id: fresh.id,
          views: fresh.views,
          likes: fresh.likes,
          comments: fresh.comments,
          shares: fresh.shares,
          saves: fresh.saves,
        });
      } catch (error) {
        console.error("[affiliate] post metrics refresh failed", error instanceof Error ? error.message : "unknown");
      }
    }
    if (updated.length > 0) forgetAffiliateMemo([`submissions:${normalized}`, "submissions:all"]);
    return updated;
  } catch (error) {
    console.error("[affiliate] post metrics refresh failed", error instanceof Error ? error.message : "unknown");
    return null;
  }
}

export async function refreshDueMetrics(code?: string, limit = 8) {
  const posts = code ? await loadContentSubmissions(code) : await loadContentSubmissions();
  const due = postsDueForMetricRefresh(posts, limit);
  let updated = 0;
  for (const post of due) {
    try {
      if (await writeFreshMetrics(post)) updated += 1;
    } catch (error) {
      console.error("[affiliate] post metrics refresh failed", error instanceof Error ? error.message : "unknown");
    }
  }
  return updated;
}

const SIGN_MS = 60 * 60 * 1000;
const SIGN_KEEP_MS = 45 * 60 * 1000;
const signedReads = new Map<string, { at: number; url: string }>();
const signing = new Map<string, Promise<string>>();

export async function signedContentReadUrl(path: string, filename: string, download = false) {
  const bucketName = storageBucket();
  if (!bucketName || !contentFilePath(path)) throw new PostReviewError("missing");
  const safeName = filename.replace(/[^\w.\-]+/g, "") || "post";
  const key = `${path}\n${download ? "1" : "0"}\n${safeName}`;
  const hit = signedReads.get(key);
  if (hit && Date.now() - hit.at < SIGN_KEEP_MS) return hit.url;
  const current = signing.get(key);
  if (current) return current;
  const next = (async () => {
    affiliateFirestore();
    const file = getStorage().bucket(bucketName).file(path);
    const [url] = await file.getSignedUrl({
      version: "v4",
      action: "read",
      expires: Date.now() + SIGN_MS,
      responseDisposition: `${download ? "attachment" : "inline"}; filename="${safeName}"`,
    });
    signedReads.set(key, { at: Date.now(), url });
    return url;
  })();
  signing.set(key, next);
  try {
    return await next;
  } finally {
    signing.delete(key);
  }
}
