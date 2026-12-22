import {
  currentLabProductId,
  labPanelChangeNote,
} from "@/lib/content/products";
import type { CartItem } from "./types";

export function rewriteLabCartItem(item: CartItem): { item: CartItem; note: string | null } {
  if (!item.clientProductId) return { item, note: null };
  const nextId = currentLabProductId(item.clientProductId);
  const note = labPanelChangeNote(item.clientProductId);
  if (nextId === item.clientProductId) return { item, note: null };
  return { item: { ...item, clientProductId: nextId }, note };
}

export function rewriteLabCart(items: CartItem[]) {
  const notes: string[] = [];
  const next = items.map((item) => {
    const rewritten = rewriteLabCartItem(item);
    if (rewritten.note && !notes.includes(rewritten.note)) notes.push(rewritten.note);
    return rewritten.item;
  });
  return { items: next, notes };
}

export function rewriteCheckoutProductIds(product: string | string[] | undefined) {
  const ids = (Array.isArray(product) ? product : product ? [product] : []).filter(Boolean);
  const notes: string[] = [];
  const next = ids.map((id) => {
    const note = labPanelChangeNote(id);
    if (note && !notes.includes(note)) notes.push(note);
    return currentLabProductId(id);
  });
  return { ids: next, notes };
}
