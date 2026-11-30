import { memo } from "@/lib/affiliate/memo";
import { loadUncommissionedPendingOrders, type UncommissionedPendingOrder } from "@/lib/affiliate/store";

export async function loadUnfinishedCheckoutCount() {
  return memo("unpaid-orders", () => loadUncommissionedPendingOrders()).then(
    (rows) => rows.size,
    () => null,
  );
}

export function checkoutMonthBounds(period: string) {
  const [year, month] = period.split("-").map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { start: `${period}-01`, end: `${period}-${String(last).padStart(2, "0")}` };
}

export function countCheckoutsIn(rows: Iterable<UncommissionedPendingOrder> | null, start: string, end: string, code?: string) {
  if (!rows) return null;
  let count = 0;
  for (const row of rows) {
    if (code && row.code !== code) continue;
    const day = row.createdAt.slice(0, 10);
    if (day >= start && day <= end) count += 1;
  }
  return count;
}

export function UnfinishedCheckoutsTile({ count, note, className = "" }: { count: number | null; note: string; className?: string }) {
  return (
    <section className={`flex min-w-0 flex-col gap-1 rounded-[20px] bg-white px-[18px] py-4 ${className}`}>
      <h3 className="text-sm text-[#4A3A37]">Checkouts not finished</h3>
      <p className="text-[28px] tabular-nums">{count == null ? "—" : count.toLocaleString("en-US")}</p>
      <p className="text-[13px] text-[#4A3A37]">{count == null ? "Unavailable right now" : note}</p>
    </section>
  );
}
