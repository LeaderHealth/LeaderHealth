import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AreaNav, type AreaNavItem } from "@/components/affiliate/AreaNav";
import { DashboardSections, type DashboardGroup } from "@/components/affiliate/DashboardSections";
import { PortalLegalLinks } from "@/components/affiliate/PortalLegalLinks";
import { PortalBrand } from "@/components/affiliate/PortalBrand";
import { ProfileCard, WalkThroughButton } from "@/components/affiliate/ProfileCard";
import { adminAccountProfile } from "@/lib/affiliate/admin-profile";
import { listOpenApplications } from "@/lib/affiliate/applications";
import { memo } from "@/lib/affiliate/memo";
import { affiliateFirebaseConfigured } from "@/lib/affiliate/firebase";
import { loadContentSubmissions } from "@/lib/affiliate/post-review";
import { adminHasFullAccess, adminSessionActor, welcomePending } from "@/lib/affiliate/session";
import { supportNeedsAdmin } from "@/lib/affiliate/support-rules";
import { listSupportTickets } from "@/lib/affiliate/support-store";
import { BackToSite } from "@/components/affiliate/BackToSite";
import { DashboardWash } from "@/components/affiliate/DashboardWash";
import { FeatureTour } from "@/components/affiliate/FeatureTour";
import { WelcomeArrival } from "@/components/affiliate/WelcomeArrival";
import { adminFeatureTourPending, dashboardTourSteps, ownerFeatureTourPending } from "@/lib/affiliate/feature-tour";
import { finishAdminFeatureTour, logoutAffiliateAdmin, startAdminFeatureTour } from "../actions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const overview = "/admin/affiliates/overview";
const accounts = "/admin/affiliates/accounts";
const applications = "/admin/affiliates/add-an-affiliate";
const pendingApplications = "/admin/affiliates/applications";
const promoCodes = "/admin/affiliates/promo-codes";
const trackingLinks = "/admin/affiliates/tracking-links";
const submissions = "/admin/affiliates/posts";
const pending = "/admin/affiliates/posts/pending";
const published = "/admin/affiliates/posts/published";
const campaigns = "/admin/affiliates/campaigns";
const campaignNew = "/admin/affiliates/campaigns/new";
const research = "/admin/affiliates/research";
const researchScouting = "/admin/affiliates/research/scouting";
const researchSamples = "/admin/affiliates/research/samples";
const researchLibrary = "/admin/affiliates/research/library";
const researchScoreboard = "/admin/affiliates/research/scoreboard";
const researchPaths = [research, researchScouting, researchSamples, researchLibrary, researchScoreboard];
const roi = "/admin/affiliates/roi";
const social = "/admin/affiliates/social";
const website = "/admin/affiliates/reporting";
const payouts = "/admin/affiliates/payouts";
const orders = "/admin/affiliates/orders";
const team = "/admin/affiliates/team";
const payments = "/admin/affiliates/settings/payments";
const records = "/admin/affiliates/records";
const compliance = "/admin/affiliates/compliance";
const support = "/admin/affiliates/support";

