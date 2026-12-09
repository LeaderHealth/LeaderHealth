import assert from "node:assert/strict";
import { test } from "node:test";
import { facebookTrackedCounts, youtubeSocialPosts } from "./social-fetch";
import { approvableCents } from "./payouts";
import { marketingReportFields } from "./marketing";
import { campaignReports, rememberedFacebookPosts, samePublishedPost, selectCampaignPosts, selectFacebookCaption, selectFacebookUpdate, selectTikTokUpdate, type SocialPost } from "./social-match";

const code = "k7mq2n4p";

function post(overrides: Partial<SocialPost> & Pick<SocialPost, "id">): SocialPost {
  return {
    network: "instagram",
    accountId: "ig1",
    accountName: "Ada",
    caption: "",
    links: [],
    permalink: `https://www.instagram.com/p/${overrides.id}/`,
    createdAt: "2026-03-15T00:00:00.000Z",
    impressions: 10,
    reach: 8,
    likes: 3,
    comments: 1,
    shares: 2,
    saves: 4,
    ...overrides,
  };
}

test("a caption with the tracking link matches and a caption without it does not", () => {
  const kept = selectCampaignPosts(
    [
      post({ id: "linked", caption: "See leaderhealth.clinic/?ref=k7mq2n4p", network: "facebook", accountId: "page" }),
      post({ id: "plain", caption: "Morning walk", network: "tiktok", accountId: "tok", permalink: "https://www.tiktok.com/@a/video/1" }),
      post({ id: "source", links: ["https://leaderhealth.clinic/?utm_source=k7mq2n4p"], network: "tiktok", accountId: "tok" }),
    ],
    code,
    [],
  );
  assert.deepEqual(
    kept.map((item) => item.id),
    ["linked", "source"],
  );
});

test("a permalink equal to a submitted proof URL matches and a different URL does not", () => {
  const kept = selectCampaignPosts(
    [
      post({ id: "proof", permalink: "https://www.instagram.com/reel/ABC/" }),
      post({ id: "other", permalink: "https://www.instagram.com/p/OTHER/" }),
    ],
    code,
    ["https://instagram.com/reel/ABC?igsh=1"],
  );
  assert.deepEqual(
    kept.map((item) => item.id),
    ["proof"],
  );
});

test("one media id that matches both checks is counted once", () => {
  const shared = post({
    id: "same",
    caption: "https://leaderhealth.clinic/?ref=k7mq2n4p",
    permalink: "https://www.instagram.com/p/SAME/",
    impressions: 100,
    reach: 80,
    likes: 7,
    comments: 2,
    shares: 1,
    saves: 3,
  });
  const reports = campaignReports({
    code,
    posts: [shared, { ...shared }],
    proofUrls: ["https://www.instagram.com/p/SAME"],
    accounts: [{ network: "instagram", accountId: "ig1", accountName: "Ada" }],
    monthsByAccount: new Map([["instagram:ig1", ["2026-03"]]]),
  });
  assert.equal(reports.length, 1);
  assert.equal(reports[0]?.impressions, 100);
  assert.equal(reports[0]?.reach, 80);
  assert.equal(reports[0]?.likes, 7);
  assert.equal(reports[0]?.comments, 2);
  assert.equal(reports[0]?.shares, 1);
  assert.equal(reports[0]?.saves, 3);
});

test("three tracking-link posts plus one submitted URL are four posts", () => {
  const linked = [1, 2, 3].map((number) =>
    post({
      id: `l${number}`,
      caption: "https://leaderhealth.clinic/?utm_source=k7mq2n4p",
      permalink: `https://www.instagram.com/p/L${number}/`,
    }),
  );
  const submitted = post({ id: "u1", caption: "Check out my new routine! Link in bio.", permalink: "https://www.instagram.com/p/U1/" });
  const kept = selectCampaignPosts(
    [...linked, submitted, { ...linked[0] }],
    code,
    ["https://www.instagram.com/p/U1", "https://www.instagram.com/p/L1/"],
  );
  assert.equal(kept.length, 4);
});

test("a link-in-bio caption is skipped until that post URL is submitted", () => {
  const bio = post({ id: "bio", caption: "Check out my new routine! Link in bio." });
  assert.equal(selectCampaignPosts([bio], code, []).length, 0);
  assert.equal(selectCampaignPosts([bio], code, ["https://www.instagram.com/p/bio/"]).length, 1);
});

