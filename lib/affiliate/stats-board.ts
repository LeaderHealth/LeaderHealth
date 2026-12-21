export type StatsBoardPost = {
  id: string;
  title: string;
  platform: "instagram" | "facebook" | "tiktok" | "youtube" | "snapchat" | "other";
  kind: string;
  campaign: string;
  agreementLabel: string;
  postedOn: string;
  views: number | null;
  paidViews: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
};

export type StatsBoardDay = {
  day: string;
  clicks: number;
  pageViews: number;
};

export type SaleDayCount = {
  day: string;
  commissioned: boolean;
  orders: number;
  commissionCents: number;
  salesCents?: number;
};

export type SalePeriodRefs = {
  period: string;
  commissioned: boolean;
  orders: number;
  commissionCents: number;
  refs: string[];
};

export type BoardRange = "7" | "30" | "90" | "custom";
export type BoardPlatform = "all" | "instagram" | "facebook" | "tiktok" | "youtube" | "snapchat";
export type BoardPostFilter = "all" | "campaign" | "independent";

const CUSTOM_LENGTHS = [7, 14, 21, 45, 60, 90];

export function customLengths() {
  return CUSTOM_LENGTHS;
}

export function utcDay(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function shiftDay(day: string, offset: number) {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return utcDay(date);
}

export function daySpan(end: string, days: number) {
  const count = Math.max(1, Math.floor(days));
  const start = shiftDay(end, -(count - 1));
  const daysOut: string[] = [];
  for (let index = 0; index < count; index += 1) daysOut.push(shiftDay(start, index));
  return daysOut;
}

export function rangeLength(range: BoardRange, fromDays: number) {
  if (range === "custom") return CUSTOM_LENGTHS.includes(fromDays) ? fromDays : 14;
  return Number(range);
}

export function compactCount(value: number) {
  const amount = Math.max(0, Math.round(value));
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(1)}M`;
  if (amount >= 10_000) return `${(amount / 1_000).toFixed(1)}K`;
  return new Intl.NumberFormat("en-US").format(amount);
}

export function axisCount(value: number) {
  if (value > 0 && value < 1) return value.toFixed(1);
  return compactCount(value);
}

export function shortDay(day: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00.000Z`));
}

export function fullDay(day: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00.000Z`));
}

export function rangeLabel(start: string, end: string) {
  if (start === end) return fullDay(start);
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${sameYear ? shortDay(start) : fullDay(start)} – ${fullDay(end)}`;
}

