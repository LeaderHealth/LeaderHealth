import assert from "node:assert/strict";
import { test } from "node:test";
import { campaignEditError, campaignLockReason, campaignSubstantiveChange, type CampaignTerms } from "./campaign-edit";

const running: CampaignTerms = {
  name: "Holiday check",
  description: "Holiday posts",
  goals: "Bookings",
  startsOn: "2026-12-01",
  endsOn: "2026-12-31",
  platforms: ["Instagram"],
  contentTypes: ["Reel"],
  postsRequired: 2,
  postMix: [],
  guidelines: "Show the consult",
  disclosure: "Paid partnership with Leader Health",
  linkInstructions: "A tracking link in the caption is not required.",
  baseAmountCents: 200,
  performancePay: false,
  assignedCodes: ["aa"],
  payByCode: { aa: 200 },
};

test("a running campaign keeps its start date, posts, and performance switch", () => {
  assert.match(campaignLockReason("active", "startsOn"), /start date/);
  assert.equal(campaignLockReason("draft", "startsOn"), "");
  assert.match(campaignEditError("active", running, { ...running, startsOn: "2026-12-02" }, []), /start date/);
  assert.match(campaignEditError("active", running, { ...running, postsRequired: 1 }, []), /posts required/);
  assert.match(campaignEditError("active", running, { ...running, performancePay: true }, []), /performance pay/);
  assert.match(campaignEditError("active", running, { ...running, endsOn: "2026-12-15" }, []), /later/);
  assert.match(campaignEditError("active", running, { ...running, baseAmountCents: 100 }, []), /not down/);
  assert.equal(campaignEditError("active", running, { ...running, name: "Holiday posts", goals: "More bookings", endsOn: "2027-01-15", baseAmountCents: 400, payByCode: { aa: 400 } }, []), "");
  assert.match(campaignEditError("active", running, { ...running, payByCode: { aa: 400 } }, ["aa"]), /verified/);
});

test("a sent campaign treats term changes as substantive and a name change as not", () => {
  assert.equal(campaignSubstantiveChange(running, { ...running, name: "Renamed" }), false);
  assert.equal(campaignSubstantiveChange(running, { ...running, goals: "A new goal" }), false);
  assert.equal(campaignSubstantiveChange(running, { ...running, description: "Updated" }), false);
  assert.equal(campaignSubstantiveChange(running, { ...running, baseAmountCents: 300, payByCode: { aa: 300 } }), true);
  assert.equal(campaignEditError("sent", running, { ...running, startsOn: "" }, []), "");
  assert.match(campaignEditError("completed", running, running, []), /finished/);
});
