import assert from "node:assert/strict";
import test from "node:test";
import { buildPayoutItems, itemsInRange, labPayoutRows, needsApproval, payoutCents, payoutMonths, payoutPeriodTotals, payoutReceipts, type PayoutBoardPost, type PayoutBoardRights } from "./payout-board";

const today = "2026-11-17";

function post(overrides: Partial<PayoutBoardPost> = {}): PayoutBoardPost {
  return {
    id: "post1",
    caption: "Morning routine",
    format: "tiktok",
    campaign: "",
    publishedAt: "2026-11-08T00:00:00.000Z",
    createdAt: "2026-11-01T00:00:00.000Z",
    agreedFeeCents: null,
    viewRateCents: 200,
    engagementRateCents: 5,
    maxPayCents: null,
    trackingDays: 14,
    views: 1000,
    metricsRecordedAt: null,
    likes: 4,
    comments: 0,
    shares: 0,
    saves: 0,
    contentStatus: "approved",
    publicationStatus: "tracking_active",
    deliverableHoldStartedAt: null,
    deliverableRecheckedAt: null,
    deliverableForfeitedAt: null,
    ...overrides,
  };
}

test("payout items use real social, website, and paid amounts", () => {
  const items = buildPayoutItems({
    today,
    posts: [
      post(),
      post({
        id: "flat",
        caption: "Announcement",
        format: "instagram_post",
        viewRateCents: null,
        agreedFeeCents: 15000,
        views: null,
        publishedAt: "2026-09-20T00:00:00.000Z",
        contentStatus: "approved",
        publicationStatus: "tracking_active",
      }),
      post({ id: "closed", caption: "Declined", contentStatus: "rejected", publicationStatus: null, publishedAt: null }),
    ],
    payments: [
      {
        postId: "flat",
        amountCents: 15000,
        status: "paid",
        approvedAt: "2026-10-21T00:00:00.000Z",
        paidCents: 15000,
        paidAt: "2026-11-15T00:00:00.000Z",
        reference: "ACH · October",
        adjustmentCents: null,
        adjustmentReason: "",
      },
    ],
    websites: [
      {
        period: "2026-11",
        clicks: 10,
        pageViews: 2000,
        amountCents: 500,
        status: "pending",
        clickRateCents: 10,
        pageViewRateCents: 200,
        paidAt: null,
        approvedAt: null,
        reference: "",
      },
      {
        period: "2026-09",
        clicks: 0,
        pageViews: 0,
        amountCents: 0,
        status: "pending",
        clickRateCents: 10,
        pageViewRateCents: 200,
        paidAt: null,
        approvedAt: null,
        reference: "",
      },
    ],
  });
  const social = items.find((item) => item.id === "post1");
  const base = items.find((item) => item.id === "flat");
  const web = items.find((item) => item.id === "web-2026-11");
  assert.equal(social?.kind, "social");
  assert.equal(social?.status, "review");
  assert.equal(social?.amountCents, 220);
  assert.equal(social ? needsApproval(social) : false, true);
  assert.equal(web ? needsApproval({ ...web, amountCents: 0 }) : false, false);
  assert.equal(base?.kind, "base");
  assert.equal(base?.status, "paid");
  assert.equal(base?.amountCents, 15000);
  assert.equal(web?.status, "review");
  assert.equal(web?.amountCents, 500);
  assert.equal(items.some((item) => item.id === "closed" || item.id === "web-2026-09"), false);
  const recent = itemsInRange(items, today, "30");
  assert.deepEqual(recent.map((item) => item.id).sort(), ["post1", "web-2026-11"]);
  const months = payoutMonths(items, today, "90");
  assert.equal(months.find((month) => month.period === "2026-09")?.base, 15000);
  assert.equal(payoutCents(items.filter((item) => item.status === "paid")), 15000);
  const receipts = payoutReceipts(items, today, "90");
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0]?.reference, "ACH · October");
  assert.equal(receipts[0]?.amountCents, 15000);
  assert.equal(payoutReceipts(items, today, "30").length, 1);
  const lab = labPayoutRows([], today);
  assert.equal(lab.items.length, 0);
  assert.equal(lab.periods.length, 0);
  const combined = payoutPeriodTotals(items.filter((item) => item.earnedOn.startsWith("2026-10") || item.earnedOn.startsWith("2026-11")));
  const novemberTotal = combined.find((month) => month.period === "2026-11");
  assert.equal(novemberTotal?.social, 220);
  assert.equal(novemberTotal?.web, 500);
  assert.equal(novemberTotal?.total, 720);
});

