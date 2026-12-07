import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CopyTrackingLink } from "@/components/affiliate/CopyTrackingLink";
import { OverviewTileRange } from "@/components/affiliate/OverviewRange";
import { TimedNotice } from "@/components/affiliate/TimedNotice";
import { loadAffiliatePayoutBoard } from "@/lib/affiliate/affiliate-payout-load";
import { affiliateCampaignBoard, type AffiliateActiveCampaign, type AffiliateCampaignSlot } from "@/lib/affiliate/affiliate-campaigns";
import type { PostProgress } from "@/lib/affiliate/post-progress";
import { AFFILIATE_AGREEMENTS_PATH, hasAcceptedAgreement, loadAffiliateAgreements, sentAgreementWaiting, type AffiliateAgreement } from "@/lib/affiliate/agreements";
import { agreementMonthEarning, agreementOverviewMonth, agreementPostMonth, upcomingAgreement, type AgreementMonthEarning } from "@/lib/affiliate/agreement-earnings";
import { loadAgreementPayoutsForCode, type AgreementPayoutRow } from "@/lib/affiliate/agreement-payouts";
import { agreementPostTotal } from "@/lib/affiliate/agreement-partnership";
import { loadDeliverablePayments } from "@/lib/affiliate/deliverable-payments";
import { formatCents, formatPublishDate, publishDateValue } from "@/lib/affiliate/format";
import { socialMonthCents } from "@/lib/affiliate/payment-rates";
import type { PayoutBoardItem } from "@/lib/affiliate/payout-board";
import { currentPayoutPeriod, formatPayoutMonth } from "@/lib/affiliate/payouts";
import { agreementSlotRows, agreementSlotState, mixSentence, placedSlotNumber, postIdentity, postPlaceLabel, postTypeLabel, type AgreementBoardPost } from "@/lib/affiliate/post-agreement";
import { contentStatusLabel, loadContentSubmissions, type ContentSubmission } from "@/lib/affiliate/post-review";
import { earnsLabCommission, remainingSalesCents } from "@/lib/affiliate/refunds";
import { friendlyRange, sumStored } from "@/lib/affiliate/stats-board";
import { affiliateTrackingLink, shortTrackingLink } from "@/lib/affiliate/link";
import { memo } from "@/lib/affiliate/memo";
import { listPromoCodes, personalPromoForAffiliate } from "@/lib/genhealth/promocodes";
import { loadMarketingCampaignRecords } from "@/lib/affiliate/roi-store";
import { AffiliateStoreError, loadAffiliateActivity, loadUncommissionedPendingOrders, type ConversionSummary } from "@/lib/affiliate/store";
import { currentAffiliate } from "../../../current";

export const metadata: Metadata = {
  title: "Overview",
  robots: { index: false, follow: false },
};
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Range = "this" | "last";
type Tile = "perf" | "agreement" | "pay" | "posts";

const TILES: Tile[] = ["perf", "agreement", "pay", "posts"];

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
const inkButton = `inline-flex h-[46px] items-center justify-center rounded-full bg-ink px-[22px] text-[15px] font-medium text-white hover:bg-brown ${focusRing}`;
const quietButton = `inline-flex h-[46px] items-center justify-center rounded-full border border-[#CDBDBA] bg-white px-5 text-[15px] font-medium text-ink hover:bg-[#F7F3F2] ${focusRing}`;

function rangeOf(value: string | undefined): Range {
  return value === "last" ? "last" : "this";
}

function overviewHref(ranges: Record<Tile, Range>, tile: Tile, range: Range) {
  const params = new URLSearchParams();
  for (const key of TILES) {
    const value = key === tile ? range : ranges[key];
    if (value === "last") params.set(key, value);
  }
  const query = params.toString();
  return query ? `/affiliates/overview?${query}` : "/affiliates/overview";
}

