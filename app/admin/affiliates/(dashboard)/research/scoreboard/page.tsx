import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ResearchStatus } from "@/components/affiliate/ResearchStatus";
import { defaultScoreboardWindow, researchMoney, researchReturn, scoreboardWindow } from "@/lib/affiliate/research-record";
import { adminHasFullAccess, adminSessionActor } from "@/lib/affiliate/session";
import { loadTrybeScores } from "@/lib/affiliate/trybe";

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
  const window = scoreboardWindow(query.start ?? fallback.start, query.end ?? fallback.end) ?? fallback;
  const result = await loadTrybeScores(window);

  return (
    <div className="flex flex-col gap-4">
      <ResearchStatus error={result.ok ? "" : result.reason === "missing" ? "" : "trybe"} />
      <section className="flex flex-col gap-3 rounded-[18px] bg-background p-5">
        <h2 className="text-[17px] font-semibold">Ad scoreboard</h2>
        <p className="text-sm leading-relaxed text-[#4A3A37]">After those ads have run, read each creator’s spend, purchases, and return for the period. Use that to decide who gets the next sample and which kind of creator to scout. These amounts stay on this page.</p>
        <form className="flex flex-wrap items-end gap-2.5">
          <label className="text-sm">Start<input type="date" name="start" defaultValue={window.start} className={`mt-1 block ${inputClass}`} /></label>
          <label className="text-sm">End<input type="date" name="end" defaultValue={window.end} className={`mt-1 block ${inputClass}`} /></label>
          <button type="submit" className="inline-flex h-11 items-center rounded-full bg-ink px-[22px] text-sm font-medium text-white">Show period</button>
        </form>
        {!result.ok && result.reason === "missing" ? <p className="text-sm text-[#4A3A37]">Trybe is not connected.</p> : null}
        {result.ok ? (
          <ul className="flex flex-col gap-3">
            {result.rows.map((row) => (
              <li key={row.id} className="grid gap-3 rounded-2xl bg-white p-4 text-sm sm:grid-cols-4">
                <p className="font-medium">{row.name}</p>
                <p><span className="block text-[#7A5C58]">Spend</span>{researchMoney(row.spendCents)}</p>
                <p><span className="block text-[#7A5C58]">Purchases</span>{row.purchases == null ? "Not collected" : row.purchases}</p>
                <p><span className="block text-[#7A5C58]">Return</span>{researchReturn(row.returnRatio)}</p>
              </li>
            ))}
            {result.rows.length === 0 ? <li className="text-sm text-[#4A3A37]">No creator results for this period.</li> : null}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
