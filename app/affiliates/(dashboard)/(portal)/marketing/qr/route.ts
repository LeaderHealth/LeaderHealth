import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { hasAcceptedAgreement, loadAffiliateAgreements } from "@/lib/affiliate/agreements";
import { affiliateTrackingLink } from "@/lib/affiliate/link";
import { currentAffiliate } from "../../../../current";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const affiliate = await currentAffiliate();
  if (!affiliate) return new NextResponse("Unauthorized", { status: 401 });
  const agreements = await loadAffiliateAgreements(affiliate.code).catch(() => []);
  if (!hasAcceptedAgreement(agreements)) return new NextResponse("Not found", { status: 404 });

  try {
    const png = await QRCode.toBuffer(affiliateTrackingLink(affiliate.code), {
      type: "png",
      width: 1024,
      margin: 2,
      errorCorrectionLevel: "Q",
      color: { dark: "#000000", light: "#FFFFFF" },
    });
    return new NextResponse(new Uint8Array(png), {
      headers: {
        "content-type": "image/png",
        "content-disposition": 'inline; filename="leaderhealth-tracking-qr.png"',
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[affiliate] tracking qr failed", error instanceof Error ? error.message : "unknown");
    return new NextResponse("Unavailable", { status: 503 });
  }
}
