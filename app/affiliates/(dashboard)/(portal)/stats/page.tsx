import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AffiliateStatsBoard } from "@/components/affiliate/AffiliateStatsBoard";
import { TimedNotice } from "@/components/affiliate/TimedNotice";
import { loadAffiliateAgreements, type AffiliateAgreement } from "@/lib/affiliate/agreements";
import { agreementPostMonth } from "@/lib/affiliate/agreement-earnings";
import { agreementPostTotal } from "@/lib/affiliate/agreement-partnership";
import { memo } from "@/lib/affiliate/memo";
import { loadMarketingEvents } from "@/lib/affiliate/marketing-events";
import { toAffiliateOrder } from "@/lib/affiliate/order-view";
import { placedSlotNumber, postIdentity, postPlaceLabel, postTypeLabel, type AgreementBoardPost } from "@/lib/affiliate/post-agreement";
import { loadContentSubmissions, refreshDueMetrics, type ContentSubmission } from "@/lib/affiliate/post-review";
import { adjustedCommissionCents, remainingSalesCents } from "@/lib/affiliate/refunds";
import { boardKind, boardPlatform, utcDay, type SaleDayCount, type SalePeriodRefs, type StatsBoardDay, type StatsBoardPost } from "@/lib/affiliate/stats-board";
import { payoutPeriod } from "@/lib/affiliate/payouts";
import { loadAffiliateActivity, loadUncommissionedPendingOrders, type ConversionSummary } from "@/lib/affiliate/store";
import { currentAffiliate } from "../../../current";

export const metadata: Metadata = {
  title: "Stats",
  robots: { index: false, follow: false },
};
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const socialErrors: Record<string, string> = {
  social: "That social account could not be connected.",
  "social-setup": "Reporting is not set up for that network.",
  "social-denied": "The connection was cancelled.",
  "social-page": "Connect a Facebook Page to import posts.",
  "social-channel": "This Google account has no YouTube channel.",
};

function titleOf(caption: string) {
  const line = caption.split("\n").map((part) => part.trim()).find(Boolean) ?? "";
  return line.slice(0, 80) || "Untitled post";
}

function postedOn(post: ContentSubmission) {
  return (post.publishedAt || post.createdAt || "").slice(0, 10);
}

function agreementRows(posts: ContentSubmission[]): AgreementBoardPost[] {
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
    title: titleOf(post.caption),
    agreementSlot: post.agreementSlot,
    format: post.format,
    fileCount: post.files.length || (post.filePath ? 1 : 0),
    agreementPlatform: post.agreementPlatform,
    agreementPostType: post.agreementPostType,
    liveFixNote: post.liveFixNote,
  }));
}

function agreementLabel(post: ContentSubmission, rows: AgreementBoardPost[], agreements: readonly AffiliateAgreement[]) {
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
  return postIdentity(place, type);
}

function boardPost(post: ContentSubmission, label: string): StatsBoardPost | null {
  const day = postedOn(post);
  if (!day) return null;
  const platform = boardPlatform(post.format, post.postUrl);
  const kind = boardKind(post.format, post.files.length, platform);
  return {
    id: post.id,
    title: titleOf(post.caption),
    platform,
    kind,
    campaign: post.campaign,
    agreementLabel: label,
    postedOn: day,
    views: post.views,
    likes: post.likes,
    comments: post.comments,
    shares: post.shares,
    saves: post.saves,
  };
}

function boardSales(conversions: ConversionSummary[]) {
  const days = new Map<string, SaleDayCount>();
  const periods = new Map<string, SalePeriodRefs>();
  for (const conversion of conversions) {
    if (conversion.dryRun || !conversion.createdAt) continue;
    const period = payoutPeriod(conversion.createdAt);
    if (!period || remainingSalesCents(conversion.amountCents, conversion.refundedAmountCents) <= 0) continue;
    const commissionCents = adjustedCommissionCents(conversion.commissionCents, conversion.commissionRefundedCents);
    const commissioned = conversion.orderKind === "lab" && commissionCents > 0;
    const countedCommission = commissioned ? commissionCents : 0;
    const day = conversion.createdAt.slice(0, 10);
    const dayKey = `${day}:${commissioned}`;
    const dayRow = days.get(dayKey) ?? { day, commissioned, orders: 0, commissionCents: 0 };
    dayRow.orders += 1;
    dayRow.commissionCents += countedCommission;
    days.set(dayKey, dayRow);
    const periodKey = `${period}:${commissioned}`;
    const periodRow = periods.get(periodKey) ?? { period, commissioned, orders: 0, commissionCents: 0, refs: [] };
    periodRow.orders += 1;
    periodRow.commissionCents += countedCommission;
    periodRow.refs.push(toAffiliateOrder({ orderId: conversion.orderId }).ref);
    periods.set(periodKey, periodRow);
  }
  return { days: [...days.values()], periods: [...periods.values()] };
}

