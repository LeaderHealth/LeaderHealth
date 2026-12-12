import { portalHandoffUrl } from "./portalHandoff";

/** Despite the wire name, this is only a portal handoff, not proof of an order or payment. */
export const PORTAL_HANDOFF_MESSAGE = "lh-checkout-paid";

// A tab returning to an interrupted checkout should check the order first.
// This hint is never evidence of payment. Do not persist the portal link.
const STORAGE_KEY = "lh-checkout-check-status";
type Checkpoint = "visit" | "handoff" | null;
let check: Checkpoint = null;
let failedWrite = false;

export function checkoutCheckpoint(): Checkpoint {
  if (failedWrite) return check;
  try {
    const value = sessionStorage.getItem(STORAGE_KEY);
    if (value === "handoff") return value;
    return value === "visit" || value === "1" ? "visit" : null;
  } catch {
    return check;
  }
}

export function setCheckoutCheckpoint(value: Checkpoint) {
  // Only an explicit review can dismiss a handoff; mounting a frame cannot.
  if (value === "visit" && checkoutCheckpoint() === "handoff") return;
  check = value;
  try {
    if (value) sessionStorage.setItem(STORAGE_KEY, value);
    else sessionStorage.removeItem(STORAGE_KEY);
    failedWrite = false;
  } catch {
    // Quota errors can leave an older, still readable visit marker behind.
    failedWrite = true;
  }
}

/** One handoff per mounted frame. Never clear a cart from this event. */
export function portalListener(frame: HTMLIFrameElement, onHandoff: (portal: string | null) => void) {
  const origin = new URL(frame.src).origin;
  let handled = false;
  return (event: MessageEvent) => {
    if (handled || !frame.contentWindow || event.source !== frame.contentWindow) return;
    if (event.origin !== origin || event.data?.type !== PORTAL_HANDOFF_MESSAGE) return;
    handled = true;
    setCheckoutCheckpoint("handoff");
    onHandoff(portalHandoffUrl(event.data.url));
  };
}
