import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ResearchStatus } from "@/components/affiliate/ResearchStatus";
import { adminHasFullAccess, adminSessionActor } from "@/lib/affiliate/session";
import { loadTrybeCreators } from "@/lib/affiliate/trybe";

export const metadata: Metadata = { title: "Sample tracker", robots: { index: false, follow: false } };
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function SampleTrackerPage() {
  const actor = await adminSessionActor();
  if (!actor) redirect("/admin/affiliates");
  if (!adminHasFullAccess(actor)) redirect("/admin/affiliates/overview");
  const result = await loadTrybeCreators();
  const rows = result.ok ? result.rows : [];
  const overdue = rows.filter((creator) => creator.overdue);
  const shipped = rows.filter((creator) => creator.hasSample && !creator.overdue);

  return (
    <div className="flex flex-col gap-4">
      <ResearchStatus error={result.ok ? "" : result.reason === "missing" ? "" : "trybe"} />
      <section className="flex flex-col gap-3 rounded-[18px] bg-background p-5">
        <h2 className="text-[17px] font-semibold">Sample tracker</h2>
        <p className="text-sm leading-relaxed text-[#4A3A37]">After someone joins the creator program in Trybe and you ship a sample from there, this page lists who has a sample and who is overdue on the video. Send the reminder from Trybe or by email.</p>
        {!result.ok && result.reason === "missing" ? <p className="text-sm text-[#4A3A37]">Trybe is not connected.</p> : null}
        <h3 className="text-sm font-medium">Overdue</h3>
        {overdue.length === 0 ? <p className="text-sm text-[#4A3A37]">Nobody is overdue.</p> : (
          <ul className="flex flex-col gap-3">
            {overdue.map((creator) => (
              <li key={creator.id} className="rounded-2xl bg-white p-4 text-sm">
                <p className="font-medium">{creator.name}</p>
                <p className="mt-1 text-[#4A3A37]">Overdue on the video.</p>
                {creator.email ? <a href={`mailto:${creator.email}?subject=${encodeURIComponent("Sample video")}`} className="mt-3 inline-flex h-11 items-center rounded-full border border-[#CDBDBA] bg-white px-[22px] text-sm font-medium text-ink">Send a reminder</a> : <p className="mt-2 text-[#4A3A37]">Send the reminder from Trybe.</p>}
              </li>
            ))}
          </ul>
        )}
        <h3 className="text-sm font-medium">Has a sample</h3>
        {shipped.length === 0 ? <p className="text-sm text-[#4A3A37]">No samples are listed.</p> : (
          <ul className="flex flex-col gap-3">
            {shipped.map((creator) => (
              <li key={creator.id} className="rounded-2xl bg-white p-4 text-sm">
                <p className="font-medium">{creator.name}</p>
                <p className="mt-1 text-[#4A3A37]">Has a sample.</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
