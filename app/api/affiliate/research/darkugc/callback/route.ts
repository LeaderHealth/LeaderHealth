import { NextResponse, type NextRequest } from "next/server";
import { absoluteUrl } from "@/lib/seo/schema";
import { DARKUGC_PKCE_COOKIE, darkugcVerifier, finishDarkUgcConnect } from "@/lib/affiliate/darkugc";
import { adminHasFullAccess, adminSessionActor } from "@/lib/affiliate/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const actor = await adminSessionActor();
  if (!actor) return NextResponse.redirect(absoluteUrl("/admin/affiliates"));
  if (!adminHasFullAccess(actor)) return NextResponse.redirect(absoluteUrl("/admin/affiliates/overview"));
  const state = request.nextUrl.searchParams.get("state") ?? "";
  const code = request.nextUrl.searchParams.get("code") ?? "";
  const stored = request.cookies.get(DARKUGC_PKCE_COOKIE)?.value ?? "";
  const verifier = stored === state ? darkugcVerifier(state) : "";
  const saved = verifier ? await finishDarkUgcConnect(code, verifier).catch(() => false) : false;
  const response = NextResponse.redirect(absoluteUrl(saved ? "/admin/affiliates/research/scouting?notice=connected" : "/admin/affiliates/research/scouting?error=darkugc"));
  response.cookies.set(DARKUGC_PKCE_COOKIE, "", { path: "/", maxAge: 0 });
  return response;
}
