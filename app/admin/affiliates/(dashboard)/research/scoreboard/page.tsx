import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdScoreboard, type AdScoreboardItem } from "@/components/affiliate/AdScoreboard";
import { ResearchStatus } from "@/components/affiliate/ResearchStatus";
import { listAffiliateChoices } from "@/lib/affiliate/marketing-store";
import { defaultScoreboardWindow, scoreboardWindow } from "@/lib/affiliate/research-record";
import { adminHasFullAccess, adminSessionActor } from "@/lib/affiliate/session";
import { loadTrybeScores } from "@/lib/affiliate/trybe";
import { affiliateForTrybeCreator, listTrybeAffiliateLinks } from "@/lib/affiliate/trybe-store";

export const metadata: Metadata = { title: "Ad scoreboard", robots: { index: false, follow: false } };
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const inputClass = "h-11 rounded-full border border-[#CDBDBA] bg-white px-[18px] text-sm text-ink";

export default async function AdScoreboardPage({
  searchParams,
}: {
  searchParams: Promise<{ start?: string; end?: string }>;
}) {
  const actor = await adminSessionActor();
  if (!actor) redirect("/admin/affiliates");
  if (!adminHasFullAccess(actor)) redirect("/admin/affiliates/overview");
  const query = await searchParams;
  const fallback = defaultScoreboardWindow();
  const requested = Boolean(query.start || query.end);
  const parsed = scoreboardWindow(query.start ?? fallback.start, query.end ?? fallback.end);
  const window = parsed ?? fallback;
  const [result, links, affiliates] = await Promise.all([
    loadTrybeScores(window),
    listTrybeAffiliateLinks().catch(() => []),
    listAffiliateChoices().catch(() => []),
  ]);
  const items: AdScoreboardItem[] = result.ok
    ? result.rows.map((row) => {
        const affiliate = affiliateForTrybeCreator(links, row.id, affiliates);
        return {
          id: row.id,
          name: row.name,
          spendCents: row.spendCents,
          purchases: row.purchases,
          returnRatio: row.returnRatio,
          earningsCents: row.earningsCents,
          affiliateName: affiliate?.name ?? "",
          affiliateCode: affiliate?.code ?? "",
        };
      })
    : [];

  return (
    <div className="flex flex-col gap-4">
      <ResearchStatus error={result.ok ? "" : result.reason === "missing" ? "" : "trybe"} />
      <section className="flex flex-col gap-3 rounded-[18px] bg-background p-5">
        <h2 className="text-[17px] font-semibold">Ad scoreboard</h2>
        <p className="text-sm leading-relaxed text-[#4A3A37]">Trybe ad reporting for each creator: spend, purchases, return, and Trybe earnings. Trybe earnings are paid in Trybe. These amounts are reporting, stay off Payouts and Campaign ROI, and are not affiliate pay. Use them to decide who gets more budget and which kind of creator to scout.</p>
        {requested && !parsed ? <p className="text-sm text-[#4A3A37]">That date window is not valid. The default period is shown.</p> : null}
        <form className="flex flex-wrap items-end gap-2.5 rounded-2xl bg-white p-3">
          <label className="text-sm">Start<input type="date" name="start" defaultValue={window.start} className={`mt-1 block ${inputClass}`} /></label>
          <label className="text-sm">End<input type="date" name="end" defaultValue={window.end} className={`mt-1 block ${inputClass}`} /></label>
          <button type="submit" className="inline-flex h-11 items-center rounded-full bg-ink px-[22px] text-sm font-medium text-white transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-brown focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-reduce:transition-none">Show period</button>
        </form>
        {!result.ok && result.reason === "missing" ? <p className="text-sm text-[#4A3A37]">Trybe is not connected.</p> : null}
        {result.ok ? <AdScoreboard items={items} /> : null}
      </section>
    </div>
  );
}
