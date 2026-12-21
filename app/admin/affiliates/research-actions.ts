"use server";

import { redirect } from "next/navigation";
import { adminHasFullAccess, adminSessionActor } from "@/lib/affiliate/session";
import { creatorProfileLink, darkugcLink, researchBrands, researchFace, researchNoteTextAllowed, researchPersonName } from "@/lib/affiliate/research-record";
import { saveResearchCreator, saveResearchNote } from "@/lib/affiliate/research-store";

async function requireResearchAdmin() {
  const actor = await adminSessionActor();
  if (!actor) redirect("/admin/affiliates");
  if (!adminHasFullAccess(actor)) redirect("/admin/affiliates/overview");
  return "id" in actor ? actor.id : "owner";
}

export async function saveResearchNoteAction(formData: FormData) {
  const createdBy = await requireResearchAdmin();
  const length = researchNoteTextAllowed(String(formData.get("length") ?? ""));
  const shape = researchNoteTextAllowed(String(formData.get("shape") ?? ""));
  const face = researchFace(String(formData.get("face") ?? ""));
  const url = darkugcLink(String(formData.get("url") ?? ""));
  if (!length || !shape || !face || !url) redirect("/admin/affiliates/research?error=note");
  const id = await saveResearchNote({ length, face, shape, url, createdBy });
  if (!id) redirect("/admin/affiliates/research?error=note");
  redirect("/admin/affiliates/research?notice=saved");
}

export async function saveResearchCreatorAction(formData: FormData) {
  const createdBy = await requireResearchAdmin();
  const noteId = String(formData.get("noteId") ?? "");
  const back = /^[A-Za-z0-9]{8,40}$/.test(noteId) ? `/admin/affiliates/research/scouting?note=${noteId}` : "/admin/affiliates/research/scouting";
  const join = back.includes("?") ? "&" : "?";
  const name = researchPersonName(String(formData.get("name") ?? ""));
  const profileUrl = creatorProfileLink(String(formData.get("profileUrl") ?? ""));
  const brands = researchBrands(String(formData.get("brands") ?? ""));
  if (!name || !profileUrl) redirect(`${back}${join}error=creator`);
  const id = await saveResearchCreator({ name, profileUrl, brands, noteId, createdBy });
  if (!id) redirect(`${back}${join}error=creator`);
  redirect(`${back}${join}notice=saved`);
}
