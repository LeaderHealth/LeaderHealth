import { canonicalLabProductId, labs, listedVariants, products } from "@/lib/content/products";
import { cartRuleIssue, checkoutProductIssue } from "./rules";
import type { CartItem } from "./types";

export const checkoutTrackingFields = ["ref", "utm_source", "utm_medium", "utm_campaign"];

function productKey(id: string) {
  return canonicalLabProductId(id).replace(/^.*_(prod_[a-f0-9]{24}(?:_\d+)?)$/, "$1");
}

export function linkedItemName(raw: string) {
  const id = productKey(raw);
  if (!id) return "Linked item";
  for (const lab of labs) {
    if (lab.clientProductIds?.Women === id) return `${lab.name} · For Women`;
    if (lab.clientProductIds?.Men === id) return `${lab.name} · For Men`;
  }
  for (const product of products) {
    if (!product.listed) continue;
    for (const option of [product, ...listedVariants(product)]) {
      if (productKey(option.clientProductId ?? "") === id) return option.name;
      if (productKey(option.threeMonthProductId ?? "") === id) return `${option.name} · 3-month plan`;
    }
  }
  return "Linked item";
}

/** A deep link is not a cart update. Compare the whole selection, including plan and lab variant. */
export function checkoutIntent(ids: string[], fromCart: boolean, items: CartItem[]) {
  if (fromCart || !ids.length) return "cart";
  if (!items.length) return "link";
  if (cartRuleIssue(items) || items.length !== ids.length) return "choose";
  const linked = ids.map(productKey).sort();
  const saved = items.map((item) => productKey(item.clientProductId ?? "")).sort();
  return saved.every((id, index) => id && id === linked[index]) ? "link" : "choose";
}

/** Starting from a conflicting link must not carry its products or referral into the cart request. */
export function cartOnlySrc(src: string) {
  const frame = new URL(src);
  frame.search = "?embed=1";
  return frame.href;
}

/** Keep the server-rendered origin. Only take validated products and attribution from the handoff. */
export async function syncCheckout(items: CartItem[], src: string, signal: AbortSignal) {
  const issue = cartRuleIssue(items);
  if (issue) throw new Error(issue);
  const response = await fetch("/api/cart/checkout", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      items: items.map(({ slug, name, variant, quantity, clientProductId }) => ({
        slug, name, variant, quantity, clientProductId,
      })),
    }),
    signal,
  });
  const data = await response.json();
  if (!response.ok || data?.ok !== true || typeof data.url !== "string") {
    throw new Error("Checkout unavailable");
  }
  const handoff = new URL(data.url, src);
  const ids = handoff.searchParams.getAll("product");
  if (ids.length !== items.length || checkoutProductIssue(ids)) throw new Error("Invalid checkout summary");

  const frame = new URL(src);
  // A referral cookie may have arrived between the page request and the lookup.
  // Never overwrite an explicit campaign already verified by the checkout page.
  if (!frame.searchParams.has("ref")) {
    for (const field of checkoutTrackingFields) {
      const value = handoff.searchParams.get(field);
      if (value) frame.searchParams.set(field, value);
    }
  }
  frame.searchParams.delete("product");
  ids.forEach((id, index) => {
    const stored = items[index].clientProductId;
    if (!id.trim() || (stored && canonicalLabProductId(stored) !== id && !stored.endsWith(`_${id}`))) {
      throw new Error("Checkout product changed");
    }
    frame.searchParams.append("product", id);
  });
  return frame.href;
}
