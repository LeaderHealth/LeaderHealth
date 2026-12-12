"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { resolveAffiliateAttribution } from "@/lib/affiliate/code";

export function AffiliateCapture({ checkout = false }: { checkout?: boolean }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const ref = searchParams?.get("ref");
  const utmSource = searchParams?.get("utm_source");
  const code = resolveAffiliateAttribution(ref, utmSource, null).code ?? "";
  const campaign = searchParams?.get("utm_campaign");

  useEffect(() => {
    // Checkout owns referral capture after it reconciles the incoming link with
    // the restored cart. The site-wide listener must not race that decision.
    if (!code || checkout !== (pathname === "/checkout")) return;
    const path = pathname.startsWith("/") && !pathname.startsWith("//") ? pathname : "/";
    void fetch("/api/affiliate/click", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ref, utm_source: utmSource, path, campaign, referrer: document.referrer }),
      keepalive: true,
    });
  }, [pathname, ref, utmSource, code, campaign, checkout]);

  return null;
}
