"use server";

import { visibleReportSections, type SocialNetwork } from "@/lib/affiliate/marketing";
import { loadMarketingReports } from "@/lib/affiliate/marketing-store";
import { forgetAffiliateMemo } from "@/lib/affiliate/memo";
import { normalizeAffiliateCode } from "@/lib/affiliate/code";
import { syncAffiliateSocialReports } from "@/lib/affiliate/social-sync";
import { SocialError, loadSocialAccounts, reportingAccounts } from "@/lib/affiliate/social-store";
import { adminIsSignedIn } from "@/lib/affiliate/session";

type SocialAccountSection = {
  network: SocialNetwork;
  accountId: string;
  accountName: string;
  collected: boolean;
  reconnect: boolean;
  months: {
    month: string;
    impressions: number;
    reach: number;
    likes: number;
    comments: number;
    shares: number;
    saves: number;
  }[];
};

const refreshing = new Map<string, Promise<SocialAccountSection[] | null>>();

export async function refreshAccountSocialReports(code: string) {
  if (!(await adminIsSignedIn())) return null;
  const normalized = normalizeAffiliateCode(code);
  if (!normalized) return null;
  const current = refreshing.get(normalized);
  if (current) return current;
  const next = loadFreshAccountReports(normalized).finally(() => refreshing.delete(normalized));
  refreshing.set(normalized, next);
  return next;
}

async function loadFreshAccountReports(code: string) {
  const failed = new Map<string, "expired" | "unavailable">();
  try {
    const result = await syncAffiliateSocialReports(code);
    for (const account of result.failed) failed.set(`${account.network}:${account.accountId}`, account.reason === "expired" ? "expired" : "unavailable");
  } catch (error) {
    if (!(error instanceof SocialError)) {
      console.error("[affiliate] social account refresh failed", error instanceof Error ? error.message : "unknown");
    }
  }
  forgetAffiliateMemo(["marketing-reports"]);
  try {
    const [reports, accounts] = await Promise.all([loadMarketingReports(code), loadSocialAccounts(code)]);
    return visibleReportSections(reports, reportingAccounts(accounts))
      .filter((section) => section.code === code)
      .map((section) => {
        const reason = failed.get(`${section.network}:${section.accountId}`);
        return {
          network: section.network,
          accountId: section.accountId,
          accountName: section.accountName,
          collected: reason == null,
          reconnect: reason === "expired",
          months: section.months.map((month) => ({
            month: month.month,
            impressions: month.impressions,
            reach: month.reach,
            likes: month.likes,
            comments: month.comments,
            shares: month.shares,
            saves: month.saves,
          })),
        };
      });
  } catch (error) {
    console.error("[affiliate] social account refresh failed", error instanceof Error ? error.message : "unknown");
    return null;
  }
}
