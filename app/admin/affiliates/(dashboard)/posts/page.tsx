import type { Metadata } from "next";
import { PostReviewQueue, type ReviewCheck, type ReviewPost, type ReviewQueue, type ReviewSlide } from "@/components/affiliate/PostReviewQueue";
import { canRequestAdRights, currentAdRights, loadAdRights, rightsDuration, type AdRights } from "@/lib/affiliate/ad-rights";
import { formatCents, formatPublishDate, formatWhen, publishDateValue } from "@/lib/affiliate/format";
import { adminRequestLog, captionHasBrandTag, connectedLinkStaysWithAffiliate, DISCLOSURE_LINE, loadContentSubmissions, treatmentClaims, type ContentSubmission } from "@/lib/affiliate/post-review";
import { reviewPlaceLabel } from "@/lib/affiliate/offer-post";
import { postTypeLabel } from "@/lib/affiliate/post-agreement";
import { awaitsManualLinkCheck, captionHasAd, captionHasFacebookChoice, facebookFormat } from "@/lib/affiliate/post-format";
import { textHasTrackingCode } from "@/lib/affiliate/social-match";
import { memo } from "@/lib/affiliate/memo";
import { loadAffiliateDirectory, type AffiliateSummary } from "@/lib/affiliate/store";
import { ADMIN_ERRORS } from "../../messages";

export const metadata: Metadata = {
  title: "All submissions",
  robots: { index: false, follow: false },
};
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NOTICES: Record<string, string> = {
  "post-approved": "Approved. The affiliate can publish it.",
  "post-change": "Changes requested. The affiliate will see your note.",
  "post-live-note": "Note sent. The post stays published. The affiliate will paste the updated link.",
  "post-declined": "Not approved. The affiliate will see your note.",
  "post-checked": "Link marked as checked.",
  "rights-requested": "Request sent. Nothing is owed until the affiliate accepts.",
  "rights-withdrawn": "Advertising rights request withdrawn.",
};

function queueOf(post: ContentSubmission): ReviewQueue | null {
  if (post.contentStatus === "draft") return null;
  if (post.contentStatus === "withdrawn") return "withdrawn";
  if (post.contentStatus === "submitted") return "waiting";
  if (post.contentStatus === "revision_requested") return "changes";
  if (post.contentStatus === "rejected") return "declined";
  if (post.publicationStatus === "tracking_active") return "live";
  if (post.publicationStatus === "verification_failed") return connectedLinkStaysWithAffiliate(post.verificationNote) ? null : "link";
  if (post.publicationStatus === "verification_pending") return "checking";
  if (post.contentStatus === "approved") return "approved";
  return null;
}

function whenStamp(post: ContentSubmission) {
  return post.submittedAt ?? post.createdAt ?? "";
}

function waitingLabel(iso: string) {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "";
  const minutes = Math.max(0, Math.round((Date.now() - time) / 60000));
  if (minutes < 60) return `waiting ${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `waiting ${hours}h`;
  return `waiting ${Math.round(hours / 24)}d`;
}

function joinNumbers(values: number[]) {
  if (values.length <= 1) return String(values[0] ?? "");
  return `${values.slice(0, -1).join(", ")} and ${values[values.length - 1]}`;
}

function slidesOf(post: ContentSubmission): ReviewSlide[] {
  const files = post.files.length ? post.files : [];
  const split = post.caption.split(/\n\n/).map((item) => item.trim()).filter(Boolean);
  const captions = post.slideCaptions.length === files.length
    ? post.slideCaptions
    : files.length > 1 && split.length === files.length
      ? split
      : files.length <= 1
        ? [post.caption]
        : [post.caption, ...Array(Math.max(files.length - 1, 0)).fill("")];
  return files.map((file, index) => {
    const caption = captions[index] ?? "";
    return {
      index: index + 1,
      name: file.name,
      href: `/admin/affiliates/post-file?post=${encodeURIComponent(post.id)}&slide=${index + 1}`,
      video: file.contentType.startsWith("video/"),
      caption,
      cover: index === 0 && files.length > 1,
      disclosure: caption.toLowerCase().includes(DISCLOSURE_LINE.toLowerCase()),
      ad: captionHasAd(caption),
      tagged: facebookFormat(post.format) ? captionHasFacebookChoice(caption) : captionHasBrandTag(caption),
      tracking: textHasTrackingCode(caption, post.code),
      claims: treatmentClaims(caption),
    };
  });
}

function checksFor(slides: ReviewSlide[], facebook: boolean): ReviewCheck[] {
  const disclosure = slides.find((slide) => slide.disclosure);
  const ad = slides.find((slide) => slide.ad);
  const tagged = slides.find((slide) => slide.tagged);
  const tracking = slides.find((slide) => slide.tracking);
  const checks: ReviewCheck[] = [
    tagged
      ? { tone: "pass", label: facebook ? `Leader Health tag or page link · slide ${tagged.index}` : `@myleaderhealth in the caption · slide ${tagged.index}` }
      : { tone: "warn", label: facebook ? "Tag Leader Health or add the page link. At least one is required." : "Tag @myleaderhealth is missing. The post will not track." },
    ad
      ? { tone: "pass", label: `#ad · slide ${ad.index}` }
      : { tone: "warn", label: "#ad is missing. Add it to the caption." },
    disclosure
      ? { tone: "pass", label: `Sponsorship line · slide ${disclosure.index} caption · optional` }
      : { tone: "pass", label: "Sponsorship line is optional" },
    tracking
      ? { tone: "pass", label: `Tracking link · slide ${tracking.index} caption · optional` }
      : { tone: "pass", label: "Tracking link in the caption is optional" },
    { tone: "pass", label: `${slides.length} of 20 slides · formats supported` },
  ];
  for (const slide of slides) {
    for (const claim of slide.claims) checks.push({ tone: "warn", label: `Possible treatment claim · slide ${slide.index}: “${claim}”` });
  }
  return checks;
}

