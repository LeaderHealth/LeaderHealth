import assert from "node:assert/strict";
import test from "node:test";
import { axisCount, axisTicks, boardKind, boardPlatform, contentPosts, daySpan, friendlyRange, metricFigure, percentChange, postEngagement, postsIn, rangeLabel, saleDaysIn, saleHistory, salesTotals, storedMetric, sumStored, trafficIn, type SaleDayCount, type SalePeriodRefs, type StatsBoardPost } from "./stats-board";

const posts: StatsBoardPost[] = [
  { id: "a", title: "Labs", platform: "instagram", kind: "Reel", campaign: "Holiday", agreementLabel: "", postedOn: "2026-11-16", views: 100, paidViews: null, likes: 10, comments: 2, shares: 1, saves: 1 },
  { id: "b", title: "Morning", platform: "tiktok", kind: "Video", campaign: "", agreementLabel: "Post 1 · TikTok video", postedOn: "2026-11-10", views: 50, paidViews: 4, likes: 5, comments: 0, shares: 0, saves: 0 },
  { id: "c", title: "Older", platform: "instagram", kind: "Post", campaign: "", agreementLabel: "", postedOn: "2026-10-01", views: 999, paidViews: null, likes: 9, comments: 0, shares: 0, saves: 0 },
  { id: "d", title: "Page", platform: "facebook", kind: "Post", campaign: "", agreementLabel: "", postedOn: "2026-11-12", views: 20, paidViews: 0, likes: 1, comments: 0, shares: 0, saves: 0 },
  { id: "e", title: "Watch", platform: "youtube", kind: "Video", campaign: "", agreementLabel: "", postedOn: "2026-11-12", views: 30, paidViews: null, likes: 2, comments: 0, shares: null, saves: null },
];

test("a stats range keeps this window and the matching posts", () => {
  const days = daySpan("2026-11-16", 7);
  assert.equal(days[0], "2026-11-10");
  assert.equal(days.at(-1), "2026-11-16");
  assert.equal(days.length, 7);
  const current = postsIn(posts, days);
  assert.deepEqual(current.map((post) => post.id), ["a", "b", "d", "e"]);
  assert.deepEqual(postsIn(posts, days, "tiktok").map((post) => post.id), ["b"]);
  assert.deepEqual(postsIn(posts, days, "facebook").map((post) => post.id), ["d"]);
  assert.deepEqual(postsIn(posts, days, "youtube").map((post) => post.id), ["e"]);
  assert.deepEqual(contentPosts(posts, days, "campaign").map((post) => post.id), ["a"]);
  assert.deepEqual(contentPosts(posts, days, "independent").map((post) => post.id), ["b", "d", "e"]);
  assert.equal(sumStored(current.map((post) => post.paidViews)), 4);
  assert.equal(postEngagement(posts[0]), 14);
  assert.equal(percentChange(110, 100), 10);
  assert.equal(percentChange(0, 0), 0);
});

test("paid orders inside the range count together", () => {
  const days: SaleDayCount[] = [
    { day: "2026-11-16", commissioned: true, orders: 1, commissionCents: 1800 },
    { day: "2026-11-12", commissioned: true, orders: 1, commissionCents: 800 },
    { day: "2026-11-14", commissioned: false, orders: 1, commissionCents: 0 },
    { day: "2026-10-01", commissioned: true, orders: 1, commissionCents: 500 },
  ];
  const periods: SalePeriodRefs[] = [
    { period: "2026-11", commissioned: true, orders: 2, commissionCents: 2600, refs: ["one", "two"] },
    { period: "2026-11", commissioned: false, orders: 1, commissionCents: 0, refs: ["plain"] },
    { period: "2026-10", commissioned: true, orders: 1, commissionCents: 500, refs: ["old"] },
  ];
  const span = daySpan("2026-11-16", 7);
  const current = saleDaysIn(days, span);
  assert.deepEqual(salesTotals(current), { orders: 3, commissionCents: 0 });
  assert.deepEqual(saleHistory(periods, days, span), [{ period: "2026-11", orders: 3, commissionCents: 0, refs: ["one", "two", "plain"] }]);
  assert.deepEqual(saleHistory(periods, days, daySpan("2026-11-16", 3)), [{ period: "2026-11", orders: 2, commissionCents: 0, refs: [] }]);
});

