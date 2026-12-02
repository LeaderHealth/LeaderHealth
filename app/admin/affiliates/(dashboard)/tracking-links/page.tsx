import type { Metadata } from "next";
import { TrackingLinks } from "@/components/affiliate/TrackingLinks";
import { affiliateTrackingLink } from "@/lib/affiliate/link";
import { memo } from "@/lib/affiliate/memo";
import { AffiliateStoreError, loadAffiliateOverview, type AffiliateSummary } from "@/lib/affiliate/store";
import { listPromoCodes, promoRowsForAffiliate, type PromoCodeRow } from "@/lib/genhealth/promocodes";

export const metadata: Metadata = {
  title: "Tracking links",
  robots: { index: false, follow: false },
};
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function TrackingLinksPage() {
  let affiliates: AffiliateSummary[] | null = null;
  let loadError = "";
  let catalog: PromoCodeRow[] = [];
  try {
    const [overview, loadedCatalog] = await Promise.all([
      memo("admin-overview", () => loadAffiliateOverview()),
      memo("promo-codes", () => listPromoCodes()).catch(() => [] as PromoCodeRow[]),
    ]);
    affiliates = overview.affiliates;
    catalog = loadedCatalog;
  } catch (error) {
    loadError = error instanceof AffiliateStoreError ? error.message : "Could not load affiliate records.";
  }
  if (!affiliates) {
    return <p className="text-ink">{loadError || "Could not load affiliate records."}</p>;
  }

  return (
    <TrackingLinks
      links={affiliates.map((affiliate) => ({
        code: affiliate.code,
        name: affiliate.name,
        active: affiliate.active,
        url: affiliateTrackingLink(affiliate.code),
        promos: promoRowsForAffiliate(catalog, affiliate.code).map((promo) => ({
          code: promo.code,
          url: affiliateTrackingLink(affiliate.code, promo.code),
        })),
      }))}
    />
  );
}
