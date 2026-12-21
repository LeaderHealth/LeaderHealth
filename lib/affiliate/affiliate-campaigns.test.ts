import assert from "node:assert/strict";
import test from "node:test";
import { affiliateCampaignBoard, campaignContentKinds, campaignPostIssue, campaignSlotPlan } from "./affiliate-campaigns";
import { blankCampaignRecord } from "./campaign-record";
import { agreementMonthBoard } from "./post-agreement";

function record(patch: Partial<ReturnType<typeof blankCampaignRecord>>) {
  return {
    ...blankCampaignRecord("Holiday TRT push"),
    status: "sent" as const,
    description: "Share the first consult.",
    postsRequired: 2,
    baseAmountCents: 15000,
    baseMode: "post" as const,
    endsOn: "2026-12-31",
    platforms: ["Instagram"],
    contentTypes: ["Reel"],
    guidelines: "No treatment claims.",
    assignedCodes: ["aa"],
    ...patch,
  };
}

test("an assigned campaign starts as an invitation and moves when the affiliate answers", () => {
  const invited = affiliateCampaignBoard({ today: "2026-11-16", code: "aa", records: [record({})], posts: [] });
  assert.equal(invited.newCount, 1);
  assert.equal(invited.invites[0]?.total, "$150");
  assert.equal(invited.invites[0]?.terms, "$150 for the campaign, when both posts are verified · total");
  assert.equal(invited.invites[0]?.content, "2 Instagram reels");

  const accepted = affiliateCampaignBoard({
    today: "2026-11-16",
    code: "aa",
    records: [record({ responses: [{ code: "aa", status: "accepted" }] })],
    posts: [],
  });
  assert.equal(accepted.invites.length, 0);
  assert.equal(accepted.active[0]?.status, "In progress");
  assert.equal(accepted.active[0]?.posts.length, 2);
  assert.equal(accepted.active[0]?.posts[0]?.actionLabel, "Create post");

  const declined = affiliateCampaignBoard({
    today: "2026-11-16",
    code: "aa",
    records: [record({ responses: [{ code: "aa", status: "declined" }] })],
    posts: [],
  });
  assert.equal(declined.past[0]?.label, "Declined");
  assert.equal(declined.active.length, 0);
});

test("a campaign post keeps the number it was submitted under", () => {
  const board = affiliateCampaignBoard({
    today: "2026-11-16",
    code: "aa",
    records: [record({ responses: [{ code: "aa", status: "accepted" }] })],
    posts: [{
      id: "post-2",
      campaign: "Holiday TRT push",
      caption: "Second reel",
      contentStatus: "submitted",
      publicationStatus: null,
      format: "instagram_reel",
      reviewNote: "",
      liveFixNote: "",
      hasFile: true,
      createdAt: "2026-11-12T00:00:00.000Z",
      slot: 2,
    }],
  });
  assert.equal(board.active[0]?.posts[0]?.title, "Instagram reel");
  assert.equal(board.active[0]?.posts[0]?.note, "Fill it in and send it for approval.");
  assert.equal(board.active[0]?.posts[0]?.postId, "");
  assert.equal(board.active[0]?.posts[1]?.title, "Second reel");
  assert.equal(board.active[0]?.posts[1]?.note, "Leader Health is checking it. Don’t publish yet.");
  assert.equal(board.active[0]?.posts[1]?.postId, "post-2");
});

test("campaign submission uses the campaign dates, post number, and content type", () => {
  const kinds = campaignContentKinds({ platforms: ["Instagram"], contentTypes: ["Reel"] });
  assert.deepEqual(kinds, [{ platform: "Instagram", type: "Reel", format: "instagram_reel" }]);
  const ready = { startsOn: "2026-12-01", endsOn: "2026-12-31", postsRequired: 2, platform: "Instagram", type: "Reel", format: "instagram_reel", slot: 1, takenSlots: [], kinds };
  assert.equal(campaignPostIssue({ ...ready, proposedOn: "2026-12-15" }), "");
  assert.equal(campaignPostIssue({ ...ready, proposedOn: "2026-11-30" }), "date");
  assert.equal(campaignPostIssue({ ...ready, proposedOn: "2026-12-15", type: "Carousel", format: "instagram_post" }), "kind");
  assert.equal(campaignPostIssue({ ...ready, proposedOn: "2026-12-15", slot: 2, takenSlots: [2] }), "requirement");
});

