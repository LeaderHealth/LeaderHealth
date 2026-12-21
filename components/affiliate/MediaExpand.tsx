"use client";

import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePopupMotion } from "./usePopupMotion";
import { useTourMediaPaused } from "./FeatureTour";

export function MediaPreview({
  src,
  media,
  className,
  preload = "metadata",
  priority = false,
}: {
  src: string;
  media: "photo" | "video";
  className: string;
  preload?: "none" | "metadata";
  priority?: boolean;
}) {
  const paused = useTourMediaPaused();
  const [failed, setFailed] = useState(false);
  if (paused || failed) return <span className={`grid place-items-center bg-[#E8DEDC] text-[10px] text-brown ${className}`}>{failed ? "File" : ""}</span>;
  if (media === "video") {
    return <video src={src} muted playsInline preload={preload} fetchPriority={priority ? "high" : "low"} onError={() => setFailed(true)} className={`pointer-events-none ${className}`} />;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" fetchPriority={priority ? "high" : "low"} loading={priority ? "eager" : "lazy"} onError={() => setFailed(true)} className={className} />
  );
}

export function MediaExpand({
  src,
  media,
  label,
  className,
  missing = "This file was not saved with the post.",
  children,
}: {
  src: string;
  media: "photo" | "video";
  label: string;
  className?: string;
  missing?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLButtonElement>(null);
  const mounted = usePopupMotion(open, dialogRef, { backdropRef });

  function openMedia() {
    document.body.style.overflow = "hidden";
    setOpen(true);
  }

  function closeMedia() {
    document.body.style.overflow = "";
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        aria-label={`Expand ${label}`}
        onClick={openMedia}
        className={className ?? "inline-flex shrink-0 cursor-zoom-in rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"}
      >
        {children}
      </button>
      {mounted
        ? createPortal(
            <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 sm:p-8" onKeyDown={(event) => { if (event.key === "Escape") closeMedia(); }}>
              <button ref={backdropRef} type="button" aria-label="Close expanded media" className="absolute inset-0 bg-ink/80" onClick={closeMedia} />
              <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={label} className="relative z-10 flex max-h-[90dvh] max-w-[min(100%,56rem)] items-center justify-center">
                <button
                  type="button"
                  aria-label="Close"
                  autoFocus
                  onClick={closeMedia}
                  className="absolute -top-3 right-0 grid size-9 place-items-center rounded-full bg-white text-ink shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:-right-3"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <path d="M6 6l12 12" />
                    <path d="M18 6L6 18" />
                  </svg>
                </button>
                {broken ? (
                  <p className="rounded-2xl bg-white px-6 py-8 text-sm text-ink">{missing}</p>
                ) : media === "video" ? (
                  <video src={src} controls autoPlay playsInline onError={() => setBroken(true)} className="max-h-[85dvh] max-w-full rounded-2xl bg-black" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={src} alt={label} onError={() => setBroken(true)} className="max-h-[85dvh] w-auto max-w-full rounded-2xl object-contain" />
                )}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
