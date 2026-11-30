import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AffiliatePayoutsBoard } from "@/components/affiliate/AffiliatePayoutsBoard";
import { loadAffiliatePayoutBoard } from "@/lib/affiliate/affiliate-payout-load";
import { buildPayoutItems, type PayoutLabPeriod } from "@/lib/affiliate/payout-board";
import { AffiliateStoreError } from "@/lib/affiliate/store";
import { utcDay } from "@/lib/affiliate/stats-board";
import { currentAffiliate } from "../../../current";

export const metadata: Metadata = {
  title: "Payouts",
  robots: { index: false, follow: false },
};
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AffiliatePayoutHistoryPage() {
  const affiliate = await currentAffiliate();
  if (!affiliate) redirect("/affiliates");
  const today = utcDay();
  let items = buildPayoutItems({ posts: [], payments: [], websites: [], today });
  let labs: PayoutLabPeriod[] = [];
  let loadError = "";
  try {
    const board = await loadAffiliatePayoutBoard(affiliate);
    items = board.items;
    labs = board.labs;
  } catch (caught) {
    loadError = caught instanceof AffiliateStoreError ? caught.message : "Could not load payouts.";
  }

  return (
    <section className="min-w-0" aria-labelledby="portal-payouts-title">
      {loadError ? <p className="text-ink">{loadError}</p> : <AffiliatePayoutsBoard today={today} items={items} labs={labs} />}
    </section>
  );
}
