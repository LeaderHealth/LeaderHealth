export type PostProgress = "todo" | "review" | "changes" | "ready" | "checking" | "checkingFix" | "verified" | "liveChanges" | "pasteUpdate" | "fix";

export type PostProgressPost = {
  contentStatus: string;
  publicationStatus: string | null;
  liveFixNote?: string;
};

export function postProgress(post: PostProgressPost | null): PostProgress {
  if (!post || post.contentStatus === "draft") return "todo";
  if (post.contentStatus === "submitted") return "review";
  if (post.contentStatus === "revision_requested") return "changes";
  if (post.contentStatus !== "approved") return "todo";
  const fixing = Boolean(post.liveFixNote);
  if (post.publicationStatus === "tracking_active") return fixing ? "liveChanges" : "verified";
  if (post.publicationStatus === "verification_pending") return fixing ? "checkingFix" : "checking";
  if (fixing) return "pasteUpdate";
  if (post.publicationStatus === "verification_failed") return "fix";
  return "ready";
}

export const PROGRESS_LABEL: Record<PostProgress, string> = {
  todo: "Not started",
  review: "In review",
  changes: "Changes requested",
  ready: "Ready to publish",
  checking: "Checking the link",
  checkingFix: "Checking the update",
  verified: "Verified",
  liveChanges: "Live but changes requested",
  pasteUpdate: "Paste the updated link",
  fix: "Needs a fix",
};

export const PROGRESS_ACTION: Record<PostProgress, string> = {
  todo: "Create post",
  review: "",
  changes: "Edit and resend",
  ready: "Add live link",
  checking: "",
  checkingFix: "",
  verified: "",
  liveChanges: "Paste the updated link",
  pasteUpdate: "Paste the updated link",
  fix: "Fix and check again",
};

export function progressNote(progress: PostProgress, countsToward: string) {
  if (progress === "todo") return "Fill it in and send it for approval.";
  if (progress === "review") return "Leader Health is checking it. Don’t publish yet.";
  if (progress === "changes") return "Update it and send it again.";
  if (progress === "ready") return "Publish it now, then add the live link.";
  if (progress === "checking") return "We’re confirming the live post.";
  if (progress === "checkingFix") return `An admin is confirming the change. It counts toward ${countsToward} after that check. If more changes are needed, you’ll paste the link again.`;
  if (progress === "verified") return `Done. This post counts toward ${countsToward}.`;
  if (progress === "fix") return "The live post check needs a fix.";
  return `Update the live post, then paste the link. It counts toward ${countsToward} after an admin verifies that link.`;
}

export function progressAdminNote(progress: PostProgress, post: { reviewNote?: string; liveFixNote?: string } | null) {
  if (progress === "changes") return post?.reviewNote?.trim() ?? "";
  if (progress === "liveChanges" || progress === "pasteUpdate") return post?.liveFixNote?.trim() ?? "";
  return "";
}