test("a Facebook post and a TikTok post in March stay in two sections", () => {
  const reports = campaignReports({
    code,
    posts: [
      post({
        id: "fb",
        network: "facebook",
        accountId: "page",
        accountName: "Page",
        caption: "https://leaderhealth.clinic/?ref=k7mq2n4p",
        impressions: 5,
        reach: 4,
        likes: 1,
        comments: 0,
        shares: 0,
        saves: 0,
      }),
      post({
        id: "tt",
        network: "tiktok",
        accountId: "tok",
        accountName: "Tok",
        links: ["https://leaderhealth.clinic/?ref=k7mq2n4p"],
        permalink: "https://www.tiktok.com/@a/video/1",
        impressions: 9,
        reach: 0,
        likes: 2,
        comments: 1,
        shares: 1,
        saves: 0,
      }),
    ],
    proofUrls: [],
    accounts: [
      { network: "facebook", accountId: "page", accountName: "Page" },
      { network: "tiktok", accountId: "tok", accountName: "Tok" },
    ],
    monthsByAccount: new Map([
      ["facebook:page", ["2026-03"]],
      ["tiktok:tok", ["2026-03"]],
    ]),
  });
  assert.equal(reports.length, 2);
  assert.equal(reports.find((item) => item.network === "facebook")?.impressions, 5);
  assert.equal(reports.find((item) => item.network === "tiktok")?.impressions, 9);
  assert.equal(reports.every((item) => item.spendCents === 0), true);
  const combined = reports.reduce((sum, item) => sum + item.impressions, 0);
  assert.notEqual(reports[0]?.impressions, combined);
});

test("a synced report has no commission and does not change the amount owed", () => {
  const report = marketingReportFields({
    code,
    month: "2026-03",
    network: "instagram",
    accountId: "ig1",
    accountName: "Ada",
    impressions: 10,
    reach: 8,
    likes: 3,
    comments: 1,
    shares: 2,
    saves: 4,
  });
  assert.ok(report);
  assert.equal(report.spendCents, 0);
  assert.equal("commissionCents" in report, false);
  assert.equal("engagement" in report, false);
  assert.equal(approvableCents({ orders: [], payouts: [], code: report.code, period: report.month }), 0);
});

test("a saved TikTok video id updates metrics without a matching permalink", () => {
  const video = post({
    id: "7123456789012345678",
    network: "tiktok",
    accountId: "tok",
    permalink: "https://www.tiktok.com/@a/video/7999999999999999999",
    impressions: 90,
  });
  const match = selectTikTokUpdate({
    videoId: "7123456789012345678",
    postUrl: "https://www.tiktok.com/@a/video/7123456789012345678",
    videos: [video],
  });
  assert.equal(match?.videoId, "7123456789012345678");
  assert.equal(match?.video.impressions, 90);
});

test("the first TikTok permalink match writes the video id", () => {
  const video = post({
    id: "7123456789012345678",
    network: "tiktok",
    accountId: "tok",
    permalink: "https://www.tiktok.com/@leader/video/7123456789012345678",
    impressions: 12,
  });
  const match = selectTikTokUpdate({
    videoId: null,
    postUrl: "https://www.tiktok.com/@leader/video/7123456789012345678/?is_from_webapp=1",
    videos: [video],
  });
  assert.equal(match?.videoId, video.id);
  assert.equal(match?.video.impressions, 12);
});

test("a pasted Facebook link matches the pulled page post", () => {
  const video = post({
    id: "111_222",
    network: "facebook",
    accountId: "111",
    permalink: "https://www.facebook.com/111/posts/222",
    impressions: 40,
  });
  const match = selectFacebookUpdate({
    postUrl: "https://www.facebook.com/leader/posts/222/",
    posts: [video],
  });
  assert.equal(match?.id, "111_222");
  assert.equal(match?.impressions, 40);
  assert.equal(selectFacebookUpdate({ postUrl: "https://www.facebook.com/leader/posts/999/", posts: [video] }), null);
  assert.equal(selectFacebookUpdate({ postUrl: "https://www.facebook.com/watch/?v=222", posts: [video] })?.id, "111_222");
  const pfbid = "pfbid0AdjJUHTFKQ2rc2jrVPR8K5fJMYndYMnQNWpD6CKzfPEK1UcTj1JGHh9xM6oDsaX5l";
  const pagePost = post({
    id: "61597034114756_1",
    network: "facebook",
    accountId: "61597034114756",
    permalink: `https://www.facebook.com/61597034114756/posts/${pfbid}/`,
  });
  assert.equal(selectFacebookUpdate({ postUrl: `https://www.facebook.com/61597034114756/posts/${pfbid}/?mibextid=wwXIfr`, posts: [pagePost] })?.id, pagePost.id);
  assert.equal(selectFacebookUpdate({ postUrl: `https://www.facebook.com/story.php?story_fbid=${pfbid}&id=61597034114756`, posts: [pagePost] })?.id, pagePost.id);
});

