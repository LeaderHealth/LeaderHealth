import assert from "node:assert/strict";
import { test } from "node:test";
import { applyLivePostCounts, socialWindowTotals } from "./live-metrics";
import {
  DISCLOSURE_LINE,
  MANUAL_REPORT_MS,
  PostReviewError,
  REPORT_WINDOW_MS,
  appendContentRevision,
  assignedCampaignName,
  campaignChangeAllowed,
  canPasteLiveUrl,
  keepsPublishedOnNote,
  liveFixFollowUp,
  BRAND_TAG,
  FACEBOOK_PAGE_URL,
  captionHasBrandTag,
  captionHasDisclosure,
  captionHasFacebookPage,
  captionIssue,
  contentStatusLabel,
  instagramCheckCopy,
  instagramLinkChecks,
  instagramPostUrl,
  matchInstagramPost,
  storedMediaMatchesLink,
  manualReportDue,
  metricLinesForFormat,
  snapchatPaidMetricLine,
  networkConnectedForPost,
  applyLiveMetricTick,
  connectionMissedCheck,
  postsDueForMetricRefresh,
  nextContentStatus,
  postMetricFields,
  proposedPublishDate,
  publicationAfterApproval,
  formatReviewNote,
  adminRequestLog,
  nextAdminRequests,
  reviewableStatus,
  revisionOnResubmit,
  verificationFailureNote,
  connectedLinkStaysWithAffiliate,
  liveHistoryLabel,
} from "./post-review";
import { awaitsManualLinkCheck } from "./post-format";

const code = "qhwax57x";
const link = "https://leaderhealth.clinic/?ref=qhwax57x&utm_source=qhwax57x&utm_medium=affiliate";

test("a note keeps the break before a saved reply", () => {
  assert.equal(
    formatReviewNote("not good\n\nPlease remove the treatment claim. We can’t make treatment claims in affiliate posts."),
    "not good\n\nPlease remove the treatment claim. We can’t make treatment claims in affiliate posts.",
  );
  assert.equal(
    formatReviewNote("not goodPlease remove the treatment claim. We can’t make treatment claims in affiliate posts."),
    "not good\n\nPlease remove the treatment claim. We can’t make treatment claims in affiliate posts.",
  );
});

test("each admin request stays in the log", () => {
  const first = nextAdminRequests([], "", null, "", { note: "yhfgvhy", at: "2026-11-27T22:00:00.000Z", by: "help@myleaderhealth.com" });
  assert.deepEqual(first, [{ note: "yhfgvhy", at: "2026-11-27T22:00:00.000Z", by: "help@myleaderhealth.com" }]);
  const second = nextAdminRequests(first, "yhfgvhy", "2026-11-27T22:00:00.000Z", "help@myleaderhealth.com", {
    note: "Please remove the treatment claim.",
    at: "2026-11-27T22:30:00.000Z",
    by: "help@myleaderhealth.com",
  });
  assert.equal(second.length, 2);
  assert.equal(second[0]?.note, "yhfgvhy");
  assert.equal(second[1]?.note, "Please remove the treatment claim.");
  const open = adminRequestLog([], "yhfgvhy", "2026-11-27T22:00:00.000Z", "help@myleaderhealth.com");
  assert.equal(open.length, 1);
  assert.equal(adminRequestLog(second, "Please remove the treatment claim.", "2026-11-27T22:30:00.000Z", "help@myleaderhealth.com").length, 2);
});

