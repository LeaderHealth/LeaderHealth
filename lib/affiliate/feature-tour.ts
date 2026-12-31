import { normalizeAffiliateCode } from "./code";
import { affiliateFirebaseConfigured, affiliateFirestore } from "./firebase";

export type TourStep = {
  key: string;
  title: string;
  body: string;
  points: string[];
  href: string;
  section?: string;
};

const AFFILIATE_TOUR: TourStep[] = [
  {
    key: "overview",
    title: "Overview",
    href: "/affiliates/overview",
    body: "This month and last month, on one page.",
    points: [
      "Performance: views, engagements, and visits from your link.",
      "Your agreement: posts required, and how many are verified.",
      "Payments so far, campaign posts, and recent posts.",
    ],
  },
  {
    key: "marketing",
    title: "My marketing tools",
    href: "/affiliates/marketing",
    body: "These open after you accept the agreement. Share them so visits and orders are credited to you.",
    points: [
      "Tracking link: every visit through it is credited to you.",
      "Promo code and promo link: the code fills in on the products it covers.",
      "Share kit: a QR code for your link, plus Leader Health logos.",
    ],
  },
  {
    key: "my-posts",
    title: "My posts",
    href: "/affiliates/posts",
    body: "Every post you have sent, and where it stands.",
    points: [
      "Drafts, waiting on review, changes requested, approved, and live.",
      "An advertising rights request is on that post. Accept locks the fee and the days. Decline leaves the rest of the pay unchanged.",
    ],
  },
  {
    key: "create-post",
    title: "Create post",
    href: "/affiliates/posts/new",
    body: "Write the caption, add the files, and send it for review.",
    points: [],
  },
  {
    key: "my-campaigns",
    title: "My campaigns",
    href: "/affiliates/campaigns",
    body: "Accept an invite and follow the posts it asks for.",
    points: [],
  },
  {
    key: "my-agreement",
    title: "My agreement",
    href: "/affiliates/contracts",
    body: "Read the agreement, ask a question, and sign.",
    points: [],
  },
  {
    key: "stats-social",
    title: "Social media",
    href: "/affiliates/stats",
    section: "social",
    body: "Views and engagements on Instagram, Facebook, TikTok, YouTube, and Snapchat.",
    points: ["Switch this month, last month, or the last 90 days."],
  },
  {
    key: "stats-web",
    title: "Website traffic",
    href: "/affiliates/stats",
    section: "web",
    body: "Clicks on your tracking link and views of Leader Health pages.",
    points: [],
  },
  {
    key: "stats-posts",
    title: "Content",
    href: "/affiliates/stats",
    section: "posts",
    body: "How each post performed.",
    points: [],
  },
  {
    key: "stats-orders",
    title: "Orders",
    href: "/affiliates/stats",
    section: "labs",
    body: "Paid orders from your tracking link and promo code, counted together. Medications and labs are included. Pay is on Payouts.",
    points: [],
  },
  {
    key: "payouts-earnings",
    title: "Earnings",
    href: "/affiliates/payouts",
    section: "earnings",
    body: "Monthly amounts for agreement, campaign, social, website, and advertising rights.",
    points: ["Agreement, campaign, social, website, and advertising rights amounts for the month."],
  },
  {
    key: "payouts-history",
    title: "Payout history",
    href: "/affiliates/payouts",
    section: "history",
    body: "What was approved, sent, and recorded.",
    points: [],
  },
  {
    key: "support",
    title: "Support",
    href: "/affiliates/support",
    body: "Open a ticket to Leader Health. Replies show here.",
    points: [
      "Choose a topic and how urgent it is, then write the message.",
      "Attach a photo or video if it helps.",
      "Close a ticket when you are done, or send a message to reopen it.",
    ],
  },
  {
    key: "settings",
    title: "Settings",
    href: "/affiliates/connect",
    body: "Connect the accounts you post from. Leader Health reads stats and does not post.",
    points: [
      "TikTok, Instagram, Facebook, YouTube, and Snapchat, each on its own card.",
      "A connected account fills in the views and engagements that network provides.",
      "You can change or disconnect an account. Connecting is encouraged and is not required.",
    ],
  },
];

