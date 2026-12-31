import type { Metadata } from "next";
import Link from "next/link";
import { PortalReturnLink } from "@/components/affiliate/PortalReturnLink";

export const metadata: Metadata = {
  title: "Affiliate Terms of Service",
  robots: { index: false, follow: false },
};

const linkClass = "font-medium text-ink underline underline-offset-4";

export default function AffiliateTermsPage() {
  return (
    <article className="bg-background px-4 pb-20 pt-32 text-ink sm:px-6">
      <div className="mx-auto max-w-3xl">
        <PortalReturnLink />
        <h1 className="mt-6 text-4xl">Affiliate Terms of Service</h1>
        <p className="mt-3 text-sm text-taupe">Effective Date: December 22, 2026</p>

        <h2 className="mt-10 text-2xl">1. Acceptance</h2>
        <p className="mt-4 leading-relaxed text-brown">
          These Affiliate Terms of Service apply to the Leader Health affiliate portal, operated by LH Ventures LLC d/b/a Leader Health (“Leader Health,” “we,” “our,” or “us”). They apply to affiliates and to team admins who use the portal. They are separate from the patient{" "}
          <Link href="/legal/terms-of-service" className={linkClass}>
            Terms of Service
          </Link>
          . By applying, signing in, or using the portal, you agree to these terms and to the{" "}
          <Link href="/affiliates/privacy" className={linkClass}>
            Affiliate Privacy Policy
          </Link>
          . If you do not agree, do not use the portal.
        </p>

        <h2 className="mt-10 text-2xl">2. Eligibility</h2>
        <p className="mt-4 leading-relaxed text-brown">
          You may use the portal only if you can form a binding contract and you use the account in your own name or for the organization that holds the account. The portal is for affiliate marketing of Leader Health. It is not medical care, and nothing in the portal is medical advice.
        </p>

        <h2 className="mt-10 text-2xl">3. Your account</h2>
        <p className="mt-4 leading-relaxed text-brown">
          An affiliate account is created after an application is approved or from an invitation. A team admin account is created from an invitation. You choose the portal password and you are responsible for keeping it private. Tell us if you think someone else used the account. Connecting TikTok, YouTube, Facebook, Instagram, or Snapchat is optional and does not ask for that network’s password.
        </p>

        <h2 className="mt-10 text-2xl">4. Applications</h2>
        <p className="mt-4 leading-relaxed text-brown">
          An application asks for your name, email, and a link to the account or profile you post from. We review the application before an account is created. We may decline an application. Approval does not by itself create a posting agreement.
        </p>

        <h2 className="mt-10 text-2xl">5. Agreements</h2>
        <p className="mt-4 leading-relaxed text-brown">
          Posting terms, including rates, required posts, and the tracking period, are set in the agreement sent to you. You can accept, decline, ask a question, or sign as the agreement asks. An accepted or signed agreement controls those posting terms. These portal terms do not replace that agreement.
        </p>

        <h2 className="mt-10 text-2xl">6. Posts</h2>
        <p className="mt-4 leading-relaxed text-brown">
          Send each post for review before you publish it. Every caption needs #ad. On TikTok, Instagram, YouTube, and Snapchat, tag @myleaderhealth in the caption so the post can track. On Facebook, tag Leader Health or add the Leader Health Facebook page link. “Paid partnership with Leader Health” and your tracking link are optional in the caption. An admin reviews the post and may approve it, ask for a change, or reject it. After approval, publish the post and paste the live link. A post that does not meet the review rules is not treated as a tracked post. You are responsible for following the advertising-disclosure rules that apply to your posts.
        </p>

        <h2 className="mt-10 text-2xl">7. Pay</h2>
        <p className="mt-4 leading-relaxed text-brown">
          Marketing pay is a rate per 1,000 views, with a maximum and a tracking period. Those terms lock when the post is sent. The dollar amount is recorded views ÷ 1,000 × that rate, capped at the maximum, after the tracking period. Agreement pay, campaign pay, website pay, and advertising-rights pay are recorded separately when those terms apply. Leader Health records payouts and sends them manually. A payout is not owed until the post and the counts required for that payout are in place.
        </p>

        <h2 className="mt-10 text-2xl">8. Advertising rights</h2>
        <p className="mt-4 leading-relaxed text-brown">
          After a post is verified, Leader Health may ask for advertising rights on that post. You can accept or decline. Accepting locks the fee and the number of days in that request. Declining leaves the rest of the post’s pay unchanged.
        </p>

        <h2 className="mt-10 text-2xl">9. Connected accounts</h2>
        <p className="mt-4 leading-relaxed text-brown">
          TikTok, YouTube, Facebook, Instagram, and Snapchat connections are optional. Leader Health reads the account and post information described in the{" "}
          <Link href="/affiliates/privacy" className={linkClass}>
            Affiliate Privacy Policy
          </Link>
          . Leader Health does not post, edit, or delete content on those accounts, and does not create or turn on ads. You are responsible for the account you connect and for the posts you publish. To delete a connection, follow the deletion steps in that policy. You can also remove Leader Health from the network’s own permission settings.
        </p>

        <h2 className="mt-10 text-2xl">10. Post numbers</h2>
        <p className="mt-4 leading-relaxed text-brown">
          When the account for a post is not connected, you enter views, likes, comments, and shares on that post’s weekly checkpoint. After the first save, you can request a correction. A sub-admin, admin, or the main admin applies that change. An open weekly checkpoint has to be entered or confirmed before that post, or your payout, can be paid. Counts you enter must be the counts the post actually has.
        </p>

        <h2 className="mt-10 text-2xl">11. Campaigns and tracking links</h2>
        <p className="mt-4 leading-relaxed text-brown">
          A campaign is an optional name you put on a post. The utm_campaign value on a referral link or promo link is your affiliate id or promo code. Those are different. Use the tracking link and promo code issued to your account. Do not present another person’s link or code as your own.
        </p>

        <h2 className="mt-10 text-2xl">12. Your content</h2>
        <p className="mt-4 leading-relaxed text-brown">
          You keep ownership of the posts and files you submit. You give Leader Health a non-exclusive permission to store them, review them, and show them inside the affiliate and admin portals for review, tracking, and pay. You confirm that you have the rights to the content you submit, and that the content is not unlawful, misleading about Leader Health, or infringing.
        </p>

        <h2 className="mt-10 text-2xl">13. Acceptable use</h2>
        <p className="mt-4 leading-relaxed text-brown">
          Do not misuse the portal. That includes trying to access another person’s account, interfering with the portal, submitting false counts, using another person’s tracking link or promo code, or using a connected account to read data you are not allowed to share. We may suspend or end portal access if these terms or the agreement are broken.
        </p>

        <h2 className="mt-10 text-2xl">14. Third-party services</h2>
        <p className="mt-4 leading-relaxed text-brown">
          TikTok, YouTube, Facebook, Instagram, Snapchat, and the related ads services are operated by those companies. Their own terms and privacy policies apply to your use of those services. Leader Health is not responsible for a network’s login, availability, or the counts that network reports.
        </p>

        <h2 className="mt-10 text-2xl">15. Ending use</h2>
        <p className="mt-4 leading-relaxed text-brown">
          You may stop using the portal and ask us to close the affiliate account. We may end or suspend access if these terms or the agreement are broken, or if the affiliate program ends. Ending access does not erase pay already earned under an agreement, or records we need to keep for pay, a dispute, or the law.
        </p>

        <h2 className="mt-10 text-2xl">16. Disclaimers</h2>
        <p className="mt-4 leading-relaxed text-brown">
          To the extent permitted by law, the portal is provided “as is” and “as available.” Stats depend on the connected network, the live post, and the counts that can be read. We do not promise that every post will be approved, that every network will return every count, or that the portal will be uninterrupted. Nothing in the portal is medical advice.
        </p>

        <h2 className="mt-10 text-2xl">17. Changes</h2>
        <p className="mt-4 leading-relaxed text-brown">
          We may update these terms. When we do, we will change the effective date at the top of this page. A signed agreement keeps the posting terms locked in that agreement.
        </p>

        <h2 className="mt-10 text-2xl">18. Governing law</h2>
        <p className="mt-4 leading-relaxed text-brown">
          These terms are governed by the laws of the State of Texas, without regard to conflict-of-laws rules.
        </p>

        <h2 className="mt-10 text-2xl">19. Contact</h2>
        <p className="mt-4 leading-relaxed text-brown">
          Questions about these terms: privacy@myleaderhealth.com. Mailing address: Leader Health, c/o LH Ventures LLC, 321 S Persimmon St, Tomball, TX 77375.
        </p>

        <p className="mt-10 text-sm">
          <Link href="/affiliates/privacy" className={linkClass}>
            Affiliate Privacy Policy
          </Link>
        </p>
      </div>
    </article>
  );
}
