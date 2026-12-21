import assert from "node:assert/strict";
import { test } from "node:test";
import { selectTikTokUpdate, type SocialPost } from "./social-match";
import { facebookTrackedCounts, fetchFacebookProfilePosts, givenCount, insightValue, instagramTrackedCounts, readFacebookPost, resolveFacebookWatchUrl, resolveTikTokVideoUrl, settledFacebookWatchUrl, settledTikTokVideoUrl, snapchatAssetId, snapchatCounts, snapchatLifetimeStats, snapchatListedAssets, snapchatPaidCount, snapchatSocialPosts, tiktokVideoCounts, trackedCounts, youtubeCommunityMatch, youtubeStatisticCounts } from "./social-fetch";

function landed(url: string, body = "") {
  const response = new Response(body, { status: 200 });
  Object.defineProperty(response, "url", { value: url });
  return response;
}

const video = "https://www.tiktok.com/@leader/video/7123456789012345678/";

test("a YouTube community bulletin matches its post id and keeps views unset", () => {
  const id = "UgkxCommunityPostId01";
  const match = youtubeCommunityMatch(id, [
    { id: "upload", snippet: { type: "upload", description: "@myleaderhealth #ad" } },
    { id, snippet: { type: "bulletin", title: "Leader Health", description: "@myleaderhealth #ad" } },
  ]);
  assert.equal(match?.id, id);
  assert.equal(match?.caption, "Leader Health\n@myleaderhealth #ad");
  assert.equal("views" in (match ?? {}), false);
  assert.equal(youtubeCommunityMatch(id, [{ id: "dQw4w9WgXcQ", snippet: { type: "upload" } }]), null);
});

test("an fb.watch link follows the redirect to the Page video", async () => {
  const watch = "https://www.facebook.com/watch/?v=1956712979020340&extid=share&ref=sharing";
  const resolved = await resolveFacebookWatchUrl("https://fb.watch/LpcIDSyfdi/", async () => {
    const response = new Response("", { status: 200 });
    Object.defineProperty(response, "url", { value: watch });
    return response;
  });
  assert.equal(resolved, "https://www.facebook.com/watch/?v=1956712979020340");
  assert.equal(settledFacebookWatchUrl("https://fb.watch/LpcIDSyfdi/", { url: "https://www.facebook.com/watch/" }), null);
  assert.equal(settledFacebookWatchUrl("https://www.facebook.com/reel/1234567890/", null), "https://www.facebook.com/reel/1234567890/");
  const shared = await resolveFacebookWatchUrl("https://www.facebook.com/share/v/1DHwvWEo1M/", async () => landed(watch));
  assert.equal(shared, "https://www.facebook.com/watch/?v=1956712979020340");
  const mobile = await resolveFacebookWatchUrl("https://fb.me/Ab12Cd/", async () => landed(watch));
  assert.equal(mobile, "https://www.facebook.com/watch/?v=1956712979020340");
});

test("a short TikTok share link follows the redirect to the video", async () => {
  const resolved = await resolveTikTokVideoUrl("https://vm.tiktok.com/ZSabcd12/", async () => landed("https://www.tiktok.com/@leader/video/7123456789012345678?is_from_webapp=1"));
  assert.equal(resolved, video);
});

test("a TikTok share link that leaves TikTok is ignored", () => {
  assert.equal(settledTikTokVideoUrl("https://vt.tiktok.com/ZSabcd12/", {
    url: "https://example.com/away",
    body: video,
  }), null);
});

test("a resolved TikTok share link matches the listed video", async () => {
  const resolved = await resolveTikTokVideoUrl("https://www.tiktok.com/t/ZSabcd12/", async () => landed(video));
  const listed: SocialPost = {
    id: "7123456789012345678",
    network: "tiktok",
    accountId: "tok",
    accountName: "Leader",
    caption: "@myleaderhealth",
    links: [],
    permalink: "https://www.tiktok.com/@leader/video/7123456789012345678?utm_campaign=tt4d_open_api",
    createdAt: "2026-12-07T00:00:00.000Z",
    impressions: 9,
    reach: 0,
    likes: 2,
    comments: 0,
    shares: 0,
    saves: 0,
  };
  assert.equal(selectTikTokUpdate({ videoId: null, postUrl: resolved, videos: [listed] })?.videoId, listed.id);
});

test("a full TikTok video link is kept without a request", async () => {
  let called = false;
  const resolved = await resolveTikTokVideoUrl("https://www.tiktok.com/@leader/video/7123456789012345678?is_from_webapp=1", async () => {
    called = true;
    throw new Error("no request");
  });
  assert.equal(called, false);
  assert.equal(resolved, video);
});

