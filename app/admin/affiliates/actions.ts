"use server";

import { revalidatePath } from "next/cache";
import { clearAffiliateMemo } from "@/lib/affiliate/memo";
import { redirect } from "next/navigation";
import {
  acceptSubAdminPasswordReset,
  clearSubAdminMagicLink,
  clearSubAdminPasswordReset,
  deletePendingSubAdmin,
  issueSubAdminInvitation,
  issueSubAdminMagicLink,
  issueSubAdminPasswordReset,
  readSubAdmin,
  removeSubAdmin,
  resendSubAdminInvitation,
  setSubAdminActive,
  subAdminIdForPassword,
  acceptSubAdminInvitation,
} from "@/lib/affiliate/admins";
import { affiliateFirebaseConfigured } from "@/lib/affiliate/firebase";
import {
  affiliateEmailConfigured,
  sendAdminInvitationEmail,
  sendCampaignRevisedEmail,
  sendAffiliateInvitationEmail,
  sendApplicationLinkEmail,
  sendLoginLockEmail,
  sendSubAdminPasswordResetEmail,
  sendSubAdminSignInEmail,
} from "@/lib/affiliate/email";
import { noteComplianceEvent } from "@/lib/affiliate/compliance-log";
import { adjustDeliverablePayment, approveDeliverablePayment, canReleaseDeliverablePayment, DeliverablePaymentError, forfeitDeliverable, markDeliverablePaid, recheckDeliverable, reinstateDeliverable } from "@/lib/affiliate/deliverable-payments";
import { approvePayout, formatPayoutMonth, markPayoutPaid, PayoutError } from "@/lib/affiliate/payouts";
import { notifyAffiliatePayout } from "@/lib/affiliate/payout-mail";
import { campaignChangeDetail } from "@/lib/affiliate/campaign-edit";
import { campaignListRows } from "@/lib/affiliate/campaign-list";
import { readCampaignFlow, type CampaignFlowInput } from "@/lib/affiliate/campaign-record";
import { loadContentSubmissions, renameSubmissionCampaign } from "@/lib/affiliate/post-review";
import { RoiStoreError, copyCampaignAsDraft, deleteCampaignDraft, deleteMarketingCost, loadMarketingCampaignRecords, saveCampaignBrief, saveMarketingCampaign, saveMarketingCost, updateMarketingCost } from "@/lib/affiliate/roi-store";
import { roiRange } from "@/lib/affiliate/roi";
import {
  ApplicationError,
  applicationCommission,
  applicationLinkPromo,
  promoAvailableForNewLink,
  claimAffiliateApplication,
  createApplicationLink,
  declineAffiliateApplication,
  existingAffiliateCode,
  finishAffiliateApplication,
  readApplicationLink,
  releaseAffiliateApplication,
} from "@/lib/affiliate/applications";
import { normalizeAffiliateEmail } from "@/lib/affiliate/code";
import { clearLoginFailures, loginBlocked, recordLoginFailure } from "@/lib/affiliate/login-guard";
import { formatCommissionRate } from "@/lib/affiliate/format";
import { absoluteUrl } from "@/lib/seo/schema";
import { acceptMarketingCounter, declineMarketingOffer, MarketingOfferError, saveMarketingOffer, withdrawMarketingOffer } from "@/lib/affiliate/marketing-offers";
import { AffiliateStoreError, createAffiliate, issueAffiliateInvitation, loadAffiliateOverview, setAffiliateActive, setAffiliatePassword } from "@/lib/affiliate/store";
import { PromoCodeError, assignPromoCode, listPromoCodes, promoByCode, unassignPromoCode } from "@/lib/genhealth/promocodes";
import {
  adminAccountEmail,
  adminCredentialsMatch,
  adminIsSignedIn,
  adminLoginConfigured,
  adminHasFullAccess,
  adminSessionActor,
  safeAdminNext,
  clearAdminSession,
  currentAdminSessionId,
  setAdminSession,
  setStoredAdminSession,
} from "@/lib/affiliate/session";
import { revokeDashboardSession, revokeDashboardSessionsForSubject } from "@/lib/affiliate/dashboard-sessions";

function fail(error: string, path = "/admin/affiliates", mailed = false): never {
  const mailedQuery = mailed ? "&mailed=1" : "";
  redirect(`${path}?error=${encodeURIComponent(error)}${mailedQuery}`);
}

async function notifyAdminLock(email: string) {
  if (!affiliateEmailConfigured()) return false;
  const issued = await issueSubAdminPasswordReset(email);
  if (issued.status === "sent") {
    await sendLoginLockEmail(issued.email, { role: "admin", url: issued.url, changePassword: "link" });
    return true;
  }
  const to = normalizeAffiliateEmail(email);
  if (!to) return false;
  if (issued.status === "limited") {
    await sendLoginLockEmail(to, {
      role: "admin",
      url: absoluteUrl("/admin/affiliates?method=reset"),
      changePassword: "request",
    });
    return true;
  }
  if (issued.status === "owner") {
    await sendLoginLockEmail(to, { role: "admin", url: absoluteUrl("/admin/affiliates"), changePassword: "none" });
  }
  return false;
}

export async function loginAffiliateAdmin(formData: FormData) {
  const next = safeAdminNext(formData.get("next"));
  const deny = (error: string, mailed = false): never => {
    const mailedQuery = mailed ? "&mailed=1" : "";
    const nextQuery = next ? `&next=${encodeURIComponent(next)}` : "";
    redirect(`/admin/affiliates?error=${encodeURIComponent(error)}${mailedQuery}${nextQuery}`);
  };
  if (!adminLoginConfigured()) deny("unconfigured");
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const rememberDevice = formData.get("remember") === "on";
  let blocked = false;
  try {
    blocked = await loginBlocked("admin", email);
  } catch (error) {
    console.error("[affiliate] admin sign-in lock check failed", error instanceof Error ? error.message : "unknown");
    deny("unavailable");
  }
  if (blocked) deny("locked");
  if (adminCredentialsMatch(email, password)) {
    try {
      await clearLoginFailures("admin", email);
    } catch (error) {
      console.error("[affiliate] admin sign-in lock clear failed", error instanceof Error ? error.message : "unknown");
      deny("unavailable");
    }
    if (!(await setAdminSession(rememberDevice))) deny("unavailable");
    redirect(next || "/admin/affiliates/overview");
  }
  let storedAdmin: Awaited<ReturnType<typeof subAdminIdForPassword>> = null;
  try {
    storedAdmin = await subAdminIdForPassword(email, password);
  } catch (error) {
    console.error("[affiliate] sub-admin sign-in failed", error instanceof Error ? error.message : "unknown");
    deny("unavailable");
  }
  if (!storedAdmin) {
    let locked = false;
    try {
      locked = await recordLoginFailure("admin", email);
    } catch (error) {
      console.error("[affiliate] admin sign-in lock record failed", error instanceof Error ? error.message : "unknown");
      deny("unavailable");
    }
    if (locked) {
      let mailed = false;
      try {
        mailed = await notifyAdminLock(email);
      } catch (error) {
        console.error("[affiliate] admin sign-in lock email failed", error instanceof Error ? error.message : "unknown");
      }
      deny("locked", mailed);
    }
    deny("password");
  }
  const account = storedAdmin ?? deny("password");
  try {
    await clearLoginFailures("admin", email);
  } catch (error) {
    console.error("[affiliate] admin sign-in lock clear failed", error instanceof Error ? error.message : "unknown");
    deny("unavailable");
  }
  if (!(await setStoredAdminSession(account.id, account.role, rememberDevice))) deny("unavailable");
  redirect(next || "/admin/affiliates/overview");
}