test("a note on a live post keeps it published and asks for the updated link", () => {
  const board = affiliateCampaignBoard({
    today: "2026-11-16",
    code: "aa",
    records: [record({ responses: [{ code: "aa", status: "accepted" }] })],
    posts: [{
      id: "post-1",
      campaign: "Holiday TRT push",
      caption: "Live post",
      contentStatus: "approved",
      publicationStatus: "tracking_active",
      format: "instagram_reel",
      reviewNote: "Please tag @myleaderhealth.",
      liveFixNote: "Please tag @myleaderhealth.",
      hasFile: true,
      createdAt: "2026-11-10T00:00:00.000Z",
    }],
  });
  const slot = board.active[0]?.posts.find((post) => post.postId === "post-1");
  assert.equal(slot?.label, "Live but changes requested");
  assert.equal(slot?.actionLabel, "Paste the updated link");
  assert.equal(slot?.note, "Update the live post, then paste the link. It counts toward this campaign after an admin verifies that link.");
  assert.equal(slot?.adminNote, "Please tag @myleaderhealth.");
  const checking = affiliateCampaignBoard({
    today: "2026-11-16",
    code: "aa",
    records: [record({ responses: [{ code: "aa", status: "accepted" }] })],
    posts: [{
      id: "post-2",
      campaign: "Holiday TRT push",
      caption: "Updated link",
      contentStatus: "approved",
      publicationStatus: "verification_pending",
      format: "instagram_reel",
      reviewNote: "Please remove the treatment claim.",
      liveFixNote: "Please remove the treatment claim.",
      hasFile: true,
      createdAt: "2026-11-10T00:00:00.000Z",
    }],
  });
  const waiting = checking.active[0]?.posts.find((post) => post.postId === "post-2");
  assert.equal(waiting?.label, "Checking the update");
  assert.equal(waiting?.actionLabel, "");
  assert.equal(waiting?.note, "An admin is confirming the change. It counts toward this campaign after that check. If more changes are needed, you’ll paste the link again.");
});

test("campaign and agreement posts share one approval workflow", () => {
  const statuses = [
    { contentStatus: "submitted", publicationStatus: null },
    { contentStatus: "revision_requested", publicationStatus: null, reviewNote: "Remove the claim." },
    { contentStatus: "approved", publicationStatus: "awaiting_publication" },
    { contentStatus: "approved", publicationStatus: "verification_pending" },
    { contentStatus: "approved", publicationStatus: "verification_failed" },
    { contentStatus: "approved", publicationStatus: "tracking_active" },
  ];
  for (const status of statuses) {
    const campaign = affiliateCampaignBoard({
      today: "2026-11-16",
      code: "aa",
      records: [record({ postsRequired: 1, responses: [{ code: "aa", status: "accepted" }] })],
      posts: [{ id: "c1", campaign: "Holiday TRT push", caption: "Post", format: "instagram_reel", reviewNote: "", liveFixNote: "", hasFile: true, createdAt: "2026-11-10T00:00:00.000Z", slot: 1, ...status }],
    }).active[0]?.posts[0];
    const agreement = agreementMonthBoard({
      agreementId: "agree1",
      postTotal: 1,
      period: "2026-11",
      monthLabel: "November",
      posts: [{ id: "a1", agreementId: "agree1", offerId: "", postingMonth: "2026-11", publishedAt: null, submittedAt: "2026-11-10T00:00:00.000Z", title: "Post", reviewNote: "", ...status }],
    })[0];
    assert.ok(campaign && agreement);
    assert.equal(campaign?.label, agreement?.label, status.publicationStatus ?? status.contentStatus);
    assert.equal(campaign?.actionLabel, agreement?.actionLabel);
    assert.equal(campaign?.adminNote, agreement?.adminNote);
  }
});

test("a declined campaign post frees its slot like a declined agreement post", () => {
  const board = affiliateCampaignBoard({
    today: "2026-11-16",
    code: "aa",
    records: [record({ postsRequired: 1, responses: [{ code: "aa", status: "accepted" }] })],
    posts: [{ id: "c1", campaign: "Holiday TRT push", caption: "Post", contentStatus: "rejected", publicationStatus: null, format: "instagram_reel", reviewNote: "No", liveFixNote: "", hasFile: true, createdAt: "2026-11-10T00:00:00.000Z", slot: 1 }],
  });
  assert.equal(board.active[0]?.posts[0]?.label, "Not started");
  assert.equal(board.active[0]?.posts[0]?.actionLabel, "Create post");
});

function livePost(id: string, patch: Partial<{ publicationStatus: string | null; liveFixNote: string; publishedAt: string }> = {}) {
  return {
    id,
    campaign: "Holiday TRT push",
    caption: "Reel",
    contentStatus: "approved",
    publicationStatus: patch.publicationStatus === undefined ? "tracking_active" : patch.publicationStatus,
    format: "instagram_reel" as const,
    reviewNote: "",
    liveFixNote: patch.liveFixNote ?? "",
    hasFile: true,
    createdAt: "2026-11-10T00:00:00.000Z",
  };
}

