import { formatCents } from "./format";

export type PayoutStatus = "pending" | "approved" | "paid";
export type PayoutRange = "30" | "90" | "all";

export type PayoutRecord = {
  id: string;
  code: string;
  period: string;
  status: "approved" | "paid";
  earnedCents: number;
  approvedAt: string | null;
  paidCents: number | null;
  paidAt: string | null;
  reference: string;
};

export type PayoutLine = {
  key: string;
  code: string;
  name: string;
  period: string;
  status: PayoutStatus;
  earnedCents: number;
  approvedAt: string | null;
  paidCents: number | null;
  paidAt: string | null;
  reference: string;
};

type EarnedOrder = {
  code: string;
  commissionCents: number;
  commissionRefundedCents?: number;
  dryRun: boolean;
  createdAt: string | null;
  orderKind?: "lab" | "treatment";
};

export class PayoutError extends Error {
  code: "empty" | "status" | "amount" | "date" | "missing" | "unavailable" | "report";

  constructor(code: PayoutError["code"], message: string) {
    super(message);
    this.name = "PayoutError";
    this.code = code;
  }
}

export function payoutPeriod(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function currentPayoutPeriod(now = new Date()) {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function previousPayoutPeriod(period: string) {
  const normalized = normalizePayoutPeriod(period);
  if (!normalized) return null;
  const year = Number(normalized.slice(0, 4));
  const month = Number(normalized.slice(5, 7));
  const date = new Date(Date.UTC(year, month - 2, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function normalizePayoutPeriod(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  return value;
}

export function formatPayoutMonth(period: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(period);
  if (!match) return period;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(date);
}

export function payoutPaidAmount(line: PayoutLine) {
  if (line.status === "approved") return formatCents(line.earnedCents);
  if (line.paidCents == null) return "—";
  return formatCents(line.paidCents);
}

export function payoutPaidOn(line: PayoutLine) {
  if (line.status !== "approved") return formatPayoutDate(line.paidAt);
  const date = formatPayoutDate(line.approvedAt);
  return date === "—" ? "Approved" : `Approved ${date}`;
}

export function payoutReferenceText(line: PayoutLine) {
  if (line.status === "approved") return "Added when marked paid";
  return line.reference || "—";
}

export function formatPayoutDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(date);
}

export function payoutAmountCents(value: unknown) {
  const raw = typeof value === "number" ? String(value) : typeof value === "string" ? value.trim().replace(/[$,]/g, "") : "";
  if (!raw) return null;
  const dollars = Number(raw);
  if (!Number.isFinite(dollars) || dollars < 0 || dollars > 100000) return null;
  return Math.round(dollars * 100);
}

export function payoutPaidAt(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date;
}

export function payoutReference(value: unknown) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 80);
}

export type PayoutChipStatus = "needs" | "approved" | "hold" | "paid" | "waiting";

export type PayoutChipRow = {
  status: PayoutChipStatus;
  cents: number;
};

export function payoutChipNote(rows: readonly PayoutChipRow[], options: { current: boolean }) {
  const actionable = rows.filter((row) => row.status === "needs" || row.status === "approved" || row.status === "hold").length;
  if (actionable > 0) return `${actionable} not paid yet`;
  const stillCounting = rows.some((row) => row.status === "waiting" && (options.current || row.cents > 0));
  if (stillCounting) return "Still counting";
  const payable = rows.filter((row) => row.cents > 0);
  if (payable.length > 0 && payable.every((row) => row.status === "paid")) return "All paid";
  if (!options.current && payable.length === 0) return rows.length === 0 ? "Nothing yet" : "Nothing to pay";
  if (rows.some((row) => row.status === "paid")) return "All paid";
  return "Nothing yet";
}

export function payoutMonths(orders: EarnedOrder[], payouts: PayoutRecord[], extraPeriods: readonly string[] = [], now = new Date()) {
  const months = new Set<string>([currentPayoutPeriod(now)]);
  for (const order of orders) {
    if (order.dryRun) continue;
    const period = payoutPeriod(order.createdAt);
    if (period) months.add(period);
  }
  for (const payout of payouts) months.add(payout.period);
  for (const period of extraPeriods) {
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) months.add(period);
  }
  return [...months].sort((left, right) => right.localeCompare(left));
}

export function paidOutInRange(payouts: PayoutRecord[], range: PayoutRange, now = Date.now()) {
  const cutoff = range === "all" ? null : now - (range === "30" ? 30 : 90) * 24 * 60 * 60 * 1000;
  return payouts.reduce((sum, payout) => {
    if (payout.status !== "paid" || payout.paidCents == null || !payout.paidAt) return sum;
    if (cutoff != null && new Date(payout.paidAt).getTime() < cutoff) return sum;
    return sum + payout.paidCents;
  }, 0);
}
