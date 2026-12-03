import { absoluteUrl } from "@/lib/seo/schema";
import { listSubAdmins } from "./admins";
import { normalizeAffiliateEmail } from "./code";
import { affiliateEmailConfigured, sendSupportEmail } from "./email";
import { adminAccountEmail, safeAdminNext } from "./session";
import { getAffiliate } from "./store";
import { supportMessageSummary, supportPriorityLabel, type SupportTicket } from "./support-rules";

export function adminSupportUrl(id: string) {
  const next = safeAdminNext(`/admin/affiliates/support?ticket=${id}`);
  return absoluteUrl(`/admin/affiliates?next=${encodeURIComponent(next)}`);
}

export function affiliateSupportUrl(id: string) {
  return absoluteUrl(`/affiliates/support?ticket=${id}`);
}

async function supportReviewerEmails() {
  const emails = new Set<string>();
  const owner = adminAccountEmail();
  if (owner) emails.add(owner);
  try {
    for (const admin of await listSubAdmins()) {
      if (!admin.active || admin.invitePending || admin.role !== "admin") continue;
      const email = normalizeAffiliateEmail(admin.email);
      if (email) emails.add(email);
    }
  } catch (error) {
    console.error("[affiliate] support reviewer list failed", error instanceof Error ? error.message : "unknown");
  }
  return [...emails];
}

function lastText(ticket: SupportTicket) {
  const last = ticket.messages[ticket.messages.length - 1];
  return last ? supportMessageSummary(last) : "";
}

/** Emails the main admin and full admins. Failures are logged so the affiliate's message still saves. */
export async function notifySupportAdmins(ticket: SupportTicket, kind: "new" | "reply" | "reopened" | "raised") {
  if (!affiliateEmailConfigured()) return;
  const emails = await supportReviewerEmails();
  await Promise.all(
    emails.map((email) =>
      sendSupportEmail({
        email,
        side: "admin",
        kind,
        name: ticket.affiliateName,
        subject: ticket.subject,
        excerpt: kind === "reopened" || kind === "raised" ? "" : lastText(ticket),
        url: adminSupportUrl(ticket.id),
        urgency: ticket.priority === "urgent" || ticket.priority === "high" ? supportPriorityLabel(ticket.priority) : undefined,
      }).catch((error) => console.error("[affiliate] support admin email failed", error instanceof Error ? error.message : "unknown")),
    ),
  );
}

export async function notifySupportAffiliate(ticket: SupportTicket, kind: "reply" | "closed") {
  if (!affiliateEmailConfigured()) return;
  try {
    const affiliate = await getAffiliate(ticket.code);
    const email = normalizeAffiliateEmail(affiliate?.email);
    if (!email || !affiliate?.active) return;
    await sendSupportEmail({
      email,
      side: "affiliate",
      kind,
      name: ticket.affiliateName,
      subject: ticket.subject,
      excerpt: kind === "reply" ? lastText(ticket) : "",
      url: affiliateSupportUrl(ticket.id),
    });
  } catch (error) {
    console.error("[affiliate] support affiliate email failed", error instanceof Error ? error.message : "unknown");
  }
}
