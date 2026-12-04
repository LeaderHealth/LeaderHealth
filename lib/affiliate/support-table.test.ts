import assert from "node:assert/strict";
import { test } from "node:test";
import {
  SUPPORT_TABLE_DEFAULT,
  sortSupportRows,
  supportCsv,
  supportFold,
  supportRowMatches,
  supportRowMatchesExtras,
  supportTableFiltered,
  supportTableHref,
  supportTableParams,
  supportTableState,
  type SupportRow,
  type SupportTableState,
} from "./support-table";

const now = Date.parse("2026-12-03T12:00:00.000Z");
const day = 24 * 60 * 60 * 1000;

function row(id: string, patch: Partial<SupportRow> = {}): SupportRow {
  return {
    id,
    subject: `Ticket ${id}`,
    affiliate: "",
    topic: "Payouts",
    preview: "You: hello",
    search: supportFold(`${id} ticket ${id} payouts hello`),
    status: "open",
    statusLabel: "Waiting on Leader Health",
    tone: "waiting",
    priority: "normal",
    unread: false,
    createdAt: new Date(now - day).toISOString(),
    updatedAt: new Date(now - day).toISOString(),
    created: "Dec 2",
    updated: "Dec 2",
    messages: 1,
    ...patch,
  };
}

function state(patch: Partial<SupportTableState> = {}): SupportTableState {
  return { ...SUPPORT_TABLE_DEFAULT, ...patch };
}

test("table state reads known values and falls back on anything else", () => {
  const params = new URLSearchParams("filter=closed&q=%20%20late%20%20payout%20&created=30d&urgency=urgent&sort=oldest");
  assert.deepEqual(supportTableState((key) => params.get(key)), { filter: "closed", q: "late payout", created: "30d", urgency: "urgent", sort: "oldest" });
  const junk = new URLSearchParams("filter=nope&created=2d&urgency=extreme&sort=random");
  assert.deepEqual(supportTableState((key) => junk.get(key)), SUPPORT_TABLE_DEFAULT);
  assert.equal(supportTableState(() => "x".repeat(300)).q.length, 100);
  assert.equal(supportTableState(() => ["array"]).q, "");
});

test("links only carry values that differ from the default", () => {
  assert.deepEqual(supportTableParams(SUPPORT_TABLE_DEFAULT), {});
  assert.equal(supportTableHref("/s", SUPPORT_TABLE_DEFAULT), "/s");
  assert.equal(supportTableHref("/s", state({ filter: "all", q: "a&b" }), { ticket: "T1" }), "/s?filter=all&q=a%26b&ticket=T1");
  assert.equal(supportTableHref("/s", state(), { new: "1" }), "/s?new=1");
  assert.equal(supportTableFiltered(state()), false);
  assert.equal(supportTableFiltered(state({ sort: "oldest" })), false);
  assert.equal(supportTableFiltered(state({ urgency: "low" })), true);
});

test("search matches every word, ignores case and accents", () => {
  const ticket = row("A1", { search: supportFold("a1 Late payout for Café promo screen-recording.mp4") });
  assert.equal(supportRowMatches(ticket, state({ q: "LATE cafe" }), now), true);
  assert.equal(supportRowMatches(ticket, state({ q: "payout recording.mp4" }), now), true);
  assert.equal(supportRowMatches(ticket, state({ q: "late refund" }), now), false);
  assert.equal(supportRowMatches(ticket, state({ q: "" }), now), true);
});

test("status, created date, and urgency filters combine", () => {
  const fresh = row("F", { createdAt: new Date(now - 2 * day).toISOString(), priority: "urgent" });
  const old = row("O", { createdAt: new Date(now - 40 * day).toISOString(), status: "closed", priority: "urgent" });
  assert.equal(supportRowMatches(fresh, state({ created: "7d" }), now), true);
  assert.equal(supportRowMatches(old, state({ filter: "all", created: "30d" }), now), false);
  assert.equal(supportRowMatches(old, state({ filter: "all", created: "90d" }), now), true);
  assert.equal(supportRowMatches(old, state(), now), false);
  assert.equal(supportRowMatches(fresh, state({ urgency: "low" }), now), false);
  assert.equal(supportRowMatchesExtras(old, state({ urgency: "urgent" }), now), true);
});

