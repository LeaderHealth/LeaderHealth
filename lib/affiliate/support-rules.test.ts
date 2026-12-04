import assert from "node:assert/strict";
import { test } from "node:test";
import {
  sortSupportTickets,
  supportAfterClose,
  supportAfterMessage,
  supportAfterReopen,
  supportFilePath,
  supportFilesIssue,
  supportFilesSummary,
  supportFilter,
  supportFilterLabel,
  supportFilterOrder,
  supportMatchesFilter,
  supportMessageSummary,
  supportPreview,
  supportPriority,
  supportPriorityLabel,
  supportStatusLabel,
  supportSubject,
  supportText,
  supportTicketFrom,
} from "./support-rules";
import { supportEmailCopy } from "./email";

test("affiliate messages reopen the ticket and flag it for admins", () => {
  assert.deepEqual(supportAfterMessage("affiliate"), { status: "open", adminUnread: true, affiliateUnread: false, closedBy: null });
});

test("admin replies wait on the affiliate, or close when asked", () => {
  assert.deepEqual(supportAfterMessage("admin"), { status: "answered", adminUnread: false, affiliateUnread: true, closedBy: null });
  assert.deepEqual(supportAfterMessage("admin", true), { status: "closed", adminUnread: false, affiliateUnread: true, closedBy: "admin" });
});

test("closing and reopening notify the other side", () => {
  assert.deepEqual(supportAfterClose("affiliate"), { status: "closed", closedBy: "affiliate", adminUnread: false });
  assert.deepEqual(supportAfterClose("admin"), { status: "closed", closedBy: "admin", affiliateUnread: true });
  assert.deepEqual(supportAfterReopen("affiliate"), { status: "open", closedBy: null, adminUnread: true });
  assert.deepEqual(supportAfterReopen("admin"), { status: "open", closedBy: null, affiliateUnread: false });
  assert.deepEqual(supportAfterReopen("admin", "admin"), { status: "answered", closedBy: null, affiliateUnread: false });
  assert.deepEqual(supportAfterReopen("affiliate", "admin"), { status: "open", closedBy: null, adminUnread: true });
});

test("text cleaning keeps line breaks and trims extra blank lines", () => {
  assert.equal(supportText("  Hi\r\n\r\n\r\n\r\nThere\u0007 ", 100), "Hi\n\nThere");
  assert.equal(supportText("   ", 100), null);
  assert.equal(supportText(42, 100), null);
  assert.equal(supportText("abcdef", 3), "abc");
  assert.equal(supportSubject("  Payout\n  missing  "), "Payout missing");
});

test("labels read from each side's point of view", () => {
  assert.equal(supportStatusLabel("open", "affiliate"), "Waiting on Leader Health");
  assert.equal(supportStatusLabel("answered", "affiliate"), "Leader Health replied");
  assert.equal(supportStatusLabel("open", "admin"), "Needs reply");
  assert.equal(supportStatusLabel("answered", "admin"), "Waiting on affiliate");
  assert.equal(supportStatusLabel("closed", "admin"), "Closed");
});

test("each side sees the tickets that need them first, newest first", () => {
  const tickets = [
    { id: "a", status: "closed" as const, priority: "normal" as const, updatedAt: "2026-12-03T10:00:00.000Z" },
    { id: "b", status: "answered" as const, priority: "normal" as const, updatedAt: "2026-12-01T10:00:00.000Z" },
    { id: "c", status: "open" as const, priority: "normal" as const, updatedAt: "2026-12-02T10:00:00.000Z" },
    { id: "d", status: "open" as const, priority: "normal" as const, updatedAt: "2026-12-03T09:00:00.000Z" },
  ];
  assert.deepEqual(sortSupportTickets(tickets, "admin").map((t) => t.id), ["d", "c", "b", "a"]);
  assert.deepEqual(sortSupportTickets(tickets, "affiliate").map((t) => t.id), ["b", "d", "c", "a"]);
});

test("urgent open tickets rise above newer ones, and closed tickets stay by date", () => {
  const tickets = [
    { id: "low", status: "open" as const, priority: "low" as const, updatedAt: "2026-12-03T12:00:00.000Z" },
    { id: "urgent", status: "open" as const, priority: "urgent" as const, updatedAt: "2026-12-01T10:00:00.000Z" },
    { id: "high", status: "open" as const, priority: "high" as const, updatedAt: "2026-12-02T10:00:00.000Z" },
    { id: "old-urgent", status: "closed" as const, priority: "urgent" as const, updatedAt: "2026-11-01T10:00:00.000Z" },
    { id: "new-low", status: "closed" as const, priority: "low" as const, updatedAt: "2026-12-03T10:00:00.000Z" },
  ];
  assert.deepEqual(sortSupportTickets(tickets, "admin").map((t) => t.id), ["urgent", "high", "low", "new-low", "old-urgent"]);
});

test("urgency levels have labels, and older tickets read as normal", () => {
  assert.equal(supportPriority("urgent"), "urgent");
  assert.equal(supportPriority("panic"), null);
  assert.equal(supportPriorityLabel("high"), "High");
  assert.equal(supportTicketFrom("t", { code: "abc123", subject: "Hi", status: "open", createdAt: "2026-12-03T10:00:00.000Z", messages: [{ id: "m", from: "affiliate", text: "Hi", at: "2026-12-03T10:00:00.000Z" }] })?.priority, "normal");
  assert.equal(supportEmailCopy({ side: "admin", kind: "new", name: "Test", subject: "Payout", urgency: "Urgent" }).subject, "[Urgent] New support ticket from Test: Payout");
  assert.equal(supportEmailCopy({ side: "affiliate", kind: "reply", name: "Test", subject: "Payout", urgency: "Urgent" }).subject, "Leader Health replied: Payout");
});

