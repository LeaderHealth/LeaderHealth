"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { useDashboardSplashReady } from "./WelcomeArrival";
import type { TourStep } from "@/lib/affiliate/feature-tour";
import { TOUR_OPEN_EVENT, TOUR_RESTART_EVENT, TOUR_SECTION_EVENT, TOUR_SECTION_STORAGE, type TourSectionDetail } from "@/lib/affiliate/tour-signal";

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

function visibleTarget(key: string) {
  const nodes = document.querySelectorAll<HTMLElement>(`[data-tour="${CSS.escape(key)}"]`);
  for (const node of nodes) {
    const box = node.getBoundingClientRect();
    if (box.width > 0 && box.height > 0) return box;
  }
  return null;
}

function cardPosition(rect: DOMRect, height: number) {
  const margin = 16;
  const width = Math.min(420, window.innerWidth - margin * 2);
  let left = rect.right + margin;
  if (left + width > window.innerWidth - margin) left = Math.max(margin, rect.left - width - margin);
  let top = rect.top;
  if (top + height > window.innerHeight - margin) top = Math.max(margin, window.innerHeight - height - margin);
  return { top, left, width };
}

function rememberSection(detail: TourSectionDetail) {
  try {
    sessionStorage.setItem(TOUR_SECTION_STORAGE, JSON.stringify(detail));
  } catch {
    /* storage can be blocked */
  }
}

function forgetSection() {
  try {
    sessionStorage.removeItem(TOUR_SECTION_STORAGE);
  } catch {
    /* storage can be blocked */
  }
}

export function useTourMediaPaused() {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const sync = () => setPaused(document.documentElement.dataset.tourOpen === "1");
    sync();
    window.addEventListener(TOUR_OPEN_EVENT, sync);
    return () => window.removeEventListener(TOUR_OPEN_EVENT, sync);
  }, []);
  return paused;
}

export function FeatureTour({
  steps,
  finish,
}: {
  steps: TourStep[];
  finish: () => Promise<{ ok: boolean }>;
}) {
  const ready = useDashboardSplashReady();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [place, setPlace] = useState<{ top: number; left: number; width: number } | null>(null);
  const [mounted, setMounted] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<() => void>(() => {});
  const titleId = useId();
  const step = steps[index];

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    function onRestart() {
      setOpen(true);
      setIndex(0);
    }
    window.addEventListener(TOUR_RESTART_EVENT, onRestart);
    return () => window.removeEventListener(TOUR_RESTART_EVENT, onRestart);
  }, []);

  useEffect(() => () => forgetSection(), []);

  async function closeTour() {
    if (saving) return;
    setSaving(true);
    try {
      const result = await finish();
      if (result.ok) {
        forgetSection();
        setOpen(false);
      }
    } catch {
      /* The tour stays up so it can be retried. */
    } finally {
      setSaving(false);
    }
  }
  useEffect(() => {
    closeRef.current = () => {
      void closeTour();
    };
  });

  useEffect(() => {
    if (!mounted || !ready || !open || !step || saving) return;
    if (pathname !== step.href) {
      router.push(step.href);
      return;
    }
    const detail = { href: step.href, section: step.section ?? "" };
    rememberSection(detail);
    window.dispatchEvent(new CustomEvent<TourSectionDetail>(TOUR_SECTION_EVENT, { detail }));
  }, [mounted, ready, open, step, pathname, router, saving]);

  useEffect(() => {
    if (open) document.documentElement.dataset.tourOpen = "1";
    else delete document.documentElement.dataset.tourOpen;
    window.dispatchEvent(new Event(TOUR_OPEN_EVENT));
    return () => {
      delete document.documentElement.dataset.tourOpen;
      window.dispatchEvent(new Event(TOUR_OPEN_EVENT));
    };
  }, [open]);

  useEffect(() => {
    if (!mounted || !ready || !open || !step) return;
    const dialog = dialogRef.current;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab" || !dialog) return;
      const items = [...dialog.querySelectorAll<HTMLElement>("button:not(:disabled)")];
      if (items.length === 0) return;
      const first = items[0];
      const lastItem = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault();
        first.focus();
      }
    }
    function onFocus(event: FocusEvent) {
      const target = event.target;
      if (!dialog || !(target instanceof Node) || dialog.contains(target)) return;
      if (target instanceof Element && target.closest("[data-account-action]")) return;
      dialog.querySelector<HTMLElement>("[data-tour-next]")?.focus();
    }
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("focusin", onFocus);
    };
  }, [mounted, ready, open, index, step]);

  useEffect(() => {
    if (!mounted || !ready || !open || !step) return;
    function measure() {
      const next = visibleTarget(step.key);
      setRect(next);
      const height = dialogRef.current?.offsetHeight ?? 280;
      setPlace(next ? cardPosition(next, height) : null);
    }
    measure();
    const frame = window.requestAnimationFrame(measure);
    const again = window.setTimeout(measure, 350);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(again);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [mounted, ready, open, step, pathname]);

  if (!mounted || !ready || !open || !step) return null;
  const last = index === steps.length - 1;

  return createPortal(
    <div className="fixed inset-0 z-[78]">
      {rect ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed rounded-full ring-2 ring-white"
          style={{
            top: rect.top - 4,
            left: rect.left - 4,
            width: rect.width + 8,
            height: rect.height + 8,
            boxShadow: "0 0 0 9999px rgba(51, 19, 15, 0.45)",
          }}
        />
      ) : (
        <div aria-hidden="true" className="absolute inset-0 bg-ink/45" />
      )}
      <div className="absolute inset-0" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={place ? "fixed" : "absolute top-1/2 left-1/2 w-[min(26rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2"}
        style={place ? { top: place.top, left: place.left, width: place.width } : undefined}
      >
        <div className="max-h-[calc(100vh-2rem)] overflow-y-auto rounded-[28px] bg-white p-5 shadow-[0_18px_50px_-12px_rgba(43,24,21,0.35)]">
          <p className="text-sm text-brown">
            {index + 1} of {steps.length}
          </p>
          <h2 id={titleId} className="mt-1 text-2xl font-medium text-ink">
            {step.title}
          </h2>
          <p className="mt-2 text-sm leading-6 text-brown">{step.body}</p>
          {step.points.length > 0 ? (
            <ul className="mt-3 list-disc space-y-1.5 pl-4 text-sm leading-5 text-brown">
              {step.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          ) : null}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <button type="button" className={`text-sm text-brown underline underline-offset-4 ${focusRing}`} disabled={saving} onClick={() => void closeTour()}>
              Skip
            </button>
            <div className="flex gap-2">
              {index > 0 ? (
                <button
                  type="button"
                  className={`inline-flex h-11 items-center rounded-full border border-ink/20 bg-white px-4 text-sm font-medium text-ink ${focusRing}`}
                  disabled={saving}
                  onClick={() => setIndex((current) => current - 1)}
                >
                  Back
                </button>
              ) : null}
              <button
                type="button"
                data-tour-next
                className={`inline-flex h-11 items-center rounded-full bg-ink px-4 text-sm font-medium text-white hover:bg-brown disabled:opacity-60 ${focusRing}`}
                disabled={saving}
                onClick={() => {
                  if (last) void closeTour();
                  else setIndex((current) => current + 1);
                }}
              >
                {last ? "Done" : "Next"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