test("a Snapchat campaign requires a Spotlight and a story", () => {
  const mix = { platforms: ["Snapchat"], contentTypes: ["Spotlight", "Story"], postMix: [{ platform: "Snapchat", type: "Spotlight", count: 1 }, { platform: "Snapchat", type: "Story", count: 1 }] };
  assert.deepEqual(campaignSlotPlan(mix).map((kind) => kind.format), ["snapchat_spotlight", "snapchat_story"]);
  assert.deepEqual(campaignSlotPlan({ platforms: ["Snapchat"], contentTypes: ["Story"], postsRequired: 1 }).map((kind) => kind.format), ["snapchat_story"]);
  assert.deepEqual(campaignSlotPlan({ platforms: ["Instagram"], contentTypes: ["Story"], postsRequired: 1 }).map((kind) => kind.format), ["instagram_story"]);
});

test("a campaign on two platforms gives each platform its own slots", () => {
  const accepted = record({
    platforms: ["Instagram", "TikTok"],
    contentTypes: ["Video"],
    responses: [{ code: "aa", status: "accepted" }],
  });
  const board = affiliateCampaignBoard({ today: "2026-11-16", code: "aa", records: [accepted], posts: [] });
  assert.equal(board.active[0]?.content, "1 Instagram video and 1 TikTok video");
  assert.deepEqual(board.active[0]?.posts.map((post) => post.title), ["Instagram video", "TikTok video"]);

  const kinds = campaignSlotPlan({ platforms: ["Instagram", "TikTok"], contentTypes: ["Video"], postsRequired: 2 });
  const ready = { startsOn: "2026-12-01", endsOn: "2026-12-31", postsRequired: kinds.length, proposedOn: "2026-12-15", takenSlots: [] as number[], kinds };
  assert.equal(campaignPostIssue({ ...ready, platform: "Instagram", type: "Video", format: "instagram_reel", slot: 1 }), "");
  assert.equal(campaignPostIssue({ ...ready, platform: "TikTok", type: "Video", format: "tiktok", slot: 2 }), "");
  assert.equal(campaignPostIssue({ ...ready, platform: "Instagram", type: "Video", format: "instagram_reel", slot: 2 }), "kind");
  const unique = campaignContentKinds({ platforms: ["Instagram", "TikTok"], contentTypes: ["Video"] });
  const short = { ...ready, postsRequired: 4, kinds: unique };
  assert.equal(campaignPostIssue({ ...short, platform: "Instagram", type: "Video", format: "instagram_reel", slot: 3 }), "requirement");
  assert.equal(campaignPostIssue({ ...short, platform: "TikTok", type: "Video", format: "tiktok", slot: 3 }), "requirement");

  const misplaced = affiliateCampaignBoard({
    today: "2026-11-16",
    code: "aa",
    records: [accepted],
    posts: [{
      id: "ig-only",
      campaign: "Holiday TRT push",
      caption: "Instagram only",
      contentStatus: "submitted",
      publicationStatus: null,
      format: "instagram_reel",
      reviewNote: "",
      liveFixNote: "",
      hasFile: true,
      createdAt: "2026-11-12T00:00:00.000Z",
      slot: 2,
      platform: "Instagram",
      type: "Video",
    }],
  });
  assert.equal(misplaced.active[0]?.posts[0]?.postId, "ig-only");
  assert.equal(misplaced.active[0]?.posts[1]?.postId, "");
  assert.equal(misplaced.active[0]?.posts[1]?.title, "TikTok video");
});

test("TikTok with only Reel stays one Instagram reel", () => {
  const kinds = campaignContentKinds({ platforms: ["Instagram", "TikTok"], contentTypes: ["Reel"] });
  assert.deepEqual(kinds, [{ platform: "Instagram", type: "Reel", format: "instagram_reel" }]);
  const board = affiliateCampaignBoard({
    today: "2026-11-16",
    code: "aa",
    records: [record({
      platforms: ["Instagram", "TikTok"],
      contentTypes: ["Reel"],
      responses: [{ code: "aa", status: "accepted" }],
    })],
    posts: [],
  });
  assert.equal(board.active[0]?.content, "2 Instagram reels");
  assert.deepEqual(board.active[0]?.posts.map((post) => post.title), ["Instagram reel", "Instagram reel"]);
});

