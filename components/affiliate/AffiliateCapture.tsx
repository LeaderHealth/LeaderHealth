"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { resolveAffiliateAttribution } from "@/lib/affiliate/code";
import { checkoutIntent } from "@/lib/cart/sync";
import { useCart } from "@/components/cart/CartProvider";

export function AffiliateCapture() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { items, ready } = useCart();
  // A conflicting link has its own frame referral. Don't replace the saved
  // cart's cookie before the patient chooses, or while reviewing that link.
  const direct = pathname === "/checkout" && searchParams.get("cart") !== "1" && searchParams.has("product");
  const deferCapture = direct && (!ready || checkoutIntent(searchParams.getAll("product"), false, items) === "choose");
  const ref = searchParams.get("ref");
  const utmSource = searchParams.get("utm_source");
  const code = resolveAffiliateAttribution(ref, utmSource, null).code ?? "";
  const campaign = searchParams.get("utm_campaign");

  useEffect(() => {
    if (!code || deferCapture) return;
    const path = pathname.startsWith("/") && !pathname.startsWith("//") ? pathname : "/";
    void fetch("/api/affiliate/click", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ref, utm_source: utmSource, path, campaign, referrer: document.referrer }),
      keepalive: true,
    });
  }, [pathname, ref, utmSource, code, campaign, deferCapture]);

  return null;
}
