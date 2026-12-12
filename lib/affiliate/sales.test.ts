import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";
import { idsForLab, labs } from "@/lib/content/products";
import { getOrderSettlement } from "@/lib/genhealth/payment";
import { accountColumnTotals } from "./account-figures";
import { affiliateFirestore } from "./firebase";
import { payoutLines } from "./payouts";
import { adjustedCommissionCents, mergeRefundEvidence, planRefundAdjustments, refundObservations } from "./refunds";
import { attributePaidGenHealthOrder, attributeWebhookPaidOrder, syncAttributedGenHealthSales, syncOrderRefund } from "./sales";
import { loadAffiliateOverview, loadUncommissionedPendingOrders, savePendingAffiliateOrder } from "./store";

const lab = idsForLab(labs[0])[0];
const paid = { paymentStatus: "paid", paymentDate: "2026-01-10T12:00:00Z", amount: 17900, productId: lab };

function syntheticOrders(t: TestContext) {
  const orders = new Map<string, Record<string, unknown>>();
  const responses = {
    orders,
    listed: [] as Record<string, unknown>[],
    promos: [] as Record<string, unknown>[] | null,
  };
  process.env.GEN_HEALTH_API_KEY = "synthetic";
  process.env.GEN_HEALTH_PUBLIC_API_BASE_URL = "https://synthetic.invalid";
  t.mock.method(globalThis, "fetch", async (url: URL) => {
    assert.equal(url.origin, "https://synthetic.invalid");
    if (url.pathname === "/v2/client/orders") return Response.json({ orders: responses.listed });
    if (url.pathname === "/v2/client/promocodes") {
      return responses.promos ? Response.json({ promocodes: responses.promos }) : Response.json({}, { status: 503 });
    }
    const order = orders.get(url.pathname.split("/").at(-1) ?? "");
    return Response.json(order ? { order } : {});
  });
  return responses;
}

test("a different order or an unidentified product line cannot establish an all-lab sale", async (t) => {
  const { orders } = syntheticOrders(t);
  orders.set("one", { ...paid, orderId: "two" });
  assert.equal(await getOrderSettlement("one"), null);
  orders.set("one", { ...paid, items: [{ productId: lab }, {}] });
  assert.deepEqual((await getOrderSettlement("one"))?.productIds, []);
  orders.set("one", { ...paid, items: [{ productId: lab }, { productId: "treatment" }] });
  assert.deepEqual((await getOrderSettlement("one"))?.productIds, [lab, "treatment"]);
});

test("conflicting totals and unstable refund identities are flagged instead of added together", () => {
  const ambiguous = mergeRefundEvidence(undefined, [
    { key: "A", amountCents: 5000, cumulative: false },
    { key: "B", amountCents: 5000, cumulative: false },
    { key: "cumulative:5000", amountCents: 5000, cumulative: true },
  ], 17900);
  assert.equal(ambiguous.totalCents, 5000);
  assert.equal(ambiguous.reviewReason, "conflicting-refund-total");
  const anonymous = mergeRefundEvidence(undefined, [
    { key: "", amountCents: 5000, cumulative: false },
    { key: "", amountCents: 2000, cumulative: false },
  ], 17900);
  assert.equal(anonymous.reviewReason, "missing-refund-id");
  assert.equal(anonymous.totalCents, 5000);
});

test("duplicate refund lists and later itemization do not double-count a reported total", async (t) => {
  const { orders } = syntheticOrders(t);
  const refunds = [{ id: "one", amount: 10000 }];
  orders.set("one", { ...paid, refunds, refundList: refunds });
  const settlement = await getOrderSettlement("one");
  assert.ok(settlement);
  assert.equal(settlement.fullyRefunded, false);
  const base = { originalAmountCents: 17900, originalCommissionCents: 2685, commissionPercent: 15 };
  const recorded = planRefundAdjustments({
    ...base, recorded: [], incoming: refundObservations({ ...settlement, refunds: [], refundedAmountCents: 10000 }),
  });
  assert.equal(recorded[0].commissionCents, 1500);
  const incoming = refundObservations(settlement);
  assert.deepEqual(planRefundAdjustments({ ...base, recorded, incoming }), []);
  incoming.push({ key: "two", amountCents: 2000, cumulative: false });
  const increase = planRefundAdjustments({ ...base, recorded, incoming });
  assert.equal(increase[0].commissionCents, 300);
  assert.deepEqual(planRefundAdjustments({ ...base, recorded: [...recorded, ...increase], incoming }), []);
});

