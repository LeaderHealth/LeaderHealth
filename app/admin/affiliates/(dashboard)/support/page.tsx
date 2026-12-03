import type { Metadata } from "next";
import Link from "next/link";
import { QueryBody, QuerySwitchProvider } from "@/components/affiliate/QuerySwitch";
import { SupportBackLink, SupportComposer, SupportPriorityBadge, SupportReadSync, SupportStatusPill, SupportSubmit, SupportThread } from "@/components/affiliate/SupportDesk";
import { SupportTicketTable } from "@/components/affiliate/SupportTicketTable";
import { TimedNotice } from "@/components/affiliate/TimedNotice";
import { affiliateEmailConfigured } from "@/lib/affiliate/email";
import { formatWhen } from "@/lib/affiliate/format";
import { forgetAffiliateMemo, memo } from "@/lib/affiliate/memo";
import { MESSAGE_COUNT_LIMIT, sortSupportTickets, supportCategoryLabel, supportStatusLabel } from "@/lib/affiliate/support-rules";
import { listSupportTickets, markSupportTicketRead } from "@/lib/affiliate/support-store";
import { supportTableHref, supportTableParams, supportTableState } from "@/lib/affiliate/support-table";
import { supportClosedNote, supportMessages, supportTableRow, supportTone } from "@/lib/affiliate/support-view";
import { closeSupportAdminAction, replySupportAdminAction } from "../../support-actions";

export const metadata: Metadata = {
  title: "Support",
  robots: { index: false, follow: false },
};
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SUPPORT = "/admin/affiliates/support";

const errors: Record<string, string> = {
  message: "Write a reply or attach a file first.",
  file: "Attach up to 5 photos or videos, each under 200 MB and under 200 MB together. Use PNG, JPEG, or WebP photos, or MP4, MOV, or WebM videos.",
  storage: "Files can’t be saved right now. Check FIREBASE_STORAGE_BUCKET, or send the reply without them.",
  full: "This ticket is full. Ask the affiliate to open a new one.",
  missing: "That ticket wasn’t found.",
  status: "That ticket already changed. Reload to see the latest.",
  invalid: "Support is unavailable right now.",
  unavailable: "That couldn’t be saved right now. Try again.",
};

function noticeText(key: string | undefined, mail: boolean) {
  if (key === "replied") return mail ? "Reply sent. The affiliate was emailed." : "Reply sent.";
  if (key === "replied-closed") return mail ? "Reply sent and ticket closed. The affiliate was emailed." : "Reply sent and ticket closed.";
  if (key === "closed") return mail ? "Ticket closed. The affiliate was emailed." : "Ticket closed.";
  if (key === "reopened") return "Ticket reopened.";
  return "";
}

/** One clock reading per request, shared with the client list so the date filter renders the same on both sides. */
function requestTime() {
  return Date.now();
}

type Search = { ticket?: string; filter?: string; q?: string; created?: string; urgency?: string; sort?: string; error?: string; notice?: string };