function signInFail(error: string, method: "link" | "reset"): never {
  redirect(`/admin/affiliates?error=${encodeURIComponent(error)}&method=${method}`);
}

export async function requestSubAdminLink(formData: FormData) {
  if (!adminLoginConfigured() || !affiliateFirebaseConfigured() || !affiliateEmailConfigured()) signInFail("link-unavailable", "link");
  let issued: Awaited<ReturnType<typeof issueSubAdminMagicLink>>;
  try {
    issued = await issueSubAdminMagicLink(String(formData.get("email") ?? ""));
  } catch (error) {
    console.error("[affiliate] admin sign-in link failed", error instanceof Error ? error.message : "unknown");
    signInFail("link-unavailable", "link");
  }
  if (issued.status === "limited") signInFail("link-limited", "link");
  if (issued.status === "owner") signInFail("link-owner", "link");
  if (issued.status === "unavailable") signInFail("link-unavailable", "link");
  if (issued.status !== "sent") signInFail("link-denied", "link");
  try {
    await sendSubAdminSignInEmail(issued.email, issued.url);
  } catch (error) {
    try {
      await clearSubAdminMagicLink(issued.id);
    } catch (clearError) {
      console.error("[affiliate] admin sign-in link clear failed", clearError instanceof Error ? clearError.message : "unknown");
    }
    console.error("[affiliate] admin sign-in email failed", error instanceof Error ? error.message : "unknown");
    signInFail("link-unavailable", "link");
  }
  redirect("/admin/affiliates?sent=1&method=link");
}

export async function requestSubAdminPasswordReset(formData: FormData) {
  if (!adminLoginConfigured() || !affiliateFirebaseConfigured() || !affiliateEmailConfigured()) signInFail("link-unavailable", "reset");
  let issued: Awaited<ReturnType<typeof issueSubAdminPasswordReset>>;
  try {
    issued = await issueSubAdminPasswordReset(String(formData.get("email") ?? ""));
  } catch (error) {
    console.error("[affiliate] admin password reset failed", error instanceof Error ? error.message : "unknown");
    signInFail("link-unavailable", "reset");
  }
  if (issued.status === "limited") signInFail("link-limited", "reset");
  if (issued.status === "owner") signInFail("link-owner", "reset");
  if (issued.status === "unavailable") signInFail("link-unavailable", "reset");
  if (issued.status !== "sent") signInFail("link-denied", "reset");
  try {
    await sendSubAdminPasswordResetEmail(issued.email, issued.url);
  } catch (error) {
    try {
      await clearSubAdminPasswordReset(issued.id);
    } catch (clearError) {
      console.error("[affiliate] admin password reset clear failed", clearError instanceof Error ? clearError.message : "unknown");
    }
    console.error("[affiliate] admin password reset email failed", error instanceof Error ? error.message : "unknown");
    signInFail("link-unavailable", "reset");
  }
  redirect("/admin/affiliates?sent=1&method=reset");
}

function resetFail(token: string, error: string): never {
  const params = new URLSearchParams({ error });
  if (/^[A-Za-z0-9_-]{20,200}$/.test(token)) params.set("token", token);
  redirect(`/admin/affiliates/reset?${params.toString()}`);
}

export async function resetSubAdminPassword(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  if (!adminLoginConfigured() || !affiliateFirebaseConfigured()) resetFail(token, "unavailable");
  let result: Awaited<ReturnType<typeof acceptSubAdminPasswordReset>>;
  try {
    result = await acceptSubAdminPasswordReset(token, String(formData.get("password") ?? ""));
  } catch (error) {
    console.error("[affiliate] admin password reset save failed", error instanceof Error ? error.message : "unknown");
    resetFail(token, "unavailable");
  }
  if (result.status !== "ok") resetFail(token, result.status);
  try {
    const admin = await readSubAdmin(result.id);
    if (admin?.email) await clearLoginFailures("admin", admin.email);
  } catch (error) {
    console.error("[affiliate] admin sign-in lock clear failed", error instanceof Error ? error.message : "unknown");
  }
  if (!(await setStoredAdminSession(result.id, result.role))) resetFail(token, "signin");
  redirect("/admin/affiliates/overview");
}

export async function logoutAffiliateAdmin() {
  await clearAdminSession();
  redirect("/admin/affiliates");
}

async function requireAdmin() {
  if (!(await adminIsSignedIn())) redirect("/admin/affiliates");
}

async function complianceActor() {
  const actor = await adminSessionActor();
  if (actor && "id" in actor) return actor.id;
  return adminAccountEmail() ?? "owner";
}

function actingOnSelf(id: string) {
  return adminSessionActor().then((actor) => Boolean(actor && "id" in actor && actor.id === id));
}

async function requireFullAdmin(path?: string) {
  const actor = await adminSessionActor();
  if (!actor) redirect("/admin/affiliates");
  if (!adminHasFullAccess(actor)) {
    if (path) fail("restricted", path);
    redirect("/admin/affiliates/overview");
  }
}

async function requireOwner() {
  await requireFullAdmin();
}

export async function setAffiliatePasswordAction(formData: FormData) {
  await requireAdmin();
  try {
    await setAffiliatePassword(String(formData.get("code") ?? ""), String(formData.get("password") ?? ""));
  } catch (error) {
    if (error instanceof AffiliateStoreError) fail(error.code, "/admin/affiliates/accounts");
    console.error("[affiliate] password update failed", error instanceof Error ? error.message : "unknown");
    fail("unavailable", "/admin/affiliates/accounts");
  }
  await noteComplianceEvent({
    actor: await complianceActor(),
    action: "password-set",
    code: formData.get("code"),
    detail: "Password changed.",
  });
  redirect("/admin/affiliates/accounts");
}

export async function setAffiliateActiveAction(formData: FormData) {
  await requireAdmin();
  const active = String(formData.get("active") ?? "") === "true";
  try {
    await setAffiliateActive(String(formData.get("code") ?? ""), active);
  } catch (error) {
    if (error instanceof AffiliateStoreError) fail(error.code, "/admin/affiliates/accounts");
    console.error("[affiliate] status update failed", error instanceof Error ? error.message : "unknown");
    fail("unavailable", "/admin/affiliates/accounts");
  }
  await noteComplianceEvent({
    actor: await complianceActor(),
    action: active ? "account-activated" : "account-deactivated",
    code: formData.get("code"),
    detail: active ? "Account activated." : "Account deactivated.",
  });
  redirect("/admin/affiliates/accounts");
}

