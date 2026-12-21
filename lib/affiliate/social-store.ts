import type { DocumentData } from "firebase-admin/firestore";
import { normalizeAffiliateCode } from "./code";
import { affiliateFirebaseConfigured, affiliateFirestore } from "./firebase";
import { type SocialNetwork } from "./marketing";

export class SocialError extends Error {
  code: "invalid" | "unavailable" | "unconnected" | "denied" | "page" | "channel" | "profile" | "setup" | "expired";
  detail?: string;

  constructor(code: SocialError["code"], detail?: string) {
    super(code);
    this.name = "SocialError";
    this.code = code;
    this.detail = detail;
  }
}

export type SocialAccountView = {
  code: string;
  network: SocialNetwork | "snapchat";
  accountId: string;
  accountName: string;
  needsReconnect: boolean;
  profile?: boolean;
};

export type FacebookPageSecret = {
  accountId: string;
  accountName: string;
  accessToken: string;
  instagramAccountId: string | null;
  instagramAccountName: string | null;
  graphHost?: "instagram";
};

export type FacebookConnectionSecret = {
  code: string;
  network: "facebook";
  pages: FacebookPageSecret[];
  userAccessToken: string | null;
  profileAccountId?: string | null;
  profileAccountName?: string | null;
  profileAccessToken?: string | null;
};

export type TikTokConnectionSecret = {
  code: string;
  network: "tiktok";
  accountId: string;
  accountName: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: string | null;
};

export type YouTubeConnectionSecret = {
  code: string;
  network: "youtube";
  accountId: string;
  accountName: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: string | null;
};

export type SnapchatConnectionSecret = {
  code: string;
  network: "snapchat";
  accountId: string;
  accountName: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: string | null;
};

export type InstagramConnectionSecret = {
  code: string;
  network: "instagram";
  accountId: string;
  accountName: string;
  accessToken: string;
  expiresAt: string | null;
};

export type ConnectionSecret = FacebookConnectionSecret | TikTokConnectionSecret | YouTubeConnectionSecret | SnapchatConnectionSecret | InstagramConnectionSecret;

type StoredNetwork = "facebook" | "tiktok" | "youtube" | "snapchat" | "instagram";

const ACCOUNT_ID = /^[A-Za-z0-9._-]{1,128}$/;

function requireDb() {
  if (!affiliateFirebaseConfigured()) throw new SocialError("unavailable");
  return affiliateFirestore();
}

function documentId(code: string, network: StoredNetwork) {
  return `${code}_${network}`;
}

function accountIdOf(value: unknown) {
  return typeof value === "string" && ACCOUNT_ID.test(value) ? value : null;
}

function labelOf(value: unknown) {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f]/g, "").trim();
  if (!text || text.length > 120) return null;
  return text;
}

function tokenOf(value: unknown) {
  if (typeof value !== "string") return null;
  const token = value.trim();
  if (!token || token.length > 4096 || /[\u0000-\u001f]/.test(token)) return null;
  return token;
}

function pageSecret(value: unknown): FacebookPageSecret | null {
  if (!value || typeof value !== "object") return null;
  const page = value as DocumentData;
  const accountId = accountIdOf(page.accountId);
  const accessToken = tokenOf(page.accessToken);
  if (!accountId || !accessToken) return null;
  return {
    accountId,
    accountName: labelOf(page.accountName) ?? accountId,
    accessToken,
    instagramAccountId: accountIdOf(page.instagramAccountId),
    instagramAccountName: labelOf(page.instagramAccountName),
  };
}

function viewsFrom(data: DocumentData | undefined): SocialAccountView[] {
  if (!data) return [];
  const code = normalizeAffiliateCode(data.code);
  if (!code) return [];
  if (data.network === "tiktok" || data.network === "youtube" || data.network === "snapchat" || data.network === "instagram") {
    const accountId = accountIdOf(data.accountId);
    if (!accountId) return [];
    return [{ code, network: data.network, accountId, accountName: labelOf(data.accountName) ?? accountId, needsReconnect: data.needsReconnect === true }];
  }
  if (data.network !== "facebook") return [];
  const pages = Array.isArray(data.pages) ? data.pages : [];
  const profileId = accountIdOf(data.profileAccountId);
  const profileToken = tokenOf(data.profileAccessToken);
  const accounts = pages.flatMap((page) => {
    const secret = pageSecret(page);
    if (!secret) return [];
    const accounts: SocialAccountView[] = [
      { code, network: "facebook", accountId: secret.accountId, accountName: secret.accountName, needsReconnect: data.needsReconnect === true, profile: Boolean(profileId && profileToken && secret.accountId === profileId) },
    ];
    if (secret.instagramAccountId) {
      accounts.push({
        code,
        network: "instagram",
        accountId: secret.instagramAccountId,
        accountName: secret.instagramAccountName ?? secret.instagramAccountId,
        needsReconnect: data.needsReconnect === true,
      });
    }
    return accounts;
  });
  if (profileId && profileToken && !accounts.some((account) => account.network === "facebook")) {
    accounts.push({
      code,
      network: "facebook",
      accountId: profileId,
      accountName: labelOf(data.profileAccountName) ?? profileId,
      needsReconnect: data.needsReconnect === true,
      profile: true,
    });
  }
  return accounts;
}

