"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { DarkUgcCreator, DarkUgcVideoStat } from "@/lib/affiliate/darkugc";
import { researchCreatorOpenHref } from "@/lib/affiliate/research-record";
import { ScoutedCreatorAvatar } from "./ScoutedCreatorAvatar";
import { ScoutedCreatorSteps } from "./ScoutedCreatorSteps";

const ease = [0.22, 1, 0.36, 1] as const;

function FormatBeat({
  beat,
  delay,
}: {
  beat: { n: string; t: string; time: string; d: string; dot: string };
  delay: number;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.li
      className="flex flex-col gap-0.5 rounded-[14px] bg-white px-3 py-2"
      initial={reduce ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { duration: 0.28, delay, ease }}
    >
      <span className="flex items-center gap-2">
        <span className="flex size-5 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ background: beat.dot }}>{beat.n}</span>
        <span className="text-sm font-semibold">{beat.t}</span>
        <span className="ml-auto text-xs text-[#6B5A57]">{beat.time}</span>
      </span>
      <span className="text-[13px] leading-[1.35] text-[#4A3A37]">{beat.d}</span>
    </motion.li>
  );
}

function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { duration: 0.26, delay, ease }}
    >
      {children}
    </motion.div>
  );
}

function compactNumber(value: string) {
  const match = value.trim().replace(/,/g, "").match(/^([\d.]+)\s*([KMB])?$/i);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return null;
  const unit = (match[2] ?? "").toUpperCase();
  if (unit === "K") return amount * 1_000;
  if (unit === "M") return amount * 1_000_000;
  if (unit === "B") return amount * 1_000_000_000;
  return amount;
}

function compactLabel(value: number) {
  if (value >= 1_000_000_000) return `${trimDecimal(value / 1_000_000_000)}B`;
  if (value >= 1_000_000) return `${trimDecimal(value / 1_000_000)}M`;
  if (value >= 1_000) return `${trimDecimal(value / 1_000)}K`;
  return String(Math.round(value));
}

function trimDecimal(value: number) {
  return value.toFixed(value >= 10 ? 0 : 1).replace(/\.0$/, "");
}

