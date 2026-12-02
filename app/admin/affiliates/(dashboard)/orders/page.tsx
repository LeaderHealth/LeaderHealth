import type { Metadata } from "next";
import { DateRangeBar } from "@/components/affiliate/DateRangeBar";
import { countCheckoutsIn, UnfinishedCheckoutsTile } from "@/components/affiliate/UnfinishedCheckoutsTile";
import { LAB_COMMISSIONS_ENABLED } from "@/lib/affiliate/code";
import { formatCents } from "@/lib/affiliate/format";
import { adminOrderDetails, type AdminOrderDetail, type AdminOrderSource } from "@/lib/affiliate/order-view";
import { formatPayoutMonth } from "@/lib/affiliate/payouts";
import { appliedBounds, rangeLabel, type AppliedRange } from "@/lib/affiliate/stats-board";
import { memo } from "@/lib/affiliate/memo";
import { AffiliateStoreError, loadAffiliateOverview, loadUncommissionedPendingOrders } from "@/lib/affiliate/store";

export const metadata: Metadata = {
  title: "Orders",
  robots: { index: false, follow: false },
};
export const runtime = "nodejs";
export const dynamic = "force-dynamic";


function periodSource(conversion: {
  code: string;
  orderId: string;
  productName: string;
  promoCode: string | null;
  dryRun: boolean;
  amountCents: number | null;
  refundedAmountCents: number;
  commissionCents: number;
  commissionRefundedCents: number;
  createdAt: string | null;
  orderKind: "lab" | "treatment";
}): AdminOrderSource {
  return {
    code: conversion.code,
    orderId: conversion.orderId,
    productName: conversion.productName,
    promoCode: conversion.promoCode,
    dryRun: conversion.dryRun,
    amountCents: conversion.amountCents,
    refundedAmountCents: conversion.refundedAmountCents,
    commissionCents: conversion.commissionCents,
    commissionRefundedCents: conversion.commissionRefundedCents,
    createdAt: conversion.createdAt,
    orderKind: conversion.orderKind,
  };
}

function orderDate(value: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}

function labCommission(cents: number, kind: "lab" | "treatment") {
  if (!LAB_COMMISSIONS_ENABLED) return "Not active";
  if (kind !== "lab") return "—";
  return formatCents(cents);
}

function ordersRange(value: string | undefined): AppliedRange {
  return value === "last" || value === "90" ? value : "this";
}

function ordersHref(range: AppliedRange) {
  return range === "this" ? "/admin/affiliates/orders" : `/admin/affiliates/orders?range=${range}`;
}

