import { normalizeAffiliateCode } from "./code";
import { affiliateFirestore } from "./firebase";

export type TrybeAffiliateLink = {
  creatorId: string;
  affiliateCode: string;
  creatorName: string;
  linkedAt: string;
  linkedBy: string;
};

function links() {
  return affiliateFirestore().collection("trybeAffiliateLinks");
}

function creatorIdValue(value: unknown) {
  if (typeof value !== "string") return "";
  const id = value.trim();
  return /^[A-Za-z0-9_-]{4,80}$/.test(id) ? id : "";
}

export async function listTrybeAffiliateLinks(): Promise<TrybeAffiliateLink[]> {
  const snap = await links().get();
  return snap.docs.flatMap((doc) => {
    const data = doc.data();
    const creatorId = creatorIdValue(doc.id);
    const affiliateCode = normalizeAffiliateCode(data.affiliateCode) ?? "";
    if (!creatorId || !affiliateCode) return [];
    return [{
      creatorId,
      affiliateCode,
      creatorName: typeof data.creatorName === "string" ? data.creatorName.trim().slice(0, 80) : "",
      linkedAt: typeof data.linkedAt === "string" ? data.linkedAt : "",
      linkedBy: typeof data.linkedBy === "string" ? data.linkedBy : "",
    }];
  });
}

export async function trybeLinkForAffiliate(codeInput: string) {
  const code = normalizeAffiliateCode(codeInput);
  if (!code) return null;
  return (await listTrybeAffiliateLinks()).find((link) => link.affiliateCode === code) ?? null;
}

export async function saveTrybeAffiliateLink(input: { creatorId: string; affiliateCode: string; creatorName: string; linkedBy: string }) {
  const creatorId = creatorIdValue(input.creatorId);
  const affiliateCode = normalizeAffiliateCode(input.affiliateCode);
  if (!creatorId || !affiliateCode) return "invalid";
  const existing = await listTrybeAffiliateLinks();
  if (existing.some((link) => link.affiliateCode === affiliateCode && link.creatorId !== creatorId)) return "taken";
  await links().doc(creatorId).set({
    affiliateCode,
    creatorName: input.creatorName.trim().slice(0, 80),
    linkedAt: new Date().toISOString(),
    linkedBy: input.linkedBy.slice(0, 80),
  });
  return "";
}

export async function clearTrybeAffiliateLink(creatorIdInput: string) {
  const creatorId = creatorIdValue(creatorIdInput);
  if (!creatorId) return "invalid";
  await links().doc(creatorId).delete();
  return "";
}

export function affiliateForTrybeCreator(links: TrybeAffiliateLink[], creatorId: string, affiliates: { code: string; name: string }[]) {
  const link = links.find((row) => row.creatorId === creatorId);
  if (!link) return null;
  const affiliate = affiliates.find((row) => row.code === link.affiliateCode);
  return affiliate ? { code: affiliate.code, name: affiliate.name } : { code: link.affiliateCode, name: link.affiliateCode };
}
