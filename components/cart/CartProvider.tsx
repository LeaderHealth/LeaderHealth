"use client";

import { createContext, useCallback, useContext, useMemo, useState, useSyncExternalStore } from "react";
import { isSellableLine, UNAVAILABLE_TREATMENT } from "@/lib/cart/items";
import { cartRuleIssue } from "@/lib/cart/rules";
import { createCartStore } from "@/lib/cart/session";
import { cartCount, cartSubtotal, type CartItem } from "@/lib/cart/types";

const { subscribe, getSnapshot: getCartSnapshot, getServerSnapshot, commit: commitCart } = createCartStore();

type CartContextValue = {
  items: CartItem[];
  count: number;
  subtotal: number;
  ready: boolean;
  expired: boolean;
  panelNotice: string | null;
  isOpen: boolean;
  rejection: string | null;
  openCart: () => void;
  closeCart: () => void;
  addItem: (item: CartItem, options?: { open?: boolean }) => void;
  removeItem: (id: string) => void;
  setQuantity: (id: string, quantity: number) => void;
  clear: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { items, ready, expired, panelNotice } = useSyncExternalStore(subscribe, getCartSnapshot, getServerSnapshot);
  const [isOpen, setIsOpen] = useState(false);
  const [rejection, setRejection] = useState<string | null>(null);

  const addItem = useCallback((item: CartItem, options?: { open?: boolean }) => {
    if (!isSellableLine(item)) {
      setRejection(UNAVAILABLE_TREATMENT);
      if (options?.open !== false) setIsOpen(true);
      return;
    }
    const current = getCartSnapshot().items;
    const existing = current.find((entry) => entry.id === item.id);
    const next = existing
      ? current.map((entry) =>
          entry.id === item.id
            ? {
                ...entry,
                quantity: entry.quantity + (item.quantity || 1),
                clientProductId: item.clientProductId ?? entry.clientProductId,
              }
            : entry,
        )
      : [...current, { ...item, quantity: item.quantity || 1 }];
    const issue = cartRuleIssue(next);
    if (issue) {
      setRejection(issue);
      if (options?.open !== false) setIsOpen(true);
      return;
    }
    setRejection(null);
    commitCart(next);
    if (options?.open !== false) setIsOpen(true);
  }, []);

  const removeItem = useCallback((id: string) => {
    setRejection(null);
    commitCart(getCartSnapshot().items.filter((item) => item.id !== id));
  }, []);

  const setQuantity = useCallback((id: string, quantity: number) => {
    const current = getCartSnapshot().items;
    if (quantity < 1) {
      setRejection(null);
      commitCart(current.filter((item) => item.id !== id));
      return;
    }
    const next = current.map((item) => (item.id === id ? { ...item, quantity } : item));
    const issue = cartRuleIssue(next);
    if (issue) {
      setRejection(issue);
      return;
    }
    setRejection(null);
    commitCart(next);
  }, []);

  const clear = useCallback(() => {
    setRejection(null);
    commitCart([]);
  }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      count: cartCount(items),
      subtotal: cartSubtotal(items),
      ready,
      expired,
      panelNotice: expired ? null : panelNotice,
      isOpen,
      rejection: expired ? null : rejection,
      openCart: () => setIsOpen(true),
      closeCart: () => setIsOpen(false),
      addItem,
      removeItem,
      setQuantity,
      clear,
    }),
    [items, ready, expired, panelNotice, isOpen, rejection, addItem, removeItem, setQuantity, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within CartProvider");
  }
  return context;
}
