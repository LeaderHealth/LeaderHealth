let markedAt = 0;

export function markPortalArrival() {
  markedAt = Date.now();
}

export function portalArrivalPending() {
  return markedAt > 0 && Date.now() - markedAt < 6000;
}

export function clearPortalArrival() {
  markedAt = 0;
}