function secretFrom(data: DocumentData | undefined): ConnectionSecret | null {
  if (!data) return null;
  const code = normalizeAffiliateCode(data.code);
  if (!code) return null;
  if (data.network === "instagram") {
    const accountId = accountIdOf(data.accountId);
    const accessToken = tokenOf(data.accessToken);
    if (!accountId || !accessToken) return null;
    return {
      code,
      network: "instagram",
      accountId,
      accountName: labelOf(data.accountName) ?? accountId,
      accessToken,
      expiresAt: typeof data.expiresAt === "string" ? data.expiresAt : null,
    };
  }
  if (data.network === "tiktok" || data.network === "youtube" || data.network === "snapchat") {
    const accountId = accountIdOf(data.accountId);
    const accessToken = tokenOf(data.accessToken);
    if (!accountId || !accessToken) return null;
    return {
      code,
      network: data.network,
      accountId,
      accountName: labelOf(data.accountName) ?? accountId,
      accessToken,
      refreshToken: tokenOf(data.refreshToken) ?? "",
      expiresAt: typeof data.expiresAt === "string" ? data.expiresAt : null,
    };
  }
  if (data.network !== "facebook") return null;
  const pages = retainedFacebookPages(data);
  const profile = retainedFacebookProfile(data);
  if (pages.length === 0 && !profile.profileAccessToken) return null;
  return { code, network: "facebook", pages, userAccessToken: tokenOf(data.userAccessToken), ...profile };
}

export function reportingAccounts(accounts: readonly SocialAccountView[]) {
  return accounts.map((account) => ({ ...account, network: account.network }));
}

export async function loadSocialAccounts(code?: string) {
  if (!affiliateFirebaseConfigured()) return [];
  const normalized = code ? normalizeAffiliateCode(code) : null;
  if (code && !normalized) return [];
  const db = affiliateFirestore();
  const snap = normalized
    ? await db.collection("socialConnections").where("code", "==", normalized).get()
    : await db.collection("socialConnections").get();
  return snap.docs
    .flatMap((doc) => viewsFrom(doc.data()))
    .sort((left, right) => left.code.localeCompare(right.code) || left.network.localeCompare(right.network) || left.accountName.localeCompare(right.accountName));
}

export async function loadConnectionSecrets(code: string) {
  const normalized = normalizeAffiliateCode(code);
  if (!normalized) return [];
  const db = requireDb();
  const snap = await db.collection("socialConnections").where("code", "==", normalized).get();
  return snap.docs.flatMap((doc) => {
    const secret = secretFrom(doc.data());
    return secret ? [secret] : [];
  });
}

export function retainedFacebookPages(existing: DocumentData | null | undefined) {
  if (!existing || !Array.isArray(existing.pages)) return [];
  return existing.pages.flatMap((page) => {
    const secret = pageSecret(page);
    return secret ? [secret] : [];
  });
}

export function retainedFacebookProfile(existing: DocumentData | null | undefined) {
  const profileAccountId = accountIdOf(existing?.profileAccountId);
  const profileAccessToken = tokenOf(existing?.profileAccessToken);
  if (!profileAccountId || !profileAccessToken) return { profileAccountId: null, profileAccountName: null, profileAccessToken: null };
  return {
    profileAccountId,
    profileAccountName: labelOf(existing?.profileAccountName) ?? profileAccountId,
    profileAccessToken,
  };
}

