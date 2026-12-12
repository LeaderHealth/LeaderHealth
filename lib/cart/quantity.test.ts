import assert from "node:assert/strict";
import { test } from "node:test";
import { POST } from "@/app/api/cart/checkout/route";
import { labProductAliases, labs, products } from "@/lib/content/products";
import { cartItemFromLab, cartItemFromSlug, isSellableLine } from "./items";
import { cartRuleIssue, checkoutProductIssue, isQuantityCapped, QUANTITY_LIMIT_MESSAGE } from "./rules";
import { embeddedCheckoutSrc, resolveCartHandoff, storefrontCheckoutUrl } from "./storefrontCheckout";
import { cartSubtotal } from "./types";

const enclomiphene = cartItemFromSlug("men-trt-enclomiphene")!;
const nad = cartItemFromSlug("longevity-nad")!;
const quarterly = {
  ...nad,
  id: `${nad.slug}::3-month plan`,
  clientProductId: products.find((p) => p.slug === nad.slug)!.threeMonthProductId!,
  amount: 408,
};
const options = [
  ...products.filter((p) => p.listed).map((p) => cartItemFromSlug(p.slug)!),
  quarterly,
  ...labs.flatMap((lab) => [cartItemFromLab(lab, "Men"), cartItemFromLab(lab, "Women")]),
];
const catalog = options.map((line) => ({
  clientProductId: line.clientProductId!.replace(/^.*_prod_/, "prod_"),
  name: line.name, displayName: line.name, categoryNames: [],
}));

test("each listed option hands off exactly one unit with its catalog id and attribution", () => {
  assert.equal(cartSubtotal([enclomiphene]), 357);
  options.forEach((item, index) => {
    assert.ok(isSellableLine(item));
    assert.ok(isQuantityCapped(item));
    const result = resolveCartHandoff([item], catalog);
    assert.ok(result.ok);
    assert.deepEqual(result.ids, [catalog[index].clientProductId]);
    const host = new URL(storefrontCheckoutUrl(result.ids, "abc", "SAVE"), "https://shop.test");
    const frame = new URL(embeddedCheckoutSrc(host.searchParams.getAll("product"), "abc", "SAVE"));
    for (const url of [host, frame]) {
      assert.deepEqual(url.searchParams.getAll("product"), result.ids);
      assert.equal(url.searchParams.get("ref"), "abc");
      assert.equal(url.searchParams.get("utm_campaign"), "SAVE");
    }
    assert.ok(cartRuleIssue([item, item]));
    assert.equal(cartRuleIssue([{ ...item, quantity: 2 }]), QUANTITY_LIMIT_MESSAGE);
  });
});

test("combination rules remain independent from the per-item limit", () => {
  const lab = cartItemFromLab(labs[0], "Men");
  assert.ok(resolveCartHandoff([enclomiphene, lab, quarterly], catalog).ok);
  assert.match(cartRuleIssue([lab, cartItemFromLab(labs[1], "Women")])!, /lab panel/);
  assert.match(cartRuleIssue([nad, quarterly])!, /NAD/);
  assert.match(cartRuleIssue([cartItemFromSlug("weight-loss-semaglutide")!, cartItemFromSlug("weight-loss-tirzepatide")!])!, /weight-loss/);
});

test("duplicate aliases, duplicate resolved ids, mismatched ids and missing plans cannot substitute products", () => {
  const [alias, id] = Object.entries(labProductAliases)[0];
  assert.ok(checkoutProductIssue([alias, id]));
  assert.ok(checkoutProductIssue([nad.clientProductId!, quarterly.clientProductId]));
  const stored = enclomiphene.clientProductId!;
  assert.ok(checkoutProductIssue([stored, stored.replace(/^.*_prod_/, "prod_")]));
  assert.ok(checkoutProductIssue(["other", "other"]));
  const mismatch = { ...nad, clientProductId: enclomiphene.clientProductId };
  assert.equal(isSellableLine(mismatch), false);
  assert.equal(resolveCartHandoff([mismatch, enclomiphene], catalog).ok, false);
  assert.equal(resolveCartHandoff([quarterly], catalog.filter((p) => p.clientProductId !== quarterly.clientProductId)).ok, false);
});

test("the cart endpoint rejects malformed quantities and duplicate lines before any lookup", async (t) => {
  const network = t.mock.method(globalThis, "fetch", () => { throw new Error("unexpected network call"); });
  const invalid = [undefined, null, "1", true, 0, -1, 0.5, 1.5, 2].map((quantity) => [{ ...enclomiphene, quantity }]);
  for (const items of [...invalid, [enclomiphene, enclomiphene], ...options.map((item) => [{ ...item, quantity: 2 }])]) {
    const response = await POST(new Request("https://shop.test/api/cart/checkout", {
      method: "POST", body: JSON.stringify({ items }),
    }));
    assert.ok([400, 422].includes(response.status));
    assert.equal((await response.json()).ok, false);
  }
  assert.equal(network.mock.callCount(), 0);
});