const PROMO_PATH = "/admin/affiliates/promo-codes";
const ACCOUNTS_PATH = "/admin/affiliates/accounts";

export async function resendAffiliateInvitationAction(formData: FormData) {
  await requireFullAdmin(ACCOUNTS_PATH);
  if (!affiliateEmailConfigured()) fail("mail", ACCOUNTS_PATH);
  let issued: Awaited<ReturnType<typeof issueAffiliateInvitation>>;
  try {
    issued = await issueAffiliateInvitation(String(formData.get("code") ?? ""));
  } catch (error) {
    console.error("[affiliate] invitation resend failed", error instanceof Error ? error.message : "unknown");
    fail("unavailable", ACCOUNTS_PATH);
  }
  if (issued.status === "activated") fail("activated", ACCOUNTS_PATH);
  if (issued.status === "inactive") fail("inactive", ACCOUNTS_PATH);
  if (issued.status === "missing") fail("missing", ACCOUNTS_PATH);
  if (issued.status !== "sent") fail("unavailable", ACCOUNTS_PATH);
  try {
    await sendAffiliateInvitationEmail(issued.email, issued.url);
  } catch (error) {
    console.error("[affiliate] invitation resend failed", error instanceof Error ? error.message : "unknown");
    fail("invite", ACCOUNTS_PATH);
  }
  await noteComplianceEvent({
    actor: await complianceActor(),
    action: "invitation-resent",
    code: formData.get("code"),
    detail: "Invitation resent.",
  });
  redirect(`${ACCOUNTS_PATH}?resent=1`);
}

function refreshAssignments() {
  clearAffiliateMemo();
  revalidatePath(PROMO_PATH);
  clearAffiliateMemo();
  revalidatePath(ACCOUNTS_PATH);
  clearAffiliateMemo();
  revalidatePath("/admin/affiliates/tracking-links");
  clearAffiliateMemo();
  revalidatePath("/affiliates/overview");
  clearAffiliateMemo();
  revalidatePath("/affiliates/tracking-link");
}

export async function assignPromoCodeAction(formData: FormData) {
  await requireAdmin();
  const code = String(formData.get("code") ?? "").trim();
  const affiliate = String(formData.get("affiliate") ?? "");
  try {
    await assignPromoCode(code, affiliate);
  } catch (error) {
    console.error("[affiliate] promo assign failed", error instanceof Error ? error.message : "unknown");
    if (error instanceof PromoCodeError) fail(error.code, PROMO_PATH);
    fail("assign", PROMO_PATH);
  }
  refreshAssignments();
  await noteComplianceEvent({
    actor: await complianceActor(),
    action: "promo-assigned",
    code: affiliate,
    detail: `Assigned promo ${code} to ${affiliate}.`,
  });
  redirect(`${PROMO_PATH}?assigned=${encodeURIComponent(code)}`);
}

export async function unassignPromoCodeAction(formData: FormData) {
  await requireAdmin();
  const code = String(formData.get("code") ?? "").trim();
  const affiliate = String(formData.get("affiliate") ?? "");
  try {
    await unassignPromoCode(code, affiliate);
  } catch (error) {
    if (error instanceof PromoCodeError) fail(error.code, PROMO_PATH);
    console.error("[affiliate] promo unassign failed", error instanceof Error ? error.message : "unknown");
    fail("assign", PROMO_PATH);
  }
  refreshAssignments();
  await noteComplianceEvent({
    actor: await complianceActor(),
    action: "promo-unassigned",
    code: affiliate,
    detail: `Removed promo ${code} from ${affiliate}.`,
  });
  redirect(`${PROMO_PATH}?removed=${encodeURIComponent(code)}`);
}

const PAYOUT_PATH = "/admin/affiliates/payouts";

function refreshPayouts() {
  clearAffiliateMemo();
  revalidatePath(PAYOUT_PATH);
  clearAffiliateMemo();
  revalidatePath("/admin/affiliates/overview");
  clearAffiliateMemo();
  revalidatePath("/affiliates/payouts");
  clearAffiliateMemo();
  revalidatePath("/affiliates/overview");
}

function payoutFail(code: string, period: string): never {
  const params = new URLSearchParams({ error: `payout-${code}` });
  if (/^\d{4}-\d{2}$/.test(period)) params.set("month", period);
  redirect(`${PAYOUT_PATH}?${params.toString()}`);
}

function payoutDone(period: string, notice: string): never {
  const params = new URLSearchParams({ notice });
  if (/^\d{4}-\d{2}$/.test(period)) params.set("month", period);
  redirect(`${PAYOUT_PATH}?${params.toString()}`);
}

export async function approvePayoutAction(formData: FormData) {
  await requireFullAdmin(PAYOUT_PATH);
  const period = String(formData.get("period") ?? "");
  let amountCents = 0;
  try {
    amountCents = await approvePayout(String(formData.get("code") ?? ""), period);
  } catch (error) {
    if (error instanceof PayoutError) payoutFail(error.code, period);
    console.error("[affiliate] payout approve failed", error instanceof Error ? error.message : "unknown");
    payoutFail("unavailable", period);
  }
  await noteComplianceEvent({
    actor: await complianceActor(),
    action: "payout-approved",
    code: formData.get("code"),
    detail: `Approved the ${period} payout.`,
  });
  await notifyAffiliatePayout({
    code: String(formData.get("code") ?? ""),
    stage: "approved",
    label: `${formatPayoutMonth(period)} lab commission`,
    amountCents,
  });
  refreshPayouts();
  payoutDone(period, "approved");
}

export async function markPayoutPaidAction(formData: FormData) {
  await requireFullAdmin(PAYOUT_PATH);
  const period = String(formData.get("period") ?? "");
  let paid: { paidCents: number; reference: string } | undefined;
  try {
    paid = await markPayoutPaid({
      code: String(formData.get("code") ?? ""),
      period,
      amount: formData.get("amount"),
      paidOn: formData.get("paidOn"),
      reference: formData.get("reference"),
    });
  } catch (error) {
    if (error instanceof PayoutError) payoutFail(error.code, period);
    console.error("[affiliate] payout payment failed", error instanceof Error ? error.message : "unknown");
    payoutFail("unavailable", period);
  }
  await noteComplianceEvent({
    actor: await complianceActor(),
    action: "payout-paid",
    code: formData.get("code"),
    detail: `Marked the ${period} payout paid.`,
  });
  if (paid) {
    await notifyAffiliatePayout({
      code: String(formData.get("code") ?? ""),
      stage: "sent",
      label: `${formatPayoutMonth(period)} lab commission`,
      amountCents: paid.paidCents,
      reference: paid.reference,
    });
  }
  refreshPayouts();
  payoutDone(period, "paid");
}

