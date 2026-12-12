"use client";

import { useEffect, useState } from "react";
import { AffiliateCapture } from "@/components/affiliate/AffiliateCapture";
import { cartRuleIssue, checkoutProductIssue } from "@/lib/cart/rules";
import { checkoutCheckpoint, setCheckoutCheckpoint } from "@/lib/cart/settled";
import { cartOnlySrc, checkoutIntent, checkoutTrackingFields, linkedItemName, syncCheckout } from "@/lib/cart/sync";
import type { CartItem } from "@/lib/cart/types";
import { useCart } from "./CartProvider";
import { CheckoutStatus, EmbeddedCheckout } from "./EmbeddedCheckout";

type Props = { src: string; linkSrc?: string; fromCart: boolean };
const noCart: CartItem[] = [];

const loading = <p role="status" className="px-6 py-32 text-center">Updating your checkout…</p>;

function updateCartAddress(frameSrc?: string) {
  const host = new URL(window.location.href);
  if (host.pathname !== "/checkout") return;
  host.searchParams.set("cart", "1");
  host.searchParams.delete("product");
  for (const field of checkoutTrackingFields) host.searchParams.delete(field);
  if (frameSrc) {
    const params = new URL(frameSrc).searchParams;
    for (const id of params.getAll("product")) host.searchParams.append("product", id);
    for (const field of checkoutTrackingFields) {
      const value = params.get(field);
      if (value) host.searchParams.set(field, value);
    }
  }
  if (host.href !== window.location.href) window.history.replaceState(null, "", host);
}

export function CheckoutCartSync(props: Props) {
  const { ready } = useCart();
  return ready ? <CheckoutSource {...props} /> : loading;
}

function CheckoutSource({ src, linkSrc = src, fromCart }: Props) {
  const { items } = useCart();
  const ids = new URL(src).searchParams.getAll("product");
  const [intent] = useState(() => checkoutIntent(ids, fromCart, items));
  const [choice, setChoice] = useState(intent);
  useEffect(() => {
    if (choice === "cart-only") window.history.replaceState(null, "", "/checkout?cart=1");
  }, [choice]);

  if (choice === "choose") {
    return (
      <div className="mx-auto max-w-xl space-y-5 px-6 py-32 text-center text-ink">
        <h2 className="text-3xl">Which items would you like to review?</h2>
        <p>Your checkout link and your saved cart contain different items. They won’t be combined.</p>
        <p>Checkout link: {ids.map(linkedItemName).join(", ")}</p>
        <p>Saved cart: {items.map((item) => [item.name, item.variant].filter(Boolean).join(" · ")).join(", ") || "Empty"}</p>
        <button className="block w-full underline" onClick={() => setChoice("link")}>Review linked items only</button>
        <button className="block w-full underline" disabled={!items.length} onClick={() => setChoice("cart-only")}>
          Use my saved cart instead
        </button>
      </div>
    );
  }

  return (
    <>
      {(intent === "cart" || intent === "link") && <AffiliateCapture checkout />}
      {choice === "link" && (
        <p className="px-6 pt-6 text-center text-ink">Only the linked items are in this checkout. Your cart is separate.</p>
      )}
      <CheckoutSession
        src={choice === "cart-only" ? cartOnlySrc(src) : intent === "choose" ? linkSrc : src}
        fromCart={fromCart || choice === "cart-only"}
        linked={choice === "link"}
      />
    </>
  );
}

function CheckoutSession({ src, fromCart, linked }: Props & { linked?: boolean }) {
  const { items: cartItems, expired, openCart } = useCart();
  const items = linked ? noCart : cartItems;
  const [snapshot, setSnapshot] = useState({ items, cart: fromCart || items.length > 0, attempt: 0 });

  // Activity inside a cross-origin frame is invisible to the storefront. Expiry
  // must not discard an active checkout, but a real edit must remove it at once.
  if (!expired && snapshot.items !== items) {
    setSnapshot({ items, cart: snapshot.cart || items.length > 0, attempt: snapshot.attempt + 1 });
  }

  const empty = snapshot.cart && !snapshot.items.length;
  useEffect(() => {
    if (empty) updateCartAddress();
  }, [empty]);

  if (empty) return <CheckoutStatus empty />;
  const issue = snapshot.cart ? cartRuleIssue(snapshot.items) : checkoutProductIssue(new URL(src).searchParams.getAll("product"));
  if (issue) {
    return (
      <div role="alert" className="space-y-4 px-6 py-32 text-center text-ink">
        <p>{issue}</p>
        <button className="underline" onClick={openCart}>Review cart</button>
      </div>
    );
  }

  // Every cart commit (even quantity or plan only) gets a new request + frame.
  // Even before an effect runs, an old summary cannot accept payment for new items.
  return (
    <CheckoutGate
      key={snapshot.attempt}
      items={snapshot.items}
      src={src}
      retry={() => setSnapshot({ ...snapshot, attempt: snapshot.attempt + 1 })}
    />
  );
}

type AttemptProps = {
  items: CartItem[];
  src: string;
  retry: () => void;
};

/** Remount this gate on each edit so a new frame cannot bypass a prior handoff. */
function CheckoutGate(props: AttemptProps) {
  const [checkpoint, setCheckpoint] = useState(checkoutCheckpoint);
  useEffect(() => {
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) setCheckpoint(checkoutCheckpoint() ?? "visit");
    }
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  if (checkpoint) {
    return <CheckoutStatus handoff={checkpoint === "handoff"} resume={() => {
      setCheckoutCheckpoint(null);
      setCheckpoint(null);
    }} />;
  }
  return <CheckoutAttempt {...props} onHandoff={() => setCheckpoint("handoff")} />;
}

function CheckoutAttempt({ items, src, retry, onHandoff }: AttemptProps & { onHandoff: () => void }) {
  const { openCart, expired } = useCart();
  const [frameSrc, setFrameSrc] = useState<string | null>(items.length ? null : src);
  const [failed, setFailed] = useState(false);
  const expiredBeforeLoad = expired && !frameSrc;
  useEffect(() => {
    if (!items.length || expiredBeforeLoad) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    let current = true;
    syncCheckout(items, src, controller.signal)
      .then((url) => {
        if (!current) return;
        controller.signal.throwIfAborted();
        updateCartAddress(url);
        setFrameSrc(url);
      })
      .catch(() => { if (current) setFailed(true); })
      .finally(() => clearTimeout(timer));
    return () => {
      current = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [items, src, expiredBeforeLoad]);

  if (expiredBeforeLoad) return <CheckoutStatus empty />;
  if (failed) {
    return (
      <div role="alert" className="space-y-4 px-6 py-32 text-center text-ink">
        <p>We couldn’t update your checkout total. Your cart hasn’t been changed.</p>
        <button className="mr-6 underline" onClick={retry}>Retry update</button>
        <button className="underline" onClick={openCart}>Review cart</button>
      </div>
    );
  }
  return frameSrc ? <EmbeddedCheckout src={frameSrc} onHandoff={onHandoff} /> : loading;
}