test("a TikTok page that only names the video in the page is still read", () => {
  assert.equal(settledTikTokVideoUrl("https://vm.tiktok.com/ZSabcd12/", {
    url: "https://www.tiktok.com/login",
    body: '<link rel="canonical" href="https:\\/\\/www.tiktok.com\\/@leader\\/video\\/7123456789012345678">',
  }), video);
});

test("a TikTok share link that cannot be opened stays unresolved", async () => {
  assert.equal(await resolveTikTokVideoUrl("https://vm.tiktok.com/ZSabcd12/", async () => {
    throw new Error("timed out");
  }), null);
});

test("an omitted count stays missing and a sent zero stays zero", () => {
  assert.equal(givenCount(undefined), null);
  assert.equal(givenCount(""), null);
  assert.equal(givenCount(0), 0);
  assert.equal(givenCount("0"), 0);

  const instagram = instagramTrackedCounts({}, new Map());
  assert.equal(instagram.likes, null);
  assert.equal(instagram.comments, null);
  assert.equal(instagramTrackedCounts({ like_count: 0, comments_count: 0 }, new Map([["likes", 4]])).likes, 0);

  const facebook = facebookTrackedCounts({}, new Map());
  assert.equal(facebook.likes, null);
  assert.equal(facebook.comments, null);
  assert.equal(facebook.shares, null);
  assert.equal(facebook.views, null);
  assert.equal(facebookTrackedCounts({
    reactions: { summary: { total_count: 0 } },
    comments: { summary: { total_count: 0 } },
    shares: { count: 0 },
  }, new Map([["post_media_view", 0]])).likes, 0);
  assert.equal(facebookTrackedCounts({}, new Map([["post_impressions", 12]])).views, 12);

  const tiktok = tiktokVideoCounts({});
  assert.equal(tiktok.likes, null);
  assert.equal(tiktok.comments, null);
  assert.equal(tiktok.shares, null);
  assert.equal(tiktok.views, null);
  assert.equal(tiktok.saves, null);
  assert.equal(tiktokVideoCounts({ like_count: 0, comment_count: 0, share_count: 0, view_count: 0 }).likes, 0);

  const youtube = youtubeStatisticCounts({});
  assert.equal(youtube.views, null);
  assert.equal(youtube.likes, null);
  assert.equal(youtube.comments, null);
  assert.equal(youtubeStatisticCounts({ viewCount: "0", likeCount: "", commentCount: "3" }).likes, null);
  assert.equal(youtubeStatisticCounts({ viewCount: "0", likeCount: "0", commentCount: "3" }).likes, 0);
  assert.equal(youtubeStatisticCounts({ viewCount: "0", likeCount: "0", commentCount: "3" }).views, 0);
});

test("an Instagram insight fills a like count the media read left out", () => {
  const filled = instagramTrackedCounts({}, new Map([["likes", 1], ["views", 20]]));
  assert.equal(filled.likes, 1);
  assert.equal(filled.views, 20);
  assert.equal(instagramTrackedCounts({ like_count: 0 }, new Map([["likes", 1]])).likes, 0);
  assert.equal(instagramTrackedCounts({}, new Map([["views", 8]])).likes, null);
  assert.equal(instagramTrackedCounts({}, new Map([["views", 8]])).views, 8);
});