function deliverableFail(code: string): never {
  fail(`deliverable-${code}`, PAYOUT_PATH);
}

async function requirePaymentAdmin() {
  const actor = await adminSessionActor();
  if (!actor || !canReleaseDeliverablePayment(actor.role)) fail("restricted", PAYOUT_PATH);
}

const OFFER_PATH = "/admin/affiliates/posts";

function offerFail(code: string, id = ""): never {
  const params = new URLSearchParams({ error: code === "status" ? "offer-status" : code });
  if (id) params.set("offer", id);
  redirect(`${OFFER_PATH}?${params.toString()}`);
}

function offerDone(id: string, notice: string): never {
  const params = new URLSearchParams({ notice, offer: id });
  redirect(`${OFFER_PATH}?${params.toString()}`);
}

export async function saveMarketingOfferAction(formData: FormData) {
  const actor = await adminSessionActor();
  if (!actor || !canReleaseDeliverablePayment(actor.role)) fail("restricted", OFFER_PATH);
  const code = String(formData.get("code") ?? "");
  const offerId = String(formData.get("offerId") ?? "");
  let id = offerId;
  try {
    id = await saveMarketingOffer({
      code,
      kind: formData.get("kind"),
      amount: formData.get("amount"),
      maxPay: formData.get("maxPay"),
      trackingDays: formData.get("trackingDays"),
      publishBy: formData.get("publishBy"),
      campaign: formData.get("campaign"),
      brief: formData.get("brief"),
      offerId,
    });
  } catch (error) {
    if (error instanceof MarketingOfferError) offerFail(error.code, offerId);
    console.error("[affiliate] marketing offer failed", error instanceof Error ? error.message : "unknown");
    fail("unavailable", OFFER_PATH);
  }
  await noteComplianceEvent({
    actor: await complianceActor(),
    action: "deliverable-fee",
    code,
    detail: offerId ? "Revised a marketing offer." : "Sent a marketing offer.",
  });
  clearAffiliateMemo();
  revalidatePath(OFFER_PATH);
  clearAffiliateMemo();
  revalidatePath("/affiliates/overview");
  offerDone(id, offerId ? "revised" : "sent");
}

async function offerStep(formData: FormData, run: (id: string) => Promise<void>, notice: string, detail: string) {
  const actor = await adminSessionActor();
  if (!actor || !canReleaseDeliverablePayment(actor.role)) fail("restricted", OFFER_PATH);
  const id = String(formData.get("offerId") ?? "");
  try {
    await run(id);
  } catch (error) {
    if (error instanceof MarketingOfferError) offerFail(error.code, id);
    console.error("[affiliate] marketing offer update failed", error instanceof Error ? error.message : "unknown");
    fail("unavailable", OFFER_PATH);
  }
  await noteComplianceEvent({
    actor: await complianceActor(),
    action: "deliverable-fee",
    code: formData.get("code"),
    detail,
  });
  clearAffiliateMemo();
  revalidatePath(OFFER_PATH);
  clearAffiliateMemo();
  revalidatePath("/affiliates/overview");
  offerDone(id, notice);
}

export async function acceptMarketingCounterAction(formData: FormData) {
  await offerStep(formData, acceptMarketingCounter, "accepted", "Accepted a marketing counter.");
}

export async function declineMarketingOfferAction(formData: FormData) {
  await offerStep(formData, declineMarketingOffer, "declined", "Declined a marketing counter.");
}

export async function withdrawMarketingOfferAction(formData: FormData) {
  await offerStep(formData, withdrawMarketingOffer, "withdrawn", "Withdrew a marketing offer.");
}

export async function approveDeliverablePaymentAction(formData: FormData) {
  await requirePaymentAdmin();
  const postId = String(formData.get("postId") ?? "");
  let approved: { code: string; amountCents: number } | null = null;
  try {
    approved = await approveDeliverablePayment(postId);
  } catch (error) {
    if (error instanceof DeliverablePaymentError) deliverableFail(error.code);
    console.error("[affiliate] deliverable approve failed", error instanceof Error ? error.message : "unknown");
    deliverableFail("unavailable");
  }
  await noteComplianceEvent({
    actor: await complianceActor(),
    action: "payout-approved",
    code: formData.get("code"),
    detail: "Approved the calculated view payment for a live post.",
  });
  if (approved) {
    await notifyAffiliatePayout({
      code: approved.code,
      stage: "approved",
      label: "Marketing payment",
      amountCents: approved.amountCents,
    });
  }
  refreshPayouts();
  payoutDone("", "deliverable-approved");
}

export async function markDeliverablePaidAction(formData: FormData) {
  await requirePaymentAdmin();
  let paid: { code: string; paidCents: number; reference: string } | null = null;
  try {
    paid = await markDeliverablePaid({
      postId: String(formData.get("postId") ?? ""),
      amount: formData.get("amount"),
      paidOn: formData.get("paidOn"),
      reference: formData.get("reference"),
    });
  } catch (error) {
    if (error instanceof DeliverablePaymentError) deliverableFail(error.code);
    console.error("[affiliate] deliverable payment failed", error instanceof Error ? error.message : "unknown");
    deliverableFail("unavailable");
  }
  await noteComplianceEvent({
    actor: await complianceActor(),
    action: "payout-paid",
    code: formData.get("code"),
    detail: "Marked a marketing payment paid.",
  });
  if (paid) {
    await notifyAffiliatePayout({
      code: paid.code,
      stage: "sent",
      label: "Marketing payment",
      amountCents: paid.paidCents,
      reference: paid.reference,
    });
  }
  refreshPayouts();
  payoutDone("", "deliverable-paid");
}

export async function recheckDeliverableAction(formData: FormData) {
  await requirePaymentAdmin();
  try {
    await recheckDeliverable(String(formData.get("postId") ?? ""));
  } catch (error) {
    if (error instanceof DeliverablePaymentError) deliverableFail(error.code);
    console.error("[affiliate] deliverable recheck failed", error instanceof Error ? error.message : "unknown");
    deliverableFail("unavailable");
  }
  await noteComplianceEvent({
    actor: await complianceActor(),
    action: "deliverable-rechecked",
    code: formData.get("code"),
    detail: "Re-checked a live post after the hold.",
  });
  refreshPayouts();
  payoutDone("", "deliverable-rechecked");
}

export async function forfeitDeliverableAction(formData: FormData) {
  await requirePaymentAdmin();
  try {
    await forfeitDeliverable(String(formData.get("postId") ?? ""), formData.get("note"));
  } catch (error) {
    if (error instanceof DeliverablePaymentError) deliverableFail(error.code);
    console.error("[affiliate] deliverable forfeit failed", error instanceof Error ? error.message : "unknown");
    deliverableFail("unavailable");
  }
  await noteComplianceEvent({
    actor: await complianceActor(),
    action: "deliverable-forfeited",
    code: formData.get("code"),
    detail: "Forfeited a marketing fee during the hold.",
  });
  refreshPayouts();
  payoutDone("", "deliverable-forfeited");
}

