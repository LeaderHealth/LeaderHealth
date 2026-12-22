import { isSellableLine, withCheckoutCharge } from "./items";
import { rewriteLabCart } from "./labRewrite";
import type { CartItem } from "./types";

const STORAGE_KEY = "lh-cart-v1";
const devMinutes = Number(process.env.NEXT_PUBLIC_CART_IDLE_MINUTES);
const idleMinutes = process.env.NODE_ENV === "development"
  ? (devMinutes > 0 && devMinutes <= 30 ? devMinutes : 1)
  : 30;
const ACTIVITY_EVENTS = ["pointerdown", "pointermove", "keydown", "input", "wheel", "touchmove"];

type CartSnapshot = { items: CartItem[]; ready: boolean; expired: boolean; panelNotice: string | null };
const serverCart: CartSnapshot = { items: [], ready: false, expired: false, panelNotice: null };

export function createCartStore(timeoutMs = idleMinutes * 60_000) {
  let snapshot = serverCart;
  let lastActivity = 0;
  let lastWrite = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  function persist() {
    lastWrite = lastActivity;
    try {
      if (snapshot.items.length) {
        sessionStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ items: snapshot.items, lastActivity, panelNotice: snapshot.panelNotice }),
        );
      } else {
        sessionStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Storage may be blocked. The in-memory cart still expires.
    }
  }

  function commit(items: CartItem[], expired = false, activity = Date.now(), panelNotice = snapshot.panelNotice) {
    snapshot = { items, ready: true, expired, panelNotice: items.length ? panelNotice : null };
    lastActivity = activity;
    persist();
    scheduleExpiry();
    listeners.forEach((notify) => notify());
  }

  function restore() {
    let items: CartItem[] = [];
    let activity = 0;
    let panelNotice: string | null = null;
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      const saved = raw ? JSON.parse(raw) : null;
      if (Array.isArray(saved?.items) && Number.isFinite(saved.lastActivity)) {
        activity = saved.lastActivity;
        const rewritten = rewriteLabCart(
          (saved.items as CartItem[]).filter((item) => item?.id && item?.name && isSellableLine(item)),
        );
        items = rewritten.items.map(withCheckoutCharge);
        panelNotice = rewritten.notes.join(" ") || (typeof saved.panelNotice === "string" ? saved.panelNotice : null);
      }
    } catch {
      // Malformed or unavailable storage starts empty.
    }
    const age = Date.now() - activity;
    if (items.length && age >= 0 && age < timeoutMs) commit(items, false, activity, panelNotice);
    else commit([], items.length > 0, Date.now(), null);
  }

  function scheduleExpiry() {
    clearTimeout(timer);
    if (!snapshot.items.length || !listeners.size) return;
    const remaining = timeoutMs - (Date.now() - lastActivity);
    if (remaining <= 0) commit([], true);
    else timer = setTimeout(scheduleExpiry, remaining);
  }

  function onActivity() {
    if (!snapshot.items.length) return;
    const now = Date.now();
    // Background tabs can wake up before their overdue timeout runs.
    if (now - lastActivity >= timeoutMs) {
      commit([], true);
      return;
    }
    lastActivity = now;
    // Avoid serializing the cart on every pointer movement.
    if (now - lastWrite >= 1000) persist();
  }

  function onPageHide() {
    if (snapshot.items.length && lastWrite !== lastActivity) persist();
  }

  function onPageShow(event: PageTransitionEvent) {
    // Back/forward navigation can restore a pre-payment copy of the page.
    if (event.persisted) restore();
  }

  function subscribe(notify: () => void) {
    listeners.add(notify);
    if (listeners.size === 1) {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Never import the old persistent cart, even if removal is blocked.
      }
      if (!snapshot.ready) restore();
      else scheduleExpiry();
      for (const type of ACTIVITY_EVENTS) {
        window.addEventListener(type, onActivity, { capture: true, passive: true });
      }
      document.addEventListener("visibilitychange", scheduleExpiry);
      window.addEventListener("pagehide", onPageHide);
      window.addEventListener("pageshow", onPageShow);
    }
    return () => {
      listeners.delete(notify);
      if (listeners.size) return;
      clearTimeout(timer);
      for (const type of ACTIVITY_EVENTS) window.removeEventListener(type, onActivity, true);
      document.removeEventListener("visibilitychange", scheduleExpiry);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
    };
  }

  return { subscribe, getSnapshot: () => snapshot, getServerSnapshot: () => serverCart, commit };
}
