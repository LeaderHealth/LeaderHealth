import type { Metadata } from "next";
import Link from "next/link";
import { PortalReturnLink } from "@/components/affiliate/PortalReturnLink";

export const metadata: Metadata = {
  title: "Affiliate Privacy Policy",
  robots: { index: false, follow: false },
};

const linkClass = "font-medium text-ink underline underline-offset-4";

export default function AffiliatePrivacyPage() {
  return (
    <article className="bg-background px-4 pb-20 pt-32 text-ink sm:px-6">
      <div className="mx-auto max-w-3xl">
        <PortalReturnLink />
        <h1 className="mt-6 text-4xl">Affiliate Privacy Policy</h1>
        <p className="mt-3 text-sm text-taupe">Effective Date: December 22, 2026</p>

        <h2 className="mt-10 text-2xl">1. Scope</h2>
        <p className="mt-4 leading-relaxed text-brown">
          This Affiliate Privacy Policy describes how LH Ventures LLC d/b/a Leader Health (“Leader Health,” “we,” “our,” or “us”) collects, uses, shares, keeps, and deletes information from affiliate applicants, affiliates, and team admins who use the portal at leaderhealth.clinic. It is separate from the patient{" "}
          <Link href="/legal/privacy-policy" className={linkClass}>
            Privacy Policy
          </Link>{" "}
          and the HIPAA Notice. The portal is not a medical service. Patient health information is not covered by this policy.
        </p>

        <h2 className="mt-10 text-2xl">2. Who we are</h2>
        <p className="mt-4 leading-relaxed text-brown">
          The affiliate portal is operated by LH Ventures LLC d/b/a Leader Health, a Delaware limited liability company foreign-qualified in Texas. Mailing address: Leader Health, c/o LH Ventures LLC, 321 S Persimmon St, Tomball, TX 77375. Privacy questions and deletion requests: privacy@myleaderhealth.com.
        </p>

        <h2 className="mt-10 text-2xl">3. Information we collect</h2>
        <p className="mt-4 leading-relaxed text-brown">
          We collect information you give us, information created when you use the portal, and information a social or ads network returns after you approve a connection.
        </p>
        <h3 className="mt-6 text-xl">3.1 Account and application information</h3>
        <p className="mt-4 leading-relaxed text-brown">
          An application asks for your name, email, and the social or profile link you submit. An affiliate account stores your name, email, affiliate code, promo code, and a password hash. We do not store the portal password itself. A team admin account stores the admin name and email used to sign in.
        </p>
        <h3 className="mt-6 text-xl">3.2 Session information</h3>
        <p className="mt-4 leading-relaxed text-brown">
          Sign-in creates a session cookie so the portal can keep you signed in. That cookie is httpOnly. If you choose to stay signed in on a device, the session lasts longer.
        </p>
        <h3 className="mt-6 text-xl">3.3 Agreement, post, and pay information</h3>
        <p className="mt-4 leading-relaxed text-brown">
          We store the agreement you are offered, your acceptance or signature, and questions you send about it. For each post we store the caption, the files you upload, the format, the review status, the live link you paste, and the counts used for pay: views, likes, comments, shares, and saves when that network provides them. We store payout records, including amounts, approval, and payment status. We store tracking-link and promo-code activity used to credit visits and orders to you.
        </p>
        <h3 className="mt-6 text-xl">3.4 Support information</h3>
        <p className="mt-4 leading-relaxed text-brown">
          A support ticket stores the topic, priority, subject, messages, and any photo or video you attach.
        </p>
        <h3 className="mt-6 text-xl">3.5 Connected-account information</h3>
        <p className="mt-4 leading-relaxed text-brown">
          Connecting TikTok, YouTube, Facebook, Instagram, Snapchat, or an ads account is optional. We do not ask for that network’s password. After you approve the connection, we store the account name or profile name the network returns, the access token, and, where the network issues one, the refresh token. Those tokens let the portal keep reading the account until you disconnect it or the network ends the access. The details each network returns are described in Section 6.
        </p>

        <h2 className="mt-10 text-2xl">4. How we use information</h2>
        <p className="mt-4 leading-relaxed text-brown">
          We use affiliate information to review applications, operate the portal, review posts, match a live post to a connected account, show stats to the affiliate and to admins, calculate and record pay, answer support requests, send portal email such as sign-in links and payout notices, protect the portal from misuse, and meet legal obligations. We do not use TikTok, YouTube, Facebook, Instagram, or Snapchat data to post, edit, or delete content on those networks. We do not create or turn on ads.
        </p>

        <h2 className="mt-10 text-2xl">5. Sale and advertising use</h2>
        <p className="mt-4 leading-relaxed text-brown">
          We do not sell affiliate personal information. We do not share TikTok profile or video-list data for advertising by other companies.
        </p>

        <h2 className="mt-10 text-2xl">6. Connected accounts</h2>
        <h3 id="tiktok-accounts" className="mt-6 text-xl">
          6.1 TikTok accounts
        </h3>
        <p className="mt-4 leading-relaxed text-brown">
          An affiliate can connect a TikTok account from Settings, under Connect accounts. Connecting is optional. The TikTok login asks for basic profile information and the video list. When an affiliate connects TikTok, Leader Health receives the TikTok display name and that account’s video list. The video list includes each video’s caption, link, and public counts for views, likes, comments, and shares. Leader Health uses this information to show that affiliate, and the admins who review that affiliate’s posts, which videos include the Leader Health tracking link or match a post URL the affiliate submitted, and to record the counts used for stats and pay. An affiliate can also connect the TikTok ads account they use to boost videos. That connection is separate. Leader Health reads Spark Ads that point at a saved video and the impressions on those ads, and shows them as paid views. Paid views are not part of social pay. Leader Health does not post, edit, or delete TikTok videos, and does not create or turn on ads.
        </p>
        <p className="mt-4 leading-relaxed text-brown">
          To delete TikTok connection information, disconnect TikTok in Settings, or email privacy@myleaderhealth.com from the email on the affiliate account and ask Leader Health to delete the TikTok connection. Leader Health then deletes the stored display name and the stored TikTok tokens. The affiliate can also remove Leader Health in the TikTok app under Settings, Security, Manage app permissions. Removing Leader Health there stops new access. Post records already saved for review and pay may remain as part of the affiliate’s post history.
        </p>
        <h3 id="youtube-accounts" className="mt-6 text-xl">
          6.2 YouTube accounts
        </h3>
        <p className="mt-4 leading-relaxed text-brown">
          An affiliate can connect a YouTube channel from Connected accounts. Connecting is optional. When an affiliate connects YouTube, Leader Health receives the channel name and that channel’s recent video list. The video list includes each video’s title, description, link, and public counts for views, likes, and comments. Leader Health uses this information to show that affiliate which of their videos include their Leader Health tracking link or match a post URL they submitted. An affiliate can also connect a Google Ads account. That connection is separate from the channel. Leader Health reads video ads that point at a saved video and the impressions on those ads, and shows them as paid views. Leader Health does not post, edit, or delete YouTube videos, and does not create or turn on ads.
        </p>
        <p className="mt-4 leading-relaxed text-brown">
          To delete YouTube connection information, disconnect YouTube in Settings, or email privacy@myleaderhealth.com from the email on the affiliate account. The affiliate can also remove Leader Health in their Google Account under Security, Third-party apps and services. Removing Leader Health there stops new access.
        </p>
        <h3 id="snapchat-accounts" className="mt-6 text-xl">
          6.3 Snapchat accounts
        </h3>
        <p className="mt-4 leading-relaxed text-brown">
          An affiliate can connect a Snapchat Public Profile from Connected accounts. Connecting is optional. When an affiliate connects Snapchat, Leader Health receives the Public Profile name and profile id, and the organic and paid view counts Snapchat reports for that profile’s Spotlights and stories. Leader Health uses this information to recognize the profile the affiliate posts from and to show paid views beside views. There is no separate Snapchat ads login. Leader Health does not post, edit, or delete Snapchat content.
        </p>
        <p className="mt-4 leading-relaxed text-brown">
          To delete Snapchat connection information, disconnect Snapchat in Settings, or email privacy@myleaderhealth.com from the email on the affiliate account. The affiliate can also remove Leader Health at accounts.snapchat.com under Manage apps. Removing Leader Health there stops new access.
        </p>
        <h3 id="facebook-instagram-accounts" className="mt-6 text-xl">
          6.4 Facebook and Instagram accounts
        </h3>
        <p className="mt-4 leading-relaxed text-brown">
          An affiliate can connect Facebook and Instagram from Connected accounts. Connecting is optional. Facebook connects through Facebook Login. Leader Health receives the Page’s views, likes, comments, shares, and reach. Instagram connects through Instagram’s own login with a professional account. Leader Health receives the account name and that account’s media. Each media item includes its caption, link, and counts for likes, comments, shares, saves, reach, and views. Leader Health uses the Instagram information to show that affiliate which of their Instagram posts include their Leader Health tracking link or match a post URL they submitted. Facebook and Instagram share one Meta ads login. That connection is separate from the posting accounts. Leader Health reads ads that point at a saved Page post or Instagram media item and the impressions on those ads, and shows them as paid views. Leader Health does not post, edit, or delete Facebook or Instagram content, and does not create or turn on ads.
        </p>
        <p className="mt-4 leading-relaxed text-brown">
          To delete Facebook or Instagram connection information, disconnect that account in Settings, or email privacy@myleaderhealth.com from the email on the affiliate account. The affiliate can also remove Leader Health in Facebook under Settings and privacy, Settings, Apps and websites, and remove Leader Health from the Instagram account’s apps and websites settings. Removing Leader Health there stops new access.
        </p>

        <h2 className="mt-10 text-2xl">7. How we share information</h2>
        <p className="mt-4 leading-relaxed text-brown">
          We share affiliate information only as described here:
        </p>
        <ul className="mt-4 list-disc space-y-2 pl-6 leading-relaxed text-brown">
          <li>With team admins who need the account, posts, stats, payouts, or support tickets to review the affiliate program.</li>
          <li>With service providers that host the portal, store portal records, and send portal email, under duties to use the information only to provide that service.</li>
          <li>With a social or ads network, only as needed to complete the connection the affiliate starts and to read the data that network returns.</li>
          <li>With professional advisors, such as lawyers and accountants, under confidentiality.</li>
          <li>When the law requires it, or to protect the portal, our users, or others.</li>
          <li>In a merger, financing, or sale of the business, subject to this policy.</li>
        </ul>

        <h2 className="mt-10 text-2xl">8. How long we keep information</h2>
        <p className="mt-4 leading-relaxed text-brown">
          We keep account, agreement, post, and payout records while the affiliate account is active, and afterward as needed to finish pay, answer a dispute, and meet legal and tax record needs. Connected-account tokens and the stored account or profile name for that connection are deleted when the connection is deleted. Support tickets are kept with the affiliate account record.
        </p>

        <h2 className="mt-10 text-2xl">9. Security</h2>
        <p className="mt-4 leading-relaxed text-brown">
          Portal passwords are stored as hashes. Session cookies are httpOnly. Connected-account tokens are stored on the server and are not shown in the portal. No method of storage or transmission is completely secure, and we cannot promise absolute security.
        </p>

        <h2 className="mt-10 text-2xl">10. Your choices and requests</h2>
        <p className="mt-4 leading-relaxed text-brown">
          Connecting a social or ads account is optional. You can disconnect an account in Settings. You can ask us to access, correct, or delete affiliate information by emailing privacy@myleaderhealth.com from the email on the affiliate account. We may need to keep records required for pay, a dispute, or the law. You can also end a network’s access from that network’s own permission settings, as described in Section 6.
        </p>

        <h2 className="mt-10 text-2xl">11. Children</h2>
        <p className="mt-4 leading-relaxed text-brown">
          The affiliate portal is not directed to children. We do not knowingly collect personal information from children through the portal.
        </p>

        <h2 className="mt-10 text-2xl">12. Changes</h2>
        <p className="mt-4 leading-relaxed text-brown">
          We may update this policy. When we do, we will change the effective date at the top of this page.
        </p>

        <h2 className="mt-10 text-2xl">13. Contact</h2>
        <p className="mt-4 leading-relaxed text-brown">
          Privacy team: privacy@myleaderhealth.com. Mailing address: Leader Health, c/o LH Ventures LLC, 321 S Persimmon St, Tomball, TX 77375.
        </p>

        <p className="mt-10 text-sm">
          <Link href="/affiliates/terms" className={linkClass}>
            Affiliate Terms of Service
          </Link>
        </p>
      </div>
    </article>
  );
}
