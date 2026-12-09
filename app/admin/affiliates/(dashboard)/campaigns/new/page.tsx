import type { Metadata } from "next";
import Link from "next/link";
import { copyCampaignDraftAction } from "@/app/admin/affiliates/actions";
import { CampaignCreate, type CampaignEditSeed, type CampaignPerformanceRates } from "@/components/affiliate/CampaignCreate";
import { currentCampaignPayCents, loadAffiliateAgreements } from "@/lib/affiliate/agreements";
import { equivalentCampaignMix } from "@/lib/affiliate/campaign-mix";
import { campaignListRows } from "@/lib/affiliate/campaign-list";
import { CAMPAIGN_PLATFORMS, type MarketingCampaignRecord } from "@/lib/affiliate/campaign-record";
import { formatCents } from "@/lib/affiliate/format";
import { rateFor, standingViewRateCents } from "@/lib/affiliate/payment-rates";
import { loadPaymentRates } from "@/lib/affiliate/payment-store";
import { loadContentSubmissions } from "@/lib/affiliate/post-review";
import { loadMarketingCampaignRecords } from "@/lib/affiliate/roi-store";
import { AffiliateStoreError, loadAffiliateOverview } from "@/lib/affiliate/store";

export const metadata: Metadata = {
  title: "Create campaign",
  robots: { index: false, follow: false },
};
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function dollars(cents: number | null) {
  if (cents == null || cents <= 0) return "";
  const value = cents / 100;
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function campaignSeed(
  record: MarketingCampaignRecord,
  listStatus: CampaignEditSeed["listStatus"],
  agreedByCode: Map<string, number>,
  finishedCodes: string[],
): CampaignEditSeed {
  const customPrice: string[] = [];
  const campaignChoice: string[] = [];
  const amounts: Record<string, string> = {};
  for (const code of record.assignedCodes) {
    const saved = record.affiliatePay.find((row) => row.code === code)?.amountCents ?? record.baseAmountCents;
    const agreed = agreedByCode.get(code) ?? 0;
    amounts[code] = dollars(saved);
    if (saved !== record.baseAmountCents) customPrice.push(code);
    else if (agreed > 0 && agreed !== record.baseAmountCents) campaignChoice.push(code);
  }
  const postMix = equivalentCampaignMix(record);
  const platforms = postMix.length ? CAMPAIGN_PLATFORMS.filter((platform) => postMix.some((item) => item.platform === platform)) : record.platforms;
  return {
    previousName: record.name,
    listStatus,
    name: record.name,
    description: record.description,
    goals: record.goals,
    startsOn: record.startsOn,
    endsOn: record.endsOn,
    platforms,
    postMix,
    guidelines: record.guidelines,
    disclosure: record.disclosure,
    linkInstructions: record.linkInstructions,
    amount: dollars(record.baseAmountCents),
    performancePay: record.performancePay,
    selected: record.assignedCodes,
    customPrice,
    campaignChoice,
    amounts,
    finishedCodes,
  };
}

export default async function NewCampaignPage({ searchParams }: { searchParams: Promise<{ campaign?: string }> }) {
  const query = await searchParams;
  let affiliates: { code: string; name: string; email: string; campaignPay: string }[] = [];
  let loadError = "";
  try {
    const [overview, agreements] = await Promise.all([
      loadAffiliateOverview(),
      loadAffiliateAgreements().catch(() => []),
    ]);
    affiliates = [...overview.affiliates]
      .sort((left, right) => left.name.localeCompare(right.name))
      .map((affiliate) => ({
        code: affiliate.code,
        name: affiliate.name,
        email: affiliate.email,
        campaignPay: dollars(currentCampaignPayCents(agreements, affiliate.code)),
      }));
  } catch (error) {
    loadError = error instanceof AffiliateStoreError ? error.message : "Campaigns are unavailable right now.";
  }

  const unset: CampaignPerformanceRates = { views: "Not set", engagements: "Not set", clicks: "Not set", pageViews: "Not set" };
  let rates = unset;
  try {
    const saved = await loadPaymentRates();
    const views = standingViewRateCents(saved);
    const each = (cents: number, unit: string) => (cents > 0 ? `${formatCents(cents)} ${unit}` : "Not set");
    rates = {
      views: views ? `${formatCents(views)} per 1,000` : "Not set",
      engagements: each(rateFor(saved, "engagements"), "each"),
      clicks: each(rateFor(saved, "clicks"), "each"),
      pageViews: each(rateFor(saved, "pageViews"), "per 1,000"),
    };
  } catch {
    rates = unset;
  }

  const requested = query.campaign?.trim() ?? "";
  let seed: CampaignEditSeed | null = null;
  let finished: { name: string } | null = null;
  let missingCampaign = false;
  let campaignLoadError = "";
  if (requested) {
    try {
      const [records, posts] = await Promise.all([loadMarketingCampaignRecords(), loadContentSubmissions()]);
      const record = records.find((item) => item.name.toLowerCase() === requested.toLowerCase());
      if (!record) missingCampaign = true;
      else {
        const [row] = campaignListRows({
          records: [record],
          posts: posts
            .filter((post) => post.contentStatus !== "withdrawn")
            .map((post) => ({
              id: post.id,
              code: post.code,
              campaign: post.campaign,
              contentStatus: post.contentStatus,
              publicationStatus: post.publicationStatus,
              createdAt: post.createdAt,
              postUrl: post.postUrl,
              publishedAt: post.publishedAt,
              caption: post.caption,
              liveFixNote: post.liveFixNote,
            })),
          affiliates: affiliates.map((affiliate) => ({ code: affiliate.code, name: affiliate.name })),
        });
        if (!row || row.status === "completed" || row.status === "cancelled") finished = { name: record.name };
        else {
          const agreed = new Map(affiliates.map((affiliate) => [affiliate.code, Math.round(Number(affiliate.campaignPay || 0) * 100)]));
          seed = campaignSeed(
            record,
            row.status,
            agreed,
            row.affiliates.filter((affiliate) => affiliate.invited && affiliate.state === "completed").map((affiliate) => affiliate.code),
          );
        }
      }
    } catch {
      campaignLoadError = "Campaigns are unavailable right now.";
    }
  }

  if (loadError || campaignLoadError) return <p className="text-ink">{loadError || campaignLoadError}</p>;
  if (missingCampaign) return <p className="text-ink">That campaign is not on the list.</p>;
  if (finished) {
    return (
      <div className="flex flex-col items-start gap-4">
        <Link href="/admin/affiliates/campaigns" className="inline-flex items-center py-1 text-sm text-ink">← Campaigns</Link>
        <h2 className="text-3xl font-normal">{finished.name}</h2>
        <p className="text-[15px] text-[#4A3A37]">This campaign is finished, so its fields stay as they are.</p>
        <form action={copyCampaignDraftAction}>
          <input type="hidden" name="name" value={finished.name} />
          <button type="submit" className="inline-flex h-[46px] items-center rounded-full bg-ink px-5 text-[15px] font-medium text-white">Copy as new draft</button>
        </form>
      </div>
    );
  }
  return <CampaignCreate affiliates={affiliates} rates={rates} seed={seed} />;
}
