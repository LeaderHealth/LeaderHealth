import { redirect } from "next/navigation";
import { adminHasFullAccess, adminSessionActor } from "@/lib/affiliate/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function SampleTrackerRedirect() {
  const actor = await adminSessionActor();
  if (!actor) redirect("/admin/affiliates");
  if (!adminHasFullAccess(actor)) redirect("/admin/affiliates/overview");
  redirect("/admin/affiliates/research/scouting");
}