test("content review moves only from the allowed status", () => {
  assert.equal(nextContentStatus("submitted", "approve"), "approved");
  assert.equal(nextContentStatus("submitted", "request"), "revision_requested");
  assert.equal(nextContentStatus("submitted", "reject"), "rejected");
  assert.equal(nextContentStatus("revision_requested", "revise"), "submitted");
  assert.equal(nextContentStatus("submitted", "revise"), "submitted");
  assert.equal(nextContentStatus("withdrawn", "revise"), null);
  assert.equal(nextContentStatus("approved", "approve"), null);
  assert.equal(nextContentStatus("rejected", "revise"), null);
  assert.equal(nextContentStatus("revision_requested", "approve"), null);
  assert.equal(reviewableStatus("approved", "request"), true);
  assert.equal(reviewableStatus("approved", "reject"), true);
  assert.equal(reviewableStatus("approved", "approve"), false);
  assert.equal(reviewableStatus("rejected", "request"), false);
  assert.equal(reviewableStatus("withdrawn", "reject"), false);
  assert.equal(publicationAfterApproval("submitted"), "awaiting_publication");
  assert.equal(publicationAfterApproval("approved"), null);
  assert.equal(canPasteLiveUrl("approved", "awaiting_publication"), true);
  assert.equal(canPasteLiveUrl("approved", "verification_failed"), true);
  assert.equal(canPasteLiveUrl("approved", "tracking_active"), false);
  assert.equal(canPasteLiveUrl("submitted", null), false);
  assert.equal(keepsPublishedOnNote("approved", "tracking_active"), true);
  assert.equal(keepsPublishedOnNote("approved", "verification_failed"), true);
  assert.equal(keepsPublishedOnNote("approved", "verification_pending"), true);
  assert.equal(keepsPublishedOnNote("approved", "awaiting_publication"), false);
  assert.equal(keepsPublishedOnNote("submitted", null), false);
  assert.deepEqual(liveFixFollowUp("verification_pending", "Remove the claim."), { publicationStatus: "tracking_active" });
  assert.deepEqual(liveFixFollowUp("verification_failed", "Remove the claim."), { publicationStatus: "tracking_active" });
  assert.deepEqual(liveFixFollowUp("tracking_active", "Remove the claim."), {});
  assert.deepEqual(liveFixFollowUp("verification_pending", ""), {});
  assert.equal(storedMediaMatchesLink(null, "https://www.instagram.com/p/OLDPOST/"), true);
  assert.equal(storedMediaMatchesLink("https://www.instagram.com/reel/NEWPOST/", "https://www.instagram.com/reel/NEWPOST/"), true);
  assert.equal(storedMediaMatchesLink("https://www.instagram.com/p/NEWPOST/", "https://www.instagram.com/p/OLDPOST/"), false);
  assert.equal(contentStatusLabel("submitted"), "In review");
  assert.equal(contentStatusLabel("revision_requested"), "Changes requested");
  assert.equal(contentStatusLabel("withdrawn"), "Withdrawn");
  assert.equal(contentStatusLabel("draft"), "Draft");
  const missingTag = verificationFailureNote("missing_tag");
  assert.equal(instagramLinkChecks("tracking_active", "").every((item) => item.state === "pass"), true);
  assert.equal(instagramLinkChecks("verification_failed", missingTag).at(-1)?.state, "fail");
  assert.equal(instagramCheckCopy("verification_failed", missingTag).headline, "The caption needs @myleaderhealth");
  assert.equal(instagramLinkChecks("verification_failed", verificationFailureNote("not_connected")).length, 0);
});

test("an Instagram post or reel link is accepted", () => {
  assert.equal(instagramPostUrl("https://www.instagram.com/p/AbC123_de/"), "https://www.instagram.com/p/AbC123_de/");
  assert.equal(instagramPostUrl("https://instagram.com/reel/AbC123_de/?igsh=1"), "https://www.instagram.com/reel/AbC123_de/");
  assert.equal(instagramPostUrl("http://www.instagram.com/p/AbC123_de/"), "https://www.instagram.com/p/AbC123_de/");
  assert.equal(instagramPostUrl("https://www.instagram.com/stories/leader/1234567890/"), null);
  assert.equal(instagramPostUrl("https://example.com/p/AbC123_de/"), null);
});

