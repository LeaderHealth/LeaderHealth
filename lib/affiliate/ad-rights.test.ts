import assert from "node:assert/strict";
import test from "node:test";
import {
  acceptAdRightsState,
  adRightsAmount,
  adRightsOpen,
  adRightsPayable,
  approveAdRightsState,
  canRequestAdRights,
  declineAdRightsState,
  payAdRightsState,
  rightsDays,
  rightsDuration,
  rightsFeeCents,
  withdrawAdRightsState,
  type AdRights,
} from "./ad-rights";

function row(overrides: Partial<AdRights> = {}): AdRights {
  return {
    id: "rights0001",
    postId: "post000001",
    code: "88h4dcji",
    amountCents: 15000,
    days: 30,
    note: "Boost this reel",
    requestStatus: "requested",
    payoutStatus: null,
    requestedAt: "2026-12-01T00:00:00.000Z",
    acceptedAt: null,
    approvedAt: null,
    paidAt: null,
    paidCents: null,
    reference: "",
    ...overrides,
  };
}

test("accepting locks the amount and the days, and declining adds nothing owed", () => {
  const accepted = acceptAdRightsState(row(), "2026-12-14T15:00:00.000Z");
  assert.equal(accepted?.requestStatus, "accepted");
  assert.equal(accepted?.payoutStatus, "review");
  assert.equal(accepted?.amountCents, 15000);
  assert.equal(accepted?.days, 30);
  assert.equal(accepted?.acceptedAt, "2026-12-14T15:00:00.000Z");
  assert.equal(adRightsPayable(accepted ?? row()), true);
  assert.equal(rightsDuration(accepted?.days ?? 0), "30 days");

  const declined = declineAdRightsState(row());
  assert.equal(declined?.requestStatus, "declined");
  assert.equal(declined?.amountCents, 15000);
  assert.equal(adRightsPayable(declined ?? row()), false);
  assert.equal(adRightsOpen(declined ?? row()), false);
  assert.equal(acceptAdRightsState(declined ?? row(), "2026-12-15T00:00:00.000Z"), null);
});

test("one open request blocks another, and a finished request allows a new one", () => {
  assert.equal(canRequestAdRights([]), true);
  assert.equal(canRequestAdRights([row()]), false);
  const accepted = acceptAdRightsState(row(), "2026-12-14T00:00:00.000Z");
  assert.equal(canRequestAdRights(accepted ? [accepted] : []), false);
  const approved = accepted ? approveAdRightsState(accepted, "2026-12-15T00:00:00.000Z") : null;
  assert.equal(canRequestAdRights(approved ? [approved] : []), false);
  const paid = approved ? payAdRightsState(approved, { paidCents: 15000, paidAt: "2026-12-16T00:00:00.000Z", reference: "ACH" }) : null;
  assert.equal(paid?.payoutStatus, "paid");
  assert.equal(adRightsAmount(paid ?? row()), 15000);
  assert.equal(canRequestAdRights(paid ? [paid] : []), true);
  assert.equal(canRequestAdRights([declineAdRightsState(row()) ?? row()]), true);
  assert.equal(canRequestAdRights([withdrawAdRightsState(row()) ?? row()]), true);
  assert.equal(rightsFeeCents("150"), 15000);
  assert.equal(rightsFeeCents("0"), null);
  assert.equal(rightsDays("30"), 30);
  assert.equal(rightsDays("0"), null);
});
