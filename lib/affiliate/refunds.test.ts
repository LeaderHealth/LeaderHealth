import assert from "node:assert/strict";
import { test } from "node:test";
import { accountColumnTotals } from "./account-figures";
import { adjustedCommissionCents, commissionRefundTarget, planRefundAdjustments, remainingSalesCents } from "./refunds";

test("remaining sales drop a full refund, keep a partial refund, and ignore a missing amount", () => {
  assert.equal(remainingSalesCents(32700, 32700), 0);
  assert.equal(remainingSalesCents(32700, 16350), 16350);
  assert.equal(remainingSalesCents(null, 1000), 0);
  assert.equal(remainingSalesCents(1000, 2500), 0);
});

test("a refund does not reduce commission", () => {
  assert.equal(
    commissionRefundTarget({
      originalAmountCents: 32700,
      originalCommissionCents: 4905,
      refundedAmountCents: 32700,
      full: true,
    }),
    0,
  );
});

test("a full refund records the sale amount and leaves commission at zero", () => {
  assert.equal(
    commissionRefundTarget({
      originalAmountCents: 32700,
      originalCommissionCents: 4905,
      refundedAmountCents: 32700,
      full: true,
    }),
    0,
  );
  const [plan] = planRefundAdjustments({
    originalAmountCents: 32700,
    originalCommissionCents: 4905,
    recorded: [],
    incoming: [{ key: "status:full", amountCents: 32700, cumulative: true, full: true }],
  });
  assert.equal(plan.commissionCents, 0);
  assert.equal(plan.full, false);
  assert.equal(plan.refundedAmountCents, 32700);
  assert.equal(adjustedCommissionCents(4905, plan.commissionCents), 4905);
});

test("a partial refund leaves the rounded percent of the sale still left", () => {
  const clawback = commissionRefundTarget({
    originalAmountCents: 32700,
    originalCommissionCents: 4905,
    refundedAmountCents: 16350,
    full: false,
    commissionPercent: 15,
  });
  assert.equal(clawback, 0);
  assert.equal(adjustedCommissionCents(4905, clawback), 4905);
  assert.equal(
    commissionRefundTarget({
      originalAmountCents: 32700,
      labAmountCents: 32700,
      originalCommissionCents: 4905,
      refundedAmountCents: 16350,
      full: false,
      commissionPercent: 15,
    }),
    0,
  );
});

test("a fixed commission uses the same proportion of the original order", () => {
  assert.equal(
    commissionRefundTarget({
      originalAmountCents: 20000,
      originalCommissionCents: 5000,
      refundedAmountCents: 5000,
      full: false,
    }),
    0,
  );
  assert.equal(
    commissionRefundTarget({
      originalAmountCents: 20000,
      labAmountCents: 20000,
      originalCommissionCents: 5000,
      refundedAmountCents: 5000,
      full: false,
    }),
    0,
  );
});

test("two partial refunds add up and a repeated key is deducted once", () => {
  const first = planRefundAdjustments({
    originalAmountCents: 10000,
    originalCommissionCents: 1500,
    recorded: [],
    incoming: [{ key: "refund-a", amountCents: 4000, cumulative: false }],
  });
  assert.equal(first.length, 1);
  const second = planRefundAdjustments({
    originalAmountCents: 10000,
    originalCommissionCents: 1500,
    recorded: first.map((plan) => ({ ...plan, cumulative: false })),
    incoming: [
      { key: "refund-a", amountCents: 4000, cumulative: false },
      { key: "refund-b", amountCents: 6000, cumulative: false },
    ],
  });
  assert.equal(second.length, 1);
  assert.equal(second[0].key, "refund-b");
  assert.equal(first[0].commissionCents + second[0].commissionCents, 0);
  const repeated = planRefundAdjustments({
    originalAmountCents: 10000,
    originalCommissionCents: 1500,
    recorded: [...first, ...second].map((plan) => ({ ...plan, cumulative: false })),
    incoming: [
      { key: "refund-a", amountCents: 4000, cumulative: false },
      { key: "refund-b", amountCents: 6000, cumulative: false },
    ],
  });
  assert.deepEqual(repeated, []);
});