export default async function AdminSupportPage({ searchParams }: { searchParams: Promise<Search> }) {
  const query = await searchParams;
  const table = supportTableState((key) => query[key as keyof Search]);
  const keep = supportTableParams(table);
  const listHref = supportTableHref(SUPPORT, table);
  let tickets: Awaited<ReturnType<typeof listSupportTickets>> = [];
  let unavailable = false;
  try {
    tickets = sortSupportTickets(await memo("support:all", () => listSupportTickets()), "admin");
  } catch (error) {
    console.error("[affiliate] admin support load failed", error instanceof Error ? error.message : "unknown");
    unavailable = true;
  }
  const selected = tickets.find((ticket) => ticket.id === query.ticket) ?? null;
  const justRead = Boolean(selected?.adminUnread);
  if (selected?.adminUnread) {
    await markSupportTicketRead(selected, "admin").catch(() => undefined);
    forgetAffiliateMemo(["support:all"]);
  }
  const error = query.error ? errors[query.error] ?? errors.unavailable : "";
  const mail = affiliateEmailConfigured();
  const notice = noticeText(query.notice, mail);
  const freshId = query.notice === "replied" || query.notice === "replied-closed" ? selected?.messages[selected.messages.length - 1]?.id : undefined;
  const rows = tickets.map((ticket) => supportTableRow(ticket, "admin"));
  const now = requestTime();

  return (
    <QuerySwitchProvider>
      {justRead ? <SupportReadSync /> : null}
      <div className="space-y-4">
        <section className="flex flex-col gap-4" aria-labelledby="admin-support-title">
          <div className="flex flex-col gap-1.5">
            <h2 id="admin-support-title" className="text-[32px] font-medium">
              Support
            </h2>
            <p className="max-w-2xl text-[15px] text-[#4A3A37]">Questions from affiliates. Answer them here, and close each ticket when it’s solved.</p>
          </div>
          {error ? <TimedNotice message={error} tone="warn" query="error" /> : null}
          {notice ? <TimedNotice message={notice} query="notice" /> : null}
          {unavailable ? <p className="text-sm text-ink">Support is unavailable right now.</p> : null}
        </section>

        {unavailable ? null : (
          <QueryBody view={selected?.id ?? "list"} className="flex flex-col gap-4">
            {selected ? (
              <>
                <SupportBackLink href={listHref} always />
                <section aria-labelledby="admin-ticket-title" className="flex flex-col gap-4 rounded-[28px] bg-white p-4 sm:p-6">
                  <header className="flex flex-wrap items-start justify-between gap-3 border-b border-ink/10 pb-4">
                    <div className="flex min-w-0 flex-col gap-1">
                      <h3 id="admin-ticket-title" className="text-xl font-medium break-words">
                        {selected.subject}
                      </h3>
                      <p className="text-sm text-brown">
                        <Link href={`/admin/affiliates/accounts?code=${encodeURIComponent(selected.code)}`} className="font-medium text-ink underline underline-offset-4">
                          {selected.affiliateName}
                        </Link>{" "}
                        · {supportCategoryLabel(selected.category)} · Opened {formatWhen(selected.createdAt)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <SupportStatusPill label={supportStatusLabel(selected.status, "admin")} tone={supportTone(selected, "admin")} />
                      {selected.status === "closed" ? null : <SupportPriorityBadge priority={selected.priority} />}
                      <form action={closeSupportAdminAction}>
                        <input type="hidden" name="id" value={selected.id} />
                        {Object.entries(keep).map(([name, value]) => (
                          <input key={name} type="hidden" name={name} value={value} />
                        ))}
                        <input type="hidden" name="closed" value={selected.status === "closed" ? "0" : "1"} />
                        <SupportSubmit secondary pendingLabel={selected.status === "closed" ? "Reopening…" : "Closing…"}>
                          {selected.status === "closed" ? "Reopen" : "Close ticket"}
                        </SupportSubmit>
                      </form>
                    </div>
                  </header>
                  <SupportThread messages={supportMessages(selected, "admin")} freshId={freshId} />
                  {selected.status === "closed" ? <p className="rounded-2xl bg-background px-4 py-3 text-sm text-brown">{supportClosedNote(selected, "admin")}</p> : null}
                  {selected.messages.length >= MESSAGE_COUNT_LIMIT ? (
                    <p role="status" className="rounded-2xl bg-[#F4EEDC] px-4 py-3 text-sm text-[#6B4E12]">
                      This ticket has reached {MESSAGE_COUNT_LIMIT} messages, so replies are off. Close it and ask {selected.affiliateName} to open a new ticket if there’s more to cover.
                    </p>
                  ) : (
                    <SupportComposer
                      key={`${selected.id}-${selected.messages.length}`}
                      action={replySupportAdminAction}
                      hidden={{ id: selected.id, ...keep }}
                      label="Reply"
                      placeholder={`Reply to ${selected.affiliateName}`}
                      submitLabel="Send reply"
                      note={mail ? "The affiliate gets an email with your reply. Press Ctrl + Enter to send." : "Press Ctrl + Enter to send."}
                      extra={
                        selected.status !== "closed" ? (
                          <SupportSubmit secondary name="close" value="1" pendingLabel="Sending…">
                            Send and close
                          </SupportSubmit>
                        ) : null
                      }
                    />
                  )}
                </section>
              </>
            ) : (
              <SupportTicketTable rows={rows} base={SUPPORT} now={now} side="admin" />
            )}
          </QueryBody>
        )}
      </div>
    </QuerySwitchProvider>
  );
}
