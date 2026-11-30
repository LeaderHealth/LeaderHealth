import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CopyTrackingLink } from "@/components/affiliate/CopyTrackingLink";
import { hasAcceptedAgreement, loadAffiliateAgreements } from "@/lib/affiliate/agreements";
import { LAB_COMMISSIONS_ENABLED } from "@/lib/affiliate/code";
import { affiliateTrackingLink } from "@/lib/affiliate/link";
import { memo } from "@/lib/affiliate/memo";
import { listPromoCodes, personalPromoForAffiliate } from "@/lib/genhealth/promocodes";
import { currentAffiliate } from "../../../current";

export const metadata: Metadata = {
  title: "My marketing tools",
  robots: { index: false, follow: false },
};
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AffiliateMarketingToolsPage() {
  const affiliate = await currentAffiliate();
  if (!affiliate) redirect("/affiliates");

  const agreements = await loadAffiliateAgreements(affiliate.code).catch(() => []);
  const acknowledged = hasAcceptedAgreement(agreements);
  let personalCode: string | null = null;
  let promosUnavailable = false;
  try {
    personalCode = personalPromoForAffiliate(await memo("promo-codes", () => listPromoCodes()), affiliate.code)?.code ?? null;
  } catch {
    promosUnavailable = true;
  }

  const trackingLink = affiliateTrackingLink(affiliate.code);
  const trackingText = trackingLink.replace(/^https?:\/\//, "");
  const promoLink = personalCode ? affiliateTrackingLink(affiliate.code, personalCode) : null;
  const promoText = promoLink?.replace(/^https?:\/\//, "") ?? "";

  const promoNote = LAB_COMMISSIONS_ENABLED
    ? "Customers get the discount on the products it covers. You earn on lab orders only."
    : "Customers get the discount on the products it covers.";

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-[32px] font-medium leading-tight">My marketing tools</h2>
      <section aria-label="Your link and code" className="overflow-hidden rounded-[24px] bg-white">
        <div className="grid gap-4 border-b border-[#F0E8E6] px-6 py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <div className="min-w-0">
            <h3 className="text-sm text-[#4A3A37]">Tracking link</h3>
            {acknowledged ? (
              <p className="mt-1 break-all font-mono text-base font-semibold leading-6">{trackingText}</p>
            ) : (
              <p className="mt-1 text-[15px] text-[#4A3A37]">Your tracking link opens once you accept your agreement.</p>
            )}
            <p className="mt-1 text-sm leading-snug text-[#4A3A37]">Optional in the caption. Tag @myleaderhealth in every caption so the post can track. A link in your bio doesn’t count.</p>
          </div>
          {acknowledged ? <CopyTrackingLink url={trackingLink} label="Copy" accessibleName="Copy tracking link" copiedNotice="Link copied." failedNotice="Couldn't copy the link." /> : null}
        </div>
        <div className="grid gap-4 border-b border-[#F0E8E6] px-6 py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <div className="min-w-0">
            <h3 className="text-sm text-[#4A3A37]">Promo code</h3>
            {acknowledged && personalCode ? (
              <p className="mt-1 font-mono text-2xl font-bold tracking-[0.06em] text-ink">{personalCode}</p>
            ) : (
              <p className="mt-1 text-[15px] text-[#4A3A37]">
                {acknowledged ? (promosUnavailable ? "Promo codes are unavailable right now." : "No personal code is assigned yet.") : "Your code opens once you accept your agreement."}
              </p>
            )}
            <p className="mt-1 text-sm leading-snug text-[#4A3A37]">{promoNote}</p>
          </div>
          {acknowledged && personalCode ? <CopyTrackingLink url={personalCode} label="Copy" accessibleName="Copy promo code" copiedNotice="Code copied." failedNotice="Couldn't copy the code." /> : null}
        </div>
        <div className="grid gap-4 px-6 py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <div className="min-w-0">
            <h3 className="text-sm text-[#4A3A37]">Promo tracking link</h3>
            {acknowledged && promoLink ? (
              <p className="mt-1 break-all font-mono text-base font-semibold leading-6">{promoText}</p>
            ) : (
              <p className="mt-1 text-[15px] text-[#4A3A37]">
                {acknowledged ? (promosUnavailable ? "Promo codes are unavailable right now." : "Your promo tracking link opens once a code is assigned.") : "Your promo tracking link opens once you accept your agreement."}
              </p>
            )}
            <p className="mt-1 text-sm leading-snug text-[#4A3A37]">Opening it fills the promo field with your code. The discount applies only to products the code covers.</p>
          </div>
          {acknowledged && promoLink ? <CopyTrackingLink url={promoLink} label="Copy" accessibleName="Copy promo tracking link" copiedNotice="Promo link copied." failedNotice="Couldn't copy the promo link." /> : null}
        </div>
      </section>
    </div>
  );
}
