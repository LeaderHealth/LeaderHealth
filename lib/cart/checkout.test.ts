import assert from "node:assert/strict";
import { test } from "node:test";
import { cartItemFromSlug } from "./items";
import { CHECKOUT_PAID_MESSAGE, paymentListener } from "./settled";
import { syncCheckout } from "./sync";

const src = "https://checkout.test/checkout?embed=1&ref=abc&utm_campaign=SAVE&product=old";
const line = cartItemFromSlug("men-trt-enclomiphene")!;
const id = line.clientProductId!.replace(/^.*_prod_/, "prod_");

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

test("only the active checkout frame's explicit paid message settles and redirects, once", (t) => {
  const frame = { src, contentWindow: {} } as HTMLIFrameElement;
  const portal = "https://myportal.leaderhealth.clinic/login";
  const paid = t.mock.fn();
  const receive = paymentListener(frame, paid);
  const event = {
    origin: new URL(src).origin, source: frame.contentWindow, data: { type: CHECKOUT_PAID_MESSAGE, url: portal },
  };
  for (const message of [
    { ...event, origin: "https://other.test" },
    { ...event, source: {} },
    { ...event, data: null },
    { ...event, data: { type: "checkout-loaded" } },
    { ...event, data: { url: portal } },
  ]) receive(message as MessageEvent);
  assert.equal(paid.mock.callCount(), 0);
  receive(event as MessageEvent);
  receive(event as MessageEvent);
  assert.equal(paid.mock.callCount(), 1);
  assert.deepEqual(paid.mock.calls[0].arguments, [portal]);
});

test("a valid payment with no usable portal link still confirms without redirecting", (t) => {
  for (const url of [null, "https://other.test/login"]) {
    const frame = { src, contentWindow: {} } as HTMLIFrameElement;
    const paid = t.mock.fn();
    paymentListener(frame, paid)({
      origin: new URL(src).origin, source: frame.contentWindow, data: { type: CHECKOUT_PAID_MESSAGE, url },
    } as MessageEvent);
    assert.deepEqual(paid.mock.calls[0].arguments, [null]);
  }
});
