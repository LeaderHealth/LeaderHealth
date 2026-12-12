"use client";

import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { paymentListener, setStatusCheck } from "@/lib/cart/settled";
import { PORTAL_URL } from "@/lib/content/site";
import { useCart } from "./CartProvider";

export function CheckoutStatus({ paid, empty, resume }: {
  paid?: boolean;
  empty?: boolean;
  resume?: () => void;
}) {
  return (
    <div role="status" className="space-y-4 px-6 py-32 text-center text-ink">
      <p>{paid ? "Payment confirmed." : empty ? "Your cart is empty." : "We can’t confirm your payment status here."}</p>
      {!paid && <p>If you submitted payment, check your order before paying again.</p>}
      <a className="block underline" href={PORTAL_URL} target="_blank" rel="noopener noreferrer">Check order status in your portal</a>
      {empty || paid ? <a className="block underline" href="/shop-all-products">Return to shop</a> : (
        <button className="underline" onClick={resume}>I haven’t submitted payment</button>
      )}
    </div>
  );
}

export function EmbeddedCheckout({ src, onPaid }: { src: string; onPaid: () => void }) {
  const { clear, closeCart } = useCart();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const loaded = useRef(false);
  const [check, setCheck] = useState(false);

  const confirm = useEffectEvent((portal: string | null) => {
    onPaid();
    clear();
    closeCart();
    if (portal) window.location.replace(portal);
  });

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    setStatusCheck(true);
    const onMessage = paymentListener(frame, (portal) => confirm(portal));
    window.addEventListener("message", onMessage);
    return () => {
      delete document.documentElement.dataset.checkoutLeft;
      window.removeEventListener("message", onMessage);
    };
  }, [src]);

  function onLoad() {
    const frame = frameRef.current;
    if (!frame) return;
    try {
      const href = frame.contentWindow?.location.href ?? "";
      if (href === "" || href === "about:blank") return;
      // The checkout wordmark loads this site inside the frame. That is not a paid order.
      if (new URL(href).origin === window.location.origin) {
        document.documentElement.dataset.checkoutLeft = "1";
        return;
      }
    } catch {
      /* A cross-origin document is the checkout app, or the patient portal after payment. */
    }
    delete document.documentElement.dataset.checkoutLeft;
    // A reload, failed payment, or portal navigation can all look identical.
    // Keep listening for a late paid message, but never settle on navigation.
    if (loaded.current) setCheck(true);
    loaded.current = true;
  }

  const frame = (
    <iframe
      ref={frameRef}
      title="Checkout"
      src={src}
      onLoad={onLoad}
      className="lh-checkout-frame block h-dvh w-full border-0"
      allow="payment"
    />
  );
  return (
    <>
      {check && <CheckoutStatus resume={() => setCheck(false)} />}
      <div hidden={check} inert={check}>
        <p className="px-4 py-2 text-center text-sm text-ink">
          Already submitted payment?{" "}
          <a href={PORTAL_URL} className="underline" target="_blank" rel="noopener noreferrer">Check order status before paying again.</a>
        </p>
        {frame}
      </div>
    </>
  );
}
