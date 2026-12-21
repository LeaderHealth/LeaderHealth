import { NextResponse } from "next/server";
import { absoluteUrl } from "@/lib/seo/schema";
import { portalAffiliateCode } from "@/lib/affiliate/session";
import { exchangeTikTokAdsCode, readSocialState } from "@/lib/affiliate/social-oauth";
import { saveAdsConnection, SocialError } from "@/lib/affiliate/social-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function connect(query: string) {
  return NextResponse.redirect(absoluteUrl(`/affiliates/connect?${query}`));
}

export async function GET(request: Request) {
  const code = await portalAffiliateCode();
  if (!code) return NextResponse.redirect(absoluteUrl("/affiliates"));
  const url = new URL(request.url);
  if (url.searchParams.get("error")) return connect("error=ads-denied");
  const state = readSocialState(url.searchParams.get("state") ?? "");
  const oauthCode = cleanCode(url.searchParams.get("auth_code") ?? url.searchParams.get("code"));
  if (!state || state.network !== "tiktok-ads" || state.code !== code || !oauthCode) return connect("error=ads");
  try {
    const account = await exchangeTikTokAdsCode(oauthCode);
    await saveAdsConnection({ ...account, code });
  } catch (error) {
    if (error instanceof SocialError && error.code === "setup") return connect("error=ads-setup");
    console.error("[affiliate] tiktok ads connect failed", error instanceof SocialError ? error.code : "unavailable");
    return connect("error=ads");
  }
  return connect("notice=ads-connected");
}

function cleanCode(value: string | null) {
  if (!value) return null;
  const oauthCode = value.trim();
  if (oauthCode.length < 4 || oauthCode.length > 2048 || /[\s\u0000-\u001f]/.test(oauthCode)) return null;
  return oauthCode;
}
