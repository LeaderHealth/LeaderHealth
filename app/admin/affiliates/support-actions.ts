"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { adminAccountProfile } from "@/lib/affiliate/admin-profile";
import { refreshSavedPage } from "@/lib/affiliate/refresh";
import { adminIsSignedIn } from "@/lib/affiliate/session";
import { notifySupportAffiliate } from "@/lib/affiliate/support-mail";
import { SupportError, addSupportMessage, setSupportTicketClosed } from "@/lib/affiliate/support-store";
import { supportTableHref, supportTableState } from "@/lib/affiliate/support-table";

const SUPPORT = "/admin/affiliates/support";

function page(formData: FormData, params: Record<string, string>): string {
  return supportTableHref(SUPPORT, supportTableState((key) => formData.get(key)), params);
}

function ticketField(formData: FormData) {
  const id = formData.get("id");
  return typeof id === "string" ? id : "";
}

function failure(formData: FormData, error: unknown): never {
  const ticket = ticketField(formData);
  if (error instanceof SupportError) redirect(page(formData, { ticket, error: error.code }));
  console.error("[affiliate] admin support save failed", error instanceof Error ? error.message : "unknown");
  redirect(page(formData, { ticket, error: "unavailable" }));
}

async function requireAdmin() {
  if (!(await adminIsSignedIn())) redirect("/admin/affiliates");
}

function refresh(code: string) {
  refreshSavedPage(SUPPORT, [`support:${code}`, "support:all"]);
}

export async function replySupportAdminAction(formData: FormData) {
  await requireAdmin();
  const id = ticketField(formData);
  const closeAfter = formData.get("close") === "1";
  const profile = await adminAccountProfile().catch(() => null);
  let code = "";
  try {
    const files = formData.getAll("files").filter((item): item is File => item instanceof File && item.size > 0);
    const ticket = await addSupportMessage({ id, from: "admin", author: profile?.name || "Leader Health", text: formData.get("text"), files, closeAfter });
    code = ticket.code;
    after(() => notifySupportAffiliate(ticket, "reply"));
  } catch (error) {
    failure(formData, error);
  }
  refresh(code);
  redirect(page(formData, { ticket: id, notice: closeAfter ? "replied-closed" : "replied" }));
}

export async function closeSupportAdminAction(formData: FormData) {
  await requireAdmin();
  const id = ticketField(formData);
  const closed = formData.get("closed") !== "0";
  let code = "";
  try {
    const ticket = await setSupportTicketClosed({ id, by: "admin", closed });
    code = ticket.code;
    if (closed) after(() => notifySupportAffiliate(ticket, "closed"));
  } catch (error) {
    failure(formData, error);
  }
  refresh(code);
  redirect(page(formData, { ticket: id, notice: closed ? "closed" : "reopened" }));
}
