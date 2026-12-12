import { portalHandoffUrl } from "./portalHandoff";

/** Despite the wire name, this is only a portal handoff, not proof of an order or payment. */
export const PORTAL_HANDOFF_MESSAGE = "lh-checkout-paid";

// A tab returning to an interrupted checkout should check the order first.
// This hint is never evidence of payment. Do not persist the portal link.
const STORAGE_KEY = "lh-checkout-check-status";
let check = false;

export function needsStatusCheck() {
  try {
    return sessionStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return check;
  }
}

export function setStatusCheck(value: boolean) {
  check = value;
  try {
    if (value) sessionStorage.setItem(STORAGE_KEY, "1");
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* Storage is optional; the in-memory hint still works in this document. */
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
    onHandoff(portalHandoffUrl(event.data.url));
  };
}
