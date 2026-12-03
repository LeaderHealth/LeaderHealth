import { NextResponse } from "next/server";
import { adminSessionActor } from "@/lib/affiliate/session";
import { signedSupportFileUrl } from "@/lib/affiliate/support-store";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const actor = await adminSessionActor();
  if (!actor) return new NextResponse("Unauthorized", { status: 401 });
  const url = new URL(request.url);
  try {
    const signed = await signedSupportFileUrl({
      ticket: url.searchParams.get("ticket"),
      message: url.searchParams.get("message"),
      file: url.searchParams.get("file"),
      download: url.searchParams.get("download") === "1",
    });
    if (!signed) return new NextResponse("Not found", { status: 404 });
    const response = NextResponse.redirect(signed, 302);
    response.headers.set("cache-control", "private, no-store");
    return response;
  } catch (error) {
    console.error("[affiliate] admin support file failed", error instanceof Error ? error.message : "unknown");
    return new NextResponse("Unavailable", { status: 503 });
  }
}
