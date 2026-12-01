import { loadAffiliateAgreements } from "./agreements";
import { agreementMonthEarning } from "./agreement-earnings";
import { loadAgreementPayoutsForCode } from "./agreement-payouts";
import { campaignPayouts } from "./campaign-list";
import { LAB_COMMISSIONS_ENABLED } from "./code";
import { loadDeliverablePayments } from "./deliverable-payments";
import { formatCommissionRate } from "./format";
import { memo } from "./memo";
import { loadMarketingEvents, loadWebsitePayoutsForCode } from "./marketing-events";
import { toAffiliateOrder } from "./order-view";
import { eventPeriod, websiteMonthAmount } from "./payment-rates";
import { loadPaymentRates } from "./payment-store";
import { buildPayoutItems, labPayoutRows, type PayoutBoardItem, type PayoutBoardMonthly, type PayoutBoardWebsite, type PayoutLabInput, type PayoutLabPeriod } from "./payout-board";
import { currentPayoutPeriod, loadPayoutRecords, payoutLines, payoutPeriod, type PayoutLine } from "./payouts";
import { loadContentSubmissions } from "./post-review";
import { adjustedCommissionCents, remainingSalesCents } from "./refunds";
import { loadMarketingCampaignRecords } from "./roi-store";
import { utcDay } from "./stats-board";
import { loadAffiliateConversions, type AffiliateSummary, type ConversionSummary } from "./store";

export async function loadAffiliatePayoutBoard(affiliate: AffiliateSummary) {
  const today = utcDay();
  const code = affiliate.code;
  const [posts, payments, events, websitePayouts, rates, conversions, payouts, agreements, agreementPayouts, records] = await Promise.all([
    memo(`submissions:${code}`, () => loadContentSubmissions(code)),
    memo(`payments:${code}`, () => loadDeliverablePayments(code)),
    memo(`marketing-events:${code}`, () => loadMarketingEvents({ code })),
    memo(`website-payouts:${code}`, () => loadWebsitePayoutsForCode(code)),
    memo("payment-rates", () => loadPaymentRates()),
    LAB_COMMISSIONS_ENABLED ? memo(`conversions:${code}`, () => loadAffiliateConversions(code)) : Promise.resolve([]),
    LAB_COMMISSIONS_ENABLED ? memo(`payout-records:${code}`, () => loadPayoutRecords(code)) : Promise.resolve([]),
    memo(`agreements:${code}`, () => loadAffiliateAgreements(code)),
    memo(`agreement-payouts:${code}`, () => loadAgreementPayoutsForCode(code)),
    memo("campaign-records", () => loadMarketingCampaignRecords()),
  ]);
  const monthlyPeriods = new Set<string>([currentPayoutPeriod(), ...agreementPayouts.map((row) => row.period)]);
  for (const post of posts) {
    const period = eventPeriod(post.publishedAt ?? "");
    if (period) monthlyPeriods.add(period);
  }
  const monthlies: PayoutBoardMonthly[] = [...monthlyPeriods].flatMap((period) => {
    const snapshot = agreementPayouts.find((row) => row.period === period) ?? null;
    const earning = agreementMonthEarning({ agreements, posts, code: affiliate.code, period, snapshot });
    if (earning.status === "none") return [];
    return [
      {
        period,
        rateCents: earning.rateCents,
        requiredPosts: earning.requiredPosts,
        verifiedPosts: earning.verifiedPosts,
        earnedCents: earning.earnedCents,
        status: earning.status,
        approvedAt: snapshot?.approvedAt ?? null,
        paidAt: snapshot?.paidAt ?? null,
        reference: snapshot?.reference ?? "",
      },
    ];
  });
  const periods = new Set<string>([currentPayoutPeriod(), ...websitePayouts.map((row) => row.period)]);
  for (const event of events) {
    const period = eventPeriod(event.createdAt);
    if (period) periods.add(period);
  }
  const websites: PayoutBoardWebsite[] = [...periods].map((period) => {
    const snapshot = websitePayouts.find((row) => row.period === period) ?? null;
    const website = websiteMonthAmount({ events, code: affiliate.code, period, rates, snapshot });
    return {
      period,
      clicks: website.clicks,
      pageViews: website.pageViews,
      amountCents: website.amountCents,
      status: website.status,
      clickRateCents: website.clickRateCents,
      pageViewRateCents: website.pageViewRateCents,
      paidAt: snapshot?.paidAt ?? null,
      approvedAt: snapshot?.approvedAt ?? null,
      reference: snapshot?.reference ?? "",
    };
  });
  const labRows = labInputs(
    conversions,
    payoutLines({ affiliates: [{ code: affiliate.code, name: affiliate.name }], orders: conversions, payouts }),
    `${formatCommissionRate(affiliate)} of each completed lab order`,
  );
  const items: PayoutBoardItem[] = buildPayoutItems({
    today,
    posts: posts.map((post) => ({
      id: post.id,
      caption: post.caption,
      format: post.format,
      campaign: post.campaign,
      publishedAt: post.publishedAt,
      createdAt: post.createdAt,
      agreedFeeCents: post.agreedFeeCents,
      viewRateCents: post.viewRateCents,
      engagementRateCents: post.engagementRateCents,
      maxPayCents: post.maxPayCents,
      trackingDays: post.trackingDays,
      views: post.views,
      metricsRecordedAt: post.metricsRecordedAt,
      likes: post.likes,
      comments: post.comments,
      shares: post.shares,
      saves: post.saves,
      contentStatus: post.contentStatus,
      publicationStatus: post.publicationStatus,
      deliverableHoldStartedAt: post.deliverableHoldStartedAt,
      deliverableRecheckedAt: post.deliverableRecheckedAt,
      deliverableForfeitedAt: post.deliverableForfeitedAt,
    })),
    payments: payments.map((payment) => ({
      postId: payment.postId,
      amountCents: payment.amountCents,
      status: payment.status,
      approvedAt: payment.approvedAt,
      paidCents: payment.paidCents,
      paidAt: payment.paidAt,
      reference: payment.reference,
      adjustmentCents: payment.adjustmentCents,
      adjustmentReason: payment.adjustmentReason,
    })),
    websites,
    labs: labRows,
    monthlies,
    campaigns: campaignPayouts({ records, code: affiliate.code, posts }),
  });
  const labs: PayoutLabPeriod[] = labPayoutRows(labRows, today).periods;
  return { today, items, labs };
}

