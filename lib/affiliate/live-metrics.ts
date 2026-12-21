import type { AgreementMonthEarning } from "./agreement-earnings";
import { formatCents } from "./format";
import { sumStored } from "./stats-board";

export type LiveMetricView = {
  metrics: { label: string; value: string; hint?: string }[];
  metricsNote: string;
};

export type LivePostCounts = {
  id: string;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
};

export type SocialWindowPost = LivePostCounts & {
  stamp: string | null;
  contentStatus: string;
};

export function applyLiveMetricTick(current: LiveMetricView, next: LiveMetricView | null): LiveMetricView {
  return next ?? current;
}

export function applyLivePostCounts<T extends LivePostCounts>(posts: readonly T[], updates: readonly LivePostCounts[] | null): T[] {
  if (!updates || updates.length === 0) return posts as T[];
  const byId = new Map(updates.map((row) => [row.id, row]));
  let changed = false;
  const next = posts.map((post) => {
    const update = byId.get(post.id);
    if (!update) return post;
    if (post.views === update.views && post.likes === update.likes && post.comments === update.comments && post.shares === update.shares && post.saves === update.saves) return post;
    changed = true;
    return { ...post, views: update.views, likes: update.likes, comments: update.comments, shares: update.shares, saves: update.saves };
  });
  return changed ? next : (posts as T[]);
}

export function socialWindowTotals(posts: readonly SocialWindowPost[], start: number, end: number) {
  const included = posts.filter((post) => {
    if (post.contentStatus === "withdrawn" || post.contentStatus === "rejected" || post.contentStatus === "draft") return false;
    if (!post.stamp) return false;
    const time = new Date(post.stamp).getTime();
    return Number.isFinite(time) && time >= start && time < end;
  });
  return {
    views: sumStored(included.map((post) => post.views)) ?? 0,
    engagements: sumStored(included.flatMap((post) => [post.likes, post.comments, post.shares, post.saves])) ?? 0,
  };
}

export function countLabel(value: number) {
  return value.toLocaleString("en-US");
}

export function performanceChange(current: number, previous: number, versus: string) {
  if (previous <= 0) {
    if (current <= 0) return { text: `0% ${versus}`, className: "bg-[#EFEAE9] text-[#4A3A37]" };
    return { text: `New ${versus}`, className: "bg-[#DDF0E4] text-[#1D6340]" };
  }
  const percent = ((current - previous) / previous) * 100;
  const rounded = Math.round(Math.abs(percent) * 10) / 10;
  const up = percent >= 0;
  return {
    text: `${up ? "▲" : "▼"} ${rounded}% ${versus}`,
    className: up ? "bg-[#DDF0E4] text-[#1D6340]" : "bg-[#FBE3DF] text-[#9B2C1F]",
  };
}

export function agreementPayLine(earning: AgreementMonthEarning, left: number, socialCents: number, monthPhrase: string) {
  const base = earning.status === "none" ? 0 : earning.earnedCents;
  const total = base + socialCents;
  const sum = `${formatCents(total)} · ${formatCents(base)} agreement + ${formatCents(socialCents)} social`;
  if (earning.status === "paid") return { text: `Paid · ${sum}`, className: "bg-[#DDF0E4] text-[#1D6340]" };
  if (earning.status === "earned" || earning.status === "approved") return { text: `Requirements met · ${sum}`, className: "bg-[#DDF0E4] text-[#1D6340]" };
  if (socialCents > 0) return { text: sum, className: "bg-[#F7F3F2] text-ink" };
  if (earning.status === "short") return { text: `Not yet · ${left} more to verify`, className: "bg-[#FBF6EC] text-[#7A4E00]" };
  return { text: `No monthly rate ${monthPhrase}`, className: "bg-[#F7F3F2] text-ink" };
}
