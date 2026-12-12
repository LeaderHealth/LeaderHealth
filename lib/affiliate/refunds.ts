export type RefundStatus = "none" | "partial" | "full";

export type RefundObservation = {
  key: string;
  amountCents: number;
  cumulative: boolean;
  full?: boolean;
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

function appliedRefundedAmount(recorded: readonly RecordedRefund[]) {
  const discrete = recorded.filter((refund) => !isCumulative(refund));
  const cumulative = recorded.filter(isCumulative);
  const discreteSum = discrete.reduce((sum, refund) => sum + whole(refund.refundedAmountCents), 0);
  const cumulativeMax = cumulative.reduce((max, refund) => Math.max(max, whole(refund.refundedAmountCents)), 0);
  return Math.max(discreteSum, cumulativeMax);
}

export function planRefundAdjustments(input: {
  originalAmountCents: number | null;
  originalCommissionCents: number;
  recorded: readonly RecordedRefund[];
  incoming: readonly RefundObservation[];
  commissionPercent?: number | null;
}): PlannedRefund[] {
  const seen = new Set(input.recorded.map((refund) => refund.key));
  let deducted = input.recorded.reduce((sum, refund) => sum + whole(refund.commissionCents), 0);
  let refunded = appliedRefundedAmount(input.recorded);
  const discrete = input.incoming.filter((refund) => !refund.cumulative);
  let incoming = discrete.length > 0 ? discrete : input.incoming.filter((refund) => refund.cumulative);
  if (discrete.length && input.recorded.some(isCumulative)) {
    // Later itemization can describe the very same refund as an earlier total.
    // Compare unique item totals to that floor instead of adding them to it.
    const parts = new Map(input.recorded.filter((row) => !isCumulative(row)).map((row) => [row.key, row.refundedAmountCents]));
    for (const row of discrete) if (!parts.has(row.key)) parts.set(row.key, row.amountCents);
    const amountCents = [...parts.values()].reduce((sum, amount) => sum + whole(amount), 0);
    incoming = [{ key: `cumulative:${amountCents}`, amountCents, cumulative: true }];
  }
  const ordered = [...incoming].sort((left, right) => left.amountCents - right.amountCents || left.key.localeCompare(right.key));
  const plans: PlannedRefund[] = [];

  for (const refund of ordered) {
    if (!refund.key || seen.has(refund.key)) continue;
    seen.add(refund.key);
    const amount = whole(refund.amountCents);
    const nextRefunded = refund.cumulative ? Math.max(refunded, amount) : refunded + amount;
    if (nextRefunded < refunded) continue;
    const completesOrder =
      refund.full === true || (input.originalAmountCents != null && input.originalAmountCents > 0 && nextRefunded >= input.originalAmountCents);
    const target = commissionRefundTarget({
      originalAmountCents: input.originalAmountCents,
      originalCommissionCents: input.originalCommissionCents,
      refundedAmountCents: nextRefunded,
      full: completesOrder,
      commissionPercent: input.commissionPercent,
    });
    const delta = target - deducted;
    refunded = nextRefunded;
    if (delta <= 0) continue;
    deducted += delta;
    plans.push({
      key: refund.key,
      refundedAmountCents: refund.cumulative ? nextRefunded : amount,
      commissionCents: delta,
      full: target >= whole(input.originalCommissionCents) && whole(input.originalCommissionCents) > 0,
      cumulative: refund.cumulative,
    });
  }

  return plans;
}

export function refundObservations(order: {
  amountCents: number | null;
  refundedAmountCents: number | null;
  refunds: readonly { id: string; amountCents: number }[];
  fullyRefunded: boolean;
}): RefundObservation[] {
  // The itemized list can lag the settlement status. A confirmed full refund
  // reverses the remaining credit even if every listed key was already applied.
  if (order.fullyRefunded) {
    const amount = order.amountCents ?? order.refundedAmountCents ?? 0;
    return [{ key: "status:full", amountCents: amount, cumulative: true, full: true }];
  }
  const listed = order.refunds.reduce((sum, row) => sum + row.amountCents, 0);
  if (order.refundedAmountCents != null && order.refundedAmountCents > listed) {
    return [{ key: `cumulative:${order.refundedAmountCents}`, amountCents: order.refundedAmountCents, cumulative: true }];
  }
  return order.refunds.map((refund) => ({
    key: refund.id,
    amountCents: refund.amountCents,
    cumulative: false,
  }));
}

export function adjustmentDocId(orderId: string, key: string) {
  const safe = (value: string) => value.replace(/[^A-Za-z0-9:_-]/g, "_").slice(0, 200);
  return `${safe(orderId)}__${safe(key)}`;
}

export function totalRefundedAmount(recorded: readonly RecordedRefund[]) {
  return appliedRefundedAmount(recorded);
}
