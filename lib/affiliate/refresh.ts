import { revalidatePath } from "next/cache";
import { forgetAffiliateMemo, forgetAffiliateMemoPrefix } from "./memo";

/** Refresh the page this save returns to, and drop only the records that changed. */
export function refreshSavedPage(path: string, keys: readonly string[] = [], prefixes: readonly string[] = []) {
  forgetAffiliateMemo(keys);
  for (const prefix of prefixes) forgetAffiliateMemoPrefix(prefix);
  revalidatePath(path.split("?")[0] || path);
}
