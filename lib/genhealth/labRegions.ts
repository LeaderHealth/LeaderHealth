/** Regions where these lab panels cannot be ordered. */
export const LAB_BLOCKED_REGIONS = ["NY", "NJ", "RI", "HI", "PR", "GU", "VI", "AS", "MP"] as const;

const blocked = new Set<string>(LAB_BLOCKED_REGIONS);

export function labRegionBlocked(state: string) {
  return blocked.has(state.trim().toUpperCase());
}

export function labRegionMessage(state: string) {
  return `Labs are not available in ${state.trim().toUpperCase()}.`;
}
