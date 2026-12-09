import type { DocumentData, Timestamp } from "firebase-admin/firestore";
import { equivalentCampaignMix } from "./campaign-mix";
import { campaignEditError, campaignSubstantiveChange, type CampaignEditStatus, type CampaignTerms } from "./campaign-edit";
import { CAMPAIGN_CONTENT_TYPES, CAMPAIGN_PLATFORMS, CampaignRecordError, campaignRecordDetails, parseCampaignMix, type CampaignAffiliatePay, type CampaignBrief, type CampaignResponse, type MarketingCampaignRecord } from "./campaign-record";
import { normalizeAffiliateCode } from "./code";
import { affiliateFirebaseConfigured, affiliateFirestore } from "./firebase";
import { publishDateValue } from "./format";
import {
  campaignDirectoryName,
  marketingCostNote,
  roiCostCents,
  roiFigures,
  type CampaignWindow,
  roiSpentOn,
  type CampaignRankOrder,
  type RoiCost,
  type RoiOrder,
  type RoiPostPay,
  type RoiRange,
  type RoiReport,
} from "./roi";
export class RoiStoreError extends Error {
  code: "campaign" | "choose" | "amount" | "date" | "future" | "note" | "missing" | "when" | "status" | "draft" | "unavailable";

  constructor(code: RoiStoreError["code"], message: string) {
    super(message);
    this.name = "RoiStoreError";
    this.code = code;
  }
}

function asNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function asTimestamp(value: unknown) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  if (value && typeof value === "object" && "toDate" in value && typeof value.toDate === "function") {
    const date = (value as Timestamp).toDate();
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  return null;
}

function orderFrom(data: DocumentData): RoiOrder {
  return {
    promoCode: typeof data.promoCode === "string" ? data.promoCode : "",
    amountCents: typeof data.amountCents === "number" ? data.amountCents : null,
    refundedAmountCents: asNumber(data.refundedAmountCents),
    commissionCents: asNumber(data.commissionCents),
    commissionRefundedCents: asNumber(data.commissionRefundedCents),
    dryRun: data.dryRun === true,
    createdAt: asTimestamp(data.createdAt),
  };
}

function costFrom(data: DocumentData, id?: string): RoiCost {
  return {
    id,
    campaign: typeof data.campaign === "string" ? data.campaign : "",
    costCents: asNumber(data.costCents),
    spentOn: typeof data.spentOn === "string" ? data.spentOn : null,
    note: typeof data.note === "string" ? data.note : "",
    recordedBy: typeof data.recordedBy === "string" ? data.recordedBy : "",
  };
}

function requireRoiDb() {
  if (!affiliateFirebaseConfigured()) {
    throw new RoiStoreError("unavailable", "Firestore is not configured.");
  }
  return affiliateFirestore();
}

function storedText(value: unknown) {
  return typeof value === "string" ? value.trim().slice(0, 500) : "";
}

function storedCodes(value: unknown) {
  if (!Array.isArray(value)) return [];
  const codes: string[] = [];
  for (const item of value) {
    const code = normalizeAffiliateCode(item);
    if (code && !codes.includes(code)) codes.push(code);
  }
  return codes;
}

function storedChoice(value: unknown, allowed: readonly string[]) {
  if (!Array.isArray(value)) return [];
  const items: string[] = [];
  for (const item of value) {
    if (typeof item === "string" && allowed.includes(item) && !items.includes(item)) items.push(item);
  }
  return items;
}

function storedCount(value: unknown) {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100 ? value : 0;
}

function storedCents(value: unknown) {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0;
}

function storedPay(value: unknown): CampaignAffiliatePay[] {
  if (!Array.isArray(value)) return [];
  const rows: CampaignAffiliatePay[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const code = normalizeAffiliateCode((item as { code?: unknown }).code);
    const amountCents = storedCents((item as { amountCents?: unknown }).amountCents);
    if (!code || amountCents <= 0 || rows.some((row) => row.code === code)) continue;
    rows.push({ code, amountCents });
  }
  return rows;
}