export async function reinstateDeliverableAction(formData: FormData) {
  await requirePaymentAdmin();
  try {
    await reinstateDeliverable(String(formData.get("postId") ?? ""));
  } catch (error) {
    if (error instanceof DeliverablePaymentError) deliverableFail(error.code);
    console.error("[affiliate] deliverable reinstate failed", error instanceof Error ? error.message : "unknown");
    deliverableFail("unavailable");
  }
  await noteComplianceEvent({
    actor: await complianceActor(),
    action: "deliverable-reinstated",
    code: formData.get("code"),
    detail: "Reinstated a forfeited marketing fee.",
  });
  refreshPayouts();
  payoutDone("", "deliverable-reinstated");
}

export async function adjustDeliverableAction(formData: FormData) {
  await requirePaymentAdmin();
  try {
    await adjustDeliverablePayment({
      postId: String(formData.get("postId") ?? ""),
      amount: formData.get("amount"),
      reason: formData.get("note"),
    });
  } catch (error) {
    if (error instanceof DeliverablePaymentError) deliverableFail(error.code);
    console.error("[affiliate] deliverable adjustment failed", error instanceof Error ? error.message : "unknown");
    deliverableFail("unavailable");
  }
  await noteComplianceEvent({
    actor: await complianceActor(),
    action: "deliverable-adjusted",
    code: formData.get("code"),
    detail: "Recorded a bonus or clawback on a marketing fee.",
  });
  refreshPayouts();
  payoutDone("", "deliverable-adjusted");
}

const ROI_PATH = "/admin/affiliates/roi";
const CAMPAIGNS_PATH = "/admin/affiliates/campaigns";

function roiQuery(range: string, values: Record<string, string>) {
  const params = new URLSearchParams(values);
  if (range === "last" || range === "90") params.set("range", range);
  const search = params.toString();
  return search ? `${ROI_PATH}?${search}` : ROI_PATH;
}

function campaignDestination(formData: FormData, range: string, values: Record<string, string>) {
  if (formData.get("return") !== "campaigns") return roiQuery(range, values);
  const params = new URLSearchParams(values);
  const search = params.toString();
  return search ? `${CAMPAIGNS_PATH}?${search}` : CAMPAIGNS_PATH;
}

export async function saveMarketingCampaignAction(formData: FormData) {
  await requireAdmin();
  const range = roiRange(formData.get("range"));
  let notice = "created";
  try {
    notice = await saveMarketingCampaign(
      formData.get("details") === "yes"
        ? {
            name: formData.get("name"),
            description: formData.get("description"),
            startsOn: formData.get("startsOn"),
            endsOn: formData.get("endsOn"),
            goals: formData.get("goals"),
            assignedCodes: formData.getAll("assigned"),
          }
        : { name: formData.get("name") },
    );
  } catch (error) {
    if (error instanceof RoiStoreError) redirect(campaignDestination(formData, range, { error: `roi-${error.code}` }));
    console.error("[affiliate] marketing campaign failed", error instanceof Error ? error.message : "unknown");
    redirect(campaignDestination(formData, range, { error: "roi-unavailable" }));
  }
  clearAffiliateMemo();
  revalidatePath(ROI_PATH);
  clearAffiliateMemo();
  revalidatePath(CAMPAIGNS_PATH);
  clearAffiliateMemo();
  revalidatePath("/admin/affiliates/posts");
  clearAffiliateMemo();
  revalidatePath("/affiliates/campaigns");
  redirect(campaignDestination(formData, range, { notice }));
}

async function campaignEditContext(previousName: string) {
  const records = await loadMarketingCampaignRecords();
  const record = records.find((item) => item.name.toLowerCase() === previousName.toLowerCase());
  if (!record) return { error: "That draft was already removed." } as const;
  const posts = await loadContentSubmissions();
  const [row] = campaignListRows({
    records: [record],
    posts: posts
      .filter((post) => post.contentStatus !== "withdrawn")
      .map((post) => ({
        id: post.id,
        code: post.code,
        campaign: post.campaign,
        contentStatus: post.contentStatus,
        publicationStatus: post.publicationStatus,
        createdAt: post.createdAt,
        postUrl: post.postUrl,
        publishedAt: post.publishedAt,
        caption: post.caption,
        liveFixNote: post.liveFixNote,
      })),
    affiliates: [],
  });
  return {
    record,
    listStatus: row?.status ?? (record.status === "draft" ? "draft" : "sent"),
    finishedCodes: row?.affiliates.filter((affiliate) => affiliate.invited && affiliate.state === "completed").map((affiliate) => affiliate.code) ?? [],
  } as const;
}

export async function saveCampaignFlowAction(input: CampaignFlowInput) {
  await requireAdmin();
  const previousName = typeof input.previousName === "string" ? input.previousName.trim() : "";
  let edit: { previousName: string; listStatus: "draft" | "sent" | "active" | "completed"; finishedCodes: string[] } | undefined;
  if (previousName) {
    try {
      const context = await campaignEditContext(previousName);
      if ("error" in context) return { ok: false as const, error: context.error };
      if (context.listStatus === "completed" || context.listStatus === "cancelled") {
        return { ok: false as const, error: "This campaign is finished, so its fields stay as they are." };
      }
      if (context.record.status !== "draft" && input.mode === "draft") return { ok: false as const, error: "A sent campaign stays sent." };
      edit = { previousName: context.record.name, listStatus: context.listStatus, finishedCodes: context.finishedCodes };
    } catch (error) {
      console.error("[affiliate] campaign edit failed", error instanceof Error ? error.message : "unknown");
      return { ok: false as const, error: "Campaigns are unavailable right now." };
    }
  }
  const parsed = readCampaignFlow(input, { skipSendCheck: edit?.listStatus === "sent" || edit?.listStatus === "active" });
  if ("error" in parsed) return { ok: false as const, error: parsed.error };
  if (edit && edit.listStatus !== "draft") parsed.brief.status = "sent";
  let saved: Awaited<ReturnType<typeof saveCampaignBrief>>;
  try {
    saved = await saveCampaignBrief(parsed.name, parsed.brief, edit);
    if (saved.notice === "exists") return { ok: false as const, error: "That campaign is already on the list." };
    if (saved.renamedFrom) await renameSubmissionCampaign(saved.renamedFrom, parsed.name);
  } catch (error) {
    if (error instanceof RoiStoreError) {
      return { ok: false as const, error: error.code === "status" || error.code === "draft" || error.code === "campaign" ? error.message : "Campaigns are unavailable right now." };
    }
    console.error("[affiliate] campaign flow failed", error instanceof Error ? error.message : "unknown");
    return { ok: false as const, error: "Campaigns are unavailable right now." };
  }
  const detail = saved.before && saved.after ? `${parsed.name}. ${campaignChangeDetail(saved.before, saved.after)}` : `${parsed.name} saved.`;
  await noteComplianceEvent({ actor: await complianceActor(), action: "campaign-revised", detail: detail.slice(0, 500) });
  if (saved.reviewCodes.length && affiliateEmailConfigured()) {
    try {
      const overview = await loadAffiliateOverview();
      await Promise.all(
        saved.reviewCodes.map(async (code) => {
          const affiliate = overview.affiliates.find((item) => item.code === code);
          if (affiliate?.email) await sendCampaignRevisedEmail(affiliate.email, parsed.name);
        }),
      );
    } catch (error) {
      console.error("[affiliate] campaign revision email failed", error instanceof Error ? error.message : "unknown");
    }
  }
  clearAffiliateMemo();
  revalidatePath(ROI_PATH);
  clearAffiliateMemo();
  revalidatePath(CAMPAIGNS_PATH);
  clearAffiliateMemo();
  revalidatePath("/admin/affiliates/posts");
  clearAffiliateMemo();
  revalidatePath("/affiliates/campaigns");
  clearAffiliateMemo();
  revalidatePath("/affiliates/posts");
  return { ok: true as const, status: parsed.brief.status, count: parsed.brief.assignedCodes.length };
}

