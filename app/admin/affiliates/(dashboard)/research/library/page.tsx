import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CopyId } from "@/components/affiliate/CopyId";
import { ResearchStatus } from "@/components/affiliate/ResearchStatus";
import { adminHasFullAccess, adminSessionActor } from "@/lib/affiliate/session";
import { loadTrybeSubmissions } from "@/lib/affiliate/trybe";

export const metadata: Metadata = { title: "Ad creative library", robots: { index: false, follow: false } };
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AdCreativeLibraryPage() {
  const actor = await adminSessionActor();
  if (!actor) redirect("/admin/affiliates");
  if (!adminHasFullAccess(actor)) redirect("/admin/affiliates/overview");
  const result = await loadTrybeSubmissions();

  return (
    <div className="flex flex-col gap-4">
      <ResearchStatus error={result.ok ? "" : result.reason === "missing" ? "" : "trybe"} />
      <section className="flex flex-col gap-3 rounded-[18px] bg-background p-5">
        <h2 className="text-[17px] font-semibold">Ad creative library</h2>
        <p className="text-sm leading-relaxed text-[#4A3A37]">When a video shows up in Trybe, watch it here. If it makes a treatment claim, leave it, and handle approval inside Trybe. When you build the ad in Meta or TikTok, put the trybe id in the ad name and the destination URL.</p>
        {!result.ok && result.reason === "missing" ? <p className="text-sm text-[#4A3A37]">Trybe is not connected.</p> : null}
        {result.ok ? (
          <ul className="flex flex-col gap-3">
            {result.rows.map((video) => (
              <li key={video.id} className="flex flex-col gap-3 rounded-2xl bg-white p-4 text-sm">
                <p className="font-medium">{video.creator}</p>
                <p className="text-[#4A3A37]">trybe id {video.trybeId}</p>
                {video.thumbnail ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={video.thumbnail} alt="" className="h-40 w-full rounded-xl object-cover" />
                ) : null}
                {video.transcript ? <p className="whitespace-pre-line leading-relaxed text-[#4A3A37]">{video.transcript}</p> : <p className="text-[#4A3A37]">No transcript on this video.</p>}
                <p className="text-[#4A3A37]">Approval stays in Trybe.</p>
                <div className="flex flex-wrap gap-2.5">
                  <CopyId value={video.trybeId} label="Copy id for the ad name" />
                  <CopyId value={video.trybeId} label="Copy id for the destination URL" />
                </div>
              </li>
            ))}
            {result.rows.length === 0 ? <li className="text-sm text-[#4A3A37]">No Trybe videos yet.</li> : null}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
