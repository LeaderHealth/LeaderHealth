import type { Metadata } from "next";
import { MarkPaidButton } from "@/components/affiliate/MarkPaidButton";
import { PayoutMonthBody, PayoutMonthPicker, PayoutMonthSwitch } from "@/components/affiliate/PayoutMonthPicker";
import { TimedNotice } from "@/components/affiliate/TimedNotice";
import { PayoutTable, type PayoutTableRow, type PayoutTableStatus } from "@/components/affiliate/PayoutTable";
import { checkoutMonthBounds, countCheckoutsIn, UnfinishedCheckoutsTile } from "@/components/affiliate/UnfinishedCheckoutsTile";
import {
  deliverableLines,
  loadDeliverablePayments,
  type DeliverableLine,
} from "@/lib/affiliate/deliverable-payments";
import { formatCents } from "@/lib/affiliate/format";
import { loadAllWebsitePayouts, loadMarketingEvents, loadWebsitePayouts } from "@/lib/affiliate/marketing-events";
import { eventPeriod, marketingPayoutParts, payableWebsitePeriods, socialMonthCents, websiteMonthAmount } from "@/lib/affiliate/payment-rates";
import { loadPaymentRates } from "@/lib/affiliate/payment-store";
import { loadContentSubmissions } from "@/lib/affiliate/post-review";
import {
  currentPayoutPeriod,
  formatPayoutDate,
  formatPayoutMonth,
  normalizePayoutPeriod,
  payoutChipNote,
  payoutMonths,
  type PayoutRecord,
} from "@/lib/affiliate/payouts";
import { memo } from "@/lib/affiliate/memo";
import { AffiliateStoreError, loadAffiliateOverview, loadUncommissionedPendingOrders } from "@/lib/affiliate/store";
import { adminHasFullAccess, adminSessionActor } from "@/lib/affiliate/session";
import { adRightsAmount, loadAdRights, rightsDuration, type AdRights } from "@/lib/affiliate/ad-rights";
import { approveAdRightsAction, approveDeliverablePaymentAction, adjustDeliverableAction, forfeitDeliverableAction, markAdRightsPaidAction, markDeliverablePaidAction, recheckDeliverableAction, reinstateDeliverableAction } from "../../actions";
import { approveAgreementPayoutAction, approveWebsitePayoutAction, markAgreementPayoutPaidAction, markWebsitePayoutPaidAction } from "../../payment-actions";
import { campaignPerformanceUnlocked, campaignPayouts } from "@/lib/affiliate/campaign-list";
import { loadMarketingCampaignRecords } from "@/lib/affiliate/roi-store";
import { agreementMonthEarning } from "@/lib/affiliate/agreement-earnings";
import { loadAllAgreementPayouts } from "@/lib/affiliate/agreement-payouts";
import { loadAffiliateAgreements } from "@/lib/affiliate/agreements";
import { ADMIN_ERRORS } from "../../messages";

export const metadata: Metadata = {
  title: "Affiliate payouts",
  robots: { index: false, follow: false },
};
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const actionClass =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-ink/20 bg-white px-4 text-center text-sm font-medium text-ink hover:bg-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
const primaryClass =
  "inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-full bg-ink px-4 text-sm font-medium text-white hover:bg-brown focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

const notices: Record<string, string> = {
  approved: "Approved. Send the money, then record the payment.",
  paid: "Payment recorded.",
  "deliverable-approved": "Approved. Send the money, then record the payment.",
  "deliverable-paid": "Payment recorded.",
  "deliverable-rechecked": "Post re-checked. The fee is added to the next payout.",
  "deliverable-forfeited": "Marketing fee forfeited.",
  "deliverable-reinstated": "Marketing fee reinstated.",
  "deliverable-adjusted": "Bonus or clawback recorded.",
  "agreement-approved": "Monthly posting rate approved. Send the money, then record the payment.",
  "agreement-paid": "Monthly posting rate payment recorded.",
  "rights-approved": "Advertising rights approved. Send the money, then record the payment.",
  "rights-paid": "Advertising rights payment recorded.",
};

