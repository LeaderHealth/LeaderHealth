"use client";

import { useEffect, useRef, useState, type FocusEvent, type ReactNode } from "react";

const TONE = {
  ok: "bg-[#DDF0E4] text-[#1D6340]",
  warn: "bg-[#FAE3DB] text-[#9B2C1F]",
  plain: "bg-white text-ink",
  warm: "bg-[#FBF6EC] text-[#2A1714]",
};

function noticeDuration(message: string, tone: keyof typeof TONE = "ok", ms = 6000) {
  const reading = 4000 + message.length * 60 + (tone === "warn" ? 3000 : 0);
  return Math.min(Math.max(ms, reading), 16000);
}

export function TimedNotice({
  message,
  tone = "ok",
  ms = 6000,
  query,
  onDismiss,
  children,
  className = "",
}: {
  message: string;
  tone?: keyof typeof TONE;
  ms?: number;
  query?: string;
  onDismiss?: () => void;
  children?: ReactNode;
  className?: string;
}) {
  const [hidden, setHidden] = useState(false);
  const [seen, setSeen] = useState(message);
  const dismissRef = useRef(onDismiss);
  const barRef = useRef<HTMLSpanElement>(null);
  const held = useRef({ hover: false, focus: false });
  if (message !== seen) {
    setSeen(message);
    setHidden(false);
  }

  useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);

  const duration = noticeDuration(message, tone, ms);

  useEffect(() => {
    if (!message || hidden) return;
    const stepped = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let left = duration;
    let last = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      if (!held.current.hover && !held.current.focus && !document.hidden) left -= Math.min(now - last, 100);
      last = now;
      const shown = stepped ? Math.ceil(left / 1000) * 1000 : left;
      if (barRef.current) barRef.current.style.transform = `scaleX(${Math.max(shown, 0) / duration})`;
      if (left <= 0) {
        setHidden(true);
        clearQuery(query);
        dismissRef.current?.();
        return;
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [message, hidden, duration, query]);

  if (!message || hidden) return null;

  function close() {
    setHidden(true);
    clearQuery(query);
    dismissRef.current?.();
  }

  function blur(event: FocusEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) held.current.focus = false;
  }

  return (
    <div
      role={tone === "warn" ? "alert" : "status"}
      onPointerEnter={() => (held.current.hover = true)}
      onPointerLeave={() => (held.current.hover = false)}
      onFocus={() => (held.current.focus = true)}
      onBlur={blur}
      className={`relative flex items-center gap-3 overflow-hidden rounded-[14px] py-2 pr-2 pl-4 text-[15px] font-medium ${TONE[tone]} ${className}`}
    >
      <span className="min-w-0 flex-1 py-1">{children ?? message}</span>
      <button
        type="button"
        onClick={close}
        className="inline-flex h-9 shrink-0 cursor-pointer items-center rounded-full px-3.5 text-sm font-semibold transition-colors hover:bg-ink/[0.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
      >
        Dismiss
      </button>
      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[3px] bg-current opacity-20" />
      <span ref={barRef} aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[3px] origin-left bg-current opacity-55" />
    </div>
  );
}

function clearQuery(query: string | undefined) {
  if (!query || typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has(query)) return;
  url.searchParams.delete(query);
  const next = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState(window.history.state, "", next);
}