function published(post: ContentSubmission) {
  return post.contentStatus === "approved" && (post.publicationStatus === "tracking_active" || Boolean(post.postUrl));
}

function trafficDays(events: { kind: string; payable: boolean; excluded?: boolean; createdAt: string }[]): StatsBoardDay[] {
  const days = new Map<string, StatsBoardDay>();
  for (const event of events) {
    if (!event.payable || event.excluded || (event.kind !== "click" && event.kind !== "page_view")) continue;
    const day = event.createdAt.slice(0, 10);
    const current = days.get(day) ?? { day, clicks: 0, pageViews: 0 };
    if (event.kind === "click") current.clicks += 1;
    else current.pageViews += 1;
    days.set(day, current);
  }
  return [...days.values()];
}

export default async function AffiliateStatsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string; tab?: string }>;
}) {
  const affiliate = await currentAffiliate();
  if (!affiliate) redirect("/affiliates");
  const query = await searchParams;
  const initialTab = query.tab === "web" || query.tab === "posts" || query.tab === "labs" ? query.tab : "social";
  const socialError = query.error ? socialErrors[query.error] ?? "" : "";
  let posts: StatsBoardPost[] = [];
  let traffic: StatsBoardDay[] = [];
  let saleDays: SaleDayCount[] = [];
  let salePeriods: SalePeriodRefs[] = [];
  let checkoutStarts: string[] | null = null;
  let unavailable = "";
  try {
    void memo(`stats-refresh:${affiliate.code}`, () => refreshDueMetrics(affiliate.code, 8)).catch((caught: unknown) => {
      console.error("[affiliate] post metrics refresh failed", caught instanceof Error ? caught.message : "unknown");
    });
    const [submissions, agreements, events, activity, pending] = await Promise.all([
      memo(`submissions:${affiliate.code}`, () => loadContentSubmissions(affiliate.code)),
      memo(`agreements:${affiliate.code}`, () => loadAffiliateAgreements(affiliate.code)).catch(() => [] as AffiliateAgreement[]),
      memo(`marketing-events:${affiliate.code}`, () => loadMarketingEvents({ code: affiliate.code })),
      memo(`activity:${affiliate.code}`, () => loadAffiliateActivity(affiliate.code)),
      memo("unpaid-orders", () => loadUncommissionedPendingOrders()).catch(() => null),
    ]);
    const rows = agreementRows(submissions);
    posts = submissions.filter(published).map((post) => boardPost(post, agreementLabel(post, rows, agreements))).filter((post): post is StatsBoardPost => post !== null);
    traffic = trafficDays(events);
    const sales = boardSales(activity.conversions);
    saleDays = sales.days;
    salePeriods = sales.periods;
    checkoutStarts = pending ? [...pending.values()].filter((row) => row.code === affiliate.code).map((row) => row.createdAt) : null;
  } catch {
    unavailable = "Stats are unavailable right now.";
  }

  const statsNotice =
    query.notice === "connected"
      ? "Account connected."
      : query.notice === "disconnected"
        ? "Account disconnected."
        : query.notice === "disconnected-facebook"
          ? "Leader Health is disconnected. You can also remove Leader Health in Facebook under Settings, Security, Apps and websites."
          : query.notice === "disconnected-tiktok"
            ? "Leader Health is disconnected. You can also remove Leader Health in TikTok under Settings, Security, Manage app permissions."
            : query.notice === "disconnected-youtube"
              ? "Leader Health is disconnected. You can also remove Leader Health in your Google Account under Security, Third-party apps and services."
              : "";

  return (
    <section className="min-w-0" aria-labelledby="portal-stats-title">
      <h2 id="portal-stats-title" className="sr-only font-medium">Stats</h2>
      {socialError ? <TimedNotice message={socialError} tone="warn" query="error" className="mb-4" /> : null}
      {statsNotice ? <TimedNotice message={statsNotice} tone="plain" query="notice" className="mb-4" /> : null}
      {unavailable ? <p className="text-ink">{unavailable}</p> : <AffiliateStatsBoard today={utcDay()} posts={posts} traffic={traffic} saleDays={saleDays} salePeriods={salePeriods} checkoutStarts={checkoutStarts} initialTab={initialTab} />}
    </section>
  );
}