test("filters default to active tickets", () => {
  assert.equal(supportFilter("nope"), "active");
  assert.equal(supportMatchesFilter({ status: "closed" }, "active"), false);
  assert.equal(supportMatchesFilter({ status: "answered" }, "active"), true);
  assert.equal(supportMatchesFilter({ status: "closed" }, "all"), true);
  assert.equal(supportMatchesFilter({ status: "open" }, "answered"), false);
});

test("stored tickets need a code, subject, status, date, and one message", () => {
  const ticket = supportTicketFrom("t1", {
    code: "abc123",
    affiliateName: "Test",
    subject: "Payout question",
    category: "payouts",
    status: "open",
    createdAt: new Date("2026-12-03T10:00:00.000Z"),
    messages: [
      { id: "m1", from: "affiliate", author: "Test", text: "Where is my payout?", at: "2026-12-03T10:00:00.000Z" },
      { id: "m2", from: "robot", text: "bad" },
    ],
    adminUnread: true,
  });
  assert.equal(ticket?.messages.length, 1);
  assert.equal(ticket?.updatedAt, "2026-12-03T10:00:00.000Z");
  assert.equal(ticket?.category, "payouts");
  assert.equal(ticket?.adminUnread, true);
  assert.equal(supportTicketFrom("t2", { code: "abc123", subject: "Hi", status: "open", createdAt: new Date(), messages: [] }), null);
  assert.equal(supportTicketFrom("t3", { subject: "Hi", status: "open", createdAt: new Date(), messages: [] }), null);
});

test("affiliate filters lead with replies from Leader Health", () => {
  assert.deepEqual(supportFilterOrder("affiliate"), ["active", "answered", "open", "closed", "all"]);
  assert.deepEqual(supportFilterOrder("admin"), ["active", "open", "answered", "closed", "all"]);
  assert.equal(supportFilterLabel("answered", "affiliate"), "Leader Health replied");
  assert.equal(supportFilterLabel("open", "admin"), "Needs reply");
  assert.equal(supportFilterLabel("active", "affiliate"), "Active");
});

test("attachments follow the content approval file rules", () => {
  const mb = 1024 * 1024;
  assert.equal(supportFilesIssue([{ type: "video/quicktime", name: "clip.mov", size: 150 * mb }]), "");
  assert.equal(supportFilesIssue([{ type: "", name: "screen.PNG", size: 2 * mb }]), "");
  assert.match(supportFilesIssue([{ type: "application/pdf", name: "doc.pdf", size: mb }]), /^doc\.pdf: Use a PNG/);
  assert.match(supportFilesIssue(Array.from({ length: 6 }, (_, i) => ({ type: "image/png", name: `${i}.png`, size: mb }))), /up to 5 files/);
  assert.match(
    supportFilesIssue([
      { type: "video/mp4", name: "a.mp4", size: 120 * mb },
      { type: "video/mp4", name: "b.mp4", size: 120 * mb },
    ]),
    /add up to under 200 MB/,
  );
});

test("file-only messages read as a short summary", () => {
  assert.equal(supportFilesSummary([{ video: false }]), "Sent a photo");
  assert.equal(supportFilesSummary([{ video: true }, { video: true }]), "Sent 2 videos");
  assert.equal(supportFilesSummary([{ video: false }, { video: false }, { video: true }]), "Sent 2 photos and a video");
  assert.equal(supportMessageSummary({ text: "Hi", files: [{ path: "", contentType: "", name: "", size: 0, video: true }] }), "Hi");
});

test("stored messages keep only safe file paths and may have no text", () => {
  const ticket = supportTicketFrom("t1", {
    code: "abc123",
    subject: "Video issue",
    status: "open",
    createdAt: "2026-12-03T10:00:00.000Z",
    messages: [
      {
        id: "m1",
        from: "affiliate",
        text: "",
        at: "2026-12-03T10:00:00.000Z",
        files: [
          { path: "support/abc123/AbCdEfGhIjKlMnOpQrSt/ZyXwVuTsRqPoNmLkJiHg-1.mov", contentType: "video/quicktime", name: "../my clip?.mov", size: 99 },
          { path: "content-post/abc123/other.png", contentType: "image/png", name: "x.png", size: 1 },
        ],
      },
    ],
  });
  assert.equal(ticket?.messages.length, 1);
  assert.equal(ticket?.messages[0].files.length, 1);
  assert.equal(ticket?.messages[0].files[0].video, true);
  assert.equal(ticket?.messages[0].files[0].name, "my clip.mov");
  assert.equal(supportFilePath("support/abc123/AbCdEfGhIjKlMnOpQrSt/ZyXwVuTsRqPoNmLkJiHg-6.png"), false);
  assert.equal(supportFilePath("support/../AbCdEfGhIjKlMnOpQrSt/ZyXwVuTsRqPoNmLkJiHg-1.png"), false);
});

test("previews flatten whitespace and shorten long text", () => {
  assert.equal(supportPreview("Hello\n\nthere"), "Hello there");
  assert.equal(supportPreview("abcdefghij", 6), "abcde…");
});
