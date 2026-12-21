import assert from "node:assert/strict";
import test from "node:test";
import { parseDarkUgcCreators, parseDarkUgcVideos } from "./darkugc";
import { darkugcLink, defaultScoreboardWindow, researchBrands, researchNoteTextAllowed, researchQueryAllowed, scoreboardWindow } from "./research-record";
import { mapTrybeCreators, mapTrybeScores, mapTrybeSubmissions, trybeReadPath } from "./trybe";

test("a research search stays free of private identifiers", () => {
  assert.equal(researchQueryAllowed("clinic niche"), "clinic niche");
  assert.equal(researchQueryAllowed("patient Jane"), "");
  assert.equal(researchQueryAllowed("order id 4412"), "");
  assert.equal(researchQueryAllowed("a@b.com"), "");
  assert.equal(researchNoteTextAllowed("I lost 30 pounds"), "");
  assert.equal(researchNoteTextAllowed("talking head"), "talking head");
  assert.equal(darkugcLink("https://darkugc.com/video/abc"), "https://darkugc.com/video/abc");
  assert.equal(darkugcLink("https://example.com/video/abc"), "");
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

test("trybe reads stay on the three list endpoints", () => {
  assert.deepEqual([trybeReadPath("creators"), trybeReadPath("submissions"), trybeReadPath("creator_performance")], ["/v1/creators", "/v1/submissions", "/v1/creator_performance"]);
  const creators = mapTrybeCreators({ data: [{ id: "creator_1", name: "Maya", email: "maya@example.com", samples: { fulfilled: 1, overdue: 0 } }] });
  assert.equal(creators[0]?.hasSample, true);
  assert.equal(creators[0]?.overdue, false);
  const videos = mapTrybeSubmissions({ data: [{ id: "submission_abcdef12", creator: { name: "Maya" }, transcript: "Hello", thumbnail_url: "https://cdn.example/t.jpg" }] });
  assert.equal(videos[0]?.trybeId, "abcdef12");
  assert.equal(videos[0]?.transcript, "Hello");
  const scores = mapTrybeScores({ data: [{ creator_id: "creator_1", creator_name: "Maya", spend_cents: 250000, purchases: 4, roas: 1.5 }] });
  assert.equal(scores[0]?.spendCents, 250000);
  assert.equal(scores[0]?.purchases, 4);
  assert.equal(scores[0]?.returnRatio, 1.5);
});

test("darkugc results keep a link and the video metrics", () => {
  const videos = parseDarkUgcVideos({ result: { content: [{ type: "text", text: JSON.stringify({ results: [{ title: "Morning alarm", darkugc_url: "https://darkugc.com/video/1", views: "37M", likes: "1.2M", engagement_rate: 3.3, posted: "2026-04-05", duration_seconds: 25, format_family: "App challenge", platform: "Instagram", brand: "Alarmy", creator: "sleepytabbie" }] }) }] } });
  assert.equal(videos[0]?.title, "Morning alarm");
  assert.equal(videos[0]?.url, "https://darkugc.com/video/1");
  assert.equal(videos[0]?.views, "37M");
  assert.equal(videos[0]?.likes, "1.2M");
  assert.equal(videos[0]?.engagement, "3.3%");
  assert.equal(videos[0]?.length, "25 seconds");
  assert.equal(videos[0]?.shape, "App challenge");
  const creators = parseDarkUgcCreators({ result: { content: [{ type: "text", text: JSON.stringify([{ name: "Maya", profile_url: "https://www.tiktok.com/@maya", brands: ["Manus"] }]) }] } });
  assert.equal(creators[0]?.name, "Maya");
  assert.deepEqual(creators[0]?.brands, ["Manus"]);
});
