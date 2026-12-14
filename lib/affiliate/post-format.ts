import { youtubeVideoId } from "./compliance-rules";
import { IMAGE_BYTES, VIDEO_BYTES, postUploadKind } from "./post-files";

export const POST_FORMATS = ["tiktok", "instagram_post", "instagram_reel", "instagram_story", "facebook_post", "facebook_reel", "facebook_video", "facebook_story", "youtube_short", "youtube_video", "youtube_post", "snapchat_spotlight", "snapchat_story"] as const;
export type PostFormat = (typeof POST_FORMATS)[number];

export function postFormat(value: unknown): PostFormat | null {
  return POST_FORMATS.find((format) => format === value) ?? null;
}

const INSTAGRAM_CODE = /^[A-Za-z0-9_-]{5,40}$/;

function instagramKind(part: string | undefined): "p" | "reel" | "tv" | null {
  if (part === "p" || part === "tv") return part;
  if (part === "reel" || part === "reels") return "reel";
  return null;
}

export function instagramPostUrl(value: unknown) {
  const url = webUrl(value);
  if (!url || instagramHost(url.hostname) !== "instagram.com") return null;
  const parts = url.pathname.split("/").filter(Boolean);
  const rooted = instagramKind(parts[0]);
  const nested = instagramKind(parts[1]);
  const shared = parts[0] === "share" ? instagramKind(parts[1]) : null;
  const kind = shared ?? rooted ?? nested;
  const shortcode = shared || nested ? parts[2] : parts[1];
  if (!kind || !shortcode || !INSTAGRAM_CODE.test(shortcode)) return null;
  return `https://www.instagram.com/${kind}/${shortcode}/`;
}

export const FACEBOOK_PAGE_ID = "61565482605064";
export const FACEBOOK_PAGE_URL = "https://www.facebook.com/profile.php?id=61565482605064";

export function facebookFormat(format: string | null | undefined) {
  return format === "facebook_post" || format === "facebook_reel" || format === "facebook_video" || format === "facebook_story";
}

export function captionHasFacebookPage(caption: string, tagIds: readonly string[] = []) {
  if (tagIds.some((id) => id === FACEBOOK_PAGE_ID)) return true;
  return caption.includes(FACEBOOK_PAGE_ID);
}

export function captionHasFacebookPageName(caption: string) {
  const withoutSponsorship = caption.replace(/paid partnership with leader health/ig, " ");
  return /\bleader health\b/i.test(withoutSponsorship);
}

export function captionHasFacebookChoice(caption: string, tagIds: readonly string[] = []) {
  return captionHasFacebookPage(caption, tagIds) || captionHasFacebookPageName(caption);
}

export function captionHasAd(caption: string) {
  return /(?:^|[^\w#])#ad(?:$|[^\w])/i.test(caption);
}

export function storyFormat(format: PostFormat | null) {
  return format === "instagram_story" || format === "facebook_story" || format === "snapchat_story";
}

export function singleMediaFormat(format: PostFormat | null) {
  return format === "facebook_post" || format === "youtube_post" || storyFormat(format);
}

function webUrl(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value.trim());
    if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) return null;
    url.protocol = "https:";
    url.hash = "";
    return url;
  } catch {
    return null;
  }
}

function instagramHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/^www\./, "");
  return host === "instagr.am" || host === "instagram.com" || host.endsWith(".instagram.com") ? "instagram.com" : host;
}

function facebookHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/^www\./, "");
  if (host === "l.facebook.com" || host === "lm.facebook.com" || host === "fb.watch" || host === "fb.me") return host;
  if (host === "fb.com" || host === "facebook.com" || host.endsWith(".facebook.com")) return "facebook.com";
  return host;
}

function tiktokHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/^www\./, "");
  if (host === "vm.tiktok.com" || host === "vt.tiktok.com") return host;
  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) return "tiktok.com";
  return host;
}

export function instagramStoryUrl(value: unknown) {
  const url = webUrl(value);
  if (!url || instagramHost(url.hostname) !== "instagram.com") return null;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] === "s" && /^[A-Za-z0-9_-]{8,200}$/.test(parts[1] ?? "")) return `https://www.instagram.com/s/${parts[1]}/`;
  if (parts[0] !== "stories" || !/^[A-Za-z0-9._]{1,30}$/.test(parts[1] ?? "") || !/^[0-9]{5,30}$/.test(parts[2] ?? "")) return null;
  return `https://www.instagram.com/stories/${parts[1]}/${parts[2]}/`;
}

