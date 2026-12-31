import { CopyId } from "@/components/affiliate/CopyId";
import { linkTrybeAffiliateAction, unlinkTrybeAffiliateAction } from "@/app/admin/affiliates/research-actions";
import { researchMoney, researchReturn } from "@/lib/affiliate/research-record";
import type { TrybeCreator, TrybeScore, TrybeSubmission } from "@/lib/affiliate/trybe";
import type { TrybeAffiliateLink } from "@/lib/affiliate/trybe-store";

const fieldClass = "h-11 w-full rounded-full border border-[#CDBDBA] bg-white px-[18px] text-sm text-ink outline-none placeholder:text-[#7A5C58] focus:border-ink/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
const quietClass = "inline-flex h-11 items-center rounded-full border border-[#CDBDBA] bg-white px-[22px] text-sm font-medium text-ink";
const solidClass = "inline-flex h-11 items-center rounded-full bg-ink px-[22px] text-sm font-medium text-white";

export function AccountTrybe({
  code,
  canEdit,
  link,
  creators,
  submissions,
  score,
  trybeReady,
  notice,
  error,
}: {
  code: string;
  canEdit: boolean;
  link: TrybeAffiliateLink | null;
  creators: TrybeCreator[];
  submissions: TrybeSubmission[];
  score: TrybeScore | null;
  trybeReady: boolean;
  notice?: string;
  error?: string;
}) {
  const linkedVideos = link
    ? submissions.filter((video) => video.creatorId === link.creatorId || (!video.creatorId && video.creator === link.creatorName))
    : [];

  return (
    <section className="flex flex-col gap-4 rounded-[24px] bg-white px-6 py-[22px]">
      <div>
        <h3 className="text-lg font-semibold">Trybe</h3>
        <p className="mt-1 text-sm text-[#4A3A37]">Trybe is for this affiliate’s ad videos and partnership ads. Spend, purchases, return, and Trybe earnings are reporting. Dashboard marketing pay stays on Payouts. A Trybe flat fee for an approved ad video stays in Trybe.</p>
        <p className="mt-1 text-sm text-[#4A3A37]">Creators do not connect an ads account. Leader Health connects the brand Meta ad account in Trybe. For a partnership ad, the creator connects a Business or Creator Instagram in Trybe and approves the partnership-ad request in Instagram.</p>
      </div>
      {notice === "trybe-linked" ? <p className="text-sm text-[#4A3A37]">Trybe creator linked.</p> : null}
      {notice === "trybe-unlinked" ? <p className="text-sm text-[#4A3A37]">Trybe creator unlinked.</p> : null}
      {error === "trybe-taken" ? <p className="text-sm text-[#4A3A37]">That affiliate is already linked to another Trybe creator.</p> : null}
      {error === "trybe" ? <p className="text-sm text-[#4A3A37]">The Trybe link could not be saved.</p> : null}
      {!trybeReady ? <p className="text-sm text-[#4A3A37]">Trybe is not connected.</p> : null}
      {link ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#E8DEDC] bg-[#FBF8F7] p-4 text-sm">
          <p className="font-medium">{link.creatorName || "Trybe creator"}</p>
          <p className="text-[#4A3A37]">Trybe id {link.creatorId}</p>
          <div className="flex flex-wrap gap-2">
            <a href="/admin/affiliates/research/library" className={quietClass}>Ad creative library</a>
            <a href="/admin/affiliates/research/scoreboard" className={quietClass}>Ad scoreboard</a>
          </div>
          {canEdit ? (
            <form action={unlinkTrybeAffiliateAction}>
              <input type="hidden" name="code" value={code} />
              <input type="hidden" name="creatorId" value={link.creatorId} />
              <button type="submit" className={quietClass}>Unlink Trybe creator</button>
            </form>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-[#4A3A37]">Create a Trybe program if needed, invite this affiliate in Trybe, then link the Trybe creator here.</p>
      )}
      {canEdit && trybeReady && creators.length > 0 ? (
        <form action={linkTrybeAffiliateAction} className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input type="hidden" name="code" value={code} />
          <label className="min-w-0 flex-1">
            <span className="sr-only">Trybe creator</span>
            <select name="creatorId" defaultValue={link?.creatorId ?? ""} className={fieldClass} required>
              <option value="">Choose a Trybe creator</option>
              {creators.map((creator) => (
                <option key={creator.id} value={creator.id}>{creator.name} · {creator.id}</option>
              ))}
            </select>
          </label>
          <button type="submit" className={`${solidClass} shrink-0 justify-center`}>Link Trybe creator</button>
        </form>
      ) : null}
      {canEdit && trybeReady && creators.length === 0 ? (
        <>
          <p className="text-sm text-[#4A3A37]">No Trybe creators yet. Create a program and invite this affiliate in Trybe.</p>
          <form action={linkTrybeAffiliateAction} className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input type="hidden" name="code" value={code} />
            <label className="min-w-0 flex-1">
              <span className="sr-only">Trybe creator id</span>
              <input name="creatorId" placeholder="Trybe creator id" className={fieldClass} required />
            </label>
            <label className="min-w-0 flex-1">
              <span className="sr-only">Trybe creator name</span>
              <input name="creatorName" placeholder="Trybe creator name" className={fieldClass} />
            </label>
            <button type="submit" className={`${solidClass} shrink-0 justify-center whitespace-nowrap`}>Link by id</button>
          </form>
        </>
      ) : null}
      {score ? (
        <div className="grid gap-3 rounded-2xl border border-[#E8DEDC] p-4 text-sm sm:grid-cols-4">
          <p><span className="block text-[#7A5C58]">Ad spend</span>{researchMoney(score.spendCents)}</p>
          <p><span className="block text-[#7A5C58]">Ad purchases</span>{score.purchases == null ? "Not collected" : score.purchases}</p>
          <p><span className="block text-[#7A5C58]">Ad return</span>{researchReturn(score.returnRatio)}</p>
          <p><span className="block text-[#7A5C58]">Trybe earnings</span>{researchMoney(score.earningsCents)}<span className="mt-1 block text-[#4A3A37]">Paid in Trybe</span></p>
          <p className="sm:col-span-4 text-[#4A3A37]">Reporting only. Not affiliate pay.</p>
        </div>
      ) : link ? <p className="text-sm text-[#4A3A37]">No Trybe ad results for the default period.</p> : null}
      {linkedVideos.length ? (
        <ul className="flex flex-col gap-2 text-sm">
          {linkedVideos.map((video) => (
            <li key={video.id} className="rounded-2xl border border-[#E8DEDC] p-4">
              <p className="font-medium">{video.creator}</p>
              <p className="text-[#4A3A37]">Trybe video · trybe id {video.trybeId}{video.status ? ` · ${video.status}` : ""}</p>
              <div className="mt-2"><CopyId value={video.trybeId} label="Copy trybe id" /></div>
            </li>
          ))}
        </ul>
      ) : link ? <p className="text-sm text-[#4A3A37]">No Trybe videos for this creator yet.</p> : null}
    </section>
  );
}