function shiftMonth(period: string, delta: number) {
  const year = Number(period.slice(0, 4));
  const month = Number(period.slice(5, 7));
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthStart(period: string) {
  const year = Number(period.slice(0, 4));
  const month = Number(period.slice(5, 7));
  return Date.UTC(year, month - 1, 1);
}

function monthEnd(period: string) {
  const year = Number(period.slice(0, 4));
  const month = Number(period.slice(5, 7));
  return Date.UTC(year, month, 1);
}

function overviewWindow(range: Range, currentPeriod: string, now = Date.now()) {
  const selectedPeriod = range === "last" ? shiftMonth(currentPeriod, -1) : currentPeriod;
  const previousPeriod = shiftMonth(selectedPeriod, -1);
  const windowStart = monthStart(selectedPeriod);
  const windowEnd = range === "last" ? monthEnd(selectedPeriod) : now + 1;
  const startDay = new Date(windowStart).toISOString().slice(0, 10);
  const endDay = new Date(windowEnd - 1).toISOString().slice(0, 10);
  return {
    windowStart,
    windowEnd,
    previousStart: monthStart(previousPeriod),
    previousEnd: monthEnd(previousPeriod),
    versus: range === "last" ? `vs. ${formatPayoutMonth(previousPeriod)}` : "vs. last month",
    startDay,
    endDay,
    period: selectedPeriod,
    label: friendlyRange(startDay, endDay, new Date(now).toISOString().slice(0, 10)),
    detail: rangeLabel(windowStart, windowEnd - 1),
  };
}

function inWindow(value: string | null, start: number, end: number) {
  if (!value) return false;
  const time = new Date(value).getTime();
  return Number.isFinite(time) && time >= start && time < end;
}

function shortDate(iso: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function postingMonthRange(period: string) {
  const start = `${period}-01`;
  const [year, month] = period.split("-").map(Number);
  const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  return { label: formatPayoutMonth(period), detail: `${shortDate(start)} – ${formatPublishDate(end)}` };
}

function rangeLabel(start: number, endInclusive: number) {
  const startDate = new Date(start).toISOString().slice(0, 10);
  const endDate = new Date(endInclusive).toISOString().slice(0, 10);
  const sameYear = startDate.slice(0, 4) === endDate.slice(0, 4);
  const startText = sameYear ? shortDate(startDate) : formatPublishDate(startDate);
  return `${startText} – ${formatPublishDate(endDate)}`;
}

function countLabel(value: number) {
  return value.toLocaleString("en-US");
}

function changeChip(current: number, previous: number, versus: string) {
  if (previous <= 0) {
    if (current <= 0) return { text: `0% ${versus}`, className: "bg-[#EFEAE9] text-[#4A3A37]", note: false };
    return { text: `New ${versus}`, className: "bg-[#DDF0E4] text-[#1D6340]", note: false };
  }
  const percent = ((current - previous) / previous) * 100;
  const rounded = Math.round(Math.abs(percent) * 10) / 10;
  const up = percent >= 0;
  return {
    text: `${up ? "▲" : "▼"} ${rounded}% ${versus}`,
    className: up ? "bg-[#DDF0E4] text-[#1D6340]" : "bg-[#FBE3DF] text-[#9B2C1F]",
    note: false,
  };
}

function postStamp(post: ContentSubmission) {
  return post.publishedAt ?? post.submittedAt ?? post.createdAt;
}

function engagementsOf(post: ContentSubmission) {
  return sumStored([post.likes, post.comments, post.shares, post.saves]);
}

function pipColor(label: string) {
  if (label === "Verified") return "#1D6340";
  if (label === "Ready to publish") return "#33130F";
  if (label === "In review" || label === "Checking the link" || label === "Checking the update") return "#E9C98A";
  if (label === "Needs a fix" || label === "Changes requested" || label === "Live but changes requested") return "#9B2C1F";
  return "#DCCFCC";
}

function pipGroups(pips: { label: string; color: string }[]) {
  const groups: { label: string; color: string; count: number }[] = [];
  for (const pip of pips) {
    const found = groups.find((group) => group.label === pip.label);
    if (found) found.count += 1;
    else groups.push({ label: pip.label, color: pip.color, count: 1 });
  }
  return groups;
}

const CAMPAIGN_PIP: Record<PostProgress, string> = {
  todo: "#E8DEDC",
  review: "#E9C98A",
  changes: "#9B2C1F",
  ready: "#33130F",
  checking: "#E33D4D",
  checkingFix: "#E33D4D",
  verified: "#1D6340",
  liveChanges: "#9B2C1F",
  pasteUpdate: "#9B2C1F",
  fix: "#9B2C1F",
};

function campaignPostHref(name: string, slot: AffiliateCampaignSlot) {
  if (slot.postId) return `/affiliates/posts?post=${encodeURIComponent(slot.postId)}&return=campaigns`;
  const params = new URLSearchParams({ compose: "1", campaign: name, return: "campaigns", slot: slot.number.replace(/^#/, "") });
  return `/affiliates/posts?${params.toString()}`;
}

function overviewBoard(posts: ContentSubmission[]): AgreementBoardPost[] {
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
    title: "",
    agreementSlot: post.agreementSlot,
    format: post.format,
    fileCount: post.files.length || (post.filePath ? 1 : 0),
    agreementPlatform: post.agreementPlatform,
    agreementPostType: post.agreementPostType,
    liveFixNote: post.liveFixNote,
  }));
}

function recentKind(post: ContentSubmission, rows: AgreementBoardPost[], agreements: readonly AffiliateAgreement[]) {
  const owner = agreements.find((item) => item.id === post.agreementId);
  const total = owner ? agreementPostTotal(owner.posts) : 0;
  const slot = placedSlotNumber(rows, post.agreementId, agreementPostMonth(post), total, post.id, owner?.posts ?? []);
  const place = postPlaceLabel(
    { offerId: post.offerId, agreementId: post.agreementId, agreementSlot: post.agreementSlot },
    slot,
    post.offerId ? "Marketing offer" : "",
  );
  const type = postTypeLabel({
    agreementPlatform: post.agreementPlatform,
    agreementPostType: post.agreementPostType,
    format: post.format,
    fileCount: post.files.length || (post.filePath ? 1 : 0),
  });
  return postIdentity(place, type) || post.campaign || "post";
}

function paymentLine(earning: AgreementMonthEarning, left: number, socialCents: number, monthPhrase: string) {
  const base = earning.status === "none" ? 0 : earning.earnedCents;
  const total = base + socialCents;
  const sum = `${formatCents(total)} · ${formatCents(base)} agreement + ${formatCents(socialCents)} social`;
  if (earning.status === "paid") return { text: `Paid · ${sum}`, className: "bg-[#DDF0E4] text-[#1D6340]" };
  if (earning.status === "earned" || earning.status === "approved") return { text: `Requirements met · ${sum}`, className: "bg-[#DDF0E4] text-[#1D6340]" };
  if (socialCents > 0) return { text: sum, className: "bg-[#F7F3F2] text-ink" };
  if (earning.status === "short") return { text: `Not yet · ${left} more to verify`, className: "bg-[#FBF6EC] text-[#7A4E00]" };
  return { text: `No monthly rate ${monthPhrase}`, className: "bg-[#F7F3F2] text-ink" };
}

function postStatus(post: ContentSubmission) {
  const postHref = `/affiliates/posts?post=${encodeURIComponent(post.id)}`;
  if (post.liveFixNote && post.publicationStatus === "tracking_active") return { label: "Live but changes requested", className: "bg-[#FBE3DF] text-[#9B2C1F]", href: postHref, action: "Paste the updated link" };
  if (post.liveFixNote && post.publicationStatus === "verification_pending") return { label: "Checking the update", className: "bg-[#FBEFD6] text-[#7A4E00]", href: "", action: "" };
  if (post.liveFixNote) return { label: "Paste the updated link", className: "bg-[#FBE3DF] text-[#9B2C1F]", href: postHref, action: "Paste the updated link" };
  if (post.publicationStatus === "tracking_active") return { label: "Verified", className: "bg-[#DDF0E4] text-[#1D6340]", href: "", action: "" };
  if (post.publicationStatus === "verification_failed") return { label: "Needs a fix", className: "bg-[#FBE3DF] text-[#9B2C1F]", href: postHref, action: "Fix and check again" };
  if (post.contentStatus === "approved" && (post.publicationStatus === "awaiting_publication" || post.publicationStatus == null)) {
    return { label: "Ready to publish", className: "bg-ink text-white", href: postHref, action: "Add live link" };
  }
  if (post.publicationStatus === "verification_pending") return { label: "Checking the link", className: "bg-[#FBEFD6] text-[#7A4E00]", href: "", action: "" };
  if (post.contentStatus === "revision_requested") return { label: "Changes requested", className: "bg-[#FBE3DF] text-[#9B2C1F]", href: postHref, action: "Edit and resend" };
  if (post.contentStatus === "submitted") return { label: "In review", className: "bg-[#FBEFD6] text-[#7A4E00]", href: "", action: "" };
  return { label: contentStatusLabel(post.contentStatus), className: "bg-[#EFEAE9] text-[#4A3A37]", href: "", action: "" };
}

function postTitle(post: ContentSubmission) {
  const line = post.caption.trim().split("\n").find((part) => part.trim()) ?? "";
  return line || post.agreementLabel || post.campaign || "Post";
}

export default async function AffiliatePortalOverviewPage({
  searchParams,
}: {
  searchParams: Promise<Partial<Record<Tile, string>>>;
}) {
  const affiliate = await currentAffiliate();
  if (!affiliate) redirect("/affiliates");
  const landingAgreements = await memo(`agreements:${affiliate.code}`, () => loadAffiliateAgreements(affiliate.code)).catch(() => null);
  if (landingAgreements && sentAgreementWaiting(landingAgreements)) redirect(AFFILIATE_AGREEMENTS_PATH);

  const query = await searchParams;
  const ranges: Record<Tile, Range> = { perf: rangeOf(query.perf), agreement: rangeOf(query.agreement), pay: rangeOf(query.pay), posts: rangeOf(query.posts) };
  const currentPeriod = currentPayoutPeriod();
  const windows = Object.fromEntries(TILES.map((tile) => [tile, overviewWindow(ranges[tile], currentPeriod)])) as Record<Tile, ReturnType<typeof overviewWindow>>;
  const thisMonth = overviewWindow("this", currentPeriod);
  const rangePeriod = windows.agreement.period;
  const tileRange = (tile: Tile, override?: { label: string; detail: string } | null) => (
    <OverviewTileRange
      range={ranges[tile]}
      label={override?.label ?? windows[tile].label}
      detail={override?.detail ?? windows[tile].detail}
      links={{ this: overviewHref(ranges, tile, "this"), last: overviewHref(ranges, tile, "last") }}
    />
  );

  let conversions: ConversionSummary[] = [];
  let clickTimes: string[] = [];
  let marketing = { pendingCents: 0, heldCents: 0, approvedCents: 0, paidCents: 0 };
  let payoutItems: PayoutBoardItem[] = [];
  let ownPosts: ContentSubmission[] = [];
  let agreements: AffiliateAgreement[] = [];
  let agreementPayouts: AgreementPayoutRow[] = [];
  let socialPerformanceCents = 0;
  let loadError = "";
  let pending: Awaited<ReturnType<typeof loadUncommissionedPendingOrders>> | null = null;
  let records: Awaited<ReturnType<typeof loadMarketingCampaignRecords>> | null = null;
  try {
    const [activity, posts, payments, loadedAgreements, loadedAgreementPayouts, pendingOrders, loadedRecords, payoutBoard] = await Promise.all([
      memo(`activity:${affiliate.code}`, () => loadAffiliateActivity(affiliate.code)),
      memo(`submissions:${affiliate.code}`, () => loadContentSubmissions(affiliate.code)),
      memo(`payments:${affiliate.code}`, () => loadDeliverablePayments(affiliate.code)),
      memo(`agreements:${affiliate.code}`, () => loadAffiliateAgreements(affiliate.code)),
      memo(`agreement-payouts:${affiliate.code}`, () => loadAgreementPayoutsForCode(affiliate.code)),
      memo("unpaid-orders", () => loadUncommissionedPendingOrders()).catch(() => null),
      memo("campaign-records", () => loadMarketingCampaignRecords()).catch(() => null),
      loadAffiliatePayoutBoard(affiliate).catch(() => null),
    ]);
    conversions = activity.conversions;
    clickTimes = activity.clickTimes;
    agreements = loadedAgreements;
    agreementPayouts = loadedAgreementPayouts;
    ownPosts = posts;
    const socialMonth = socialMonthCents({ period: rangePeriod, posts: ownPosts, payments });
    socialPerformanceCents = socialMonth.socialCents + socialMonth.adjustmentCents;
    payoutItems = payoutBoard?.items ?? [];
    pending = pendingOrders;
    records = loadedRecords;
  } catch (caught) {
    loadError = caught instanceof AffiliateStoreError ? caught.message : "Could not load your overview.";
  }
  const checkoutStarts = pending ? [...pending.values()].filter((row) => row.code === affiliate.code).map((row) => row.createdAt) : [];

  let inviteName = "";
  let activeCampaigns: AffiliateActiveCampaign[] = [];
  try {
    if (!records) throw new Error("unavailable");
    const board = affiliateCampaignBoard({
      records,
      today: thisMonth.endDay,
      posts: ownPosts.map((post) => ({
        id: post.id,
        campaign: post.campaign,
        caption: post.caption,
        contentStatus: post.contentStatus,
        publicationStatus: post.publicationStatus,
        format: post.format,
        reviewNote: post.reviewNote,
        liveFixNote: post.liveFixNote,
        hasFile: Boolean(post.filePath || post.files.length),
        createdAt: post.createdAt,
        slot: post.campaign && !post.postingMonth ? post.agreementSlot : null,
        platform: post.agreementPlatform,
        type: post.agreementPostType,
      })),
      code: affiliate.code,
    });
    inviteName = board.invites[0]?.name ?? "";
    activeCampaigns = board.active.filter((campaign) => {
      const record = records.find((item) => item.name === campaign.name);
      if (!record) return false;
      const begins = record.startsOn || "0000-01-01";
      const finishes = record.endsOn || "9999-12-31";
      return begins <= thisMonth.endDay && finishes >= thisMonth.startDay;
    });
  } catch {
    inviteName = "";
  }
  const acknowledged = hasAcceptedAgreement(agreements);
  const personalCode = await memo("promo-codes", () => listPromoCodes())
    .then((codes) => personalPromoForAffiliate(codes, affiliate.code)?.code ?? null)
    .catch(() => null);
  const trackingLink = affiliateTrackingLink(affiliate.code);
  const promoLink = acknowledged && personalCode ? affiliateTrackingLink(affiliate.code, personalCode) : null;

  const countedIn = (start: number, end: number, commissioned: boolean) =>
    conversions.filter((conversion) => {
      if (conversion.dryRun || !inWindow(conversion.createdAt, start, end) || remainingSalesCents(conversion.amountCents, conversion.refundedAmountCents) <= 0) return false;
      return earnsLabCommission(conversion) === commissioned;
    }).length;
  const clicksIn = (start: number, end: number) => clickTimes.filter((createdAt) => inWindow(createdAt, start, end)).length;
  const checkoutsIn = (start: number, end: number) => checkoutStarts.filter((createdAt) => inWindow(createdAt, start, end)).length;
  const postsIn = (start: number, end: number) =>
    ownPosts.filter((post) => post.contentStatus !== "withdrawn" && post.contentStatus !== "rejected" && post.contentStatus !== "draft" && inWindow(postStamp(post), start, end));
  const viewsIn = (start: number, end: number) => sumStored(postsIn(start, end).map((post) => post.views));
  const engagementsIn = (start: number, end: number) => sumStored(postsIn(start, end).map((post) => engagementsOf(post)));

  const { windowStart, windowEnd, previousStart, previousEnd, versus } = windows.perf;
  const views = viewsIn(windowStart, windowEnd);
  const engagements = engagementsIn(windowStart, windowEnd);
  const clicks = clicksIn(windowStart, windowEnd);
  const labOrders = countedIn(windowStart, windowEnd, true);
  const plainOrders = countedIn(windowStart, windowEnd, false);
  const performance = [
    { key: "Views", value: countLabel(views ?? 0), chip: changeChip(views ?? 0, viewsIn(previousStart, previousEnd) ?? 0, versus) },
    { key: "Engagements", value: countLabel(engagements ?? 0), chip: changeChip(engagements ?? 0, engagementsIn(previousStart, previousEnd) ?? 0, versus) },
    { key: "Verified link clicks", value: countLabel(clicks), chip: changeChip(clicks, clicksIn(previousStart, previousEnd), versus) },
    { key: "Lab orders", value: String(labOrders), chip: changeChip(labOrders, countedIn(previousStart, previousEnd, true), versus) },
    { key: "Orders without commission", value: String(plainOrders), chip: changeChip(plainOrders, countedIn(previousStart, previousEnd, false), versus) },
    { key: "Checkouts not finished", value: String(checkoutsIn(windowStart, windowEnd)), chip: changeChip(checkoutsIn(windowStart, windowEnd), checkoutsIn(previousStart, previousEnd), versus) },
  ];

  const rangedItems = payoutItems.filter((item) => {
    const earnedDay = item.earnedOn.slice(0, 10);
    return earnedDay >= windows.pay.startDay && earnedDay <= windows.pay.endDay;
  });
  const payoutSum = (status: PayoutBoardItem["status"]) => rangedItems.filter((item) => item.status === status).reduce((sum, item) => sum + item.amountCents, 0);
  marketing = {
    pendingCents: payoutSum("review"),
    heldCents: payoutSum("hold"),
    approvedCents: payoutSum("approved"),
    paidCents: payoutSum("paid"),
  };

  const focus = agreementOverviewMonth(agreements, affiliate.code, rangePeriod, currentPeriod);
  const agreement = focus.preview ? null : focus.agreement;
  const waiting = agreement
    ? null
    : agreements
        .filter((item) => item.status === "awaiting_signature")
        .sort((leftItem, rightItem) => (rightItem.sentAt ?? "").localeCompare(leftItem.sentAt ?? ""))[0] ?? null;
  const preview = Boolean(focus.preview && focus.agreement && !waiting);
  const cardAgreement = agreement ?? (preview ? focus.agreement : null);
  const cardPeriod = cardAgreement ? focus.period : rangePeriod;
  const upcoming = cardAgreement || waiting ? null : upcomingAgreement(agreements, affiliate.code, rangePeriod);
  const shownAgreement = cardAgreement ?? waiting ?? upcoming;
  const monthName = formatPayoutMonth(rangePeriod);
  const cardMonthName = formatPayoutMonth(cardPeriod);
  const cardPhrase = cardPeriod === currentPeriod ? "this month" : `in ${cardMonthName}`;
  const earning = agreementMonthEarning({
    agreements,
    posts: ownPosts,
    code: affiliate.code,
    period: cardPeriod,
    snapshot: agreementPayouts.find((row) => row.period === cardPeriod) ?? null,
  });
  const required = cardAgreement ? agreementPostTotal(cardAgreement.posts) : 0;
  const board = overviewBoard(ownPosts);
  const slotRows = cardAgreement ? agreementSlotRows(board, cardAgreement.id, cardPeriod, required, cardAgreement.posts) : [];
  const shownVerified = slotRows.filter((row) => agreementSlotState(row.post) === "Verified").length;
  const left = Math.max(0, required - shownVerified);
  const pips = slotRows.map((row) => {
    const label = agreementSlotState(row.post);
    return { number: row.number, label, color: pipColor(label) };
  });
  const negotiating = Boolean(waiting && waiting.questions.length > 0);
  const payState = waiting
    ? { text: "Not active until you accept", className: "bg-[#FBF6EC] text-[#7A4E00]" }
    : paymentLine(earning, left, cardPeriod === rangePeriod ? socialPerformanceCents : 0, cardPhrase);
  const agreementTitle = shownAgreement?.title?.trim() || (cardAgreement ? `${cardMonthName} content partnership` : waiting ? "Agreement to review" : rangePeriod === currentPeriod ? "No agreement this month" : `No agreement in ${monthName}`);
  const agreementStart = shownAgreement?.effectiveOn ?? "";
  const agreementFinish = shownAgreement?.expiresOn ?? "";
  const agreementDates = agreementStart && agreementFinish ? `${shortDate(agreementStart)} – ${formatPublishDate(agreementFinish)}` : "";
  const agreementEnd = agreementFinish ? shortDate(agreementFinish) : "";
  const starts = preview ? formatPublishDate(`${cardPeriod}-01`) : upcoming?.effectiveOn ? formatPublishDate(upcoming.effectiveOn) : "";
  const statusLabel = agreement && agreementEnd ? `Active until ${agreementEnd}` : waiting ? (negotiating ? "Still negotiating" : "Waiting for you to accept") : starts ? `Starts ${starts}` : "";
  const postingNote = upcoming ? `${rangePeriod === currentPeriod ? "This month" : monthName} isn’t a posting month.` : "";
  const statusNote = waiting ? "This stays here until you accept it. Posts don’t count toward it yet." : postingNote || "An accepted agreement is what lets posts count toward the monthly rate.";
  const rate = shownAgreement?.monthlyCents ? formatCents(shownAgreement.monthlyCents) : "";
  const mix = shownAgreement ? mixSentence(shownAgreement.posts) : "";
  const first = affiliate.name.trim().split(/\s+/)[0] || affiliate.name;
  const lastPaidOn = rangedItems
    .filter((item) => item.status === "paid" && item.paidOn)
    .map((item) => item.paidOn as string)
    .sort()
    .at(-1);
  const recentPosts = [...ownPosts]
    .filter((post) => post.contentStatus !== "draft" && post.contentStatus !== "withdrawn" && inWindow(postStamp(post), windows.posts.windowStart, windows.posts.windowEnd))
    .sort((leftPost, rightPost) => (postStamp(rightPost) ?? "").localeCompare(postStamp(leftPost) ?? ""))
    .slice(0, 3);
  const createHref = acknowledged ? "/affiliates/posts/new" : "/affiliates/contracts#agreements";

  return (
    <div className="space-y-[18px]">
      <div>
        <h2 className="text-[32px] font-medium leading-tight">Welcome back, {first}</h2>
        <p className="mt-1.5 text-[15px] text-[#4A3A37]">Your posting requirements, marketing results and payments at a glance.</p>
      </div>

      {loadError ? <p className="text-ink">{loadError}</p> : null}

      {inviteName ? (
        <TimedNotice message={inviteName} tone="warm" ms={8000}>
          <span className="flex flex-wrap items-center gap-3">
            <span className="size-2 shrink-0 rounded-full bg-[#C98A1A]" aria-hidden="true" />
            <span className="min-w-[200px] flex-1">
              New campaign invitation: <b>{inviteName}</b>
            </span>
            <Link href="/affiliates/campaigns" className="text-sm font-medium text-ink underline underline-offset-4">
              Review invitation
            </Link>
          </span>
        </TimedNotice>
      ) : null}

      <section aria-labelledby="share-title" className="flex flex-col gap-3.5 rounded-[24px] bg-[#3A1814] px-6 py-[22px] text-white">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <div className="min-w-0 flex-1">
            <h3 id="share-title" className="text-lg font-semibold">Your link and code</h3>
            <p className="mt-0.5 text-sm text-white/75">Share these so visits and orders are credited to you.</p>
          </div>
          <Link href="/affiliates/marketing" className="inline-flex items-center whitespace-nowrap py-1 text-sm text-white">My marketing tools →</Link>
        </div>
        <div className="grid gap-2.5 md:grid-cols-3">
          <ShareItem
            label="Tracking link"
            value={acknowledged ? shortTrackingLink(trackingLink) : ""}
            copy={acknowledged ? trackingLink : ""}
            empty="Opens once you accept your agreement."
            copyName="Copy tracking link"
            notice="Link copied."
          />
          <ShareItem
            label="Promo code"
            value={promoLink && personalCode ? personalCode : ""}
            copy={promoLink && personalCode ? personalCode : ""}
            empty={acknowledged ? "Not assigned yet." : "Waiting on your agreement."}
            copyName="Copy promo code"
            notice="Code copied."
            code
          />
          <ShareItem
            label="Promo tracking link"
            value={promoLink ? promoLink.replace(/^https?:\/\//, "") : ""}
            copy={promoLink ?? ""}
            empty={acknowledged ? "Unlocks with your promo code." : "Waiting on your agreement."}
            copyName="Copy promo tracking link"
            notice="Promo link copied."
          />
        </div>
      </section>

      <section aria-labelledby="performance-title" className="@container flex flex-col gap-3.5 rounded-[24px] bg-white px-6 py-[22px]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h3 id="performance-title" className="flex-1 text-lg font-semibold">Performance</h3>
          <div className="order-last w-full @xl:order-none @xl:w-auto">{tileRange("perf")}</div>
          <Link href="/affiliates/stats" className="inline-flex items-center whitespace-nowrap py-1 text-sm text-ink">View stats →</Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {performance.map((item) => (
            <div key={item.key} className="flex flex-col gap-1 rounded-2xl border border-[#E8DEDC] px-[18px] py-4">
              <span className="text-sm text-[#4A3A37]">{item.key}</span>
              <span className="text-[30px] font-medium leading-none">{item.value}</span>
              {item.chip ? <span className={`mt-1 self-start rounded-full px-2 py-0.5 text-[13px] font-semibold ${item.chip.className}`}>{item.chip.text}</span> : null}
            </div>
          ))}
        </div>
      </section>

      <div className="grid items-stretch gap-[18px] xl:grid-cols-[1.6fr_1fr]">
        <section aria-labelledby="agreement-title" className="@container flex flex-col gap-[18px] rounded-[24px] border-2 border-ink bg-white px-6 py-[22px]">
          <div className="flex flex-col gap-2 @xl:flex-row @xl:items-center @xl:justify-between">
            <span className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#6B5A57]">My agreement</span>
            {tileRange("agreement", cardAgreement ? postingMonthRange(cardPeriod) : null)}
          </div>
          <div className="-mt-2 flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h3 id="agreement-title" className="text-[22px] font-semibold leading-tight">{agreementTitle}</h3>
              {statusLabel ? (
                <span className={`rounded-full px-3 py-1 text-[13px] font-semibold ${agreement ? "bg-[#DDF0E4] text-[#1D6340]" : "bg-[#FBEFD6] text-[#7A4E00]"}`}>{statusLabel}</span>
              ) : null}
            </div>
            <span className="text-sm text-[#4A3A37]">{agreementDates ? `${agreementDates}${postingNote ? `. ${postingNote}` : ""}` : statusNote}</span>
          </div>
          {(cardAgreement || waiting) && rate ? (
            <div className="flex flex-col gap-1">
              <span className="text-[38px] font-medium leading-none tracking-tight">{rate}<span className="text-lg text-[#4A3A37]">/month</span></span>
              {mix ? <span className="text-[15px] text-[#4A3A37]">{mix}</span> : null}
            </div>
          ) : null}
          {required > 0 ? (
            <div className="flex flex-col gap-3 rounded-2xl bg-[#F7F3F2] px-4 py-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2.5">
                <span className="text-[17px] font-semibold">{shownVerified} of {required} posts verified</span>
                <span className="text-sm text-[#4A3A37]">{left ? `${left} ${left === 1 ? "post" : "posts"} left ${cardPhrase}` : cardPeriod === currentPeriod ? "All done for this month" : `All done for ${cardMonthName}`}</span>
              </div>
              <div role="img" aria-label={`${shownVerified} of ${required} posts verified`} className="grid gap-1" style={{ gridTemplateColumns: `repeat(${Math.max(pips.length, 1)}, minmax(0, 1fr))` }}>
                {pips.map((pip) => (
                  <span key={pip.number} className="h-2.5 rounded-full" style={{ background: pip.color }} title={`Post ${pip.number} · ${pip.label}`} />
                ))}
              </div>
              {pips.length > 6 ? (
                <ul className="flex flex-col gap-1.5">
                  {pipGroups(pips).map((group) => (
                    <li key={group.label} className="flex items-center gap-2 text-sm text-[#4A3A37]">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: group.color }} />
                      <span className="min-w-0 flex-1">{group.label}</span>
                      <span className="font-semibold text-ink">{group.count}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.max(pips.length, 1)}, minmax(0, 1fr))` }}>
                  {pips.map((pip) => (
                    <span key={pip.number} className="text-[13px] text-[#4A3A37]"><b className="font-semibold text-ink">Post {pip.number}</b> · {pip.label}</span>
                  ))}
                </div>
              )}
            </div>
          ) : null}
          <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl px-4 py-3 ${payState.className}`}>
            <span className="text-sm text-[#4A3A37]">{cardPeriod === currentPeriod ? "This month’s payment" : `${cardMonthName} payment`}</span>
            <span className="text-[15px] font-semibold">{payState.text}</span>
          </div>
          <span className="text-[13px] text-[#6B5A57]">Only verified posts count. Progress resets on the 1st of each month. Campaign posts don’t count toward this agreement.</span>
          <div className="flex flex-wrap gap-2.5">
            <Link href={createHref} className={inkButton}>{acknowledged ? "Create post" : "Accept agreement"}</Link>
            <Link href="/affiliates/contracts" className={quietButton}>View agreement</Link>
          </div>
        </section>

        <section aria-labelledby="payments-title" className="@container flex flex-col gap-3 rounded-[24px] bg-white px-6 py-[22px]">
          <div className="flex items-baseline gap-3">
            <h3 id="payments-title" className="flex-1 text-lg font-semibold">Payments</h3>
            <Link href="/affiliates/payouts" className="inline-flex items-center py-1 text-sm text-ink">View payouts →</Link>
          </div>
          {tileRange("pay")}
          <div className="flex flex-col gap-0.5 rounded-2xl bg-[#F7F3F2] px-4 py-3.5">
            <span className="text-sm text-[#4A3A37]">Approved, not sent</span>
            <span className="text-[26px] font-medium">{formatCents(marketing.approvedCents)}</span>
            <span className="text-[13px] text-[#6B5A57]">Waiting to be sent</span>
          </div>
          <div className="flex flex-col gap-0.5 rounded-2xl bg-[#F7F3F2] px-4 py-3.5">
            <span className="text-sm text-[#4A3A37]">Needs approval</span>
            <span className="text-[26px] font-medium">{formatCents(marketing.pendingCents)}</span>
            <span className="text-[13px] text-[#6B5A57]">Earned, not approved yet</span>
          </div>
          {marketing.heldCents > 0 ? (
            <div className="flex flex-col gap-0.5 rounded-2xl bg-[#F7F3F2] px-4 py-3.5">
              <span className="text-sm text-[#4A3A37]">On hold</span>
              <span className="text-[26px] font-medium">{formatCents(marketing.heldCents)}</span>
            </div>
          ) : null}
          <div className="flex flex-col gap-0.5 rounded-2xl bg-[#F7F3F2] px-4 py-3.5">
            <span className="text-sm text-[#4A3A37]">Paid</span>
            <span className="text-[26px] font-medium">{formatCents(marketing.paidCents)}</span>
            <span className="text-[13px] text-[#6B5A57]">{lastPaidOn ? `Last paid ${formatPublishDate(lastPaidOn.slice(0, 10))}` : marketing.paidCents > 0 ? "Paid in this range" : "Nothing paid in this range"}</span>
          </div>
          <span className="text-[13px] text-[#6B5A57]">Payments are sent manually after approval.</span>
        </section>
      </div>

      {activeCampaigns.length > 0 ? (
        <section aria-labelledby="campaign-tracker-title" className="flex flex-col gap-[18px] rounded-[24px] bg-white px-6 py-[22px]">
          <div className="flex items-baseline gap-3">
            <h3 id="campaign-tracker-title" className="flex-1 text-lg font-semibold">Campaign posts</h3>
            <Link href="/affiliates/campaigns" className="inline-flex items-center py-1 text-sm text-ink">View campaigns →</Link>
          </div>
          {activeCampaigns.map((campaign) => {
            const verified = campaign.posts.filter((slot) => slot.label === "Verified").length;
            const required = campaign.posts.length;
            const left = Math.max(0, required - verified);
            const next = campaign.posts.find((slot) => slot.actionLabel);
            return (
              <div key={campaign.name} className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1 basis-[220px]">
                    <h4 className="text-[22px] font-semibold leading-tight">{campaign.name}</h4>
                    <span className="mt-1 block text-sm text-[#4A3A37]">{campaign.content} · due {campaign.due}</span>
                  </div>
                  <span className="rounded-full bg-[#EFECE1] px-3 py-1 text-[13px] font-semibold text-[#5A2A24]">{campaign.status}</span>
                </div>
                {required > 0 ? (
                  <div className="flex flex-col gap-2.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2.5">
                      <span className="text-[17px] font-semibold">{verified} of {required} posts verified</span>
                      <span className="text-[15px] text-[#4A3A37]">{left ? `${left} ${left === 1 ? "post" : "posts"} left` : "All required posts are verified"} · {campaign.earned}</span>
                    </div>
                    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.max(required, 1)}, minmax(0, 1fr))` }}>
                      {campaign.posts.map((slot) => (
                        <div key={slot.key} className="flex flex-col gap-1.5">
                          <span aria-hidden="true" className="h-3.5 rounded-[7px]" style={{ background: CAMPAIGN_PIP[slot.tone] }} />
                          {slot.postId ? (
                            <Link href={campaignPostHref(campaign.name, slot)} className="rounded-md px-1 text-[13px] text-[#4A3A37] underline-offset-2 transition-colors duration-200 hover:bg-[#EFEAE9] hover:underline">{slot.title} · {slot.label}</Link>
                          ) : (
                            <span className="text-[13px] text-[#4A3A37]">{slot.title} · {slot.label}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
                {next ? (
                  <Link href={campaignPostHref(campaign.name, next)} className={`${inkButton} self-start`}>{next.actionLabel}</Link>
                ) : null}
              </div>
            );
          })}
          <span className="text-[13px] text-[#6B5A57]">The campaign is paid once every required post is verified. These posts don’t count toward the monthly agreement.</span>
        </section>
      ) : null}

      <div className="grid items-start gap-[18px] xl:grid-cols-[1.6fr_1fr]">
        <section aria-labelledby="recent-posts-title" className="@container flex flex-col rounded-[24px] bg-white px-6 py-[22px]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pb-3">
            <h3 id="recent-posts-title" className="flex-1 text-lg font-semibold">Recent posts</h3>
            <div className="order-last w-full @xl:order-none @xl:w-auto">{tileRange("posts")}</div>
            <Link href="/affiliates/posts" className="inline-flex items-center whitespace-nowrap py-1 text-sm text-ink">View all posts →</Link>
          </div>
          {recentPosts.length === 0 ? (
            <p className="border-t border-[#F0E8E6] py-3 text-sm text-[#6B5A57]">No posts in this range.</p>
          ) : (
            recentPosts.map((post) => {
              const status = postStatus(post);
              const when = publishDateValue(postStamp(post)?.slice(0, 10)) ? formatPublishDate(postStamp(post)!.slice(0, 10)) : "";
              const kind = recentKind(post, board, agreements);
              return (
                <div key={post.id} className="flex flex-wrap items-center gap-3.5 border-t border-[#F0E8E6] py-3">
                  <span aria-hidden="true" className="size-11 shrink-0 rounded-[10px] bg-[linear-gradient(135deg,#E33D4D,#331110)]" />
                  <span className="min-w-[180px] flex-1">
                    <span className="block text-[15px] font-semibold">{postTitle(post)}</span>
                    <span className="mt-0.5 block text-[13px] text-[#6B5A57]">{[kind, when].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className={`rounded-full px-3 py-1 text-[13px] font-semibold ${status.className}`}>{status.label}</span>
                  {status.action ? (
                    <Link href={status.href} className="text-sm font-medium text-ink">{status.action}</Link>
                  ) : null}
                </div>
              );
            })
          )}
        </section>

        <section aria-labelledby="quick-actions-title" className="flex flex-col gap-2.5 rounded-[24px] bg-white px-6 py-[22px]">
          <h3 id="quick-actions-title" className="mb-1 text-lg font-semibold">Quick actions</h3>
          <Link href={createHref} className={`${inkButton} h-[50px]`}>{acknowledged ? "+ Create post" : "Accept agreement"}</Link>
          <Link href="/affiliates/contracts" className={`${quietButton} h-[50px]`}>View agreement</Link>
          <Link href="/affiliates/payouts" className={`${quietButton} h-[50px]`}>View payouts</Link>
        </section>
      </div>
    </div>
  );
}

function ShareItem({ label, value, copy, empty, copyName, notice, code = false }: { label: string; value: string; copy: string; empty: string; copyName: string; notice: string; code?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-2xl bg-white px-4 py-3.5 text-ink">
      <span className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#6B5A57]">{label}</span>
      {value ? (
        <div className="flex min-w-0 items-center gap-2">
          <span className={`min-w-0 flex-1 truncate ${code ? "font-mono text-xl font-semibold tracking-[0.08em]" : "font-mono text-sm"}`} title={value}>{value}</span>
          <CopyTrackingLink url={copy} label="Copy" tone="dark" accessibleName={copyName} copiedNotice={notice} failedNotice="Couldn't copy it." />
        </div>
      ) : (
        <span className="text-sm text-[#6B5A57]">{empty}</span>
      )}
    </div>
  );
}
