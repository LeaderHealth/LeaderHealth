import assert from "node:assert/strict";
import { test } from "node:test";
import { orderKindFromProductIds } from "@/lib/affiliate/order-kind";
import { cartItemFromLab } from "./items";
import { rewriteCheckoutProductIds, rewriteLabCart } from "./labRewrite";
import { labs } from "@/lib/content/products";
import { labRegionBlocked } from "@/lib/genhealth/labRegions";

test("panel buttons sell the four Quest v2 ids", () => {
  const complete = labs.find((lab) => lab.slug === "labs-complete-panel")!;
  const advanced = labs.find((lab) => lab.slug === "labs-advance-panel")!;
  assert.equal(cartItemFromLab(complete, "Men").clientProductId, "lab-quest-a530dda9-complete-lab-panel-men-v2");
  assert.equal(cartItemFromLab(complete, "Women").clientProductId, "lab-quest-a530dda9-complete-lab-panel-women-v2");
  assert.equal(cartItemFromLab(advanced, "Men").clientProductId, "lab-quest-a530dda9-advanced-lab-panel-men-v2");
  assert.equal(cartItemFromLab(advanced, "Women").clientProductId, "lab-quest-a530dda9-advanced-lab-panel-women-v2");
  assert.equal(cartItemFromLab(complete, "Men").amount, 179);
  assert.equal(cartItemFromLab(advanced, "Women").amount, 399);
});

test("saved carts and old checkout links move to v2 and name the panel change", () => {
  const complete = labs.find((lab) => lab.slug === "labs-complete-panel")!;
  const saved = cartItemFromLab(complete, "Men");
  saved.clientProductId = "lab-quest-a530dda9-complete-lab-panel-men";
  const cart = rewriteLabCart([saved]);
  assert.equal(cart.items[0]?.clientProductId, "lab-quest-a530dda9-complete-lab-panel-men-v2");
  assert.match(cart.notes.join(" "), /IGF-1 and Free T3/);

  const link = rewriteCheckoutProductIds("lab-junction-a530dda9-advanced-panel-mktg-women");
  assert.deepEqual(link.ids, ["lab-quest-a530dda9-advanced-lab-panel-women-v2"]);
  assert.match(link.notes.join(" "), /AMH/);
});

test("prior lab orders stay classified as labs", () => {
  assert.equal(orderKindFromProductIds(["lab-quest-a530dda9-complete-lab-panel-men"]), "lab");
  assert.equal(orderKindFromProductIds(["prod_2ffa3e2c3529d51fdc902bb9"]), "lab");
  assert.equal(orderKindFromProductIds(["lab-quest-a530dda9-complete-lab-panel-men-v2"]), "lab");
  assert.equal(orderKindFromProductIds(["not-a-lab"]), "treatment");
});

test("blocked lab regions include the portal states and the territories the portal cannot store", () => {
  for (const code of ["NY", "NJ", "RI", "HI", "PR", "GU", "VI", "AS", "MP"]) {
    assert.equal(labRegionBlocked(code), true);
  }
  assert.equal(labRegionBlocked("TX"), false);
});
