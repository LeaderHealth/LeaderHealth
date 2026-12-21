import { loadAdRights } from "./ad-rights";
import { loadAffiliateAgreements } from "./agreements";
import { agreementMonthEarning } from "./agreement-earnings";
import { loadAgreementPayoutsForCode } from "./agreement-payouts";
import { campaignPayouts } from "./campaign-list";
import { loadDeliverablePayments } from "./deliverable-payments";
import { memo } from "./memo";
import { loadMarketingEvents, loadWebsitePayoutsForCode } from "./marketing-events";
import { eventPeriod, websiteMonthAmount } from "./payment-rates";
import { loadPaymentRates } from "./payment-store";
import { buildPayoutItems, type PayoutBoardItem, type PayoutBoardMonthly, type PayoutBoardWebsite } from "./payout-board";
import { currentPayoutPeriod } from "./payouts";
import { loadContentSubmissions } from "./post-review";
import { loadMarketingCampaignRecords } from "./roi-store";
import { utcDay } from "./stats-board";
import { type AffiliateSummary } from "./store";

export async function loadAffiliatePayoutBoard(affiliate: AffiliateSummary) {
  const today = utcDay();
  const code = affiliate.code;
  const [posts, payments, events, websitePayouts, rates, agreements, agreementPayouts, records, rights] = await Promise.all([
    memo(`submissions:${code}`, () => loadContentSubmissions(code)),
    memo(`payments:${code}`, () => loadDeliverablePayments(code)),
    memo(`marketing-events:${code}`, () => loadMarketingEvents({ code })),
    memo(`website-payouts:${code}`, () => loadWebsitePayoutsForCode(code)),
    memo("payment-rates", () => loadPaymentRates()),
    memo(`agreements:${code}`, () => loadAffiliateAgreements(code)),
    memo(`agreement-payouts:${code}`, () => loadAgreementPayoutsForCode(code)),
    memo("campaign-records", () => loadMarketingCampaignRecords()),
    memo(`ad-rights:${code}`, () => loadAdRights(code)),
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
    monthlies,
    campaigns: campaignPayouts({ records, code: affiliate.code, posts }),
    rights: rights.map((row) => ({
      id: row.id,
      caption: posts.find((post) => post.id === row.postId)?.caption ?? "",
      amountCents: row.amountCents,
      days: row.days,
      note: row.note,
      requestStatus: row.requestStatus,
      payoutStatus: row.payoutStatus,
      acceptedAt: row.acceptedAt,
      approvedAt: row.approvedAt,
      paidAt: row.paidAt,
      paidCents: row.paidCents,
      reference: row.reference,
    })),
  });
  return { today, items, labs: [] };
}
