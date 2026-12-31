import { revalidatePath } from "next/cache";
import { forgetAffiliateMemo, forgetAffiliateMemoPrefix } from "./memo";

/** Refresh the page this save returns to, and drop only the records that changed. */
export function refreshSavedPage(path: string, keys: readonly string[] = [], prefixes: readonly string[] = [], type?: "page" | "layout") {
  forgetAffiliateMemo(keys);
  for (const prefix of prefixes) forgetAffiliateMemoPrefix(prefix);
  const clean = path.split("?")[0] || path;
  if (type) revalidatePath(clean, type);
  else revalidatePath(clean);
}

const AGREEMENT_KEYS = (code: string) => [`agreements:${code}`, "agreements:all"];

/** Contracts, overview, posts, campaigns, and the affiliate menu all read the agreement. */
export function refreshAgreementPages(code: string) {
  const keys = AGREEMENT_KEYS(code);
  refreshSavedPage("/affiliates/contracts", keys);
  refreshSavedPage("/affiliates/overview", keys);
  refreshSavedPage("/affiliates/posts", keys);
  refreshSavedPage("/affiliates/campaigns", keys);
  refreshSavedPage("/affiliates", keys, [], "layout");
  refreshSavedPage("/admin/affiliates/accounts", keys);
  refreshSavedPage("/admin/affiliates", keys, [], "layout");
}

const REVIEW_QUEUES = ["/admin/affiliates/posts", "/admin/affiliates/posts/pending", "/admin/affiliates/posts/published"];

/** The post stepper, the overview, campaigns, both menus, and every admin review queue. */
export function refreshPostPages(code: string, keys: readonly string[] = [`submissions:${code}`, "submissions:all"]) {
  const prefixes = ["submission:"];
  refreshSavedPage("/affiliates/posts", keys, prefixes);
  refreshSavedPage("/affiliates/overview", keys, prefixes);
  refreshSavedPage("/affiliates/campaigns", keys, prefixes);
  refreshSavedPage("/affiliates/payouts", keys, prefixes);
  refreshSavedPage("/affiliates", keys, prefixes, "layout");
  for (const queue of REVIEW_QUEUES) refreshSavedPage(queue, keys, prefixes);
  refreshSavedPage("/admin/affiliates/accounts", keys, prefixes);
  refreshSavedPage("/admin/affiliates/overview", keys, prefixes);
  refreshSavedPage("/admin/affiliates/payouts", keys, prefixes);
  refreshSavedPage("/admin/affiliates", keys, prefixes, "layout");
}