export async function copyCampaignDraftAction(formData: FormData) {
  await requireAdmin();
  const name = String(formData.get("name") ?? "");
  try {
    const context = await campaignEditContext(name);
    if ("error" in context) redirect(`${CAMPAIGNS_PATH}?error=roi-draft`);
    if (context.listStatus !== "completed") redirect(`${CAMPAIGNS_PATH}?error=campaign-copy`);
    await copyCampaignAsDraft(context.record.name);
  } catch (error) {
    if (error instanceof RoiStoreError) redirect(`${CAMPAIGNS_PATH}?status=completed&error=roi-${error.code}`);
    console.error("[affiliate] campaign copy failed", error instanceof Error ? error.message : "unknown");
    redirect(`${CAMPAIGNS_PATH}?status=completed&error=roi-unavailable`);
  }
  clearAffiliateMemo();
  revalidatePath(CAMPAIGNS_PATH);
  redirect(`${CAMPAIGNS_PATH}?status=draft&notice=copied`);
}

export async function deleteCampaignDraftAction(formData: FormData) {
  await requireAdmin();
  try {
    await deleteCampaignDraft(formData.get("name"));
  } catch (error) {
    if (error instanceof RoiStoreError) redirect(`${CAMPAIGNS_PATH}?status=draft&error=roi-${error.code}`);
    console.error("[affiliate] campaign draft delete failed", error instanceof Error ? error.message : "unknown");
    redirect(`${CAMPAIGNS_PATH}?status=draft&error=roi-unavailable`);
  }
  clearAffiliateMemo();
  revalidatePath(ROI_PATH);
  clearAffiliateMemo();
  revalidatePath(CAMPAIGNS_PATH);
  clearAffiliateMemo();
  revalidatePath("/admin/affiliates/posts");
  clearAffiliateMemo();
  revalidatePath("/affiliates/campaigns");
  redirect(`${CAMPAIGNS_PATH}?status=draft&notice=deleted`);
}

async function costRecorder() {
  const actor = await adminSessionActor();
  if (actor && "id" in actor && actor.role !== "owner") {
    const admin = await readSubAdmin(actor.id).catch(() => null);
    if (admin?.email) return admin.email;
  }
  return adminAccountEmail() ?? "";
}

function costCampaign(formData: FormData) {
  return String(formData.get("campaign") ?? "").slice(0, 80);
}

function costFail(error: unknown, range: string, detail: string, label: string): never {
  const values: Record<string, string> = detail ? { campaign: detail } : {};
  if (error instanceof RoiStoreError) redirect(roiQuery(range, { ...values, error: `roi-${error.code}` }));
  console.error(`[affiliate] marketing cost ${label} failed`, error instanceof Error ? error.message : "unknown");
  redirect(roiQuery(range, { ...values, error: "roi-unavailable" }));
}

export async function saveMarketingCostAction(formData: FormData) {
  await requireAdmin();
  const range = roiRange(formData.get("range"));
  const detail = formData.get("back") === "detail" ? costCampaign(formData) : "";
  let saved = { campaign: "", costCents: 0 };
  try {
    saved = await saveMarketingCost({
      campaign: formData.get("campaign"),
      amount: formData.get("amount"),
      spentOn: formData.get("spentOn"),
      note: formData.get("note"),
      recordedBy: await costRecorder(),
    });
  } catch (error) {
    costFail(error, range, detail, "save");
  }
  clearAffiliateMemo();
  revalidatePath(ROI_PATH);
  const amount = String(saved.costCents);
  redirect(
    roiQuery(range, detail ? { campaign: saved.campaign, notice: "cost-added", amount } : { notice: "cost-added", amount, added: saved.campaign }),
  );
}

export async function updateMarketingCostAction(formData: FormData) {
  await requireAdmin();
  const range = roiRange(formData.get("range"));
  const detail = costCampaign(formData);
  let saved = { campaign: detail, costCents: 0 };
  try {
    saved = await updateMarketingCost(formData.get("id"), {
      amount: formData.get("amount"),
      spentOn: formData.get("spentOn"),
      note: formData.get("note"),
    });
  } catch (error) {
    costFail(error, range, detail, "update");
  }
  clearAffiliateMemo();
  revalidatePath(ROI_PATH);
  redirect(roiQuery(range, { campaign: saved.campaign || detail, notice: "cost-updated", amount: String(saved.costCents) }));
}

export async function deleteMarketingCostAction(formData: FormData) {
  await requireAdmin();
  const range = roiRange(formData.get("range"));
  const detail = costCampaign(formData);
  let removed = { campaign: detail };
  try {
    removed = await deleteMarketingCost(formData.get("id"));
  } catch (error) {
    costFail(error, range, detail, "delete");
  }
  clearAffiliateMemo();
  revalidatePath(ROI_PATH);
  redirect(roiQuery(range, { campaign: removed.campaign || detail, notice: "cost-removed" }));
}

const APPLY_PATH = "/admin/affiliates/add-an-affiliate";
const PENDING_APPLICATIONS_PATH = "/admin/affiliates/applications";

function applicationPath(formData: FormData) {
  return formData.get("next") === PENDING_APPLICATIONS_PATH ? PENDING_APPLICATIONS_PATH : APPLY_PATH;
}

function applicationFail(error: unknown, path = APPLY_PATH): never {
  if (error instanceof ApplicationError) {
    if (error.code === "email") fail("email", path);
    if (error.code === "invalid") fail("invalid", path);
    if (error.code === "missing" || error.code === "decided") fail("application", path);
    fail("unavailable", path);
  }
  if (error instanceof AffiliateStoreError) fail(error.code, path);
  console.error("[affiliate] application action failed", error instanceof Error ? error.message : "unknown");
  fail("unavailable", path);
}