function OrderFacts({ order, name }: { order: AdminOrderDetail; name: string }) {
  const facts = [
    ["Date", orderDate(order.createdAt)],
    ["Affiliate", name],
    ["Product", order.productName],
    ["Type", order.orderKind === "lab" ? "Lab" : "Treatment"],
    ["Sale", formatCents(order.saleCents)],
    ["Commission", labCommission(order.commissionCents, order.orderKind)],
    ["Order ID", order.orderId],
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
      {facts.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-[12px] font-semibold tracking-wide text-brown uppercase">{label}</dt>
          <dd className={`text-sm ${label === "Order ID" ? "break-all text-xs leading-5" : "break-words"}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default async function AffiliateOrdersPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const query = await searchParams;
  const range = ordersRange(query.range);
  const bounds = appliedBounds(new Date().toISOString().slice(0, 10), range);
  const rangeText = rangeLabel(bounds.start, bounds.end);
  let sources: AdminOrderSource[] = [];
  let names = new Map<string, string>();
  let loadError = "";

  const pendingPromise = memo("unpaid-orders", () => loadUncommissionedPendingOrders()).catch(() => null);
  const overviewPromise = memo("admin-overview", () => loadAffiliateOverview());
  const pending = await pendingPromise;
  const unfinishedCheckouts = countCheckoutsIn(pending ? pending.values() : null, bounds.start, bounds.end);
  try {
    const overview = await overviewPromise;
    sources = overview.conversions.map(periodSource);
    names = new Map(overview.affiliates.map((affiliate) => [affiliate.code, affiliate.name]));
  } catch (error) {
    loadError = error instanceof AffiliateStoreError ? error.message : "Could not load affiliate records.";
  }
  const orders = adminOrderDetails(sources).filter((order) => {
    const day = order.createdAt.slice(0, 10);
    return day >= bounds.start && day <= bounds.end;
  });

  if (loadError) return <p className="text-ink">{loadError}</p>;

  return (
    <div className="space-y-4">
    <div className="flex flex-wrap items-end gap-4">
      <h2 id="recent-orders-title" className="min-w-[16rem] flex-1 text-2xl font-medium">
        Orders
      </h2>
      <DateRangeBar
        range={range}
        label={rangeText}
        options={["this", "last", "90"]}
        links={{ this: ordersHref("this"), last: ordersHref("last"), "90": ordersHref("90") }}
      />
    </div>
    <div className="grid grid-cols-2 gap-3.5">
      <section className="flex min-w-0 flex-col gap-1 rounded-[20px] bg-white px-[18px] py-4">
        <h3 className="text-sm text-[#4A3A37]">Paid orders</h3>
        <p className="text-[28px] tabular-nums">{orders.length.toLocaleString("en-US")}</p>
        <p className="text-[13px] text-[#6B5A57]">{rangeText}</p>
      </section>
      <UnfinishedCheckoutsTile count={unfinishedCheckouts} note={rangeText} />
    </div>
    <div className="min-w-0 rounded-[28px] bg-white">
      <p className="px-4 pt-4 text-sm text-brown">All paid orders in this range. {LAB_COMMISSIONS_ENABLED ? "Lab commission applies to lab orders." : "Lab commission is not active."}</p>
      {orders.length === 0 ? (
        <p className="px-4 py-6 text-sm text-brown">No paid orders in this range.</p>
      ) : (
        <>
          <ul className="xl:hidden" aria-labelledby="recent-orders-title">
            {orders.map((order) => (
              <li key={order.orderId} className="border-t border-rose/60 px-4 py-4">
                <OrderFacts order={order} name={names.get(order.code) || order.code} />
                {order.promoCode ? <p className="mt-2 text-xs text-brown">Promo {order.promoCode}</p> : null}
              </li>
            ))}
          </ul>
          <table className="hidden w-full table-fixed border-collapse text-left text-sm leading-6 xl:table" aria-labelledby="recent-orders-title">
          <colgroup>
            <col className="w-[15%]" />
            <col className="w-[13%]" />
            <col className="w-[22%]" />
            <col className="w-[11%]" />
            <col className="w-[10%]" />
            <col className="w-[11%]" />
            <col className="w-[18%]" />
          </colgroup>
          <thead className="text-brown">
            <tr>
              <th scope="col" className="px-3 py-4 align-bottom font-medium">Date</th>
              <th scope="col" className="px-3 py-4 align-bottom font-medium">Affiliate</th>
              <th scope="col" className="px-3 py-4 align-bottom font-medium">Product</th>
              <th scope="col" className="px-3 py-4 align-bottom font-medium">Type</th>
              <th scope="col" className="px-3 py-4 align-bottom font-medium">Sale</th>
              <th scope="col" className="px-3 py-4 align-bottom font-medium">Commission</th>
              <th scope="col" className="px-3 py-4 align-bottom font-medium">Order ID</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.orderId} className="border-t border-rose/60">
                <td className="px-3 py-4 align-top">
                  <div>{orderDate(order.createdAt)}</div>
                  <div className="text-xs text-brown">{formatPayoutMonth(order.period)}</div>
                </td>
                <td className="px-3 py-4 align-top break-words">
                  <div>{names.get(order.code) || order.code}</div>
                  <div className="text-xs text-brown">{order.code}</div>
                </td>
                <td className="px-3 py-4 align-top break-words">
                  <div>{order.productName}</div>
                  {order.promoCode ? <div className="text-xs text-brown">Promo {order.promoCode}</div> : null}
                </td>
                <td className="px-3 py-4 align-top">{order.orderKind === "lab" ? "Lab" : "Treatment"}</td>
                <td className="px-3 py-4 align-top">{formatCents(order.saleCents)}</td>
                <td className="px-3 py-4 align-top">{labCommission(order.commissionCents, order.orderKind)}</td>
                <td className="px-3 py-4 align-top break-all text-xs leading-5">{order.orderId}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </>
      )}
    </div>
    </div>
  );
}
