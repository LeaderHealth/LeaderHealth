import type { DocumentData, Timestamp } from "firebase-admin/firestore";
import { normalizeAffiliateCode } from "./code";
import { affiliateFirebaseConfigured, affiliateFirestore } from "./firebase";
import { payoutAmountCents, payoutPaidAt, payoutReference } from "./payouts";

export type AdRightsRequestStatus = "requested" | "accepted" | "declined" | "withdrawn";
export type AdRightsPayoutStatus = "review" | "approved" | "paid";

export type AdRights = {
  id: string;
  postId: string;
  code: string;
  amountCents: number;
  days: number;
  note: string;
  requestStatus: AdRightsRequestStatus;
  payoutStatus: AdRightsPayoutStatus | null;
  requestedAt: string | null;
  acceptedAt: string | null;
  approvedAt: string | null;
  paidAt: string | null;
  paidCents: number | null;
  reference: string;
};

export class AdRightsError extends Error {
  code: "invalid" | "missing" | "unavailable" | "status" | "open" | "unpublished" | "amount" | "date";

  constructor(code: AdRightsError["code"]) {
    super(code);
    this.name = "AdRightsError";
    this.code = code;
  }
}

const REQUEST_STATUSES: AdRightsRequestStatus[] = ["requested", "accepted", "declined", "withdrawn"];
const PAYOUT_STATUSES: AdRightsPayoutStatus[] = ["review", "approved", "paid"];
const ID = /^[A-Za-z0-9]{8,40}$/;
const COLLECTION = "adRights";

export function rightsDays(value: unknown) {
  const text = typeof value === "number" ? String(value) : typeof value === "string" ? value.trim() : "";
  if (!/^\d+$/.test(text)) return null;
  const days = Number(text);
  if (days < 1 || days > 365) return null;
  return days;
}

export function rightsFeeCents(value: unknown) {
  const cents = payoutAmountCents(value);
  if (cents == null || cents <= 0) return null;
  return cents;
}

export function rightsNote(value: unknown) {
  if (value == null || value === "") return "";
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f]/g, " ").replace(/[ \t]+/g, " ").trim();
  if (text.length > 200) return null;
  return text;
}

export function rightsDuration(days: number) {
  return days === 1 ? "1 day" : `${days} days`;
}

export function adRightsOpen(row: Pick<AdRights, "requestStatus" | "payoutStatus">) {
  if (row.requestStatus === "requested") return true;
  return row.requestStatus === "accepted" && row.payoutStatus !== "paid";
}

export function canRequestAdRights(rows: Pick<AdRights, "requestStatus" | "payoutStatus">[]) {
  return !rows.some(adRightsOpen);
}

export function acceptAdRightsState(row: AdRights, acceptedAt: string): AdRights | null {
  if (row.requestStatus !== "requested") return null;
  return { ...row, requestStatus: "accepted", payoutStatus: "review", acceptedAt };
}

export function declineAdRightsState(row: AdRights): AdRights | null {
  if (row.requestStatus !== "requested") return null;
  return { ...row, requestStatus: "declined", payoutStatus: null };
}

export function withdrawAdRightsState(row: AdRights): AdRights | null {
  if (row.requestStatus !== "requested") return null;
  return { ...row, requestStatus: "withdrawn", payoutStatus: null };
}

export function approveAdRightsState(row: AdRights, approvedAt: string): AdRights | null {
  if (row.requestStatus !== "accepted" || row.payoutStatus !== "review") return null;
  return { ...row, payoutStatus: "approved", approvedAt };
}

export function payAdRightsState(row: AdRights, paid: { paidCents: number; paidAt: string; reference: string }): AdRights | null {
  if (row.requestStatus !== "accepted" || row.payoutStatus !== "approved") return null;
  return { ...row, payoutStatus: "paid", paidCents: paid.paidCents, paidAt: paid.paidAt, reference: paid.reference };
}

