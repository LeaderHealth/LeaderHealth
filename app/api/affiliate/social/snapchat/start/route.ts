import { NextResponse } from "next/server";
import { absoluteUrl } from "@/lib/seo/schema";
import { portalAffiliateCode } from "@/lib/affiliate/session";
import { signSocialState, snapchatAuthorizeUrl, snapchatConfigured } from "@/lib/affiliate/social-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const code = await portalAffiliateCode();
  if (!code) return NextResponse.redirect(absoluteUrl("/affiliates"));
  if (!snapchatConfigured()) return NextResponse.redirect(absoluteUrl("/affiliates/stats?error=social-setup"));
  const state = signSocialState({ code, network: "snapchat" });
  if (!state) return NextResponse.redirect(absoluteUrl("/affiliates/stats?error=social-setup"));
  return NextResponse.redirect(snapchatAuthorizeUrl(state));
}
