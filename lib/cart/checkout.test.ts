import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SuccessView } from "@/app/checkout/success/SuccessView";
import { labProductAliases } from "@/lib/content/products";
import { PORTAL_URL } from "@/lib/content/site";
import { cartItemFromSlug } from "./items";
import { checkoutCheckpoint, PORTAL_HANDOFF_MESSAGE, portalListener, setCheckoutCheckpoint } from "./settled";
import { cartOnlySrc, checkoutIntent, linkedItemName, syncCheckout } from "./sync";

const line = cartItemFromSlug("men-trt-enclomiphene")!;
const id = line.clientProductId!.replace(/^.*_prod_/, "prod_");
const src = `https://checkout.test/checkout?embed=1&ref=abc&utm_campaign=SAVE&product=${id}`;

test("sync rejects stale quantities, failed requests, mismatched and incomplete summaries before retry", async (t) => {
  const signal = new AbortController().signal;
  const responses = [
    new Error("offline"),
    Response.json({ ok: true, url: `/checkout?product=${id}` }, { status: 503 }),
    Response.json({ ok: false }),
    Response.json({ ok: true, url: "/checkout" }),
    Response.json({ ok: true, url: "/checkout?product=other" }),
    Response.json({ ok: true, url: `/checkout?product=${id}&product=${id}` }),
    Response.json({ ok: true, url: `/checkout?product=${id}` }),
  ];
  const network = t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "/api/cart/checkout");
    assert.equal(init.signal, signal);
    assert.deepEqual(JSON.parse(String(init.body)).items, [{
      slug: line.slug, name: line.name, quantity: 1, clientProductId: line.clientProductId,
    }]);
    const response = responses.shift();
    if (response instanceof Error) throw response;
    return response;
  });
  await assert.rejects(syncCheckout([{ ...line, quantity: 2 }], src, signal));
  assert.equal(network.mock.callCount(), 0);
  const failures = responses.length - 1;
  for (let i = 0; i < failures; i++) {
    await assert.rejects(syncCheckout([line], src, signal));
  }
  const frame = new URL(await syncCheckout([line], src, signal));
  assert.equal(frame.origin, "https://checkout.test");
  assert.deepEqual(frame.searchParams.getAll("product"), [id]);
  assert.equal(frame.searchParams.get("ref"), "abc");
  assert.equal(frame.searchParams.get("utm_campaign"), "SAVE");
  assert.equal(frame.searchParams.get("embed"), "1");
});

test("a newly resolved campaign fills an empty handoff without overriding an explicit referral", async (t) => {
  const url = `/checkout?product=${id}&ref=xyz&utm_source=xyz&utm_medium=affiliate&utm_campaign=TRIAL`;
  t.mock.method(globalThis, "fetch", async () => Response.json({ ok: true, url }));
  const signal = new AbortController().signal;
  const fresh = new URL(await syncCheckout([line], "https://checkout.test/checkout?embed=1", signal));
  assert.equal(fresh.searchParams.get("ref"), "xyz");
  assert.equal(fresh.searchParams.get("utm_campaign"), "TRIAL");
  const existing = new URL(await syncCheckout([line], src, signal));
  assert.equal(existing.searchParams.get("ref"), "abc");
  assert.equal(existing.searchParams.get("utm_campaign"), "SAVE");
});

test("a different direct product requires a choice; cart=1 still uses the saved selection", async (t) => {
  const lab = cartItemFromSlug("labs-complete-panel", "For Women")!;
  const labId = lab.clientProductId!;
  const link = `https://checkout.test/checkout?embed=1&product=${labId}&ref=lab&utm_source=lab&utm_campaign=LAB`;
  assert.equal(linkedItemName(labId), "Complete Lab · For Women");
  assert.equal(linkedItemName(id), "Enclomiphene");
  assert.equal(checkoutIntent([labId], false, [line]), "choose");
  assert.equal(checkoutIntent([labId], false, [lab, line]), "choose");
  assert.equal(checkoutIntent([labId], true, [line]), "cart-only");
  assert.equal(checkoutIntent([labId], true, []), "cart-only");
  assert.equal(checkoutIntent([labId], false, []), "link");
  assert.equal(checkoutIntent([labId], false, [cartItemFromSlug("labs-complete-panel", "For Men")!]), "choose");
  const alias = Object.keys(labProductAliases).find((key) => labProductAliases[key] === labId)!;
  assert.equal(checkoutIntent([alias, id], false, [line, lab]), "cart");
  assert.equal(checkoutIntent([id], false, [{ ...line, quantity: 2 }]), "choose");
  assert.equal(cartOnlySrc(link), "https://checkout.test/checkout?embed=1");
  t.mock.method(globalThis, "fetch", async () => Response.json({
    ok: true, url: `/checkout?product=${id}&ref=cart&utm_source=cart&utm_campaign=SAVED`,
  }));
  const frame = new URL(await syncCheckout([line], link, new AbortController().signal));
  assert.deepEqual(frame.searchParams.getAll("product"), [id]);
  assert.equal(frame.searchParams.get("ref"), "cart");
  assert.equal(frame.searchParams.get("utm_campaign"), "SAVED");
});