function adminTour(fullAccess: boolean): TourStep[] {
  return [
    {
      key: "overview",
      title: "Overview",
      href: "/admin/affiliates/overview",
      body: "What needs you today, then how the program is doing this month and last month.",
      points: [
        "Needs your action: posts to review, agreement changes, payouts not sent, applications, failed link checks, and traffic spikes.",
        "Program at a glance, marketing and sales, and this month's agreements.",
        "Payouts waiting, top affiliates, and recent activity.",
      ],
    },
    {
      key: "accounts",
      title: "Accounts",
      href: "/admin/affiliates/accounts",
      body: fullAccess
        ? "Each person's profile, agreement, posts, and month."
        : "Each person's profile, agreement, posts, and month. Applications stay with an Admin.",
      points: [],
    },
    ...(fullAccess
      ? [
          {
            key: "applications",
            title: "Applications",
            href: "/admin/affiliates/add-an-affiliate",
            body: "Send an application link and choose how that affiliate gets paid. You approve them before the account is made.",
            points: [],
          },
          {
            key: "pending-applications",
            title: "Pending applications",
            href: "/admin/affiliates/applications",
            body: "Applications waiting for approval. Approve or decline each one.",
            points: [],
          },
        ]
      : []),
    {
      key: "promo-codes",
      title: "Promo codes",
      href: "/admin/affiliates/promo-codes",
      body: fullAccess ? "Assign a code, or remove it from an affiliate." : "See who a code is assigned to.",
      points: [],
    },
    {
      key: "tracking-links",
      title: "Tracking links",
      href: "/admin/affiliates/tracking-links",
      body: "Copy each affiliate's link and promo link.",
      points: [],
    },
    {
      key: "submissions",
      title: "All submissions",
      href: "/admin/affiliates/posts",
      body: "Every post, in the same review screen.",
      points: [
        "The list is on the left. Search, filter, and sort oldest or newest.",
        "Select a post. The slides, checks, and decision sit on the right.",
      ],
    },
    {
      key: "pending-posts",
      title: "Pending approvals",
      href: "/admin/affiliates/posts/pending",
      body: "Posts waiting for your review.",
      points: [
        "Leave the note empty and the button says Approve.",
        "Write a note and that button becomes Request changes. Decline needs a note too.",
        "Saved replies fill the note.",
      ],
    },
    {
      key: "campaigns",
      title: "Campaigns",
      href: "/admin/affiliates/campaigns",
      body: "Save a draft, send it to affiliates, and follow it through to completed.",
      points: [],
    },
    {
      key: "published",
      title: "Published content",
      href: "/admin/affiliates/posts/published",
      body: "Live posts, including a link that still needs a check.",
      points: [
        "The live link, views, and advertising rights sit beside the slides.",
        "Send a note and the post stays published while the affiliate updates it. Take down needs a note.",
        "Request advertising rights once the post is verified. The fee is owed when the affiliate accepts.",
      ],
    },
    ...(fullAccess
      ? [
          {
            key: "research-scouting",
            title: "Creator scouting",
            href: "/admin/affiliates/research/scouting",
            body: "Search DarkUGC, save a creator, and onboard them as an affiliate before any Trybe invite.",
            points: [
              "Outreach stays manual. Paste the application link into the message.",
              "Use Trybe only if you need an ad video after the person is an affiliate.",
            ],
          },
          {
            key: "research-library",
            title: "Ad creative library",
            href: "/admin/affiliates/research/library",
            body: "Trybe ad videos, not campaign posts. Approval stays in Trybe.",
            points: [
              "Copy the tagged ad name and destination URL when you build the ad.",
              "A Trybe flat fee stays in Trybe.",
              "Creators connect Instagram for partnership ads. They do not connect an ads account.",
            ],
          },
          {
            key: "research-scoreboard",
            title: "Ad scoreboard",
            href: "/admin/affiliates/research/scoreboard",
            body: "Trybe spend, purchases, return, and Trybe earnings. These figures are reporting and stay off Payouts.",
            points: ["Use them to decide who gets more budget and which kind of creator to scout."],
          },
        ]
      : []),
    {
      key: "roi",
      title: "ROI",
      href: "/admin/affiliates/roi",
      body: "Cost, revenue, and profit for each campaign. These totals stay in admin and do not change affiliate pay.",
      points: [],
    },
    {
      key: "social",
      title: "Social media",
      href: "/admin/affiliates/social",
      body: "Views and engagements by network and by affiliate.",
      points: [],
    },
    {
      key: "website",
      title: "Website traffic",
      href: "/admin/affiliates/reporting",
      body: "Tracking-link clicks, page views, and a spike you can review.",
      points: [],
    },
    {
      key: "orders",
      title: "Orders",
      href: "/admin/affiliates/orders",
      body: "Paid orders in the dates you pick. Medications and labs are included.",
      points: [],
    },
    {
      key: "payouts",
      title: "Payouts",
      href: "/admin/affiliates/payouts",
      body: fullAccess
        ? "Approve a payout, send the money, then record it here."
        : "You can see payouts. Approving and recording a payment stays with an Admin.",
      points: [
        "Each month splits into needs approval, approved, on hold, and paid.",
        "The pay types are agreement, campaign, social, website, and advertising rights.",
        "Trybe amounts stay off Payouts.",
      ],
    },
    {
      key: "support",
      title: "Support",
      href: "/admin/affiliates/support",
      body: "Questions from affiliates.",
      points: ["Open a ticket to read the thread.", "Reply here, then close it when it is solved.", "An affiliate can reopen a ticket by sending another message."],
    },
    ...(fullAccess
      ? [
          {
            key: "team",
            title: "Team",
            href: "/admin/affiliates/team",
            body: "Invite an admin or a sub admin, change their access, and sign a browser out.",
            points: [],
          },
          {
            key: "payment-rates",
            title: "Payment rates",
            href: "/admin/affiliates/settings/payments",
            body: "Payment rates for agreements, campaigns, social, and website. Enter $0 to pause a rate.",
            points: [],
          },
        ]
      : []),
    {
      key: "records",
      title: "Compliance records",
      href: "/admin/affiliates/records",
      body: fullAccess
        ? "Account changes, payment authorizations, and reviews. Records are kept and are not edited."
        : "Compliance records. Team and payment rates stay with an Admin.",
      points: fullAccess ? [] : ["Account changes, payment authorizations, and reviews. Records are kept and are not edited."],
    },
  ];
}

