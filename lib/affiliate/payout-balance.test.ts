import assert from "node:assert/strict";
import test from "node:test";
import { formatPayoutMonth, payoutPeriod } from "./payouts";

test("a payout period is the UTC month and formats without a lab ledger", () => {
  assert.equal(payoutPeriod("2026-10-04T12:00:00.000Z"), "2026-10");
  assert.equal(payoutPeriod(null), null);
  assert.equal(formatPayoutMonth("2026-10"), "October 2026");
});
