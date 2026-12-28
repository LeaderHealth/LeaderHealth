"use server";

import { redirect } from "next/navigation";
import { createApplicationLink, existingAffiliateCode, listOpenApplications } from "@/lib/affiliate/applications";
import { creatorProfileLink, researchBrands, researchEmail, researchPersonName, researchQuerySuffix } from "@/lib/affiliate/research-record";
import {
  linkResearchCreatorToAffiliate,
  markResearchCreatorContacted,
  markResearchCreatorInvited,
  saveResearchCreator,
  saveResearchCreatorEmail,
} from "@/lib/affiliate/research-store";
import { adminHasFullAccess, adminSessionActor } from "@/lib/affiliate/session";
import { loadTrybeCreators } from "@/lib/affiliate/trybe";
import { clearTrybeAffiliateLink, saveTrybeAffiliateLink } from "@/lib/affiliate/trybe-store";

async function requireResearchAdmin() {
  const actor = await adminSessionActor();
  if (!actor) redirect("/admin/affiliates");
  if (!adminHasFullAccess(actor)) redirect("/admin/affiliates/overview");
  return "id" in actor ? actor.id : "owner";
}

function scoutingPath(formData: FormData, notice = "", error = "") {
  const params = new URLSearchParams();
  const query = String(formData.get("q") ?? "");
  const suffix = researchQuerySuffix(query);
  if (suffix) params.set("q", suffix.slice(3));
  if (notice) params.set("notice", notice);
  if (error) params.set("error", error);
  const text = params.toString();
  return `/admin/affiliates/research/scouting${text ? `?${text}` : ""}`;
}

function accountsPath(formData: FormData, notice = "", error = "") {
  const code = String(formData.get("code") ?? "").trim();
  const params = new URLSearchParams();
  if (code) params.set("code", code);
  params.set("view", "trybe");
  if (notice) params.set("notice", notice);
  if (error) params.set("error", error);
  return `/admin/affiliates/accounts?${params.toString()}`;
}

export async function saveResearchCreatorAction(formData: FormData) {
  const createdBy = await requireResearchAdmin();
  const name = researchPersonName(String(formData.get("name") ?? ""));
  const profileUrl = creatorProfileLink(String(formData.get("profileUrl") ?? ""));
  const brands = researchBrands(String(formData.get("brands") ?? ""));
  if (!name || !profileUrl) redirect(scoutingPath(formData, "", "creator"));
  const saved = await saveResearchCreator({ name, profileUrl, brands, noteId: "", createdBy });
  if (!saved.id) redirect(scoutingPath(formData, "", "creator"));
  redirect(scoutingPath(formData, saved.duplicate ? "already-saved" : "saved"));
}

export async function saveResearchCreatorEmailAction(formData: FormData) {
  await requireResearchAdmin();
  const result = await saveResearchCreatorEmail(String(formData.get("id") ?? ""), String(formData.get("email") ?? ""));
  if (result === "taken") redirect(scoutingPath(formData, "", "email-taken"));
  if (result) redirect(scoutingPath(formData, "", "email"));
  redirect(scoutingPath(formData, "email-saved"));
}

export async function markResearchContactedAction(formData: FormData) {
  await requireResearchAdmin();
  const result = await markResearchCreatorContacted(String(formData.get("id") ?? ""));
  if (result) redirect(scoutingPath(formData, "", "creator"));
  redirect(scoutingPath(formData, "contacted"));
}

export async function createResearchApplicationLinkAction(formData: FormData) {
  await requireResearchAdmin();
  const id = String(formData.get("id") ?? "");
  const email = researchEmail(formData.get("email"));
  if (!email) redirect(scoutingPath(formData, "", "email"));
  if (await existingAffiliateCode(email)) redirect(scoutingPath(formData, "", "email-account"));
  const open = await listOpenApplications().catch(() => []);
  if (open.some((application) => application.email === email)) redirect(scoutingPath(formData, "", "email-applied"));
  const emailSave = await saveResearchCreatorEmail(id, email);
  if (emailSave === "taken") redirect(scoutingPath(formData, "", "email-taken"));
  if (emailSave) redirect(scoutingPath(formData, "", "email"));
  try {
    const token = await createApplicationLink({ promoCode: "" });
    const invited = await markResearchCreatorInvited(id, token);
    if (invited) redirect(scoutingPath(formData, "", "creator"));
  } catch (error) {
    console.error("[affiliate] research application link failed", error instanceof Error ? error.message : "unknown");
    redirect(scoutingPath(formData, "", "invite"));
  }
  redirect(scoutingPath(formData, "invited"));
}

export async function linkResearchAffiliateAction(formData: FormData) {
  await requireResearchAdmin();
  const result = await linkResearchCreatorToAffiliate(String(formData.get("id") ?? ""), String(formData.get("code") ?? ""));
  if (result === "taken") redirect(scoutingPath(formData, "", "affiliate-taken"));
  if (result) redirect(scoutingPath(formData, "", "affiliate"));
  redirect(scoutingPath(formData, "linked"));
}

export async function linkTrybeAffiliateAction(formData: FormData) {
  const linkedBy = await requireResearchAdmin();
  const creatorId = String(formData.get("creatorId") ?? "");
  const listed = await loadTrybeCreators();
  const listedName = listed.ok ? listed.rows.find((creator) => creator.id === creatorId)?.name ?? "" : "";
  const result = await saveTrybeAffiliateLink({
    creatorId,
    affiliateCode: String(formData.get("code") ?? ""),
    creatorName: listedName || String(formData.get("creatorName") ?? ""),
    linkedBy,
  });
  if (result === "taken") redirect(accountsPath(formData, "", "trybe-taken"));
  if (result) redirect(accountsPath(formData, "", "trybe"));
  redirect(accountsPath(formData, "trybe-linked"));
}

export async function unlinkTrybeAffiliateAction(formData: FormData) {
  await requireResearchAdmin();
  const result = await clearTrybeAffiliateLink(String(formData.get("creatorId") ?? ""));
  if (result) redirect(accountsPath(formData, "", "trybe"));
  redirect(accountsPath(formData, "trybe-unlinked"));
}
