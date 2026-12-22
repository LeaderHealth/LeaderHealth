import { canonicalLabProductId, historicalLabProductIds, idsForLab, labs } from "@/lib/content/products";

const labProductIds = new Set([...labs.flatMap((lab) => idsForLab(lab)), ...historicalLabProductIds]);

export type OrderKind = "lab" | "treatment";

export type RecordedOrderLine = {
  productId: string;
  amountCents: number | null;
};

export type RecordedCommission = {
  orderKind: OrderKind;
  commissionCents: number;
  labAmountCents: number | null;
};

function isLabProductId(id: string) {
  const trimmed = id.trim();
  if (!trimmed) return false;
  return labProductIds.has(trimmed) || labProductIds.has(canonicalLabProductId(trimmed));
}

function knownIds(ids: readonly string[]) {
  return [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
}

function usableCents(value: number | null): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && Number.isSafeInteger(value);
}

export function orderKindFromProductIds(ids: readonly string[]): OrderKind {
  const known = knownIds(ids);
  if (known.length === 0) return "treatment";
  return known.every((id) => isLabProductId(id)) ? "lab" : "treatment";
}

function none(orderKind: OrderKind): RecordedCommission {
  return { orderKind, commissionCents: 0, labAmountCents: null };
}

function labLineAmount(lines: readonly RecordedOrderLine[], labIds: readonly string[], orderAmountCents: number | null) {
  if (orderAmountCents == null) return null;
  const covered = new Set<string>();
  let sum = 0;
  for (const line of lines) {
    const id = line.productId.trim();
    if (!id || !isLabProductId(id)) continue;
    if (!usableCents(line.amountCents)) return null;
    sum += line.amountCents;
    covered.add(id);
    covered.add(canonicalLabProductId(id));
  }
  const everyLab = labIds.every((id) => covered.has(id) || covered.has(canonicalLabProductId(id)));
  if (!everyLab || sum > orderAmountCents) return null;
  return sum;
}

export function commissionForRecordedOrder(input: {
  productIds: readonly string[];
  lines?: readonly RecordedOrderLine[];
  amountCents: number | null;
}): RecordedCommission {
  const lines = input.lines ?? [];
  const ids = knownIds([...input.productIds, ...lines.map((line) => line.productId)]);
  if (ids.length === 0) return none("treatment");

  const labIds = ids.filter((id) => isLabProductId(id));
  const otherIds = ids.filter((id) => !isLabProductId(id));
  if (labIds.length === 0) return none("treatment");

  const labAmountCents = otherIds.length === 0 ? input.amountCents : labLineAmount(lines, labIds, input.amountCents);
  if (otherIds.length > 0 && labAmountCents == null) return none("treatment");

  return { orderKind: "lab", commissionCents: 0, labAmountCents: null };
}
