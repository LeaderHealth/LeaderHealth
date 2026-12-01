import { NextResponse } from "next/server";
import { AgreementError, loadAffiliateAgreement, readAgreementSignature } from "@/lib/affiliate/agreements";
import { portalAffiliateCode } from "@/lib/affiliate/session";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const code = await portalAffiliateCode();
  if (!code) return new NextResponse("Unauthorized", { status: 401 });
  const id = new URL(request.url).searchParams.get("agreement")?.trim() ?? "";
  if (!id) return new NextResponse("Not found", { status: 404 });
  try {
    const agreement = await loadAffiliateAgreement(id);
    if (!agreement?.signaturePath || agreement.code !== code) return new NextResponse("Not found", { status: 404 });
    const bytes = await readAgreementSignature(agreement.signaturePath);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "content-type": "image/png",
        "content-disposition": 'inline; filename="signature.png"',
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof AgreementError) return new NextResponse("Not found", { status: 404 });
    console.error("[affiliate] agreement signature failed", error instanceof Error ? error.message : "unknown");
    return new NextResponse("Unavailable", { status: 503 });
  }
}
