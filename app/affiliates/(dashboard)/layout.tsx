import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { ApprovedPostsNotice } from "@/components/affiliate/ApprovedPostsNotice";
import { PortalLegalLinks } from "@/components/affiliate/PortalLegalLinks";
import { AreaNav, type AreaNavItem } from "@/components/affiliate/AreaNav";
import { DashboardSections, type DashboardGroup } from "@/components/affiliate/DashboardSections";
import { PortalBrand } from "@/components/affiliate/PortalBrand";
import { ProfileCard, WalkThroughButton } from "@/components/affiliate/ProfileCard";
import { AFFILIATE_AGREEMENTS_PATH, hasAcceptedAgreement, loadAffiliateAgreements, sentAgreementWaiting } from "@/lib/affiliate/agreements";
import { remindManualReports } from "@/lib/affiliate/manual-report";
import { memo } from "@/lib/affiliate/memo";
import { newCampaignInvitations } from "@/lib/affiliate/affiliate-campaigns";
import { loadContentSubmissions } from "@/lib/affiliate/post-review";
import { namedPlatform, type PostFormat } from "@/lib/affiliate/post-format";
import { loadMarketingCampaignRecords } from "@/lib/affiliate/roi-store";
import { BackToSite } from "@/components/affiliate/BackToSite";
import { DashboardWash } from "@/components/affiliate/DashboardWash";
import { FeatureTour } from "@/components/affiliate/FeatureTour";
import { WelcomeArrival } from "@/components/affiliate/WelcomeArrival";
import { affiliateFeatureTourPending, dashboardTourSteps } from "@/lib/affiliate/feature-tour";
import { welcomePending } from "@/lib/affiliate/session";
import { readSocialOnboarding } from "@/lib/affiliate/social-onboarding";
import { supportNeedsAffiliate } from "@/lib/affiliate/support-rules";
import { listSupportTickets } from "@/lib/affiliate/support-store";
import { changeAffiliatePassword, finishAffiliateFeatureTour, logoutAffiliatePortal, startAffiliateFeatureTour } from "../actions";
import { currentAffiliate } from "../current";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const overview = "/affiliates/overview";
const marketingTools = "/affiliates/marketing";
const createPost = "/affiliates/posts/new";
const submissions = "/affiliates/posts";
const myCampaigns = "/affiliates/campaigns";
const stats = "/affiliates/stats";
const payments = "/affiliates/payouts";
const orders = "/affiliates/orders";
const agreements = "/affiliates/contracts";
const legacyCompliance = "/affiliates/compliance";
const connected = "/affiliates/connect";
const support = "/affiliates/support";

function needsPostAction(post: { contentStatus: string; publicationStatus: string | null; liveFixNote?: string }) {
  if (post.liveFixNote && post.publicationStatus !== "verification_pending") return true;
  if (post.contentStatus === "revision_requested" || post.publicationStatus === "verification_failed") return true;
  return post.contentStatus === "approved" && (post.publicationStatus === "awaiting_publication" || post.publicationStatus === null);
}

const PLATFORM_ORDER = ["TikTok", "Instagram", "Facebook", "YouTube", "Snapchat"] as const;

function approvedPlatform(post: { format: PostFormat | null; agreementPlatform: string }) {
  return namedPlatform(post.format, post.agreementPlatform);
}