test("a Facebook profile stores the views number and keeps viewers separate", () => {
  const counts = facebookTrackedCounts({}, new Map([["post_media_view", 5], ["post_total_media_view_unique", 0]]));
  assert.equal(counts.views, 5);
  assert.equal(counts.reach, 0);
  assert.equal(facebookTrackedCounts({}, new Map([["fb_reels_total_plays", 5]])).views, 5);
});

test("a share link matches the one profile post with the same caption", () => {
  const reel = post({
    id: "100",
    network: "facebook",
    accountId: "profile",
    caption: "Leader Health\n#ad",
    permalink: "https://www.facebook.com/reel/999/",
  });
  const other = post({
    id: "200",
    network: "facebook",
    accountId: "profile",
    caption: "Something else",
    permalink: "https://www.facebook.com/reel/888/",
  });
  const url = "https://www.facebook.com/share/v/1DHwvWEo1M/";
  assert.equal(selectFacebookUpdate({ postUrl: url, posts: [reel, other] }), null);
  assert.equal(selectFacebookCaption({ caption: "Leader Health\n#ad", posts: [reel, other] })?.id, "100");
  assert.equal(selectFacebookCaption({ caption: "Leader Health\n#ad", posts: [reel, { ...reel, id: "101" }] }), null);
});

test("a saved Facebook post stays in the monthly totals after its permalink changes", () => {
  const saved = post({
    id: "111_222",
    network: "facebook",
    accountId: "111",
    accountName: "Page",
    permalink: "https://www.facebook.com/111/posts/222",
    impressions: 40,
    createdAt: "2026-03-15T00:00:00.000Z",
  });
  const refreshed = { ...saved, permalink: "https://www.facebook.com/111/posts/changed", impressions: 55 };
  const posts = rememberedFacebookPosts({
    saved: [saved],
    refreshed: [refreshed],
    feed: [],
    code,
    proofUrls: [saved.permalink],
  });
  assert.equal(posts[0]?.id, "111_222");
  assert.equal(posts[0]?.impressions, 55);
  const dropped = campaignReports({
    code,
    posts,
    proofUrls: [saved.permalink],
    accounts: [{ network: "facebook", accountId: "111", accountName: "Page" }],
    monthsByAccount: new Map([["facebook:111", ["2026-03"]]]),
  });
  assert.equal(dropped[0]?.impressions, 0);
  const kept = campaignReports({
    code,
    posts,
    proofUrls: [],
    accounts: [{ network: "facebook", accountId: "111", accountName: "Page" }],
    monthsByAccount: new Map([["facebook:111", ["2026-03"]]]),
    alreadyMatched: true,
  });
  assert.equal(kept[0]?.impressions, 55);
});

test("a YouTube video stores views, likes, and comments", () => {
  const [video] = youtubeSocialPosts(
    [{
      id: "dQw4w9WgXcQ",
      snippet: { title: "Morning", description: "See https://leaderhealth.clinic/?ref=k7mq2n4p", publishedAt: "2026-11-02T00:00:00.000Z" },
      statistics: { viewCount: "1200", likeCount: "8", commentCount: "2" },
    }],
    { accountId: "channel", accountName: "Ada" },
  );
  assert.equal(video?.network, "youtube");
  assert.equal(video?.impressions, 1200);
  assert.equal(video?.likes, 8);
  assert.equal(video?.comments, 2);
  assert.equal(video?.reach, 0);
  assert.equal(video?.shares, 0);
  assert.equal(video?.saves, 0);
  assert.equal(video?.permalink, "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  assert.deepEqual(video?.links, ["https://leaderhealth.clinic/?ref=k7mq2n4p"]);
});

test("a pasted YouTube link matches the watch URL by video id", () => {
  const id = "dQw4w9WgXcQ";
  const watch = `https://www.youtube.com/watch?v=${id}`;
  const short = `https://youtube.com/shorts/${id}`;
  const shared = `https://youtu.be/${id}?si=share`;
  assert.equal(samePublishedPost(watch, short), true);
  assert.equal(samePublishedPost(shared, watch), true);
  assert.equal(samePublishedPost(watch, "https://www.youtube.com/watch?v=abcdefghijk"), false);
  assert.equal(samePublishedPost(null, watch), false);
  const matched = selectCampaignPosts(
    [post({ id, network: "youtube", permalink: watch, caption: "A video" })],
    code,
    [short],
  );
  assert.equal(matched[0]?.id, id);
});

test("a pasted TikTok link matches the share URL from video.list", () => {
  const pasted = "https://www.tiktok.com/@leader/video/1234567890123456789/?is_from_webapp=1";
  const share = "https://tiktok.com/@leader/video/1234567890123456789";
  assert.equal(samePublishedPost(pasted, share), true);
  assert.equal(samePublishedPost(pasted, "https://www.tiktok.com/@leader/video/9999999999999999999"), false);
  assert.equal(samePublishedPost(null, share), false);
});