export function facebookStoryUrl(value: unknown) {
  const url = webUrl(value);
  if (!url || facebookHost(url.hostname) !== "facebook.com") return null;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] === "stories" && /^[A-Za-z0-9._-]{3,40}$/.test(parts[1] ?? "")) {
    const rest = parts.slice(1, 3).filter((part) => /^[A-Za-z0-9._=-]{1,120}$/.test(part));
    return `https://www.facebook.com/stories/${rest.join("/")}/`;
  }
  if (parts[0] === "story.php" && /^[0-9]{5,30}$/.test(url.searchParams.get("story_fbid") ?? "")) {
    const id = url.searchParams.get("id");
    return `https://www.facebook.com/story.php?story_fbid=${url.searchParams.get("story_fbid")}${id && /^[0-9]{3,30}$/.test(id) ? `&id=${id}` : ""}`;
  }
  return null;
}

export function tiktokPostUrl(value: unknown) {
  const url = webUrl(value);
  if (!url) return null;
  const host = tiktokHost(url.hostname);
  const parts = url.pathname.split("/").filter(Boolean);
  if (host === "vm.tiktok.com" || host === "vt.tiktok.com") {
    const code = parts[0];
    if (parts.length !== 1 || !code || !/^[A-Za-z0-9]{4,24}$/.test(code)) return null;
    return `https://${host}/${code}/`;
  }
  if (host !== "tiktok.com") return null;
  if (parts[0] === "t" && parts.length === 2 && /^[A-Za-z0-9]{4,24}$/.test(parts[1] ?? "")) {
    return `https://www.tiktok.com/t/${parts[1]}/`;
  }
  const handle = parts[0] ?? "";
  const kind = parts[1] === "photo" ? "photo" : parts[1] === "video" ? "video" : "";
  if (!/^@[A-Za-z0-9._]{2,24}$/.test(handle) || !kind || parts.length < 3) return null;
  if (!/^[0-9]{8,30}$/.test(parts[2] ?? "")) return null;
  return `https://www.tiktok.com/${handle}/${kind}/${parts[2]}/`;
}

const FACEBOOK_TOKEN = /^[A-Za-z0-9._-]{3,128}$/;
const FACEBOOK_PFBID = /^pfbid[A-Za-z0-9]{10,120}$/;
const FACEBOOK_NUMERIC = /^[0-9]{5,24}$/;

function facebookStoryLink(path: "story.php" | "permalink.php", url: URL) {
  const story = url.searchParams.get("story_fbid") ?? "";
  const id = url.searchParams.get("id") ?? "";
  if (!FACEBOOK_PFBID.test(story) && !/^[0-9]{5,30}$/.test(story)) return null;
  const page = FACEBOOK_NUMERIC.test(id) ? `&id=${id}` : "";
  if (path === "story.php" && !page) return null;
  return `https://www.facebook.com/${path}?story_fbid=${story}${page}`;
}

function facebookPhotoLink(url: URL, parts: string[]) {
  const query = url.searchParams.get("fbid") ?? "";
  if ((parts[0] === "photo.php" || parts[0] === "photo") && FACEBOOK_TOKEN.test(query)) return `https://www.facebook.com/photo/?fbid=${query}`;
  if (parts[1] !== "photos") return null;
  const id = [...parts].reverse().find((part) => FACEBOOK_NUMERIC.test(part) || FACEBOOK_PFBID.test(part));
  return id ? `https://www.facebook.com/photo/?fbid=${id}` : null;
}

