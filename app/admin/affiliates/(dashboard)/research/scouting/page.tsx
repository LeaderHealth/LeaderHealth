import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ResearchStatus } from "@/components/affiliate/ResearchStatus";
import { darkugcConnected, searchDarkUgcCreators } from "@/lib/affiliate/darkugc";
import { researchQueryAllowed } from "@/lib/affiliate/research-record";
import { listResearchCreators, researchNote } from "@/lib/affiliate/research-store";
import { adminHasFullAccess, adminSessionActor } from "@/lib/affiliate/session";
import { saveResearchCreatorAction } from "../../../research-actions";

export const metadata: Metadata = { title: "Creator scouting", robots: { index: false, follow: false } };
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const inputClass = "h-11 w-full rounded-full border border-[#CDBDBA] bg-white px-[18px] text-sm text-ink";

export default async function CreatorScoutingPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; note?: string; error?: string; notice?: string }>;
}) {
  const actor = await adminSessionActor();
  if (!actor) redirect("/admin/affiliates");
  if (!adminHasFullAccess(actor)) redirect("/admin/affiliates/overview");
  const query = await searchParams;
  const note = query.note ? await researchNote(query.note).catch(() => null) : null;
  const topic = researchQueryAllowed(query.q ?? "") || (note ? researchQueryAllowed(note.shape) : "");
  const blocked = Boolean(query.q?.trim()) && !researchQueryAllowed(query.q ?? "");
  const connected = await darkugcConnected();
  const [saved, search] = await Promise.all([
    listResearchCreators().catch(() => []),
    topic && connected ? searchDarkUgcCreators(topic) : Promise.resolve(null),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <ResearchStatus notice={query.notice} error={blocked ? "search" : query.error} />
      <section className="flex flex-col gap-3 rounded-[18px] bg-background p-5">
        <h2 className="text-[17px] font-semibold">Creator scouting</h2>
        <p className="text-sm leading-relaxed text-[#4A3A37]">Search for creators who already post in a format you want more of. Save the name, profile link, and the brands they have posted for. Outreach goes out by email or DM.</p>
        {note ? <p className="text-sm text-[#4A3A37]">From the format note: {note.shape}</p> : null}
        {connected ? (
          <form className="flex flex-wrap gap-2.5">
            {note ? <input type="hidden" name="note" value={note.id} /> : null}
            <label className="min-w-0 flex-1">
              <span className="sr-only">Format</span>
              <input name="q" defaultValue={topic} placeholder="Format or niche" className={inputClass} />
            </label>
            <button type="submit" className="inline-flex h-11 items-center rounded-full bg-ink px-[22px] text-sm font-medium text-white">Search</button>
          </form>
        ) : (
          <a href="/api/affiliate/research/darkugc/start" className="inline-flex h-11 w-fit items-center rounded-full bg-ink px-[22px] text-sm font-medium text-white">Connect DarkUGC</a>
        )}
        {search && !search.ok ? <p className="text-sm text-[#4A3A37]">{search.reason === "signed-out" ? "Connect DarkUGC to search." : "DarkUGC did not return creators."}</p> : null}
        {search?.ok ? (
          <ul className="flex flex-col gap-3">
            {search.rows.map((creator) => (
              <li key={creator.profileUrl} className="flex flex-col gap-2 rounded-2xl bg-white p-4 text-sm">
                <p className="font-medium">{creator.name}</p>
                <a href={creator.profileUrl} className="underline underline-offset-4">{creator.profileUrl}</a>
                <p className="text-[#4A3A37]">{creator.brands.length ? creator.brands.join(", ") : "No brands listed"}</p>
                <form action={saveResearchCreatorAction}>
                  <input type="hidden" name="name" value={creator.name} />
                  <input type="hidden" name="profileUrl" value={creator.profileUrl} />
                  <input type="hidden" name="brands" value={creator.brands.join(", ")} />
                  {note ? <input type="hidden" name="noteId" value={note.id} /> : null}
                  <button type="submit" className="inline-flex h-11 items-center rounded-full bg-ink px-[22px] text-sm font-medium text-white">Save creator</button>
                </form>
              </li>
            ))}
            {search.rows.length === 0 ? <li className="text-sm text-[#4A3A37]">No creators came back for that search.</li> : null}
          </ul>
        ) : null}
      </section>
      <section className="flex flex-col gap-3 rounded-[18px] bg-background p-5">
        <h2 className="text-[17px] font-semibold">Saved creators</h2>
        {saved.length === 0 ? <p className="text-sm text-[#4A3A37]">No creators saved yet.</p> : (
          <ul className="flex flex-col gap-3">
            {saved.map((creator) => (
              <li key={creator.id} className="rounded-2xl bg-white p-4 text-sm">
                <p className="font-medium">{creator.name}</p>
                <a href={creator.profileUrl} className="mt-1 inline-block underline underline-offset-4">{creator.profileUrl}</a>
                <p className="mt-1 text-[#4A3A37]">{creator.brands.length ? creator.brands.join(", ") : "No brands listed"}</p>
                {creator.profileUrl.startsWith("mailto:") ? null : <a href={`mailto:?subject=${encodeURIComponent(creator.name)}`} className="mt-3 inline-flex h-11 items-center rounded-full border border-[#CDBDBA] bg-white px-[22px] text-sm font-medium text-ink">Email them</a>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
