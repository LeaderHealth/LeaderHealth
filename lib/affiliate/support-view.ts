import { formatWhen } from "./format";
import { supportCategoryLabel, supportMessageSummary, supportPreview, supportPriorityLabel, supportStatusLabel, type SupportSide, type SupportTicket } from "./support-rules";
import { supportFold, type SupportRow } from "./support-table";

export function supportShortWhen(iso: string, now = new Date()) {
  const date = new Date(iso);
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(date);
  const sameYear = date.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat("en-US", sameYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" }).format(date);
}

export function supportTone(ticket: SupportTicket, side: SupportSide) {
  if (ticket.status === "closed") return "closed" as const;
  const needsViewer = side === "admin" ? ticket.status === "open" : ticket.status === "answered";
  return needsViewer ? ("action" as const) : ("waiting" as const);
}

function supportListItem(ticket: SupportTicket, side: SupportSide) {
  const last = ticket.messages[ticket.messages.length - 1];
  const who = last.from === side ? "You" : side === "admin" ? ticket.affiliateName : "Leader Health";
  return {
    id: ticket.id,
    subject: ticket.subject,
    meta: side === "admin" ? `${ticket.affiliateName} · ${supportCategoryLabel(ticket.category)}` : supportCategoryLabel(ticket.category),
    preview: `${who}: ${supportPreview(supportMessageSummary(last))}`,
    status: supportStatusLabel(ticket.status, side),
    tone: supportTone(ticket, side),
    priority: ticket.priority,
    closed: ticket.status === "closed",
    unread: side === "admin" ? ticket.adminUnread : ticket.affiliateUnread,
    when: supportShortWhen(ticket.updatedAt),
  };
}

export function supportTableRow(ticket: SupportTicket, side: SupportSide): SupportRow {
  const item = supportListItem(ticket, side);
  const admin = side === "admin";
  const text = [
    ticket.id,
    ticket.subject,
    item.meta,
    admin ? ticket.code : "",
    item.status,
    supportPriorityLabel(ticket.priority),
    ...ticket.messages.flatMap((message) => [message.text, ...message.files.map((file) => file.name)]),
  ];
  return {
    id: ticket.id,
    subject: ticket.subject,
    affiliate: admin ? ticket.affiliateName : "",
    topic: supportCategoryLabel(ticket.category),
    preview: item.preview,
    search: supportFold(text.join(" ").replace(/\s+/g, " ")).slice(0, 20000),
    status: ticket.status,
    statusLabel: item.status,
    tone: item.tone,
    priority: ticket.priority,
    unread: item.unread,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
    created: supportShortWhen(ticket.createdAt),
    updated: supportShortWhen(ticket.updatedAt),
    messages: ticket.messages.length,
  };
}

function fileUrl(side: SupportSide, ticket: string, message: string, index: number) {
  const base = side === "admin" ? "/admin/affiliates/support-file" : "/affiliates/support-file";
  return `${base}?${new URLSearchParams({ ticket, message, file: String(index) })}`;
}

export function supportMessages(ticket: SupportTicket, side: SupportSide) {
  return ticket.messages.map((message) => ({
    id: message.id,
    mine: message.from === side,
    author: message.from === side ? "You" : message.from === "admin" ? `${message.author} · Leader Health` : message.author,
    text: message.text,
    when: formatWhen(message.at),
    files: message.files.map((file, index) => ({
      url: fileUrl(side, ticket.id, message.id, index),
      name: file.name,
      size: file.size,
      video: file.video,
    })),
  }));
}

export function supportClosedNote(ticket: SupportTicket, side: SupportSide) {
  if (ticket.status !== "closed") return "";
  const by = ticket.closedBy === side ? "You closed this ticket." : ticket.closedBy === "admin" ? "Leader Health closed this ticket." : ticket.closedBy === "affiliate" ? `${ticket.affiliateName} closed this ticket.` : "This ticket is closed.";
  return `${by} Send a message to reopen it.`;
}
