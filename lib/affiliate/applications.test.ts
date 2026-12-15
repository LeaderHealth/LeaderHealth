import assert from "node:assert/strict";
import { test } from "node:test";
import { applicationLinkPromo, promoAvailableForNewLink } from "./applications";

test("a blank promo choice stores no code, and only an active unassigned code can be reserved", () => {
  assert.equal(applicationLinkPromo("later", "WELLNESS20"), "");
  assert.equal(applicationLinkPromo("", ""), "");
  assert.equal(applicationLinkPromo("assign", "  "), null);
  assert.equal(applicationLinkPromo("assign", "WELLNESS20"), "WELLNESS20");
  assert.equal(promoAvailableForNewLink({ statusLabel: "Active", affiliates: [{ utmSlug: "" }] }), true);
  assert.equal(promoAvailableForNewLink({ statusLabel: "Active", affiliates: [] }), true);
  assert.equal(promoAvailableForNewLink({ statusLabel: "Inactive", affiliates: [] }), false);
  assert.equal(promoAvailableForNewLink({ statusLabel: "Expired", affiliates: [] }), false);
  assert.equal(promoAvailableForNewLink({ statusLabel: "Active", affiliates: [{ utmSlug: "angie" }] }), false);
  assert.equal(promoAvailableForNewLink(null), false);
});