test("a caption tracks with the brand tag, and the sponsorship line and tracking link are optional", () => {
  const caption = `${BRAND_TAG}\n#ad`;
  assert.equal(captionHasDisclosure(`  paid partnership with leader health  `), true);
  assert.equal(captionHasDisclosure("Thanks for watching"), false);
  assert.equal(captionHasBrandTag("Tag @MyLeaderHealth in the caption"), true);
  assert.equal(captionHasBrandTag("Thanks for watching"), false);
  assert.equal(captionIssue(caption), null);
  assert.equal(captionIssue(`${BRAND_TAG}`), "disclosure");
  assert.equal(captionIssue(`${BRAND_TAG}\n#ads`), "disclosure");
  assert.equal(captionIssue(`${BRAND_TAG}\n#AD`), null);
  assert.equal(captionIssue(`${DISCLOSURE_LINE}\n${link}`), "tag");
  assert.equal(captionIssue(`${DISCLOSURE_LINE}\n${BRAND_TAG}`), "disclosure");
  assert.equal(captionIssue(`${DISCLOSURE_LINE}\n${FACEBOOK_PAGE_URL}`, "facebook_post"), "disclosure");
  assert.equal(captionIssue(`${FACEBOOK_PAGE_URL}\n#ad`, "facebook_post"), null);
  assert.equal(captionIssue("Leader Health\n#ad", "facebook_reel"), null);
  assert.equal(captionIssue("See profile.php?id=61565482605064\n#ad", "facebook_reel"), null);
  assert.equal(captionHasFacebookPage("no link", ["61565482605064"]), true);
  assert.equal(captionIssue(`${DISCLOSURE_LINE}\n#ad`, "facebook_video"), "tag");
  assert.equal(captionIssue(`${BRAND_TAG} ${DISCLOSURE_LINE}\n#ad`, "facebook_story"), "tag");
  assert.equal(captionIssue("Thanks for watching\n#ad", "facebook_post"), "tag");
  assert.equal(captionIssue(`${DISCLOSURE_LINE}\n${link}\n#ad`, "instagram_reel"), "tag");
  assert.equal(captionIssue(caption, "instagram_post"), null);
  const facebookMiss = verificationFailureNote("missing_tag", "facebook_post");
  assert.match(facebookMiss, /At least one is required/);
  assert.match(facebookMiss, /61565482605064/);
  assert.equal(connectedLinkStaysWithAffiliate(verificationFailureNote("not_found")), true);
  assert.equal(connectedLinkStaysWithAffiliate(verificationFailureNote("missing_disclosure")), true);
  assert.equal(connectedLinkStaysWithAffiliate(verificationFailureNote("unavailable")), true);
  assert.equal(connectedLinkStaysWithAffiliate(verificationFailureNote("not_connected")), false);
  assert.equal(liveHistoryLabel("instagram_reel", `${BRAND_TAG} #ad`), "Live. @myleaderhealth found");
  assert.equal(liveHistoryLabel("facebook_reel", "Leader Health\n#ad"), "Live on Facebook");
  assert.equal(liveHistoryLabel("facebook_reel", "Leader Health\n#ad").includes("@myleaderhealth"), false);
  assert.equal(liveHistoryLabel("tiktok", "Thanks for watching"), "Live on TikTok");
  assert.equal(awaitsManualLinkCheck("instagram_story"), true);
  assert.equal(awaitsManualLinkCheck("facebook_story"), true);
  assert.equal(instagramCheckCopy("verification_failed", facebookMiss).headline, "The caption needs the Leader Health Facebook page");
  assert.equal(instagramCheckCopy("verification_failed", verificationFailureNote("missing_disclosure")).headline, "The caption needs #ad");
  assert.equal(instagramLinkChecks("verification_failed", verificationFailureNote("missing_disclosure")).at(-1)?.label, "#ad in caption");
  assert.equal(instagramLinkChecks("verification_failed", verificationFailureNote("missing_disclosure")).at(-1)?.state, "fail");
  assert.equal(instagramLinkChecks("verification_failed", facebookMiss, "Facebook").at(-1)?.label, "Leader Health Facebook page");
  assert.equal(instagramLinkChecks("verification_failed", facebookMiss, "Facebook").at(-1)?.state, "fail");
});

