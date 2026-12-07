export type TrafficEvent = {
  code: string;
  kind: "impression" | "click" | "page_view";
  payable: boolean;
  excluded?: boolean;
  createdAt: string;
};

export type TrafficAffiliate = { code: string; name: string };

export type TrafficKeep = { code: string; hour: string };

export type TrafficRowStatus = "clear" | "flagged";

const COLORS = ["#33130F", "#8F5A4A", "#D27660", "#6B5A57", "#B86F5C", "#4A3A37"];

export function findClickSpike(times: string[]) {
  const counts = new Map<string, number>();
  for (const time of times) {
    const hour = time.slice(0, 13);
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}$/.test(hour)) continue;
    counts.set(hour, (counts.get(hour) ?? 0) + 1);
  }
  let best: { hour: string; count: number } | null = null;
  for (const [hour, count] of counts) {
    if (!best || count > best.count) best = { hour, count };
  }
  if (!best || best.count < 10) return null;
  const rest: number[] = [];
  let skipped = false;
  for (const count of counts.values()) {
    if (!skipped && count === best.count) {
      skipped = true;
      continue;
    }
    rest.push(count);
  }
  if (rest.length === 0) return best.count >= 50 ? best : null;
  const sorted = rest.sort((left, right) => left - right);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return best.count >= median * 5 ? best : null;
}

type Span = { start: string; end: string };

function inSpan(createdAt: string, span: Span) {
  const day = createdAt.slice(0, 10);
  return day >= span.start && day <= span.end;
}

function counted(event: TrafficEvent, span: Span, kind: TrafficEvent["kind"]) {
  return event.kind === kind && event.payable && event.excluded !== true && inSpan(event.createdAt, span);
}

function monthSpan(period: string): Span {
  const [year, month] = period.split("-").map(Number);
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { start: `${period}-01`, end: `${period}-${String(length).padStart(2, "0")}` };
}

function spanDays(span: Span, today: string) {
  const last = span.end < today ? span.end : today;
  const days: string[] = [];
  for (let time = Date.parse(`${span.start}T00:00:00.000Z`); days.length === 0 || new Date(time).toISOString().slice(0, 10) <= last; time += 86_400_000) {
    days.push(new Date(time).toISOString().slice(0, 10));
  }
  return days;
}

function dayLabel(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function trafficReview(input: {
  period?: string;
  start?: string;
  end?: string;
  today: string;
  affiliates: TrafficAffiliate[];
  events: TrafficEvent[];
  keeps: TrafficKeep[];
}) {
  const span = input.period ? monthSpan(input.period) : { start: input.start ?? input.today, end: input.end ?? input.today };
  const affiliates = [...input.affiliates].sort((left, right) => left.name.localeCompare(right.name, "en"));
  const rows = affiliates.map((affiliate, index) => {
    const own = input.events.filter((event) => event.code === affiliate.code);
    const liveClicks = own.filter((event) => counted(event, span, "click"));
    const liveViews = own.filter((event) => counted(event, span, "page_view"));
    const excluded = own.filter((event) => event.kind === "click" && event.excluded === true && inSpan(event.createdAt, span)).length;
    const spike = input.period ? findClickSpike(liveClicks.map((event) => event.createdAt)) : null;
    const kept = spike != null && input.keeps.some((keep) => keep.code === affiliate.code && keep.hour === spike.hour);
    const flagged = spike != null && !kept;
    const status: TrafficRowStatus = flagged ? "flagged" : "clear";
    return {
      code: affiliate.code,
      name: affiliate.name,
      initials: affiliate.name
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((word) => word[0])
        .join("")
        .slice(0, 2)
        .toUpperCase() || "?",
      color: COLORS[index % COLORS.length],
      clicks: liveClicks.length,
      pageViews: liveViews.length,
      promoLink: 0,
      promoOrders: 0,
      excluded,
      status,
      spikeHour: spike?.hour ?? "",
      spikeCount: spike?.count ?? 0,
      spikeLabel: spike ? `${dayLabel(spike.hour.slice(0, 10))}, ${spike.count.toLocaleString("en-US")} clicks in 1 hour` : "",
    };
  });
  const days = spanDays(span, input.today).map((date) => {
    const parts = rows.map((row) => {
      const clicks = input.events.filter(
        (event) => event.code === row.code && counted(event, span, "click") && event.createdAt.slice(0, 10) === date,
      ).length;
      const excluded = input.events.filter(
        (event) => event.code === row.code && event.kind === "click" && event.excluded === true && event.createdAt.slice(0, 10) === date,
      ).length;
      return { code: row.code, clicks, excluded, flagged: row.status === "flagged" && row.spikeHour.slice(0, 10) === date };
    });
    return { date, label: dayLabel(date), parts };
  });
  return {
    rows,
    days,
    totals: {
      clicks: rows.reduce((sum, row) => sum + row.clicks, 0),
      pageViews: rows.reduce((sum, row) => sum + row.pageViews, 0),
      promoLink: 0,
      promoOrders: 0,
      excluded: rows.reduce((sum, row) => sum + row.excluded, 0),
    },
  };
}