test("the legacy paid event only hands off to the portal, once and only from the active checkout", (t) => {
  const frame = { src, contentWindow: {} } as HTMLIFrameElement;
  const portal = "https://myportal.leaderhealth.clinic/login";
  const handoff = t.mock.fn();
  const receive = portalListener(frame, handoff);
  const event = {
    origin: new URL(src).origin, source: frame.contentWindow, data: { type: PORTAL_HANDOFF_MESSAGE, url: portal },
  };
  for (const message of [
    { ...event, origin: "https://other.test" },
    { ...event, source: {} },
    { ...event, data: null },
    { ...event, data: { type: "checkout-loaded" } },
    { ...event, data: { url: portal } },
  ]) receive(message as MessageEvent);
  assert.equal(handoff.mock.callCount(), 0);
  receive(event as MessageEvent);
  receive(event as MessageEvent);
  assert.equal(handoff.mock.callCount(), 1);
  assert.deepEqual(handoff.mock.calls[0].arguments, [portal]);
});

test("a missing or invalid portal link leaves the order unconfirmed without redirecting", (t) => {
  for (const url of [null, "https://other.test/login"]) {
    const frame = { src, contentWindow: {} } as HTMLIFrameElement;
    const handoff = t.mock.fn();
    portalListener(frame, handoff)({
      origin: new URL(src).origin, source: frame.contentWindow, data: { type: PORTAL_HANDOFF_MESSAGE, url },
    } as MessageEvent);
    assert.deepEqual(handoff.mock.calls[0].arguments, [null]);
  }
});

test("a handoff survives a failed storage write before portal navigation and cannot be downgraded by a visit", (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  t.after(() => {
    setCheckoutCheckpoint(null);
    if (original) Object.defineProperty(globalThis, "sessionStorage", original);
    else Reflect.deleteProperty(globalThis, "sessionStorage");
  });
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
    getItem: () => "visit",
    setItem: () => { throw new Error("storage full"); },
    removeItem: () => {},
  } });
  setCheckoutCheckpoint(null);
  const frame = { src, contentWindow: {} } as HTMLIFrameElement;
  const navigate = t.mock.fn(() => assert.equal(checkoutCheckpoint(), "handoff"));
  portalListener(frame, navigate)({
    origin: new URL(src).origin, source: frame.contentWindow, data: { type: PORTAL_HANDOFF_MESSAGE, url: PORTAL_URL },
  } as MessageEvent);
  assert.equal(navigate.mock.callCount(), 1);
  setCheckoutCheckpoint("visit");
  assert.equal(checkoutCheckpoint(), "handoff");
});

test("the success URL never claims payment or reveals a stale receipt, even with a stored charged order", (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "sessionStorage", original);
    else Reflect.deleteProperty(globalThis, "sessionStorage");
  });
  const previous = JSON.stringify({
    charged: true, orderId: "old-order", email: "previous@example.test", magicLink: `${PORTAL_URL}?token=previous`,
  });
  for (const raw of [null, previous]) {
    const getItem = t.mock.fn(() => raw);
    Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: { getItem } });
    const html = renderToStaticMarkup(createElement(SuccessView));
    assert.match(html, /Check your order status/);
    assert.ok(html.includes(`href="${PORTAL_URL}"`));
    assert.doesNotMatch(html, /order received|received payment|payment confirmed|old-order|previous/i);
    assert.equal(getItem.mock.callCount(), 0);
  }
});
