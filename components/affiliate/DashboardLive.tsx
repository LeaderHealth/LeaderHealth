"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { refreshLiveDashboardMetrics } from "@/app/affiliates/post-actions";
import type { AgreementMonthEarning } from "@/lib/affiliate/agreement-earnings";
import {
  agreementPayLine,
  applyLivePostCounts,
  countLabel,
  performanceChange,
  socialWindowTotals,
  type LivePostCounts,
} from "@/lib/affiliate/live-metrics";
import { socialMonthCents } from "@/lib/affiliate/payment-rates";

export type DashboardMetricPost = LivePostCounts & {
  stamp: string | null;
  contentStatus: string;
  publishedAt: string | null;
  viewRateCents: number | null;
  engagementRateCents: number | null;
  maxPayCents: number | null;
  trackingDays: number | null;
};

type SocialPayment = {
  postId: string;
  amountCents: number;
  approvedAt?: string | null;
  paidAt?: string | null;
  adjustmentCents?: number | null;
};

type PerformanceTile = {
  key: string;
  value: string;
  chip: { text: string; className: string } | null;
  note?: string;
};

const DashboardPosts = createContext<DashboardMetricPost[] | null>(null);

export function useLivePostCounts<T extends LivePostCounts>(posts: readonly T[]) {
  const [current, setCurrent] = useState<T[]>(() => [...posts]);
  const [source, setSource] = useState(posts);
  if (source !== posts) {
    setSource(posts);
    setCurrent(applyLivePostCounts([...posts], current));
  }
  useEffect(() => {
    let stopped = false;
    let running = false;
    async function tick() {
      if (stopped || running) return;
      running = true;
      try {
        const next = await refreshLiveDashboardMetrics();
        if (!stopped) setCurrent((existing) => applyLivePostCounts(existing, next));
      } catch {
        // A failed tick keeps the figures already on screen.
      } finally {
        running = false;
      }
    }
    void tick();
    const timer = window.setInterval(() => void tick(), 30_000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [posts]);
  return current;
}

export function DashboardLive({ posts, children }: { posts: DashboardMetricPost[]; children: ReactNode }) {
  const live = useLivePostCounts(posts);
  return <DashboardPosts.Provider value={live}>{children}</DashboardPosts.Provider>;
}

export function LivePerformanceGrid({
  tiles,
  windowStart,
  windowEnd,
  previousStart,
  previousEnd,
  versus,
}: {
  tiles: PerformanceTile[];
  windowStart: number;
  windowEnd: number;
  previousStart: number;
  previousEnd: number;
  versus: string;
}) {
  const posts = useContext(DashboardPosts) ?? [];
  const now = socialWindowTotals(posts, windowStart, windowEnd);
  const before = socialWindowTotals(posts, previousStart, previousEnd);
  const shown = tiles.map((tile) => {
    if (tile.key === "Views") return { ...tile, value: countLabel(now.views), chip: performanceChange(now.views, before.views, versus) };
    if (tile.key === "Engagements") return { ...tile, value: countLabel(now.engagements), chip: performanceChange(now.engagements, before.engagements, versus) };
    return tile;
  });
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {shown.map((item) => (
        <div key={item.key} className="flex flex-col gap-1 rounded-2xl border border-[#E8DEDC] px-[18px] py-4">
          <span className="text-sm text-[#4A3A37]">{item.key}</span>
          <span className="text-[30px] font-medium leading-none">{item.value}</span>
          {item.note ? <span className="text-[13px] text-[#6B5A57]">{item.note}</span> : null}
          {item.chip ? <span className={`mt-1 self-start rounded-full px-2 py-0.5 text-[13px] font-semibold ${item.chip.className}`}>{item.chip.text}</span> : null}
        </div>
      ))}
    </div>
  );
}

export function LiveAgreementPay({
  earning,
  left,
  payments,
  period,
  phrase,
  showSocial,
  label,
}: {
  earning: AgreementMonthEarning;
  left: number;
  payments: SocialPayment[];
  period: string;
  phrase: string;
  showSocial: boolean;
  label: string;
}) {
  const posts = useContext(DashboardPosts) ?? [];
  const month = socialMonthCents({ period, posts, payments });
  const social = showSocial ? month.socialCents + month.adjustmentCents : 0;
  const line = agreementPayLine(earning, left, social, phrase);
  return (
    <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl px-4 py-3 ${line.className}`}>
      <span className="text-sm text-[#4A3A37]">{label}</span>
      <span className="text-[15px] font-semibold">{line.text}</span>
    </div>
  );
}
