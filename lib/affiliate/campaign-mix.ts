import { AGREEMENT_PLATFORMS, AGREEMENT_POST_TYPES, type AgreementPlatform } from "./agreement-partnership";
import { campaignMixLine, type CampaignPostMixItem } from "./campaign-record";
import { agreementKindFormat } from "./post-agreement";
import type { PostFormat } from "./post-format";

export type CampaignContentKind = {
  platform: string;
  type: string;
  format: PostFormat;
};

type MixRecord = {
  postsRequired?: number;
  platforms: string[];
  contentTypes: string[];
  postMix?: readonly CampaignPostMixItem[];
};

const LEGACY_PLATFORMS = ["Instagram", "TikTok", "YouTube", "Facebook", "Snapchat"];

function orderedLegacyKinds<T extends { platform: string; type: string }>(kinds: readonly T[]) {
  return [...kinds].sort((left, right) => {
    const platforms = LEGACY_PLATFORMS.indexOf(left.platform) - LEGACY_PLATFORMS.indexOf(right.platform);
    if (platforms !== 0) return platforms;
    return left.type.localeCompare(right.type);
  });
}

function legacyContentKinds(record: MixRecord): CampaignContentKind[] {
  const kinds: CampaignContentKind[] = [];
  const add = (platform: string, type: string, format: PostFormat) => {
    if (!kinds.some((item) => item.platform === platform && item.type === type)) kinds.push({ platform, type, format });
  };
  const types = record.contentTypes;
  const platforms = record.platforms;
  if (types.includes("Reel")) {
    if (platforms.includes("Facebook")) add("Facebook", "Reel", "facebook_reel");
    if (platforms.includes("Instagram") || platforms.length === 0 || !platforms.includes("Facebook")) add("Instagram", "Reel", "instagram_reel");
  }
  if (types.includes("Video")) {
    if (platforms.includes("TikTok") || platforms.length === 0) add("TikTok", "Video", "tiktok");
    if (platforms.includes("Instagram") || platforms.length === 0) add("Instagram", "Video", "instagram_reel");
    if (platforms.includes("Facebook")) add("Facebook", "Video", "facebook_video");
    if (platforms.includes("YouTube")) add("YouTube", "Video", "youtube_video");
  }
  if (types.includes("Short") && (platforms.includes("YouTube") || platforms.length === 0)) add("YouTube", "Short", "youtube_short");
  if (types.includes("Post") && (platforms.includes("Facebook") || platforms.length === 0)) add("Facebook", "Post", "facebook_post");
  if (types.includes("Image post")) {
    if (platforms.includes("Instagram") || platforms.length === 0 || !platforms.includes("Facebook")) add("Instagram", "Image post", "instagram_post");
    if (platforms.includes("Facebook")) add("Facebook", "Image post", "facebook_post");
  }
  if (types.includes("Carousel")) add("Instagram", "Carousel", "instagram_post");
  if (types.includes("Spotlight") && platforms.includes("Snapchat")) add("Snapchat", "Spotlight", "snapchat_spotlight");
  if (types.includes("Story")) {
    if (platforms.includes("Snapchat") && !platforms.includes("Instagram") && !platforms.includes("Facebook")) add("Snapchat", "Story", "snapchat_story");
    else {
      const facebook = platforms.includes("Facebook") && !platforms.includes("Instagram");
      add(facebook ? "Facebook" : "Instagram", "Story", facebook ? "facebook_story" : "instagram_story");
    }
  }
  if (kinds.length === 0) {
    const format = legacyUploadFormats(record)[0] ?? "instagram_reel";
    add(platforms[0] || "Instagram", types[0] || "Reel", format);
  }
  return kinds;
}