function recordFrom(data: DocumentData | undefined): MarketingCampaignRecord | null {
  const name = campaignDirectoryName(data?.name);
  if (!name) return null;
  return {
    name,
    description: storedText(data?.description),
    startsOn: publishDateValue(data?.startsOn) ?? "",
    endsOn: publishDateValue(data?.endsOn) ?? "",
    goals: storedText(data?.goals),
    assignedCodes: storedCodes(data?.assignedCodes),
    status: data?.status === "draft" ? "draft" : "sent",
    platforms: storedChoice(data?.platforms, CAMPAIGN_PLATFORMS),
    contentTypes: storedChoice(data?.contentTypes, CAMPAIGN_CONTENT_TYPES),
    postsRequired: storedCount(data?.postsRequired),
    postMix: parseCampaignMix(data?.postMix),
    guidelines: storedText(data?.guidelines),
    disclosure: storedText(data?.disclosure),
    linkInstructions: storedText(data?.linkInstructions),
    baseMode: "campaign",
    baseAmountCents: storedCents(data?.baseAmountCents),
    performancePay: data?.performancePay === true,
    affiliatePay: storedPay(data?.affiliatePay),
    responses: storedResponses(data?.responses),
  };
}

function storedResponses(value: unknown): CampaignResponse[] {
  if (!Array.isArray(value)) return [];
  const rows: CampaignResponse[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const code = normalizeAffiliateCode((item as { code?: unknown }).code);
    const status = (item as { status?: unknown }).status;
    if (!code || (status !== "accepted" && status !== "declined") || rows.some((row) => row.code === code)) continue;
    rows.push({ code, status });
  }
  return rows;
}

export async function loadMarketingCampaignRecords() {
  const snap = await requireRoiDb().collection("marketingCampaigns").get();
  const records = new Map<string, MarketingCampaignRecord>();
  for (const doc of snap.docs) {
    const record = recordFrom(doc.data());
    if (record) records.set(record.name.toLowerCase(), record);
  }
  return [...records.values()].sort((left, right) => left.name.localeCompare(right.name));
}

export async function loadMarketingCampaigns() {
  const records = await loadMarketingCampaignRecords();
  return records.filter((record) => record.status !== "draft").map((record) => record.name);
}

export type CampaignEditContext = {
  previousName: string;
  listStatus: CampaignEditStatus;
  finishedCodes: readonly string[];
};

export type CampaignSaveResult = {
  notice: "created" | "updated" | "exists";
  renamedFrom: string;
  reviewCodes: string[];
  before: CampaignTerms | null;
  after: CampaignTerms | null;
};

function comparableCampaign<T extends { platforms: string[]; contentTypes: string[]; postsRequired: number; postMix: ReturnType<typeof equivalentCampaignMix> }>(source: T): T {
  const postMix = equivalentCampaignMix(source);
  if (!postMix.length) return { ...source, postMix };
  return {
    ...source,
    postMix,
    platforms: CAMPAIGN_PLATFORMS.filter((platform) => postMix.some((item) => item.platform === platform)),
    contentTypes: CAMPAIGN_CONTENT_TYPES.filter((type) => postMix.some((item) => item.type === type)),
    postsRequired: postMix.reduce((sum, item) => sum + item.count, 0),
  };
}

function campaignTerms(
  name: string,
  source: {
    description: string;
    goals: string;
    startsOn: string;
    endsOn: string;
    platforms: string[];
    contentTypes: string[];
    postsRequired: number;
    postMix: CampaignTerms["postMix"];
    guidelines: string;
    disclosure: string;
    linkInstructions: string;
    baseAmountCents: number;
    performancePay: boolean;
    assignedCodes: string[];
    affiliatePay: CampaignAffiliatePay[];
  },
): CampaignTerms {
  const payByCode: Record<string, number> = {};
  for (const code of source.assignedCodes) {
    payByCode[code] = source.affiliatePay.find((row) => row.code === code)?.amountCents ?? source.baseAmountCents;
  }
  return {
    name,
    description: source.description,
    goals: source.goals,
    startsOn: source.startsOn,
    endsOn: source.endsOn,
    platforms: source.platforms,
    contentTypes: source.contentTypes,
    postsRequired: source.postsRequired,
    postMix: source.postMix,
    guidelines: source.guidelines,
    disclosure: source.disclosure,
    linkInstructions: source.linkInstructions,
    baseAmountCents: source.baseAmountCents,
    performancePay: source.performancePay,
    assignedCodes: source.assignedCodes,
    payByCode,
  };
}

