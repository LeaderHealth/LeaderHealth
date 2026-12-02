import assert from "node:assert/strict";
import test from "node:test";
import { affiliateCampaignBoard, campaignContentKinds, campaignPostIssue } from "./affiliate-campaigns";
import { blankCampaignRecord } from "./campaign-record";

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
  assert.equal(slot?.action, "link");
  assert.equal(slot?.note, "Please tag @myleaderhealth.");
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
  assert.equal(waiting?.label, "Waiting for a check");
  assert.equal(waiting?.action, "");
  assert.equal(waiting?.note, "An admin is confirming the change. If more changes are needed, you’ll paste the link again.");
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

test("a campaign on two platforms gives each platform its own slots", () => {
  const accepted = record({
    platforms: ["Instagram", "TikTok"],
    contentTypes: ["Video"],
    responses: [{ code: "aa", status: "accepted" }],
  });
  const board = affiliateCampaignBoard({ today: "2026-11-16", code: "aa", records: [accepted], posts: [] });
  assert.equal(board.active[0]?.content, "1 Instagram video and 1 TikTok video");
  assert.deepEqual(board.active[0]?.posts.map((post) => post.title), ["Instagram video", "TikTok video"]);

  const kinds = campaignContentKinds({ platforms: ["Instagram", "TikTok"], contentTypes: ["Video"] });
  const ready = { startsOn: "2026-12-01", endsOn: "2026-12-31", postsRequired: 2, proposedOn: "2026-12-15", takenSlots: [] as number[], kinds };
  assert.equal(campaignPostIssue({ ...ready, platform: "Instagram", type: "Video", format: "instagram_reel", slot: 1 }), "");
  assert.equal(campaignPostIssue({ ...ready, platform: "TikTok", type: "Video", format: "tiktok", slot: 2 }), "");
  assert.equal(campaignPostIssue({ ...ready, platform: "Instagram", type: "Video", format: "instagram_reel", slot: 2 }), "kind");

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
  const kinds = campaignContentKinds({ platforms: ["Instagram", "TikTok"], contentTypes: ["Video"] });
  const ready = { startsOn: "2026-12-01", endsOn: "2026-12-31", postsRequired: 4, proposedOn: "2026-12-15", takenSlots: [] as number[], kinds };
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