export function dashboardTourSteps(audience: "affiliate" | "admin" | "sub") {
  if (audience === "affiliate") return AFFILIATE_TOUR;
  return adminTour(audience === "admin");
}

export function featureTourPending(value: unknown) {
  return value === "pending";
}

const ADMIN_ID = /^[A-Za-z0-9_-]{20,80}$/;

export async function affiliateFeatureTourPending(code: string) {
  if (!affiliateFirebaseConfigured()) return false;
  const normalized = normalizeAffiliateCode(code);
  if (!normalized) return false;
  const snap = await affiliateFirestore().collection("affiliates").doc(normalized).get();
  return featureTourPending(snap.data()?.featureTour);
}

export async function beginAffiliateFeatureTour(code: string) {
  if (!affiliateFirebaseConfigured()) return false;
  const normalized = normalizeAffiliateCode(code);
  if (!normalized) return false;
  const ref = affiliateFirestore().collection("affiliates").doc(normalized);
  const snap = await ref.get();
  if (!snap.exists) return false;
  await ref.update({ featureTour: "pending" });
  return true;
}

export async function completeAffiliateFeatureTour(code: string) {
  if (!affiliateFirebaseConfigured()) return false;
  const normalized = normalizeAffiliateCode(code);
  if (!normalized) return false;
  const ref = affiliateFirestore().collection("affiliates").doc(normalized);
  const snap = await ref.get();
  if (!snap.exists) return false;
  await ref.update({ featureTour: "done" });
  return true;
}

export async function adminFeatureTourPending(id: string) {
  if (!affiliateFirebaseConfigured() || !ADMIN_ID.test(id)) return false;
  const snap = await affiliateFirestore().collection("admins").doc(id).get();
  return featureTourPending(snap.data()?.featureTour);
}

export async function beginAdminFeatureTour(id: string) {
  if (!affiliateFirebaseConfigured() || !ADMIN_ID.test(id)) return false;
  const ref = affiliateFirestore().collection("admins").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return false;
  await ref.update({ featureTour: "pending" });
  return true;
}

export async function completeAdminFeatureTour(id: string) {
  if (!affiliateFirebaseConfigured() || !ADMIN_ID.test(id)) return false;
  const ref = affiliateFirestore().collection("admins").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return false;
  await ref.update({ featureTour: "done" });
  return true;
}

const OWNER_TOUR = "ownerFeatureTour";

export async function ownerFeatureTourPending() {
  if (!affiliateFirebaseConfigured()) return false;
  const snap = await affiliateFirestore().collection("dashboard").doc(OWNER_TOUR).get();
  return featureTourPending(snap.data()?.featureTour);
}

export async function beginOwnerFeatureTour() {
  if (!affiliateFirebaseConfigured()) return false;
  await affiliateFirestore().collection("dashboard").doc(OWNER_TOUR).set({ featureTour: "pending" }, { merge: true });
  return true;
}

export async function completeOwnerFeatureTour() {
  if (!affiliateFirebaseConfigured()) return false;
  await affiliateFirestore().collection("dashboard").doc(OWNER_TOUR).set({ featureTour: "done" }, { merge: true });
  return true;
}
