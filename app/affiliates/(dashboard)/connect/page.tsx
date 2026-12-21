import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { skipSocialOnboarding } from "@/app/affiliates/connect-actions";
import { disconnectAdsAction, disconnectSocialAction } from "@/app/affiliates/social-actions";
import { currentAffiliate } from "@/app/affiliates/current";
import { SocialConnectLink } from "@/components/affiliate/SocialConnectPrompt";
import { TimedNotice } from "@/components/affiliate/TimedNotice";
import { googleAdsConfigured, instagramConfigured, metaAdsConfigured, metaConfigured, snapchatConfigured, tiktokAdsConfigured, tiktokConfigured, youtubeConfigured } from "@/lib/affiliate/social-oauth";
import { readSocialOnboarding } from "@/lib/affiliate/social-onboarding";
import { loadAdsAccounts, loadSocialAccounts, type AdsAccountView, type SocialAccountView } from "@/lib/affiliate/social-store";

export const metadata: Metadata = {
  title: "Settings",
  robots: { index: false, follow: false },
};
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const connectClass =
  "inline-flex min-h-11 w-full items-center justify-center rounded-full bg-ink px-5 text-sm font-medium text-white hover:bg-brown focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
const laterClass =
  "inline-flex min-h-11 w-full items-center justify-center rounded-full border border-ink/15 bg-white px-5 text-sm font-medium text-ink hover:bg-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

const disconnectNotice: Record<string, string> = {
  disconnected: "Account disconnected. Connect the account you want to use.",
  "disconnected-instagram": "Leader Health is disconnected. You can also remove Leader Health in Instagram or Facebook under Settings, Security, Apps and websites.",
  "disconnected-facebook": "Leader Health is disconnected. You can also remove Leader Health in Facebook under Settings, Security, Apps and websites.",
  "disconnected-tiktok": "Leader Health is disconnected. You can also remove Leader Health in TikTok under Settings, Security, Manage app permissions.",
  "disconnected-youtube": "Leader Health is disconnected. You can also remove Leader Health in your Google Account under Security, Third-party apps and services.",
  "disconnected-snapchat": "Leader Health is disconnected. You can also remove Leader Health at accounts.snapchat.com under Manage apps.",
  "ads-connected": "Ads account connected. Paid views fill in on the next stats refresh. The posting account is unchanged.",
  "ads-disconnected": "Ads account disconnected. The posting account is still connected.",
};

const adsError: Record<string, string> = {
  social: "That account could not be disconnected.",
  ads: "That ads account could not be connected.",
  "ads-denied": "The ads account was not connected.",
  "ads-setup": "Ads reporting is not set up yet.",
};

