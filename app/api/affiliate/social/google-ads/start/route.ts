import { NextResponse } from "next/server";
import { absoluteUrl } from "@/lib/seo/schema";
import { portalAffiliateCode } from "@/lib/affiliate/session";
import { googleAdsAuthorizeUrl, googleAdsConfigured, signSocialState } from "@/lib/affiliate/social-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const code = await portalAffiliateCode();
  if (!code) return NextResponse.redirect(absoluteUrl("/affiliates"));
  if (!googleAdsConfigured()) return NextResponse.redirect(absoluteUrl("/affiliates/connect?error=ads-setup"));
  const state = signSocialState({ code, network: "google-ads" });
  if (!state) return NextResponse.redirect(absoluteUrl("/affiliates/connect?error=ads-setup"));
  return NextResponse.redirect(googleAdsAuthorizeUrl(state));
}