export function facebookPostUrl(value: unknown, unwrapping = false): string | null {
  const url = webUrl(value);
  if (!url) return null;
  const host = facebookHost(url.hostname);
  const parts = url.pathname.split("/").filter(Boolean);
  if (!unwrapping && (host === "l.facebook.com" || host === "lm.facebook.com") && parts[0] === "l.php") {
    return facebookPostUrl(url.searchParams.get("u") ?? "", true);
  }
  if (host === "fb.watch" || host === "fb.me") {
    const code = parts[0] ?? "";
    if (parts.length !== 1 || !/^[A-Za-z0-9_-]{4,40}$/.test(code)) return null;
    return `https://${host}/${code}/`;
  }
  if (host !== "facebook.com") return null;
  const reelId = parts[0] === "reel" || parts[0] === "reels" ? parts[1] : parts[1] === "reel" || parts[1] === "reels" ? parts[2] : "";
  if (reelId && FACEBOOK_TOKEN.test(reelId)) return `https://www.facebook.com/reel/${reelId}/`;
  if (parts[0] === "watch" || parts[0] === "video.php") {
    const id = url.searchParams.get("v") ?? "";
    if (!FACEBOOK_NUMERIC.test(id)) return null;
    return `https://www.facebook.com/watch/?v=${id}`;
  }
  if (parts[0] === "share" && (parts[1] === "p" || parts[1] === "v" || parts[1] === "r") && parts[2] && /^[A-Za-z0-9_-]{4,64}$/.test(parts[2])) {
    return `https://www.facebook.com/share/${parts[1]}/${parts[2]}/`;
  }
  if (parts[0] === "story.php" || parts[0] === "permalink.php") return facebookStoryLink(parts[0], url);
  if (parts[0] === "groups" && parts.length >= 4 && (parts[2] === "posts" || parts[2] === "permalink" || parts[2] === "videos") && FACEBOOK_TOKEN.test(parts[3] ?? "")) {
    return `https://www.facebook.com/groups/${parts[1]}/${parts[2]}/${parts[3]}/`;
  }
  if (parts.length >= 4 && parts[1] === "videos" && /^vb\.[0-9]+$/.test(parts[2] ?? "") && FACEBOOK_NUMERIC.test(parts[3] ?? "")) {
    return `https://www.facebook.com/${parts[0]}/videos/${parts[3]}/`;
  }
  const photo = facebookPhotoLink(url, parts);
  if (photo) return photo;
  if (parts.length >= 3 && (parts[1] === "posts" || parts[1] === "videos") && FACEBOOK_TOKEN.test(parts[2] ?? "")) {
    return `https://www.facebook.com/${parts[0]}/${parts[1]}/${parts[2]}/`;
  }
  return null;
}

const YOUTUBE_COMMUNITY_ID = /^Ug[A-Za-z0-9_-]{8,120}$/;

export function youtubeCommunityUrl(value: unknown) {
  const url = webUrl(value);
  if (!url) return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (host !== "youtube.com" && host !== "m.youtube.com") return null;
  const parts = url.pathname.split("/").filter(Boolean);
  const id = parts[0] === "post" ? parts[1] ?? "" : parts.at(-1) === "community" ? url.searchParams.get("lb") ?? "" : "";
  if (!YOUTUBE_COMMUNITY_ID.test(id)) return null;
  return `https://www.youtube.com/post/${id}`;
}

export function youtubeLinkFor(format: "youtube_short" | "youtube_video", value: unknown) {
  const url = webUrl(value);
  if (!url) return null;
  const id = youtubeVideoId(url.toString());
  if (!id) return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  const embedded = parts[0] === "attribution_link" ? url.searchParams.get("u") ?? "" : "";
  const isShort = host !== "youtu.be" && (parts[0] === "shorts" || embedded.includes("/shorts/"));
  if (format === "youtube_short") return isShort ? `https://www.youtube.com/shorts/${id}` : null;
  if (isShort) return null;
  if (host === "youtu.be") return `https://youtu.be/${id}`;
  return `https://www.youtube.com/watch?v=${id}`;
}

const SNAPCHAT_ID = /^[A-Za-z0-9_-]{8,200}$/;
const SNAPCHAT_HANDLE = /^[A-Za-z][A-Za-z0-9._-]{1,30}$/;
const SNAPCHAT_SHORT = /^[A-Za-z0-9]{4,32}$/;
const SNAPCHAT_TOKEN = /^[A-Za-z0-9_-]{4,200}$/;

function snapchatHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/^www\./, "");
  if (host === "snapchat.com" || host === "story.snapchat.com" || host === "t.snapchat.com") return host;
  return "";
}

function snapchatHandle(value: string) {
  return value.startsWith("@") && SNAPCHAT_HANDLE.test(value.slice(1)) ? value.slice(1) : "";
}