test("a matched Instagram caption stores engagement and not pay", () => {
  const match = matchInstagramPost("https://www.instagram.com/reel/AbC123_de/", code, [
    {
      id: "17890000000000001",
      permalink: "https://www.instagram.com/p/AbC123_de/",
      caption: `${BRAND_TAG} #ad`,
      likes: 4,
      comments: 1,
      shares: null,
      saves: 0,
      reach: 20,
      views: null,
    },
  ]);
  assert.equal(match.ok, true);
  if (!match.ok) return;
  const fields = postMetricFields(match.metrics);
  assert.deepEqual(fields, { likes: 4, comments: 1, shares: null, saves: 0, reach: 20, views: null });
  const keys = Object.keys(fields);
  for (const blocked of ["commissionMode", "commissionPercent", "commissionFixedCents", "approvableCents", "earnedCents", "paidCents"]) {
    assert.equal(keys.includes(blocked), false);
  }
  assert.equal(
    matchInstagramPost("https://www.instagram.com/p/Missing01/", code, []).ok,
    false,
  );
  const savedDisclosure = matchInstagramPost("https://www.instagram.com/p/AbC123_de/", code, [
    {
      id: "17890000000000001",
      permalink: "https://www.instagram.com/p/AbC123_de/",
      caption: BRAND_TAG,
      likes: 0,
      comments: 0,
      shares: null,
      saves: null,
      reach: null,
      views: null,
    },
  ], `${BRAND_TAG}\n#ad`);
  assert.equal(savedDisclosure.ok, true);
  const missingDisclosure = matchInstagramPost("https://www.instagram.com/p/AbC123_de/", code, [
    {
      id: "17890000000000001",
      permalink: "https://www.instagram.com/p/AbC123_de/",
      caption: BRAND_TAG,
      likes: 0,
      comments: 0,
      shares: null,
      saves: null,
      reach: null,
      views: null,
    },
  ]);
  assert.equal(missingDisclosure.ok, false);
  if (!missingDisclosure.ok) assert.equal(missingDisclosure.reason, "missing_disclosure");
  const untagged = matchInstagramPost("https://www.instagram.com/reel/AbC123_de/", code, [
    {
      id: "17890000000000001",
      permalink: "https://www.instagram.com/reel/AbC123_de/",
      caption: `${DISCLOSURE_LINE} ${link}`,
      likes: 0,
      comments: 0,
      shares: null,
      saves: null,
      reach: null,
      views: null,
    },
  ]);
  assert.equal(untagged.ok, false);
  if (!untagged.ok) assert.equal(untagged.reason, "missing_tag");
});

test("a recent check is still due for a refresh", () => {
  const recent = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  const live = {
    publicationStatus: "tracking_active" as const,
    format: "instagram_reel" as const,
    instagramMediaId: "1234567890",
    tiktokVideoId: null,
    postUrl: "https://www.instagram.com/reel/Dgp3bMJPMCY/",
    metricsCheckedAt: recent,
  };
  const due = postsDueForMetricRefresh([
    live,
    { ...live, format: "instagram_story" as const, instagramMediaId: null },
    { ...live, publicationStatus: "awaiting_publication" as const, instagramMediaId: "999" },
    ...Array.from({ length: 8 }, (_, index) => ({ ...live, instagramMediaId: String(1000 + index) })),
  ], 8);
  assert.equal(due[0]?.metricsCheckedAt, recent);
  assert.equal(due.some((post) => post.format === "instagram_story"), false);
  const spotlight = { ...live, format: "snapchat_spotlight" as const, instagramMediaId: null, postUrl: "https://www.snapchat.com/spotlight/W7_EDlXWTBiXAEEniNoMPwAAY" };
  const snapStory = { ...live, format: "snapchat_story" as const, instagramMediaId: null, postUrl: "https://www.snapchat.com/@leader/85812fe9-ab0b-41a0-9744-21cb9253b459" };
  const snapDue = postsDueForMetricRefresh([spotlight, snapStory, { ...live, format: "instagram_story" as const, instagramMediaId: null }], 8);
  assert.equal(snapDue.some((post) => post.format === "snapchat_spotlight"), true);
  assert.equal(snapDue.some((post) => post.format === "snapchat_story"), true);
  assert.equal(snapDue.some((post) => post.format === "instagram_story"), false);
  assert.equal(due.some((post) => post.publicationStatus !== "tracking_active"), false);
  assert.equal(due.length, 8);
});

test("a failed live tick keeps the figures already on screen", () => {
  const current = {
    metrics: [
      { label: "Likes", value: "1" },
      { label: "Comments", value: "0" },
      { label: "Shares", value: "0" },
      { label: "Saves", value: "0" },
      { label: "Views", value: "3" },
    ],
    metricsNote: "Imported Dec 7, 2026, 10:57 AM",
  };
  const next = {
    metrics: [
      { label: "Likes", value: "2" },
      { label: "Comments", value: "0" },
      { label: "Shares", value: "—" },
      { label: "Saves", value: "1" },
      { label: "Views", value: "4" },
    ],
    metricsNote: "Imported Dec 7, 2026, 11:05 AM",
  };
  assert.deepEqual(applyLiveMetricTick(current, next), next);
  assert.equal(applyLiveMetricTick(current, next).metricsNote, "Imported Dec 7, 2026, 11:05 AM");
  assert.deepEqual(applyLiveMetricTick(current, null), current);
});

