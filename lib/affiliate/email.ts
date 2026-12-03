import { readFileSync } from "node:fs";
import { join } from "node:path";
import { namedPlatform, type PostFormat } from "./post-format";

export const AFFILIATE_INVITE_DAYS = 7;

export function affiliateEmailConfigured() {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.AFFILIATE_FROM_EMAIL?.trim());
}

const LOGO_CID = "leaderhealth-logo";

function logoAttachment() {
  const content = readFileSync(join(process.cwd(), "public", "images", "leaderhealth-logo.png")).toString("base64");
  return {
    filename: "leaderhealth-logo.png",
    content,
    content_type: "image/png",
    content_id: LOGO_CID,
  };
}

async function deliverAffiliateEmail(
  email: string,
  subject: string,
  text: string,
  failureLabel: string,
  html?: string,
  attachments?: ReturnType<typeof logoAttachment>[],
) {
  const apiKey = process.env.RESEND_API_KEY?.trim() ?? "";
  const from = process.env.AFFILIATE_FROM_EMAIL?.trim() ?? "";
  if (!apiKey || !from) throw new Error("Affiliate email is not configured.");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject,
      text,
      ...(html ? { html } : {}),
      ...(attachments ? { attachments } : {}),
    }),
  });

  if (!response.ok) {
    throw new Error(`${failureLabel} (${response.status}).`);
  }
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function emailButton(label: string, url: string) {
  const href = escapeHtml(url);
  return `<table role="presentation" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="border-radius:999px;background:#321110;">
                      <a href="${href}" style="display:inline-block;padding:14px 22px;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;">${escapeHtml(label)}</a>
                    </td>
                  </tr>
                </table>
                <p style="margin:28px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#7a5a56;">If the button does not open, paste this link into your browser:<br><a href="${href}" style="color:#321110;word-break:break-all;">${href}</a></p>`;
}

