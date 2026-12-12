import { canonicalLabProductId } from "@/lib/content/products";
import { cartRuleIssue, checkoutProductIssue } from "./rules";
import type { CartItem } from "./types";

export const checkoutTrackingFields = ["ref", "utm_source", "utm_medium", "utm_campaign"];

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
