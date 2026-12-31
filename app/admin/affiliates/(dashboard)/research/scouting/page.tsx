import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ResearchStatus } from "@/components/affiliate/ResearchStatus";
import { SavedResearchCreators } from "@/components/affiliate/SavedResearchCreators";
import { ScoutedCreatorResults } from "@/components/affiliate/ScoutedCreatorResults";
import { darkugcConnected, searchDarkUgcCreators } from "@/lib/affiliate/darkugc";
import { listAffiliateChoices } from "@/lib/affiliate/marketing-store";
import { researchProfileKey, researchQueryAllowed } from "@/lib/affiliate/research-record";
import { listResearchCreators } from "@/lib/affiliate/research-store";
import { adminHasFullAccess, adminSessionActor } from "@/lib/affiliate/session";
import { absoluteUrl } from "@/lib/seo/schema";
import { saveResearchCreatorAction } from "../../../research-actions";

export const metadata: Metadata = { title: "Creator scouting", robots: { index: false, follow: false } };
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const inputClass = "h-11 w-full rounded-full border border-[#CDBDBA] bg-white px-[18px] text-sm text-ink";

export default async function CreatorScoutingPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; error?: string; notice?: string }>;
}) {
  const actor = await adminSessionActor();
  if (!actor) redirect("/admin/affiliates");
  if (!adminHasFullAccess(actor)) redirect("/admin/affiliates/overview");
  const query = await searchParams;
  const topic = researchQueryAllowed(query.q ?? "");
  const blocked = Boolean(query.q?.trim()) && !topic;
  const connected = await darkugcConnected();
  const [savedResult, affiliates, search] = await Promise.all([
    listResearchCreators().then(
      (rows) => ({ ok: true as const, rows }),
      () => ({ ok: false as const, rows: [] }),
    ),
    listAffiliateChoices().catch(() => []),
    topic && connected ? searchDarkUgcCreators(topic) : Promise.resolve(null),
  ]);
  const saved = savedResult.rows;
  const savedError = !savedResult.ok;
  const savedByKey = new Map(saved.map((row) => [row.profileUrlKey || researchProfileKey(row.profileUrl), row]));

  return (
    <div className="flex flex-col gap-4">
      <ResearchStatus notice={query.notice} error={blocked ? "search" : query.error} />
      <section className="flex flex-col gap-3 rounded-[18px] border border-[#E8DEDC] bg-white p-4 sm:p-5">
        <h2 className="text-[17px] font-semibold">Creator scouting</h2>
        <p className="text-sm leading-relaxed text-[#4A3A37]">Search for creators who already post in a format you want more of. Save the name, profile link, and the brands they have posted for. Outreach goes out by email or DM. These creators become affiliates before any Trybe invite. Trybe is for ad videos after onboarding.</p>
        {connected ? (
          <form className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
            <label className="min-w-0 flex-1">
              <span className="sr-only">Format</span>
              <input name="q" defaultValue={topic} placeholder="Format or niche" className={inputClass} />
            </label>
            <button type="submit" className="inline-flex h-11 items-center justify-center rounded-full bg-ink px-[22px] text-sm font-medium text-white sm:w-auto">Search</button>
          </form>
        ) : (
          <a href="/api/affiliate/research/darkugc/start" className="inline-flex h-11 w-fit items-center rounded-full bg-ink px-[22px] text-sm font-medium text-white">Connect DarkUGC</a>
        )}
        {search && !search.ok ? <p className="text-sm text-[#4A3A37]">{search.reason === "signed-out" ? "Connect DarkUGC to search." : search.reason === "timeout" ? "DarkUGC search timed out. Try again." : "DarkUGC did not return creators."}</p> : null}
        {search?.ok && search.rows.length === 0 ? <p className="text-sm text-[#4A3A37]">No creators came back for that search.</p> : null}
        {search?.ok && search.rows.length ? (
          <ScoutedCreatorResults
            key={search.rows.map((creator) => creator.profileUrl).join("|")}
            items={search.rows.map((creator) => {
              const row = savedByKey.get(researchProfileKey(creator.profileUrl));
              return {
                creator,
                saved: Boolean(row),
                applicationUrl: row?.applicationLinkToken ? absoluteUrl(`/affiliates/apply?link=${encodeURIComponent(row.applicationLinkToken)}`) : "",
                saveAction: (
                  <form key={creator.profileUrl} action={saveResearchCreatorAction}>
                    <input type="hidden" name="name" value={creator.name} />
                    <input type="hidden" name="profileUrl" value={creator.profileUrl} />
                    <input type="hidden" name="brands" value={creator.brands.join(", ")} />
                    <input type="hidden" name="q" value={topic} />
                    <button type="submit" className="inline-flex h-11 w-full items-center justify-center rounded-full bg-[#F6B8B3] px-[18px] text-sm font-semibold text-[#2A1714] transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#F3A8A2] hover:scale-[1.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#33130F] motion-reduce:scale-100 motion-reduce:transition-none sm:h-10 sm:w-auto">Save creator</button>
                  </form>
                ),
              };
            })}
          />
        ) : null}
      </section>
      <section className="flex flex-col gap-3 rounded-[18px] border border-[#E8DEDC] bg-white p-4 sm:p-5">
        <h2 className="text-[17px] font-semibold">Saved creators</h2>
        <p className="text-sm leading-relaxed text-[#4A3A37]">Work each saved creator in order: add a business email, send outreach, create an application link, then wait for them to apply. Link an existing affiliate account only if the emails do not match.</p>
        <SavedResearchCreators
          creators={saved.map((creator) => ({
            ...creator,
            applicationUrl: creator.applicationLinkToken ? absoluteUrl(`/affiliates/apply?link=${encodeURIComponent(creator.applicationLinkToken)}`) : "",
          }))}
          query={topic}
          affiliates={affiliates}
          loadError={savedError}
        />
      </section>
    </div>
  );
}