export async function saveFacebookConnection(code: string, connection: { userAccessToken: string | null; pages: FacebookPageSecret[] }) {
  const normalized = normalizeAffiliateCode(code);
  const stored = connection.pages.flatMap((page) => {
    const accountId = accountIdOf(page.accountId);
    const accessToken = tokenOf(page.accessToken);
    if (!accountId || !accessToken) return [];
    return [
      {
        accountId,
        accountName: labelOf(page.accountName) ?? accountId,
        accessToken,
        instagramAccountId: accountIdOf(page.instagramAccountId),
        instagramAccountName: labelOf(page.instagramAccountName),
      },
    ];
  });
  if (!normalized || stored.length === 0) throw new SocialError("invalid");
  const ref = requireDb().collection("socialConnections").doc(documentId(normalized, "facebook"));
  const snap = await ref.get();
  await ref.set({
    code: normalized,
    network: "facebook",
    pages: stored,
    userAccessToken: tokenOf(connection.userAccessToken),
    ...retainedFacebookProfile(snap.exists ? snap.data() : null),
    needsReconnect: false,
    updatedAt: new Date(),
  });
}

export async function saveFacebookProfile(code: string, profile: { accountId: string; accountName: string; accessToken: string }) {
  const normalized = normalizeAffiliateCode(code);
  const accountId = accountIdOf(profile.accountId);
  const accessToken = tokenOf(profile.accessToken);
  if (!normalized || !accountId || !accessToken) throw new SocialError("invalid");
  const ref = requireDb().collection("socialConnections").doc(documentId(normalized, "facebook"));
  const snap = await ref.get();
  const existing = snap.exists ? snap.data() : null;
  const pages = retainedFacebookPages(existing);
  await ref.set({
    code: normalized,
    network: "facebook",
    pages,
    userAccessToken: tokenOf(existing?.userAccessToken),
    profileAccountId: accountId,
    profileAccountName: labelOf(profile.accountName) ?? accountId,
    profileAccessToken: accessToken,
    needsReconnect: false,
    updatedAt: new Date(),
  });
}

export async function saveTikTokConnection(input: TikTokConnectionSecret) {
  const code = normalizeAffiliateCode(input.code);
  const accountId = accountIdOf(input.accountId);
  const accessToken = tokenOf(input.accessToken);
  if (!code || !accountId || !accessToken) throw new SocialError("invalid");
  await requireDb().collection("socialConnections").doc(documentId(code, "tiktok")).set({
    code,
    network: "tiktok",
    accountId,
    accountName: labelOf(input.accountName) ?? accountId,
    accessToken,
    refreshToken: tokenOf(input.refreshToken) ?? "",
    expiresAt: input.expiresAt,
    needsReconnect: false,
    updatedAt: new Date(),
  });
}

export async function saveInstagramConnection(input: InstagramConnectionSecret) {
  const code = normalizeAffiliateCode(input.code);
  const accountId = accountIdOf(input.accountId);
  const accessToken = tokenOf(input.accessToken);
  if (!code || !accountId || !accessToken) throw new SocialError("invalid");
  await requireDb().collection("socialConnections").doc(documentId(code, "instagram")).set({
    code,
    network: "instagram",
    accountId,
    accountName: labelOf(input.accountName) ?? accountId,
    accessToken,
    expiresAt: input.expiresAt,
    needsReconnect: false,
    updatedAt: new Date(),
  });
}

export async function saveSnapchatConnection(input: SnapchatConnectionSecret) {
  const code = normalizeAffiliateCode(input.code);
  const accountId = accountIdOf(input.accountId);
  const accessToken = tokenOf(input.accessToken);
  if (!code || !accountId || !accessToken) throw new SocialError("invalid");
  await requireDb().collection("socialConnections").doc(documentId(code, "snapchat")).set({
    code,
    network: "snapchat",
    accountId,
    accountName: labelOf(input.accountName) ?? accountId,
    accessToken,
    refreshToken: tokenOf(input.refreshToken) ?? "",
    expiresAt: input.expiresAt,
    needsReconnect: false,
    updatedAt: new Date(),
  });
}

export async function saveYouTubeConnection(input: YouTubeConnectionSecret) {
  const code = normalizeAffiliateCode(input.code);
  const accountId = accountIdOf(input.accountId);
  const accessToken = tokenOf(input.accessToken);
  if (!code || !accountId || !accessToken) throw new SocialError("invalid");
  await requireDb().collection("socialConnections").doc(documentId(code, "youtube")).set({
    code,
    network: "youtube",
    accountId,
    accountName: labelOf(input.accountName) ?? accountId,
    accessToken,
    refreshToken: tokenOf(input.refreshToken) ?? "",
    expiresAt: input.expiresAt,
    needsReconnect: false,
    updatedAt: new Date(),
  });
}

export async function deleteSocialConnection(code: string, network: StoredNetwork) {
  const normalized = normalizeAffiliateCode(code);
  if (!normalized) throw new SocialError("invalid");
  await requireDb().collection("socialConnections").doc(documentId(normalized, network)).delete();
}

