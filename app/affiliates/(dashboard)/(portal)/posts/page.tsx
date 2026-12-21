import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AgreementRequired } from "@/components/affiliate/AgreementRequired";
import { TimedNotice } from "@/components/affiliate/TimedNotice";
import { PostsHub, type HubPost } from "@/components/affiliate/PostsHub";
import { currentAdRights, loadAdRights, rightsDuration, type AdRights } from "@/lib/affiliate/ad-rights";
import { deliverableDetail, deliverablePhase, deliverableStatusLabel, holdEndsAt } from "@/lib/affiliate/deliverable-flow";
import { resolvedTrackingDays, viewPayCents } from "@/lib/affiliate/manual-checkpoint";
import { loadDeliverablePayments, type DeliverablePayment } from "@/lib/affiliate/deliverable-payments";
import { formatCents, formatPublishDate, formatWhen, viewPayFormula } from "@/lib/affiliate/format";
import { standingViewRateCents } from "@/lib/affiliate/payment-rates";
import { loadPaymentRates } from "@/lib/affiliate/payment-store";
import { affiliateTrackingLink } from "@/lib/affiliate/link";
import { postSourceLabel } from "@/lib/affiliate/offer-post";
import { adminRequestLog, DISCLOSURE_LINE, instagramCheckCopy, instagramLinkChecks, liveHistoryLabel, loadContentSubmissions, manualReportDue, metricLinesForFormat, metricsOriginLabel, networkConnectedForPost, snapchatMetricHint, snapchatPaidMetricLine, type ContentSubmission } from "@/lib/affiliate/post-review";
import { formatPlatform } from "@/lib/affiliate/post-format";
import { campaignContentKinds, campaignRequirementLine, campaignSlotPlan } from "@/lib/affiliate/affiliate-campaigns";
import { affiliateCanAttachCampaign } from "@/lib/affiliate/campaign-record";
import { loadMarketingCampaignRecords } from "@/lib/affiliate/roi-store";
import { instagramConfigured, metaConfigured, tiktokConfigured, youtubeConfigured } from "@/lib/affiliate/social-oauth";
import { loadSocialAccounts, type SocialAccountView } from "@/lib/affiliate/social-store";
import { hasAcceptedAgreement, loadAffiliateAgreements, utcAgreementToday } from "@/lib/affiliate/agreements";
import { agreementMonthPeriods } from "@/lib/affiliate/agreement-earnings";
import { presentAgreement } from "@/lib/affiliate/agreement-view";
import { agreementBoardPeriod, agreementMonthBoard, postingAgreement, reservedPostMonth, type AgreementBoardPost, type PostingAgreement } from "@/lib/affiliate/post-agreement";
import { memo } from "@/lib/affiliate/memo";
import { currentAffiliate } from "../../../current";

export const metadata: Metadata = {
  title: "Posts",
  robots: { index: false, follow: false },
};
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const postErrors: Record<string, string> = {
  invalid: "Add a caption and a picture or video.",
  disclosure: "Add #ad to the caption.",
  tag: "Tag @myleaderhealth in the caption. On a Facebook post, tag Leader Health or add https://www.facebook.com/profile.php?id=61565482605064. At least one is required.",
  link: "Put your tracking link in the caption. A link in your bio is not enough.",
  url: "Paste the link from the TikTok, Instagram post, or Instagram reel you published.",
  file: "Use a PNG, JPEG, or WebP image under 200 MB, or an MP4, MOV, or WebM video under 200 MB. A saved TikTok video is usually an MP4.",
  storage: "Post storage is not set up. Set FIREBASE_STORAGE_BUCKET.",
  status: "That post can no longer be changed that way.",
  counts: "Enter views, likes, comments, shares, or saves as a whole number.",
  unavailable: "That could not be saved right now.",
  fee: "A full admin needs to set your rate per 1,000 views before you can send a post.",
  offer: "That marketing offer is already attached to a post.",
  terms: "Accept the rate and payment terms before sending the post.",
  campaign: "Choose a campaign assigned to you, or leave it blank.",
  date: "Choose a proposed publishing date inside the campaign, or in the agreement month.",
  agreement: "A signed agreement has to be on your account before you can send a post.",
  month: "Choose a full month of this agreement that still has room for these posts.",
  requirement: "Choose a post that still needs to be filled in.",
  kind: "Choose a post type that still has room.",
  "rights-missing": "That advertising rights request was not found.",
  "rights-status": "That advertising rights request can no longer be changed that way.",
  "rights-unavailable": "Advertising rights are unavailable right now.",
};

