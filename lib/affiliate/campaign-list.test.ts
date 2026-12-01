import assert from "node:assert/strict";
import { test } from "node:test";
import { blankCampaignRecord } from "./campaign-record";
import { campaignCentsInRange, campaignEarnedCents, campaignFeeCents, campaignListRows, campaignOverviewCounts, campaignPayouts, campaignPostState, campaignVerifiedCount } from "./campaign-list";

function record(patch: Partial<ReturnType<typeof blankCampaignRecord>>) {
  return { ...blankCampaignRecord("Holiday TRT push"), status: "sent" as const, postsRequired: 2, baseAmountCents: 15000, baseMode: "post" as const, startsOn: "2026-11-15", endsOn: "2026-12-31", platforms: ["Instagram"], contentTypes: ["Reel"], assignedCodes: ["aa", "bb"], ...patch };
}

test("campaign list counts joined affiliates, verified posts, and base pay", () => {
  assert.equal(campaignPostState({ contentStatus: "approved", publicationStatus: "tracking_active" }), "verified");
  assert.equal(campaignPostState({ contentStatus: "submitted", publicationStatus: null }), "pending");
  const rows = campaignListRows({
    today: "2026-11-16",
    records: [record({})],
    affiliates: [
      { code: "aa", name: "Angie" },
      { code: "bb", name: "Affiliate B" },
    ],
    posts: [
      { id: "1", code: "aa", campaign: "Holiday TRT push", contentStatus: "approved", publicationStatus: "tracking_active", createdAt: "2026-11-16T00:00:00.000Z" },
      { id: "2", code: "aa", campaign: "Holiday TRT push", contentStatus: "submitted", publicationStatus: null, createdAt: "2026-11-17T00:00:00.000Z" },
    ],
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.status, "active");
  assert.equal(rows[0]?.affiliateLine, "1 of 2 joined");
  assert.equal(rows[0]?.progress, "1 of 2");
  assert.equal(rows[0]?.budgetLabel, "$150");
  assert.equal(rows[0]?.pending, 1);
  assert.equal(rows[0]?.stats[3]?.value, "$0");
  assert.equal(rows[0]?.affiliates[0]?.state, "progress");
  assert.equal(rows[0]?.affiliates[1]?.state, "invited");
  assert.equal(rows[0]?.dates, "Nov 15 – Dec 31, 2026");
});

test("live posts show for every affiliate who posted to the campaign", () => {
  const rows = campaignListRows({
    today: "2026-11-16",
    records: [record({ assignedCodes: [] })],
    affiliates: [{ code: "cc", name: "Cam" }],
    posts: [
      { id: "1", code: "cc", campaign: "holiday trt push", contentStatus: "approved", publicationStatus: "tracking_active", createdAt: "2026-11-10T00:00:00.000Z", postUrl: "https://www.instagram.com/p/abc/", publishedAt: "2026-11-12T15:00:00.000Z", caption: "  Paid   partnership " },
      { id: "2", code: "cc", campaign: "Holiday TRT push", contentStatus: "approved", publicationStatus: "verification_pending", createdAt: "2026-11-11T00:00:00.000Z", postUrl: "javascript:alert(1)" },
      { id: "3", code: "cc", campaign: "Holiday TRT push", contentStatus: "submitted", publicationStatus: null, createdAt: "2026-11-12T00:00:00.000Z" },
    ],
  });
  const row = rows[0];
  assert.deepEqual(
    row?.livePosts.map((post) => [post.id, post.name, post.state, post.url, post.caption, post.published]),
    [
      ["2", "Cam", "published", "", "", ""],
      ["1", "Cam", "verified", "https://www.instagram.com/p/abc/", "Paid partnership", "Nov 12, 2026"],
    ],
  );
  assert.equal(row?.affiliates[0]?.name, "Cam");
  assert.equal(row?.affiliates[0]?.terms, "Not invited · no campaign pay");
  assert.equal(row?.affiliates[0]?.earnedLabel, "$0");
  assert.equal(row?.affiliateLine, "Incomplete · missing invited affiliates");
  assert.equal(row?.status, "sent");
  assert.equal(row?.statusText, "Incomplete");
});

test("a draft stays a draft and a finished window is completed", () => {
  const rows = campaignListRows({
    today: "2026-11-16",
    records: [
      record({ name: "Spring energy", status: "draft", assignedCodes: ["aa"] }),
      record({ name: "Fall wellness", postsRequired: 1, endsOn: "2026-10-30", assignedCodes: ["aa"], baseAmountCents: 10000 }),
    ],
    affiliates: [{ code: "aa", name: "Angie" }],
    posts: [{ id: "9", code: "aa", campaign: "Fall wellness", contentStatus: "approved", publicationStatus: "tracking_active", createdAt: "2026-10-02T00:00:00.000Z" }],
  });
  assert.equal(rows.find((row) => row.name === "Spring energy")?.status, "draft");
  assert.equal(rows.find((row) => row.name === "Fall wellness")?.status, "completed");
  assert.equal(rows.find((row) => row.name === "Fall wellness")?.budgetLabel, "$100");
});

test("accepting a campaign counts as joined and declining does not", () => {
  const rows = campaignListRows({
    today: "2026-11-16",
    records: [record({ responses: [{ code: "aa", status: "accepted" }, { code: "bb", status: "declined" }] })],
    affiliates: [
      { code: "aa", name: "Angie" },
      { code: "bb", name: "Affiliate B" },
    ],
    posts: [],
  });
  assert.equal(rows[0]?.affiliateLine, "1 of 2 joined");
  assert.equal(rows[0]?.status, "active");
  assert.equal(rows[0]?.budgetLabel, "$150");
  assert.equal(rows[0]?.affiliates[0]?.state, "progress");
  assert.equal(rows[0]?.affiliates[1]?.state, "declined");
});

test("campaign pay is the full rate only when every required post is verified", () => {
  assert.equal(campaignFeeCents(2, 1, 200), 0);
  assert.equal(campaignFeeCents(2, 2, 200), 200);
  assert.equal(campaignVerifiedCount([
    { contentStatus: "approved", publicationStatus: "tracking_active", liveFixNote: "Fix the tag." },
    { contentStatus: "approved", publicationStatus: "tracking_active" },
  ]), 1);
  const short = campaignPayouts({
    code: "aa",
    records: [record({})],
    posts: [{ code: "aa", campaign: "Holiday TRT push", contentStatus: "approved", publicationStatus: "tracking_active", publishedAt: "2026-12-02" }],
  });
  assert.equal(short[0]?.earnedCents, 0);
  const done = campaignPayouts({
    code: "aa",
    records: [record({})],
    posts: [
      { code: "aa", campaign: "Holiday TRT push", contentStatus: "approved", publicationStatus: "tracking_active", publishedAt: "2026-12-02" },
      { code: "aa", campaign: "Holiday TRT push", contentStatus: "approved", publicationStatus: "tracking_active", publishedAt: "2026-12-18" },
    ],
  });
  assert.equal(done[0]?.earnedCents, 15000);
  assert.equal(done[0]?.earnedOn, "2026-12-18");
  assert.equal(campaignCentsInRange(short, "2026-12-01", "2026-12-31"), 0);
  assert.equal(campaignCentsInRange(done, "2026-12-01", "2026-12-31"), 15000);
  assert.equal(campaignCentsInRange(done, "2026-11-01", "2026-11-30"), 0);
  const override = campaignPayouts({
    code: "aa",
    records: [record({ affiliatePay: [{ code: "aa", amountCents: 20000 }] })],
    posts: [
      { code: "aa", campaign: "Holiday TRT push", contentStatus: "approved", publicationStatus: "tracking_active", publishedAt: "2026-12-02" },
      { code: "aa", campaign: "Holiday TRT push", contentStatus: "approved", publicationStatus: "tracking_active", publishedAt: "2026-12-18" },
    ],
  });
  assert.equal(override[0]?.earnedCents, 20000);
  assert.equal(campaignEarnedCents(override), 20000);
  const declined = campaignPayouts({
    code: "bb",
    records: [record({ responses: [{ code: "bb", status: "declined" }] })],
    posts: [],
  });
  assert.equal(declined.length, 0);
  assert.equal(campaignCentsInRange(declined, "2026-12-01", "2026-12-31"), 0);
  const undated = campaignPayouts({
    code: "aa",
    records: [record({})],
    posts: [
      { code: "aa", campaign: "Holiday TRT push", contentStatus: "approved", publicationStatus: "tracking_active" },
      { code: "aa", campaign: "Holiday TRT push", contentStatus: "approved", publicationStatus: "tracking_active" },
    ],
  });
  assert.equal(undated[0]?.earnedCents, 15000);
  assert.equal(undated[0]?.earnedOn, "");
  assert.equal(campaignCentsInRange(undated, "2026-12-01", "2026-12-31"), 0);
  assert.equal(campaignEarnedCents(undated), 0);
});

test("the overview counts active campaigns without mixing in views or pay", () => {
  const affiliates = [
    { code: "aa", name: "Angie" },
    { code: "bb", name: "Affiliate B" },
  ];
  const rows = campaignListRows({
    today: "2026-11-16",
    records: [record({}), record({ name: "Spring energy", assignedCodes: ["bb"], responses: [] })],
    affiliates,
    posts: [
      { id: "1", code: "aa", campaign: "Holiday TRT push", contentStatus: "approved", publicationStatus: "tracking_active", createdAt: "2026-11-16T00:00:00.000Z", publishedAt: "2026-11-16" },
    ],
  });
  const counts = campaignOverviewCounts(rows);
  assert.equal(counts.active, 1);
  assert.equal(counts.waiting, 1);
  assert.equal(counts.joined, 1);
  assert.equal(counts.invited, 2);
  assert.equal(counts.verified, 1);
  assert.equal(counts.required, 2);
});

test("a sent campaign with blank dates and no invitees is Incomplete", () => {
  const rows = campaignListRows({
    today: "2026-12-01",
    records: [record({ name: "Launch", startsOn: "", endsOn: "", assignedCodes: [], postsRequired: 0, baseAmountCents: 0, platforms: [], contentTypes: [] })],
    affiliates: [],
    posts: [],
  });
  assert.equal(rows[0]?.status, "sent");
  assert.equal(rows[0]?.statusText, "Incomplete");
  assert.equal(rows[0]?.dates, "Incomplete · missing start date and end date");
  assert.equal(rows[0]?.affiliateLine, "Incomplete · missing invited affiliates");
  assert.equal(rows[0]?.progress, "Incomplete");
});