test("sorts by attention, activity, creation, and urgency", () => {
  const rows = [
    row("closed-urgent", { status: "closed", priority: "urgent", createdAt: "2026-11-01T00:00:00.000Z", updatedAt: "2026-12-03T00:00:00.000Z" }),
    row("open-low", { priority: "low", createdAt: "2026-11-20T00:00:00.000Z", updatedAt: "2026-11-21T00:00:00.000Z" }),
    row("answered-normal", { status: "answered", createdAt: "2026-11-10T00:00:00.000Z", updatedAt: "2026-11-11T00:00:00.000Z" }),
    row("open-high", { priority: "high", createdAt: "2026-11-15T00:00:00.000Z", updatedAt: "2026-11-16T00:00:00.000Z" }),
  ];
  const ids = (sort: Parameters<typeof sortSupportRows>[1]) => sortSupportRows(rows, sort).map((item) => item.id);
  assert.deepEqual(ids("attention"), ["answered-normal", "open-high", "open-low", "closed-urgent"]);
  assert.deepEqual(ids("updated"), ["closed-urgent", "open-low", "open-high", "answered-normal"]);
  assert.deepEqual(ids("newest"), ["open-low", "open-high", "answered-normal", "closed-urgent"]);
  assert.deepEqual(ids("oldest"), ["closed-urgent", "answered-normal", "open-high", "open-low"]);
  assert.deepEqual(ids("urgency"), ["open-high", "answered-normal", "open-low", "closed-urgent"]);
  assert.equal(rows[0].id, "closed-urgent", "sorting leaves the input order alone");
});

test("unread updates stay in Active and come first until they're read", () => {
  const closedUnread = row("closed-new", { status: "closed", unread: true, updatedAt: "2026-11-01T00:00:00.000Z" });
  const closedRead = row("closed-old", { status: "closed" });
  const openUrgent = row("open-urgent", { priority: "urgent", updatedAt: "2026-12-02T00:00:00.000Z" });
  const answeredUnread = row("answered-new", { status: "answered", unread: true, updatedAt: "2026-11-30T00:00:00.000Z" });
  assert.equal(supportRowMatches(closedUnread, state(), now), true);
  assert.equal(supportRowMatches(closedRead, state(), now), false);
  assert.equal(supportRowMatches(closedUnread, state({ filter: "closed" }), now), true);
  assert.deepEqual(
    sortSupportRows([closedRead, openUrgent, closedUnread, answeredUnread], "attention").map((item) => item.id),
    ["answered-new", "closed-new", "open-urgent", "closed-old"],
  );
});

test("CSV quotes commas and quotes, and keeps formula-like text as text", () => {
  const csv = supportCsv([row("C1", { subject: '=HYPERLINK("x"), now', preview: "Line one\nline two", topic: "+Payouts" })]);
  assert.ok(csv.startsWith("\uFEFFTicket ID,Subject,Topic,Status,Urgency,Created,Last updated,Messages,Latest message\r\n"));
  const line = csv.split("\r\n")[1];
  assert.ok(line.startsWith(`C1,"'=HYPERLINK(""x""), now",'+Payouts,Waiting on Leader Health,Normal,`));
  assert.ok(csv.includes('"Line one\nline two"'));
  assert.ok(csv.endsWith("\r\n"));
});

test("the admin list puts tickets that need a reply first and exports who opened each one", () => {
  const rows = [
    row("waiting", { status: "answered", affiliate: "Ana", updatedAt: "2026-12-02T00:00:00.000Z" }),
    row("needs-reply", { status: "open", affiliate: "Ben", priority: "low", updatedAt: "2026-11-02T00:00:00.000Z" }),
    row("new-reply", { status: "answered", affiliate: "Cy", unread: true, updatedAt: "2026-11-01T00:00:00.000Z" }),
  ];
  assert.deepEqual(
    sortSupportRows(rows, "attention", "admin").map((item) => item.id),
    ["new-reply", "needs-reply", "waiting"],
  );
  const csv = supportCsv([row("A1", { affiliate: "=Ana, Inc." })], undefined, "admin");
  assert.ok(csv.startsWith("\uFEFFTicket ID,Subject,Affiliate,Topic,"));
  assert.ok(csv.split("\r\n")[1].startsWith(`A1,Ticket A1,"'=Ana, Inc.",Payouts,`));
});
