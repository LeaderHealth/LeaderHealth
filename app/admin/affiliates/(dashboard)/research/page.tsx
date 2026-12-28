import { redirect } from "next/navigation";
import { adminHasFullAccess, adminSessionActor } from "@/lib/affiliate/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function ResearchIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; error?: string }>;
}) {
  const actor = await adminSessionActor();
  if (!actor) redirect("/admin/affiliates");
  if (!adminHasFullAccess(actor)) redirect("/admin/affiliates/overview");
  const query = await searchParams;
  const params = new URLSearchParams();
  if (query.notice) params.set("notice", query.notice);
  if (query.error) params.set("error", query.error);
  const suffix = params.toString();
  redirect(`/admin/affiliates/research/scouting${suffix ? `?${suffix}` : ""}`);
}
