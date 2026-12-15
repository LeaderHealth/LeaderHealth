import assert from "node:assert/strict";
import { test } from "node:test";
import { orderProductLines } from "./payment";

test("order lines keep each product amount and do not use the cart total as a line", () => {
  const lines = orderProductLines({
    amount: 37900,
    clientProductId: "lab-quest-a530dda9-complete-lab-panel-men",
    items: [
      { clientProductId: "lab-quest-a530dda9-complete-lab-panel-men", amount: 17900 },
      { productId: "treatment-product", price: 10000, quantity: 2 },
      { sourceProductId: "missing-price" },
    ],
  });
  assert.deepEqual(lines, [
    { productId: "lab-quest-a530dda9-complete-lab-panel-men", amountCents: 17900 },
    { productId: "treatment-product", amountCents: 20000 },
    { productId: "missing-price", amountCents: null },
  ]);
});

test("a single product order has a line id and no invented line amount", () => {
  assert.deepEqual(orderProductLines({ clientProductId: "treatment-product", amount: 20000 }), [
    { productId: "treatment-product", amountCents: null },
  ]);
});