export function adRightsPayable(row: Pick<AdRights, "requestStatus" | "payoutStatus">) {
  return row.requestStatus === "accepted" && row.payoutStatus != null;
}

export function adRightsAmount(row: Pick<AdRights, "amountCents" | "payoutStatus" | "paidCents">) {
  if (row.payoutStatus === "paid") return row.paidCents ?? row.amountCents;
  return row.amountCents;
}

export function currentAdRights(rows: AdRights[], postId: string) {
  const mine = rows.filter((row) => row.postId === postId);
  return mine.find(adRightsOpen) ?? mine[0] ?? null;
}

function asDate(value: unknown) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  if (value && typeof value === "object" && "toDate" in value && typeof (value as Timestamp).toDate === "function") {
    const date = (value as Timestamp).toDate();
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  return null;
}

function requestStatus(value: unknown): AdRightsRequestStatus | null {
  return REQUEST_STATUSES.find((status) => status === value) ?? null;
}

function payoutStatus(value: unknown): AdRightsPayoutStatus | null {
  return PAYOUT_STATUSES.find((status) => status === value) ?? null;
}

function centsOf(value: unknown, allowZero = false) {
  const floor = allowZero ? 0 : 1;
  return typeof value === "number" && Number.isInteger(value) && value >= floor && value <= 10_000_000 ? value : null;
}

export function adRightsFrom(id: string, data: DocumentData | undefined): AdRights | null {
  if (!data || !ID.test(id)) return null;
  const postId = typeof data.postId === "string" ? data.postId : "";
  const code = normalizeAffiliateCode(data.code);
  const amountCents = centsOf(data.amountCents);
  const days = rightsDays(data.days);
  const status = requestStatus(data.requestStatus);
  if (!ID.test(postId) || !code || amountCents == null || days == null || !status) return null;
  const paidCents = data.paidCents == null ? null : centsOf(data.paidCents, true);
  return {
    id,
    postId,
    code,
    amountCents,
    days,
    note: typeof data.note === "string" ? data.note.slice(0, 200) : "",
    requestStatus: status,
    payoutStatus: payoutStatus(data.payoutStatus),
    requestedAt: asDate(data.requestedAt),
    acceptedAt: asDate(data.acceptedAt),
    approvedAt: asDate(data.approvedAt),
    paidAt: asDate(data.paidAt),
    paidCents: status === "accepted" ? paidCents : null,
    reference: typeof data.reference === "string" ? data.reference.slice(0, 80) : "",
  };
}

function requireDb() {
  if (!affiliateFirebaseConfigured()) throw new AdRightsError("unavailable");
  return affiliateFirestore();
}

export async function loadAdRights(code?: string) {
  if (!affiliateFirebaseConfigured()) return [];
  const db = affiliateFirestore();
  const normalized = code ? normalizeAffiliateCode(code) : null;
  if (code && !normalized) return [];
  const query = normalized ? db.collection(COLLECTION).where("code", "==", normalized) : db.collection(COLLECTION);
  const snap = await query.get();
  return snap.docs
    .map((doc) => adRightsFrom(doc.id, doc.data()))
    .filter((row): row is AdRights => row != null)
    .sort((left, right) => (right.requestedAt ?? "").localeCompare(left.requestedAt ?? ""));
}

