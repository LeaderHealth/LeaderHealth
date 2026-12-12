import { normalizeAffiliateCode } from "./code";
import { reportHandledAffiliateError } from "./report";
import { affiliateFirebaseConfigured, affiliateFirestore } from "./firebase";
import { refundObservations } from "./refunds";
import { applyOrderRefund, deferAffiliateSettlement, loadUncommissionedPendingOrders, pendingAffiliateCode, recordAffiliateConversion } from "./store";
import { attributableOrderStatus, getOrderSettlement, listClientOrders, type ClientOrder, type PaidOrder } from "@/lib/genhealth/payment";
import { creditedAffiliate, listPromoCodes, personalAffiliateForCode, promoByCode, type PromoCodeRow } from "@/lib/genhealth/promocodes";

function trackedAffiliate(order: PaidOrder, pendingCode: string, activeIds: Set<string>) {
  if (order.source && activeIds.has(order.source)) return order.source;
  return pendingCode && activeIds.has(pendingCode) ? pendingCode : "";
}

async function settleRecordedOrder(order: ClientOrder) {
  const incoming = refundObservations(order);
  if (incoming.length === 0) return;
  await applyOrderRefund({ orderId: order.orderId, incoming });
}

async function recordPaidOrder(order: ClientOrder, pendingCode: string, ids: Set<string>, promos: PromoCodeRow[] | null) {
  if (!attributableOrderStatus(order.paymentStatus)) return "unpaid" as const;
  const promo = promoByCode(promos ?? [], order.promoCode);
  // A personal promo takes precedence over the tracked referral. Do not guess
  // its owner during a catalog outage or finalize a partial order summary.
  if (
    order.amountCents == null ||
    !order.productIds.length ||
    (order.promoCode && !promo) ||
    (order.paymentStatus !== "paid" && !refundObservations(order).length)
  ) return deferAffiliateSettlement(order.orderId);
  const code = creditedAffiliate(personalAffiliateForCode(promo, ids), trackedAffiliate(order, pendingCode, ids));
  if (!code) return "unmatched" as const;
  const recorded = await recordAffiliateConversion({
    code,
    orderId: order.orderId,
    amountCents: order.amountCents,
    dryRun: false,
    createdAt: order.createdAt,
    promoCode: order.promoCode,
    productIds: order.productIds,
  });
  return recorded ? "recorded" as const : deferAffiliateSettlement(order.orderId);
}

async function activeAffiliateIds() {
  const ids = new Set<string>();
  const snapshot = await affiliateFirestore().collection("affiliates").get();
  for (const doc of snapshot.docs) {
    const code = normalizeAffiliateCode(doc.id);
    if (code && doc.data()?.active === true) ids.add(code);
  }
  return ids;
}

async function promoCatalog() {
  try {
    return await listPromoCodes();
  } catch (error) {
    reportHandledAffiliateError("[affiliate] promo lookup failed", error);
    return null;
  }
}

export async function attributePaidGenHealthOrder(orderId: string, paidNotification = false) {
  if (!affiliateFirebaseConfigured()) return "unavailable" as const;
  const id = orderId.trim();
  if (!id) return "ignored" as const;
  const order = await getOrderSettlement(id);
  if (!order) return paidNotification ? deferAffiliateSettlement(id) : "unpaid" as const;
  const pending = await pendingAffiliateCode(id);
  const ids = await activeAffiliateIds();
  const result = await recordPaidOrder(order, pending ?? "", ids, order.promoCode ? await promoCatalog() : []);
  await settleRecordedOrder(order);
  // The order list is reconciled every run. Don't enqueue every organic sale
  // for an additional per-order lookup when there is no affiliate signal.
  if (result === "unmatched" && paidNotification && (pending || order.source || order.promoCode)) {
    return deferAffiliateSettlement(id);
  }
  return result;
}

export async function syncOrderRefund(orderId: string) {
  if (!affiliateFirebaseConfigured()) return "unavailable" as const;
  const id = orderId.trim();
  if (!id) return "ignored" as const;
  const order = await getOrderSettlement(id);
  if (!order) return "ignored" as const;
  const incoming = refundObservations(order);
  if (incoming.length === 0) return "unchanged" as const;
  const applied = await applyOrderRefund({ orderId: order.orderId, incoming });
  return applied ? "adjusted" as const : "unchanged" as const;
}

export async function attributeWebhookPaidOrder(input: { orderId: string; amountCents: number | null; occurredAt?: Date }) {
  // The notification is a retry signal, never a substitute for settlement.
  return attributePaidGenHealthOrder(input.orderId, true);
}

export async function syncAttributedGenHealthSales() {
  if (!affiliateFirebaseConfigured()) return;
  let ids: Set<string>;
  try {
    ids = await activeAffiliateIds();
  } catch (error) {
    reportHandledAffiliateError("[affiliate] Gen Health sales sync failed", error);
    return;
  }

  try {
    const pending = await loadUncommissionedPendingOrders();
    const orders = await listClientOrders();
    const promos = await promoCatalog();
    for (const order of orders) {
      const pendingCode = pending.get(order.orderId)?.code ?? "";
      if (!pendingCode && !order.source && !order.promoCode) continue;
      await recordPaidOrder(order, pendingCode, ids, promos);
    }
    for (const order of orders) await settleRecordedOrder(order);
  } catch (error) {
    reportHandledAffiliateError("[affiliate] Gen Health sales sync failed", error);
  }

  try {
    const remaining = await loadUncommissionedPendingOrders({ includeUnattributed: true });
    const promos = await promoCatalog();
    for (const [orderId, row] of remaining) {
      const pendingCode = row.code;
      try {
        const order = await getOrderSettlement(orderId);
        if (!order) continue;
        await recordPaidOrder(order, pendingCode, ids, promos);
        await settleRecordedOrder(order);
      } catch (error) {
        reportHandledAffiliateError(`[affiliate] Gen Health order lookup failed ${orderId}`, error);
      }
    }
  } catch (error) {
    reportHandledAffiliateError("[affiliate] Gen Health sales sync failed", error);
  }
}
