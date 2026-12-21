import { normalizeAffiliateCode } from "./code";
import { loadDisclosureProofs } from "./disclosures";
import { affiliateFirebaseConfigured, affiliateFirestore } from "./firebase";
import { currentReportMonth, reportMonth } from "./marketing";
import { MarketingReportError, saveMarketingReport } from "./marketing-store";
import { loadMatchedFacebookPosts, saveMatchedFacebookPosts } from "./matched-posts";
import { campaignReports, rememberedFacebookPosts, type SocialPost } from "./social-match";
import { fetchFacebookPosts, fetchFacebookProfilePosts, fetchInstagramPosts, fetchSnapchatPosts, fetchTikTokPosts, fetchYouTubePosts, publishedPostsProfileError, readFacebookPost } from "./social-fetch";
import { refreshSnapchatToken, refreshTikTokToken, refreshYouTubeToken } from "./social-oauth";
import {
  SocialError,
  loadConnectionSecrets,
  markSocialReconnect,
  saveSnapchatConnection,
  saveTikTokConnection,
  saveYouTubeConnection,
  type FacebookPageSecret,
  type SnapchatConnectionSecret,
  type TikTokConnectionSecret,
  type YouTubeConnectionSecret,
} from "./social-store";

export type SocialSyncAccount = {
  network: "facebook" | "instagram" | "tiktok" | "youtube" | "snapchat";
  accountId: string;
  accountName: string;
  months: string[];
  reason?: "expired" | "unavailable";
};

export async function syncAffiliateSocialReports(code: string) {
  const normalized = normalizeAffiliateCode(code);
  if (!normalized) throw new SocialError("invalid");
  const connections = await loadConnectionSecrets(normalized);
  if (connections.length === 0) throw new SocialError("unconnected");
  const proofs = await loadDisclosureProofs(normalized);
  const proofUrls = [...new Set([
    ...proofs.flatMap((proof) => (proof.postUrl ? [proof.postUrl] : [])),
    ...(await publishedPostUrls(normalized)),
  ])];
  const accounts: SocialSyncAccount[] = [];
  const failed: SocialSyncAccount[] = [];
  for (const connection of connections) {
    if (connection.network === "facebook") {
      for (const page of connection.pages) {
        await syncFacebookPage({
          code: normalized,
          proofUrls,
          page,
          accounts,
          failed,
        });
        if (!page.instagramAccountId) continue;
        await syncAccount({
          code: normalized,
          proofUrls,
          network: "instagram",
          accountId: page.instagramAccountId,
          accountName: page.instagramAccountName ?? page.instagramAccountId,
          load: () => fetchInstagramPosts(page),
          accounts,
          failed,
        });
      }
      continue;
    }
    if (connection.network === "instagram") {
      await syncAccount({
        code: normalized,
        proofUrls,
        network: "instagram",
        accountId: connection.accountId,
        accountName: connection.accountName,
        load: () => fetchInstagramPosts({
          accountId: connection.accountId,
          accountName: connection.accountName,
          accessToken: connection.accessToken,
          instagramAccountId: connection.accountId,
          instagramAccountName: connection.accountName,
        }),
        accounts,
        failed,
      });
      continue;
    }
    if (connection.network === "snapchat") {
      await syncAccount({
        code: normalized,
        proofUrls,
        network: "snapchat",
        accountId: connection.accountId,
        accountName: connection.accountName,
        matched: true,
        load: async () => {
          const current = await currentSnapchatConnection(connection);
          return fetchSnapchatPosts(current);
        },
        accounts,
        failed,
      });
      continue;
    }
    if (connection.network === "youtube") {
      await syncAccount({
        code: normalized,
        proofUrls,
        network: "youtube",
        accountId: connection.accountId,
        accountName: connection.accountName,
        load: async () => {
          const current = await currentYouTubeConnection(connection);
          return fetchYouTubePosts(current);
        },
        accounts,
        failed,
      });
      continue;
    }
    await syncAccount({
      code: normalized,
      proofUrls,
      network: "tiktok",
      accountId: connection.accountId,
      accountName: connection.accountName,
      load: async () => {
        const current = await freshTikTok(connection);
        return fetchTikTokPosts(current);
      },
      accounts,
      failed,
    });
  }
  if (accounts.length === 0) throw new SocialError("unavailable");
  return { code: normalized, accounts, failed };
}

async function syncFacebookPage(input: {
  code: string;
  proofUrls: string[];
  page: FacebookPageSecret;
  accounts: SocialSyncAccount[];
  failed: SocialSyncAccount[];
}) {
  const page = input.page;
  try {
    const saved = await loadMatchedFacebookPosts(input.code, page.accountId);
    const feed = await facebookFeed(page);
    const refreshed: SocialPost[] = [];
    for (const post of saved) {
      const next = await readFacebookPost(page, post.id);
      if (next) refreshed.push(next);
    }
    const posts = rememberedFacebookPosts({
      saved,
      refreshed,
      feed,
      code: input.code,
      proofUrls: input.proofUrls,
    });
    await saveMatchedFacebookPosts(input.code, posts);
    const rows = campaignReports({
      code: input.code,
      posts,
      proofUrls: input.proofUrls,
      accounts: [{ network: "facebook", accountId: page.accountId, accountName: page.accountName }],
      monthsByAccount: new Map([[`facebook:${page.accountId}`, monthsIn(posts)]]),
      alreadyMatched: true,
    });
    if (rows.length === 0) throw new SocialError("invalid");
    for (const row of rows) await saveMarketingReport(row);
    await markSocialReconnect(input.code, "facebook", false);
    input.accounts.push({
      network: "facebook",
      accountId: page.accountId,
      accountName: page.accountName,
      months: rows.map((row) => row.month),
    });
  } catch (error) {
    if (error instanceof MarketingReportError && error.code === "missing") throw new SocialError("invalid");
    if (error instanceof SocialError && error.code === "expired") await markSocialReconnect(input.code, "facebook", true);
    const detail = error instanceof SocialError ? [error.code, error.detail].filter(Boolean).join(" ") : "unavailable";
    console.error("[affiliate] social sync failed", "facebook", detail);
    input.failed.push({
      network: "facebook",
      accountId: page.accountId,
      accountName: page.accountName,
      months: [],
      reason: error instanceof SocialError && error.code === "expired" ? "expired" : "unavailable",
    });
  }
}