const notices: Record<string, string> = {
  acknowledged: "Disclosure acknowledged.",
  post: "Sent for review. We’ll email you when it’s approved.",
  campaign: "Campaign saved.",
  revised: "Sent back for review. We’ll email you when it’s approved.",
  tracked: "Your post is live.",
  pending: "Link saved. An admin will confirm it.",
  check: "We could not confirm that post.",
  withdrawn: "Post withdrawn.",
  drafts: "Drafts saved.",
  counts: "Numbers saved.",
  change: "Change requested. A sub-admin or admin updates the numbers.",
  "change-cancelled": "Change request cancelled.",
  "rights-accepted": "Advertising rights accepted. The amount is locked and waiting for approval.",
  "rights-declined": "Advertising rights declined. The rest of this post’s pay is unchanged.",
};

function formatDay(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(date);
}

function titleOf(caption: string) {
  const lines = caption
    .split("\n")
    .map((part) => part.trim())
    .filter(Boolean);
  const line = lines.find((part) => part.toLowerCase() !== DISCLOSURE_LINE.toLowerCase() && !/^https?:\/\//i.test(part));
  const chosen = line || lines.find((part) => !/^https?:\/\//i.test(part)) || "";
  if (!chosen) return "Untitled post";
  return chosen.length > 80 ? `${chosen.slice(0, 77)}...` : chosen;
}

function excerptOf(caption: string) {
  const line = caption.replace(/\s+/g, " ").trim();
  if (!line) return "Untitled post";
  return line.length > 64 ? `${line.slice(0, 61)}...` : line;
}

function historyFor(post: ContentSubmission): HubPost["history"] {
  const when = (value: string | null) => (value ? formatWhen(value) : "");
  if (post.contentStatus === "draft") return [{ label: "Draft, not sent yet", when: when(post.createdAt), note: "", tone: "neutral" }];
  const events: HubPost["history"] = [{ label: "You sent it for review", when: when(post.createdAt), note: "", tone: "neutral" }];
  if (post.contentStatus === "revision_requested") events.push({ label: "Changes requested", when: when(post.reviewedAt), note: post.reviewNote, tone: "bad" });
  if (post.contentStatus === "rejected") events.push({ label: "Not approved", when: when(post.reviewedAt), note: post.reviewNote, tone: "bad" });
  if (post.contentStatus === "withdrawn") events.push({ label: "You withdrew it", when: when(post.reviewedAt), note: "", tone: "neutral" });
  if (post.contentStatus === "approved") events.push({ label: "Approved", when: when(post.reviewedAt), note: "", tone: "neutral" });
  if (post.liveFixNote) events.push({ label: "Update the live post and paste the link", when: when(post.reviewedAt), note: post.liveFixNote, tone: "bad" });
  if (post.postUrl) events.push({ label: post.format === "instagram_reel" ? "You added the reel link" : `You added the ${formatPlatform(post.format) || "Instagram"} link`, when: "", note: post.postUrl, tone: "neutral" });
  if (post.publicationStatus === "tracking_active") events.push({ label: liveHistoryLabel(post.format, post.caption), when: "", note: "", tone: "good" });
  if (post.publicationStatus === "verification_failed") {
    const platform = formatPlatform(post.format);
    events.push({ label: platform ? `${platform} · Needs a fix` : "Needs a fix", when: "", note: post.verificationNote, tone: "bad" });
  }
  return events;
}

function captionsForSlides(post: ContentSubmission, count: number) {
  if (post.slideCaptions.length === count) return post.slideCaptions;
  const split = post.caption.split(/\n\n/).map((item) => item.trim()).filter(Boolean);
  if (count > 1 && split.length === count) return split;
  if (count <= 1) return [post.caption];
  return [post.caption, ...Array.from({ length: Math.max(count - 1, 0) }, () => "")];
}

function paymentCopy(post: ContentSubmission, payment: DeliverablePayment | undefined, hidePerformancePay: boolean) {
  if (hidePerformancePay) return { payLabel: "", payDetail: "", payAmount: "" };
  const snapshot = {
    contentStatus: post.contentStatus,
    publicationStatus: post.publicationStatus,
    agreedFeeCents: post.agreedFeeCents,
    viewRateCents: post.viewRateCents,
    maxPayCents: post.maxPayCents,
    trackingDays: post.trackingDays,
    views: post.views,
    metricsRecordedAt: post.metricsRecordedAt,
    publishedAt: post.publishedAt,
    deliverableHoldStartedAt: post.deliverableHoldStartedAt,
    deliverableRecheckedAt: post.deliverableRecheckedAt,
    deliverableForfeitedAt: post.deliverableForfeitedAt,
  };
  const status = payment?.status === "paid" || payment?.status === "approved" ? payment.status : deliverablePhase(snapshot, Date.now());
  if (!status) return { payLabel: "", payDetail: "", payAmount: "" };
  const ends = holdEndsAt(snapshot);
  const calculated = post.viewRateCents != null && post.views != null ? viewPayCents(post.views, post.viewRateCents, post.maxPayCents) : null;
  const payAmount = status === "closed"
    ? "Closed"
    : status === "paid"
      ? formatCents((payment?.paidCents ?? 0) + (payment?.adjustmentCents ?? 0))
      : post.viewRateCents != null
        ? status === "pending" && calculated != null
          ? formatCents(calculated)
          : viewPayFormula(post.viewRateCents, post.maxPayCents, resolvedTrackingDays(post.trackingDays), post.engagementRateCents)
        : post.agreedFeeCents == null
          ? ""
          : formatCents(post.agreedFeeCents);
  const detail = deliverableDetail(status, ends ? formatWhen(ends) : null);
  return {
    payLabel: deliverableStatusLabel(status, payment?.adjustmentCents != null),
    payDetail: status === "paid" && payment?.adjustmentReason ? `${detail} ${payment.adjustmentReason}` : detail,
    payAmount,
  };
}

function rightsCopy(row: AdRights | null) {
  if (!row) return null;
  const payoutLabel = row.requestStatus === "requested"
    ? "Nothing is owed until you accept. Declining leaves the rest of this post’s pay unchanged."
    : row.requestStatus === "declined"
      ? "You declined this. The rest of this post’s pay is unchanged."
      : row.requestStatus === "withdrawn"
        ? "This request was withdrawn. The rest of this post’s pay is unchanged."
        : row.payoutStatus === "paid"
          ? "Paid."
          : row.payoutStatus === "approved"
            ? "Approved, not sent."
            : "Needs approval.";
  return {
    id: row.id,
    amountLabel: formatCents(row.amountCents),
    daysLabel: rightsDuration(row.days),
    note: row.note,
    requestStatus: row.requestStatus,
    payoutLabel,
  };
}

function sampleSnapchatPost(format: "snapchat_spotlight" | "snapchat_story"): ContentSubmission {
  const story = format === "snapchat_story";
  const now = new Date().toISOString();
  return {
    id: story ? "sample-snapchat-story" : "sample-snapchat-spotlight",
    code: "",
    caption: story ? "Sample Snapchat story" : "Sample Snapchat Spotlight",
    filePath: "",
    contentType: story ? "image/jpeg" : "video/mp4",
    files: [],
    slideCaptions: [],
    format,
    batchId: "",
    campaign: "",
    proposedPublishOn: "",
    reviewedBy: "",
    revisions: [],
    adminRequests: [],
    version: 1,
    submittedAt: now,
    contentStatus: "approved",
    publicationStatus: "tracking_active",
    reviewNote: "",
    liveFixNote: "",
    postUrl: story ? "https://www.snapchat.com/p/85812fe9-ab0b-41a0-9744-21cb9253b459" : "https://www.snapchat.com/spotlight/W7_EDlXWTBiXAEEniNoMPwAAY",
    instagramMediaId: null,
    tiktokVideoId: null,
    verificationNote: "",
    metricsCheckedAt: now,
    createdAt: now,
    reviewedAt: now,
    publishedAt: now,
    metricsSource: "automatic",
    metricsRecordedAt: now,
    manualReportEmailedAt: null,
    metricChange: null,
    agreedFeeCents: null,
    viewRateCents: null,
    engagementRateCents: null,
    maxPayCents: null,
    trackingDays: 30,
    offerId: "",
    agreementId: "",
    agreementLabel: "",
    postingMonth: "",
    agreementSlot: null,
    agreementPlatform: "Snapchat",
    agreementPostType: story ? "Story" : "Spotlight",
    offerKind: "",
    offerBrief: "",
    publishBy: "",
    deliverableHoldStartedAt: null,
    deliverableRecheckedAt: null,
    deliverableForfeitedAt: null,
    deliverableForfeitNote: "",
    likes: 2,
    comments: story ? 4 : 1,
    shares: story ? 1 : 3,
    saves: null,
    reach: null,
    views: story ? 12 : 40,
    paidViews: story ? 0 : 9,
  };
}

function withSnapchatPaidLine<T extends { label: string; value: string; hint?: string }>(lines: T[], format: ContentSubmission["format"], paidViews: number | null) {
  const paid = snapchatPaidMetricLine(format, paidViews);
  return paid ? [...lines, paid] : lines;
}

function hubPost(post: ContentSubmission, accounts: SocialAccountView[], payment: DeliverablePayment | undefined, hidePerformancePay: boolean, rights: AdRights[]): HubPost {
  const platform = formatPlatform(post.format);
  const copy = instagramCheckCopy(post.publicationStatus, post.verificationNote, platform || "Instagram", post.format);
  const files = post.files.length ? post.files : post.filePath ? [{ path: post.filePath, contentType: post.contentType }] : [];
  const captions = captionsForSlides(post, files.length);
  const connected = networkConnectedForPost(post.format, accounts);
  const connectHref = post.format === "tiktok"
    ? (tiktokConfigured() ? "/api/affiliate/social/tiktok/start" : null)
    : post.format === "facebook_post" || post.format === "facebook_reel" || post.format === "facebook_video" || post.format === "facebook_story"
      ? (metaConfigured() ? "/api/affiliate/social/meta/start" : null)
      : post.format === "youtube_short" || post.format === "youtube_video" || post.format === "youtube_post"
        ? (youtubeConfigured() ? "/api/affiliate/social/youtube/start" : null)
        : post.format === "instagram_post" || post.format === "instagram_reel" || post.format === "instagram_story" || post.format == null
          ? (instagramConfigured() ? "/api/affiliate/social/instagram/start" : null)
          : null;
  return {
    id: post.id,
    title: titleOf(post.caption),
    excerpt: excerptOf(post.caption),
    caption: post.caption,
    status: post.contentStatus,
    publication: post.publicationStatus,
    sent: formatDay(post.createdAt),
    reviewNote: post.reviewNote,
    liveFixNote: post.liveFixNote,
    requests: adminRequestLog(post.adminRequests, post.liveFixNote || post.reviewNote, post.reviewedAt, post.reviewedBy).map((entry) => ({
      note: entry.note,
      when: entry.at ? formatWhen(entry.at) : "",
    })),
    postUrl: post.postUrl,
    fileHref: `/affiliates/post-file?post=${encodeURIComponent(post.id)}`,
    downloadHref: `/affiliates/post-file?post=${encodeURIComponent(post.id)}&download=1`,
    hasFile: Boolean(post.filePath),
    media: post.contentType.startsWith("video/") ? "video" : "photo",
    slides: files.map((file, index) => ({
      href: `/affiliates/post-file?post=${encodeURIComponent(post.id)}&slide=${index + 1}`,
      downloadHref: `/affiliates/post-file?post=${encodeURIComponent(post.id)}&slide=${index + 1}&download=1`,
      media: file.contentType.startsWith("video/") ? "video" as const : "photo" as const,
      caption: captions[index] ?? "",
    })),
    checks: instagramLinkChecks(post.publicationStatus, post.verificationNote, platform || "Instagram"),
    headline: copy.headline,
    detail: copy.detail,
    metrics: post.publicationStatus === "tracking_active" ? withSnapchatPaidLine(metricLinesForFormat(post, post.format), post.format, post.paidViews) : [],
    countHints: {
      Views: snapchatMetricHint(post.format, "Views"),
      Likes: snapchatMetricHint(post.format, "Likes"),
      Comments: snapchatMetricHint(post.format, "Comments"),
      Shares: snapchatMetricHint(post.format, "Shares"),
      Saves: snapchatMetricHint(post.format, "Saves"),
    },
    metricsNote: metricsOriginLabel(post.metricsSource, post.metricsRecordedAt),
    automaticMetrics: post.metricsSource === "automatic",
    counts: { views: post.views, likes: post.likes, comments: post.comments, shares: post.shares, saves: post.saves },
    hasManual: post.metricsSource === "manual",
    changeRequest: post.metricChange
      ? { views: post.metricChange.views, likes: post.metricChange.likes, comments: post.metricChange.comments, shares: post.metricChange.shares, saves: post.metricChange.saves, note: post.metricChange.note }
      : null,
    askManual: manualReportDue({ ...post, connected }),
    connectHref,
    history: historyFor(post),
    batchId: post.batchId,
    campaign: post.campaign,
    mediaKey: (post.files.length ? post.files : []).map((file) => file.name || file.path).join("\n"),
    format: post.format,
    source: postSourceLabel(post.offerId),
    agreement: post.agreementLabel,
    offerId: post.offerId,
    offerBrief: post.offerBrief,
    publishBy: post.publishBy ? formatPublishDate(post.publishBy) : "",
    proposedOn: post.proposedPublishOn ? formatPublishDate(post.proposedPublishOn) : "",
    postingMonth: reservedPostMonth(post),
    agreementSlot: post.agreementSlot,
    agreementId: post.agreementId,
    agreementPlatform: post.agreementPlatform,
    agreementPostType: post.agreementPostType,
    ...paymentCopy(post, payment, hidePerformancePay),
    adRights: rightsCopy(currentAdRights(rights, post.id)),
    trackingDays: resolvedTrackingDays(post.trackingDays),
  };
}

export default async function AffiliatePostsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string; post?: string; compose?: string; campaign?: string; return?: string; slot?: string; sample?: string }>;
}) {
  const affiliate = await currentAffiliate();
  if (!affiliate) redirect("/affiliates");
  const query = await searchParams;
  const code = affiliate.code;
  const ownAgreements = (await memo(`agreements:${code}`, () => loadAffiliateAgreements(code)).catch(() => null)) ?? [];
  const acknowledged = hasAcceptedAgreement(ownAgreements);
  let posts: ContentSubmission[] = [];
  let accounts: SocialAccountView[] = [];
  let payments: DeliverablePayment[] = [];
  let adRights: AdRights[] = [];
  let assignedCampaigns: string[] = [];
  let campaignBriefs: {
    name: string;
    guidelines: string;
    disclosure: string;
    startsOn: string;
    endsOn: string;
    postsRequired: number;
    content: string;
    kinds: ReturnType<typeof campaignContentKinds>;
    slots: ReturnType<typeof campaignSlotPlan>;
  }[] = [];
  let postsUnavailable = false;
  let posting: PostingAgreement | null = null;
  let monthPosts: {
    id: string;
    monthName: string;
    period: string;
    noMonth: boolean;
    slots: ReturnType<typeof agreementMonthBoard>;
    months: { period: string; monthName: string; slots: ReturnType<typeof agreementMonthBoard> }[];
    guidelines: string;
    pdfHref: string | null;
  } | null = null;
  let agreementsUnavailable = false;
  let viewRate: Awaited<ReturnType<typeof loadPaymentRates>> | null = null;
  const performanceOff = new Set<string>();
  if (acknowledged) {
    const [loadedPosts, loadedAccounts, loadedPayments, records, agreements, rates, loadedRights] = await Promise.all([
      memo(`submissions:${code}`, () => loadContentSubmissions(code)).catch(() => null),
      memo(`accounts:${code}`, () => loadSocialAccounts(code)).catch(() => null),
      memo(`payments:${code}`, () => loadDeliverablePayments(code)).catch(() => null),
      memo("campaign-records", () => loadMarketingCampaignRecords()).catch(() => null),
      memo(`agreements:${code}`, () => loadAffiliateAgreements(code)).catch(() => null),
      memo("payment-rates", () => loadPaymentRates().catch(() => null)),
      memo(`ad-rights:${code}`, () => loadAdRights(code)).catch(() => [] as AdRights[]),
    ]);
    if (!loadedPosts || !loadedAccounts || !loadedPayments) postsUnavailable = true;
    else {
      posts = loadedPosts;
      accounts = loadedAccounts;
      payments = loadedPayments;
      adRights = loadedRights;
    }
    viewRate = rates;
    if (records) {
      for (const record of records) {
        if (!record.performancePay) performanceOff.add(record.name.trim().toLowerCase());
      }
      const attached = records.filter((record) => affiliateCanAttachCampaign(record, code, posts.some((post) => post.contentStatus !== "withdrawn" && post.campaign.trim().toLowerCase() === record.name.toLowerCase())));
      assignedCampaigns = attached.map((record) => record.name);
      campaignBriefs = attached.map((record) => ({
        name: record.name,
        guidelines: record.guidelines,
        disclosure: record.disclosure,
        startsOn: record.startsOn,
        endsOn: record.endsOn,
        postsRequired: record.postsRequired,
        content: campaignRequirementLine(record),
        kinds: campaignContentKinds(record),
        slots: campaignSlotPlan(record),
      }));
    }
    if (!agreements) agreementsUnavailable = true;
    else {
      const today = utcAgreementToday();
      try {
        posting = postingAgreement(agreements, today, posts);
        monthPosts = monthPostList(agreements, posts, today);
      } catch {
        agreementsUnavailable = true;
      }
    }
  }
  const paymentByPost = new Map(payments.map((payment) => [payment.postId, payment]));
  const samples = query.sample === "snapchat" ? [sampleSnapchatPost("snapchat_spotlight"), sampleSnapchatPost("snapchat_story")] : [];
  const focusPostId = query.post || (samples[0]?.id ?? "");
  const error = query.error ? (postErrors[query.error] ?? "") : "";
  const notice = notices[query.notice ?? ""] ?? "";

  return (
    <div className="min-w-0 rounded-[28px] bg-white p-4 sm:p-8">
      {error ? <TimedNotice message={error} tone="warn" query="error" className="mb-4" /> : null}
      {acknowledged ? null : (
        <>
          <h2 className="text-2xl font-medium">{query.compose === "1" ? "Create post" : "My posts"}</h2>
          {notice ? <TimedNotice message={notice} tone="plain" query="notice" className="mt-4" /> : null}
          <AgreementRequired />
        </>
      )}
      {acknowledged && postsUnavailable ? <p className="text-sm text-ink">Posts are unavailable right now.</p> : null}
      {acknowledged && !postsUnavailable ? (
        <PostsHub
          key={query.compose === "1" ? "compose" : focusPostId || "hub"}
          posts={[...samples, ...posts].map((post) => hubPost(post, accounts, paymentByPost.get(post.id), Boolean(post.campaign.trim()) && performanceOff.has(post.campaign.trim().toLowerCase()), adRights))}
          trackingUrl={affiliateTrackingLink(affiliate.code)}
          disclosureLine={DISCLOSURE_LINE}
          affiliateCode={affiliate.code}
          email={affiliate.email}
          notice={notice}
          noticeTone={query.notice === "check" ? "warn" : "ok"}
          agreedFeeCents={standingViewRateCents(viewRate)}
          campaigns={assignedCampaigns}
          focusPostId={focusPostId}
          startCompose={query.compose === "1"}
          startCampaign={query.campaign ?? ""}
          startSlot={Number(query.slot) > 0 ? Number(query.slot) : 0}
          campaignBriefs={campaignBriefs}
          returnTo={query.return === "campaigns" ? "campaigns" : ""}
          posting={posting}
          agreementsUnavailable={agreementsUnavailable}
          agreementPosts={monthPosts ? { id: monthPosts.id, monthName: monthPosts.monthName, period: monthPosts.period, noMonth: monthPosts.noMonth, slots: monthPosts.slots, months: monthPosts.months } : null}
          connectedNetworks={accounts.filter((account) => !account.needsReconnect).map((account) => account.network)}
        />
      ) : null}
    </div>
  );
}