export async function requestAdRights(input: { postId: unknown; amount: unknown; days: unknown; note: unknown }) {
  const postId = typeof input.postId === "string" ? input.postId.trim() : "";
  if (!ID.test(postId)) throw new AdRightsError("missing");
  const amountCents = rightsFeeCents(input.amount);
  const days = rightsDays(input.days);
  const note = rightsNote(input.note);
  if (amountCents == null || days == null || note == null) throw new AdRightsError("invalid");
  const db = requireDb();
  const postRef = db.collection("contentSubmissions").doc(postId);
  const rightsRef = db.collection(COLLECTION).doc();
  return db.runTransaction(async (tx) => {
    const postSnap = await tx.get(postRef);
    const data = postSnap.data();
    const code = normalizeAffiliateCode(data?.code);
    if (!postSnap.exists || !code) throw new AdRightsError("missing");
    if (data?.publicationStatus !== "tracking_active") throw new AdRightsError("unpublished");
    const existing = await tx.get(db.collection(COLLECTION).where("postId", "==", postId));
    const rows = existing.docs.map((doc) => adRightsFrom(doc.id, doc.data())).filter((row): row is AdRights => row != null);
    if (!canRequestAdRights(rows)) throw new AdRightsError("open");
    tx.set(rightsRef, {
      postId,
      code,
      amountCents,
      days,
      note,
      requestStatus: "requested",
      payoutStatus: null,
      requestedAt: new Date(),
      acceptedAt: null,
      approvedAt: null,
      paidAt: null,
      paidCents: null,
      reference: "",
    });
    return { id: rightsRef.id, code, amountCents, days };
  });
}

async function updateOwned(id: string, code: string, next: (row: AdRights) => AdRights | null, fields: (row: AdRights) => Record<string, unknown>) {
  const normalized = normalizeAffiliateCode(code);
  if (!normalized || !ID.test(id)) throw new AdRightsError("missing");
  const db = requireDb();
  const ref = db.collection(COLLECTION).doc(id);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const row = adRightsFrom(snap.id, snap.data());
    if (!row || row.code !== normalized) throw new AdRightsError("missing");
    if (!next(row)) throw new AdRightsError("status");
    tx.update(ref, fields(row));
  });
}

export async function acceptAdRights(id: string, code: string) {
  await updateOwned(id, code, (row) => acceptAdRightsState(row, new Date().toISOString()), () => ({
    requestStatus: "accepted",
    payoutStatus: "review",
    acceptedAt: new Date(),
  }));
}

export async function declineAdRights(id: string, code: string) {
  await updateOwned(id, code, (row) => declineAdRightsState(row), () => ({
    requestStatus: "declined",
    payoutStatus: null,
  }));
}

export async function withdrawAdRights(id: string) {
  if (!ID.test(id)) throw new AdRightsError("missing");
  const db = requireDb();
  const ref = db.collection(COLLECTION).doc(id);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const row = adRightsFrom(snap.id, snap.data());
    if (!row) throw new AdRightsError("missing");
    if (!withdrawAdRightsState(row)) throw new AdRightsError("status");
    tx.update(ref, { requestStatus: "withdrawn", payoutStatus: null });
    return { code: row.code };
  });
}

export async function approveAdRights(id: string) {
  if (!ID.test(id)) throw new AdRightsError("missing");
  const db = requireDb();
  const ref = db.collection(COLLECTION).doc(id);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const row = adRightsFrom(snap.id, snap.data());
    if (!row) throw new AdRightsError("missing");
    if (!approveAdRightsState(row, new Date().toISOString())) throw new AdRightsError("status");
    tx.update(ref, { payoutStatus: "approved", approvedAt: new Date() });
    return { code: row.code, amountCents: row.amountCents };
  });
}

export async function markAdRightsPaid(input: { id: string; amount: unknown; paidOn: unknown; reference: unknown }) {
  if (!ID.test(input.id)) throw new AdRightsError("missing");
  const paidCents = payoutAmountCents(input.amount);
  if (paidCents == null) throw new AdRightsError("amount");
  const paidAt = payoutPaidAt(input.paidOn);
  if (!paidAt) throw new AdRightsError("date");
  const reference = payoutReference(input.reference);
  const db = requireDb();
  const ref = db.collection(COLLECTION).doc(input.id);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const row = adRightsFrom(snap.id, snap.data());
    if (!row) throw new AdRightsError("missing");
    if (!payAdRightsState(row, { paidCents, paidAt: paidAt.toISOString(), reference })) throw new AdRightsError("status");
    tx.update(ref, { payoutStatus: "paid", paidCents, paidAt, reference });
    return { code: row.code, paidCents, reference };
  });
}
