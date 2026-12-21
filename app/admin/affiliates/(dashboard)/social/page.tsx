import type { Metadata } from "next";
import { AdminSocialStats, type AdminSocialPost } from "@/components/affiliate/AdminSocialStats";
import { memo } from "@/lib/affiliate/memo";
import { listAffiliateChoices } from "@/lib/affiliate/marketing-store";
import { loadContentSubmissions, type ContentSubmission } from "@/lib/affiliate/post-review";
import { boardKind, boardPlatform, utcDay, type StatsBoardPost } from "@/lib/affiliate/stats-board";

export const metadata: Metadata = {
  title: "Social media stats",
  robots: { index: false, follow: false },
};
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function titleOf(caption: string) {
  const line = caption.split("\n").map((part) => part.trim()).find(Boolean) ?? "";
  return line.slice(0, 80) || "Untitled post";
}

function boardPost(post: ContentSubmission): StatsBoardPost | null {
  const day = (post.publishedAt || post.createdAt || "").slice(0, 10);
  if (!day) return null;
  const platform = boardPlatform(post.format, post.postUrl);
  const kind = boardKind(post.format, post.files.length, platform);
  return {
    id: post.id,
    title: titleOf(post.caption),
    platform,
    kind,
    campaign: post.campaign,
    agreementLabel: post.agreementLabel,
    postedOn: day,
    views: post.views,
    paidViews: post.paidViews,
    likes: post.likes,
    comments: post.comments,
    shares: post.shares,
    saves: post.saves,
  };
}

function published(post: ContentSubmission) {
  return post.contentStatus === "approved" && post.publicationStatus === "tracking_active";
}

export default async function AdminSocialStatsPage() {
  let posts: AdminSocialPost[] = [];
  let unavailable = "";
  try {
    const [submissions, affiliates] = await Promise.all([
      memo("submissions:all", () => loadContentSubmissions()),
      memo("affiliate-choices", () => listAffiliateChoices()),
    ]);
    const names = new Map(affiliates.map((affiliate) => [affiliate.code, affiliate.name]));
    posts = submissions.filter(published).flatMap((post) => {
      const board = boardPost(post);
      return board ? [{ ...board, code: post.code, name: names.get(post.code) || post.code }] : [];
    });
  } catch {
    unavailable = "Social media stats are unavailable right now.";
  }

  if (unavailable) return <p className="text-ink">{unavailable}</p>;
  return <AdminSocialStats today={utcDay()} posts={posts} />;
}