test("a dashboard tick updates every stored count and keeps the other posts", () => {
  const posts = [{ id: "a", title: "Reel", views: 3, likes: 1, comments: 0, shares: 0, saves: 0 }];
  const next = applyLivePostCounts(posts, [{ id: "a", views: 9, likes: 2, comments: 0, shares: null, saves: 0 }]);
  assert.equal(next[0]?.title, "Reel");
  assert.equal(next[0]?.views, 9);
  assert.equal(next[0]?.likes, 2);
  assert.equal(next[0]?.shares, null);
  assert.equal(next[0]?.saves, 0);
  assert.equal(applyLivePostCounts(posts, null), posts);
  assert.equal(applyLivePostCounts(posts, []), posts);
  assert.equal(applyLivePostCounts(posts, [{ id: "b", views: 4, likes: 1, comments: 0, shares: 0, saves: 0 }]), posts);
});

test("overview totals count views and every engagement in the window", () => {
  const posts = [
    { id: "live", stamp: "2026-12-07T16:00:00.000Z", contentStatus: "approved", views: 9, likes: 2, comments: 0, shares: null, saves: 1 },
    { id: "draft", stamp: "2026-12-07T16:00:00.000Z", contentStatus: "draft", views: 100, likes: 100, comments: 0, shares: 0, saves: 0 },
    { id: "old", stamp: "2026-11-01T16:00:00.000Z", contentStatus: "approved", views: 4, likes: 1, comments: 0, shares: 0, saves: 0 },
  ];
  const start = Date.parse("2026-12-01T00:00:00.000Z");
  const end = Date.parse("2026-12-08T00:00:00.000Z");
  assert.deepEqual(socialWindowTotals(posts, start, end), { views: 9, engagements: 3 });
});

test("a manual report stays open until the current checkpoint is saved", () => {
  const publishedAt = "2026-11-01T12:00:00.000Z";
  const published = Date.parse(publishedAt);
  const day7 = published + MANUAL_REPORT_MS;
  const day30 = published + REPORT_WINDOW_MS;
  const base = {
    publicationStatus: "tracking_active" as const,
    publishedAt,
    metricsRecordedAt: null,
    metricsSource: null,
    connected: false,
  };
  assert.equal(manualReportDue(base, day7), true);
  assert.equal(manualReportDue(base, day7 - 1), false);
  assert.equal(manualReportDue(base, day30), true);
  assert.equal(manualReportDue(base, day30 + 1), true);
  assert.equal(manualReportDue({ ...base, connected: true }, day7), false);
  const imported = { ...base, metricsSource: "automatic" as const, metricsRecordedAt: publishedAt };
  assert.equal(manualReportDue(imported, day7 - 1), false);
  assert.equal(manualReportDue(imported, day7), true);
  assert.equal(manualReportDue({ ...imported, connected: true }, day7), false);
  const savedAt = new Date(day7).toISOString();
  const saved = { ...base, metricsSource: "manual" as const, metricsRecordedAt: savedAt };
  assert.equal(manualReportDue(saved, day7), false);
  assert.equal(manualReportDue(saved, day7 + MANUAL_REPORT_MS), true);
  const late = { ...base, metricsSource: "manual" as const, metricsRecordedAt: new Date(day30 - MANUAL_REPORT_MS).toISOString() };
  assert.equal(manualReportDue(late, day30), true);
  const covered = { ...base, metricsSource: "automatic" as const, metricsRecordedAt: new Date(day30).toISOString() };
  assert.equal(manualReportDue(covered, day30), false);
  assert.equal(manualReportDue({ ...covered, connected: true }, day30), false);
});

test("a pull with no connection stamps the check time only", () => {
  const update = connectionMissedCheck();
  assert.deepEqual(Object.keys(update), ["metricsCheckedAt"]);
  assert.equal(update.metricsCheckedAt instanceof Date, true);
  assert.equal("views" in update || "publicationStatus" in update, false);
});

