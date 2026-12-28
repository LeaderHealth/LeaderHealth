import { affiliateFirestore } from "./firebase";
import { normalizeAffiliateCode } from "./code";
import {
  creatorProfileLink,
  researchBrands,
  researchEmail,
  researchPersonName,
  researchProfileKey,
  researchStatus,
  type ResearchStatus,
} from "./research-record";

export type ResearchCreator = {
  id: string;
  name: string;
  profileUrl: string;
  brands: string[];
  noteId: string;
  createdAt: string;
  email: string;
  status: ResearchStatus;
  applicationLinkToken: string;
  affiliateCode: string;
  trybeCreatorId: string;
  profileUrlKey: string;
  updatedAt: string;
};

export type ResearchSaveResult = { id: string; duplicate: boolean };

function creators() {
  return affiliateFirestore().collection("researchCreators");
}

function tokenValue(value: unknown) {
  return typeof value === "string" && /^[A-Za-z0-9_-]{20,200}$/.test(value) ? value : "";
}

function creatorFrom(id: string, data: Record<string, unknown>): ResearchCreator | null {
  const name = researchPersonName(typeof data.name === "string" ? data.name : "");
  const profileUrl = creatorProfileLink(typeof data.profileUrl === "string" ? data.profileUrl : "");
  const brands = researchBrands(Array.isArray(data.brands) ? data.brands.join(", ") : "");
  if (!name || !profileUrl) return null;
  return {
    id,
    name,
    profileUrl,
    brands,
    noteId: typeof data.noteId === "string" ? data.noteId : "",
    createdAt: typeof data.createdAt === "string" ? data.createdAt : "",
    email: researchEmail(data.email),
    status: researchStatus(data.status),
    applicationLinkToken: tokenValue(data.applicationLinkToken),
    affiliateCode: normalizeAffiliateCode(data.affiliateCode) ?? "",
    trybeCreatorId: typeof data.trybeCreatorId === "string" ? data.trybeCreatorId.trim().slice(0, 80) : "",
    profileUrlKey: researchProfileKey(typeof data.profileUrlKey === "string" ? data.profileUrlKey : profileUrl),
    updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : "",
  };
}

export async function listResearchCreators(): Promise<ResearchCreator[]> {
  const snap = await creators().get();
  return snap.docs
    .map((doc) => creatorFrom(doc.id, doc.data() as Record<string, unknown>))
    .filter((creator): creator is ResearchCreator => Boolean(creator))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

export async function researchCreatorsByEmail(emailInput: string) {
  const email = researchEmail(emailInput);
  if (!email) return [];
  return (await listResearchCreators()).filter((creator) => creator.email === email);
}

export async function saveResearchCreator(input: { name: string; profileUrl: string; brands: string[]; noteId: string; createdBy: string }): Promise<ResearchSaveResult> {
  const name = researchPersonName(input.name);
  const profileUrl = creatorProfileLink(input.profileUrl);
  const profileUrlKey = researchProfileKey(profileUrl);
  if (!name || !profileUrl || !profileUrlKey) return { id: "", duplicate: false };
  const existing = (await listResearchCreators()).find((creator) => creator.profileUrlKey === profileUrlKey);
  if (existing) return { id: existing.id, duplicate: true };
  const noteId = /^[A-Za-z0-9]{8,40}$/.test(input.noteId) ? input.noteId : "";
  const now = new Date().toISOString();
  const ref = creators().doc();
  await ref.set({
    name,
    profileUrl,
    brands: researchBrands(input.brands.join(", ")),
    noteId,
    createdAt: now,
    createdBy: input.createdBy.slice(0, 80),
    email: "",
    status: "saved",
    applicationLinkToken: "",
    affiliateCode: "",
    trybeCreatorId: "",
    profileUrlKey,
    updatedAt: now,
  });
  return { id: ref.id, duplicate: false };
}

async function creatorRef(id: string) {
  if (!/^[A-Za-z0-9]{8,40}$/.test(id)) return null;
  const ref = creators().doc(id);
  const snap = await ref.get();
  if (!snap.exists) return null;
  return { ref, creator: creatorFrom(snap.id, snap.data() as Record<string, unknown>) };
}

export async function saveResearchCreatorEmail(id: string, emailInput: string) {
  const email = researchEmail(emailInput);
  if (!email) return "invalid";
  const row = await creatorRef(id);
  if (!row?.creator) return "missing";
  const taken = (await researchCreatorsByEmail(email)).some((creator) => creator.id !== id);
  if (taken) return "taken";
  await row.ref.update({ email, updatedAt: new Date().toISOString() });
  return "";
}

export async function markResearchCreatorContacted(id: string) {
  const row = await creatorRef(id);
  if (!row?.creator) return "missing";
  if (row.creator.status === "saved") {
    await row.ref.update({ status: "contacted", updatedAt: new Date().toISOString() });
  }
  return "";
}

export async function markResearchCreatorInvited(id: string, token: string) {
  const row = await creatorRef(id);
  if (!row?.creator) return "missing";
  if (!tokenValue(token)) return "invalid";
  const nextStatus = row.creator.status === "applied" || row.creator.status === "onboarded" ? row.creator.status : "invited";
  await row.ref.update({
    applicationLinkToken: token,
    status: nextStatus,
    updatedAt: new Date().toISOString(),
  });
  return "";
}

export async function markResearchCreatorsApplied(emailInput: string) {
  const matches = await researchCreatorsByEmail(emailInput);
  if (matches.length !== 1) return "";
  const creator = matches[0];
  if (!creator || creator.status === "onboarded") return creator?.id ?? "";
  await creators().doc(creator.id).update({ status: "applied", updatedAt: new Date().toISOString() });
  return creator.id;
}

export async function markResearchCreatorsOnboarded(emailInput: string, affiliateCode: string) {
  const code = normalizeAffiliateCode(affiliateCode);
  if (!code) return "";
  const matches = await researchCreatorsByEmail(emailInput);
  if (matches.length !== 1) return "";
  const creator = matches[0];
  if (!creator) return "";
  await creators().doc(creator.id).update({
    status: "onboarded",
    affiliateCode: code,
    updatedAt: new Date().toISOString(),
  });
  return creator.id;
}

export async function linkResearchCreatorToAffiliate(id: string, affiliateCode: string) {
  const code = normalizeAffiliateCode(affiliateCode);
  const row = await creatorRef(id);
  if (!row?.creator || !code) return "missing";
  const taken = (await listResearchCreators()).some((creator) => creator.id !== id && creator.affiliateCode === code);
  if (taken) return "taken";
  await row.ref.update({
    affiliateCode: code,
    status: "onboarded",
    updatedAt: new Date().toISOString(),
  });
  return "";
}

export function uniqueResearchMatch(creators: ResearchCreator[], email: string) {
  const matches = creators.filter((creator) => creator.email && creator.email === researchEmail(email));
  return matches.length === 1 ? matches[0] : null;
}