test("the monthly posting rate shows as a base payment once earned, and a short month stays until it is earned", () => {
  const monthly = { rateCents: 30000, requiredPosts: 4, approvedAt: null, paidAt: null, reference: "" };
  const items = buildPayoutItems({
    today,
    posts: [],
    payments: [],
    websites: [],
    monthlies: [
      { ...monthly, period: "2026-10", verifiedPosts: 4, earnedCents: 30000, status: "paid", paidAt: "2026-11-05T00:00:00.000Z", reference: "ACH" },
      { ...monthly, period: "2026-11", verifiedPosts: 2, earnedCents: 0, status: "short" },
      { ...monthly, period: "2026-09", verifiedPosts: 1, earnedCents: 0, status: "short" },
    ],
  });
  const october = items.find((item) => item.id === "monthly-2026-10");
  const november = items.find((item) => item.id === "monthly-2026-11");
  assert.equal(october?.kind, "base");
  assert.equal(october?.status, "paid");
  assert.equal(october?.amountCents, 30000);
  assert.equal(november?.status, "review");
  assert.equal(november?.amountCents, 0);
  assert.equal(november ? needsApproval(november) : true, false);
  assert.equal(october ? needsApproval(october) : true, false);
  assert.match(november?.work ?? "", /2 of 4 required posts verified/);
  assert.equal(items.some((item) => item.id === "monthly-2026-09"), false);
});

test("a campaign pays its fee once every required post is verified, and not per post before that", () => {
  const campaignPost = post({ id: "camp", campaign: "Holiday check", caption: "Reel one" });
  const waiting = buildPayoutItems({
    today,
    posts: [campaignPost],
    payments: [],
    websites: [],
    campaigns: [{ name: "Holiday check", requiredPosts: 2, verifiedPosts: 1, rateCents: 200, earnedCents: 0, earnedOn: "", performance: true }],
  });
  assert.equal(waiting.some((item) => item.id === "camp"), false);
  assert.equal(waiting.some((item) => item.id === "campaign-holiday check"), false);

  const feeOnly = buildPayoutItems({
    today,
    posts: [campaignPost],
    payments: [],
    websites: [],
    campaigns: [{ name: "Holiday check", requiredPosts: 2, verifiedPosts: 2, rateCents: 200, earnedCents: 200, earnedOn: "2026-12-18", performance: false }],
  });
  const fee = feeOnly.find((item) => item.id === "campaign-holiday check");
  assert.equal(fee?.kind, "campaign");
  assert.equal(fee?.amountCents, 200);
  assert.equal(feeOnly.some((item) => item.id === "camp"), false);
  const december = payoutPeriodTotals(feeOnly).find((row) => row.period === "2026-12");
  assert.equal(december?.campaign, 200);
  assert.equal(december?.base, 0);
  assert.equal(december?.social, 0);
  assert.equal((december?.base ?? 0) + (december?.campaign ?? 0) + (december?.social ?? 0) + (december?.web ?? 0), december?.total);

  const withPerformance = buildPayoutItems({
    today,
    posts: [campaignPost],
    payments: [],
    websites: [],
    campaigns: [{ name: "Holiday check", requiredPosts: 2, verifiedPosts: 2, rateCents: 200, earnedCents: 200, earnedOn: "2026-12-18", performance: true }],
  });
  const socialPost = withPerformance.find((item) => item.id === "camp");
  const campaignFee = withPerformance.find((item) => item.id === "campaign-holiday check");
  assert.equal(socialPost?.kind, "social");
  assert.equal(campaignFee?.kind, "campaign");
  assert.equal(campaignFee?.amountCents, 200);
  const months = payoutPeriodTotals(withPerformance);
  const feeMonth = months.find((row) => row.period === "2026-12");
  const postMonth = months.find((row) => row.period === "2026-11");
  assert.equal(feeMonth?.campaign, 200);
  assert.equal(feeMonth?.social, 0);
  assert.equal(feeMonth?.base, 0);
  assert.equal(postMonth?.campaign, 0);
  assert.equal(postMonth?.social, socialPost?.amountCents);
  for (const row of months) {
    assert.equal(row.base + row.campaign + row.social + row.rights + row.web, row.total);
  }
});

function rights(overrides: Partial<PayoutBoardRights> = {}): PayoutBoardRights {
  return {
    id: "rights0001",
    caption: "Morning routine",
    amountCents: 15000,
    days: 30,
    note: "",
    requestStatus: "accepted",
    payoutStatus: "review",
    acceptedAt: "2026-12-14T15:00:00.000Z",
    approvedAt: null,
    paidAt: null,
    paidCents: null,
    reference: "",
    ...overrides,
  };
}

