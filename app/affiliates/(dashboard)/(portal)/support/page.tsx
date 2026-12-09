import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { QueryBody, QuerySwitchProvider } from "@/components/affiliate/QuerySwitch";
import {
  SupportBackLink,
  SupportComposer,
  SupportFullNotice,
  SupportNewTicket,
  SupportPriorityPicker,
  SupportReadSync,
  SupportStatusPill,
  SupportSubmit,
  SupportThread,
} from "@/components/affiliate/SupportDesk";
import { SupportGuide } from "@/components/affiliate/SupportGuide";
import { SupportTicketTable } from "@/components/affiliate/SupportTicketTable";
import { TimedNotice } from "@/components/affiliate/TimedNotice";
import { affiliateEmailConfigured } from "@/lib/affiliate/email";
import { forgetAffiliateMemo, memo } from "@/lib/affiliate/memo";
import { MESSAGE_COUNT_LIMIT, OPEN_TICKET_LIMIT, SUPPORT_CATEGORIES, sortSupportTickets, supportCategoryLabel, supportStatusLabel } from "@/lib/affiliate/support-rules";
import { listSupportTickets, markSupportTicketRead } from "@/lib/affiliate/support-store";
import { supportTableHref, supportTableParams, supportTableState } from "@/lib/affiliate/support-table";
import { supportClosedNote, supportMessages, supportTableRow, supportTone } from "@/lib/affiliate/support-view";
import { closeSupportTicketAction, createSupportTicketAction, replySupportTicketAction, setSupportPriorityAction } from "../../../support-actions";
import { currentAffiliate } from "../../../current";

export const metadata: Metadata = {
  title: "Support",
  robots: { index: false, follow: false },
};
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SUPPORT = "/affiliates/support";

const errors: Record<string, string> = {
  subject: "Add a short subject.",
  category: "Choose a topic.",
  priority: "Choose how urgent it is.",
  message: "Write a message or attach a file first.",
  file: "Attach up to 5 photos or videos, each under 200 MB and under 200 MB together. Use PNG, JPEG, or WebP photos, or MP4, MOV, or WebM videos.",
  storage: "Files can’t be saved right now. Send your message without them, or try again later.",
  limit: "You have 10 open tickets. Close one you no longer need, then try again.",
  full: "This ticket is full. Open a new ticket to keep going.",
  missing: "That ticket wasn’t found.",
  status: "That ticket already changed. Reload to see the latest.",
  invalid: "Support is unavailable right now.",
  unavailable: "That couldn’t be sent right now. Try again.",
};

function noticeText(key: string | undefined, mail: boolean) {
  if (key === "created") return mail ? "Ticket sent. Leader Health will reply here, and you’ll get an email." : "Ticket sent. Leader Health will reply here.";
  if (key === "replied") return "Message sent.";
  if (key === "priority") return "Urgency updated.";
  if (key === "closed") return "Ticket closed. Send a message any time to reopen it.";
  if (key === "reopened") return "Ticket reopened. Leader Health can see it again.";
  return "";
}

/** One clock reading per request, shared with the client list so the date filter renders the same on both sides. */
function requestTime() {
  return Date.now();
}

type Search = { ticket?: string; filter?: string; q?: string; created?: string; urgency?: string; sort?: string; new?: string; error?: string; notice?: string };