test("extra posts repeat the platforms in order", () => {
  const board = affiliateCampaignBoard({
    today: "2026-11-16",
    code: "aa",
    records: [record({
      postsRequired: 4,
      platforms: ["Instagram", "TikTok"],
      contentTypes: ["Video"],
      responses: [{ code: "aa", status: "accepted" }],
    })],
    posts: [],
  });
  assert.equal(board.active[0]?.content, "2 Instagram videos and 2 TikTok videos");
  assert.deepEqual(board.active[0]?.posts.map((post) => post.title), ["Instagram video", "TikTok video", "Instagram video", "TikTok video"]);
  const kinds = campaignSlotPlan({ platforms: ["Instagram", "TikTok"], contentTypes: ["Video"], postsRequired: 4 });
  const ready = { startsOn: "2026-12-01", endsOn: "2026-12-31", postsRequired: kinds.length, proposedOn: "2026-12-15", takenSlots: [] as number[], kinds };
  assert.equal(campaignPostIssue({ ...ready, platform: "Instagram", type: "Video", format: "instagram_reel", slot: 3 }), "");
  assert.equal(campaignPostIssue({ ...ready, platform: "TikTok", type: "Video", format: "tiktok", slot: 4 }), "");
  assert.equal(campaignPostIssue({ ...ready, platform: "Instagram", type: "Video", format: "instagram_reel", slot: 4 }), "kind");
});

test("the campaign amount is paid only after every required post is verified", () => {
  const accepted = record({ responses: [{ code: "aa", status: "accepted" }] });
  const one = affiliateCampaignBoard({ today: "2026-11-16", code: "aa", records: [accepted], posts: [livePost("one")] });
  assert.equal(one.active[0]?.progressText, "1 of 2 posts verified");
  assert.equal(one.active[0]?.earned, "$0 of $150 earned");

  const fixed = affiliateCampaignBoard({
    today: "2026-11-16",
    code: "aa",
    records: [accepted],
    posts: [livePost("one"), livePost("two", { liveFixNote: "Please tag the brand." })],
  });
  assert.equal(fixed.active[0]?.progressText, "1 of 2 posts verified");
  assert.equal(fixed.active[0]?.earned, "$0 of $150 earned");

  const both = affiliateCampaignBoard({
    today: "2026-11-16",
    code: "aa",
    records: [accepted],
    posts: [livePost("one"), livePost("two")],
  });
  assert.equal(both.active[0]?.status, "Completed");
  assert.equal(both.active[0]?.earned, "$150 of $150 earned");
});

test("an explicit mix keeps each platform's own count", () => {
  const saved = record({
    postsRequired: 3,
    platforms: ["Instagram", "TikTok"],
    contentTypes: ["Reel", "Video"],
    postMix: [
      { platform: "Instagram", type: "Reel", count: 2 },
      { platform: "TikTok", type: "Video", count: 1 },
    ],
    responses: [{ code: "aa", status: "accepted" }],
  });
  const board = affiliateCampaignBoard({ today: "2026-11-16", code: "aa", records: [saved], posts: [] });
  assert.equal(board.active[0]?.content, "2 Instagram reels and 1 TikTok video");
  assert.deepEqual(board.active[0]?.posts.map((post) => post.title), ["Instagram reel", "Instagram reel", "TikTok video"]);
  const plan = campaignSlotPlan(saved);
  const ready = { startsOn: "2026-12-01", endsOn: "2026-12-31", postsRequired: plan.length, proposedOn: "2026-12-15", takenSlots: [] as number[], kinds: plan };
  assert.equal(campaignPostIssue({ ...ready, platform: "Instagram", type: "Reel", format: "instagram_reel", slot: 2 }), "");
  assert.equal(campaignPostIssue({ ...ready, platform: "TikTok", type: "Video", format: "tiktok", slot: 2 }), "kind");
  assert.equal(campaignPostIssue({ ...ready, platform: "Instagram", type: "Reel", format: "instagram_reel", slot: 3 }), "kind");
  assert.equal(campaignPostIssue({ ...ready, platform: "TikTok", type: "Video", format: "tiktok", slot: 3 }), "");
  const untouched = record({ responses: [{ code: "aa", status: "accepted" }] });
  assert.equal(untouched.postMix.length, 0);
  assert.equal(affiliateCampaignBoard({ today: "2026-11-16", code: "aa", records: [untouched], posts: [] }).active[0]?.content, "2 Instagram reels");
});

test("campaign stories upload as their own story type", () => {
  assert.deepEqual(campaignContentKinds({ platforms: ["Instagram"], contentTypes: ["Story"] }), [{ platform: "Instagram", type: "Story", format: "instagram_story" }]);
  assert.deepEqual(campaignContentKinds({ platforms: ["Facebook"], contentTypes: ["Story"] }), [{ platform: "Facebook", type: "Story", format: "facebook_story" }]);
});
