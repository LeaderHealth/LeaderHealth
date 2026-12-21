"use client";

import { useEffect, useRef, useSyncExternalStore, type RefObject } from "react";

type JumpSource = {
  id: string;
  label: string;
  href?: string;
  badge?: number;
  disabled?: boolean;
  hint?: string;
  tour?: string;
};

export type SectionJumpItem = {
  id: string;
  label: string;
  href?: string;
  badge?: number;
  disabled?: boolean;
  hint?: string;
  tour?: string;
  current: boolean;
};

type Entry = { id: string; label: string; items: SectionJumpItem[]; generation: number };

let entry: Entry | null = null;
let generation = 0;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function sameItems(left: readonly SectionJumpItem[], right: readonly SectionJumpItem[]) {
  if (left.length !== right.length) return false;
  return left.every((item, index) => {
    const other = right[index];
    return item.id === other.id && item.label === other.label && item.href === other.href && item.badge === other.badge && item.disabled === other.disabled && item.current === other.current && item.tour === other.tour;
  });
}

export function setSectionJump(id: string, next: { label: string; items: SectionJumpItem[] } | null) {
  if (!next) {
    if (entry?.id !== id) return generation;
    entry = null;
    emit();
    return generation;
  }
  if (entry && entry.id === id && entry.label === next.label && sameItems(entry.items, next.items)) return entry.generation;
  generation += 1;
  entry = { id, label: next.label, items: next.items, generation };
  emit();
  return generation;
}

function clearSectionJump(id: string, published: number) {
  if (!entry || entry.id !== id || entry.generation !== published) return;
  entry = null;
  emit();
}

export function useSectionJump() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => entry,
    () => null,
  );
}

export function useRegisterSectionJump(jump: boolean, label: string, items: readonly JumpSource[], shownId: string | undefined, rootRef: RefObject<HTMLElement | null>) {
  const signature = `${shownId}|${items.map((item) => `${item.id}:${item.label}:${item.href ?? ""}:${item.badge ?? ""}:${item.disabled ? 1 : 0}:${item.tour ?? ""}`).join("|")}`;
  const token = useRef(0);
  useEffect(() => {
    if (!jump) return;
    const root = rootRef.current;
    if (!root) return;
    const owner = token;
    const mine = ++owner.current;
    let published = 0;
    const sync = () => {
      const box = root.getBoundingClientRect();
      const buried = Boolean(root.closest("[inert]")) || box.height < 1;
      const usable = items.filter((item) => !item.disabled && item.href);
      if (buried || usable.length < 2) {
        setSectionJump(label, null);
        return;
      }
      published = setSectionJump(label, {
        label,
        items: items.map((item) => ({
          id: item.id,
          label: item.label,
          href: item.href,
          badge: item.badge,
          disabled: item.disabled,
          hint: item.hint,
          tour: item.tour,
          current: item.id === shownId,
        })),
      });
    };
    sync();
    const resize = new ResizeObserver(sync);
    resize.observe(root);
    const attributes = new MutationObserver(sync);
    let node: Node | null = root;
    while (node instanceof HTMLElement) {
      attributes.observe(node, { attributes: true, attributeFilter: ["inert"] });
      node = node.parentElement;
    }
    return () => {
      resize.disconnect();
      attributes.disconnect();
      const captured = published;
      queueMicrotask(() => {
        if (owner.current !== mine) return;
        clearSectionJump(label, captured);
      });
    };
  }, [jump, label, signature, rootRef, items, shownId]);
}