export default async function AffiliateSupportPage({ searchParams }: { searchParams: Promise<Search> }) {
  const affiliate = await currentAffiliate();
  if (!affiliate) redirect("/affiliates");
  const query = await searchParams;
  const table = supportTableState((key) => query[key as keyof Search]);
  const keep = supportTableParams(table);
  const listHref = supportTableHref(SUPPORT, table);
  let tickets: Awaited<ReturnType<typeof listSupportTickets>> = [];
  let unavailable = false;
  try {
    tickets = sortSupportTickets(await memo(`support:${affiliate.code}`, () => listSupportTickets({ code: affiliate.code })), "affiliate");
  } catch (error) {
    console.error("[affiliate] support load failed", error instanceof Error ? error.message : "unknown");
    unavailable = true;
  }
  const selected = tickets.find((ticket) => ticket.id === query.ticket) ?? null;
  const justRead = Boolean(selected?.affiliateUnread);
  if (selected?.affiliateUnread) {
    await markSupportTicketRead(selected, "affiliate").catch(() => undefined);
    forgetAffiliateMemo([`support:${affiliate.code}`]);
  }
  const error = query.error ? errors[query.error] ?? errors.unavailable : "";
  const mail = affiliateEmailConfigured();
  const notice = noticeText(query.notice, mail);
  const freshId = query.notice === "replied" || query.notice === "created" ? selected?.messages[selected.messages.length - 1]?.id : undefined;
  const composing = !selected && query.new === "1";
  const categories = SUPPORT_CATEGORIES.map((value) => ({ value, label: supportCategoryLabel(value) }));
  const rows = tickets.map((ticket) => supportTableRow(ticket, "affiliate"));
  const now = requestTime();
  const openCount = tickets.filter((ticket) => ticket.status !== "closed").length;
  const openHref = openCount >= OPEN_TICKET_LIMIT ? supportTableHref(SUPPORT, { ...table, filter: "active", q: "", created: "any", urgency: "any" }) : listHref;

  return (
    <QuerySwitchProvider>
      {justRead ? <SupportReadSync /> : null}
      <div className="space-y-4">
        <section className="flex flex-col gap-4" aria-labelledby="support-title">
          <div className="flex flex-col gap-1.5">
            <h2 id="support-title" className="text-[32px] font-medium">
              Support
            </h2>
            <p className="max-w-2xl text-[15px] text-[#4A3A37]">
              Ask Leader Health about payouts, posts, your agreement, or your account. {mail ? "We reply here and by email." : "We reply here."}
            </p>
          </div>
          {error ? <TimedNotice message={error} tone="warn" query="error" /> : null}
          {notice ? <TimedNotice message={notice} query="notice" /> : null}
          {unavailable ? <p className="text-sm text-ink">Support is unavailable right now.</p> : null}
        </section>

        {unavailable ? null : (
          <QueryBody view={selected?.id ?? (composing ? "new" : "list")} className="flex flex-col gap-4">
            {composing ? (
              <>
                <SupportBackLink href={listHref} always />
                <SupportNewTicket
                  key={`new-${tickets.length}`}
                  action={createSupportTicketAction}
                  categories={categories}
                  hidden={keep}
                  cancelHref={openHref}
                  blocked={openCount >= OPEN_TICKET_LIMIT ? `You have ${openCount} open tickets, the most you can have at once. Mark one you no longer need as solved, then open a new one.` : undefined}
                  note={mail ? "You’ll get an email when Leader Health replies." : "Leader Health replies on this page."}
                />
              </>
            ) : selected ? (
              <>
                <SupportBackLink href={listHref} always />
                <section aria-labelledby="support-ticket-title" className="flex flex-col gap-4 rounded-[28px] bg-white p-4 sm:p-6">
                  <header className="flex flex-wrap items-start justify-between gap-3 border-b border-ink/10 pb-4">
                    <div className="flex min-w-0 flex-col gap-1">
                      <h3 id="support-ticket-title" className="text-xl font-medium break-words">
                        {selected.subject}
                      </h3>
                      <p className="text-sm text-brown">{supportCategoryLabel(selected.category)}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <SupportStatusPill label={supportStatusLabel(selected.status, "affiliate")} tone={supportTone(selected, "affiliate")} />
                      {selected.status === "closed" ? null : (
                        <SupportPriorityPicker action={setSupportPriorityAction} hidden={{ id: selected.id, ...keep }} value={selected.priority} />
                      )}
                      <form action={closeSupportTicketAction}>
                        <input type="hidden" name="id" value={selected.id} />
                        {Object.entries(keep).map(([name, value]) => (
                          <input key={name} type="hidden" name={name} value={value} />
                        ))}
                        <input type="hidden" name="closed" value={selected.status === "closed" ? "0" : "1"} />
                        <SupportSubmit secondary pendingLabel={selected.status === "closed" ? "Reopening…" : "Closing…"}>
                          {selected.status === "closed" ? "Reopen" : "Mark as solved"}
                        </SupportSubmit>
                      </form>
                    </div>
                  </header>
                  <SupportThread messages={supportMessages(selected, "affiliate")} freshId={freshId} />
                  {selected.status === "closed" ? <p className="rounded-2xl bg-background px-4 py-3 text-sm text-brown">{supportClosedNote(selected, "affiliate")}</p> : null}
                  {selected.messages.length >= MESSAGE_COUNT_LIMIT ? (
                    <SupportFullNotice limit={MESSAGE_COUNT_LIMIT} createHref={supportTableHref(SUPPORT, table, { new: "1" })} />
                  ) : (
                    <SupportComposer
                      key={`${selected.id}-${selected.messages.length}`}
                      action={replySupportTicketAction}
                      hidden={{ id: selected.id, ...keep }}
                      label="Your message"
                      placeholder={selected.status === "closed" ? "Write a message to reopen this ticket" : "Write a reply"}
                      submitLabel={selected.status === "closed" ? "Send and reopen" : "Send"}
                    />
                  )}
                </section>
              </>
            ) : (
              <>
                <SupportTicketTable rows={rows} base={SUPPORT} now={now}>
                  <SupportGuide mail={mail} embedded />
                </SupportTicketTable>
              </>
            )}
          </QueryBody>
        )}
      </div>
    </QuerySwitchProvider>
  );
}
