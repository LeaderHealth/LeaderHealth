import Link from "next/link";
import { currentAffiliate } from "@/app/affiliates/current";
import { affiliateEntryPath } from "@/lib/affiliate/agreements";
import { adminIsSignedIn } from "@/lib/affiliate/session";

export async function PortalReturnLink() {
  const affiliate = await currentAffiliate();
  const admin = affiliate ? false : await adminIsSignedIn();
  const href = affiliate ? await affiliateEntryPath(affiliate.code) : admin ? "/admin/affiliates/overview" : "/affiliates";
  const label = affiliate ? "Back to affiliate dashboard" : admin ? "Back to admin dashboard" : "Back to affiliate sign-in";

  return (
    <Link href={href} className="text-sm font-medium text-ink underline underline-offset-4">
      {label}
    </Link>
  );
}
