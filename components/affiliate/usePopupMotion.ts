"use client";

import { useLayoutEffect, useState, type RefObject } from "react";

const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const EASE_IN = "cubic-bezier(0.4, 0, 1, 1)";

const KINDS = {
  dialog: { from: "translateY(12px) scale(0.97)", to: "translateY(8px) scale(0.98)", enter: 280, exit: 180 },
  menu: { from: "translateY(-4px) scale(0.98)", to: "translateY(-4px) scale(0.98)", enter: 180, exit: 120 },
  menuUp: { from: "translateY(4px) scale(0.98)", to: "translateY(4px) scale(0.98)", enter: 180, exit: 120 },
} as const;

export type PopupKind = keyof typeof KINDS;

function reducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function enter(element: HTMLElement | null | undefined, kind: PopupKind) {
  const motion = KINDS[kind];
  return element?.animate([{ opacity: 0, transform: motion.from }, { opacity: 1, transform: "none" }], { duration: motion.enter, easing: EASE_OUT });
}

/** Entrance only, for pop-ups that swap in place of other content. */
export function usePopupEnter(active: boolean, panelRef: RefObject<HTMLElement | null>, kind: PopupKind = "menu") {
  useLayoutEffect(() => {
    if (!active || reducedMotion()) return;
    const animation = enter(panelRef.current, kind);
    return () => animation?.cancel();
  }, [active, kind, panelRef]);
}

/** Keeps a pop-up mounted through its exit animation; render the pop-up while this returns true. */
export function usePopupMotion(
  open: boolean,
  panelRef: RefObject<HTMLElement | null>,
  { kind = "dialog", backdropRef }: { kind?: PopupKind; backdropRef?: RefObject<HTMLElement | null> } = {},
) {
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);
  if (!open && shown && reducedMotion()) setShown(false);

  useLayoutEffect(() => {
    if (!shown || reducedMotion()) return;
    const panel = panelRef.current;
    const backdrop = backdropRef?.current;
    const motion = KINDS[kind];
    if (open) {
      const animations = [
        enter(panel, kind),
        backdrop?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: motion.enter, easing: EASE_OUT }),
      ];
      return () => animations.forEach((animation) => animation?.cancel());
    }
    if (!panel) {
      setShown(false);
      return;
    }
    const exit = panel.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: motion.to }], { duration: motion.exit, easing: EASE_IN, fill: "forwards" });
    const fade = backdrop?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: motion.exit, easing: EASE_IN, fill: "forwards" });
    exit.onfinish = () => setShown(false);
    return () => {
      exit.onfinish = null;
      exit.cancel();
      fade?.cancel();
    };
  }, [open, shown, kind, panelRef, backdropRef]);

  return shown;
}