test("a missing share or save stays empty and is not counted", () => {
  assert.equal(storedMetric(null), null);
  assert.equal(storedMetric(0), 0);
  assert.equal(sumStored([null, null]), null);
  assert.equal(sumStored([0, null]), 0);
  assert.equal(metricFigure(null), "");
  assert.equal(metricFigure(0), "0");
  assert.equal(postEngagement({ likes: 2, comments: 1, shares: null, saves: null }), 3);
  assert.equal(postEngagement({ likes: 2, comments: 1, shares: 0, saves: 0 }), 3);
  assert.equal(boardPlatform("facebook_reel", "https://example.com/clip"), "facebook");
  assert.equal(boardPlatform("youtube_short", ""), "youtube");
  assert.equal(boardPlatform("snapchat_spotlight", ""), "snapchat");
  assert.equal(boardPlatform("snapchat_story", ""), "snapchat");
  assert.equal(boardPlatform(null, "https://www.snapchat.com/spotlight/W7_EDlXWTBiXAEEniNoMPwAAY"), "snapchat");
  assert.equal(boardPlatform(null, "https://story.snapchat.com/s/leader"), "snapchat");
  assert.equal(boardKind("youtube_short", 1, "youtube"), "Short");
  assert.equal(boardKind("youtube_video", 1, "youtube"), "Video");
  assert.equal(boardKind("youtube_post", 1, "youtube"), "Community post");
  assert.equal(boardKind("facebook_reel", 1, "facebook"), "Reel");
  assert.equal(boardKind("facebook_video", 1, "facebook"), "Video");
});

test("chart axis keeps a half step when the peak is 1", () => {
  assert.equal(axisCount(1), "1");
  assert.equal(axisCount(0.5), "0.5");
  assert.equal(axisCount(0), "0");
});

test("friendly range names whole months and ranges ending today", () => {
  assert.equal(friendlyRange("2026-11-01", "2026-11-30", "2026-12-01"), "November 2026");
  assert.equal(friendlyRange("2026-02-01", "2026-02-28", "2026-12-01"), "February 2026");
  assert.equal(friendlyRange("2026-12-01", "2026-12-01", "2026-12-01"), "Today, Dec 1");
  assert.equal(friendlyRange("2026-12-01", "2026-12-15", "2026-12-15"), "Dec 1 – today");
  assert.equal(friendlyRange("2026-11-03", "2026-11-20", "2026-12-01"), "Nov 3 – Nov 20, 2026");
});

test("a one-day range prints one date and one chart tick", () => {
  assert.equal(rangeLabel("2026-12-01", "2026-12-01"), "Dec 1, 2026");
  assert.equal(rangeLabel("2026-11-01", "2026-11-30"), "Nov 1 – Nov 30, 2026");
  assert.deepEqual(axisTicks(["2026-12-01"]), { start: "2026-12-01", middle: "", end: "" });
  assert.deepEqual(axisTicks(["2026-12-01", "2026-12-02"]), { start: "2026-12-01", middle: "", end: "2026-12-02" });
  assert.deepEqual(axisTicks(["2026-11-01", "2026-11-15", "2026-11-30"]), { start: "2026-11-01", middle: "2026-11-15", end: "2026-11-30" });
});

test("website traffic ignores days outside the range", () => {
  const days = daySpan("2026-11-16", 7);
  assert.deepEqual(
    trafficIn(
      [
        { day: "2026-11-16", clicks: 4, pageViews: 20 },
        { day: "2026-10-01", clicks: 9, pageViews: 90 },
      ],
      days,
    ),
    { clicks: 4, pageViews: 20 },
  );
});
