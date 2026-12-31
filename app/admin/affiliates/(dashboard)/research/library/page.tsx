import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdCreativeLibrary, type AdCreativeLibraryItem } from "@/components/affiliate/AdCreativeLibrary";
import { ResearchStatus } from "@/components/affiliate/ResearchStatus";
import { affiliateTrackingLink } from "@/lib/affiliate/link";
import { listAffiliateChoices } from "@/lib/affiliate/marketing-store";
import { researchHttpsUrl, taggedAdName, taggedDestinationUrl } from "@/lib/affiliate/research-record";
import { adminHasFullAccess, adminSessionActor } from "@/lib/affiliate/session";
import { loadTrybeSubmissions } from "@/lib/affiliate/trybe";
import { affiliateForTrybeCreator, listTrybeAffiliateLinks } from "@/lib/affiliate/trybe-store";
import { absoluteUrl } from "@/lib/seo/schema";

export const metadata: Metadata = { title: "Ad creative library", robots: { index: false, follow: false } };
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AdCreativeLibraryPage() {
  const actor = await adminSessionActor();
  if (!actor) redirect("/admin/affiliates");
  if (!adminHasFullAccess(actor)) redirect("/admin/affiliates/overview");
  const [result, links, affiliates] = await Promise.all([
    loadTrybeSubmissions(),
    listTrybeAffiliateLinks().catch(() => []),
    listAffiliateChoices().catch(() => []),
  ]);
  const items: AdCreativeLibraryItem[] = result.ok
    ? result.rows.map((video) => {
        const affiliate = video.creatorId ? affiliateForTrybeCreator(links, video.creatorId, affiliates) : null;
        return {
          id: video.id,
          creator: video.creator,
          trybeId: video.trybeId,
          status: video.status,
          thumbnail: researchHttpsUrl(video.thumbnail),
          transcript: video.transcript,
          affiliateName: affiliate?.name ?? "",
          affiliateCode: affiliate?.code ?? "",
          adName: taggedAdName(affiliate ? `${affiliate.name} ${video.trybeId}` : `Leader Health ${video.trybeId}`, video.trybeId),
          destination: taggedDestinationUrl(affiliate ? affiliateTrackingLink(affiliate.code) : absoluteUrl("/"), video.trybeId),
        };
      })
    : [];

  return (
    <div className="flex flex-col gap-4">
      <ResearchStatus error={result.ok ? "" : result.reason === "missing" ? "" : "trybe"} />
      <section className="flex flex-col gap-3 rounded-[18px] bg-background p-5">
        <h2 className="text-[17px] font-semibold">Ad creative library</h2>
        <p className="text-sm leading-relaxed text-[#4A3A37]">These are Trybe videos for partnership ads, not affiliate campaign posts. Watch them here. If a video makes a treatment claim, leave it, and handle approval inside Trybe. When you build the ad, copy the tagged ad name and destination URL. Approval stays in Trybe. A Trybe flat fee stays in Trybe. Creators do not connect an ads account. Leader Health connects the brand Meta ad account in Trybe. For a partnership ad, the creator connects a Business or Creator Instagram in Trybe and approves the partnership-ad request in Instagram.</p>
        {!result.ok && result.reason === "missing" ? <p className="text-sm text-[#4A3A37]">Trybe is not connected.</p> : null}
        {result.ok ? <AdCreativeLibrary items={items} /> : null}
      </section>
    </div>
  );
}