test("a cumulative refund only deducts the increase", () => {
  const first = planRefundAdjustments({
    originalAmountCents: 10000,
    originalCommissionCents: 1500,
    recorded: [],
    incoming: [{ key: "cumulative:4000", amountCents: 4000, cumulative: true }],
  });
  const second = planRefundAdjustments({
    originalAmountCents: 10000,
    originalCommissionCents: 1500,
    recorded: first,
    incoming: [{ key: "cumulative:7000", amountCents: 7000, cumulative: true }],
  });
  assert.equal(second.length, 1);
  assert.equal(second[0].commissionCents, 0);
  const same = planRefundAdjustments({
    originalAmountCents: 10000,
    originalCommissionCents: 1500,
    recorded: [...first, ...second],
    incoming: [{ key: "cumulative:7000", amountCents: 7000, cumulative: true }],
  });
  assert.deepEqual(same, []);
});

test("a mixed-cart refund records the sale and does not reduce commission", () => {
  const lab = 17900;
  const medication = 20000;
  const cart = lab + medication;
  const commission = Math.round((lab * 15) / 100);
  assert.equal(commission, 2685);
  const target = (refunded: number) =>
    commissionRefundTarget({
      originalAmountCents: cart,
      labAmountCents: lab,
      originalCommissionCents: commission,
      refundedAmountCents: refunded,
      full: false,
      commissionPercent: 15,
    });
  assert.equal(target(medication), 0);
  assert.equal(adjustedCommissionCents(commission, target(medication)), commission);
  assert.equal(target(lab), 0);
  const partial = target(medication + 5000);
  assert.equal(partial, 0);
  assert.equal(adjustedCommissionCents(commission, partial), commission);
  assert.equal(target(cart), 0);
  const [medicationRefund] = planRefundAdjustments({
    originalAmountCents: cart,
    labAmountCents: lab,
    originalCommissionCents: commission,
    recorded: [],
    incoming: [{ key: "medication", amountCents: medication, cumulative: false }],
    commissionPercent: 15,
  });
  assert.equal(medicationRefund.commissionCents, 0);
  assert.equal(medicationRefund.refundedAmountCents, medication);
  const [labRefund] = planRefundAdjustments({
    originalAmountCents: cart,
    labAmountCents: lab,
    originalCommissionCents: commission,
    recorded: [{ ...medicationRefund, cumulative: false }],
    incoming: [{ key: "lab", amountCents: 5000, cumulative: false }],
    commissionPercent: 15,
  });
  assert.equal(labRefund.commissionCents, 0);
  assert.equal(
    commissionRefundTarget({
      originalAmountCents: cart,
      labAmountCents: lab,
      originalCommissionCents: 4000,
      refundedAmountCents: medication,
      full: false,
    }),
    0,
  );
  assert.equal(
    commissionRefundTarget({
      originalAmountCents: cart,
      labAmountCents: lab,
      originalCommissionCents: 4000,
      refundedAmountCents: medication + 5000,
      full: false,
    }),
    0,
  );
  const fullCommission = Math.round((cart * 15) / 100);
  assert.equal(
    commissionRefundTarget({
      originalAmountCents: cart,
      originalCommissionCents: fullCommission,
      refundedAmountCents: medication,
      full: false,
      commissionPercent: 15,
    }),
    0,
  );
});

test("a partial refund is skipped when the original amount is missing", () => {
  assert.equal(
    commissionRefundTarget({
      originalAmountCents: null,
      originalCommissionCents: 4905,
      refundedAmountCents: 1000,
      full: false,
    }),
    0,
  );
  assert.equal(
    commissionRefundTarget({
      originalAmountCents: null,
      originalCommissionCents: 4905,
      refundedAmountCents: 0,
      full: true,
    }),
    0,
  );
});

test("stored commission is not unpaid earnings", () => {
  const refunded = accountColumnTotals({
    code: "88h4dcji",
    clicks: 1,
    orders: [{ code: "88h4dcji", dryRun: false, commissionCents: 4905, commissionRefundedCents: 4905, amountCents: 32700, refundedAmountCents: 32700 }],
    unpaidOrders: 0,
    paidOutCents: 4905,
  });
  assert.equal(refunded.earnedCents, 0);
  assert.equal(refunded.paidOrders, 0);
  assert.equal(refunded.unpaidEarnings, 0);
  const recovered = accountColumnTotals({
    code: "88h4dcji",
    clicks: 1,
    orders: [
      { code: "88h4dcji", dryRun: false, commissionCents: 4905, commissionRefundedCents: 4905, amountCents: 32700, refundedAmountCents: 32700 },
      { code: "88h4dcji", dryRun: false, commissionCents: 2000, commissionRefundedCents: 0, amountCents: 10000, refundedAmountCents: 0 },
    ],
    unpaidOrders: 0,
    paidOutCents: 4905,
  });
  assert.equal(recovered.unpaidEarnings, 0);
  assert.equal(recovered.paidOrders, 1);
});