function labInputs(conversions: ConversionSummary[], lines: PayoutLine[], terms: string): PayoutLabInput[] {
  const groups = new Map<string, { amountCents: number; refs: PayoutLabInput["refs"] }>();
  for (const conversion of conversions) {
    if (conversion.dryRun || conversion.orderKind !== "lab") continue;
    if (remainingSalesCents(conversion.amountCents, conversion.refundedAmountCents) <= 0) continue;
    const period = payoutPeriod(conversion.createdAt);
    if (!period) continue;
    const current = groups.get(period) ?? { amountCents: 0, refs: [] };
    current.amountCents += adjustedCommissionCents(conversion.commissionCents, conversion.commissionRefundedCents);
    current.refs.push({
      id: toAffiliateOrder({ orderId: conversion.orderId }).ref,
      source: conversion.promoCode ? "Promo code" : "Tracking link",
    });
    groups.set(period, current);
  }
  return [...groups.entries()].map(([period, group]) => {
    const periodLines = lines.filter((line) => line.period === period);
    const paid = periodLines.filter((line) => line.status === "paid");
    const approved = periodLines.find((line) => line.status === "approved");
    const pending = periodLines.find((line) => line.status === "pending");
    const paidCents = paid.reduce((sum, line) => sum + (line.paidCents ?? line.earnedCents), 0);
    const latest = [...paid].sort((left, right) => (right.paidAt ?? "").localeCompare(left.paidAt ?? ""))[0];
    if (group.amountCents > 0 && paidCents >= group.amountCents && !approved && !pending) {
      return { period, amountCents: group.amountCents, conversions: group.refs.length, status: "paid" as const, paidOn: latest?.paidAt ?? null, approvedOn: latest?.paidAt ?? null, reference: latest?.reference ?? "", terms, refs: group.refs };
    }
    if (approved && !pending) {
      return { period, amountCents: group.amountCents, conversions: group.refs.length, status: "approved" as const, paidOn: null, approvedOn: approved.approvedAt, reference: "", terms, refs: group.refs };
    }
    return { period, amountCents: group.amountCents, conversions: group.refs.length, status: "pending" as const, paidOn: null, approvedOn: null, reference: "", terms, refs: group.refs };
  });
}
