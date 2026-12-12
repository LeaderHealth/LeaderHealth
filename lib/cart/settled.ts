import { portalHandoffUrl } from "./portalHandoff";

/** The embedded checkout posts this to the parent once payment succeeds. */
export const CHECKOUT_PAID_MESSAGE = "lh-checkout-paid";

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

/** One listener per mounted frame. A message from a replaced frame is not for this order. */
export function paymentListener(frame: HTMLIFrameElement, onPaid: (portal: string | null) => void) {
  const origin = new URL(frame.src).origin;
  let paid = false;
  return (event: MessageEvent) => {
    if (paid || !frame.contentWindow || event.source !== frame.contentWindow) return;
    if (event.origin !== origin || event.data?.type !== CHECKOUT_PAID_MESSAGE) return;
    paid = true;
    onPaid(portalHandoffUrl(event.data.url));
  };
}