test("a field a network never stores says it is not collected", () => {
  const empty = { likes: null, comments: null, shares: null, saves: null, reach: null, views: null };
  const youtube = metricLinesForFormat(empty, "youtube_video");
  assert.equal(youtube.find((line) => line.label === "Shares")?.value, "Not collected");
  assert.equal(youtube.find((line) => line.label === "Saves")?.value, "Not collected");
  assert.equal(youtube.some((line) => line.label === "Reach"), false);
  assert.equal(youtube.find((line) => line.label === "Views")?.value, "—");
  const facebook = metricLinesForFormat(empty, "facebook_post");
  assert.equal(facebook.find((line) => line.label === "Saves")?.value, "Not collected");
  assert.equal(facebook.find((line) => line.label === "Shares")?.value, "—");
  const instagram = metricLinesForFormat(empty, "instagram_reel");
  assert.equal(instagram.find((line) => line.label === "Likes")?.value, "—");
  const zero = metricLinesForFormat({ ...empty, likes: 0, views: 0 }, "instagram_reel");
  assert.equal(zero.find((line) => line.label === "Likes")?.value, "0");
  assert.equal(zero.find((line) => line.label === "Views")?.value, "0");
  const tiktok = metricLinesForFormat(empty, "tiktok");
  assert.equal(tiktok.find((line) => line.label === "Saves")?.value, "Not collected");
  const snapchat = metricLinesForFormat(empty, "snapchat_spotlight");
  assert.equal(snapchat.find((line) => line.label === "Saves")?.value, "Not collected");
  assert.equal(snapchat.find((line) => line.label === "Views")?.value, "—");
  const counted = metricLinesForFormat({ ...empty, views: 12, likes: 2, comments: 1, shares: 3 }, "snapchat_story");
  assert.equal(counted.find((line) => line.label === "Views")?.value, "12");
  assert.equal(counted.find((line) => line.label === "Likes")?.value, "2");
  assert.equal(counted.find((line) => line.label === "Comments")?.value, "1");
  assert.equal(counted.find((line) => line.label === "Shares")?.value, "3");
  assert.equal(counted.find((line) => line.label === "Saves")?.value, "Not collected");
  assert.equal(tiktok.find((line) => line.label === "Likes")?.value, "—");
  assert.equal(instagramCheckCopy("tracking_active", "").detail, "Views, likes, comments, and the shares or saves that network stores show in Stats and are used for social pay.");
  const spotlightCopy = instagramCheckCopy("tracking_active", "", "Snapchat", "snapchat_spotlight");
  const storyCopy = instagramCheckCopy("tracking_active", "", "Snapchat", "snapchat_story");
  assert.match(spotlightCopy.detail, /These are Snapchat metrics/);
  assert.match(spotlightCopy.detail, /Likes are Spotlight favorites/);
  assert.match(spotlightCopy.detail, /Spotlight paid views/);
  assert.match(storyCopy.detail, /story favorites/);
  assert.match(storyCopy.detail, /paid story views/);
  assert.equal(spotlightCopy.detail.includes("saves are part of social pay"), false);
  assert.equal(storyCopy.detail.includes("saves are part of social pay"), false);
  assert.equal(snapchat.find((line) => line.label === "Views")?.hint, "Called Spotlight views on Snapchat");
  assert.equal(snapchat.find((line) => line.label === "Likes")?.hint, "Called Spotlight favorites on Snapchat");
  assert.equal(snapchat.find((line) => line.label === "Comments")?.hint, "Called replies on Snapchat");
  assert.equal(snapchat.find((line) => line.label === "Shares")?.hint, "Called Spotlight shares on Snapchat");
  assert.equal(snapchat.find((line) => line.label === "Saves")?.hint, "Not collected on Snapchat");
  assert.equal(counted.find((line) => line.label === "Views")?.hint, "Called story views on Snapchat");
  assert.equal(counted.find((line) => line.label === "Likes")?.hint, "Called story favorites on Snapchat");
  assert.equal(counted.find((line) => line.label === "Shares")?.hint, "Called shares on Snapchat");
  assert.equal(instagram.find((line) => line.label === "Views")?.hint, undefined);
  const missingPaid = snapchatPaidMetricLine("snapchat_spotlight", null);
  const zeroPaid = snapchatPaidMetricLine("snapchat_story", 0);
  assert.equal(missingPaid?.hint, "Called Spotlight paid views on Snapchat");
  assert.equal(missingPaid?.value, "Not collected");
  assert.equal(zeroPaid?.hint, "Called paid story views on Snapchat");
  assert.equal(zeroPaid?.value, "0");
  assert.equal(snapchatPaidMetricLine("instagram_reel", 4), null);
  assert.equal(instagramCheckCopy("verification_failed", verificationFailureNote("not_connected"), "YouTube").detail, "Connect it in Settings, then check again. Or ask an admin to check the link.");
});

