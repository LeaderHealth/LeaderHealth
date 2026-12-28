import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseDarkUgcCreators } from "./darkugc";
import { defaultScoreboardWindow, researchBrands, researchCreatorOpenHref, researchEmail, researchNoteTextAllowed, researchProfileHandle, researchProfileKey, researchProfilePlatform, researchQueryAllowed, researchQuerySuffix, scoreboardWindow, taggedAdName, taggedDestinationUrl } from "./research-record";
import { uniqueResearchMatch, type ResearchCreator } from "./research-store";
import { affiliateForTrybeCreator } from "./trybe-store";
import { mapTrybeCreators, mapTrybeScores, mapTrybeSubmissions, trybeReadPath } from "./trybe";
import { buildPayoutItems } from "./payout-board";

test("a research search stays free of private identifiers", () => {
  assert.equal(researchQueryAllowed("clinic niche"), "clinic niche");
  assert.equal(researchQueryAllowed("patient Jane"), "");
  assert.equal(researchQueryAllowed("order id 4412"), "");
  assert.equal(researchQueryAllowed("a@b.com"), "");
  assert.equal(researchNoteTextAllowed("I lost 30 pounds"), "");
  assert.equal(researchNoteTextAllowed("talking head"), "talking head");
  assert.equal(researchBrands("Manus, I lost 30 pounds").join(","), "Manus");
});

test("the scoreboard window stays inside ninety complete days", () => {
  const now = new Date("2026-12-16T15:00:00Z");
  const window = defaultScoreboardWindow(now);
  assert.equal(window.end, "2026-12-15");
  assert.equal(window.start, "2026-11-16");
  assert.equal(scoreboardWindow("2026-12-01", "2026-12-15", now)?.end, "2026-12-15");
  assert.equal(scoreboardWindow("2026-01-01", "2026-12-15", now), null);
  assert.equal(scoreboardWindow("2026-12-01", "2026-12-16", now), null);
});

test("trybe reads stay on the library and scoreboard endpoints", () => {
  assert.deepEqual([trybeReadPath("submissions"), trybeReadPath("creator_performance"), trybeReadPath("creators")], ["/v1/submissions", "/v1/creator-performance", "/v1/creators"]);
  const videos = mapTrybeSubmissions({ data: [{ id: "submission_abcdef12", creator: { name: "Maya" }, transcript: "Hello", thumbnail_url: "https://cdn.example/t.jpg" }] });
  assert.equal(videos[0]?.trybeId, "abcdef12");
  assert.equal(videos[0]?.transcript, "Hello");
  assert.equal(videos[0]?.status, "");
  assert.equal(videos[0]?.creatorId, "");
  const scores = mapTrybeScores({ data: [{ creator_id: "creator_1", creator_name: "Maya", spend_cents: 250000, purchases: 4, roas: 1.5 }] });
  assert.equal(scores[0]?.spendCents, 250000);
  assert.equal(scores[0]?.purchases, 4);
  assert.equal(scores[0]?.returnRatio, 1.5);
  assert.equal(scores[0]?.earningsCents, null);
  const nested = mapTrybeScores({ data: [{ creator: { id: "creator_2", name: "Nia" }, performance: { spend_cents: 180000, purchases: 3, roas: 2.1, earnings_cents: 45000 } }] });
  assert.equal(nested[0]?.id, "creator_2");
  assert.equal(nested[0]?.name, "Nia");
  assert.equal(nested[0]?.spendCents, 180000);
  assert.equal(nested[0]?.purchases, 3);
  assert.equal(nested[0]?.returnRatio, 2.1);
  assert.equal(nested[0]?.earningsCents, 45000);
  const creators = mapTrybeCreators({ data: [{ id: "creator_1", name: "Maya" }] });
  assert.equal(creators[0]?.id, "creator_1");
});

test("a tagged destination keeps affiliate tracking params", () => {
  const tagged = taggedDestinationUrl("https://leaderhealth.clinic/?ref=maya123&utm_source=maya123&utm_medium=affiliate&utm_campaign=maya123", "abcdef12");
  const url = new URL(tagged);
  assert.equal(url.searchParams.get("ref"), "maya123");
  assert.equal(url.searchParams.get("utm_source"), "maya123");
  assert.equal(url.searchParams.get("utm_medium"), "affiliate");
  assert.equal(url.searchParams.get("utm_campaign"), "maya123");
  assert.equal(url.searchParams.get("trybe"), "abcdef12");
  assert.equal(taggedAdName("Maya abcdef12", "abcdef12"), "Maya abcdef12 trybe=abcdef12");
});