async function facebookFeed(page: FacebookPageSecret) {
  try {
    return await fetchFacebookPosts(page);
  } catch (error) {
    if (!publishedPostsProfileError(error)) throw error;
    return fetchFacebookProfilePosts({ accountId: page.accountId, accountName: page.accountName, accessToken: page.accessToken });
  }
}

async function syncAccount(input: {
  code: string;
  proofUrls: string[];
  network: SocialSyncAccount["network"];
  accountId: string;
  accountName: string;
  load: () => Promise<SocialPost[]>;
  matched?: boolean;
  accounts: SocialSyncAccount[];
  failed: SocialSyncAccount[];
}) {
  try {
    const posts = await input.load();
    const months = monthsIn(posts);
    const rows = campaignReports({
      code: input.code,
      posts,
      proofUrls: input.proofUrls,
      accounts: [{ network: input.network, accountId: input.accountId, accountName: input.accountName }],
      monthsByAccount: new Map([[`${input.network}:${input.accountId}`, months]]),
      alreadyMatched: input.matched,
    });
    if (rows.length === 0) throw new SocialError("invalid");
    for (const row of rows) await saveMarketingReport(row);
    await markSocialReconnect(input.code, reconnectNetwork(input.network), false);
    input.accounts.push({
      network: input.network,
      accountId: input.accountId,
      accountName: input.accountName,
      months: rows.map((row) => row.month),
    });
  } catch (error) {
    if (error instanceof MarketingReportError && error.code === "missing") throw new SocialError("invalid");
    if (error instanceof SocialError && error.code === "expired") {
      await markSocialReconnect(input.code, reconnectNetwork(input.network), true);
    }
    console.error("[affiliate] social sync failed", input.network, error instanceof SocialError ? error.code : "unavailable");
    input.failed.push({
      network: input.network,
      accountId: input.accountId,
      accountName: input.accountName,
      months: [],
      reason: error instanceof SocialError && error.code === "expired" ? "expired" : "unavailable",
    });
  }
}

async function freshTikTok(connection: TikTokConnectionSecret) {
  if (tokenFresh(connection.expiresAt) || !connection.refreshToken) return connection;
  const refreshed = await refreshTikTokToken(connection.refreshToken);
  const next: TikTokConnectionSecret = {
    ...connection,
    accessToken: refreshed.accessToken,
    refreshToken: refreshed.refreshToken || connection.refreshToken,
    expiresAt: refreshed.expiresAt,
  };
  await saveTikTokConnection(next);
  return next;
}

export async function currentTikTokConnection(connection: TikTokConnectionSecret) {
  return freshTikTok(connection);
}

export async function currentSnapchatConnection(connection: SnapchatConnectionSecret) {
  if (tokenFresh(connection.expiresAt) || !connection.refreshToken) return connection;
  const refreshed = await refreshSnapchatToken(connection.refreshToken);
  const next: SnapchatConnectionSecret = {
    ...connection,
    accessToken: refreshed.accessToken,
    refreshToken: refreshed.refreshToken || connection.refreshToken,
    expiresAt: refreshed.expiresAt,
  };
  await saveSnapchatConnection(next);
  return next;
}

export async function currentYouTubeConnection(connection: YouTubeConnectionSecret) {
  if (tokenFresh(connection.expiresAt) || !connection.refreshToken) return connection;
  const refreshed = await refreshYouTubeToken(connection.refreshToken);
  const next: YouTubeConnectionSecret = {
    ...connection,
    accessToken: refreshed.accessToken,
    refreshToken: refreshed.refreshToken || connection.refreshToken,
    expiresAt: refreshed.expiresAt,
  };
  await saveYouTubeConnection(next);
  return next;
}

function reconnectNetwork(network: SocialSyncAccount["network"]) {
  if (network === "tiktok") return "tiktok";
  if (network === "youtube") return "youtube";
  if (network === "snapchat") return "snapchat";
  return "facebook";
}

function tokenFresh(expiresAt: string | null) {
  if (!expiresAt) return false;
  const time = new Date(expiresAt).getTime();
  return Number.isFinite(time) && time > Date.now() + 60_000;
}

async function publishedPostUrls(code: string) {
  if (!affiliateFirebaseConfigured()) return [];
  const snap = await affiliateFirestore().collection("contentSubmissions").where("code", "==", code).get();
  return snap.docs.flatMap((doc) => {
    const url = doc.data().postUrl;
    return typeof url === "string" && url.trim() ? [url.trim()] : [];
  });
}

function monthsIn(posts: readonly SocialPost[]) {
  const months = new Set<string>([currentReportMonth()]);
  for (const post of posts) {
    const month = reportMonth(post.createdAt);
    if (month) months.add(month);
  }
  return [...months].sort();
}