function bucketRank(status: PayoutTableStatus) {
  if (status === "needs") return 0;
  if (status === "approved") return 1;
  if (status === "hold") return 2;
  if (status === "waiting") return 3;
  return 4;
}

function paymentNotes(parts: { label: string; paidAt: string | null; reference: string }[]) {
  return parts
    .filter((part) => part.paidAt || part.reference.trim())
    .map((part) => {
      const when = formatPayoutDate(part.paidAt);
      const body = [when === "—" ? "" : when, part.reference.trim()].filter(Boolean).join(" · ") || "Recorded";
      return `${part.label} · ${body}`;
    });
}

function postBucket(status: DeliverableLine["status"]): PayoutTableStatus | null {
  if (status === "pending") return "needs";
  if (status === "approved") return "approved";
  if (status === "paid") return "paid";
  if (status === "hold" || status === "recheck") return "hold";
  if (status === "review" || status === "changes" || status === "waiting" || status === "measuring") return "waiting";
  return null;
}

function payoutMonthStatus(input: {
  period: string;
  currentPeriod: string;
  totalCents: number;
  counts: number;
  campaignCents: number;
  agreementStatus: "none" | "earned" | "approved" | "paid" | "short";
  monthPostCount: number;
  websiteStatus: "pending" | "approved" | "paid";
  postStatuses: DeliverableLine["status"][];
  rightsStatuses: ("review" | "approved" | "paid")[];
}): PayoutTableStatus | null {
  if (input.totalCents === 0 && input.counts === 0 && input.monthPostCount === 0 && input.agreementStatus === "none" && input.campaignCents === 0 && input.rightsStatuses.length === 0) return null;
  const buckets: PayoutTableStatus[] = [];
  if (input.websiteStatus === "paid") buckets.push("paid");
  else if (input.websiteStatus === "approved") buckets.push("approved");
  else if (input.counts > 0) buckets.push("needs");
  if (input.campaignCents > 0) buckets.push("needs");
  if (input.agreementStatus === "earned") buckets.push("needs");
  else if (input.agreementStatus === "approved") buckets.push("approved");
  else if (input.agreementStatus === "paid") buckets.push("paid");
  else if (input.agreementStatus === "short" && input.period === input.currentPeriod) buckets.push("waiting");
  for (const status of input.postStatuses) {
    const bucket = postBucket(status);
    if (bucket) buckets.push(bucket);
  }
  for (const status of input.rightsStatuses) {
    if (status === "review") buckets.push("needs");
    else if (status === "approved") buckets.push("approved");
    else buckets.push("paid");
  }
  return [...buckets].sort((left, right) => bucketRank(left) - bucketRank(right))[0] ?? "paid";
}

const POST_ACTION_STATUSES = new Set<DeliverableLine["status"]>(["pending", "approved", "paid", "recheck", "hold", "forfeited"]);

function postControl(line: DeliverableLine, paidOn: string, canPay: boolean) {
  if (!canPay) return null;
  if (line.status === "pending") {
    return (
      <form action={approveDeliverablePaymentAction}>
        <input type="hidden" name="code" value={line.code} />
        <input type="hidden" name="postId" value={line.postId} />
        <button type="submit" className={primaryClass}>
          Approve {formatCents(line.amountCents)}
        </button>
      </form>
    );
  }
  if (line.status === "approved") {
    return (
      <MarkPaidButton
        code={line.code}
        name={line.name}
        period={line.postId}
        postId={line.postId}
        amount={(line.amountCents / 100).toFixed(2)}
        paidOn={paidOn}
        monthLabel={line.label}
        action={markDeliverablePaidAction}
        label="Record payment"
        triggerClass={primaryClass}
      />
    );
  }
  return null;
}