function suggestedNote(slides: ReviewSlide[]) {
  const flagged = slides.filter((slide) => slide.claims.length);
  return flagged
    .map((slide) => {
      const others = slides.filter((item) => item.index !== slide.index).map((item) => item.index);
      const rest = others.length ? ` Slides ${joinNumbers(others)} are good to go.` : "";
      return `Slide ${slide.index}: please remove “${slide.claims[0]}.” We can’t make treatment claims in affiliate posts.${rest}`;
    })
    .join("\n\n");
}

function queueRank(post: ContentSubmission) {
  const queue = queueOf(post);
  if (queue === "changes") return 0;
  if (queue === "waiting") return 1;
  if (queue === "link") return 2;
  if (queue === "checking") return 3;
  if (queue === "approved") return 4;
  if (queue === "live") return 5;
  if (queue === "withdrawn") return 6;
  return 5;
}

function submittedDay(iso: string) {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "";
  const date = new Date(time);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function inView(queue: ReviewQueue, view: "all" | "pending" | "published") {
  if (view === "pending") return queue === "waiting";
  if (view === "published") return queue === "live" || queue === "link" || queue === "checking";
  return true;
}

function reviewGroup(group: ContentSubmission[], affiliate: AffiliateSummary | undefined, rights: AdRights[]): ReviewPost | null {
  const reviewable = group.filter((post) => queueOf(post));
  if (!reviewable.length) return null;
  const source = [...reviewable].sort((left, right) => right.files.length - left.files.length)[0];
  const numbered = slidesOf(source);
  const slides = numbered.map((slide, index) => ({ ...slide, index: index + 1, cover: index === 0 && numbered.length > 1 }));
  if (!slides.length) return null;
  const primary = [...reviewable].sort((left, right) => queueRank(left) - queueRank(right) || whenStamp(left).localeCompare(whenStamp(right)))[0];
  const waiting = reviewable.some((post) => post.contentStatus === "submitted");
  const queue = waiting ? "waiting" : queueOf(primary);
  if (!queue) return null;
  const checks = checksFor(slides, facebookFormat(primary.format));
  const video = slides.length === 1 && slides[0]?.video;
  const typed = postTypeLabel({
    agreementPlatform: primary.agreementPlatform,
    agreementPostType: primary.agreementPostType,
    format: primary.format,
    fileCount: slides.length,
  });
  const kind = typed
    ? slides.length > 1 && !typed.includes("·") ? `${typed} · ${slides.length}` : typed
    : slides.length > 1 ? `Carousel · ${slides.length}` : video ? "Single video" : "Single photo";
  const excerptSource = slides.find((slide) => slide.caption.trim())?.caption ?? primary.caption;
  return {
    id: primary.id,
    name: affiliate?.name || primary.code,
    email: affiliate?.email || "",
    code: primary.code,
    sent: formatWhen(whenStamp(primary)),
    waiting: waitingLabel(whenStamp(primary)),
    version: primary.version,
    batchLabel: "",
    kind,
    kindShort: kind,
    source: reviewPlaceLabel(primary),
    excerpt: excerptSource.replace(/\s+/g, " ").trim().slice(0, 72),
    flagCount: checks.filter((check) => check.tone === "warn").length,
    checksPass: checks.every((check) => check.tone === "pass"),
    slides,
    checks,
    queue,
    canDecide: queue === "waiting" || queue === "changes" || reviewable.some((post) => post.contentStatus === "submitted"),
    canMark: queue === "link" || (queue === "checking" && (awaitsManualLinkCheck(primary.format) || Boolean(primary.liveFixNote))),
    canSendBack: queue === "live" || queue === "link" || (queue === "checking" && (awaitsManualLinkCheck(primary.format) || Boolean(primary.liveFixNote))),
    pastHref: `/admin/affiliates/accounts?code=${encodeURIComponent(primary.code)}`,
    suggestedNote: suggestedNote(slides),
    campaign: primary.campaign,
    agreement: primary.agreementLabel,
    platform: kind,
    submittedOn: submittedDay(whenStamp(primary)),
    dateLabel: primary.proposedPublishOn ? "Proposed" : primary.publishBy ? "Publish by" : "",
    dateValue: primary.proposedPublishOn ? formatPublishDate(primary.proposedPublishOn) : primary.publishBy && publishDateValue(primary.publishBy) ? formatPublishDate(primary.publishBy) : "",
    reviewedBy: primary.reviewedBy,
    postUrl: primary.postUrl,
    fixNote: primary.liveFixNote,
    requests: adminRequestLog(primary.adminRequests, primary.liveFixNote || primary.reviewNote, primary.reviewedAt, primary.reviewedBy).map((entry) => ({
      note: entry.note,
      when: entry.at ? formatWhen(entry.at) : "",
      by: entry.by,
    })),
    views: primary.views,
    adRights: (() => {
      const current = currentAdRights(rights, primary.id);
      if (!current) return null;
      return {
        id: current.id,
        amountLabel: formatCents(current.amountCents),
        daysLabel: rightsDuration(current.days),
        note: current.note,
        requestStatus: current.requestStatus,
        payoutStatus: current.payoutStatus,
      };
    })(),
    canRequestRights: queue === "live" && canRequestAdRights(rights.filter((row) => row.postId === primary.id)),
    revisions: primary.revisions.map((revision) => ({
      version: revision.version,
      note: revision.reviewNote,
      when: revision.reviewedAt ? formatWhen(revision.reviewedAt) : "",
    })),
  };
}

export async function AdminSubmissions({
  view,
  searchParams,
}: {
  view: "all" | "pending" | "published";
  searchParams: Promise<{ error?: string; notice?: string; post?: string }>;
}) {
  const query = await searchParams;
  let posts: ContentSubmission[] = [];
  let affiliates: AffiliateSummary[] = [];
  let rights: AdRights[] = [];
  let unavailable = false;
  try {
    const [loaded, overview, loadedRights] = await Promise.all([
      memo("submissions:all", () => loadContentSubmissions()),
      memo("affiliates:directory", () => loadAffiliateDirectory()),
      memo("ad-rights:all", () => loadAdRights()).catch(() => [] as AdRights[]),
    ]);
    posts = loaded;
    affiliates = overview;
    rights = loadedRights;
  } catch {
    unavailable = true;
  }
  const byCode = new Map(affiliates.map((affiliate) => [affiliate.code, affiliate]));
  const groups: ContentSubmission[][] = [];
  const seenCarousels = new Map<string, number>();
  for (const post of posts.slice().sort((left, right) => whenStamp(left).localeCompare(whenStamp(right)))) {
    const open = post.contentStatus === "submitted" || post.contentStatus === "revision_requested";
    const names = post.files.length > 1 ? post.files.map((file) => file.name || file.path).join("\n") : "";
    const signature = names && open ? `${post.code}\n${post.caption}\n${names}` : "";
    if (signature) {
      const index = seenCarousels.get(signature);
      if (index != null) {
        groups[index].push(post);
        continue;
      }
      seenCarousels.set(signature, groups.length);
    }
    groups.push([post]);
  }
  const reviewPosts = groups.flatMap((group) => {
    const item = reviewGroup(group, byCode.get(group[0].code), rights);
    return item && inView(item.queue, view) ? [item] : [];
  });
  const notice = NOTICES[query.notice ?? ""] ?? ADMIN_ERRORS[query.error ?? ""] ?? "";
  return (
    <div className="flex flex-1 flex-col">
      {unavailable ? <p className="mb-4 text-sm text-ink">Posts are unavailable right now.</p> : null}
      <PostReviewQueue posts={reviewPosts} initialId={query.post ?? ""} notice={notice} view={view} />
    </div>
  );
}

export default function AdminPostReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string; post?: string }>;
}) {
  return <AdminSubmissions view="all" searchParams={searchParams} />;
}
