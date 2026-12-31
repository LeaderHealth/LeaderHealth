import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ScoutedCreatorAvatar } from "@/components/affiliate/ScoutedCreatorAvatar";
import { ScoutedVideoThumb } from "@/components/affiliate/ScoutedVideoThumb";
import { getDarkUgcCreator } from "@/lib/affiliate/darkugc";
import {
  creatorProfileLink,
  researchCreatorAvatarHref,
  researchProfileHandle,
  researchProfileKey,
  researchProfilePlatform,
  researchStatusLabel,
} from "@/lib/affiliate/research-record";
import { listResearchCreators } from "@/lib/affiliate/research-store";
import { adminHasFullAccess, adminSessionActor } from "@/lib/affiliate/session";

export const metadata: Metadata = { title: "Creator profile", robots: { index: false, follow: false } };
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function prettyDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return new Date(`${value}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export default async function CreatorProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ url?: string }>;
}) {
  const actor = await adminSessionActor();
  if (!actor) redirect("/admin/affiliates");
  if (!adminHasFullAccess(actor)) redirect("/admin/affiliates/overview");
  const query = await searchParams;
  const profileUrl = creatorProfileLink(query.url ?? "");
  const handle = researchProfileHandle(profileUrl);
  const platform = researchProfilePlatform(profileUrl);
  const [saved, scouted] = await Promise.all([
    profileUrl
      ? listResearchCreators().catch(() => []).then((rows) => rows.find((creator) => (creator.profileUrlKey || researchProfileKey(creator.profileUrl)) === researchProfileKey(profileUrl)))
      : Promise.resolve(undefined),
    handle && platform ? getDarkUgcCreator(handle, platform).catch(() => null) : Promise.resolve(null),
  ]);
  const name = saved?.name || scouted?.name || (handle ? `@${handle}` : "Creator");
  const avatarUrl = scouted?.avatarUrl || researchCreatorAvatarHref(profileUrl);
  const facts = [
    scouted?.followers ? `${scouted.followers} followers` : "",
    scouted?.typicalViews ? `${scouted.typicalViews} typical views` : "",
    scouted?.lastPost ? `Last post ${prettyDay(scouted.lastPost)}` : "",
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-4 rounded-[18px] border border-[#E8DEDC] bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <ScoutedCreatorAvatar name={name} src={avatarUrl} size={64} />
            <div className="min-w-0">
              <h2 className="truncate text-[22px] font-semibold leading-none">{name.startsWith("@") ? name : `@${handle || name}`}</h2>
              <p className="mt-1.5 text-sm text-[#4A3A37]">
                {[platform, saved ? researchStatusLabel(saved.status) : "", saved?.brands[0] || scouted?.brands[0] || ""].filter(Boolean).join(" · ") || "Creator profile"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/affiliates/research/scouting" className="inline-flex h-10 items-center rounded-full border border-[#CDBDBA] bg-white px-[18px] text-sm font-medium text-ink">
              Back to scouting
            </Link>
            {profileUrl ? (
              <a href={profileUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center rounded-full bg-[#33130F] px-[18px] text-sm font-medium text-white">
                Open on {platform || "the profile"}
              </a>
            ) : null}
          </div>
        </div>
        {!profileUrl || !handle ? (
          <p className="text-sm text-[#4A3A37]">That profile link is missing or not a creator profile.</p>
        ) : (
          <>
            {facts.length ? <p className="m-0 text-sm text-[#4A3A37]">{facts.join(" · ")}</p> : null}
            {scouted?.topVideos.length ? (
              <div className="grid gap-3 md:grid-cols-2">
                {scouted.topVideos.map((video) => (
                  <div key={video.url} className="flex gap-3 rounded-[20px] border border-[#F0E8E6] bg-[#FBF8F7] p-3">
                    <ScoutedVideoThumb src={video.thumbUrl} href={video.url} />
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <div className="flex flex-wrap items-baseline gap-2">
                        {video.views ? <span className="text-[22px] font-semibold leading-none">{video.views}</span> : null}
                        <span className="text-[13px] text-[#6B5A57]">{[video.views ? "views" : "", prettyDay(video.posted)].filter(Boolean).join(" · ")}</span>
                      </div>
                      {video.format ? <span className="w-fit whitespace-nowrap rounded-full bg-[#F3E6E3] px-2 py-0.5 text-xs font-semibold text-[#4A3A37]">{video.format}</span> : null}
                      {video.openingLine ? <p className="m-0 text-sm leading-snug">“{video.openingLine.replace(/^["“]|["”]$/g, "")}”</p> : null}
                      <a href={video.url} target="_blank" rel="noreferrer" className="mt-auto inline-flex min-h-10 items-center text-[13px] font-medium text-[#33130F]">
                        Open video
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm leading-relaxed text-[#4A3A37]">
                {platform === "TikTok" || platform === "Instagram"
                  ? `Videos for this creator will show here when DarkUGC has them. You can also open the live ${platform} page.`
                  : "Use Open on the profile to see the live social page."}
              </p>
            )}
          </>
        )}
      </section>
    </div>
  );
}