function rightsControl(row: AdRights, affiliate: { code: string; name: string }, paidOn: string, emphasized: boolean) {
  const label = `Advertising rights · ${rightsDuration(row.days)}`;
  if (row.payoutStatus === "review") {
    return (
      <form action={approveAdRightsAction}>
        <input type="hidden" name="code" value={affiliate.code} />
        <input type="hidden" name="rightsId" value={row.id} />
        <button type="submit" className={emphasized ? primaryClass : actionClass}>
          Approve advertising rights {formatCents(row.amountCents)}
        </button>
      </form>
    );
  }
  if (row.payoutStatus === "approved") {
    return (
      <MarkPaidButton
        code={affiliate.code}
        name={affiliate.name}
        period={row.id}
        rightsId={row.id}
        amount={(row.amountCents / 100).toFixed(2)}
        paidOn={paidOn}
        monthLabel={label}
        action={markAdRightsPaidAction}
        label="Record payment"
        triggerClass={emphasized ? primaryClass : undefined}
      />
    );
  }
  return null;
}

const fieldClass =
  "min-h-11 min-w-0 flex-1 rounded-full border border-ink/20 bg-white px-4 text-sm text-ink placeholder:text-brown focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

function MarketingAction({ line, paidOn, canPay }: { line: DeliverableLine; paidOn: string; canPay: boolean }) {
  if (!canPay) return line.status === "paid" ? <span className="text-brown">Recorded</span> : null;
  if (line.status === "recheck") {
    return (
      <div className="flex flex-col gap-3">
        <form action={recheckDeliverableAction}>
          <input type="hidden" name="code" value={line.code} />
          <input type="hidden" name="postId" value={line.postId} />
          <button type="submit" className={actionClass}>
            Post is still up
          </button>
        </form>
        <ForfeitForm line={line} />
      </div>
    );
  }
  if (line.status === "hold") return <ForfeitForm line={line} />;
  if (line.status === "forfeited") {
    return (
      <form action={reinstateDeliverableAction}>
        <input type="hidden" name="code" value={line.code} />
        <input type="hidden" name="postId" value={line.postId} />
        <button type="submit" className={actionClass}>
          Reinstate
        </button>
      </form>
    );
  }
  if (line.status === "pending") {
    return (
      <form action={approveDeliverablePaymentAction}>
        <input type="hidden" name="code" value={line.code} />
        <input type="hidden" name="postId" value={line.postId} />
        <button type="submit" className={actionClass}>
          Approve {formatCents(line.amountCents)}
        </button>
      </form>
    );
  }
  if (line.status === "approved") {
    return (
      <MarkPaidButton
        code={line.code}
        name={line.name}
        period={line.postId}
        postId={line.postId}
        amount={(line.amountCents / 100).toFixed(2)}
        paidOn={paidOn}
        monthLabel={line.label}
        action={markDeliverablePaidAction}
      />
    );
  }
  if (line.status === "paid") {
    return (
      <form action={adjustDeliverableAction} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="code" value={line.code} />
        <input type="hidden" name="postId" value={line.postId} />
        <input name="amount" inputMode="decimal" placeholder="Bonus or clawback" aria-label="Bonus or clawback amount" className={fieldClass} />
        <input name="note" required maxLength={300} placeholder="Reason" aria-label="Reason for the adjustment" className={fieldClass} />
        <button type="submit" className={actionClass}>
          Save adjustment
        </button>
      </form>
    );
  }
  return null;
}

