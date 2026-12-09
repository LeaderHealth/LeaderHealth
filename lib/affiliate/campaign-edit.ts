import { campaignMixLine, type CampaignPostMixItem } from "./campaign-record";

export type CampaignEditStatus = "draft" | "sent" | "active" | "completed";

export type CampaignTerms = {
  name: string;
  description: string;
  goals: string;
  startsOn: string;
  endsOn: string;
  platforms: string[];
  contentTypes: string[];
  postsRequired: number;
  postMix: CampaignPostMixItem[];
  guidelines: string;
  disclosure: string;
  linkInstructions: string;
  baseAmountCents: number;
  performancePay: boolean;
  assignedCodes: string[];
  payByCode: Record<string, number>;
};

export type CampaignLockField =
  | "startsOn"
  | "platforms"
  | "contentTypes"
  | "posts"
  | "guidelines"
  | "disclosure"
  | "linkInstructions"
  | "performancePay"
  | "invites";

const LOCKED: Record<CampaignLockField, string> = {
  startsOn: "Locked. This campaign is running, so the start date stays put.",
  platforms: "Locked. This campaign is running, so the platforms stay put.",
  contentTypes: "Locked. This campaign is running, so the content type stays put.",
  posts: "Locked. This campaign is running, so the posts required stay put.",
  guidelines: "Locked. This campaign is running, so the guidelines stay put.",
  disclosure: "Locked. This campaign is running, so the disclosure stays put.",
  linkInstructions: "Locked. This campaign is running, so the tracking link instructions stay put.",
  performancePay: "Locked. This campaign is running, so performance pay stays as it was saved.",
  invites: "Locked. This campaign is running, so invited affiliates stay invited.",
};

export function campaignLockReason(status: CampaignEditStatus, field: CampaignLockField) {
  return status === "active" ? LOCKED[field] : "";
}

function sameList(left: readonly string[], right: readonly string[]) {
  if (left.length !== right.length) return false;
  const sorted = [...left].sort();
  return [...right].sort().every((item, index) => item === sorted[index]);
}

function pay(terms: CampaignTerms, code: string) {
  return terms.payByCode[code] ?? terms.baseAmountCents;
}

function mixKey(mix: readonly CampaignPostMixItem[]) {
  return mix.map((item) => `${item.platform}::${item.type}::${item.count}`).join("|");
}

export function campaignSubstantiveChange(previous: CampaignTerms, next: CampaignTerms) {
  if (previous.startsOn !== next.startsOn || previous.endsOn !== next.endsOn) return true;
  if (!sameList(previous.platforms, next.platforms) || !sameList(previous.contentTypes, next.contentTypes)) return true;
  if (previous.postsRequired !== next.postsRequired || mixKey(previous.postMix) !== mixKey(next.postMix) || previous.guidelines !== next.guidelines) return true;
  if (previous.disclosure !== next.disclosure || previous.linkInstructions !== next.linkInstructions) return true;
  if (previous.baseAmountCents !== next.baseAmountCents || previous.performancePay !== next.performancePay) return true;
  if (!sameList(previous.assignedCodes, next.assignedCodes)) return true;
  return previous.assignedCodes.some((code) => pay(previous, code) !== pay(next, code)) || next.assignedCodes.some((code) => pay(previous, code) !== pay(next, code));
}

function money(cents: number) {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function campaignChangeDetail(previous: CampaignTerms, next: CampaignTerms) {
  const lines: string[] = [];
  const add = (label: string, from: string, to: string) => {
    if (from !== to) lines.push(`${label}: ${from || "—"} → ${to || "—"}`);
  };
  add("Name", previous.name, next.name);
  add("Description", previous.description, next.description);
  add("Marketing goal", previous.goals, next.goals);
  add("Start", previous.startsOn, next.startsOn);
  add("End", previous.endsOn, next.endsOn);
  add("Platforms", previous.platforms.join(", "), next.platforms.join(", "));
  add("Content", previous.contentTypes.join(", "), next.contentTypes.join(", "));
  add("Posts", previous.postMix.length ? campaignMixLine(previous.postMix) : String(previous.postsRequired), next.postMix.length ? campaignMixLine(next.postMix) : String(next.postsRequired));
  add("Guidelines", previous.guidelines, next.guidelines);
  add("Disclosure", previous.disclosure, next.disclosure);
  add("Tracking link", previous.linkInstructions, next.linkInstructions);
  add("Amount", money(previous.baseAmountCents), money(next.baseAmountCents));
  add("Performance pay", previous.performancePay ? "on" : "off", next.performancePay ? "on" : "off");
  const codes = [...new Set([...previous.assignedCodes, ...next.assignedCodes])];
  for (const code of codes) {
    const from = previous.assignedCodes.includes(code) ? money(pay(previous, code)) : "not invited";
    const to = next.assignedCodes.includes(code) ? money(pay(next, code)) : "not invited";
    add(code, from, to);
  }
  return (lines.join("; ") || "Saved with no field changes.").slice(0, 500);
}

export function campaignEditError(status: CampaignEditStatus, previous: CampaignTerms, next: CampaignTerms, finishedCodes: readonly string[]) {
  if (status === "completed") return "This campaign is finished, so its fields stay as they are.";
  if (status !== "active") return "";
  if (previous.startsOn !== next.startsOn) return LOCKED.startsOn;
  if (!sameList(previous.platforms, next.platforms)) return LOCKED.platforms;
  if (!sameList(previous.contentTypes, next.contentTypes)) return LOCKED.contentTypes;
  if (previous.postsRequired !== next.postsRequired || mixKey(previous.postMix) !== mixKey(next.postMix)) return LOCKED.posts;
  if (previous.guidelines !== next.guidelines) return LOCKED.guidelines;
  if (previous.disclosure !== next.disclosure) return LOCKED.disclosure;
  if (previous.linkInstructions !== next.linkInstructions) return LOCKED.linkInstructions;
  if (previous.performancePay !== next.performancePay) return LOCKED.performancePay;
  if (!sameList(previous.assignedCodes, next.assignedCodes)) return LOCKED.invites;
  if (next.endsOn < previous.endsOn) return "The end date can only move later.";
  if (next.baseAmountCents < previous.baseAmountCents) return "The campaign amount can go up, not down.";
  for (const code of previous.assignedCodes) {
    const before = pay(previous, code);
    const after = pay(next, code);
    if (finishedCodes.includes(code) && after !== before) return "That affiliate already has every required post verified, so the price stays put.";
    if (after < before) return "An affiliate’s price can go up, not down.";
  }
  return "";
}