function affiliateEmailFrame(preview: string, bodyHtml: string) {
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <link href="https://fonts.googleapis.com/css2?family=Instrument+Serif&amp;display=swap" rel="stylesheet" type="text/css" />
    <style type="text/css">
      @font-face {
        font-family: "Instrument Serif";
        font-style: normal;
        font-weight: 400;
        font-display: swap;
        src: url(https://fonts.gstatic.com/s/instrumentserif/v5/jizBRFtNs2ka5fXjeivQ4LroWlx-2zI.ttf) format("truetype");
      }
      .lh-title {
        font-family: "Instrument Serif", Georgia, "Times New Roman", serif !important;
        font-weight: 400 !important;
        font-style: normal !important;
      }
    </style>
  </head>
  <body style="margin:0;padding:0;background:#f7f3f5;">
    <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${escapeHtml(preview)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f3f5;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:28px;">
            <tr>
              <td style="padding:40px 36px 36px;">
                <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 28px;">
                  <tr>
                    <td style="vertical-align:middle;">
                      <img src="cid:${LOGO_CID}" alt="Leader Health" width="293" height="20" style="display:block;width:293px;height:20px;border:0;" />
                    </td>
                    <td style="vertical-align:middle;padding-left:12px;">
                      <span style="display:inline-block;background:#f6d5d8;color:#e33d4d;border-radius:999px;padding:3px 8px;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:700;letter-spacing:0.12em;line-height:14px;text-transform:uppercase;">Affiliates</span>
                    </td>
                  </tr>
                </table>
                ${bodyHtml}
              </td>
            </tr>
          </table>
          <p style="max-width:560px;margin:18px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#7a5a56;">If you were not expecting this, you can ignore this email.</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function brandedEmailHtml(input: { preview: string; heading: string; body: string; note: string; button: string; url: string }) {
  return affiliateEmailFrame(
    input.preview,
    `<h1 class="lh-title" style="margin:0 0 16px;font-family:'Instrument Serif',Georgia,'Times New Roman',serif;font-size:36px;line-height:1.15;font-weight:400;font-style:normal;color:#321110;">${escapeHtml(input.heading)}</h1>
                <p style="margin:0 0 12px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#4a2a26;">${escapeHtml(input.body)}</p>
                <p style="margin:0 0 28px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#7a5a56;">${escapeHtml(input.note)}</p>
                ${emailButton(input.button, input.url)}`,
  );
}

function weeklyStatCell(label: string, value: string) {
  return `<td width="33%" style="padding:4px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f3f5;border-radius:16px;">
                      <tr>
                        <td style="padding:14px 12px;">
                          <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:700;letter-spacing:0.12em;line-height:14px;text-transform:uppercase;color:#7a5a56;">${escapeHtml(label)}</p>
                          <p class="lh-title" style="margin:6px 0 0;font-family:'Instrument Serif',Georgia,'Times New Roman',serif;font-size:22px;line-height:1.2;font-weight:400;color:#321110;">${escapeHtml(value)}</p>
                        </td>
                      </tr>
                    </table>
                  </td>`;
}

function weeklySalesEmailHtml(input: { weekLabel: string; orderCount: number; labCommission: string; url: string }) {
  return affiliateEmailFrame(
    `Your affiliate activity for ${input.weekLabel}.`,
    `<p style="margin:0 0 8px;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:700;letter-spacing:0.12em;line-height:14px;text-transform:uppercase;color:#e33d4d;">Weekly activity</p>
                <h1 class="lh-title" style="margin:0 0 12px;font-family:'Instrument Serif',Georgia,'Times New Roman',serif;font-size:36px;line-height:1.15;font-weight:400;font-style:normal;color:#321110;">${escapeHtml(input.weekLabel)}</h1>
                <p style="margin:0 0 24px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#4a2a26;">Here is your affiliate activity. Marketing payments are listed on your payouts page. This email does not include sale amounts.</p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 28px;">
                  <tr>
                    ${weeklyStatCell("Conversions", String(input.orderCount))}
                    ${weeklyStatCell("Lab commission", input.labCommission)}
                  </tr>
                </table>
                ${emailButton("View your dashboard", input.url)}`,
  );
}

function affiliateSiteOrigin() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  return configured || (process.env.NODE_ENV === "development" ? "http://localhost:3000" : "https://leaderhealth.clinic");
}

function affiliateDashboardUrl() {
  return `${affiliateSiteOrigin()}/affiliates/overview`;
}

function affiliateAgreementsUrl() {
  return `${affiliateSiteOrigin()}/affiliates/contracts`;
}

function affiliatePostsUrl() {
  return `${affiliateSiteOrigin()}/affiliates/posts`;
}

function affiliatePayoutsUrl() {
  return `${affiliateSiteOrigin()}/affiliates/payouts`;
}

function payoutMoney(cents: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

function payoutEmailHtml(input: { preview: string; eyebrow: string; heading: string; body: string; amount: string; note: string }) {
  const url = affiliatePayoutsUrl();
  return affiliateEmailFrame(
    input.preview,
    `<p style="margin:0 0 8px;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:700;letter-spacing:0.12em;line-height:14px;text-transform:uppercase;color:#e33d4d;">${escapeHtml(input.eyebrow)}</p>
                <h1 class="lh-title" style="margin:0 0 12px;font-family:'Instrument Serif',Georgia,'Times New Roman',serif;font-size:36px;line-height:1.15;font-weight:400;font-style:normal;color:#321110;">${escapeHtml(input.heading)}</h1>
                <p style="margin:0 0 24px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#4a2a26;">${escapeHtml(input.body)}</p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
                  <tr>
                    <td style="background:#f7f3f5;border-radius:18px;padding:18px 20px;">
                      <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:700;letter-spacing:0.12em;line-height:14px;text-transform:uppercase;color:#7a5a56;">Amount</p>
                      <p class="lh-title" style="margin:6px 0 0;font-family:'Instrument Serif',Georgia,'Times New Roman',serif;font-size:32px;line-height:1.2;font-weight:400;color:#321110;">${escapeHtml(input.amount)}</p>
                    </td>
                  </tr>
                </table>
                <p style="margin:0 0 28px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#7a5a56;">${escapeHtml(input.note)}</p>
                ${emailButton("View payouts", url)}`,
  );
}

export function postApprovalExcerpt(caption: string) {
  const excerpt = caption.replace(/\s+/g, " ").trim();
  if (excerpt.length <= 140) return excerpt;
  return `${excerpt.slice(0, 137)}...`;
}

export async function sendAffiliateSignInEmail(email: string, url: string) {
  await deliverAffiliateEmail(
    email,
    "Your Leader Health affiliate sign-in link",
    [
      "Use this link to sign in to your Leader Health affiliate page.",
      "It expires in 15 minutes and works once.",
      "",
      url,
      "",
      "If you did not ask for this, you can ignore this email.",
    ].join("\n"),
    "Affiliate sign-in email failed",
    brandedEmailHtml({
      preview: "Sign in to your Leader Health affiliate page.",
      heading: "Sign in",
      body: "Use this link to sign in to your Leader Health affiliate page.",
      note: "It expires in 15 minutes and works once.",
      button: "Sign in",
      url,
    }),
    [logoAttachment()],
  );
}

export async function sendAffiliateWeeklySalesEmail(input: {
  email: string;
  weekLabel: string;
  orderCount: number;
  labCommissionCents: number | null;
}) {
  const labCommission = input.labCommissionCents == null ? "Not active" : formatWeeklyMoney(input.labCommissionCents);
  const dashboardUrl = affiliateDashboardUrl();
  await deliverAffiliateEmail(
    input.email,
    `Your Leader Health activity for ${input.weekLabel}`,
    [
      `Here is your affiliate activity for ${input.weekLabel}.`,
      "Marketing payments are listed on your payouts page.",
      "",
      `Conversions: ${input.orderCount}`,
      `Lab commission: ${labCommission}`,
      "",
      dashboardUrl,
    ].join("\n"),
    "Affiliate weekly sales email failed",
    weeklySalesEmailHtml({
      weekLabel: input.weekLabel,
      orderCount: input.orderCount,
      labCommission,
      url: dashboardUrl,
    }),
    [logoAttachment()],
  );
}

function formatWeeklyMoney(cents: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

export async function sendPayoutApprovedEmail(email: string, label: string, amountCents: number) {
  const amount = payoutMoney(amountCents);
  const url = affiliatePayoutsUrl();
  const body = `${label} is approved for ${amount}. Leader Health sends payouts manually. You will get another email when it goes out.`;
  await deliverAffiliateEmail(
    email,
    "Your Leader Health payout was approved",
    [body, "", "This is not an automatic deposit.", "", url].join("\n"),
    "Payout approval email failed",
    payoutEmailHtml({
      preview: `${label} was approved.`,
      eyebrow: "Payout approved",
      heading: "Approved, not sent yet",
      body,
      amount,
      note: "This is not an automatic deposit. Leader Health sends each payout manually.",
    }),
    [logoAttachment()],
  );
}

export async function sendPayoutSentEmail(email: string, label: string, amountCents: number, reference = "") {
  const amount = payoutMoney(amountCents);
  const url = affiliatePayoutsUrl();
  const note = reference.trim() ? `Reference: ${reference.trim()}.` : "The payment is recorded on your payouts page.";
  const body = `Leader Health sent ${amount} for ${label}. This payout was sent manually.`;
  await deliverAffiliateEmail(
    email,
    "Your Leader Health payout was sent",
    [body, "", note, "", url].join("\n"),
    "Payout sent email failed",
    payoutEmailHtml({
      preview: `${amount} was sent for ${label}.`,
      eyebrow: "Payout sent",
      heading: "Your payout was sent",
      body,
      amount,
      note,
    }),
    [logoAttachment()],
  );
}

export function trafficSpikeCopy(input: { name: string; detail: string }) {
  const name = input.name.trim() || "An affiliate";
  const detail = input.detail.trim() || "an unusual number of verified link clicks in one hour";
  return {
    subject: "Unusual traffic spike to review",
    preview: `${name} has an unusual spike in verified link clicks.`,
    heading: "Review this traffic spike",
    body: `${name} has an unusual spike: ${detail}. Count those clicks toward pay, or leave that hour out.`,
    button: "Review the spike",
  };
}

export async function sendTrafficSpikeEmail(input: { email: string; name: string; detail: string; url: string }) {
  const copy = trafficSpikeCopy(input);
  await deliverAffiliateEmail(
    input.email,
    copy.subject,
    [copy.body, "", "Sign in to count the spike or leave it out of pay.", "", input.url].join("\n"),
    "Traffic spike email failed",
    brandedEmailHtml({
      preview: copy.preview,
      heading: copy.heading,
      body: copy.body,
      note: "Sign in to count the spike or leave it out of pay.",
      button: copy.button,
      url: input.url,
    }),
    [logoAttachment()],
  );
}

export async function sendPostApprovedEmail(email: string, caption: string, format: PostFormat | null = null, agreementPlatform = "") {
  const excerpt = postApprovalExcerpt(caption);
  const url = affiliatePostsUrl();
  const where = namedPlatform(format, agreementPlatform) || "live";
  const line = `Publish it, then paste the ${where} link on your posts page.`;
  const note = excerpt
    ? `Caption: ${excerpt}`
    : "Tag @myleaderhealth in the caption so the post can track. The sponsorship line and tracking link are optional.";
  await deliverAffiliateEmail(
    email,
    "Your Leader Health post was approved",
    [
      "A post you sent for review was approved.",
      line,
      "",
      note,
      "",
      url,
    ].join("\n"),
    "Post approval email failed",
    brandedEmailHtml({
      preview: "A post you sent for review was approved.",
      heading: "Your post was approved",
      body: `A post you sent for review was approved. ${line}`,
      note,
      button: "Open your posts",
      url,
    }),
    [logoAttachment()],
  );
}

export async function sendManualReportEmail(email: string, postUrl: string | null, kind: "first" | "update" = "first") {
  const url = affiliatePostsUrl();
  const live = postUrl?.trim() ?? "";
  const note = live ? `Post: ${live}` : "Open your posts and enter the views, likes, comments, and shares.";
  const first = kind === "first";
  const subject = first ? "Add the numbers for your Leader Health post" : "Check the numbers for your Leader Health post";
  const body = first
    ? "A promotional post has been live for a week, and its account is not connected. Enter the views, likes, comments, and shares on your posts page."
    : "A promotional post needs this week's check. Confirm the numbers are unchanged, or request a change. A sub-admin or admin updates the numbers.";
  await deliverAffiliateEmail(
    email,
    subject,
    [body, "", note, "", url].join("\n"),
    "Manual report email failed",
    brandedEmailHtml({
      preview: first ? "Enter the numbers for a promotional post." : "Confirm this week's post numbers.",
      heading: first ? "Add the post numbers" : "Check the post numbers",
      body,
      note,
      button: first ? "Enter the numbers" : "Open your posts",
      url,
    }),
    [logoAttachment()],
  );
}

export async function sendApplicationLinkEmail(email: string, url: string, rate: string) {
  await deliverAffiliateEmail(
    email,
    "Apply to the Leader Health affiliate program",
    [
      "You are invited to apply as a Leader Health affiliate.",
      `This link is set at ${rate}.`,
      "Enter your name and email. An admin reviews the application before an account is created.",
      "",
      url,
      "",
      "If you were not expecting this, you can ignore this email.",
    ].join("\n"),
    "Affiliate application link email failed",
    brandedEmailHtml({
      preview: `Apply to the Leader Health affiliate program. Commission on this link: ${rate}.`,
      heading: "Apply to be an affiliate",
      body: `You are invited to apply as a Leader Health affiliate. This link is set at ${rate}.`,
      note: "Enter your name and email. An admin reviews the application before an account is created.",
      button: "Apply",
      url,
    }),
    [logoAttachment()],
  );
}

export async function sendAdminInvitationEmail(email: string, url: string) {
  await deliverAffiliateEmail(
    email,
    "Activate your Leader Health admin account",
    [
      "You are invited to help manage Leader Health affiliates.",
      "Use this link to choose your name, email, and password, then open the admin dashboard.",
      `It expires in ${AFFILIATE_INVITE_DAYS} days and works once.`,
      "",
      url,
      "",
      "If you were not expecting this, you can ignore this email.",
    ].join("\n"),
    "Admin invitation email failed",
    brandedEmailHtml({
      preview: "Choose your name, email, and password for the Leader Health affiliate admin.",
      heading: "You are invited",
      body: "You are invited to help manage Leader Health affiliates. Use the button below to choose your name, email, and password, then open the admin dashboard.",
      note: `This link expires in ${AFFILIATE_INVITE_DAYS} days and works once.`,
      button: "Set up your account",
      url,
    }),
    [logoAttachment()],
  );
}

export async function sendSubAdminSignInEmail(email: string, url: string) {
  await deliverAffiliateEmail(
    email,
    "Your Leader Health admin sign-in link",
    [
      "Use this link to sign in to the Leader Health admin page.",
      "It expires in 15 minutes and works once.",
      "",
      url,
      "",
      "If you did not ask for this, you can ignore this email.",
    ].join("\n"),
    "Admin sign-in email failed",
    brandedEmailHtml({
      preview: "Sign in to the Leader Health admin page.",
      heading: "Sign in",
      body: "Use this link to sign in to the Leader Health admin page.",
      note: "It expires in 15 minutes and works once.",
      button: "Sign in",
      url,
    }),
    [logoAttachment()],
  );
}

export async function sendSubAdminPasswordResetEmail(email: string, url: string) {
  await deliverAffiliateEmail(
    email,
    "Reset your Leader Health admin password",
    [
      "Use this link to choose a new password for your Leader Health admin account.",
      "It expires in 15 minutes and works once.",
      "",
      url,
      "",
      "If you did not ask for this, you can ignore this email. Your current password still works.",
    ].join("\n"),
    "Admin password reset email failed",
    brandedEmailHtml({
      preview: "Choose a new password for your Leader Health admin account.",
      heading: "Reset your password",
      body: "Use this link to choose a new password for your Leader Health admin account.",
      note: "It expires in 15 minutes and works once. If you did not ask for this, you can ignore this email.",
      button: "Choose a new password",
      url,
    }),
    [logoAttachment()],
  );
}

export async function sendLoginLockEmail(
  email: string,
  input: { role: "affiliate" | "admin"; url: string; changePassword: "link" | "request" | "none" },
) {
  const place = input.role === "admin" ? "admin" : "affiliate";
  const body =
    input.changePassword === "none"
      ? "The wrong password was entered 5 times for the Leader Health main admin. Sign-in is paused for 5 minutes. That account uses the site password."
      : `The wrong password was entered 5 times for your Leader Health ${place} account. Sign-in is paused for 5 minutes. Choose a new password with the button below. Saving it removes the lock right away.`;
  const note =
    input.changePassword === "link"
      ? "This link expires in 15 minutes and works once. You can also wait 5 minutes and sign in with your current password."
      : input.changePassword === "request"
        ? "Use the button to request a password change. Saving a new password removes the lock right away. You can also wait 5 minutes and sign in with your current password."
        : "You can try again after 5 minutes.";
  const button = input.changePassword === "none" ? "Back to sign in" : "Change your password";
  await deliverAffiliateEmail(
    email,
    `Sign-in paused for your Leader Health ${place} account`,
    [body, note, "", input.url].join("\n"),
    "Login lock email failed",
    brandedEmailHtml({
      preview: `Sign-in is paused for 5 minutes after 5 wrong passwords.`,
      heading: "Sign-in paused",
      body,
      note,
      button,
      url: input.url,
    }),
    [logoAttachment()],
  );
}

export async function sendAffiliatePasswordResetEmail(email: string, url: string) {
  await deliverAffiliateEmail(
    email,
    "Reset your Leader Health affiliate password",
    [
      "Use this link to choose a new password for your Leader Health affiliate account.",
      "It expires in 15 minutes and works once.",
      "",
      url,
      "",
      "If you did not ask for this, you can ignore this email. Your current password still works.",
    ].join("\n"),
    "Affiliate password reset email failed",
    brandedEmailHtml({
      preview: "Choose a new password for your Leader Health affiliate account.",
      heading: "Reset your password",
      body: "Use this link to choose a new password for your Leader Health affiliate account.",
      note: "It expires in 15 minutes and works once. If you did not ask for this, you can ignore this email.",
      button: "Choose a new password",
      url,
    }),
    [logoAttachment()],
  );
}

export async function sendAgreementRevisedEmail(email: string) {
  const url = affiliateAgreementsUrl();
  await deliverAffiliateEmail(
    email,
    "Review your updated Leader Health agreement",
    ["Leader Health updated your agreement.", "Please review the new version before you accept it.", "", url].join("\n"),
    "Agreement revision email failed",
    brandedEmailHtml({
      preview: "Leader Health updated your agreement. Please review the new version.",
      heading: "Review the new version",
      body: "Leader Health updated your agreement. Please review the new version before you accept it.",
      note: "The copy in your portal is the one to review.",
      button: "Review the agreement",
      url,
    }),
    [logoAttachment()],
  );
}

export async function sendCampaignRevisedEmail(email: string, campaign: string) {
  const url = `${affiliateSiteOrigin()}/affiliates/campaigns`;
  await deliverAffiliateEmail(
    email,
    `Review the updated ${campaign} campaign`,
    [`Leader Health updated ${campaign}.`, "Please review the new version. Your earlier answer was cleared.", "", url].join("\n"),
    "Campaign revision email failed",
    brandedEmailHtml({
      preview: `Leader Health updated ${campaign}. Please review the new version.`,
      heading: "Review the updated campaign",
      body: `Leader Health updated ${campaign}. Please review the new version. Your earlier answer was cleared.`,
      note: "Open My campaigns to accept or decline the new version.",
      button: "Review the campaign",
      url,
    }),
    [logoAttachment()],
  );
}

type SupportEmailKind = "new" | "reply" | "reopened" | "closed" | "raised";

/** Admin subjects lead with the urgency when a ticket is High or Urgent, so it stands out in the inbox. */
export function supportEmailCopy(input: {
  side: "admin" | "affiliate";
  kind: SupportEmailKind;
  name: string;
  subject: string;
  urgency?: string;
}): { subject: string; heading: string; body: string; note: string; button: string } {
  if (input.side === "admin" && input.urgency) {
    const copy = supportEmailCopy({ ...input, urgency: undefined });
    return { ...copy, subject: `[${input.urgency}] ${copy.subject}` };
  }
  if (input.side === "affiliate") {
    if (input.kind === "closed") {
      return {
        subject: `Your support ticket was closed: ${input.subject}`,
        heading: "Your ticket was closed",
        body: `Leader Health closed your ticket “${input.subject}”.`,
        note: "Reply in your portal any time to reopen it.",
        button: "Open the ticket",
      };
    }
    return {
      subject: `Leader Health replied: ${input.subject}`,
      heading: "You have a reply",
      body: `Leader Health replied to your ticket “${input.subject}”.`,
      note: "Read and answer it in your portal.",
      button: "Read the reply",
    };
  }
  if (input.kind === "new") {
    return {
      subject: `New support ticket from ${input.name}: ${input.subject}`,
      heading: "New support ticket",
      body: `${input.name} opened a ticket: “${input.subject}”.`,
      note: "Reply from the Support page in the admin dashboard.",
      button: "Open the ticket",
    };
  }
  if (input.kind === "raised") {
    return {
      subject: `${input.name} raised the urgency: ${input.subject}`,
      heading: "A ticket became more urgent",
      body: `${input.name} raised the urgency of “${input.subject}”.`,
      note: "Reply from the Support page in the admin dashboard.",
      button: "Open the ticket",
    };
  }
  return {
    subject: `${input.name} ${input.kind === "reopened" ? "reopened" : "replied to"}: ${input.subject}`,
    heading: input.kind === "reopened" ? "A ticket was reopened" : "New reply on a ticket",
    body: `${input.name} ${input.kind === "reopened" ? "reopened" : "replied to"} “${input.subject}”.`,
    note: "Reply from the Support page in the admin dashboard.",
    button: "Open the ticket",
  };
}

export async function sendSupportEmail(input: {
  email: string;
  side: "admin" | "affiliate";
  kind: SupportEmailKind;
  name: string;
  subject: string;
  excerpt: string;
  url: string;
  urgency?: string;
}) {
  const copy = supportEmailCopy(input);
  const excerpt = postApprovalExcerpt(input.excerpt);
  const body = excerpt && input.kind !== "closed" ? `${copy.body} Message: “${excerpt}”` : copy.body;
  await deliverAffiliateEmail(
    input.email,
    copy.subject,
    [body, copy.note, "", input.url].join("\n"),
    "Support email failed",
    brandedEmailHtml({ preview: copy.body, heading: copy.heading, body, note: copy.note, button: copy.button, url: input.url }),
    [logoAttachment()],
  );
}

export async function sendAffiliateInvitationEmail(email: string, url: string) {
  await deliverAffiliateEmail(
    email,
    "Activate your Leader Health affiliate account",
    [
      "You are invited to the Leader Health affiliate portal.",
      "Use this link to set your password and open your dashboard.",
      `It expires in ${AFFILIATE_INVITE_DAYS} days and works once.`,
      "",
      url,
      "",
      "If you were not expecting this, you can ignore this email.",
    ].join("\n"),
    "Affiliate invitation email failed",
    brandedEmailHtml({
      preview: "Set your password and open your Leader Health affiliate dashboard.",
      heading: "You are invited",
      body: "You are invited to the Leader Health affiliate portal. Use the button below to set your password and open your dashboard.",
      note: `This link expires in ${AFFILIATE_INVITE_DAYS} days and works once.`,
      button: "Set your password",
      url,
    }),
    [logoAttachment()],
  );
}
