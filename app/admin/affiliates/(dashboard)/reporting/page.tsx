import type { Metadata } from "next";
import { TrafficReview } from "@/components/affiliate/TrafficReview";
import { loadMarketingEvents, loadTrafficKeeps } from "@/lib/affiliate/marketing-events";
import { listAffiliateChoices } from "@/lib/affiliate/marketing-store";
import { memo } from "@/lib/affiliate/memo";
import { appliedBounds, rangeLabel, type AppliedRange } from "@/lib/affiliate/stats-board";
import { trafficReview } from "@/lib/affiliate/traffic-review";
import { loadWebsiteEvents, websiteReportMonths } from "@/lib/affiliate/website-report";
import { adminHasFullAccess, adminSessionActor } from "@/lib/affiliate/session";

export const metadata: Metadata = {
  title: "Website traffic",
  robots: { index: false, follow: false },
};
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function shiftMonth(period: string, delta: number) {
  const [year, month] = period.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function trafficRange(query: { range?: string; month?: string }, prior: string): AppliedRange {
  if (query.range === "last" || query.range === "90") return query.range;
  return query.month === prior ? "last" : "this";
}

function trafficHref(range: AppliedRange) {
  return range === "this" ? "/admin/affiliates/reporting" : `/admin/affiliates/reporting?range=${range}`;
}

export default async function WebsiteTrafficPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; month?: string; notice?: string; code?: string; count?: string; error?: string; review?: string }>;
}) {
  const query = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const current = today.slice(0, 7);
  const prior = shiftMonth(current, -1);
  const range = trafficRange(query, prior);
  const bounds = appliedBounds(today, range);
  const month = range === "last" ? prior : range === "this" ? current : "";
  const months: string[] = [];
  for (let period = bounds.start.slice(0, 7); period <= bounds.end.slice(0, 7); period = shiftMonth(period, 1)) months.push(period);
  const spanInput = month ? { period: month } : { start: bounds.start, end: bounds.end };
  let loadError = "";
  let review = trafficReview({ ...spanInput, today, affiliates: [], events: [], keeps: [] });
  try {
    const [affiliates, events, keeps, website] = await Promise.all([
      memo("affiliate-choices", () => listAffiliateChoices()),
      Promise.all(months.map((period) => memo(`marketing-events:${period}`, () => loadMarketingEvents({ period })))).then((lists) => lists.flat()),
      month ? memo(`traffic-keeps:${month}`, () => loadTrafficKeeps(month)) : Promise.resolve([]),
      memo("website-events", () => loadWebsiteEvents()),
    ]);
    review = trafficReview({ ...spanInput, today, affiliates, events, keeps });
    const inBounds = (createdAt: string | null) => {
      const day = createdAt?.slice(0, 10) ?? "";
      return day >= bounds.start && day <= bounds.end;
    };
    const visits = website.visits.filter((visit) => inBounds(visit.createdAt));
    const orders = website.orders.filter((order) => inBounds(order.createdAt));
    const promo = new Map(
      affiliates.map((affiliate) => {
        const reports = websiteReportMonths({ code: affiliate.code, visits, orders });
        return [
          affiliate.code,
          {
            promoLink: reports.reduce((sum, report) => sum + report.promoVisits, 0),
            promoOrders: reports.reduce((sum, report) => sum + report.promoOrders + report.promoLinkOrders, 0),
          },
        ] as const;
      }),
    );
    review = {
      ...review,
      rows: review.rows.map((row) => ({ ...row, promoLink: promo.get(row.code)?.promoLink ?? 0, promoOrders: promo.get(row.code)?.promoOrders ?? 0 })),
      totals: {
        ...review.totals,
        promoLink: [...promo.values()].reduce((sum, item) => sum + item.promoLink, 0),
        promoOrders: [...promo.values()].reduce((sum, item) => sum + item.promoOrders, 0),
      },
    };
  } catch {
    loadError = "Website traffic is unavailable right now.";
  }
  const actor = await adminSessionActor();
  const removed = Number(query.count);
  const notice =
    query.notice === "excluded" && Number.isInteger(removed) && removed > 0
      ? `${removed.toLocaleString("en-US")} spike clicks won’t be counted.`
      : query.notice === "kept"
        ? "Spike kept. Those clicks stay in the total."
        : "";

  if (loadError) return <p className="text-ink">{loadError}</p>;
  return (
    <TrafficReview
      month={month}
      range={range}
      rangeText={rangeLabel(bounds.start, bounds.end)}
      links={{ this: trafficHref("this"), last: trafficHref("last"), "90": trafficHref("90") }}
      canReview={month !== "" && actor != null && adminHasFullAccess(actor)}
      notice={notice}
      error={query.error === "traffic" ? "That change could not be saved." : ""}
      openCode={month && review.rows.some((row) => row.code === query.review && row.status === "flagged") ? query.review ?? "" : ""}
      rows={review.rows}
      days={review.days}
      totals={review.totals}
    />
  );
}