function approvedLinkWords(posts: { format: PostFormat | null; agreementPlatform: string }[]) {
  const names = PLATFORM_ORDER.filter((name) => posts.some((post) => approvedPlatform(post) === name));
  if (names.length === 0) return "live";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} or ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, or ${names[names.length - 1]}`;
}

function approvedMessage(posts: { format: PostFormat | null; agreementPlatform: string }[]) {
  const where = approvedLinkWords(posts);
  if (posts.length === 1) return `A post was approved. Publish it, then paste the ${where} link.`;
  return `${posts.length} posts were approved. Publish each one, then paste the ${where} link.`;
}

export default async function AffiliateDashboardLayout({ children }: { children: ReactNode }) {
  const affiliate = await currentAffiliate();
  if (!affiliate) redirect("/affiliates");
  const [ownAgreements, records, supportReplies, socialOnboarding, tourPending] = await Promise.all([
    memo(`agreements:${affiliate.code}`, () => loadAffiliateAgreements(affiliate.code)).catch(() => null),
    memo("campaign-records", () => loadMarketingCampaignRecords()).catch(() => null),
    memo(`support:${affiliate.code}`, () => listSupportTickets({ code: affiliate.code }))
      .then((tickets) => tickets.filter(supportNeedsAffiliate).length)
      .catch(() => 0),
    readSocialOnboarding(affiliate.code).catch(() => "skipped" as const),
    affiliateFeatureTourPending(affiliate.code).catch(() => false),
  ]);
  const postsOpen = ownAgreements ? hasAcceptedAgreement(ownAgreements) : false;
  let approvedPosts: { id: string; format: PostFormat | null; agreementPlatform: string }[] = [];
  let postsNeedingAction = 0;
  let ownPosts: { campaign: string; contentStatus: string }[] = [];
  if (postsOpen) {
    try {
      const posts = await memo(`submissions:${affiliate.code}`, () => loadContentSubmissions(affiliate.code));
      ownPosts = posts;
      void remindManualReports(affiliate.email, posts).catch((error) => {
        console.error("[affiliate] manual report reminder failed", error instanceof Error ? error.message : "unknown");
      });
      approvedPosts = posts
        .filter((post) => post.contentStatus === "approved" && post.publicationStatus === "awaiting_publication")
        .map((post) => ({ id: post.id, format: post.format, agreementPlatform: post.agreementPlatform }));
      postsNeedingAction = posts.filter(needsPostAction).length;
    } catch {
      approvedPosts = [];
      postsNeedingAction = 0;
    }
  }
  const agreementWaiting = ownAgreements ? sentAgreementWaiting(ownAgreements) : false;
  let campaignInvites = 0;
  try {
    campaignInvites = records ? newCampaignInvitations(records, affiliate.code, ownPosts) : 0;
  } catch {
    campaignInvites = 0;
  }
  const submissionBadge = postsOpen && postsNeedingAction > 0 ? postsNeedingAction : undefined;
  const campaignBadge = campaignInvites > 0 ? campaignInvites : undefined;
  const createItem: AreaNavItem = { href: createPost, label: "Create post", tour: "create-post" };
  const submissionsItem: AreaNavItem = { href: submissions, label: "My posts", badge: submissionBadge, tour: "my-posts" };
  const nav: AreaNavItem[] = [
    { href: overview, label: "Overview", icon: "overview", active: [overview], tour: "overview" },
    { href: marketingTools, label: "My marketing tools", icon: "marketing", active: [marketingTools, "/affiliates/tracking-link"], tour: "marketing" },
    { href: agreementWaiting ? AFFILIATE_AGREEMENTS_PATH : submissions, label: "Content", icon: "content", active: [submissions, createPost, myCampaigns, agreements], badge: submissionBadge },
    { href: stats, label: "Stats", icon: "stats", active: [stats] },
    { href: payments, label: "Payouts", icon: "payouts", active: [payments, orders] },
    { href: support, label: "Support", icon: "support", active: [support], badge: supportReplies > 0 ? supportReplies : undefined, tour: "support" },
    { href: connected, label: "Settings", icon: "settings", active: [legacyCompliance, connected], tour: "settings" },
  ];
  const groups: DashboardGroup[] = [
    {
      paths: [submissions, createPost, myCampaigns, agreements],
      items: [createItem, submissionsItem, { href: myCampaigns, label: "My campaigns", badge: campaignBadge, tour: "my-campaigns" }, { href: agreements, label: "My agreement", badge: agreementWaiting ? 1 : undefined, tour: "my-agreement" }],
    },
  ];

  const welcome = await welcomePending();

  return (
    <WelcomeArrival name={affiliate.name} welcome={welcome}>
    {socialOnboarding !== "pending" && tourPending ? <FeatureTour steps={dashboardTourSteps("affiliate")} finish={finishAffiliateFeatureTour} /> : null}
    <section className="relative isolate px-4 pt-8 pb-[calc(max(0.5rem,env(safe-area-inset-bottom))+3rem)] text-ink sm:px-6 sm:pt-10 sm:pb-16">
      <DashboardWash />
      <div className="mx-auto max-w-[112rem]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1>
            <PortalBrand badge="Affiliates" />
          </h1>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            <BackToSite />
            <WalkThroughButton action={startAffiliateFeatureTour} href={overview} />
          </div>
        </div>
        <p className="mt-4 max-w-2xl text-taupe">
          See your posts, campaigns, stats, payouts, support, and settings.
        </p>
        <PortalLegalLinks className="mt-3" />
        {approvedPosts.length > 0 ? (
          <ApprovedPostsNotice
            code={affiliate.code}
            ids={approvedPosts.map((post) => post.id)}
            message={approvedMessage(approvedPosts)}
          />
        ) : null}
        <div className="mt-8 xl:grid xl:grid-cols-[minmax(18rem,max-content)_minmax(0,1fr)] xl:items-start xl:gap-8">
          <div className="z-20 flex flex-col gap-4 xl:sticky xl:top-6 xl:self-start">
            <ProfileCard
              name={affiliate.name}
              email={affiliate.email}
              role="Affiliate"
              avatarUrl={affiliate.avatarUrl}
              signOut={logoutAffiliatePortal}
              changePassword={changeAffiliatePassword}
            />
            <AreaNav label="Affiliate portal" items={nav} />
          </div>
          <div className="mt-8 min-w-0 xl:mt-0">
            <DashboardSections groups={groups}>{children}</DashboardSections>
          </div>
        </div>
      </div>
    </section>
    </WelcomeArrival>
  );
}