const EMPTY_SAVE: CampaignSaveResult = { notice: "created", renamedFrom: "", reviewCodes: [], before: null, after: null };

export async function saveCampaignBrief(name: string, brief: CampaignBrief, edit?: CampaignEditContext): Promise<CampaignSaveResult> {
  const db = requireRoiDb();
  const ref = db.collection("marketingCampaigns").doc(name.toLowerCase());
  if (!edit) {
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const existing = snap.exists ? recordFrom(snap.data()) : null;
      if (existing && existing.status !== "draft") return { ...EMPTY_SAVE, notice: "exists" as const };
      tx.set(ref, { name, createdAt: existing ? snap.data()?.createdAt ?? new Date() : new Date(), ...brief }, { merge: true });
      const after = campaignTerms(name, brief);
      return { ...EMPTY_SAVE, notice: existing ? ("updated" as const) : ("created" as const), after };
    });
  }
  const previousName = campaignDirectoryName(edit.previousName);
  if (!previousName) throw new RoiStoreError("campaign", "Enter a campaign name.");
  const previousRef = db.collection("marketingCampaigns").doc(previousName.toLowerCase());
  return db.runTransaction(async (tx) => {
    const previousSnap = await tx.get(previousRef);
    const existing = previousSnap.exists ? recordFrom(previousSnap.data()) : null;
    if (!existing) throw new RoiStoreError("draft", "That draft was already removed.");
    if (existing.status === "draft" && edit.listStatus !== "draft") throw new RoiStoreError("status", "That campaign is already on the list.");
    if (existing.status !== "draft" && brief.status === "draft") throw new RoiStoreError("status", "A sent campaign stays sent.");
    if (existing.status !== "draft" && edit.listStatus === "draft") throw new RoiStoreError("status", "That campaign is already on the list.");
    const nextSnap = previousRef.id === ref.id ? previousSnap : await tx.get(ref);
    const occupant = nextSnap.exists ? recordFrom(nextSnap.data()) : null;
    if (occupant && previousRef.id !== ref.id) return { ...EMPTY_SAVE, notice: "exists" as const };
    const before = campaignTerms(existing.name, comparableCampaign(existing));
    const after = campaignTerms(name, comparableCampaign(brief));
    if (existing.status !== "draft") {
      const listStatus: CampaignEditStatus = edit.listStatus === "active" || edit.listStatus === "completed" ? edit.listStatus : "sent";
      const problem = campaignEditError(listStatus, before, after, edit.finishedCodes);
      if (problem) throw new RoiStoreError("status", problem);
    }
    const review = existing.status !== "draft" && edit.listStatus === "sent" && campaignSubstantiveChange(before, after);
    const responses = review ? existing.responses.filter((row) => row.status === "accepted") : existing.responses;
    const reviewCodes = review ? existing.assignedCodes.filter((code) => existing.responses.find((row) => row.code === code)?.status !== "accepted") : [];
    tx.set(ref, { name, createdAt: previousSnap.data()?.createdAt ?? new Date(), ...brief, responses }, { merge: previousRef.id === ref.id });
    if (previousRef.id !== ref.id) tx.delete(previousRef);
    return { notice: "updated" as const, renamedFrom: existing.name === name ? "" : existing.name, reviewCodes, before, after };
  });
}

