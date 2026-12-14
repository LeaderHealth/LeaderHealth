import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { cartItemFromSlug } from "./items";
import { createCartStore } from "./session";

const key = "lh-cart-v1";
const item = cartItemFromSlug("weight-loss-semaglutide")!;
const minute = 60_000;

function storage() {
  const data = new Map<string, string>();
  return {
    getItem: (name: string) => data.get(name) ?? null,
    setItem: (name: string, value: string) => data.set(name, value),
    removeItem: (name: string) => data.delete(name),
  };
}

beforeEach((t) => {
  assert.ok("mock" in t);
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.now() });
  const globals = {
    window: new EventTarget(),
    document: new EventTarget(),
    localStorage: storage(),
    sessionStorage: storage(),
  };
  for (const [name, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
});

test("discards legacy carts, saves only to the tab, and clears the key on payment or removal", () => {
  localStorage.setItem(key, JSON.stringify([item]));
  localStorage.setItem("lh-a11y", "keep");
  const cart = createCartStore();
  assert.equal(cart.getServerSnapshot().ready, false);
  cart.subscribe(() => {});
  assert.deepEqual(cart.getSnapshot().items, []);
  assert.equal(localStorage.getItem("lh-a11y"), "keep");
  cart.commit([item]);
  assert.equal(localStorage.getItem(key), null);
  assert.deepEqual(JSON.parse(sessionStorage.getItem(key)!).items, [item]);
  cart.commit([]);
  assert.equal(sessionStorage.getItem(key), null);
  assert.equal(cart.getSnapshot().expired, false);
});

test("development defaults to one minute; deployed builds always allow 30 minutes", (t) => {
  const cart = createCartStore();
  cart.subscribe(() => {});
  cart.commit([item]);
  const minutes = process.env.NODE_ENV === "development" ? 1 : 30;
  t.mock.timers.tick(minutes * minute - 1);
  assert.equal(cart.getSnapshot().items.length, 1);
  t.mock.timers.tick(1);
  assert.equal(cart.getSnapshot().expired, true);
});

test("same-tab reload restores only available products without extending the deadline", (t) => {
  const cart = createCartStore(minute);
  const unsubscribe = cart.subscribe(() => {});
  cart.commit([item, { ...item, slug: "no-longer-listed" }]);
  t.mock.timers.tick(45_000);
  unsubscribe();
  const reloaded = createCartStore(minute);
  reloaded.subscribe(() => {});
  assert.deepEqual(reloaded.getSnapshot().items, [item]);
  t.mock.timers.tick(15_000);
  assert.deepEqual(reloaded.getSnapshot().items, []);
  assert.equal(reloaded.getSnapshot().expired, true);
  assert.equal(sessionStorage.getItem(key), null);
});

test("interaction restarts the idle period; expiry notifies subscribers", (t) => {
  const cart = createCartStore(minute);
  const notify = t.mock.fn();
  cart.subscribe(notify);
  cart.commit([item]);
  t.mock.timers.tick(45_000);
  window.dispatchEvent(new Event("keydown"));
  t.mock.timers.tick(30_000);
  assert.equal(cart.getSnapshot().items.length, 1);
  const calls = notify.mock.callCount();
  t.mock.timers.tick(30_000);
  assert.equal(notify.mock.callCount(), calls + 1);
  assert.equal(sessionStorage.getItem(key), null);
});

test("a suspended tab cannot revive an overdue cart on first interaction", (t) => {
  const cart = createCartStore(minute);
  cart.subscribe(() => {});
  cart.commit([item]);
  t.mock.timers.setTime(Date.now() + minute + 1);
  window.dispatchEvent(new Event("pointerdown"));
  assert.equal(cart.getSnapshot().expired, true);
  assert.equal(sessionStorage.getItem(key), null);
});

test("restoring a cached page after payment does not resurrect the old cart", () => {
  const cart = createCartStore();
  cart.subscribe(() => {});
  cart.commit([item]);
  sessionStorage.removeItem(key);
  window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
  assert.deepEqual(cart.getSnapshot().items, []);
});

test("invalid and expired sessions are removed before display", () => {
  for (const raw of ["{", JSON.stringify([item]), JSON.stringify({ items: [item], lastActivity: Date.now() - minute })]) {
    sessionStorage.setItem(key, raw);
    const cart = createCartStore(minute);
    const unsubscribe = cart.subscribe(() => {});
    assert.deepEqual(cart.getSnapshot().items, []);
    assert.equal(sessionStorage.getItem(key), null);
    unsubscribe();
  }
});

test("the in-memory cart still works and expires when browser storage is blocked", (t) => {
  for (const name of ["localStorage", "sessionStorage"]) {
    Object.defineProperty(globalThis, name, { configurable: true, get() { throw new Error("blocked"); } });
  }
  const cart = createCartStore(minute);
  cart.subscribe(() => {});
  cart.commit([item]);
  assert.deepEqual(cart.getSnapshot().items, [item]);
  t.mock.timers.tick(minute);
  assert.equal(cart.getSnapshot().expired, true);
});