export function friendlyRange(start: string, end: string, today: string) {
  const monthLast = new Date(Date.UTC(Number(start.slice(0, 4)), Number(start.slice(5, 7)), 0)).toISOString().slice(0, 10);
  if (start.endsWith("-01") && end === monthLast) {
    return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${start}T00:00:00.000Z`));
  }
  if (end === today) return start === today ? `Today, ${shortDay(today)}` : `${shortDay(start)} – today`;
  return rangeLabel(start, end);
}

export function axisTicks(points: readonly string[]) {
  return {
    start: points[0] ?? "",
    middle: points.length > 2 ? points[Math.floor(points.length / 2)] ?? "" : "",
    end: points.length > 1 ? points.at(-1) ?? "" : "",
  };
}

export type AppliedRange = "this" | "last" | "90" | "custom";

function monthPeriod(day: string, delta: number) {
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7));
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthBounds(period: string) {
  const year = Number(period.slice(0, 4));
  const month = Number(period.slice(5, 7));
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { start: `${period}-01`, end: `${period}-${String(last).padStart(2, "0")}` };
}

export function appliedBounds(today: string, range: AppliedRange, customFrom = "", customTo = "") {
  if (range === "last") return monthBounds(monthPeriod(today, -1));
  if (range === "90") return { start: shiftDay(today, -89), end: today };
  if (range === "custom") {
    const end = /^\d{4}-\d{2}-\d{2}$/.test(customTo) && customTo < today ? customTo : today;
    const requested = /^\d{4}-\d{2}-\d{2}$/.test(customFrom) && customFrom <= end ? customFrom : shiftDay(end, -29);
    const start = requested < shiftDay(end, -179) ? shiftDay(end, -179) : requested;
    return { start, end };
  }
  return { start: `${today.slice(0, 7)}-01`, end: today };
}

export function previousBounds(bounds: { start: string; end: string }, range: AppliedRange) {
  if (range === "this" || range === "last") return monthBounds(monthPeriod(bounds.start, -1));
  const length = inclusiveDays(bounds.start, bounds.end).length;
  const end = shiftDay(bounds.start, -1);
  return { start: shiftDay(end, -(length - 1)), end };
}

export function inclusiveDays(start: string, end: string) {
  const days: string[] = [];
  let cursor = start;
  while (cursor <= end && days.length < 400) {
    days.push(cursor);
    cursor = shiftDay(cursor, 1);
  }
  return days;
}

export function appliedVersus(range: AppliedRange) {
  if (range === "90") return "vs. previous 90 days";
  if (range === "custom") return "vs. the previous range";
  return "vs. last month";
}

function inDays(day: string, days: string[]) {
  return days.includes(day);
}

export function storedMetric(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  return Math.floor(value);
}

export function sumStored(values: readonly (number | null | undefined)[]): number | null {
  let total = 0;
  let seen = false;
  for (const value of values) {
    const stored = storedMetric(value);
    if (stored == null) continue;
    seen = true;
    total += stored;
  }
  return seen ? total : null;
}

export function metricFigure(value: number | null | undefined) {
  const stored = storedMetric(value);
  return stored == null ? "" : compactCount(stored);
}

export function postEngagement(post: Pick<StatsBoardPost, "likes" | "comments" | "shares" | "saves">) {
  return (storedMetric(post.likes) ?? 0) + (storedMetric(post.comments) ?? 0) + (storedMetric(post.shares) ?? 0) + (storedMetric(post.saves) ?? 0);
}

export function boardPlatform(format: string | null, postUrl: string | null): StatsBoardPost["platform"] {
  if (format === "tiktok") return "tiktok";
  if (format === "instagram_post" || format === "instagram_reel" || format === "instagram_story") return "instagram";
  if (format === "facebook_post" || format === "facebook_reel" || format === "facebook_video" || format === "facebook_story") return "facebook";
  if (format === "youtube_short" || format === "youtube_video" || format === "youtube_post") return "youtube";
  if (format === "snapchat_spotlight" || format === "snapchat_story") return "snapchat";
  const host = (() => {
    try {
      return new URL(postUrl ?? "").hostname.toLowerCase().replace(/^www\./, "");
    } catch {
      return "";
    }
  })();
  if (host.endsWith("tiktok.com")) return "tiktok";
  if (host.endsWith("instagram.com")) return "instagram";
  if (host.endsWith("facebook.com") || host === "fb.com" || host === "fb.watch") return "facebook";
  if (host.endsWith("youtube.com") || host === "youtu.be") return "youtube";
  if (host.endsWith("snapchat.com")) return "snapchat";
  return "other";
}

export function boardKind(format: string | null, fileCount: number, platform: StatsBoardPost["platform"]) {
  if (format === "youtube_post") return "Community post";
  if (format === "youtube_short") return "Short";
  if (format === "youtube_video" || format === "facebook_video" || format === "tiktok") return "Video";
  if (format === "facebook_reel" || format === "instagram_reel") return "Reel";
  if (format === "instagram_story" || format === "facebook_story" || format === "snapchat_story") return "Story";
  if (format === "snapchat_spotlight") return "Spotlight";
  if (fileCount > 1) return "Carousel";
  if (platform === "tiktok" || platform === "youtube") return "Video";
  return "Post";
}

export function postsIn(posts: StatsBoardPost[], days: string[], platform: BoardPlatform = "all") {
  return posts.filter((post) => inDays(post.postedOn, days) && (platform === "all" || post.platform === platform));
}

export function saleDaysIn(days: SaleDayCount[], selected: string[], commissioned?: boolean) {
  void commissioned;
  return days.filter((item) => inDays(item.day, selected));
}

export function salesTotals(days: SaleDayCount[]) {
  return { orders: days.reduce((sum, day) => sum + day.orders, 0), commissionCents: 0 };
}

export type SaleHistoryRow = {
  period: string;
  orders: number;
  commissionCents: number;
  refs: string[];
};

export function saleHistory(periods: SalePeriodRefs[], days: SaleDayCount[], selected: string[], commissioned?: boolean): SaleHistoryRow[] {
  void commissioned;
  const totals = new Map<string, number>();
  for (const day of saleDaysIn(days, selected)) {
    const period = day.day.slice(0, 7);
    totals.set(period, (totals.get(period) ?? 0) + day.orders);
  }
  return [...totals.entries()]
    .filter(([, orders]) => orders > 0)
    .map(([period, orders]) => {
      const matching = periods.filter((item) => item.period === period);
      const complete = matching.reduce((sum, item) => sum + item.orders, 0) === orders;
      return { period, orders, commissionCents: 0, refs: complete ? matching.flatMap((item) => item.refs) : [] };
    })
    .sort((left, right) => right.period.localeCompare(left.period));
}

export function salePeriodLabel(period: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(period);
  if (!match) return period;
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1)));
}

export function trafficIn(series: StatsBoardDay[], days: string[]) {
  const wanted = new Set(days);
  return series.reduce(
    (sum, day) => {
      if (!wanted.has(day.day)) return sum;
      return { clicks: sum.clicks + day.clicks, pageViews: sum.pageViews + day.pageViews };
    },
    { clicks: 0, pageViews: 0 },
  );
}

export function percentChange(current: number, previous: number) {
  if (previous === 0) return current === 0 ? 0 : 100;
  return ((current - previous) / previous) * 100;
}

export function deltaLabel(current: number, previous: number, points = false) {
  const change = points ? current - previous : percentChange(current, previous);
  const up = change >= 0;
  const amount = Math.abs(change).toFixed(1);
  return { text: `${up ? "▲" : "▼"} ${amount}${points ? " pts" : "%"}`, up };
}

export function chartMax(values: number[]) {
  const peak = Math.max(0, ...values);
  if (peak <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(peak));
  return Math.ceil(peak / power) * power;
}

export function linePath(values: number[], max: number, top: number, bottom: number) {
  if (values.length === 0) return "";
  const x = (index: number) => (values.length === 1 ? 500 : (index / (values.length - 1)) * 1000);
  const y = (value: number) => bottom - (value / max) * (bottom - top);
  return values.map((value, index) => `${index ? "L" : "M"}${x(index).toFixed(1)} ${y(value).toFixed(1)}`).join(" ");
}

export function barPath(values: number[], max: number) {
  if (values.length === 0 || max <= 0) return "";
  const width = Math.max(2, (1000 / values.length) * 0.6);
  return values
    .map((value, index) => {
      const x = ((index + 0.5) * 1000) / values.length - width / 2;
      const height = (value / max) * 200;
      return `M${x.toFixed(1)} 210 h${width.toFixed(1)} v-${height.toFixed(1)} h-${width.toFixed(1)} Z`;
    })
    .join(" ");
}

export function pageViewPath(values: number[], max: number) {
  if (values.length === 0 || max <= 0) return "";
  return values
    .map((value, index) => {
      const x = ((index + 0.5) * 1000) / values.length;
      const y = 210 - (value / max) * 200;
      return `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}

export function contentPosts(posts: StatsBoardPost[], days: string[], filter: BoardPostFilter) {
  return postsIn(posts, days).filter((post) => {
    if (filter === "campaign") return Boolean(post.campaign);
    if (filter === "independent") return !post.campaign;
    return true;
  });
}
