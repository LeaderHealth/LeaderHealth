import { NextResponse } from "next/server";
import { absoluteUrl } from "@/lib/seo/schema";
import { beginDarkUgcConnect, DARKUGC_PKCE_COOKIE } from "@/lib/affiliate/darkugc";
import { adminHasFullAccess, adminSessionActor } from "@/lib/affiliate/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const actor = await adminSessionActor();
  if (!actor) return NextResponse.redirect(absoluteUrl("/admin/affiliates"));
  if (!adminHasFullAccess(actor)) return NextResponse.redirect(absoluteUrl("/admin/affiliates/overview"));
  const started = await beginDarkUgcConnect();
  if (!started) return NextResponse.redirect(absoluteUrl("/admin/affiliates/research/scouting?error=darkugc"));
  const response = NextResponse.redirect(started.url);
  response.cookies.set(DARKUGC_PKCE_COOKIE, started.state, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 10 * 60 });
  return response;
}
