import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CopyTrackingLink } from "@/components/affiliate/CopyTrackingLink";
import { ShareKit } from "@/components/affiliate/ShareKit";
import { hasAcceptedAgreement, loadAffiliateAgreements } from "@/lib/affiliate/agreements";
import { LAB_COMMISSIONS_ENABLED } from "@/lib/affiliate/code";
import { affiliateTrackingLink, shortTrackingLink } from "@/lib/affiliate/link";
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

  const [agreements, promoResult] = await Promise.all([
    memo(`agreements:${affiliate.code}`, () => loadAffiliateAgreements(affiliate.code)).catch(() => []),
    memo("promo-codes", () => listPromoCodes()).then(
      (value) => ({ ok: true as const, value }),
      () => ({ ok: false as const }),
    ),
  ]);
  const acknowledged = hasAcceptedAgreement(agreements);
  let personalCode: string | null = null;
  let promosUnavailable = false;
  if (promoResult.ok) personalCode = personalPromoForAffiliate(promoResult.value, affiliate.code)?.code ?? null;
  else promosUnavailable = true;

  const trackingLink = affiliateTrackingLink(affiliate.code);
  const trackingText = shortTrackingLink(trackingLink);
  const promoLink = personalCode ? affiliateTrackingLink(affiliate.code, personalCode) : null;
  const promoText = promoLink?.replace(/^https?:\/\//, "") ?? "";
  const codeReady = Boolean(acknowledged && personalCode && promoLink);
  const promoCodeEmptyTitle = promosUnavailable ? "Promo codes are unavailable right now." : acknowledged ? "Not assigned yet" : "Waiting on your agreement";
  const promoCodeEmptyDetail = promosUnavailable
    ? "They’ll show here when they can be loaded."
    : acknowledged
      ? "It shows up here when a code is assigned to you."
      : "Accept your agreement to see it here. A code is assigned separately.";
  const promoLinkEmptyTitle = promosUnavailable ? "Unavailable right now" : acknowledged ? "Unlocks with your promo code" : "Waiting on your agreement";
  const promoLinkEmptyDetail = promosUnavailable
    ? "It appears with your promo code."
    : acknowledged
      ? "It appears here once a code is assigned to you."
      : "It appears after you accept and a code is assigned.";

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-[32px] font-medium leading-tight">My marketing tools</h2>
        <p className="mt-1 text-sm text-[#6B5A57]">Your link and code. Share them so we can credit you for visits and orders.</p>
      </div>

      <section className="rounded-[24px] bg-[#3A1814] px-5 py-5 text-white sm:px-6" aria-label="Your tracking link">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold">Your tracking link</h3>
            <p className="mt-0.5 text-sm text-white/75">Every visit through this link is credited to you.</p>
          </div>
          {acknowledged ? <StatusPill tone="active">Active</StatusPill> : null}
        </div>
        {acknowledged ? (
          <div className="mt-4 flex items-center gap-2 rounded-full bg-white py-1.5 pr-1.5 pl-5">
            <p className="min-w-0 flex-1 truncate font-mono text-[15px] text-ink">{trackingText}</p>
            <CopyTrackingLink url={trackingLink} label="Copy link" tone="brand" accessibleName="Copy tracking link" copiedNotice="Link copied." failedNotice="Couldn't copy the link." />
          </div>
        ) : (
          <p className="mt-4 rounded-2xl bg-white/10 px-4 py-3 text-sm text-white/85">Your tracking link opens once you accept your agreement.</p>
        )}
        <p className="mt-3 text-sm text-white/65">Tracking details are added automatically when someone opens it.</p>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-[24px] bg-white px-5 py-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base font-semibold">Promo code</h3>
            <StatusPill tone={codeReady ? "active" : "muted"}>{codeReady ? "Active" : acknowledged ? "Not assigned yet" : "Waiting on your agreement"}</StatusPill>
          </div>
          {codeReady && personalCode ? (
            <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-dashed border-[#CDBDBA] px-4 py-3">
              <p className="font-mono text-2xl font-semibold tracking-[0.08em]">{personalCode}</p>
              <CopyTrackingLink url={personalCode} label="Copy" tone="dark" accessibleName="Copy promo code" copiedNotice="Code copied." failedNotice="Couldn't copy the code." />
            </div>
          ) : (
            <div className="mt-4 flex items-center gap-3 rounded-2xl border border-dashed border-[#E4D8D6] bg-[#F7F3F2] px-4 py-4">
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-sm font-semibold text-[#6B5A57]" aria-hidden="true">%</span>
              <span>
                <span className="block text-sm font-semibold">{promoCodeEmptyTitle}</span>
                <span className="mt-0.5 block text-sm text-[#6B5A57]">{promoCodeEmptyDetail}</span>
              </span>
            </div>
          )}
          <ul className="mt-4 space-y-1 text-sm text-[#6B5A57]">
            <li>· Customers get the discount only on the products this code covers.</li>
            {LAB_COMMISSIONS_ENABLED ? <li>· Commission is paid on lab orders credited to you. Product orders are not.</li> : null}
          </ul>
        </article>

        <article className="rounded-[24px] bg-white px-5 py-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base font-semibold">Promo tracking link</h3>
            <StatusPill tone={codeReady ? "active" : "muted"}>{codeReady ? "Active" : acknowledged ? "Unlocks with your promo code" : "Waiting on your agreement"}</StatusPill>
          </div>
          {codeReady && promoLink ? (
            <div className="mt-4 flex items-center gap-2 rounded-full border border-[#E4D8D6] py-1.5 pr-1.5 pl-4">
              <p className="min-w-0 flex-1 truncate text-sm text-[#4A3A37]">{promoText}</p>
              <CopyTrackingLink url={promoLink} label="Copy" tone="dark" accessibleName="Copy promo tracking link" copiedNotice="Promo link copied." failedNotice="Couldn't copy the promo link." />
            </div>
          ) : (
            <div className="mt-4 flex items-center gap-3 rounded-2xl border border-dashed border-[#E4D8D6] bg-[#F7F3F2] px-4 py-4">
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-[#6B5A57]" aria-hidden="true">
                <LockIcon />
              </span>
              <span>
                <span className="block text-sm font-semibold">{promoLinkEmptyTitle}</span>
                <span className="mt-0.5 block text-sm text-[#6B5A57]">{promoLinkEmptyDetail}</span>
              </span>
            </div>
          )}
          <ul className="mt-4 space-y-1 text-sm text-[#6B5A57]">
            <li>· Fills your code in on the products it covers.</li>
            <li>· A paid order that uses the code is credited to you.</li>
          </ul>
        </article>
      </div>

      <ShareKit acknowledged={acknowledged} />
    </div>
  );
}

function StatusPill({ children, tone }: { children: string; tone: "active" | "muted" }) {
  const color = tone === "active" ? "bg-[#E5F6EC] text-[#1D6340]" : "bg-[#EFEAE9] text-[#6B5A57]";
  return <span className={`inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-medium ${color}`}>{children}</span>;
}

function LockIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}
