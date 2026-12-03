"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { currentAffiliate } from "@/app/affiliates/current";
import { refreshSavedPage } from "@/lib/affiliate/refresh";
import { supportTableHref, supportTableState } from "@/lib/affiliate/support-table";
import { notifySupportAdmins } from "@/lib/affiliate/support-mail";
import { SupportError, addSupportMessage, createSupportTicket, setSupportPriority, setSupportTicketClosed } from "@/lib/affiliate/support-store";

const SUPPORT = "/affiliates/support";

function page(formData: FormData, params: Record<string, string>): string {
  return supportTableHref(SUPPORT, supportTableState((key) => formData.get(key)), params);
}

function failure(formData: FormData, error: unknown, ticket?: string): never {
  const where: Record<string, string> = ticket ? { ticket } : { new: "1" };
  if (error instanceof SupportError) redirect(page(formData, { ...where, error: error.code }));
  console.error("[affiliate] support save failed", error instanceof Error ? error.message : "unknown");
  redirect(page(formData, { ...where, error: "unavailable" }));
}

async function signedIn() {
  const affiliate = await currentAffiliate();
  if (!affiliate) redirect("/affiliates");
  return affiliate;
}

function ticketField(formData: FormData) {
  const id = formData.get("id");
  return typeof id === "string" ? id : "";
}

function filesField(formData: FormData) {
  return formData.getAll("files").filter((item): item is File => item instanceof File && item.size > 0);
}

function refresh(code: string) {
  refreshSavedPage(SUPPORT, [`support:${code}`, "support:all"]);
}

export async function createSupportTicketAction(formData: FormData) {
  const affiliate = await signedIn();
  let id = "";
  try {
    const ticket = await createSupportTicket({
      code: affiliate.code,
      name: affiliate.name,
      subject: formData.get("subject"),
      category: formData.get("category"),
      priority: formData.get("priority"),
      text: formData.get("text"),
      files: filesField(formData),
    });
    id = ticket.id;
    after(() => notifySupportAdmins(ticket, "new"));
  } catch (error) {
    failure(formData, error);
  }
  refresh(affiliate.code);
  redirect(page(formData, { ticket: id, notice: "created" }));
}

export async function replySupportTicketAction(formData: FormData) {
  const affiliate = await signedIn();
  const id = ticketField(formData);
  try {
    const ticket = await addSupportMessage({ id, from: "affiliate", author: affiliate.name, text: formData.get("text"), files: filesField(formData), code: affiliate.code });
    after(() => notifySupportAdmins(ticket, "reply"));
  } catch (error) {
    failure(formData, error, id);
  }
  refresh(affiliate.code);
  redirect(page(formData, { ticket: id, notice: "replied" }));
}

export async function setSupportPriorityAction(formData: FormData) {
  const affiliate = await signedIn();
  const id = ticketField(formData);
  try {
    const { ticket, raised } = await setSupportPriority({ id, code: affiliate.code, priority: formData.get("priority") });
    if (raised && (ticket.priority === "high" || ticket.priority === "urgent")) after(() => notifySupportAdmins(ticket, "raised"));
  } catch (error) {
    failure(formData, error, id);
  }
  refresh(affiliate.code);
  redirect(page(formData, { ticket: id, notice: "priority" }));
}

export async function closeSupportTicketAction(formData: FormData) {
  const affiliate = await signedIn();
  const id = ticketField(formData);
  const closed = formData.get("closed") !== "0";
  try {
    const ticket = await setSupportTicketClosed({ id, by: "affiliate", closed, code: affiliate.code });
    if (!closed) after(() => notifySupportAdmins(ticket, "reopened"));
  } catch (error) {
    failure(formData, error, id);
  }
  refresh(affiliate.code);
  redirect(page(formData, { ticket: id, notice: closed ? "closed" : "reopened" }));
}