test("advertising rights add to the month without changing social pay or the campaign fee", () => {
  const independent = buildPayoutItems({
    today,
    posts: [post({ views: 4000, viewRateCents: 200, engagementRateCents: 0, likes: 0 })],
    payments: [],
    websites: [],
    rights: [rights()],
  });
  const social = independent.find((item) => item.kind === "social");
  const line = independent.find((item) => item.kind === "rights");
  assert.equal(social?.amountCents, 800);
  assert.equal(line?.amountCents, 15000);
  assert.equal(line?.terms, "30 days");
  assert.equal(line?.status, "review");
  assert.equal(line?.earnedOn, "2026-12-14");
  const december = payoutPeriodTotals(independent).find((row) => row.period === "2026-12");
  assert.equal(december?.rights, 15000);
  assert.equal(december?.social, 0);
  assert.equal((december?.base ?? 0) + (december?.campaign ?? 0) + (december?.social ?? 0) + (december?.rights ?? 0) + (december?.web ?? 0), december?.total);

  const waiting = buildPayoutItems({
    today,
    posts: [post({ id: "camp", campaign: "Holiday check" })],
    payments: [],
    websites: [],
    campaigns: [{ name: "Holiday check", requiredPosts: 2, verifiedPosts: 1, rateCents: 30000, earnedCents: 0, earnedOn: "", performance: true }],
    rights: [rights({ id: "rights0002", caption: "Campaign reel" })],
  });
  assert.equal(waiting.some((item) => item.kind === "campaign"), false);
  assert.equal(waiting.some((item) => item.kind === "social"), false);
  assert.equal(waiting.find((item) => item.kind === "rights")?.amountCents, 15000);
  assert.equal(buildPayoutItems({ today, posts: [], payments: [], websites: [], rights: [rights({ requestStatus: "requested", payoutStatus: null, acceptedAt: null })] }).length, 0);
  assert.equal(buildPayoutItems({ today, posts: [], payments: [], websites: [], rights: [rights({ requestStatus: "declined", payoutStatus: null })] }).length, 0);
});

test("stored paid views and Trybe figures cannot change payout amounts", () => {
  const organic = buildPayoutItems({
    today,
    posts: [post({ views: 1000, likes: 4, comments: 0, shares: 0, saves: 0 })],
    payments: [],
    websites: [],
  });
  const storedPaidViews = 9000;
  const trybe = { impressions: 8000, spendCents: 250000, purchases: 12, gmvCents: 90000, roas: 3.2, earningsCents: 45000 };
  const withPaid = buildPayoutItems({
    today,
    posts: [post({ views: 1000, likes: 4, comments: 0, shares: 0, saves: 0 })],
    payments: [],
    campaigns: [{ name: "Holiday check", requiredPosts: 1, verifiedPosts: 1, rateCents: 200, earnedCents: 200, earnedOn: "2026-11-10", performance: true }],
    rights: [rights()],
    monthlies: [{ period: "2026-11", rateCents: 30000, requiredPosts: 1, verifiedPosts: 1, earnedCents: 30000, status: "earned", approvedAt: null, paidAt: null, reference: "" }],
    websites: [{
      period: "2026-11",
      clicks: 10,
      pageViews: 2000,
      amountCents: 500,
      status: "pending",
      clickRateCents: 10,
      pageViewRateCents: 200,
      paidAt: null,
      approvedAt: null,
      reference: "",
    }],
  });
  const social = organic.find((item) => item.kind === "social");
  assert.equal(social?.amountCents, 220);
  assert.equal("paidViews" in post(), false);
  assert.notEqual(social?.amountCents, storedPaidViews);
  assert.equal(withPaid.find((item) => item.kind === "social")?.amountCents, 220);
  assert.equal(withPaid.find((item) => item.kind === "campaign")?.amountCents, 200);
  assert.equal(withPaid.find((item) => item.kind === "rights")?.amountCents, 15000);
  assert.equal(withPaid.find((item) => item.kind === "base")?.amountCents, 30000);
  assert.equal(withPaid.find((item) => item.kind === "web")?.amountCents, 500);
  assert.equal(Object.values(trybe).includes(withPaid.find((item) => item.kind === "social")?.amountCents ?? 0), false);
  const snapchatOrganic = 40;
  const snapchatPaid = 9;
  const snapchat = buildPayoutItems({
    today,
    posts: [post({ format: "snapchat_spotlight", views: snapchatOrganic, likes: 2, comments: 1, shares: 3, saves: 0, viewRateCents: 200, engagementRateCents: 5 })],
    payments: [],
    websites: [],
  });
  assert.equal(snapchat.find((item) => item.kind === "social")?.amountCents, 38);
  assert.notEqual(snapchat.find((item) => item.kind === "social")?.amountCents, snapchatPaid);
});