function snapchatShort(host: string, parts: string[]) {
  if (host === "t.snapchat.com" && parts.length === 1 && SNAPCHAT_SHORT.test(parts[0] ?? "")) return `https://t.snapchat.com/${parts[0]}`;
  if (host === "snapchat.com" && parts[0] === "t" && parts.length === 2 && SNAPCHAT_SHORT.test(parts[1] ?? "")) return `https://www.snapchat.com/t/${parts[1]}`;
  return null;
}

function snapchatSpotlight(host: string, parts: string[]) {
  if (host !== "snapchat.com") return null;
  if (parts[0] === "spotlight" && parts.length === 2 && SNAPCHAT_ID.test(parts[1] ?? "")) return `https://www.snapchat.com/spotlight/${parts[1]}`;
  const handle = snapchatHandle(parts[0] ?? "");
  if (handle && parts[1] === "spotlight" && parts.length === 3 && SNAPCHAT_ID.test(parts[2] ?? "")) return `https://www.snapchat.com/@${handle}/spotlight/${parts[2]}`;
  return null;
}

function snapchatStory(host: string, parts: string[]) {
  if (host === "story.snapchat.com") {
    if (parts[0] === "s" && parts.length === 2 && SNAPCHAT_HANDLE.test(parts[1] ?? "")) return `https://story.snapchat.com/s/${parts[1]}`;
    if (parts[0] === "o" && parts.length === 2 && SNAPCHAT_TOKEN.test(parts[1] ?? "")) return `https://story.snapchat.com/o/${parts[1]}`;
    return null;
  }
  if (host !== "snapchat.com" || parts[1] === "spotlight") return null;
  const handle = snapchatHandle(parts[0] ?? "");
  if (handle && parts.length === 1) return `https://www.snapchat.com/@${handle}`;
  if (handle && parts[1] === "highlight" && parts.length === 3 && SNAPCHAT_ID.test(parts[2] ?? "")) return `https://www.snapchat.com/@${handle}/highlight/${parts[2]}`;
  if (handle && parts.length === 2 && SNAPCHAT_ID.test(parts[1] ?? "")) return `https://www.snapchat.com/@${handle}/${parts[1]}`;
  if (parts[0] === "add" && parts.length === 2 && SNAPCHAT_HANDLE.test(parts[1] ?? "")) return `https://www.snapchat.com/add/${parts[1]}`;
  if (parts[0] === "p" && (parts.length === 2 || parts.length === 3) && SNAPCHAT_ID.test(parts[1] ?? "") && (parts.length === 2 || SNAPCHAT_TOKEN.test(parts[2] ?? ""))) {
    return parts.length === 3 ? `https://www.snapchat.com/p/${parts[1]}/${parts[2]}` : `https://www.snapchat.com/p/${parts[1]}`;
  }
  return null;
}

export function snapchatLinkFor(format: "snapchat_spotlight" | "snapchat_story", value: unknown) {
  const url = webUrl(value);
  if (!url) return null;
  const host = snapchatHost(url.hostname);
  if (!host) return null;
  const parts = url.pathname.split("/").filter(Boolean);
  const shared = snapchatShort(host, parts);
  if (shared) return shared;
  if (format === "snapchat_spotlight") return snapchatSpotlight(host, parts);
  return snapchatStory(host, parts);
}

export function liveLinkFor(format: PostFormat | null, value: unknown) {
  if (format === "instagram_story") return instagramStoryUrl(value);
  if (format === "facebook_story") return facebookStoryUrl(value);
  if (format === "tiktok") return tiktokPostUrl(value);
  if (format === "facebook_post" || format === "facebook_reel" || format === "facebook_video") return facebookPostUrl(value);
  if (format === "youtube_post") return youtubeCommunityUrl(value);
  if (format === "youtube_short" || format === "youtube_video") return youtubeLinkFor(format, value);
  if (format === "snapchat_spotlight" || format === "snapchat_story") return snapchatLinkFor(format, value);
  const url = instagramPostUrl(value);
  if (!url) return null;
  if (format === "instagram_reel") return url.includes("/reel/") || url.includes("/tv/") ? url : null;
  if (format === "instagram_post") return url.includes("/p/") ? url : null;
  return url;
}