export default async function AdminDashboardLayout({ children }: { children: ReactNode }) {
  const actor = await adminSessionActor();
  if (!actor) redirect("/admin/affiliates");
  const fullAccess = adminHasFullAccess(actor);
  const [waitingPosts, openApplications, admin, waitingTickets] = await Promise.all([
    memo("submissions:all", () => loadContentSubmissions())
      .then((posts) => posts.filter((post) => post.contentStatus === "submitted").length)
      .catch(() => 0),
    fullAccess
      ? memo("open-applications", () => listOpenApplications())
          .then((rows) => rows.length)
          .catch(() => 0)
      : Promise.resolve(0),
    adminAccountProfile(),
    memo("support:all", () => listSupportTickets())
      .then((tickets) => tickets.filter(supportNeedsAdmin).length)
      .catch(() => 0),
  ]);
  const reviewBadge = waitingPosts > 0 ? waitingPosts : undefined;
  const nav: AreaNavItem[] = [
    { href: overview, label: "Overview", icon: "overview", active: [overview], tour: "overview" },
    {
      href: accounts,
      label: "Affiliates",
      icon: "affiliates",
      active: [accounts, applications, pendingApplications, "/admin/affiliates/add", promoCodes, trackingLinks],
    },
    { href: pending, label: "Content", icon: "content", active: [submissions, pending, published, campaigns, campaignNew], badge: reviewBadge },
    ...(fullAccess ? [{ href: research, label: "Research", icon: "research" as const, active: researchPaths }] : []),
    { href: social, label: "Stats", icon: "stats", active: [roi, social, website, orders] },
    { href: payouts, label: "Payouts", icon: "payouts", active: [payouts], tour: "payouts" },
    { href: support, label: "Support", icon: "support", active: [support], badge: waitingTickets > 0 ? waitingTickets : undefined, tour: "support" },
    { href: records, label: "Settings", icon: "settings", active: [records, compliance, team, payments] },
  ];
  const groups: DashboardGroup[] = [
    {
      paths: [accounts, applications, pendingApplications, "/admin/affiliates/add", promoCodes, trackingLinks],
      items: [
        { href: accounts, label: "Accounts", tour: "accounts" },
        ...(fullAccess ? [{ href: applications, label: "Applications", tour: "applications" }] : []),
        ...(fullAccess ? [{ href: pendingApplications, label: "Pending applications", badge: openApplications > 0 ? openApplications : undefined, tour: "pending-applications" }] : []),
        { href: promoCodes, label: "Promo codes", tour: "promo-codes" },
        { href: trackingLinks, label: "Tracking links", tour: "tracking-links" },
      ],
    },
    {
      paths: [submissions, pending, published, campaigns, campaignNew],
      items: [
        { href: submissions, label: "All submissions", tour: "submissions" },
        { href: pending, label: "Pending approvals", badge: reviewBadge, tour: "pending-posts" },
        { href: campaigns, label: "Campaigns", tour: "campaigns" },
        { href: published, label: "Published content", tour: "published" },
      ],
    },
    ...(fullAccess
      ? [{
          paths: researchPaths,
          items: [
            { href: research, label: "Creative research" },
            { href: researchScouting, label: "Creator scouting" },
            { href: researchSamples, label: "Sample tracker" },
            { href: researchLibrary, label: "Ad creative library" },
            { href: researchScoreboard, label: "Ad scoreboard" },
          ],
        }]
      : []),
    {
      paths: [roi, social, website, orders],
      items: [
        { href: roi, label: "ROI", tour: "roi" },
        { href: social, label: "Social media", tour: "social" },
        { href: website, label: "Website traffic", tour: "website" },
        { href: orders, label: "Orders", tour: "orders" },
      ],
    },
    {
      paths: [records, compliance, team, payments],
      items: [
        ...(fullAccess ? [{ href: team, label: "Team", tour: "team" }] : []),
        ...(fullAccess ? [{ href: payments, label: "Payment rates", tour: "payment-rates" }] : []),
        { href: records, label: "Compliance records", active: [records, compliance], tour: "records" },
      ],
    },
  ];
  const profileRole = actor.role === "owner" ? "Main admin" : actor.role === "admin" ? "Admin" : "Sub admin";
  const welcome = await welcomePending();
  const tourPending = "id" in actor
    ? await adminFeatureTourPending(actor.id).catch(() => false)
    : await ownerFeatureTourPending().catch(() => false);

  return (
    <WelcomeArrival name={admin?.name || "there"} welcome={welcome}>
    {tourPending ? <FeatureTour steps={dashboardTourSteps(actor.role === "sub" ? "sub" : "admin")} finish={finishAdminFeatureTour} /> : null}
    <section className="relative isolate px-4 pt-8 pb-[calc(max(0.5rem,env(safe-area-inset-bottom))+3rem)] text-ink sm:px-6 sm:pt-10 sm:pb-16">
      <DashboardWash />
      <div className="mx-auto max-w-[112rem]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1>
            <PortalBrand badge="Admin" />
          </h1>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            <BackToSite />
            <WalkThroughButton action={startAdminFeatureTour} href={overview} />
          </div>
        </div>
        <p className="mt-4 max-w-2xl text-taupe">
          Manage affiliate accounts, content, research, stats, payouts, support, and settings.
        </p>
        <PortalLegalLinks className="mt-3" />
        {affiliateFirebaseConfigured() ? (
          <div className="mt-8 xl:grid xl:grid-cols-[minmax(18rem,max-content)_minmax(0,1fr)] xl:gap-8">
            <div className="z-20 xl:self-stretch">
              <div className="flex flex-col gap-4 xl:sticky xl:top-6">
                {admin ? (
                  <ProfileCard
                    name={admin.name}
                    email={admin.email}
                    role={profileRole}
                    avatarUrl={admin.avatarUrl}
                    signOut={logoutAffiliateAdmin}
                  />
                ) : null}
                <AreaNav label="Affiliate admin" items={nav} origins={{ roi }} />
              </div>
            </div>
            <div className="mt-8 flex min-w-0 flex-col xl:mt-0">
              <DashboardSections groups={groups}>{children}</DashboardSections>
            </div>
          </div>
        ) : (
          <p className="mt-10 max-w-xl text-ink">
            Add FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY, then reload. For a local emulator, set
            FIREBASE_PROJECT_ID and FIRESTORE_EMULATOR_HOST instead.
          </p>
        )}
      </div>
    </section>
    </WelcomeArrival>
  );
}
