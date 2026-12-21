import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ResearchStatus } from "@/components/affiliate/ResearchStatus";
import { darkugcConnected, searchDarkUgcVideos } from "@/lib/affiliate/darkugc";
import { researchQueryAllowed } from "@/lib/affiliate/research-record";
import { listResearchNotes } from "@/lib/affiliate/research-store";
import { adminHasFullAccess, adminSessionActor } from "@/lib/affiliate/session";
import { saveResearchNoteAction } from "../../research-actions";

export const metadata: Metadata = { title: "Creative research", robots: { index: false, follow: false } };
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const inputClass = "h-11 w-full rounded-full border border-[#CDBDBA] bg-white px-[18px] text-sm text-ink";

export default async function CreativeResearchPage({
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
  const [notes, search] = await Promise.all([
    listResearchNotes().catch(() => []),
    topic && connected ? searchDarkUgcVideos(topic) : Promise.resolve(null),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <ResearchStatus notice={query.notice} error={blocked ? "search" : query.error} />
      <section className="flex flex-col gap-3 rounded-[18px] bg-background p-5">
        <h2 className="text-[17px] font-semibold">Creative research</h2>
        <p className="text-sm leading-relaxed text-[#4A3A37]">Search DarkUGC for the clinic niche. Keep a format note: length, face or faceless, and the shape of the video, plus the darkugc.com link. The video itself stays on DarkUGC.</p>
        {connected ? (
          <form className="flex flex-wrap gap-2.5">
            <label className="min-w-0 flex-1">
              <span className="sr-only">Niche</span>
              <input name="q" defaultValue={topic} placeholder="Clinic niche" className={inputClass} />
            </label>
            <button type="submit" className="inline-flex h-11 items-center rounded-full bg-ink px-[22px] text-sm font-medium text-white">Search</button>
          </form>
        ) : (
          <a href="/api/affiliate/research/darkugc/start" className="inline-flex h-11 w-fit items-center rounded-full bg-ink px-[22px] text-sm font-medium text-white">Connect DarkUGC</a>
        )}
        {search && !search.ok ? <p className="text-sm text-[#4A3A37]">{search.reason === "signed-out" ? "Connect DarkUGC to search." : "DarkUGC did not return results."}</p> : null}
        {search?.ok ? (
          <ul className="flex flex-col gap-3">
            {search.rows.map((video) => (
              <li key={video.url} className="flex flex-col gap-3 rounded-2xl bg-white p-4">
                <a href={video.url} className="text-sm font-medium underline underline-offset-4">{video.title}</a>
                <p className="text-sm text-[#4A3A37]">{[video.platform, video.brand, video.creator].filter(Boolean).join(" · ")}</p>
                <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                  <div><dt className="text-[#7A5C58]">Views</dt><dd>{video.views || "Not collected"}</dd></div>
                  <div><dt className="text-[#7A5C58]">Likes</dt><dd>{video.likes || "Not collected"}</dd></div>
                  <div><dt className="text-[#7A5C58]">Engagement</dt><dd>{video.engagement || "Not collected"}</dd></div>
                  <div><dt className="text-[#7A5C58]">Posted</dt><dd>{video.posted || "Not collected"}</dd></div>
                  <div><dt className="text-[#7A5C58]">Length</dt><dd>{video.length || "Not collected"}</dd></div>
                  <div><dt className="text-[#7A5C58]">Format</dt><dd>{video.shape || "Not collected"}</dd></div>
                </dl>
                <form action={saveResearchNoteAction} className="grid gap-2.5 sm:grid-cols-2">
                  <input type="hidden" name="url" value={video.url} />
                  <label className="text-sm">Length<input name="length" defaultValue={video.length} required className={`mt-1 ${inputClass}`} /></label>
                  <label className="text-sm">Face or faceless
                    <select name="face" defaultValue={video.face || "face"} className={`mt-1 ${inputClass}`}>
                      <option value="face">Face</option>
                      <option value="faceless">Faceless</option>
                    </select>
                  </label>
                  <label className="text-sm sm:col-span-2">Shape of the video<input name="shape" defaultValue={video.shape} required className={`mt-1 ${inputClass}`} /></label>
                  <button type="submit" className="inline-flex h-11 w-fit items-center rounded-full bg-ink px-[22px] text-sm font-medium text-white">Save format note</button>
                </form>
              </li>
            ))}
            {search.rows.length === 0 ? <li className="text-sm text-[#4A3A37]">No videos came back for that search.</li> : null}
          </ul>
        ) : null}
      </section>
      <section className="flex flex-col gap-3 rounded-[18px] bg-background p-5">
        <h2 className="text-[17px] font-semibold">Saved notes</h2>
        {notes.length === 0 ? <p className="text-sm text-[#4A3A37]">No format notes yet.</p> : (
          <ul className="flex flex-col gap-3">
            {notes.map((note) => (
              <li key={note.id} className="rounded-2xl bg-white p-4 text-sm">
                <p className="font-medium">{note.face === "face" ? "Face" : "Faceless"} · {note.length}</p>
                <p className="mt-1 text-[#4A3A37]">{note.shape}</p>
                <a href={note.url} className="mt-2 inline-block underline underline-offset-4">{note.url}</a>
                <a href={`/admin/affiliates/research/scouting?note=${note.id}`} className="mt-3 inline-flex h-11 items-center rounded-full border border-[#CDBDBA] bg-white px-[22px] text-sm font-medium text-ink">Find creators</a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