async function confirmedPromoCode(code: string) {
  const row = promoByCode(await listPromoCodes(), code);
  if (!row || !promoAvailableForNewLink(row)) return null;
  return row.code;
}

export async function createApplicationLinkAction(formData: FormData) {
  await requireFullAdmin(APPLY_PATH);
  const input = {
    commissionMode: formData.get("commissionMode"),
    commissionPercent: formData.get("commissionPercent"),
    commissionFixed: formData.get("commissionFixed"),
  };
  const commission = applicationCommission(input);
  if (!commission) return { error: "Check the commission, then create the link again." };
  const requested = applicationLinkPromo(formData.get("promoChoice"), formData.get("promoCode"));
  if (requested == null) return { error: "Enter the Gen Health promo code, or choose Not yet." };
  let promoCode = "";
  if (requested) {
    try {
      const confirmed = await confirmedPromoCode(requested);
      if (!confirmed) return { error: "That promo code must be active in Gen Health and not already assigned." };
      promoCode = confirmed;
    } catch (error) {
      console.error("[affiliate] application promo check failed", error instanceof Error ? error.message : "unknown");
      return { error: "Gen Health could not confirm that promo code. The link was not created." };
    }
  }
  try {
    const token = await createApplicationLink({ ...input, promoCode });
    return {
      url: absoluteUrl(`/affiliates/apply?link=${encodeURIComponent(token)}`),
      token,
      commissionLabel: formatCommissionRate(commission),
    };
  } catch (error) {
    if (error instanceof ApplicationError && error.code === "invalid") {
      return { error: "Check the commission, then create the link again." };
    }
    console.error("[affiliate] application link failed", error instanceof Error ? error.message : "unknown");
    return { error: "The link could not be created." };
  }
}

export async function sendApplicationLinkAction(formData: FormData) {
  await requireFullAdmin(APPLY_PATH);
  const email = normalizeAffiliateEmail(formData.get("email"));
  if (!email) return { error: "Check the email address." };
  if (!affiliateEmailConfigured()) return { error: "Email is not set up. Copy the link instead." };
  const token = formData.get("link");
  try {
    const commission = await readApplicationLink(token);
    if (!commission || typeof token !== "string") return { error: "This link is no longer valid. Create it again." };
    await sendApplicationLinkEmail(email, absoluteUrl(`/affiliates/apply?link=${encodeURIComponent(token)}`), formatCommissionRate(commission));
    return { sent: true as const };
  } catch (error) {
    console.error("[affiliate] application link email failed", error instanceof Error ? error.message : "unknown");
    return { error: "The email could not be sent. Copy the link instead." };
  }
}

export async function approveAffiliateApplicationAction(formData: FormData) {
  const returnPath = applicationPath(formData);
  await requireFullAdmin(returnPath);
  if (!affiliateEmailConfigured()) fail("mail", returnPath);
  let claimed: Awaited<ReturnType<typeof claimAffiliateApplication>>;
  try {
    claimed = await claimAffiliateApplication(formData.get("email"));
  } catch (error) {
    applicationFail(error, returnPath);
  }
  if (claimed.promoCode) {
    let confirmed: string | null = null;
    try {
      confirmed = await confirmedPromoCode(claimed.promoCode);
    } catch (error) {
      console.error("[affiliate] application promo check failed", error instanceof Error ? error.message : "unknown");
    }
    if (!confirmed) {
      try {
        await releaseAffiliateApplication(claimed.email);
      } catch (releaseError) {
        console.error("[affiliate] application release failed", releaseError instanceof Error ? releaseError.message : "unknown");
      }
      fail("application-promo", returnPath);
    }
    claimed = { ...claimed, promoCode: confirmed };
  }
  let code = "";
  try {
    code = await createAffiliate({
      name: claimed.name,
      email: claimed.email,
      commissionMode: claimed.commissionMode,
      commissionPercent: claimed.commissionPercent,
      commissionFixed: (claimed.commissionFixedCents / 100).toFixed(2),
    });
  } catch (error) {
    if (error instanceof AffiliateStoreError && error.code === "email") {
      code = (await existingAffiliateCode(claimed.email)) ?? "";
    }
    if (!code) {
      try {
        await releaseAffiliateApplication(claimed.email);
      } catch (releaseError) {
        console.error("[affiliate] application release failed", releaseError instanceof Error ? releaseError.message : "unknown");
      }
      applicationFail(error, returnPath);
    }
  }
  try {
    await finishAffiliateApplication(claimed.email, code);
  } catch (error) {
    console.error("[affiliate] application finish failed", error instanceof Error ? error.message : "unknown");
  }
  await noteComplianceEvent({
    actor: await complianceActor(),
    action: "application-approved",
    code,
    detail: `Approved ${claimed.name} at ${formatCommissionRate(claimed)}.`,
  });
  const created = `/admin/affiliates/accounts?created=${encodeURIComponent(code)}`;
  if (claimed.promoCode) {
    let confirmed: string | null = null;
    try {
      confirmed = await confirmedPromoCode(claimed.promoCode);
    } catch (error) {
      console.error("[affiliate] application promo lock failed", error instanceof Error ? error.message : "unknown");
      redirect(`${created}&error=assign`);
    }
    if (!confirmed) redirect(`${created}&error=assign`);
    try {
      await assignPromoCode(confirmed, code);
    } catch (error) {
      console.error("[affiliate] application promo lock failed", error instanceof Error ? error.message : "unknown");
      redirect(`${created}&error=assign`);
    }
  }
  let issued: Awaited<ReturnType<typeof issueAffiliateInvitation>>;
  try {
    issued = await issueAffiliateInvitation(code);
  } catch (error) {
    console.error("[affiliate] invitation failed", error instanceof Error ? error.message : "unknown");
    redirect(`${created}&error=invite`);
  }
  if (issued.status !== "sent") {
    const reason = issued.status === "inactive" ? "inactive" : issued.status === "missing" ? "missing" : "unavailable";
    redirect(`${created}&error=${reason}`);
  }
  try {
    await sendAffiliateInvitationEmail(issued.email, issued.url);
  } catch (error) {
    console.error("[affiliate] invitation email failed", error instanceof Error ? error.message : "unknown");
    redirect(`${created}&error=invite`);
  }
  redirect(`${created}&invited=1`);
}

export async function declineAffiliateApplicationAction(formData: FormData) {
  const returnPath = applicationPath(formData);
  await requireFullAdmin(returnPath);
  try {
    await declineAffiliateApplication(formData.get("email"));
  } catch (error) {
    applicationFail(error, returnPath);
  }
  const email = normalizeAffiliateEmail(formData.get("email"));
  if (email) {
    await noteComplianceEvent({
      actor: await complianceActor(),
      action: "application-declined",
      detail: `Declined application for ${email}.`,
    });
  }
  redirect(`${applicationPath(formData)}?declined=1`);
}

