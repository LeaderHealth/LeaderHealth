export type RefundStatus = "none" | "partial" | "full";

export type RefundObservation = {
  key: string;
  amountCents: number;
  cumulative: boolean;
  full?: boolean;
};

export type RefundEvidence = {
  items: { key: string; amountCents: number }[];
  totalCents: number;
  full: boolean;
  reviewReason: string | null;
};

export type RecordedRefund = {
  key: string;
  refundedAmountCents: number;
  commissionCents: number;
  cumulative?: boolean;
};

export type PlannedRefund = {
  key: string;
  refundedAmountCents: number;
  commissionCents: number;
  full: boolean;
  cumulative: boolean;
};

function whole(value: number) {
  return Math.max(0, Math.round(value));
}

export function adjustedCommissionCents(originalCommissionCents: number, commissionRefundedCents: number) {
  return Math.max(0, whole(originalCommissionCents) - whole(commissionRefundedCents));
}

export function earnsLabCommission(order: { orderKind: string; commissionCents: number; commissionRefundedCents?: number }) {
  return order.orderKind === "lab" && adjustedCommissionCents(order.commissionCents, order.commissionRefundedCents ?? 0) > 0;
}

export function remainingSalesCents(amountCents: number | null, refundedAmountCents: number) {
  return Math.max(0, whole(amountCents ?? 0) - whole(refundedAmountCents));
}

export function commissionRefundTarget(input: {
  originalAmountCents: number | null;
  originalCommissionCents: number;
  refundedAmountCents: number;
  full: boolean;
  commissionPercent?: number | null;
}) {
  const commission = whole(input.originalCommissionCents);
  if (commission === 0) return 0;
  const refunded = whole(input.refundedAmountCents);
  if (input.full) return commission;
  if (input.originalAmountCents == null || input.originalAmountCents <= 0 || refunded <= 0) return 0;
  if (refunded >= input.originalAmountCents) return commission;
  const percent = input.commissionPercent;
  if (typeof percent === "number" && Number.isFinite(percent) && percent > 0) {
    const saleLeft = Math.max(0, whole(input.originalAmountCents) - refunded);
    const remaining = Math.min(commission, Math.round((saleLeft * percent) / 100));
    return commission - remaining;
  }
  return Math.min(commission, Math.round((commission * refunded) / input.originalAmountCents));
}

export function refundStatusOf(input: {
  originalAmountCents: number | null;
  originalCommissionCents: number;
  refundedAmountCents: number;
  commissionRefundedCents: number;
}): RefundStatus {
  const commission = whole(input.originalCommissionCents);
  const refundedCommission = whole(input.commissionRefundedCents);
  const refundedAmount = whole(input.refundedAmountCents);
  if (refundedCommission <= 0 && refundedAmount <= 0) return "none";
  if (refundedCommission >= commission && commission > 0) return "full";
  if (input.originalAmountCents != null && input.originalAmountCents > 0 && refundedAmount >= input.originalAmountCents) return "full";
  return "partial";
}

export function refundStatusLabel(status: RefundStatus) {
  if (status === "full") return "Full refund";
  if (status === "partial") return "Partial refund";
  return "";
}

function isCumulative(refund: RecordedRefund) {
  return refund.cumulative || refund.key.startsWith("cumulative:") || refund.key === "status:full";
}

// Stable IDs and a cumulative total describe overlapping evidence, not separate
// refunds. Remember the IDs even when they do not change the commission.
export function mergeRefundEvidence(
  previous: RefundEvidence | undefined,
  incoming: readonly RefundObservation[],
  originalAmountCents: number | null,
): RefundEvidence {
  const items = new Map(previous?.items.map((item) => [item.key, item.amountCents]));
  let reviewReason = previous?.reviewReason ?? null;
  let reported: number | null = null;
  let anonymous = 0;
  let full = previous?.full === true;
  for (const row of incoming) {
    const amount = whole(row.amountCents);
    if (row.full) full = true;
    if (row.cumulative) reported = Math.max(reported ?? 0, amount);
    else if (!row.key) anonymous = Math.max(anonymous, amount);
    else if (items.has(row.key) && items.get(row.key) !== amount) reviewReason = "conflicting-refund-id";
    else items.set(row.key, amount);
  }
  const identified = [...items.values()].reduce((sum, amount) => sum + amount, 0);
  const prior = previous?.totalCents ?? 0;
  if (anonymous && reported == null) reviewReason ??= "missing-refund-id";
  if (reported != null && reported >= Math.max(prior, anonymous, identified) && reviewReason === "missing-refund-id") {
    reviewReason = null;
  }
  if (reported != null && Math.max(prior, reported) < Math.max(identified, anonymous)) reviewReason = "conflicting-refund-total";
  if (originalAmountCents != null && identified > originalAmountCents) reviewReason = "refund-exceeds-sale";
  // Missing IDs establish a lower bound, never an additional item. Conflicting
  // evidence cannot increase a deduction beyond a confirmed total.
  const itemFloor = reviewReason && reviewReason !== "missing-refund-id" ? 0 : Math.max(anonymous, identified);
  let totalCents = Math.max(prior, reported ?? 0, itemFloor);
  if (originalAmountCents != null && originalAmountCents > 0 && totalCents >= originalAmountCents) full = true;
  if (full && originalAmountCents != null) totalCents = originalAmountCents;
  return { items: [...items].map(([key, amountCents]) => ({ key, amountCents })), totalCents, full, reviewReason };
}