function ForfeitForm({ line }: { line: DeliverableLine }) {
  return (
    <form action={forfeitDeliverableAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="code" value={line.code} />
      <input type="hidden" name="postId" value={line.postId} />
      <input name="note" required maxLength={300} placeholder="What changed" aria-label="Reason the post no longer qualifies" className={fieldClass} />
      <button type="submit" className={actionClass}>
        Forfeit fee
      </button>
    </form>
  );
}

export default async function AffiliatePayoutsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; error?: string; notice?: string }>;
}) {
  const query = await searchParams;
  const actor = await adminSessionActor();
  const canPay = Boolean(actor && adminHasFullAccess(actor));
  const notice = notices[query.notice ?? ""] ?? "";
  const error =
    query.error === "website"
      ? "The website traffic payment could not be saved."
      : query.error === "agreement"
        ? "The monthly posting rate payment could not be saved. Every required post must be live first."
        : query.error
          ? ADMIN_ERRORS[query.error] ?? ""
          : "";
  const paidOn = new Date().toISOString().slice(0, 10);

  let marketing: DeliverableLine[] = [];
  let months: string[] = [];
  let loadError = "";
  let affiliates: { code: string; name: string }[] = [];
  let posts: Awaited<ReturnType<typeof loadContentSubmissions>> = [];
  let payments: Awaited<ReturnType<typeof loadDeliverablePayments>> = [];
  let allEvents: Awaited<ReturnType<typeof loadMarketingEvents>> = [];
  let websitePayouts: Awaited<ReturnType<typeof loadWebsitePayouts>> = [];
  let allWebsitePayouts: Awaited<ReturnType<typeof loadAllWebsitePayouts>> = [];
  let rates: Awaited<ReturnType<typeof loadPaymentRates>> | null = null;
  let agreements: Awaited<ReturnType<typeof loadAffiliateAgreements>> = [];
  let allAgreementPayouts: Awaited<ReturnType<typeof loadAllAgreementPayouts>> = [];
  let records: Awaited<ReturnType<typeof loadMarketingCampaignRecords>> = [];
  let adRights: AdRights[] = [];
  let marketingError = "";
  const month = normalizePayoutPeriod(query.month) ?? currentPayoutPeriod();
  const bounds = checkoutMonthBounds(month);
  const detailPromise = Promise.all([
    memo("submissions:all", () => loadContentSubmissions()),
    memo("payments:all", () => loadDeliverablePayments()),
    memo("marketing-events:all", () => loadMarketingEvents({ all: true })),
    memo(`website-payouts-period:${month}`, () => loadWebsitePayouts(month)),
    memo("website-payouts:all", () => loadAllWebsitePayouts()),
    memo("payment-rates", () => loadPaymentRates()),
    memo("agreements:all", () => loadAffiliateAgreements()),
    memo("agreement-payouts:all", () => loadAllAgreementPayouts()),
    memo("campaign-records", () => loadMarketingCampaignRecords()),
    memo("ad-rights:all", () => loadAdRights()),
  ]);
  let pending: Awaited<ReturnType<typeof loadUncommissionedPendingOrders>> | null = null;
  try {
    const [pendingOrders, overview] = await Promise.all([
      memo("unpaid-orders", () => loadUncommissionedPendingOrders()).catch(() => null),
      memo("admin-overview", () => loadAffiliateOverview()),
    ]);
    pending = pendingOrders;
    affiliates = overview.affiliates.map((affiliate) => ({ code: affiliate.code, name: affiliate.name }));
    const recorded: PayoutRecord[] = [];
    months = [...new Set([month, ...payoutMonths(overview.conversions, recorded)])].sort((left, right) => right.localeCompare(left));
    try {
      const [loadedPosts, loadedPayments, loadedEvents, loadedWebsite, loadedAllWebsite, loadedRates, loadedAgreements, loadedAgreementPayouts, loadedRecords, loadedRights] = await detailPromise;
      agreements = loadedAgreements;
      allAgreementPayouts = loadedAgreementPayouts;
      posts = loadedPosts;
      payments = loadedPayments;
      allEvents = loadedEvents;
      websitePayouts = loadedWebsite;
      allWebsitePayouts = loadedAllWebsite;
      rates = loadedRates;
      records = loadedRecords;
      adRights = loadedRights;
      const websitePeriods = rates ? payableWebsitePeriods(allEvents, rates, allWebsitePayouts) : allWebsitePayouts.map((row) => row.period);
      months = [...new Set([month, ...payoutMonths(overview.conversions, recorded, websitePeriods)])].sort((left, right) => right.localeCompare(left));
      const payoutsByCode = new Map<string, ReturnType<typeof campaignPayouts>>();
      const payoutsFor = (code: string) => {
        const found = payoutsByCode.get(code);
        if (found) return found;
        const next = campaignPayouts({ records, code, posts });
        payoutsByCode.set(code, next);
        return next;
      };
      const payablePosts = posts.filter((post) => campaignPerformanceUnlocked(payoutsFor(post.code), post.campaign));
      marketing = deliverableLines({ affiliates: overview.affiliates, posts: payablePosts, payments });
    } catch (caught) {
      marketingError = caught instanceof Error ? "Could not load marketing payments." : "Could not load marketing payments.";
    }
  } catch (caught) {
    loadError = caught instanceof AffiliateStoreError ? caught.message : "Could not load payouts.";
    months = [month];
  }

  const currentPeriod = currentPayoutPeriod();
  const unfinishedCheckouts = countCheckoutsIn(pending ? pending.values() : null, bounds.start, bounds.end);
  const campaignCache = new Map<string, ReturnType<typeof campaignPayouts>>();
  function campaignRowsFor(code: string) {
    const found = campaignCache.get(code);
    if (found) return found;
    const next = campaignPayouts({ records, code, posts });
    campaignCache.set(code, next);
    return next;
  }
  function factsFor(code: string, period: string) {
    const campaignRows = campaignRowsFor(code);
    const campaignCents = campaignRows
      .filter((row) => row.earnedCents > 0 && (row.earnedOn || paidOn).startsWith(period))
      .reduce((sum, row) => sum + row.earnedCents, 0);
    const social = socialMonthCents({
      period,
      posts: posts.filter((post) => post.code === code && campaignPerformanceUnlocked(campaignRows, post.campaign)),
      payments: payments.filter((payment) => payment.code === code),
    });
    const snapshot = period === month
      ? websitePayouts.find((row) => row.code === code) ?? null
      : allWebsitePayouts.find((row) => row.code === code && row.period === period) ?? null;
    const periodEvents = allEvents.filter((event) => eventPeriod(event.createdAt) === period);
    const website = rates
      ? websiteMonthAmount({ events: periodEvents, code, period, rates, snapshot })
      : { clicks: 0, pageViews: 0, amountCents: 0, status: "pending" as const };
    const counts = website.clicks + website.pageViews;
    const agreementSaved = allAgreementPayouts.find((row) => row.code === code && row.period === period) ?? null;
    const monthly = agreementMonthEarning({
      agreements,
      posts,
      code,
      period,
      snapshot: agreementSaved,
    });
    const monthPosts = marketing.filter((line) => {
      if (line.code !== code) return false;
      const payment = payments.find((item) => item.postId === line.postId);
      const post = posts.find((item) => item.id === line.postId);
      return eventPeriod(line.paidAt ?? payment?.approvedAt ?? payment?.paidAt ?? post?.publishedAt ?? "") === period;
    });
    const marketingPay = marketingPayoutParts({
      socialCents: social.socialCents,
      adjustmentCents: social.adjustmentCents,
      baseCents: monthly.earnedCents,
      socialNote: monthPosts.length === 1 ? monthPosts[0].label : monthPosts.length > 1 ? `${monthPosts.length} posts this month` : "Views and engagements this month",
      baseNote: monthly.status === "none" ? "No monthly posting rate this month" : `Posting rate ${formatCents(monthly.rateCents)} · ${monthly.verifiedPosts} of ${monthly.requiredPosts} posts verified`,
    });
    const monthRights = adRights.filter((row) => row.code === code && row.requestStatus === "accepted" && row.payoutStatus && eventPeriod(row.acceptedAt ?? "") === period);
    const rightsCents = monthRights.reduce((sum, row) => sum + adRightsAmount(row), 0);
    const totalCents = marketingPay.socialAndBaseCents + website.amountCents + campaignCents + rightsCents;
    const status = payoutMonthStatus({
      period,
      currentPeriod,
      totalCents,
      counts,
      campaignCents,
      agreementStatus: monthly.status,
      monthPostCount: monthPosts.length,
      websiteStatus: website.status,
      postStatuses: monthPosts.map((post) => post.status),
      rightsStatuses: monthRights.flatMap((row) => (row.payoutStatus ? [row.payoutStatus] : [])),
    });
    return { campaignCents, social, website, counts, monthly, monthPosts, monthRights, rightsCents, totalCents, status, agreementSaved };
  }
  const rows: PayoutTableRow[] = affiliates.flatMap((affiliate) => {
    const facts = factsFor(affiliate.code, month);
    if (!facts.status) return [];
    const { campaignCents, social, website, counts, monthly, monthPosts, monthRights, rightsCents, totalCents, status, agreementSaved } = facts;
    const steps: string[] = [];
    if (canPay && website.status === "pending" && counts > 0) steps.push("website");
    if (canPay && website.status === "approved") steps.push("website-record");
    if (canPay && monthly.status === "earned") steps.push("agreement");
    if (canPay && monthly.status === "approved") steps.push("agreement-record");
    for (const post of monthPosts) {
      if (post.status === "pending" || post.status === "approved") steps.push(post.postId);
    }
    for (const right of monthRights) {
      if (right.payoutStatus === "review" || right.payoutStatus === "approved") steps.push(`rights:${right.id}`);
    }
    const primary = steps[0] ?? "";
    const websiteSaved = websitePayouts.find((row) => row.code === affiliate.code) ?? null;
    const notes = paymentNotes([
      ...(agreementSaved?.status === "paid" ? [{ label: "Agreement", paidAt: agreementSaved.paidAt, reference: agreementSaved.reference }] : []),
      ...monthPosts.filter((post) => post.status === "paid").map((post) => ({ label: post.label || "Social", paidAt: post.paidAt, reference: post.reference })),
      ...monthRights.filter((row) => row.payoutStatus === "paid").map((row) => ({ label: `Advertising rights · ${rightsDuration(row.days)}`, paidAt: row.paidAt, reference: row.reference })),
      ...(websiteSaved?.status === "paid" ? [{ label: "Website", paidAt: websiteSaved.paidAt, reference: websiteSaved.reference }] : []),
    ]);
    const openMonth = month === currentPeriod;
    const detail =
      status === "paid" || (status === "waiting" && totalCents === 0 && !openMonth)
        ? ""
        : status === "waiting"
          ? openMonth
            ? "Month still open"
            : "Still counting"
          : status === "approved"
            ? "Not sent yet"
            : status === "hold"
              ? ""
              : openMonth
                ? "Month still open"
                : "Earned, not approved yet";
    const websiteApprove = (
      <form action={approveWebsitePayoutAction}>
        <input type="hidden" name="code" value={affiliate.code} />
        <input type="hidden" name="period" value={month} />
        <button type="submit" className={primary === "website" ? primaryClass : actionClass}>
          Approve {formatCents(website.amountCents)}
        </button>
      </form>
    );
    const websiteRecord = (
      <MarkPaidButton
        code={affiliate.code}
        name={affiliate.name}
        period={month}
        amount={(website.amountCents / 100).toFixed(2)}
        paidOn={paidOn}
        monthLabel={formatPayoutMonth(month)}
        action={markWebsitePayoutPaidAction}
        label="Record payment"
        triggerClass={primary === "website-record" ? primaryClass : undefined}
      />
    );
    const agreementApprove = (
      <form action={approveAgreementPayoutAction}>
        <input type="hidden" name="code" value={affiliate.code} />
        <input type="hidden" name="period" value={month} />
        <button type="submit" className={primary === "agreement" ? primaryClass : actionClass}>
          Approve monthly rate {formatCents(monthly.earnedCents)}
        </button>
      </form>
    );
    const agreementRecord = (
      <MarkPaidButton
        code={affiliate.code}
        name={affiliate.name}
        period={month}
        amount={(monthly.earnedCents / 100).toFixed(2)}
        paidOn={paidOn}
        monthLabel={`${formatPayoutMonth(month)} monthly posting rate`}
        action={markAgreementPayoutPaidAction}
        label="Record monthly rate payment"
        triggerClass={primary === "agreement-record" ? primaryClass : undefined}
      />
    );
    const primaryPost = monthPosts.find((post) => post.postId === primary);
    const primaryRights = monthRights.find((row) => primary === `rights:${row.id}`);
    const otherPosts = canPay ? monthPosts.filter((post) => post.postId !== primary && POST_ACTION_STATUSES.has(post.status)) : [];
    const otherRights = canPay ? monthRights.filter((row) => `rights:${row.id}` !== primary && (row.payoutStatus === "review" || row.payoutStatus === "approved")) : [];
    const record =
      status === "approved" && canPay && primary === "website-record"
          ? { code: affiliate.code, name: affiliate.name, period: month, amountCents: website.amountCents, paidOn, action: markWebsitePayoutPaidAction }
          : status === "approved" && canPay && primary === "agreement-record"
            ? { code: affiliate.code, name: affiliate.name, period: month, amountCents: monthly.earnedCents, paidOn, action: markAgreementPayoutPaidAction }
            : status === "approved" && canPay && primaryPost?.status === "approved"
              ? { code: affiliate.code, name: affiliate.name, period: primaryPost.postId, postId: primaryPost.postId, amountCents: primaryPost.amountCents, paidOn, action: markDeliverablePaidAction }
              : status === "approved" && canPay && primaryRights?.payoutStatus === "approved"
                ? { code: affiliate.code, name: affiliate.name, period: primaryRights.id, rightsId: primaryRights.id, amountCents: adRightsAmount(primaryRights), paidOn, action: markAdRightsPaidAction }
                : undefined;
    const action = record
      ? undefined
      : primary === "website"
          ? websiteApprove
          : primary === "website-record"
            ? websiteRecord
            : primary === "agreement"
              ? agreementApprove
              : primary === "agreement-record"
                ? agreementRecord
                : primaryRights
                  ? rightsControl(primaryRights, affiliate, paidOn, true)
                  : primaryPost
                    ? postControl(primaryPost, paidOn, canPay)
                    : undefined;
    return [
      {
        key: affiliate.code,
        name: affiliate.name,
        agreementCents: monthly.earnedCents,
        campaignCents,
        socialCents: social.socialCents + social.adjustmentCents,
        rightsCents,
        websiteCents: website.amountCents,
        totalCents,
        status,
        detail,
        notes,
        action,
        record,
        extra:
          otherPosts.length > 0 ||
          otherRights.length > 0 ||
          (primary !== "website" && steps.includes("website")) ||
          (primary !== "website-record" && steps.includes("website-record")) ||
          (primary !== "agreement" && steps.includes("agreement")) ||
          (primary !== "agreement-record" && steps.includes("agreement-record")) ? (
            <div className="space-y-3 text-sm">
              {otherPosts.map((post) => (
                <div key={post.postId}>
                  <p>{post.label}</p>
                  <div className="mt-2">
                    <MarketingAction line={post} paidOn={paidOn} canPay={canPay} />
                  </div>
                </div>
              ))}
              {otherRights.map((row) => (
                <div key={row.id}>
                  <p>Advertising rights · {rightsDuration(row.days)} · {formatCents(adRightsAmount(row))}</p>
                  <div className="mt-2">{rightsControl(row, affiliate, paidOn, false)}</div>
                </div>
              ))}
              {primary !== "website" && steps.includes("website") ? websiteApprove : null}
              {primary !== "website-record" && steps.includes("website-record") ? <div>{websiteRecord}</div> : null}
              {primary !== "agreement" && steps.includes("agreement") ? agreementApprove : null}
              {primary !== "agreement-record" && steps.includes("agreement-record") ? <div>{agreementRecord}</div> : null}
            </div>
          ) : undefined,
      },
    ];
  });

  const bucketTotal = (status: PayoutTableStatus) => rows.filter((row) => row.status === status).reduce((sum, row) => sum + row.totalCents, 0);
  const bucketCount = (status: PayoutTableStatus) => rows.filter((row) => row.status === status).length;
  const needsCents = bucketTotal("needs");
  const approvedCents = bucketTotal("approved");
  const holdCents = bucketTotal("hold");
  const paidCents = bucketTotal("paid");
  const waitingCents = bucketTotal("waiting");
  const needsCount = bucketCount("needs");
  const holdCount = bucketCount("hold");
  const paidCount = bucketCount("paid");
  function chipNote(period: string) {
    const chipRows = affiliates.flatMap((affiliate) => {
      const facts = factsFor(affiliate.code, period);
      return facts.status ? [{ status: facts.status, cents: facts.totalCents }] : [];
    });
    return payoutChipNote(chipRows, { current: period === currentPeriod });
  }

  return (
    <PayoutMonthSwitch>
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-[16rem] flex-1">
          <h2 className="text-[30px] font-medium">Payouts</h2>
          <p className="mt-1.5 max-w-xl text-[15px] text-[#4a3a37]">
            {canPay ? "Totals include agreement, campaign, social, website, and advertising rights. Campaign fees wait in Needs approval. Trybe spend, purchases, return, Trybe earnings, and Trybe video fees stay off this page. Approve, send the money, then record it here." : "Approving and recording a payment is limited to main admins and admins."}
          </p>
        </div>
        <PayoutMonthPicker
          selected={month}
          months={months.map((item) => ({ period: item, label: formatPayoutMonth(item), note: chipNote(item) }))}
        />
      </div>

      {notice ? <TimedNotice message={notice} query="notice" /> : null}
      {error ? <p className="text-sm text-ink">{error}</p> : null}
      {loadError ? <p className="text-ink">{loadError}</p> : null}
      {marketingError ? <p className="text-ink">{marketingError}</p> : null}

      <PayoutMonthBody month={month}>
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <section className={`flex flex-col gap-1 rounded-[20px] bg-white px-[18px] py-4 ${needsCount ? "border-2 border-[#e9c98a]" : "border-2 border-transparent"}`}>
          <h3 className="text-sm text-[#7a4e00]">Needs approval</h3>
          <p className="text-[28px]">{formatCents(needsCents)}</p>
          <p className="text-[13px] text-[#6b5a57]">{needsCount === 1 ? "1 affiliate" : `${needsCount} affiliates`}</p>
        </section>
        <section className="flex flex-col gap-1 rounded-[20px] border-2 border-transparent bg-white px-[18px] py-4">
          <h3 className="text-sm text-[#4a3a37]">Approved, not sent</h3>
          <p className="text-[28px]">{formatCents(approvedCents)}</p>
          <p className="text-[13px] text-[#6b5a57]">Send, then record</p>
        </section>
        <section className="flex flex-col gap-1 rounded-[20px] border-2 border-transparent bg-white px-[18px] py-4">
          <h3 className="text-sm text-[#9B2C1F]">On hold</h3>
          <p className="text-[28px]">{formatCents(holdCents)}</p>
          <p className="text-[13px] text-[#6b5a57]">{holdCount === 1 ? "1 affiliate" : `${holdCount} affiliates`}</p>
        </section>
        <section className="flex flex-col gap-1 rounded-[20px] border-2 border-transparent bg-white px-[18px] py-4">
          <h3 className="text-sm text-[#1d6340]">Paid</h3>
          <p className="text-[28px]">{formatCents(paidCents)}</p>
          <p className="text-[13px] text-[#6b5a57]">{paidCount === 1 ? "1 recorded" : `${paidCount} recorded`}</p>
        </section>
        <section className="flex flex-col gap-1 rounded-[20px] border-2 border-transparent bg-white px-[18px] py-4">
          <h3 className="text-sm text-[#4a3a37]">Not ready</h3>
          <p className="text-[28px]">{formatCents(waitingCents)}</p>
          <p className="text-[13px] text-[#6b5a57]">{month === currentPeriod || waitingCents > 0 ? "Still counting" : "Nothing left to send"}</p>
        </section>
        <UnfinishedCheckoutsTile count={unfinishedCheckouts} note={formatPayoutMonth(month)} className="border-2 border-transparent" />
      </div>

      <PayoutTable month={month} title={formatPayoutMonth(month)} rows={rows} />
      </PayoutMonthBody>
    </div>
    </PayoutMonthSwitch>
  );
}