export async function copyCampaignAsDraft(name: unknown) {
  const title = campaignDirectoryName(name);
  if (!title) throw new RoiStoreError("campaign", "Enter a campaign name.");
  const records = await loadMarketingCampaignRecords();
  const source = records.find((record) => record.name.toLowerCase() === title.toLowerCase());
  if (!source || source.status !== "sent") throw new RoiStoreError("status", "Only a finished campaign can be copied.");
  let copy = `${source.name} copy`.slice(0, 60).trim();
  let count = 2;
  while (records.some((record) => record.name.toLowerCase() === copy.toLowerCase())) {
    copy = `${source.name} copy ${count}`.slice(0, 60).trim();
    count += 1;
    if (count > 20) throw new RoiStoreError("campaign", "Choose a different name for the copy.");
  }
  await saveCampaignBrief(copy, {
    description: source.description,
    startsOn: source.startsOn,
    endsOn: source.endsOn,
    goals: source.goals,
    assignedCodes: source.assignedCodes,
    status: "draft",
    platforms: source.platforms,
    contentTypes: source.contentTypes,
    postsRequired: source.postsRequired,
    postMix: source.postMix,
    guidelines: source.guidelines,
    disclosure: source.disclosure,
    linkInstructions: source.linkInstructions,
    baseMode: "campaign",
    baseAmountCents: source.baseAmountCents,
    performancePay: source.performancePay,
    affiliatePay: source.affiliatePay,
  });
  return copy;
}

export async function deleteCampaignDraft(name: unknown) {
  const title = campaignDirectoryName(name);
  if (!title) throw new RoiStoreError("campaign", "Enter a campaign name.");
  const db = requireRoiDb();
  const ref = db.collection("marketingCampaigns").doc(title.toLowerCase());
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const record = snap.exists ? recordFrom(snap.data()) : null;
    if (!record) throw new RoiStoreError("draft", "That draft was already removed.");
    if (record.status !== "draft") throw new RoiStoreError("status", "Only a draft can be deleted.");
    tx.delete(ref);
  });
}

export async function respondToCampaign(input: { name: unknown; code: string; decision: "accept" | "decline" }) {
  const name = campaignDirectoryName(input.name);
  const code = normalizeAffiliateCode(input.code);
  if (!name || !code) throw new RoiStoreError("choose", "That campaign is not assigned to you.");
  const db = requireRoiDb();
  const ref = db.collection("marketingCampaigns").doc(name.toLowerCase());
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const record = snap.exists ? recordFrom(snap.data()) : null;
    if (!record || record.status === "draft" || !record.assignedCodes.includes(code)) throw new RoiStoreError("choose", "That campaign is not assigned to you.");
    const current = record.responses.find((row) => row.code === code)?.status ?? null;
    if (current === "declined") return "declined" as const;
    if (current === "accepted" && input.decision === "decline") throw new RoiStoreError("choose", "You already accepted this campaign.");
    if (current === "accepted") return "accepted" as const;
    const responses = record.responses.filter((row) => row.code !== code);
    responses.push({ code, status: input.decision === "decline" ? "declined" : "accepted" });
    tx.set(ref, { responses }, { merge: true });
    return input.decision === "decline" ? ("declined" as const) : ("accepted" as const);
  });
}

export async function saveMarketingCampaign(input: {
  name: unknown;
  description?: unknown;
  startsOn?: unknown;
  endsOn?: unknown;
  goals?: unknown;
  assignedCodes?: unknown;
}) {
  const name = campaignDirectoryName(input.name);
  if (!name) throw new RoiStoreError("campaign", "Enter a campaign name.");
  const details =
    input.description !== undefined ||
    input.startsOn !== undefined ||
    input.endsOn !== undefined ||
    input.goals !== undefined ||
    input.assignedCodes !== undefined;
  let fields: ReturnType<typeof campaignRecordDetails> | null = null;
  if (details) {
    try {
      fields = campaignRecordDetails({
        description: input.description ?? "",
        startsOn: input.startsOn ?? "",
        endsOn: input.endsOn ?? "",
        goals: input.goals ?? "",
        assignedCodes: input.assignedCodes ?? [],
      });
    } catch (error) {
      if (error instanceof CampaignRecordError) throw new RoiStoreError("when", "Enter campaign dates as YYYY-MM-DD, with the end on or after the start.");
      throw error;
    }
  }
  const db = requireRoiDb();
  const ref = db.collection("marketingCampaigns").doc(name.toLowerCase());
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists && !fields) return "exists" as const;
    if (snap.exists && fields) {
      tx.set(ref, { name, ...fields }, { merge: true });
      return "updated" as const;
    }
    tx.set(ref, { name, createdAt: new Date(), ...(fields ?? {}) });
    return "created" as const;
  });
}

