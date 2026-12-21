import assert from "node:assert/strict";
import test from "node:test";
import {
  exactIdMatches,
  facebookStoryMatches,
  googleVideoRows,
  impressionsFor,
  metaAdRows,
  paidViewsWhen,
  snapchatPaidField,
  snapchatPaidViews,
  tiktokSparkRows,
} from "./ads-match";

test("facebook object_story_id matches the saved page post and ignores a different post", () => {
  const rows = metaAdRows({
    data: [
      { creative: { object_story_id: "111_222" }, insights: { data: [{ impressions: "40" }] } },
      { creative: { effective_object_story_id: "111_999" }, insights: { data: [{ impressions: "5" }] } },
    ],
  }).facebook;
  assert.equal(facebookStoryMatches("111_222", "222"), true);
  assert.equal(impressionsFor(rows, (id) => facebookStoryMatches(id, "222")), 40);
  assert.equal(impressionsFor(rows, (id) => facebookStoryMatches(id, "333")), 0);
});

test("instagram source_instagram_media_id matches the saved media id", () => {
  const rows = metaAdRows({
    data: [
      { creative: { source_instagram_media_id: "1789", object_story_id: "111_222" }, insights: { data: [{ impressions: "7" }] } },
      { creative: { source_instagram_media_id: "1790" }, insights: { data: [{ impressions: "3" }] } },
    ],
  }).instagram;
  assert.equal(impressionsFor(rows, (id) => exactIdMatches(id, "1789")), 7);
  assert.equal(impressionsFor(rows, (id) => exactIdMatches(id, "1800")), 0);
});

test("tiktok tiktok_item_id matches a Spark Ad and ignores an uploaded ad", () => {
  const rows = tiktokSparkRows(
    { data: { list: [{ ad_id: "ad-1", tiktok_item_id: "7123456789012345678" }, { ad_id: "ad-2" }] } },
    { data: { list: [{ dimensions: { ad_id: "ad-1" }, metrics: { impressions: "12" } }, { dimensions: { ad_id: "ad-2" }, metrics: { impressions: "99" } }] } },
  );
  assert.equal(rows.length, 1);
  assert.equal(impressionsFor(rows, (id) => exactIdMatches(id, "7123456789012345678")), 12);
  assert.equal(impressionsFor(rows, (id) => exactIdMatches(id, "7000000000000000001")), 0);
});

test("youtube video id matches the video campaign and ignores another video", () => {
  const rows = googleVideoRows([
    { results: [{ video: { id: "abcdefghijk" }, metrics: { impressions: "15" } }] },
    { results: [{ asset: { youtubeVideoAsset: { youtubeVideoId: "zzzzzzzzzzz" } }, metrics: { impressions: "2" } }] },
  ]);
  assert.equal(impressionsFor(rows, (id) => exactIdMatches(id, "abcdefghijk")), 15);
  assert.equal(impressionsFor(rows, (id) => exactIdMatches(id, "shortid")), 0);
});

test("snapchat paid fields stay separate from organic views", () => {
  assert.equal(snapchatPaidField("spotlight"), "SPOTLIGHT_PAID_VIEWS");
  assert.equal(snapchatPaidField("story"), "SNAP_PAID_VIEWS");
  assert.equal(snapchatPaidViews("spotlight", { SPOTLIGHT_VIEWS: 40, SPOTLIGHT_PAID_VIEWS: 9 }), 9);
  assert.equal(snapchatPaidViews("story", { STORY_VIEWS: 8, SNAP_PAID_VIEWS: 0 }), 0);
  assert.equal(snapchatPaidViews("spotlight", { SPOTLIGHT_VIEWS: 40 }), null);
});

test("a missing ads connection stays empty and a connected account with no matching ad is 0", () => {
  assert.equal(paidViewsWhen(false, 40), null);
  assert.equal(paidViewsWhen(true, 0), 0);
  assert.equal(paidViewsWhen(true, 18), 18);
});
