"use client";

import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { portalListener, setCheckoutCheckpoint } from "@/lib/cart/settled";
import { PORTAL_URL, site } from "@/lib/content/site";

export function CheckoutStatus({ empty, resume, existingFrame, handoff }: {
  empty?: boolean;
  resume?: () => void;
  existingFrame?: boolean;
  handoff?: boolean;
}) {
  const [reviewed, setReviewed] = useState(false);
  return (
    <div role="status" className="mx-auto max-w-xl space-y-4 px-6 py-32 text-center text-ink">
      <p>{empty ? "Your cart is empty." : "We can’t confirm your payment status here."}</p>
      <p>If you submitted payment, check your order before paying again.</p>
      <a className="block underline" href={PORTAL_URL} target="_blank" rel="noopener noreferrer">Check order status in your portal</a>
      {empty ? <a className="block underline" href="/shop-all-products">Return to shop</a> : handoff ? (
        <>
          <p>
            If the status is unclear, <a className="underline" href={`mailto:${site.email}`}>contact support</a> before continuing.
          </p>
          <label className="block">
            <input type="checkbox" className="mr-2" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />
            I checked my portal or contacted support. This purchase won’t duplicate an existing order or pending charge.
          </label>
          <button disabled={!reviewed} className="underline disabled:opacity-50" onClick={resume}>
            Return to checkout
          </button>
        </>
      ) : resume && (
        <button className="underline" onClick={resume}>
          {existingFrame ? "View current checkout without reloading" : "I haven’t submitted payment"}
        </button>
      )}
    </div>
  );
}

export function EmbeddedCheckout({ src, onHandoff }: { src: string; onHandoff: () => void }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const loaded = useRef(false);
  const [check, setCheck] = useState(false);

  const handoff = useEffectEvent((portal: string | null) => {
    onHandoff();
    if (portal) window.location.replace(portal);
  });

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    setCheckoutCheckpoint("visit");
    const onMessage = portalListener(frame, (portal) => handoff(portal));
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
    // Keep listening for the portal handoff, but never settle on navigation.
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
      {check && <CheckoutStatus existingFrame resume={() => setCheck(false)} />}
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