export async function loadCampaignOrders(): Promise<CampaignRankOrder[]> {
  const snap = await requireRoiDb().collection("conversions").get();
  return snap.docs.flatMap((doc) => {
    const data = doc.data();
    const code = typeof data.code === "string" ? data.code.trim() : "";
    return [{ code, ...orderFrom(data) }];
  });
}

export async function loadMarketingCosts(): Promise<RoiCost[]> {
  const snap = await requireRoiDb().collection("marketingCosts").get();
  return snap.docs.map((doc) => costFrom(doc.data(), doc.id));
}

export async function loadRoiReport(range: RoiRange, postPay: readonly RoiPostPay[] = [], now = Date.now()): Promise<RoiReport> {
  const db = requireRoiDb();
  const [ordersSnap, costsSnap, records] = await Promise.all([
    db.collection("conversions").get(),
    db.collection("marketingCosts").get(),
    loadMarketingCampaignRecords(),
  ]);
  const active = records.filter((record) => record.status !== "draft");
  const windows: CampaignWindow[] = active.map((record) => ({ name: record.name, startsOn: record.startsOn, endsOn: record.endsOn }));
  return roiFigures({
    range,
    now,
    campaigns: active.map((record) => record.name),
    windows,
    orders: ordersSnap.docs.map((doc) => orderFrom(doc.data())),
    costs: costsSnap.docs.map((doc) => costFrom(doc.data())),
    postPay,
  });
}

function costFields(input: { amount: unknown; spentOn: unknown; note: unknown }) {
  const costCents = roiCostCents(input.amount);
  if (costCents == null) throw new RoiStoreError("amount", "Enter a cost greater than zero.");
  const spentOn = roiSpentOn(input.spentOn);
  if (!spentOn) throw new RoiStoreError("date", "Enter the date the money was spent.");
  if (!roiSpentOn(spentOn, new Date().toISOString().slice(0, 10))) throw new RoiStoreError("future", "Choose today or an earlier date.");
  const note = marketingCostNote(input.note);
  if (note == null) throw new RoiStoreError("note", "Keep the note to 80 characters.");
  return { costCents, spentOn, note };
}

function costDoc(id: unknown) {
  if (typeof id !== "string" || !/^[A-Za-z0-9]{1,40}$/.test(id)) throw new RoiStoreError("missing", "That cost was already removed.");
  return requireRoiDb().collection("marketingCosts").doc(id);
}

export async function saveMarketingCost(input: { campaign: unknown; amount: unknown; spentOn: unknown; note?: unknown; recordedBy?: string }) {
  const name = campaignDirectoryName(input.campaign);
  if (!name) throw new RoiStoreError("campaign", "Enter a campaign name.");
  const campaign = (await loadMarketingCampaigns()).find((item) => item.toLowerCase() === name.toLowerCase());
  if (!campaign) throw new RoiStoreError("choose", "Choose a campaign.");
  const fields = costFields({ amount: input.amount, spentOn: input.spentOn, note: input.note });

  await requireRoiDb().collection("marketingCosts").add({
    campaign,
    ...fields,
    recordedBy: input.recordedBy ?? "",
    createdAt: new Date(),
  });
  return { campaign, costCents: fields.costCents };
}

export async function updateMarketingCost(id: unknown, input: { amount: unknown; spentOn: unknown; note: unknown }) {
  const ref = costDoc(id);
  const fields = costFields(input);
  const snap = await ref.get();
  if (!snap.exists) throw new RoiStoreError("missing", "That cost was already removed.");
  await ref.update({ ...fields, updatedAt: new Date() });
  return { campaign: costFrom(snap.data() ?? {}).campaign, costCents: fields.costCents };
}

export async function deleteMarketingCost(id: unknown) {
  const ref = costDoc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new RoiStoreError("missing", "That cost was already removed.");
  await ref.delete();
  return { campaign: costFrom(snap.data() ?? {}).campaign };
}