// FIRESTORE_EMULATOR_HOST=127.0.0.1:8787 npx tsx --test lib/affiliate/sales.test.ts
const emulator = process.env.FIRESTORE_EMULATOR_HOST;
test("commission recovery in Firestore", { skip: !emulator && "requires the local Firestore emulator" }, async (t) => {
  assert.match(emulator ?? "", /^127\.0\.0\.1:\d+$/);
  process.env.FIREBASE_PROJECT_ID = `demo-commission-${randomUUID().slice(0, 8)}`;
  delete process.env.FIREBASE_PRIVATE_KEY;
  delete process.env.FIREBASE_CLIENT_EMAIL;
  delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
  const api = syntheticOrders(t);
  const db = affiliateFirestore();
  t.after(() => db.terminate());
  for (const code of ["tracked", "personal"]) {
    await db.collection("affiliates").doc(code).set({
      active: true, commissionMode: "percent", commissionPercent: 15, commissionCents: 0, paidConversionCount: 0,
    });
  }
  const notify = (orderId: string) => attributeWebhookPaidOrder({ orderId, amountCents: 99999 });
  const pending = (id: string) => db.collection("pendingOrders").doc(id).get().then((doc) => doc.data());
  const conversion = (id: string) => db.collection("conversions").doc(id).get().then((doc) => doc.data());
  const adjustmentCount = (id: string) => db.collection("commissionAdjustments").where("orderId", "==", id).get().then((rows) => rows.size);

  async function checkLedger(net: number, adjustments: number) {
    const { affiliates, conversions } = await loadAffiliateOverview();
    const affiliate = affiliates.find(({ code }) => code === "tracked")!;
    const orders = conversions.filter(({ code }) => code === "tracked");
    assert.equal(affiliate.paidConversionCount, 1);
    assert.equal(orders.length, 1);
    const [order] = orders;
    assert.equal(order.amountCents, 17900);
    assert.equal(order.commissionCents, 2685);
    assert.equal(adjustedCommissionCents(order.commissionCents, order.commissionRefundedCents), net);
    assert.equal(affiliate.commissionCents, net);
    const lines = payoutLines({ affiliates: [affiliate], orders, payouts: [], period: "2026-01" });
    assert.equal(lines.reduce((sum, line) => sum + line.earnedCents, 0), net);
    const rows = await db.collection("commissionAdjustments").where("orderId", "==", "retry").get();
    assert.equal(rows.size, adjustments);
    assert.equal(rows.docs.reduce((sum, doc) => sum + doc.data().commissionCents, 0), 2685 - net);
  }

  await t.test("missing, unpaid and incomplete settlements remain retryable across webhook and both sync paths", async () => {
    await savePendingAffiliateOrder({ orderId: "retry", code: "tracked" });
    const original = await pending("retry");
    assert.deepEqual(await Promise.all([notify("retry"), notify("retry")]), ["pending", "pending"]);
    api.orders.set("retry", { ...paid, paymentStatus: "unpaid" });
    assert.equal(await notify("retry"), "pending");
    api.orders.set("retry", { ...paid, productId: null });
    api.listed = [{ ...paid, orderId: "retry", amount: null }];
    assert.equal(await attributePaidGenHealthOrder("retry"), "pending");
    await syncAttributedGenHealthSales();
    assert.deepEqual(await pending("retry"), original);
    assert.equal(await conversion("retry"), undefined);
    assert.equal((await db.collection("affiliates").doc("tracked").get()).data()?.commissionCents, 0);
  });

  await t.test("the scheduled detail retry and concurrent paid duplicates credit once using settlement cents", async () => {
    api.orders.set("retry", paid);
    api.listed = [];
    await Promise.all([syncAttributedGenHealthSales(), notify("retry"), notify("retry")]);
    assert.equal((await pending("retry"))?.commissioned, true);
    api.orders.delete("retry");
    await notify("retry");
    assert.equal((await pending("retry"))?.commissioned, true);
    await checkLedger(2685, 0);
  });

  await t.test("parallel partial and full refund replays agree with the affiliate balance and payout report", async () => {
    const partial = { ...paid, paymentStatus: "partially_refunded", refunds: [{ id: "part", amount: 5000 }] };
    api.orders.set("retry", partial);
    await Promise.all([syncOrderRefund("retry"), syncOrderRefund("retry"), notify("retry")]);
    await checkLedger(1935, 1);
    // A full status can arrive while the itemized list still shows only the partial.
    api.orders.set("retry", { ...partial, paymentStatus: "refunded", refundedAmount: 17900 });
    await Promise.all([syncOrderRefund("retry"), syncOrderRefund("retry"), attributePaidGenHealthOrder("retry")]);
    api.orders.set("retry", paid);
    await notify("retry");
    await checkLedger(0, 2);
  });

  await t.test("a late referral can attach to an unlinked retry; a missing promo catalog cannot redirect credit", async () => {
    assert.equal(await notify("promo"), "pending");
    assert.equal((await loadUncommissionedPendingOrders()).has("promo"), false);
    assert.equal(await savePendingAffiliateOrder({ orderId: "promo", code: "tracked", campaign: "SAVE" }), "saved");
    api.orders.set("promo", { ...paid, promoCode: "SAVE" });
    api.promos = null;
    assert.equal(await notify("promo"), "pending");
    assert.equal(await conversion("promo"), undefined);
    api.promos = [{ code: "SAVE", assignmentType: "locked", utmSlug: "personal" }];
    await syncAttributedGenHealthSales();
    const row = await conversion("promo");
    assert.equal(row?.code, "personal");
    assert.equal(row?.viaPromoLink, true);
    assert.equal(row?.commissionCents, 2685);
    assert.equal((await pending("promo"))?.commissioned, true);
  });

  await t.test("a payment-only retry recovers from source attribution, mixed orders never earn, and existing zeros stay untouched", async () => {
    assert.equal(await notify("mixed"), "pending");
    api.orders.set("mixed", { ...paid, utm_source: "tracked", items: [{ productId: lab }, { productId: "treatment" }] });
    await syncAttributedGenHealthSales();
    const mixed = await conversion("mixed");
    assert.equal(mixed?.orderKind, "treatment");
    assert.equal(mixed?.commissionCents, 0);
    assert.equal((await pending("mixed"))?.commissioned, true);
    api.orders.set("mixed", { ...paid, utm_source: "tracked" });
    await notify("mixed");
    assert.deepEqual(await conversion("mixed"), mixed);
    assert.equal((await db.collection("affiliates").doc("tracked").get()).data()?.commissionCents, 0);
  });

  await t.test("a paid lab summary never overrides a mixed detail or substitutes for missing detail", async () => {
    const summary = { ...paid, orderId: "contradiction", utm_source: "tracked" };
    api.listed = [summary, { ...summary, orderId: "missing-detail" }];
    await savePendingAffiliateOrder({ orderId: summary.orderId, code: "tracked" });
    api.orders.set(summary.orderId, { ...summary, items: [{ productId: lab }, { productId: "treatment" }] });
    await syncAttributedGenHealthSales();
    assert.equal((await conversion(summary.orderId))?.orderKind, "treatment");
    assert.equal((await conversion(summary.orderId))?.commissionCents, 0);
    assert.equal(await conversion("missing-detail"), undefined);
    assert.equal((await pending("missing-detail"))?.commissioned, false);
    api.listed = [];
    api.orders.set("missing-detail", { ...paid, amount: 10000, utm_source: "personal" });
    await syncAttributedGenHealthSales();
    const recovered = await conversion("missing-detail");
    assert.equal(recovered?.code, "personal");
    assert.equal(recovered?.commissionCents, 1500);
  });

  await t.test("a full refund before conversion blocks stale paid summaries, details and concurrent replays", async () => {
    const orderId = "refund-first";
    const summary = { ...paid, orderId, utm_source: "tracked" };
    const before = (await db.collection("affiliates").doc("tracked").get()).data();
    await savePendingAffiliateOrder({ orderId, code: "tracked" });
    api.orders.set(orderId, { ...summary, paymentStatus: "refunded" });
    await Promise.all([attributePaidGenHealthOrder(orderId), syncOrderRefund(orderId)]);
    const terminal = await pending(orderId);
    assert.equal(terminal?.refundEvidence.full, true);
    api.listed = [summary];
    await syncAttributedGenHealthSales();
    assert.equal(await conversion(orderId), undefined);
    api.orders.set(orderId, summary);
    await Promise.all([notify(orderId), attributePaidGenHealthOrder(orderId), syncAttributedGenHealthSales()]);
    assert.equal(await conversion(orderId), undefined);
    assert.equal((await loadUncommissionedPendingOrders({ includeUnattributed: true })).has(orderId), false);
    assert.deepEqual(await pending(orderId), terminal);
    assert.deepEqual((await db.collection("affiliates").doc("tracked").get()).data(), before);
    assert.equal(await adjustmentCount(orderId), 0);
    api.listed = [];
  });

  await t.test("terminal evidence needs neither a preexisting referral nor a purchase timestamp", async () => {
    const id = "terminal-before-checkout";
    api.orders.set(id, { paymentStatus: "fully_refunded" });
    await syncOrderRefund(id);
    assert.equal(await savePendingAffiliateOrder({ orderId: id, code: "tracked" }), "exists");
    api.orders.set(id, { ...paid, utm_source: "tracked" });
    assert.equal(await notify(id), "unpaid");
    assert.equal(await conversion(id), undefined);
    assert.equal((await pending(id))?.refundEvidence.full, true);
  });

  await t.test("anonymous and identified representations of the same $50 refund cost $7.50 once", async () => {
    const anonymous = { amount: 5000 };
    const identified = { id: "A", amount: 5000 };
    for (const orderId of ["id-added", "both-shapes"]) {
      const order = { ...paid, utm_source: "tracked" };
      api.orders.set(orderId, order);
      await notify(orderId);
      if (orderId === "id-added") {
        api.orders.set(orderId, { ...order, refunds: [anonymous] });
        await syncOrderRefund(orderId);
        assert.equal((await conversion(orderId))?.refundEvidence.reviewReason, "missing-refund-id");
      }
      api.orders.set(orderId, {
        ...order, refundedAmount: 5000, refunds: [identified], refundList: orderId === "both-shapes" ? [anonymous] : [],
      });
      await Promise.all([notify(orderId), syncOrderRefund(orderId)]);
      const row = await conversion(orderId);
      assert.equal(row?.refundedAmountCents, 5000);
      assert.equal(row?.commissionRefundedCents, 750);
      assert.equal(row?.refundEvidence.reviewReason, null);
      assert.equal(await adjustmentCount(orderId), 1);
    }
  });

  await t.test("a cumulative $50, item A $50 and then only item B $20 retain both IDs and deduct $10.50", async () => {
    const id = "different-snapshots";
    const order = { ...paid, utm_source: "tracked" };
    api.orders.set(id, { ...order, refundedAmount: 5000 });
    await syncOrderRefund(id);
    assert.equal(await conversion(id), undefined);
    api.orders.set(id, order);
    await notify(id);
    assert.equal((await conversion(id))?.commissionRefundedCents, 750);
    api.orders.set(id, { ...order, refunds: [{ id: "A", amount: 5000 }] });
    await syncOrderRefund(id);
    assert.equal(await adjustmentCount(id), 1);
    api.orders.set(id, { ...order, refunds: [{ id: "B", amount: 2000 }] });
    await syncOrderRefund(id);
    await syncOrderRefund(id);
    const row = await conversion(id);
    assert.deepEqual(row?.refundEvidence.items, [{ key: "A", amountCents: 5000 }, { key: "B", amountCents: 2000 }]);
    assert.equal(row?.refundedAmountCents, 7000);
    assert.equal(row?.commissionRefundedCents, 1050);
    assert.equal(await adjustmentCount(id), 2);
    api.orders.set(id, { ...order, refunds: [{ id: "B", amount: 9000 }] });
    await syncOrderRefund(id);
    assert.equal((await conversion(id))?.refundEvidence.reviewReason, "conflicting-refund-id");
    assert.equal((await conversion(id))?.refundedAmountCents, 7000);
    assert.equal(await adjustmentCount(id), 2);
  });

  await t.test("a zero-commission full refund removes the paid order without inventing a money adjustment", async () => {
    const id = "non-earning";
    const order = { ...paid, productId: "treatment", utm_source: "tracked" };
    api.orders.set(id, order);
    await notify(id);
    api.orders.set(id, { ...order, paymentStatus: "refunded" });
    assert.equal(await syncOrderRefund(id), "adjusted");
    assert.equal(await syncOrderRefund(id), "unchanged");
    const { conversions } = await loadAffiliateOverview();
    const orders = conversions.filter((row) => row.orderId === id);
    assert.equal(orders[0].refundedAmountCents, 17900);
    assert.equal(orders[0].refundStatus, "full");
    assert.equal(orders[0].commissionRefundedCents, 0);
    assert.equal(accountColumnTotals({ code: "tracked", clicks: 0, orders, unpaidOrders: 0, paidOutCents: 0 }).paidOrders, 0);
    assert.equal(await adjustmentCount(id), 0);
  });
});
