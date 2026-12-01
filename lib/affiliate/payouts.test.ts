import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultPaymentRates, payableWebsitePeriods, websiteMonthAmount } from "./payment-rates";
import { payoutChipNote, payoutMonths } from "./payouts";

const waiting = [
  { status: "waiting" as const, cents: 0 },
  { status: "waiting" as const, cents: 0 },
  { status: "waiting" as const, cents: 0 },
];

test("waiting rows stay Still counting while the month is open", () => {
  assert.equal(payoutChipNote(waiting, { current: true }), "Still counting");
  assert.equal(payoutChipNote(waiting, { current: true }), payoutChipNote([...waiting], { current: true }));
  assert.equal(payoutChipNote([{ status: "needs", cents: 100 }, { status: "waiting", cents: 0 }], { current: true }), "1 not paid yet");
  assert.equal(
    payoutChipNote(
      [
        { status: "needs", cents: 100 },
        { status: "approved", cents: 200 },
        { status: "hold", cents: 50 },
      ],
      { current: false },
    ),
    "3 not paid yet",
  );
  assert.equal(payoutChipNote([], { current: true }), "Nothing yet");
  assert.equal(payoutChipNote([], { current: false }), "Nothing yet");
});

test("a paid month with no waiting or actionable rows stays All paid", () => {
  assert.equal(payoutChipNote([{ status: "paid", cents: 3 }], { current: false }), "All paid");
  assert.equal(payoutChipNote([{ status: "paid", cents: 3 }, { status: "paid", cents: 10 }], { current: false }), "All paid");
  assert.equal(payoutChipNote([{ status: "paid", cents: 3 }, { status: "waiting", cents: 40 }], { current: false }), "Still counting");
});

test("a past month ignores a zero-dollar unfinished row", () => {
  assert.equal(payoutChipNote([{ status: "paid", cents: 3 }, { status: "waiting", cents: 0 }], { current: false }), "All paid");
  assert.equal(payoutChipNote([{ status: "waiting", cents: 0 }], { current: false }), "Nothing to pay");
  assert.equal(payoutChipNote([{ status: "waiting", cents: 0 }], { current: true }), "Still counting");
});

test("a period of payable page views is a payout month and can be approved", () => {
  const rates = defaultPaymentRates();
  const events = Array.from({ length: 16 }, () => ({
    code: "angie",
    kind: "page_view" as const,
    payable: true,
    createdAt: "2026-11-03T12:00:00.000Z",
  }));
  const periods = payableWebsitePeriods(events, rates, []);
  assert.deepEqual(periods, ["2026-11"]);
  assert.equal(payableWebsitePeriods([], rates, []).length, 0);
  assert.deepEqual(payableWebsitePeriods([], rates, [{ period: "2026-08" }]), ["2026-08"]);
  const months = payoutMonths([], [], periods, new Date("2026-12-01T00:00:00.000Z"));
  assert.equal(months.includes("2026-11"), true);
  assert.equal(months.includes("2026-12"), true);
  assert.equal(months.includes("2026-10"), false);
  const quote = websiteMonthAmount({ events, code: "angie", period: "2026-11", rates, snapshot: null });
  assert.equal(quote.status, "pending");
  assert.equal(quote.pageViews, 16);
  assert.equal(quote.clicks + quote.pageViews > 0, true);
});
