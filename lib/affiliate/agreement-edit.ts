export type AgreementEditStatus = "draft" | "waiting" | "signed" | "closed";

export type AgreementEditTerms = {
  title: string | null;
  effectiveOn: string | null;
  expiresOn: string | null;
  monthlyCents: number | null;
  campaignPayCents: number | null;
  platforms: string[];
  posts: { platform: string; type: string; count: number }[];
  guidelines: string | null;
};

export type AgreementLockField = "dates" | "platforms" | "posts" | "campaignPay" | "guidelines" | "pdf";

const LOCKED: Record<AgreementLockField, string> = {
  dates: "Locked. This agreement is active, so the dates stay put. Draft a new version to change them.",
  platforms: "Locked. This agreement is active, so the platforms stay put. Draft a new version to change them.",
  posts: "Locked. This agreement is active, so the post counts stay put. Draft a new version to change them.",
  campaignPay: "Locked. This agreement is active, so the campaign price stays put. Draft a new version to change it.",
  guidelines: "Locked. This agreement is active, so the guidelines stay put. Draft a new version to change them.",
  pdf: "Locked. This agreement is active, so the PDF stays put. Draft a new version to change it.",
};

export function agreementLockReason(status: AgreementEditStatus, field: AgreementLockField) {
  return status === "signed" ? LOCKED[field] : "";
}

function samePosts(left: AgreementEditTerms["posts"], right: AgreementEditTerms["posts"]) {
  const key = (post: AgreementEditTerms["posts"][number]) => `${post.platform}::${post.type}::${post.count}`;
  const a = left.map(key).sort();
  const b = right.map(key).sort();
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

function samePlatforms(left: string[], right: string[]) {
  const a = [...left].sort();
  const b = [...right].sort();
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

export function agreementContractChanged(previous: AgreementEditTerms, next: AgreementEditTerms, pdfChanged: boolean) {
  if (pdfChanged) return true;
  if (previous.effectiveOn !== next.effectiveOn || previous.expiresOn !== next.expiresOn) return true;
  if ((previous.monthlyCents ?? 0) !== (next.monthlyCents ?? 0)) return true;
  if ((previous.campaignPayCents ?? 0) !== (next.campaignPayCents ?? 0)) return true;
  if (!samePlatforms(previous.platforms, next.platforms) || !samePosts(previous.posts, next.posts)) return true;
  return (previous.guidelines ?? "") !== (next.guidelines ?? "");
}

function money(cents: number) {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function agreementChangeDetail(previous: AgreementEditTerms, next: AgreementEditTerms) {
  const lines: string[] = [];
  const add = (label: string, from: string, to: string) => {
    if (from !== to) lines.push(`${label}: ${from || "—"} → ${to || "—"}`);
  };
  const posts = (rows: AgreementEditTerms["posts"]) => rows.map((post) => `${post.count} ${post.platform} ${post.type}`).sort().join(", ");
  add("Name", previous.title ?? "", next.title ?? "");
  add("Starts", previous.effectiveOn ?? "", next.effectiveOn ?? "");
  add("Ends", previous.expiresOn ?? "", next.expiresOn ?? "");
  add("Monthly", money(previous.monthlyCents ?? 0), money(next.monthlyCents ?? 0));
  add("Campaign price", money(previous.campaignPayCents ?? 0), money(next.campaignPayCents ?? 0));
  add("Platforms", [...previous.platforms].sort().join(", "), [...next.platforms].sort().join(", "));
  add("Posts", posts(previous.posts), posts(next.posts));
  add("Guidelines", previous.guidelines ?? "", next.guidelines ?? "");
  return (lines.join("; ") || "Saved with no field changes.").slice(0, 500);
}

export function signedAgreementChange(previous: AgreementEditTerms, next: AgreementEditTerms, pdfChanged: boolean): "" | "amend" {
  const monthly = (next.monthlyCents ?? 0) < (previous.monthlyCents ?? 0);
  const other =
    pdfChanged ||
    previous.effectiveOn !== next.effectiveOn ||
    previous.expiresOn !== next.expiresOn ||
    (previous.campaignPayCents ?? 0) !== (next.campaignPayCents ?? 0) ||
    !samePlatforms(previous.platforms, next.platforms) ||
    !samePosts(previous.posts, next.posts) ||
    (previous.guidelines ?? "") !== (next.guidelines ?? "");
  if (monthly || other) return "amend";
  return "";
}