function legacyUploadFormats(record: MixRecord): PostFormat[] {
  const formats: PostFormat[] = [];
  const add = (format: PostFormat) => {
    if (!formats.includes(format)) formats.push(format);
  };
  const types = record.contentTypes;
  const platforms = record.platforms;
  if (types.includes("Reel")) {
    if (platforms.includes("Facebook")) add("facebook_reel");
    if (platforms.includes("Instagram") || platforms.length === 0 || !platforms.includes("Facebook")) add("instagram_reel");
  }
  if (types.includes("Video")) {
    if (platforms.includes("TikTok") || platforms.length === 0) add("tiktok");
    if (platforms.includes("Instagram") || platforms.length === 0) add("instagram_reel");
    if (platforms.includes("Facebook")) add("facebook_video");
    if (platforms.includes("YouTube")) add("youtube_video");
  }
  if (types.includes("Short") && (platforms.includes("YouTube") || platforms.length === 0)) add("youtube_short");
  if (types.includes("Post") && (platforms.includes("Facebook") || platforms.length === 0)) add("facebook_post");
  if (types.includes("Image post") || types.includes("Carousel")) add("instagram_post");
  if (types.includes("Spotlight") && platforms.includes("Snapchat")) add("snapchat_spotlight");
  if (types.includes("Story")) {
    if (platforms.includes("Snapchat") && !platforms.includes("Instagram") && !platforms.includes("Facebook")) add("snapchat_story");
    else add(platforms.includes("Facebook") && !platforms.includes("Instagram") ? "facebook_story" : "instagram_story");
  }
  if (formats.length === 0) {
    if (platforms.length === 1 && platforms[0] === "TikTok") add("tiktok");
    else if (platforms.length === 1 && platforms[0] === "Facebook") add("facebook_post");
    else if (platforms.length === 1 && platforms[0] === "YouTube") add("youtube_video");
    else if (platforms.length === 1 && platforms[0] === "Snapchat") add("snapchat_spotlight");
    else add("instagram_reel");
  }
  return formats;
}

function legacySlotPlan(record: MixRecord): CampaignContentKind[] {
  const kinds = orderedLegacyKinds(legacyContentKinds(record));
  const count = record.postsRequired && record.postsRequired > 0 ? record.postsRequired : 1;
  if (kinds.length === 0) return [];
  if (kinds.length === 1) return Array.from({ length: count }, () => kinds[0]);
  return Array.from({ length: count }, (_, index) => kinds[index % kinds.length]);
}

function kindFor(platform: string, type: string): CampaignContentKind | null {
  const format = agreementKindFormat(platform, type);
  if (!format) return null;
  return { platform, type, format };
}

export function orderedCampaignMix(mix: readonly CampaignPostMixItem[]) {
  const items = mix.filter((item) => item.count > 0 && AGREEMENT_PLATFORMS.includes(item.platform as AgreementPlatform) && AGREEMENT_POST_TYPES[item.platform as AgreementPlatform]?.includes(item.type));
  return [...items].sort((left, right) => {
    const platforms = AGREEMENT_PLATFORMS.indexOf(left.platform as AgreementPlatform) - AGREEMENT_PLATFORMS.indexOf(right.platform as AgreementPlatform);
    if (platforms !== 0) return platforms;
    const types = AGREEMENT_POST_TYPES[left.platform as AgreementPlatform];
    return types.indexOf(left.type) - types.indexOf(right.type);
  });
}

export function equivalentCampaignMix(record: MixRecord): CampaignPostMixItem[] {
  const explicit = orderedCampaignMix(record.postMix ?? []);
  if (explicit.length) return explicit;
  const groups: CampaignPostMixItem[] = [];
  for (const slot of legacySlotPlan(record)) {
    const found = groups.find((item) => item.platform === slot.platform && item.type === slot.type);
    if (found) found.count += 1;
    else groups.push({ platform: slot.platform, type: slot.type, count: 1 });
  }
  return groups;
}

export function campaignContentKinds(record: MixRecord): CampaignContentKind[] {
  const mix = orderedCampaignMix(record.postMix ?? []);
  if (mix.length) return mix.flatMap((item) => { const kind = kindFor(item.platform, item.type); return kind ? [kind] : []; });
  return legacyContentKinds(record);
}

export function campaignSlotPlan(record: MixRecord): CampaignContentKind[] {
  const mix = orderedCampaignMix(record.postMix ?? []);
  if (mix.length) {
    const slots: CampaignContentKind[] = [];
    for (const item of mix) {
      const kind = kindFor(item.platform, item.type);
      if (!kind) continue;
      for (let index = 0; index < item.count; index += 1) slots.push(kind);
    }
    return slots;
  }
  return legacySlotPlan(record);
}

export function campaignUploadFormats(record: MixRecord): PostFormat[] {
  const mix = orderedCampaignMix(record.postMix ?? []);
  if (mix.length) {
    const formats: PostFormat[] = [];
    for (const item of mix) {
      const kind = kindFor(item.platform, item.type);
      if (kind && !formats.includes(kind.format)) formats.push(kind.format);
    }
    return formats.length ? formats : legacyUploadFormats(record);
  }
  return legacyUploadFormats(record);
}

export function campaignRequirementLine(record: MixRecord) {
  return campaignMixLine(equivalentCampaignMix(record));
}
