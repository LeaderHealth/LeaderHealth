import { NextResponse } from "next/server";
import { absoluteUrl } from "@/lib/seo/schema";
import { portalAffiliateCode } from "@/lib/affiliate/session";
import { metaAdsAuthorizeUrl, metaAdsConfigured, signSocialState } from "@/lib/affiliate/social-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const code = await portalAffiliateCode();
  if (!code) return NextResponse.redirect(absoluteUrl("/affiliates"));
  if (!metaAdsConfigured()) return NextResponse.redirect(absoluteUrl("/affiliates/connect?error=ads-setup"));
  const state = signSocialState({ code, network: "meta-ads" });
  if (!state) return NextResponse.redirect(absoluteUrl("/affiliates/connect?error=ads-setup"));
  return NextResponse.redirect(metaAdsAuthorizeUrl(state));
}