export async function markSocialReconnect(code: string, network: StoredNetwork, needed: boolean) {
  const normalized = normalizeAffiliateCode(code);
  if (!normalized) return;
  const ref = requireDb().collection("socialConnections").doc(documentId(normalized, network));
  const snap = await ref.get();
  if (!snap.exists) return;
  await ref.update({ needsReconnect: needed, updatedAt: new Date() });
}

export type AdsNetwork = "meta" | "tiktok" | "google";

export type AdsConnectionSecret = {
  code: string;
  network: AdsNetwork;
  accountId: string;
  accountName: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: string | null;
};

export type AdsAccountView = {
  network: AdsNetwork;
  accountId: string;
  accountName: string;
  needsReconnect: boolean;
};

function adsDocumentId(code: string, network: AdsNetwork) {
  return `${code}_ads_${network}`;
}

function adsNetworkOf(value: unknown): AdsNetwork | null {
  return value === "meta" || value === "tiktok" || value === "google" ? value : null;
}

function adsSecretFrom(data: DocumentData | undefined): AdsConnectionSecret | null {
  if (!data) return null;
  const code = normalizeAffiliateCode(data.code);
  const network = adsNetworkOf(data.network);
  const accountId = accountIdOf(data.accountId);
  const accessToken = tokenOf(data.accessToken);
  if (!code || !network || !accountId || !accessToken) return null;
  return {
    code,
    network,
    accountId,
    accountName: labelOf(data.accountName) ?? accountId,
    accessToken,
    refreshToken: tokenOf(data.refreshToken) ?? "",
    expiresAt: typeof data.expiresAt === "string" ? data.expiresAt : null,
  };
}

export async function loadAdsAccounts(code: string): Promise<AdsAccountView[]> {
  const normalized = normalizeAffiliateCode(code);
  if (!normalized || !affiliateFirebaseConfigured()) return [];
  const snap = await affiliateFirestore().collection("adsConnections").where("code", "==", normalized).get();
  return snap.docs.flatMap((doc) => {
    const data = doc.data();
    const secret = adsSecretFrom(data);
    if (!secret) return [];
    return [{ network: secret.network, accountId: secret.accountId, accountName: secret.accountName, needsReconnect: data.needsReconnect === true }];
  });
}

export async function loadAdsConnection(code: string, network: AdsNetwork) {
  const normalized = normalizeAffiliateCode(code);
  if (!normalized || !affiliateFirebaseConfigured()) return null;
  const snap = await affiliateFirestore().collection("adsConnections").doc(adsDocumentId(normalized, network)).get();
  return adsSecretFrom(snap.data());
}

export async function saveAdsConnection(input: AdsConnectionSecret) {
  const code = normalizeAffiliateCode(input.code);
  const accountId = accountIdOf(input.accountId);
  const accessToken = tokenOf(input.accessToken);
  if (!code || !adsNetworkOf(input.network) || !accountId || !accessToken) throw new SocialError("invalid");
  await requireDb().collection("adsConnections").doc(adsDocumentId(code, input.network)).set({
    code,
    network: input.network,
    accountId,
    accountName: labelOf(input.accountName) ?? accountId,
    accessToken,
    refreshToken: tokenOf(input.refreshToken) ?? "",
    expiresAt: input.expiresAt,
    needsReconnect: false,
    updatedAt: new Date(),
  });
}

export async function deleteAdsConnection(code: string, network: AdsNetwork) {
  const normalized = normalizeAffiliateCode(code);
  if (!normalized) throw new SocialError("invalid");
  await requireDb().collection("adsConnections").doc(adsDocumentId(normalized, network)).delete();
}

export async function markAdsReconnect(code: string, network: AdsNetwork, needed: boolean) {
  const normalized = normalizeAffiliateCode(code);
  if (!normalized) return;
  const ref = requireDb().collection("adsConnections").doc(adsDocumentId(normalized, network));
  const snap = await ref.get();
  if (!snap.exists) return;
  await ref.update({ needsReconnect: needed, updatedAt: new Date() });
}

export function oauthTokenExpired(body: unknown) {
  if (!body || typeof body !== "object" || !("error" in body)) return false;
  const error = (body as { error?: unknown }).error;
  if (typeof error === "string") {
    return error === "invalid_grant" || error === "invalid_refresh_token" || error === "access_token_invalid";
  }
  if (!error || typeof error !== "object") return false;
  const detail = error as { code?: unknown; error_subcode?: unknown };
  if (detail.code === 190 || detail.error_subcode === 463 || detail.error_subcode === 467) return true;
  const code = typeof detail.code === "string" ? detail.code : "";
  return code === "access_token_invalid" || code === "invalid_grant" || code === "invalid_refresh_token";
}
