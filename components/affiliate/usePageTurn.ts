"use client";

import { useLayoutEffect, useRef } from "react";

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

export function usePageTurn(pageKey: string) {
  const rowsRef = useRef<HTMLDivElement | null>(null);
  const turn = useRef<{ direction: number; height: number } | null>(null);
  const lastKey = useRef(pageKey);

  useLayoutEffect(() => {
    if (lastKey.current === pageKey) return;
    lastKey.current = pageKey;
    const pending = turn.current;
    turn.current = null;
    const rows = rowsRef.current;
    if (!rows || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const shift = pending ? `translateX(${pending.direction * 28}px)` : "translateY(10px)";
    Array.from(rows.children).forEach((row, index) => {
      row.animate([{ opacity: 0, transform: shift }, { opacity: 1, transform: "none" }], { duration: 340, delay: index * 40, easing: EASE, fill: "backwards" });
    });
    const height = rows.offsetHeight;
    if (pending && pending.height && pending.height !== height) {
      rows.animate([{ height: `${pending.height}px`, overflow: "hidden" }, { height: `${height}px`, overflow: "hidden" }], { duration: 300, easing: EASE });
    }
  }, [pageKey]);

  return {
    rowsRef,
    markTurn(direction: number) {
      turn.current = { direction, height: rowsRef.current?.offsetHeight ?? 0 };
    },
  };
}
