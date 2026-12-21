"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { DateRangeBar } from "./DateRangeBar";
import {
  appliedBounds,
  appliedVersus,
  axisCount,
  axisTicks,
  chartMax,
  compactCount,
  deltaLabel,
  inclusiveDays,
  linePath,
  metricFigure,
  postEngagement,
  postsIn,
  previousBounds,
  rangeLabel,
  shortDay,
  storedMetric,
  sumStored,
  type AppliedRange,
  type BoardPlatform,
  type StatsBoardPost,
} from "@/lib/affiliate/stats-board";

export type AdminSocialPost = StatsBoardPost & { code: string; name: string };

const platforms = [
  ["all", "All"],
  ["instagram", "Instagram"],
  ["facebook", "Facebook"],
  ["tiktok", "TikTok"],
  ["youtube", "YouTube"],
  ["snapchat", "Snapchat"],
] as const;
const selectedChip = "border-ink bg-ink text-white";
const quietChip = "border-[#CDBDBA] bg-white text-ink";

function sum(posts: AdminSocialPost[], value: (post: AdminSocialPost) => number) {
  return posts.reduce((total, post) => total + value(post), 0);
}

function platformLabel(platform: BoardPlatform) {
  return platforms.find(([id]) => id === platform)?.[1] ?? "All";
}

function Chip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`inline-flex h-10 items-center rounded-full border px-4 text-sm font-medium ${pressed ? selectedChip : quietChip}`}
    >
      {children}
    </button>
  );
}