const NAMED_PLATFORMS = ["TikTok", "Instagram", "Facebook", "YouTube", "Snapchat"] as const;

export function formatPlatform(format: PostFormat | null): "TikTok" | "Instagram" | "Facebook" | "YouTube" | "Snapchat" | "" {
  if (format === "tiktok") return "TikTok";
  if (format === "instagram_post" || format === "instagram_reel" || format === "instagram_story") return "Instagram";
  if (format === "facebook_post" || format === "facebook_reel" || format === "facebook_video" || format === "facebook_story") return "Facebook";
  if (format === "youtube_short" || format === "youtube_video" || format === "youtube_post") return "YouTube";
  if (format === "snapchat_spotlight" || format === "snapchat_story") return "Snapchat";
  return "";
}

export function namedPlatform(format: PostFormat | null, agreementPlatform: string) {
  return formatPlatform(format) || (NAMED_PLATFORMS.find((name) => name === agreementPlatform) ?? "");
}

export function awaitsManualLinkCheck(format: PostFormat | null) {
  return format === "tiktok" || format === "facebook_post" || format === "facebook_reel" || format === "facebook_video" || format === "youtube_short" || format === "youtube_video" || format === "youtube_post" || format === "snapchat_spotlight" || storyFormat(format);
}

function videoLabel(format: PostFormat) {
  if (format === "tiktok") return "A TikTok submission is one video";
  if (format === "instagram_reel") return "An Instagram reel is one video";
  if (format === "facebook_reel") return "A Facebook reel is one video";
  if (format === "facebook_video") return "A Facebook video is one video";
  if (format === "youtube_short") return "A YouTube Short is one video";
  if (format === "snapchat_spotlight") return "A Snapchat Spotlight is one video";
  return "A YouTube video is one video";
}

export function formatUploadIssue(format: PostFormat, file: { type: string; name: string; size: number }) {
  const kind = postUploadKind(file);
  if (format === "instagram_post" || singleMediaFormat(format)) {
    const name = format === "facebook_post" ? "A Facebook post" : format === "youtube_post" ? "A YouTube community post" : format === "instagram_story" ? "An Instagram story" : format === "facebook_story" ? "A Facebook story" : format === "snapchat_story" ? "A Snapchat story" : "An Instagram post or carousel";
    if (!kind) return `${name} uses a PNG, JPEG, or WebP photo under 200 MB, or an MP4, MOV, or WebM video under 200 MB.`;
    if (kind.video && (file.size <= 0 || file.size > VIDEO_BYTES)) return "This video needs to be under 200 MB.";
    if (!kind.video && (file.size <= 0 || file.size > IMAGE_BYTES)) return "This photo needs to be under 200 MB.";
    return "";
  }
  if (!kind || !kind.video) return `${videoLabel(format)}. Use an MP4, MOV, or WebM under 200 MB.`;
  if (file.size <= 0 || file.size > VIDEO_BYTES) return "This video needs to be under 200 MB.";
  return "";
}

export function filesMatchFormat(format: PostFormat, files: { contentType: string }[]) {
  if (format === "instagram_post") {
    return files.length >= 1 && files.length <= 20 && files.every((file) => file.contentType.startsWith("image/") || file.contentType.startsWith("video/"));
  }
  if (singleMediaFormat(format)) {
    return files.length === 1 && Boolean(files[0]?.contentType.startsWith("image/") || files[0]?.contentType.startsWith("video/"));
  }
  return files.length === 1 && Boolean(files[0]?.contentType.startsWith("video/"));
}

export function formatTitle(format: PostFormat) {
  if (format === "tiktok") return "TikTok";
  if (format === "instagram_reel") return "Instagram reel";
  if (format === "instagram_post") return "Instagram post or carousel";
  if (format === "instagram_story") return "Instagram story";
  if (format === "facebook_story") return "Facebook story";
  if (format === "facebook_post") return "Facebook post";
  if (format === "facebook_reel") return "Facebook reel";
  if (format === "facebook_video") return "Facebook video";
  if (format === "youtube_short") return "YouTube Short";
  if (format === "youtube_post") return "YouTube community post";
  if (format === "snapchat_spotlight") return "Snapchat Spotlight";
  if (format === "snapchat_story") return "Snapchat story";
  return "YouTube video";
}
