"use client";

import { useEffect, useState } from "react";
import { cartRuleIssue, checkoutProductIssue } from "@/lib/cart/rules";
import { needsStatusCheck } from "@/lib/cart/settled";
import { checkoutTrackingFields, syncCheckout } from "@/lib/cart/sync";
import type { CartItem } from "@/lib/cart/types";
import { useCart } from "./CartProvider";
import { CheckoutStatus, EmbeddedCheckout } from "./EmbeddedCheckout";

type Props = { src: string; fromCart: boolean };

const loading = <p role="status" className="px-6 py-32 text-center">Updating your checkout…</p>;

function updateCartAddress(frameSrc?: string) {
  const host = new URL(window.location.href);
  if (host.pathname !== "/checkout") return;
  host.searchParams.set("cart", "1");
  host.searchParams.delete("product");
  if (frameSrc) {
    const params = new URL(frameSrc).searchParams;
    for (const id of params.getAll("product")) host.searchParams.append("product", id);
    for (const field of checkoutTrackingFields) {
      const value = params.get(field);
      if (value) host.searchParams.set(field, value);
      else host.searchParams.delete(field);
    }
  }
  if (host.href !== window.location.href) window.history.replaceState(null, "", host);
}

export function CheckoutCartSync(props: Props) {
  const { ready } = useCart();
  return ready ? <CheckoutSession {...props} /> : loading;
}

function CheckoutSession({ src, fromCart }: Props) {
  const { items, expired, openCart } = useCart();
  const [check, setCheck] = useState(needsStatusCheck);
  const [paid, setPaid] = useState(false);
  const [snapshot, setSnapshot] = useState({ items, cart: fromCart || items.length > 0, attempt: 0 });

  // Activity inside a cross-origin frame is invisible to the storefront. Expiry
  // must not discard an active checkout, but a real edit must remove it at once.
  if (!expired && snapshot.items !== items) {
    setSnapshot({ items, cart: snapshot.cart || items.length > 0, attempt: snapshot.attempt + 1 });
    if (items.length && !snapshot.items.length) {
      setPaid(false);
      setCheck(false);
    }
  }
  useEffect(() => {
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) setCheck(true);
    }
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  const empty = snapshot.cart && !snapshot.items.length;
  useEffect(() => {
    if (empty) updateCartAddress();
  }, [empty]);

  if (paid || check || empty) {
    return <CheckoutStatus paid={paid} empty={empty} resume={() => setCheck(false)} />;
  }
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
    <CheckoutAttempt
      key={snapshot.attempt}
      items={snapshot.items}
      src={src}
      retry={() => setSnapshot({ ...snapshot, attempt: snapshot.attempt + 1 })}
      onPaid={() => setPaid(true)}
    />
  );
}

function CheckoutAttempt({ items, src, retry, onPaid }: {
  items: CartItem[];
  src: string;
  retry: () => void;
  onPaid: () => void;
}) {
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
  return frameSrc ? <EmbeddedCheckout src={frameSrc} onPaid={onPaid} /> : loading;
}