test("a professional Facebook profile is read from the user feed", async () => {
  const urls: string[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = String(input);
    urls.push(url);
    const path = new URL(url).pathname;
    if (path.endsWith("/me")) {
      return Response.json({
        id: "user",
        feed: {
          data: [{
            id: "122_1",
            message: "Leader Health\n#ad",
            permalink_url: "https://www.facebook.com/reel/1",
            created_time: "2026-12-01T00:00:00+0000",
            shares: { count: 1 },
            comments: { summary: { total_count: 2 } },
            reactions: { summary: { total_count: 3 } },
          }],
          paging: { next: "https://graph.facebook.com/v21.0/me/feed?after=cursor" },
        },
      });
    }
    if (path.endsWith("/insights") || path.endsWith("/video_insights")) {
      return Response.json({
        data: [
          { name: "post_media_view", values: [{ value: 5 }] },
          { name: "post_total_media_view_unique", values: [{ value: 0 }] },
        ],
      });
    }
    return Response.json({ data: [] });
  };
  try {
    const posts = await fetchFacebookProfilePosts({ accountId: "profile", accountName: "Leader Angie", accessToken: "token" });
    assert.equal(posts.length, 1);
    assert.equal(posts[0]?.caption, "Leader Health\n#ad");
    assert.equal(posts[0]?.accountName, "Leader Angie");
    assert.equal(posts[0]?.likes, 3);
    assert.equal(posts[0]?.comments, 2);
    assert.equal(posts[0]?.shares, 1);
    const counts = posts[0] ? trackedCounts(posts[0]) : null;
    assert.equal(counts?.views, 5);
    assert.equal(counts?.reach, 0);
    const requested = new URL(urls[0] ?? "");
    assert.equal(requested.pathname, "/v21.0/me");
    assert.match(requested.searchParams.get("fields") ?? "", /^feed\.limit\(100\)\{/);
    assert.equal(urls.some((url) => url.includes("/me/posts") || url.includes("/me/feed")), false);
  } finally {
    globalThis.fetch = original;
  }
});

test("snapchat maps views, shares, favorites, and story replies, and leaves saves uncollected", () => {
  const spotlightId = "W7_EDlXWTBiXAEEniNoMPwAAYaWd5d21yeG92AX_7pp00AX_7ppwFAAAAAA";
  const storyId = "85812fe9-ab0b-41a0-9744-21cb9253b459";
  const listed = snapchatListedAssets("spotlight", {
    spotlights: [{ spotlight: { id: spotlightId, title: "Leader Health", created_at: "2026-12-01T00:00:00.000Z" } }],
  });
  assert.equal(listed[0]?.id, spotlightId);
  assert.equal(listed[0]?.caption, "Leader Health");
  const stats = snapchatLifetimeStats({
    assets: [{
      asset_id: spotlightId,
      timeseries: [{
        fields: [
          { field: { field_name: "SPOTLIGHT_VIEWS" }, stats: [{ dimension_breakdown: "DEFAULT", value: "40" }] },
          { field: { field_name: "SPOTLIGHT_SHARES" }, stats: [{ value: "3" }] },
          { field: { fieldName: "SPOTLIGHT_FAVORITES" }, stats: [{ dimensionBreakdown: "DEFAULT", value: "2" }] },
          { field: { field_name: "REPLIES" }, stats: [{ value: "1" }] },
          { field: { field_name: "SPOTLIGHT_PAID_VIEWS" }, stats: [{ dimension_breakdown: "DEFAULT", value: "9" }] },
        ],
      }],
    }],
  });
  const counts = snapchatCounts("spotlight", stats.get(spotlightId) ?? {});
  assert.equal(counts.views, 40);
  assert.equal(snapchatPaidCount("spotlight", stats.get(spotlightId) ?? {}), 9);
  assert.equal(snapchatPaidCount("story", { STORY_VIEWS: 9, SNAP_PAID_VIEWS: 0 }), 0);
  assert.equal(snapchatPaidCount("story", { STORY_VIEWS: 9 }), null);
  assert.equal(counts.shares, 3);
  assert.equal(counts.likes, 2);
  assert.equal(counts.comments, 1);
  assert.equal(counts.saves, null);
  const story = snapchatCounts("story", { STORY_VIEWS: 9, SHARES: 1, REPLIES: 4, STORY_FAVORITES: 0 });
  assert.equal(story.views, 9);
  assert.equal(story.comments, 4);
  assert.equal(story.likes, 0);
  assert.equal(story.saves, null);
  const [post] = snapchatSocialPosts(listed, stats, { accountId: "profile-1", accountName: "Leader" });
  assert.equal(post?.network, "snapchat");
  assert.equal(post?.impressions, 40);
  assert.equal(post?.permalink, `https://www.snapchat.com/spotlight/${spotlightId}`);
  assert.equal(snapchatAssetId(post?.permalink ?? ""), spotlightId);
  assert.equal(snapchatAssetId(`https://www.snapchat.com/@leader/spotlight/${spotlightId}`), spotlightId);
  assert.equal(snapchatAssetId(`https://www.snapchat.com/@leader/${storyId}`), storyId);
  assert.equal(snapchatAssetId("https://t.snapchat.com/AbC12345"), null);
  assert.equal(snapchatAssetId("https://story.snapchat.com/s/leader"), null);
});

test("an insight total_value is read, and a row with neither number is left out", () => {
  assert.equal(insightValue({ total_value: { value: 9 } }), 9);
  assert.equal(insightValue({ total_value: { value: 0 } }), 0);
  assert.equal(insightValue({ values: [{ value: 4 }] }), 4);
  assert.equal(insightValue({}), null);
  assert.equal(insightValue({ total_value: { value: "no" }, values: [{ value: "no" }] }), null);
});

test("a Facebook insight fills likes and shares the object left out", () => {
  const insights = new Map([["post_reactions_by_type_total", 5], ["post_activity_by_action_type", 2]]);
  const filled = facebookTrackedCounts({}, insights);
  assert.equal(filled.likes, 5);
  assert.equal(filled.shares, 2);
  assert.equal(filled.saves, null);

  const reel = facebookTrackedCounts({}, new Map([["post_video_likes_by_reaction_type", 3], ["post_video_social_actions", 1]]));
  assert.equal(reel.likes, 3);
  assert.equal(reel.shares, 1);

  const sent = facebookTrackedCounts({ reactions: { summary: { total_count: 0 } }, shares: { count: 0 } }, insights);
  assert.equal(sent.likes, 0);
  assert.equal(sent.shares, 0);

  const viewsOnly = facebookTrackedCounts({}, new Map([["post_media_view", 10]]));
  assert.equal(viewsOnly.likes, null);
  assert.equal(viewsOnly.shares, null);
  assert.equal(viewsOnly.views, 10);
});

test("a Facebook reaction breakdown is added up, and an empty breakdown stays missing", () => {
  assert.equal(insightValue({ name: "post_reactions_by_type_total", values: [{ value: { like: 2, love: 1, wow: 0 } }] }), 3);
  assert.equal(insightValue({ name: "post_video_likes_by_reaction_type", values: [{ value: { REACTION_LIKE: 4, REACTION_LOVE: 1 } }] }), 5);
  assert.equal(insightValue({ name: "post_reactions_by_type_total", values: [{ value: {} }] }), null);
  assert.equal(insightValue({ name: "post_activity_by_action_type", values: [{ value: { share: 4, like: 9 } }] }), 4);
  assert.equal(insightValue({ name: "post_video_social_actions", values: [{ value: { SHARE: 1, COMMENT: 2 } }] }), 1);
  assert.equal(insightValue({ name: "post_activity_by_action_type", values: [{ value: { like: 9 } }] }), null);
  assert.equal(insightValue({ name: "post_activity_by_action_type", values: [{ value: {} }] }), null);
  assert.equal(insightValue({ name: "post_clicks_by_type", values: [{ value: { other: 9 } }] }), null);
});

test("a Facebook post is read without a description field, and a video takes likes and shares from its post", async () => {
  const page = { accountId: "1546", accountName: "Leader Page", accessToken: "token", instagramAccountId: null, instagramAccountName: null };
  const original = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    const fields = url.searchParams.get("fields") ?? "";
    const metric = url.searchParams.get("metric") ?? "";
    const path = url.pathname.replace("/v21.0/", "");
    if (path === "1546_222") {
      if (fields.includes("description")) return Response.json({ error: { code: 12, message: "(#12) deprecated" } }, { status: 400 });
      return Response.json({
        id: "1546_222",
        message: "Leader Health",
        permalink_url: "https://www.facebook.com/reel/90000/",
        created_time: "2026-12-16T00:00:00+0000",
        comments: { summary: { total_count: 0 } },
        reactions: { summary: { total_count: 0 } },
      });
    }
    if (path === "90000") {
      if (fields.includes("message")) return Response.json({ error: { code: 100, message: "(#100) Tried accessing nonexisting field (message)" } }, { status: 400 });
      return Response.json({ id: "90000", description: "Leader Health", permalink_url: "/reel/90000/", post_id: "222", comments: { summary: { total_count: 1 } } });
    }
    if (path === "90001") {
      if (fields.includes("message")) return Response.json({ error: { code: 100, message: "(#100) Tried accessing nonexisting field (message)" } }, { status: 400 });
      return Response.json({ id: "90001", description: "Leader Health", permalink_url: "/reel/90001/", comments: { summary: { total_count: 0 } } });
    }
    if (path.endsWith("/video_insights")) {
      const shared = path === "90000/video_insights" && metric === "post_video_social_actions";
      return Response.json({ data: shared ? [{ name: metric, values: [{ value: { SHARE: 2, COMMENT: 1 } }] }] : [] });
    }
    if (path.endsWith("/insights")) {
      if (metric.startsWith("post_media_view")) return Response.json({ data: [{ name: "post_media_view", values: [{ value: 10 }] }] });
      return Response.json({ data: [{ name: metric, values: [{ value: {} }] }] });
    }
    return Response.json({ error: { code: 100, message: "unknown" } }, { status: 400 });
  };
  try {
    const post = await readFacebookPost(page, "1546_222");
    const counts = post ? trackedCounts(post) : null;
    assert.equal(counts?.likes, 0);
    assert.equal(counts?.comments, 0);
    assert.equal(counts?.shares, 0);
    assert.equal(counts?.views, 10);
    assert.equal(counts?.saves, null);

    const video = await readFacebookPost(page, "90000");
    const videoCounts = video ? trackedCounts(video) : null;
    assert.equal(video?.id, "90000");
    assert.equal(videoCounts?.likes, 0);
    assert.equal(videoCounts?.comments, 1);
    assert.equal(videoCounts?.shares, 2);

    const alone = await readFacebookPost(page, "90001");
    const aloneCounts = alone ? trackedCounts(alone) : null;
    assert.equal(aloneCounts?.comments, 0);
    assert.equal(aloneCounts?.likes, null);
    assert.equal(aloneCounts?.shares, null);
  } finally {
    globalThis.fetch = original;
  }
});