const TEAM_PATH = "/admin/affiliates/team";
const ACTIVATE_TOKEN = /^[A-Za-z0-9_-]{20,200}$/;

function teamFail(error: string): never {
  fail(error, TEAM_PATH);
}

function activateFail(token: string, error: string): never {
  const params = new URLSearchParams({ error });
  if (ACTIVATE_TOKEN.test(token)) params.set("token", token);
  redirect(`/admin/affiliates/activate?${params.toString()}`);
}

export async function inviteSubAdminAction(formData: FormData) {
  await requireOwner();
  if (!affiliateEmailConfigured()) teamFail("mail");
  let issued: Awaited<ReturnType<typeof issueSubAdminInvitation>>;
  try {
    issued = await issueSubAdminInvitation(formData.get("email"), formData.get("role"));
  } catch (error) {
    console.error("[affiliate] sub-admin invite failed", error instanceof Error ? error.message : "unknown");
    teamFail("unavailable");
  }
  if (issued.status === "invalid") teamFail("team-email");
  if (issued.status === "owner") teamFail("team-owner");
  if (issued.status === "exists") teamFail("email");
  if (issued.status !== "sent") teamFail("unavailable");
  try {
    await sendAdminInvitationEmail(issued.email, issued.url);
  } catch (error) {
    console.error("[affiliate] sub-admin invite email failed", error instanceof Error ? error.message : "unknown");
    try {
      await deletePendingSubAdmin(issued.id);
    } catch (deleteError) {
      console.error("[affiliate] sub-admin invite rollback failed", deleteError instanceof Error ? deleteError.message : "unknown");
    }
    teamFail("team-invite");
  }
  redirect(`${TEAM_PATH}?sent=1`);
}

export async function resendSubAdminInvitationAction(formData: FormData) {
  await requireOwner();
  if (!affiliateEmailConfigured()) teamFail("mail");
  let issued: Awaited<ReturnType<typeof resendSubAdminInvitation>>;
  try {
    issued = await resendSubAdminInvitation(String(formData.get("id") ?? ""));
  } catch (error) {
    console.error("[affiliate] sub-admin resend failed", error instanceof Error ? error.message : "unknown");
    teamFail("unavailable");
  }
  if (issued.status === "missing") teamFail("team-missing");
  if (issued.status === "inactive") teamFail("team-inactive");
  if (issued.status === "activated") teamFail("team-activated");
  if (issued.status !== "sent") teamFail("unavailable");
  try {
    await sendAdminInvitationEmail(issued.email, issued.url);
  } catch (error) {
    console.error("[affiliate] sub-admin resend email failed", error instanceof Error ? error.message : "unknown");
    teamFail("team-invite");
  }
  redirect(`${TEAM_PATH}?resent=1`);
}

export async function setSubAdminActiveAction(formData: FormData) {
  await requireOwner();
  const id = String(formData.get("id") ?? "");
  const active = String(formData.get("active") ?? "") === "true";
  if (!active && (await actingOnSelf(id))) teamFail("team-self");
  let existing: Awaited<ReturnType<typeof readSubAdmin>> = null;
  try {
    existing = await readSubAdmin(id);
  } catch (error) {
    console.error("[affiliate] sub-admin status failed", error instanceof Error ? error.message : "unknown");
    teamFail("unavailable");
  }
  if (!existing) teamFail("team-missing");
  let result: Awaited<ReturnType<typeof setSubAdminActive>>;
  try {
    result = await setSubAdminActive(id, active);
  } catch (error) {
    console.error("[affiliate] sub-admin status failed", error instanceof Error ? error.message : "unknown");
    teamFail("unavailable");
  }
  if (result.status === "missing") teamFail("team-missing");
  if (result.status !== "ok") teamFail("unavailable");
  if (!active) {
    try {
      await revokeDashboardSessionsForSubject(id);
    } catch (error) {
      console.error("[affiliate] admin session revoke failed", error instanceof Error ? error.message : "unknown");
    }
  }
  redirect(`${TEAM_PATH}?updated=1`);
}

export async function removeSubAdminAction(formData: FormData) {
  await requireOwner();
  const id = String(formData.get("id") ?? "");
  if (await actingOnSelf(id)) teamFail("team-self");
  let existing: Awaited<ReturnType<typeof readSubAdmin>> = null;
  try {
    existing = await readSubAdmin(id);
  } catch (error) {
    console.error("[affiliate] sub-admin remove failed", error instanceof Error ? error.message : "unknown");
    teamFail("unavailable");
  }
  if (!existing) teamFail("team-missing");
  let result: Awaited<ReturnType<typeof removeSubAdmin>>;
  try {
    result = await removeSubAdmin(id);
  } catch (error) {
    console.error("[affiliate] sub-admin remove failed", error instanceof Error ? error.message : "unknown");
    teamFail("unavailable");
  }
  if (result.status === "missing") teamFail("team-missing");
  if (result.status !== "ok") teamFail("unavailable");
  try {
    await revokeDashboardSessionsForSubject(id);
  } catch (error) {
    console.error("[affiliate] admin session revoke failed", error instanceof Error ? error.message : "unknown");
  }
  redirect(`${TEAM_PATH}?removed=1`);
}

export async function revokeDashboardSessionAction(formData: FormData) {
  await requireOwner();
  const id = String(formData.get("id") ?? "");
  const current = await currentAdminSessionId();
  try {
    const result = await revokeDashboardSession(id);
    if (result === "missing") teamFail("team-session");
    if (result !== "ok") teamFail("unavailable");
  } catch (error) {
    console.error("[affiliate] session revoke failed", error instanceof Error ? error.message : "unknown");
    teamFail("unavailable");
  }
  if (current === id) {
    await clearAdminSession();
    redirect("/admin/affiliates");
  }
  redirect(`${TEAM_PATH}?signedout=1`);
}

export async function activateSubAdminAccount(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  if (!adminLoginConfigured() || !affiliateFirebaseConfigured()) activateFail(token, "unavailable");
  let result: Awaited<ReturnType<typeof acceptSubAdminInvitation>>;
  try {
    result = await acceptSubAdminInvitation(token, formData.get("name"), formData.get("email"), String(formData.get("password") ?? ""));
  } catch (error) {
    console.error("[affiliate] sub-admin activation failed", error instanceof Error ? error.message : "unknown");
    activateFail(token, "unavailable");
  }
  if (result.status === "invalid") activateFail(token, "team-invalid");
  if (result.status === "owner") activateFail(token, "team-owner");
  if (result.status === "exists") activateFail(token, "email");
  if (result.status !== "ok") activateFail(token, result.status);
  if (!(await setStoredAdminSession(result.id, result.role))) activateFail(token, "signin");
  redirect("/admin/affiliates/overview");
}