function monthPostList(agreements: Parameters<typeof presentAgreement>[0][], posts: ContentSubmission[], today: string) {
  const active = agreements.map((agreement) => presentAgreement(agreement, today)).find((agreement) => agreement.phase === "active");
  if (!active) return null;
  const periods = agreementMonthPeriods(active.effectiveValue || null, active.expiresValue || null);
  const period = agreementBoardPeriod(periods, today);
  const board = boardPosts(posts);
  const months = periods.map((item) => {
    const name = monthLabel(item);
    return { period: item, monthName: name, slots: agreementMonthBoard({ agreementId: active.id, postTotal: active.postTotal, period: item, monthLabel: name, posts: board, kinds: active.posts }) };
  });
  const shown = months.find((item) => item.period === period);
  return {
    id: active.id,
    monthName: monthLabel(period),
    period,
    noMonth: !period,
    slots: shown?.slots ?? [],
    months,
    guidelines: active.guidelines,
    pdfHref: active.file ? `/affiliates/agreement-file?agreement=${encodeURIComponent(active.id)}` : null,
  };
}

function monthLabel(period: string) {
  const [year, month] = period.split("-").map(Number);
  if (!year || !month) return "This month";
  return new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, 1)));
}

function captionTitle(caption: string) {
  const line = caption.split("\n").map((part) => part.trim()).find((part) => part && part.toLowerCase() !== "paid partnership with leader health" && !/^https?:\/\//i.test(part));
  if (!line) return "";
  return line.length > 80 ? `${line.slice(0, 77)}...` : line;
}

function boardPosts(posts: ContentSubmission[]): AgreementBoardPost[] {
  return posts.map((post) => ({
    id: post.id,
    agreementId: post.agreementId,
    contentStatus: post.contentStatus,
    offerId: post.offerId,
    publicationStatus: post.publicationStatus,
    publishedAt: post.publishedAt,
    submittedAt: post.submittedAt,
    postingMonth: post.postingMonth,
    reviewNote: post.reviewNote,
    title: captionTitle(post.caption),
    agreementSlot: post.agreementSlot,
    format: post.format,
    fileCount: post.files.length || (post.filePath ? 1 : 0),
    agreementPlatform: post.agreementPlatform,
    agreementPostType: post.agreementPostType,
    liveFixNote: post.liveFixNote,
  }));
}