export function AdminSocialStats({ today, posts }: { today: string; posts: AdminSocialPost[] }) {
  const [range, setRange] = useState<AppliedRange>("this");
  const [platform, setPlatform] = useState<BoardPlatform>("all");
  const bounds = appliedBounds(today, range);
  const currentDays = useMemo(() => inclusiveDays(bounds.start, bounds.end), [bounds.start, bounds.end]);
  const earlier = previousBounds(bounds, range);
  const previousDays = useMemo(() => inclusiveDays(earlier.start, earlier.end), [earlier.start, earlier.end]);
  const current = postsIn(posts, currentDays, platform) as AdminSocialPost[];
  const previous = postsIn(posts, previousDays, platform) as AdminSocialPost[];
  const views = sumStored(current.map((post) => post.views));
  const previousViews = sumStored(previous.map((post) => post.views));
  const paidViews = sumStored(current.map((post) => post.paidViews));
  const previousPaidViews = sumStored(previous.map((post) => post.paidViews));
  const engagements = sum(current, postEngagement);
  const previousEngagements = sum(previous, postEngagement);
  const viewCount = views ?? 0;
  const previousViewCount = previousViews ?? 0;
  const rate = viewCount > 0 ? (engagements / viewCount) * 100 : 0;
  const previousRate = previousViewCount > 0 ? (previousEngagements / previousViewCount) * 100 : 0;
  const viewSeries = currentDays.map((day) => sumStored(current.filter((post) => post.postedOn === day).map((post) => post.views)) ?? 0);
  const paidSeries = currentDays.map((day) => sumStored(current.filter((post) => post.postedOn === day).map((post) => post.paidViews)) ?? 0);
  const engagementSeries = currentDays.map((day) => sum(current.filter((post) => post.postedOn === day), postEngagement));
  const viewMax = chartMax([...viewSeries, ...paidSeries]);
  const engagementMax = chartMax(engagementSeries);
  const viewLine = linePath(viewSeries, viewMax, 10, 190);
  const paidLine = linePath(paidSeries, viewMax, 10, 190);
  const breakdown = [
    ["Likes", sumStored(current.map((post) => post.likes)), true],
    ["Comments", sumStored(current.map((post) => post.comments)), true],
    ["Shares", sumStored(current.map((post) => post.shares)), true],
    ["Saves", sumStored(current.map((post) => post.saves)), true],
  ] as const;
  const affiliates = [...current.reduce((rows, post) => {
    const row = rows.get(post.code) ?? { code: post.code, name: post.name, posts: 0, views: null as number | null, engagements: 0 };
    row.posts += 1;
    const storedViews = storedMetric(post.views);
    if (storedViews != null) row.views = (row.views ?? 0) + storedViews;
    row.engagements += postEngagement(post);
    rows.set(post.code, row);
    return rows;
  }, new Map<string, { code: string; name: string; posts: number; views: number | null; engagements: number }>()).values()].sort((a, b) => (b.views ?? 0) - (a.views ?? 0) || b.engagements - a.engagements || a.name.localeCompare(b.name));
  const ticks = axisTicks(currentDays);
  const start = ticks.start || today;
  const middle = ticks.middle;
  const end = ticks.end;
  const versus = appliedVersus(range);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-[16rem] flex-1">
          <h2 className="text-2xl font-medium">Social media</h2>
          <p className="mt-2 max-w-2xl text-sm text-brown">Same views and engagements used for social pay. Approving and sending money stays in Payouts.</p>
        </div>
        <DateRangeBar range={range} label={rangeLabel(bounds.start, bounds.end)} options={["this", "last", "90"]} onChange={setRange} />
      </div>

      <section aria-label="Social media totals" className="grid grid-cols-2 gap-2.5 sm:gap-3.5 xl:grid-cols-5">
        <Tile label="Views" value={metricFigure(views) || "0"} detail={versus} current={viewCount} previous={previousViewCount} />
        <Tile label="Paid views" value={paidViews == null ? "Not collected" : metricFigure(paidViews) || "0"} detail="From each affiliate’s ads account. Not used for social pay." current={paidViews ?? 0} previous={previousPaidViews ?? 0} compare={paidViews != null} />
        <Tile label="Engagements" value={compactCount(engagements)} detail="Likes, comments, shares, saves" current={engagements} previous={previousEngagements} />
        <Tile label="Engagement rate" value={`${rate.toFixed(1)}%`} detail="Engagements ÷ views" current={rate} previous={previousRate} points />
        <Tile label="Published posts" value={compactCount(current.length)} detail={versus} current={current.length} previous={previous.length} />
      </section>

      <section aria-labelledby="admin-social-chart" className="flex flex-col gap-[18px] rounded-3xl bg-white px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <h3 id="admin-social-chart" className="flex-1 text-xl font-semibold">Views and engagements</h3>
          <div role="group" aria-label="Platform" className="flex flex-wrap gap-2">
            {platforms.map(([id, label]) => (
              <Chip key={id} pressed={platform === id} onClick={() => setPlatform(id)}>{label}</Chip>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-5 text-sm text-[#4A3A37]">
          <span className="inline-flex items-center gap-2"><span className="h-[3px] w-[18px] rounded-sm bg-ink" />Views <b className="text-ink">{metricFigure(views) || "0"}</b></span>
          <span className="inline-flex items-center gap-2"><span className="h-0 w-[18px] border-t-2 border-dotted border-[#1D6340]" />Paid views <b className="text-ink">{paidViews == null ? "Not collected" : metricFigure(paidViews) || "0"}</b></span>
          <span className="inline-flex items-center gap-2"><span className="h-0 w-[18px] border-t-2 border-dashed border-[#D9534A]" />Engagements <b className="text-ink">{compactCount(engagements)}</b></span>
        </div>
        <div className="flex gap-2.5">
          <div aria-hidden="true" className="flex h-[200px] w-12 flex-col justify-between text-right text-xs text-ink">
            <span>{axisCount(viewMax)}</span>
            <span>{axisCount(viewMax / 2)}</span>
            <span>0</span>
          </div>
          <div className="min-w-0 flex-1">
            <svg role="img" aria-label={`Daily views, paid views, and engagements, ${platform === "all" ? "Instagram, Facebook, TikTok, YouTube, and Snapchat" : platformLabel(platform)}`} viewBox="0 0 1000 200" preserveAspectRatio="none" className="block h-[200px] w-full overflow-visible">
              <line x1="0" y1="10" x2="1000" y2="10" stroke="#F0E8E6" strokeWidth="1" vectorEffect="non-scaling-stroke" />
              <line x1="0" y1="100" x2="1000" y2="100" stroke="#F0E8E6" strokeWidth="1" vectorEffect="non-scaling-stroke" />
              <line x1="0" y1="190" x2="1000" y2="190" stroke="#DCCFCC" strokeWidth="1" vectorEffect="non-scaling-stroke" />
              {viewLine ? <path d={`${viewLine} L1000 190 L0 190 Z`} fill="#33130F" fillOpacity="0.06" /> : null}
              {viewLine ? <path d={viewLine} fill="none" stroke="#33130F" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" /> : null}
              <path d={paidLine} fill="none" stroke="#1D6340" strokeWidth="2.5" strokeLinejoin="round" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
              <path d={linePath(engagementSeries, engagementMax, 10, 190)} fill="none" stroke="#D9534A" strokeWidth="2.5" strokeLinejoin="round" strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
            </svg>
            <div className="flex justify-between pt-1.5 text-xs text-[#6B5A57]">
              <span>{shortDay(start)}</span>
              <span>{middle ? shortDay(middle) : ""}</span>
              <span>{end ? shortDay(end) : ""}</span>
            </div>
          </div>
          <div aria-hidden="true" className="flex h-[200px] w-12 flex-col justify-between text-xs text-[#D9534A]">
            <span>{axisCount(engagementMax)}</span>
            <span>{axisCount(engagementMax / 2)}</span>
            <span>0</span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
          {breakdown.map(([label, value, inEngagement]) => {
            const share = inEngagement && value != null && engagements > 0 ? Math.round((value / engagements) * 100) : null;
            return (
              <div key={label} className="flex min-w-0 flex-col gap-2 rounded-2xl bg-[#F7F3F2] px-3.5 py-3 sm:px-4 sm:py-3.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm text-[#4A3A37]">{label}</span>
                  <span className="text-[13px] text-[#6B5A57]">{share == null ? "" : `${share}%`}</span>
                </div>
                <span className="text-2xl font-medium">{metricFigure(value) || "0"}</span>
                <div className="h-1.5 rounded-full bg-[#E8DEDC]">
                  <div className="h-1.5 rounded-full bg-ink" style={{ width: `${share ?? 0}%` }} />
                </div>
              </div>
            );
          })}
        </div>
        <p className="text-sm text-[#6B5A57]">Latest numbers on posts published in this range. Days without a published post stay at zero.</p>
      </section>

      <section aria-labelledby="admin-social-affiliates" className="rounded-3xl bg-white px-4 py-6 sm:px-6">
        <h3 id="admin-social-affiliates" className="text-xl font-semibold">By affiliate</h3>
        {affiliates.length === 0 ? (
          <p className="mt-4 text-[15px] text-[#6B5A57]">No published posts in this date range.</p>
        ) : (
          <>
          <ul className="mt-4 sm:hidden">
            {affiliates.map((affiliate) => (
              <li key={affiliate.code} className="border-t border-[#F0E8E6] py-3.5 first:border-t-0 first:pt-0">
                <Link href={`/admin/affiliates/accounts?code=${encodeURIComponent(affiliate.code)}`} className="font-semibold underline-offset-4 hover:underline">
                  {affiliate.name}
                </Link>
                <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
                  {[
                    ["Posts", compactCount(affiliate.posts)],
                    ["Views", metricFigure(affiliate.views)],
                    ["Engagements", compactCount(affiliate.engagements)],
                    ["Rate", (affiliate.views ?? 0) > 0 ? `${((affiliate.engagements / (affiliate.views ?? 0)) * 100).toFixed(1)}%` : "—"],
                  ].map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-xs font-semibold uppercase tracking-wide text-[#6B5A57]">{label}</dt>
                      <dd className="mt-0.5 tabular-nums">{value}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
          <table className="mt-4 hidden w-full border-collapse text-sm sm:table">
            <thead>
              <tr className="border-b border-[#E8DEDC] text-left text-xs font-semibold uppercase tracking-wide text-[#6B5A57]">
                <th className="px-2 py-2 font-semibold">Affiliate</th>
                <th className="px-2 py-2 text-right font-semibold">Posts</th>
                <th className="px-2 py-2 text-right font-semibold">Views</th>
                <th className="px-2 py-2 text-right font-semibold">Engagements</th>
                <th className="px-2 py-2 text-right font-semibold">Rate</th>
              </tr>
            </thead>
            <tbody>
              {affiliates.map((affiliate) => (
                <tr key={affiliate.code} className="border-b border-[#F0E8E6]">
                  <td className="px-2 py-3 font-semibold">
                    <Link href={`/admin/affiliates/accounts?code=${encodeURIComponent(affiliate.code)}`} className="underline-offset-4 hover:underline">
                      {affiliate.name}
                    </Link>
                  </td>
                  <td className="px-2 py-3 text-right tabular-nums">{compactCount(affiliate.posts)}</td>
                  <td className="px-2 py-3 text-right font-semibold tabular-nums">{metricFigure(affiliate.views)}</td>
                  <td className="px-2 py-3 text-right tabular-nums">{compactCount(affiliate.engagements)}</td>
                  <td className="px-2 py-3 text-right tabular-nums">{(affiliate.views ?? 0) > 0 ? `${((affiliate.engagements / (affiliate.views ?? 0)) * 100).toFixed(1)}%` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </>
        )}
      </section>
    </div>
  );
}

function Tile({ label, value, detail, current, previous, points = false, compare = true }: { label: string; value: string; detail: string; current: number; previous: number; points?: boolean; compare?: boolean }) {
  const delta = deltaLabel(current, previous, points);
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-[20px] bg-white p-3.5 sm:p-[18px]">
      <span className="text-sm text-[#4A3A37]">{label}</span>
      <span className="text-2xl font-medium tracking-tight sm:text-[30px]">{value}</span>
      {compare ? <span className={`self-start rounded-full px-2 py-0.5 text-[13px] font-semibold ${delta.up ? "bg-[#DDF0E4] text-[#1D6340]" : "bg-[#FBE3DF] text-[#9B2C1F]"}`}>{delta.text}</span> : null}
      <span className="text-[13px] text-[#6B5A57]">{detail}</span>
    </div>
  );
}
