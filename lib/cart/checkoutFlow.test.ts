import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { JSDOM } from "jsdom";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { PathnameContext, SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { AffiliateCapture } from "@/components/affiliate/AffiliateCapture";
import { CartProvider, useCart } from "@/components/cart/CartProvider";
import { CheckoutCartSync } from "@/components/cart/CheckoutCartSync";
import { cartItemFromSlug } from "./items";
import { checkoutCheckpoint, PORTAL_HANDOFF_MESSAGE } from "./settled";

const treatment = cartItemFromSlug("men-trt-enclomiphene")!;
const lab = cartItemFromSlug("labs-complete-panel", "For Women")!;

// No iframe resources are loaded. Both host endpoints use synthetic responses.
async function setup(t: TestContext, linked = treatment, fromCart = false) {
  const query = `product=${linked.clientProductId}&ref=link&utm_source=link&utm_campaign=LINK`;
  const dom = new JSDOM("<div id='root'></div>", {
    url: `https://shop.test/checkout?${fromCart ? "cart=1&" : ""}${query}`,
  });
  const { window } = dom;
  const { document, sessionStorage, localStorage } = window;
  const globals = { window, document, sessionStorage, localStorage, IS_REACT_ACT_ENVIRONMENT: true };
  const restore = Object.entries(globals).map(([key, value]) => {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    return () => {
      if (original) Object.defineProperty(globalThis, key, original);
      else Reflect.deleteProperty(globalThis, key);
    };
  });
  const root = createRoot(document.getElementById("root")!);
  t.after(async () => {
    await act(async () => root.unmount());
    window.close();
    restore.forEach((reset) => reset());
  });
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (path: string, options: RequestInit) => {
    calls.push(path);
    if (path === "/api/affiliate/click") return Response.json({ ok: true });
    assert.equal(path, "/api/cart/checkout");
    const params = new URLSearchParams("ref=saved&utm_source=saved&utm_campaign=SAVED");
    for (const item of JSON.parse(String(options.body)).items) params.append("product", item.clientProductId);
    return Response.json({ ok: true, url: `/checkout?${params}` });
  });

  let cart: ReturnType<typeof useCart>;
  function Probe() {
    cart = useCart();
    return null;
  }
  const render = (key?: string) => act(async () => {
    const params = new URLSearchParams(window.location.search);
    const frameParams = new URLSearchParams(params);
    frameParams.delete("cart");
    frameParams.set("embed", "1");
    const checkout = key ? h(CheckoutCartSync, {
      key, fromCart: params.get("cart") === "1", src: `https://checkout.test/checkout?${frameParams}`,
    }) : null;
    root.render(h(PathnameContext.Provider, { value: "/checkout" },
      h(SearchParamsContext.Provider, { value: params },
        h(CartProvider, { children: h("main", null, h(Probe), key && h(AffiliateCapture), checkout) }),
      ),
    ));
  });
  await render();
  // Exercise the real store's tab restore path before checkout mounts.
  sessionStorage.setItem("lh-cart-v1", JSON.stringify({ items: [treatment], lastActivity: Date.now() }));
  await act(async () => {
    window.dispatchEvent(new window.PageTransitionEvent("pageshow", { persisted: true }));
  });
  await render("initial");
  return {
    window, document, calls, render, cart: () => cart,
    frame: () => document.querySelector("iframe"),
    button: (label: string) => Array.from(document.querySelectorAll("button")).find((b) => b.textContent.includes(label))!,
  };
}

test("matching direct checkout is tied to the cart: removing its sole item removes the frame", async (t) => {
  const view = await setup(t);
  assert.ok(view.frame());
  assert.equal(view.calls.filter((call) => call === "/api/affiliate/click").length, 1);
  await act(async () => view.cart().removeItem(treatment.id));
  assert.equal(view.frame(), null);
  assert.match(view.document.body.textContent, /cart is empty/);
  assert.equal(view.window.location.search, "?cart=1");
});

test("choosing the separate link uses only its products and does not overwrite the cart referral", async (t) => {
  const view = await setup(t, lab);
  await act(async () => view.button("linked items only").click());
  const params = new URL(view.frame()!.src).searchParams;
  assert.deepEqual(params.getAll("product"), [lab.clientProductId]);
  assert.equal(params.get("ref"), "link");
  assert.equal(params.get("utm_campaign"), "LINK");
  assert.match(view.document.body.textContent, /cart is separate/);
  assert.equal(view.cart().items[0].slug, treatment.slug);
  assert.deepEqual(view.calls, []);
});

test("expiry while choosing between a link and a cart never captures the link referral", async (t) => {
  const view = await setup(t, lab);
  assert.match(view.document.body.textContent, /different items/);
  const later = Date.now() + 31 * 60_000;
  t.mock.method(Date, "now", () => later);
  await act(async () => {
    view.document.dispatchEvent(new view.window.Event("visibilitychange"));
  });
  assert.ok(view.cart().expired);
  assert.ok(view.button("saved cart instead").disabled);
  assert.equal(view.frame(), null);
  assert.deepEqual(view.calls, []);
});

test("a copied cart=1 link cannot replace the saved cart's attribution", async (t) => {
  const view = await setup(t, lab, true);
  assert.deepEqual(view.calls, ["/api/cart/checkout"]);
  for (const url of [view.window.location.href, view.frame()!.src]) {
    const params = new URL(url).searchParams;
    assert.deepEqual(params.getAll("product"), [treatment.clientProductId]);
    assert.equal(params.get("ref"), "saved");
    assert.equal(params.get("utm_source"), "saved");
    assert.equal(params.get("utm_campaign"), "SAVED");
  }
});

test("a visit and a portal handoff require different checks across edits, remount and clear/re-add", async (t) => {
  const view = await setup(t);
  assert.equal(checkoutCheckpoint(), "visit");
  await act(async () => view.cart().addItem(lab));
  assert.equal(view.frame(), null);
  await act(async () => view.button("haven’t submitted").click());
  const source = view.frame()!.contentWindow;
  await act(async () => {
    view.window.dispatchEvent(new view.window.MessageEvent("message", {
      source, origin: "https://checkout.test", data: { type: PORTAL_HANDOFF_MESSAGE },
    }));
  });
  assert.equal(view.cart().count, 2);
  assert.equal(view.frame(), null);
  const attempts = () => view.calls.filter((call) => call === "/api/cart/checkout").length;
  const before = attempts();
  await view.render("remount");
  assert.ok(view.button("Return to checkout").disabled);
  await act(async () => view.document.querySelector("input")!.click());
  await act(async () => view.cart().removeItem(lab.id));
  assert.ok(view.button("Return to checkout").disabled);
  await act(async () => view.cart().clear());
  await act(async () => view.cart().addItem(treatment));
  assert.equal(checkoutCheckpoint(), "handoff");
  assert.equal(view.frame(), null);
  assert.equal(attempts(), before);
  assert.doesNotMatch(view.document.body.textContent, /haven’t submitted|payment confirmed/i);
  assert.ok(view.button("Return to checkout").disabled);
  await act(async () => view.document.querySelector("input")!.click());
  await act(async () => view.button("Return to checkout").click());
  assert.ok(view.frame());
  assert.equal(attempts(), before + 1);
  assert.equal(checkoutCheckpoint(), "visit");
});