function dayValue(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

function prettyDay(value: string) {
  const day = dayValue(value);
  if (!day) return value;
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function daysSince(value: string, now = new Date()) {
  const day = dayValue(value);
  if (!day) return null;
  const then = Date.parse(`${day}T00:00:00Z`);
  if (!Number.isFinite(then)) return null;
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.max(0, Math.round((today - then) / 86_400_000));
}

function agoLabel(days: number) {
  if (days < 1) return "Today";
  if (days === 1) return "1 day ago";
  if (days < 14) return `${days} days ago`;
  if (days < 60) {
    const weeks = Math.max(2, Math.round(days / 7));
    return `${weeks} weeks ago`;
  }
  const months = Math.max(2, Math.round(days / 30));
  return `${months} months ago`;
}

function profileHost(url: string) {
  try {
    const parsed = new URL(url);
    return `${parsed.host.replace(/^www\./, "")}${parsed.pathname}`.replace(/\/$/, "");
  } catch {
    return url;
  }
}

function ratioLabel(typical: string, followers: string) {
  const views = compactNumber(typical);
  const count = compactNumber(followers);
  if (views == null || count == null || count <= 0) return "";
  const ratio = views / count;
  if (ratio < 1.5) return "";
  return `About ${Math.round(ratio)}× their follower count`;
}

function winningFormat(videos: DarkUgcVideoStat[]) {
  const counts = new Map<string, number>();
  for (const video of videos) {
    if (!video.format) continue;
    counts.set(video.format, (counts.get(video.format) ?? 0) + 1);
  }
  let best = "";
  let bestCount = 0;
  for (const [format, count] of counts) {
    if (count > bestCount) {
      best = format;
      bestCount = count;
    }
  }
  return { format: best, count: bestCount, shared: bestCount > 0 && bestCount === videos.filter((video) => video.format).length };
}

function averageViews(videos: DarkUgcVideoStat[]) {
  const values = videos.map((video) => compactNumber(video.views)).filter((value): value is number => value != null);
  if (!values.length) return "";
  return compactLabel(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function averageEngagement(videos: DarkUgcVideoStat[]) {
  const values = videos.map((video) => Number(video.engagement.replace("%", "").trim())).filter((value) => Number.isFinite(value));
  if (!values.length) return "";
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  return `${trimDecimal(average)}%`;
}

function ExternalIcon() {
  return (
    <svg aria-hidden="true" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 3h4v4M13 3L7 9M12 9.5V13H3V4h3.5" />
    </svg>
  );
}

function Chip({ children, tone = "dark" }: { children: ReactNode; tone?: "dark" | "brand" | "plain" }) {
  const style = tone === "brand"
    ? "bg-[#F6B8B3] text-[#2A1714]"
    : tone === "plain"
      ? "border border-[#E8DEDC] bg-white text-[#2A1714]"
      : "bg-white/15 text-white";
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${style}`}>{children}</span>;
}

function Progress({ value, total }: { value: number; total: number }) {
  const reduce = useReducedMotion();
  const width = total > 0 ? Math.max(0, Math.min(100, (value / total) * 100)) : 0;
  return (
    <motion.span
      className="block h-2 rounded bg-[#1D6340]"
      initial={reduce ? false : { width: 0 }}
      animate={{ width: `${width}%` }}
      transition={reduce ? { duration: 0 } : { duration: 0.4, delay: 0.14, ease }}
    />
  );
}

export function ScoutedCreator({
  creator,
  saved = false,
  saveAction,
  hideHeader = false,
  applicationUrl = "",
}: {
  creator: DarkUgcCreator;
  saved?: boolean;
  saveAction?: ReactNode;
  hideHeader?: boolean;
  applicationUrl?: string;
}) {
  const handle = creator.name.replace(/^@/, "");
  const format = winningFormat(creator.topVideos);
  const typicalRatio = ratioLabel(creator.typicalViews, creator.followers);
  const followerCount = compactNumber(creator.followers);
  const typicalCount = compactNumber(creator.typicalViews);
  const libraryVideos = compactNumber(creator.libraryVideos);
  const over100k = compactNumber(creator.videosOver100k);
  const matchingVideos = compactNumber(creator.matchingVideos);
  const lastPostDays = daysSince(creator.lastPost);
  const stale = lastPostDays != null && lastPostDays >= 60;
  const avgViews = averageViews(creator.topVideos);
  const avgEngagement = averageEngagement(creator.topVideos);
  const problemFormat = /problem\s*→\s*app answer/i.test(format.format);
  const reachNote = typicalCount != null && followerCount != null && typicalCount >= followerCount * 10
    ? "Small account, big reach"
    : "";

  return (
    <div className={`overflow-hidden bg-white text-[#2A1714] ${hideHeader ? "" : "rounded-[28px]"}`} role={hideHeader ? undefined : "article"}>
      {hideHeader ? (
        <Reveal className="flex flex-wrap gap-x-[18px] gap-y-2 px-4 pt-4 text-sm sm:px-8">
          <a href={researchCreatorOpenHref(creator.profileUrl) || creator.profileUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 max-w-full items-center gap-1.5 break-all text-[#33130F]">
            {profileHost(creator.profileUrl)} <ExternalIcon />
          </a>
          {creator.darkugcUrl ? (
            <a href={creator.darkugcUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-1.5 text-[#33130F]">
              DarkUGC profile <ExternalIcon />
            </a>
          ) : null}
        </Reveal>
      ) : (
        <header className="flex flex-col gap-3 bg-[#2A1714] px-5 py-4 text-white sm:flex-row sm:items-center sm:px-8 sm:py-4">
          <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
            <ScoutedCreatorAvatar name={creator.name} src={creator.avatarUrl} size={64} tone="dark" />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="m-0 text-[22px] font-semibold leading-none">@{handle}</h3>
                {creator.platform ? <Chip>{creator.platform}</Chip> : null}
                {creator.country ? <Chip>{creator.country}</Chip> : null}
                {creator.brands[0] ? <Chip tone="brand">{creator.brands[0]}</Chip> : null}
              </div>
              <div className="flex flex-wrap gap-x-[18px] gap-y-1 text-sm">
                <a href={researchCreatorOpenHref(creator.profileUrl) || creator.profileUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[#F3CFCB]">
                  {profileHost(creator.profileUrl)} <ExternalIcon />
                </a>
                {creator.darkugcUrl ? (
                  <a href={creator.darkugcUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[#F3CFCB]">
                    DarkUGC profile <ExternalIcon />
                  </a>
                ) : null}
              </div>
            </div>
          </div>
          <div className="shrink-0">
            {saved ? (
              <span className="inline-flex h-10 items-center rounded-full bg-[#DDF0E4] px-[18px] text-sm font-semibold text-[#1D6340]">✓ Saved</span>
            ) : saveAction}
          </div>
        </header>
      )}

      <div className="flex flex-col gap-3.5 px-4 py-4 sm:px-8 sm:pb-5 sm:pt-4">
        <section aria-label="Reach" className="grid grid-cols-2 gap-2.5 md:grid-cols-[1.3fr_1fr_1fr]">
          {creator.typicalViews ? (
            <Reveal delay={0.02} className="col-span-2 flex flex-col gap-1 rounded-[20px] bg-[#33130F] px-4 py-3 text-white md:col-span-1 md:px-[18px]">
              <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[#E5D3D0]">Typical views</span>
              <span className="text-[28px] font-semibold leading-none sm:text-[32px]">{creator.typicalViews}</span>
              {typicalRatio ? <span className="text-sm text-[#F3CFCB]">{typicalRatio}</span> : null}
            </Reveal>
          ) : null}
          {creator.libraryViews ? (
            <Reveal delay={0.06} className="flex min-w-0 flex-col gap-1 rounded-[20px] bg-[#F7F3F2] px-3.5 py-3 sm:px-[18px]">
              <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[#6B5A57]">Library views</span>
              <span className="text-[24px] font-semibold leading-none sm:text-[26px]">{creator.libraryViews}</span>
              {creator.libraryVideos ? <span className="text-sm text-[#6B5A57]">Across {creator.libraryVideos} videos</span> : null}
            </Reveal>
          ) : null}
          {creator.followers ? (
            <Reveal delay={0.1} className="flex min-w-0 flex-col gap-1 rounded-[20px] bg-[#F7F3F2] px-3.5 py-3 sm:px-[18px]">
              <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[#6B5A57]">Followers</span>
              <span className="text-[24px] font-semibold leading-none sm:text-[26px]">{creator.followers}</span>
              {reachNote ? <span className="text-sm text-[#6B5A57]">{reachNote}</span> : null}
            </Reveal>
          ) : null}
        </section>

        <section aria-label="Library" className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
          {creator.videosOver100k ? (
            <Reveal delay={0.12} className="flex min-w-0 flex-col gap-1.5 rounded-[18px] border border-[#E8DEDC] px-3.5 py-3 sm:px-4">
              <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[#6B5A57]">Videos over 100K</span>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-xl font-semibold">{creator.videosOver100k}</span>
                {creator.libraryVideos ? <span className="text-sm text-[#6B5A57]">of {creator.libraryVideos} library videos</span> : null}
              </div>
              {over100k != null && libraryVideos != null ? <Progress value={over100k} total={libraryVideos} /> : null}
            </Reveal>
          ) : null}
          {creator.matchingVideos || creator.matchingViews ? (
            <Reveal delay={0.16} className="flex min-w-0 flex-col gap-1.5 rounded-[18px] border border-[#E8DEDC] px-3.5 py-3 sm:px-4">
              <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[#6B5A57]">Matching your search</span>
              <div className="flex flex-wrap items-baseline gap-2">
                {creator.matchingVideos ? <span className="text-xl font-semibold">{creator.matchingVideos} videos</span> : null}
                {creator.matchingViews ? <span className="text-sm text-[#6B5A57]">· {creator.matchingViews} views</span> : null}
              </div>
              {matchingVideos != null && libraryVideos != null ? <Progress value={matchingVideos} total={libraryVideos} /> : null}
            </Reveal>
          ) : null}
          {creator.lastPost ? (
            <Reveal delay={0.2} className={`col-span-2 flex flex-col gap-1 rounded-[18px] border px-3.5 py-3 md:col-span-1 sm:px-4 ${stale ? "border-[#F0D9A0] bg-[#FFFBF2]" : "border-[#E8DEDC]"}`}>
              <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[#6B5A57]">Last post</span>
              <span className="text-xl font-semibold">{prettyDay(creator.lastPost)}</span>
              {lastPostDays != null ? (
                <span className={`text-sm ${stale ? "text-[#7A4E00]" : "text-[#6B5A57]"}`}>
                  {agoLabel(lastPostDays)}{stale ? " · check they’re still posting" : ""}
                </span>
              ) : null}
            </Reveal>
          ) : null}
        </section>

        {format.format ? (
          <Reveal delay={0.22}>
            <section aria-labelledby={`format-${handle}`} className="flex flex-col gap-2.5 rounded-[20px] border border-[#F0E8E6] bg-[#FBF8F7] px-3.5 py-3 sm:px-[18px]">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <h4 id={`format-${handle}`} className="m-0 text-[16px] font-semibold">Winning format: {format.format}</h4>
                  <span className="text-sm text-[#4A3A37]">
                    {format.shared
                      ? `The top ${creator.topVideos.length === 1 ? "video uses" : "videos use"} this format.`
                      : `${format.count} of the top videos use this format.`}
                    {problemFormat ? " They open with a problem, then show an app as the next step." : ""}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {creator.matchingVideos ? <Chip tone="plain">{creator.matchingVideos} matching videos</Chip> : null}
                  {avgViews ? <Chip tone="plain">Avg {avgViews} views (top {creator.topVideos.length})</Chip> : null}
                  {avgEngagement ? <Chip tone="plain">Avg {avgEngagement} engagement</Chip> : null}
                </div>
              </div>
              {problemFormat ? (
                <ol className="m-0 grid list-none gap-2 p-0 md:grid-cols-3">
                  {[
                    { n: "1", t: "Problem", time: "0–3s", d: "Says the awkward thing out loud in the opening line.", dot: "#9B2C1F" },
                    { n: "2", t: "Relate", time: "3–10s", d: "Acts it out so viewers nod along.", dot: "#A0603A" },
                    { n: "3", t: "App answer", time: "10–25s", d: "Shows an app on screen as the next step.", dot: "#1D6340" },
                  ].map((beat, index) => (
                    <FormatBeat key={beat.n} beat={beat} delay={0.26 + index * 0.04} />
                  ))}
                </ol>
              ) : null}
            </section>
          </Reveal>
        ) : null}

        <Reveal delay={0.28}>
          <ScoutedCreatorSteps creator={creator} applicationUrl={applicationUrl} />
        </Reveal>

        {creator.brands.length > 1 ? <p className="m-0 text-sm text-[#4A3A37]">{creator.brands.join(", ")}</p> : null}
      </div>
    </div>
  );
}