test("a connected Facebook Page or YouTube channel uses pulled stats", () => {
  const facebook = { network: "facebook", needsReconnect: false };
  const youtube = { network: "youtube", needsReconnect: false };
  assert.equal(networkConnectedForPost("facebook_post", [facebook]), true);
  assert.equal(networkConnectedForPost("facebook_reel", [facebook]), true);
  assert.equal(networkConnectedForPost("facebook_video", [facebook]), true);
  assert.equal(networkConnectedForPost("youtube_short", [youtube]), true);
  assert.equal(networkConnectedForPost("youtube_video", [youtube]), true);
  assert.equal(networkConnectedForPost("youtube_post", [youtube]), true);
  assert.equal(networkConnectedForPost("facebook_post", [{ network: "facebook", needsReconnect: true }]), false);
  assert.equal(networkConnectedForPost("youtube_video", [{ network: "youtube", needsReconnect: true }]), false);
  assert.equal(networkConnectedForPost("facebook_post", []), false);
  assert.equal(networkConnectedForPost("youtube_video", []), false);
  assert.equal(networkConnectedForPost("tiktok", [{ network: "tiktok", needsReconnect: false }]), true);
  assert.equal(networkConnectedForPost("instagram_reel", [{ network: "instagram", needsReconnect: false }]), true);
});

test("a post can use only an assigned campaign", () => {
  assert.equal(assignedCampaignName("", ["Launch"]), "");
  assert.equal(assignedCampaignName(" launch ", ["Launch"]), "Launch");
  assert.throws(() => assignedCampaignName("Other", ["Launch"]), (error) => error instanceof PostReviewError && error.code === "campaign");
  assert.throws(() => assignedCampaignName("No promo code", ["Launch"]), (error) => error instanceof PostReviewError && error.code === "campaign");
});

test("approved posts cannot change the campaign", () => {
  assert.equal(campaignChangeAllowed("draft"), true);
  assert.equal(campaignChangeAllowed("submitted"), true);
  assert.equal(campaignChangeAllowed("revision_requested"), true);
  assert.equal(campaignChangeAllowed("approved"), false);
  assert.equal(campaignChangeAllowed("rejected"), false);
  assert.equal(campaignChangeAllowed("withdrawn"), false);
});

test("a blank proposed publishing date stays blank until submit requires one", () => {
  assert.equal(proposedPublishDate(""), "");
  assert.equal(proposedPublishDate(null), "");
  assert.equal(proposedPublishDate("2026-11-16"), "2026-11-16");
  assert.throws(() => proposedPublishDate("11/16/2026"), (error) => error instanceof PostReviewError && error.code === "date");
});

test("a resubmit keeps the previous review note", () => {
  assert.equal(revisionOnResubmit(null), null);
  assert.equal(revisionOnResubmit({ contentStatus: "draft", version: 1, reviewNote: "Add the disclosure.", reviewedAt: "2026-11-01T00:00:00.000Z" }), null);
  const entry = revisionOnResubmit({ contentStatus: "revision_requested", version: 1, reviewNote: "Add the disclosure.", reviewedAt: "2026-11-01T00:00:00.000Z" });
  assert.equal(entry?.reviewNote, "Add the disclosure.");
  const next = appendContentRevision([], entry ?? { version: 1, reviewNote: "", reviewedAt: null });
  assert.equal(next.length, 1);
  assert.equal(next[0]?.reviewNote, "Add the disclosure.");
  const capped = appendContentRevision(
    Array.from({ length: 20 }, (_, index) => ({ version: index + 1, reviewNote: "n", reviewedAt: null })),
    { version: 21, reviewNote: "last", reviewedAt: null },
  );
  assert.equal(capped.length, 20);
  assert.equal(capped.at(-1)?.reviewNote, "last");
  assert.equal(capped[0]?.version, 2);
});