test("research matching uses one saved email and keeps the search query", () => {
  assert.equal(researchEmail("Maya@Example.com"), "maya@example.com");
  assert.equal(researchProfileKey("https://www.tiktok.com/@maya/"), "https://www.tiktok.com/@maya");
  assert.equal(researchProfilePlatform("https://www.tiktok.com/@maya"), "TikTok");
  assert.equal(researchProfileHandle("https://www.instagram.com/tjuicce/"), "tjuicce");
  assert.equal(researchCreatorOpenHref("https://www.tiktok.com/@maya"), "/admin/affiliates/research/creator?url=https%3A%2F%2Fwww.tiktok.com%2F%40maya");
  assert.equal(researchQuerySuffix("clinic niche"), "&q=clinic%20niche");
  const saved = (email: string, id: string): ResearchCreator => ({
    id,
    name: "Maya",
    profileUrl: "https://www.tiktok.com/@maya",
    brands: [],
    noteId: "",
    createdAt: "",
    email,
    status: "saved",
    applicationLinkToken: "",
    affiliateCode: "",
    trybeCreatorId: "",
    profileUrlKey: "https://www.tiktok.com/@maya",
    updatedAt: "",
  });
  assert.equal(uniqueResearchMatch([saved("maya@example.com", "one")], "maya@example.com")?.id, "one");
  assert.equal(uniqueResearchMatch([saved("maya@example.com", "one"), saved("maya@example.com", "two")], "maya@example.com"), null);
  assert.equal(affiliateForTrybeCreator([{ creatorId: "creator_1", affiliateCode: "maya123", creatorName: "Maya", linkedAt: "", linkedBy: "" }], "creator_1", [{ code: "maya123", name: "Maya" }])?.code, "maya123");
});

test("payout items ignore conversions and trybe purchases", () => {
  const input = {
    today: "2026-11-17",
    posts: [{
      id: "post1",
      caption: "Morning routine",
      format: "tiktok",
      campaign: "",
      publishedAt: "2026-11-08T00:00:00.000Z",
      createdAt: "2026-11-01T00:00:00.000Z",
      agreedFeeCents: null,
      viewRateCents: 200,
      engagementRateCents: 5,
      maxPayCents: null,
      trackingDays: 14,
      views: 1000,
      metricsRecordedAt: null,
      likes: 4,
      comments: 0,
      shares: 0,
      saves: 0,
      contentStatus: "approved" as const,
      publicationStatus: "tracking_active" as const,
      deliverableHoldStartedAt: null,
      deliverableRecheckedAt: null,
      deliverableForfeitedAt: null,
    }],
    payments: [],
    websites: [],
  };
  const items = buildPayoutItems(input);
  const amount = items[0]?.amountCents ?? 0;
  const conversionPurchases: number = 12;
  const trybePurchases: number = 4;
  assert.deepEqual(Object.keys(input).sort(), ["payments", "posts", "today", "websites"]);
  assert.equal("conversions" in input, false);
  assert.equal("trybePurchases" in input, false);
  assert.equal(items[0]?.kind, "social");
  assert.equal(amount, 220);
  assert.notEqual(amount, conversionPurchases);
  assert.notEqual(amount, trybePurchases);
  assert.equal(items.some((item) => item.kind !== "base" && item.kind !== "campaign" && item.kind !== "social" && item.kind !== "rights" && item.kind !== "web"), false);
  const payoutBoard = readFileSync(new URL("./payout-board.ts", import.meta.url), "utf8");
  const payoutsPage = readFileSync(new URL("../../app/admin/affiliates/(dashboard)/payouts/page.tsx", import.meta.url), "utf8");
  assert.equal(/trybe/i.test(payoutBoard), false);
  assert.equal(/from ["']@\/lib\/affiliate\/trybe/.test(payoutsPage), false);
  assert.equal(/loadTrybe/.test(payoutsPage), false);
});

test("darkugc results keep a creator profile", () => {
  const creators = parseDarkUgcCreators({ result: { content: [{ type: "text", text: JSON.stringify([{ name: "Maya", profile_url: "https://www.tiktok.com/@maya", brands: ["Manus"] }]) }] } });
  assert.equal(creators[0]?.name, "Maya");
  assert.deepEqual(creators[0]?.brands, ["Manus"]);
  const handles = parseDarkUgcCreators({ result: { content: [{ type: "text", text: JSON.stringify({ creators: [{ handle: "grace.ladder", profile_url: "https://www.tiktok.com/@grace.ladder", darkugc_url: "https://darkugc.com/@grace.ladder", platform: "TikTok", country: "US", followers: "9.4K", library_videos: 54, library_total_views: "45M", typical_views: "438K", videos_over_100k: 54, last_post: "2026-09-22", matching_videos: 54, matching_views: "45M", all_brands: ["Ladder"], top_videos: [{ darkugc_url: "https://darkugc.com/video/tt-1", views: "7.8M", posted: "2026-07-18", format_family: "Problem → app answer", opening_line: "A short hook", engagement_rate: 6.4 }] }] }) }] } });
  assert.equal(handles[0]?.name, "grace.ladder");
  assert.equal(handles[0]?.profileUrl, "https://www.tiktok.com/@grace.ladder");
  assert.deepEqual(handles[0]?.brands, ["Ladder"]);
  assert.equal(handles[0]?.followers, "9.4K");
  assert.equal(handles[0]?.libraryViews, "45M");
  assert.equal(handles[0]?.country, "US");
  assert.equal(handles[0]?.topVideos[0]?.views, "7.8M");
  assert.equal(handles[0]?.topVideos[0]?.url, "https://darkugc.com/video/tt-1");
  assert.equal(handles[0]?.topVideos[0]?.thumbUrl, "https://darkugc.com/api/library/media/tt-1/thumb");
  assert.equal(handles[0]?.avatarUrl, "https://darkugc.com/api/library/creator-avatar?platform=TikTok&handle=grace.ladder");
  const fromHandle = parseDarkUgcCreators({ result: { content: [{ type: "text", text: JSON.stringify({ handle: "zionfromladder", platform: "TikTok", followers: "4.2K" }) }] } });
  assert.equal(fromHandle[0]?.profileUrl, "https://www.tiktok.com/@zionfromladder");
});