export default async function ConnectAccountsPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const query = await searchParams;
  const affiliate = await currentAffiliate();
  if (!affiliate) redirect("/affiliates");
  const onboarding = await readSocialOnboarding(affiliate.code).catch(() => "skipped" as const);
  const accounts = await loadSocialAccounts(affiliate.code).catch(() => [] as SocialAccountView[]);
  const adsAccounts = await loadAdsAccounts(affiliate.code).catch(() => [] as AdsAccountView[]);
  const metaAds = adsAccounts.find((account) => account.network === "meta") ?? null;
  const tiktokAds = adsAccounts.find((account) => account.network === "tiktok") ?? null;
  const googleAds = adsAccounts.find((account) => account.network === "google") ?? null;
  const facebook = accounts.filter((account) => account.network === "facebook");
  const instagram = accounts.filter((account) => account.network === "instagram");
  const tiktok = accounts.filter((account) => account.network === "tiktok");
  const snapchat = accounts.filter((account) => account.network === "snapchat");
  const rows = [
    {
      name: "TikTok",
      network: "tiktok" as const,
      accounts: tiktok,
      detail: "Connect the TikTok account you post from. Leader Health reads its posts and stats: views, likes, comments, and shares. Leader Health does not post for you.",
      href: tiktokConfigured() ? "/api/affiliate/social/tiktok/start" : null,
      unavailable: tiktokConfigured() ? "" : "TikTok reporting is not set up.",
      changeLabel: "Change TikTok account",
      privacyHref: "/affiliates/privacy#tiktok-accounts",
      ads: {
        network: "tiktok" as const,
        href: tiktokAdsConfigured() ? "/api/affiliate/social/tiktok-ads/start" : null,
        unavailable: "TikTok ads reporting is not set up.",
        account: tiktokAds,
        connectLabel: "Connect TikTok ads account",
        changeLabel: "Change TikTok ads account",
      },
    },
    {
      name: "Instagram",
      network: "instagram" as const,
      accounts: instagram,
      detail: "Connect the Instagram account you post from. Leader Health reads its posts and stats: views, likes, comments, shares, and saves. Leader Health does not post for you.",
      href: instagramConfigured() ? "/api/affiliate/social/instagram/start" : null,
      unavailable: instagramConfigured() ? "" : "Instagram reporting is not set up.",
      changeLabel: "Change Instagram account",
      privacyHref: "/affiliates/privacy#facebook-instagram-accounts",
      ads: {
        network: "meta" as const,
        href: metaAdsConfigured() ? "/api/affiliate/social/meta-ads/start" : null,
        unavailable: "Meta ads reporting is not set up.",
        account: metaAds,
        connectLabel: "Connect Meta ads account",
        changeLabel: "Change Meta ads account",
      },
    },
    {
      name: "Facebook",
      network: "facebook" as const,
      accounts: facebook,
      detail: "Connect the Facebook account that manages your Page. Leader Health reads that Page's posts and stats: views, likes, comments, and shares. A post on your profile can be marked live. Views are imported when the post is on the Page. Leader Health does not post for you.",
      href: metaConfigured() ? "/api/affiliate/social/meta/start" : null,
      unavailable: metaConfigured() ? "" : "Facebook reporting is not set up.",
      changeLabel: "Change Facebook account",
      privacyHref: "/affiliates/privacy#facebook-instagram-accounts",
      ads: {
        network: "meta" as const,
        href: metaAdsConfigured() ? "/api/affiliate/social/meta-ads/start" : null,
        unavailable: "Meta ads reporting is not set up.",
        account: metaAds,
        connectLabel: "Connect Meta ads account",
        changeLabel: "Change Meta ads account",
      },
    },
    {
      name: "YouTube",
      network: "youtube" as const,
      accounts: accounts.filter((account) => account.network === "youtube"),
      detail: "Connect the YouTube channel you post from. Leader Health reads its posts and stats: views, likes, and comments. Leader Health does not post for you.",
      href: youtubeConfigured() ? "/api/affiliate/social/youtube/start" : null,
      unavailable: "YouTube reporting is not set up.",
      changeLabel: "Change YouTube channel",
      privacyHref: "/affiliates/privacy#youtube-accounts",
      ads: {
        network: "google" as const,
        href: googleAdsConfigured() ? "/api/affiliate/social/google-ads/start" : null,
        unavailable: "Google ads reporting is not set up.",
        account: googleAds,
        connectLabel: "Connect Google ads account",
        changeLabel: "Change Google ads account",
      },
    },
    {
      name: "Snapchat",
      network: "snapchat" as const,
      accounts: snapchat,
      detail: "Connect the Snapchat Public Profile you post from. Leader Health reads Spotlight and story views, and paid views when Snapchat reports them. There is no separate ads login. Leader Health does not post for you.",
      href: snapchatConfigured() ? "/api/affiliate/social/snapchat/start" : null,
      unavailable: "Snapchat reporting is not set up.",
      changeLabel: "Change Snapchat profile",
      privacyHref: "/affiliates/privacy#snapchat-accounts",
    },
  ];

  return (
    <div className="min-w-0">
      <h2 className="text-2xl font-medium">Settings</h2>
      <h3 className="mt-6 text-lg font-medium">Connect accounts</h3>
      {query.error && adsError[query.error] ? <TimedNotice message={adsError[query.error]} tone="warn" query="error" className="mt-4" /> : null}
      {query.notice && disconnectNotice[query.notice] ? <TimedNotice message={disconnectNotice[query.notice]} tone="plain" query="notice" className="mt-4" /> : null}
      <p className="mt-4 max-w-3xl text-sm leading-relaxed text-brown">
        A connected account fills in the stats that network provides. Typed numbers are used only when that account is not connected. Connecting is encouraged and is not required to finish. Leader Health does not post for you and does not ask for a password.
      </p>
      <div className="mt-6 grid items-stretch gap-4 md:grid-cols-2">
        {rows.map((row) => {
          const names = row.accounts.map((account) => account.accountName).filter(Boolean);
          const connected = row.accounts.length > 0 && !row.accounts.some((account) => account.needsReconnect);
          const reconnect = row.accounts.some((account) => account.needsReconnect);
          return (
            <article key={row.name} className="flex h-full flex-col rounded-[28px] bg-white p-4 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg">{row.name}</h3>
                <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${connected ? "bg-[#DDF0E4] text-[#1D6340]" : reconnect ? "bg-accent text-white" : "bg-background text-brown"}`}>
                  {connected ? "Connected" : reconnect ? "Reconnect required" : "Not connected"}
                </span>
              </div>
              {names.length > 0 ? <p className="mt-3 text-sm font-medium">{names.join(", ")}</p> : null}
              {connected ? <p className="mt-1 text-sm text-brown">This account is already connected.</p> : <p className="mt-2 text-sm leading-relaxed text-brown">{row.detail}</p>}
              <p className="mt-2 text-sm leading-relaxed text-brown">
                <a href={row.privacyHref} className="underline underline-offset-4">
                  Affiliate Privacy Policy
                </a>
              </p>
              <div className="mt-auto pt-4">
                {row.href && connected ? (
                  <SocialConnectLink href={row.href} className={laterClass}>
                    {row.changeLabel}
                  </SocialConnectLink>
                ) : null}
                {row.href && !connected ? (
                  <SocialConnectLink href={row.href} className={connectClass}>
                    {reconnect ? row.changeLabel : "Connect account"}
                  </SocialConnectLink>
                ) : null}
                {!row.href ? (
                  <button type="button" disabled className={`${connectClass} cursor-not-allowed opacity-70`}>
                    {row.unavailable}
                  </button>
                ) : null}
                {row.accounts.length > 0 ? (
                  <form action={disconnectSocialAction} className="mt-3">
                    <input type="hidden" name="network" value={row.network} />
                    <button type="submit" className={laterClass}>
                      Disconnect
                    </button>
                  </form>
                ) : null}
                {"ads" in row && row.ads ? (
                  <div className="mt-4 border-t border-ink/10 pt-4">
                    <p className="text-sm leading-relaxed text-brown">
                      {row.ads.account
                        ? `Ads account: ${row.ads.account.accountName}. Paid views come from this account and are not part of social pay.`
                        : "Connect the ads account you use to boost posts. Paid views stay not collected until it is connected. This does not change the posting account."}
                    </p>
                    <div className="mt-3">
                      {row.ads.href ? (
                        <SocialConnectLink href={row.ads.href} className={row.ads.account ? laterClass : connectClass}>
                          {row.ads.account ? row.ads.changeLabel : row.ads.connectLabel}
                        </SocialConnectLink>
                      ) : (
                        <button type="button" disabled className={`${connectClass} cursor-not-allowed opacity-70`}>
                          {row.ads.unavailable}
                        </button>
                      )}
                      {row.ads.account ? (
                        <form action={disconnectAdsAction} className="mt-3">
                          <input type="hidden" name="network" value={row.ads.network} />
                          <button type="submit" className={laterClass}>
                            Disconnect ads account
                          </button>
                        </form>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
      {onboarding === "pending" ? (
        <form action={skipSocialOnboarding} className="mt-4">
          <button type="submit" className={laterClass}>
            I&apos;ll do this later
          </button>
        </form>
      ) : null}
    </div>
  );
}