export function recordedRefundEvidence(recorded: readonly RecordedRefund[], originalAmountCents: number | null) {
  return mergeRefundEvidence(undefined, recorded.map((row) => ({
    // Pre-recovery records sometimes used a positional refund-N identifier.
    key: /^refund-\d+$/.test(row.key) ? "" : row.key,
    amountCents: row.refundedAmountCents,
    cumulative: isCumulative(row),
    full: row.key === "status:full",
  })), originalAmountCents);
}

export function totalRefundedAmount(recorded: readonly RecordedRefund[]) {
  return recordedRefundEvidence(recorded, null).totalCents;
}

export function reconcileRefunds(input: {
  originalAmountCents: number | null;
  originalCommissionCents: number;
  deducted: number;
  previous?: RefundEvidence;
  incoming: readonly RefundObservation[];
  commissionPercent?: number | null;
}) {
  const evidence = mergeRefundEvidence(input.previous, input.incoming, input.originalAmountCents);
  const target = commissionRefundTarget({
    ...input, refundedAmountCents: evidence.totalCents, full: evidence.full,
  });
  return { evidence, delta: Math.max(0, target - input.deducted) };
}

export function planRefundAdjustments(input: {
  originalAmountCents: number | null;
  originalCommissionCents: number;
  recorded: readonly RecordedRefund[];
  incoming: readonly RefundObservation[];
  commissionPercent?: number | null;
}): PlannedRefund[] {
  const previous = recordedRefundEvidence(input.recorded, input.originalAmountCents);
  const deducted = input.recorded.reduce((sum, row) => sum + whole(row.commissionCents), 0);
  const { evidence, delta } = reconcileRefunds({ ...input, previous, deducted });
  if (!delta) return [];
  const added = evidence.items.slice(previous.items.length);
  const item = added.length === 1 && !input.recorded.some(isCumulative) && !input.incoming.some((row) => row.cumulative) ? added[0] : null;
  return [{
    key: item?.key ?? (evidence.full ? "status:full" : `cumulative:${evidence.totalCents}`),
    refundedAmountCents: item?.amountCents ?? evidence.totalCents,
    commissionCents: delta,
    full: evidence.full,
    cumulative: !item,
  }];
}

export function refundObservations(order: {
  amountCents: number | null;
  refundedAmountCents: number | null;
  refunds: readonly { id: string; amountCents: number }[];
  fullyRefunded: boolean;
}): RefundObservation[] {
  const observations: RefundObservation[] = order.refunds.map((refund) => ({
    key: refund.id,
    amountCents: refund.amountCents,
    cumulative: false,
  }));
  // The itemized list can lag the settlement status. A confirmed full refund
  // reverses the remaining credit even if every listed key was already applied.
  if (order.fullyRefunded) {
    const amount = order.amountCents ?? order.refundedAmountCents ?? 0;
    observations.push({ key: "status:full", amountCents: amount, cumulative: true, full: true });
  } else if (order.refundedAmountCents != null && order.refundedAmountCents > 0) {
    observations.push({ key: `cumulative:${order.refundedAmountCents}`, amountCents: order.refundedAmountCents, cumulative: true });
  }
  return observations;
}

export function adjustmentDocId(orderId: string, key: string) {
  const safe = (value: string) => value.replace(/[^A-Za-z0-9:_-]/g, "_").slice(0, 200);
  return `${safe(orderId)}__${safe(key)}`;
}
