"use client";

import Link from "next/link";
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { NavIcon, type NavIconName } from "./NavIcon";
import { beginSectionSwitch } from "./SlidingTabs";
import { useSectionJump, type SectionJumpItem } from "./section-jump";
import { usePopupMotion } from "./usePopupMotion";

export type AreaNavItem = {
  href: string;
  label: string;
  icon?: NavIconName;
  badge?: number;
  disabled?: boolean;
  hint?: string;
  active?: string[];
  tour?: string;
};

export function navItemCurrent(pathname: string, item: { href: string; active?: string[] }) {
  return pathname === item.href || Boolean(item.active?.includes(pathname));
}

export function AreaNav({
  label,
  items,
  origins,
  children,
}: {
  label: string;
  items: AreaNavItem[];
  origins?: Record<string, string>;
  children?: ReactNode;
}) {
  const pathname = usePathname();
  const from = useSearchParams().get("from");
  const router = useRouter();
  const [travel, setTravel] = useState<string | null>(null);
  const navPath = (from && origins?.[from]) || pathname;
  const currentHref = items.find((item) => !item.disabled && navItemCurrent(navPath, item))?.href ?? null;
  if (travel && travel === currentHref) setTravel(null);
  const shown = travel ?? currentHref;
  const prefetchKey = items.map((item) => (item.disabled ? "" : item.href)).join("|");

  useEffect(() => {
    for (const href of prefetchKey.split("|")) {
      if (href) router.prefetch(href, { kind: PrefetchKind.FULL });
    }
  }, [prefetchKey, router]);

  function follow(event: MouseEvent<HTMLAnchorElement>, item: AreaNavItem) {
    if (item.href === shown) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    beginSectionSwitch(item.href);
    setTravel(item.href);
  }

  return (
    <nav aria-label={label}>
      <MenuSwitch label={label} items={items} shown={shown} pathname={pathname} onFollow={follow} />
      <div className="hidden flex-col gap-4 rounded-[28px] bg-white p-3 sm:p-4 xl:flex">
        <div className="flex flex-col gap-2">
          {items.map((item) => (
            <NavLink key={item.href} item={item} current={shown === item.href} onFollow={follow} />
          ))}
        </div>
        {children}
      </div>
    </nav>
  );
}

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

function subscribeNothing() {
  return () => {};
}

function NavLink({
  item,
  current,
  onFollow,
}: {
  item: AreaNavItem;
  current: boolean;
  onFollow: (event: MouseEvent<HTMLAnchorElement>, item: AreaNavItem) => void;
}) {
  const className = `inline-flex min-h-11 w-auto items-center justify-between gap-2 rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors duration-[140ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${focusRing} ${
    item.disabled ? "cursor-not-allowed text-brown" : current ? "bg-ink text-white" : "text-ink hover:bg-background"
  }`;
  const content = (
    <span className="flex min-w-0 items-center gap-2">
      {item.icon ? <NavIcon name={item.icon} className="mr-1" /> : null}
      <span>{item.label}</span>
      {item.badge ? <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-white">{item.badge}</span> : null}
    </span>
  );
  if (item.disabled) {
    return (
      <span aria-disabled="true" title={item.hint} className={className}>
        {content}
      </span>
    );
  }
  return (
    <Link href={item.href} prefetch aria-current={current ? "page" : undefined} data-tour={item.tour} className={className} onClick={(event) => onFollow(event, item)}>
      {content}
    </Link>
  );
}

function MenuSwitch({
  label,
  items,
  shown,
  pathname,
  onFollow,
}: {
  label: string;
  items: AreaNavItem[];
  shown: string | null;
  pathname: string;
  onFollow: (event: MouseEvent<HTMLAnchorElement>, item: AreaNavItem) => void;
}) {
  const [menu, setMenu] = useState<"inline" | "float" | null>(null);
  const [openPath, setOpenPath] = useState(pathname);
  const [away, setAway] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const floatRef = useRef<HTMLButtonElement>(null);
  const floatWrapRef = useRef<HTMLDivElement>(null);
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const current = items.find((item) => item.href === shown) ?? items[0];
  const open = menu === "inline";
  const inlineMenuRef = useRef<HTMLDivElement>(null);
  const floatMenuRef = useRef<HTMLDivElement>(null);
  const inlineShown = usePopupMotion(open, inlineMenuRef, { kind: "menu" });
  const floatShown = usePopupMotion(menu === "float", floatMenuRef, { kind: "menuUp" });
  const sections = useSectionJump();
  const badges = items.reduce((sum, item) => sum + (item.badge ?? 0), 0);
  if (openPath !== pathname) {
    setOpenPath(pathname);
    setMenu(null);
  }
  if (!away && menu === "float") setMenu(null);

  useEffect(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const observer = new IntersectionObserver(([entry]) => setAway(!entry.isIntersecting && entry.boundingClientRect.top < 0));
    observer.observe(trigger);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!menu) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setMenu(null);
      (menu === "float" ? floatRef : triggerRef).current?.focus();
    }
    function onPointer(event: PointerEvent) {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !floatWrapRef.current?.contains(target)) setMenu(null);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [menu]);

  if (!current) return null;

  const floating = (
    <div
      ref={floatWrapRef}
      inert={!away}
      className={`fixed right-4 z-[66] max-[764px]:bottom-[max(0.5rem,env(safe-area-inset-bottom))] transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none min-[765px]:bottom-[max(1rem,env(safe-area-inset-bottom))] xl:hidden ${
        away ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"
      }`}
    >
      {floatShown ? (
        <MenuList
          ref={floatMenuRef}
          label={label}
          items={items}
          sections={sections?.items}
          currentHref={current.href}
          onFollow={onFollow}
          onClose={() => setMenu(null)}
          className={`absolute right-0 bottom-[calc(100%+0.75rem)] max-h-[calc(100dvh-7rem)] w-[calc(100vw-2rem)] origin-bottom-right overflow-y-auto sm:w-80 ${menu === "float" ? "" : "pointer-events-none"}`}
        />
      ) : null}
      <button
        ref={floatRef}
        type="button"
        className={`flex h-12 items-center gap-2.5 rounded-full bg-ink pr-5 pl-4 text-[15px] font-medium text-white shadow-[0_10px_28px_rgba(51,19,15,0.28)] ${focusRing}`}
        aria-haspopup="listbox"
        aria-expanded={menu === "float"}
        onClick={() => setMenu((value) => (value === "float" ? null : "float"))}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          {menu === "float" ? <path d="M6 9l6 6 6-6" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
        Menu
        <span className="sr-only">({current.label})</span>
        {badges ? <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-white">{badges}</span> : null}
      </button>
    </div>
  );

  return (
    <div ref={rootRef} className="relative xl:hidden">
      <button
        ref={triggerRef}
        type="button"
        className={`flex h-12 w-full items-center justify-between rounded-full bg-white pr-5 pl-5 text-base font-medium text-ink shadow-[0_1px_2px_rgba(51,19,15,0.06)] ${focusRing}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setMenu((value) => (value === "inline" ? null : "inline"))}
      >
        <span className="flex min-w-0 items-center gap-3">
          {current.icon ? <NavIcon name={current.icon} /> : null}
          <span className="truncate">{current.label}</span>
        </span>
        <svg
          width="14"
          height="14"
          viewBox="0 0 14 14"
          aria-hidden="true"
          className={`shrink-0 transition-transform duration-150 ease-out ${open ? "rotate-180" : ""}`}
        >
          <path d="M2.5 5.25 7 9.75l4.5-4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {inlineShown ? (
        <MenuList
          ref={inlineMenuRef}
          label={label}
          items={items}
          currentHref={current.href}
          onFollow={onFollow}
          onClose={() => setMenu(null)}
          className={`absolute top-[calc(100%+8px)] right-0 left-0 z-30 origin-top ${open ? "" : "pointer-events-none"}`}
        />
      ) : null}
      {mounted ? createPortal(floating, document.body) : null}
    </div>
  );
}

function MenuList({
  ref,
  label,
  items,
  sections,
  currentHref,
  onFollow,
  onClose,
  className,
}: {
  ref: RefObject<HTMLDivElement | null>;
  label: string;
  items: AreaNavItem[];
  sections?: SectionJumpItem[];
  currentHref: string;
  onFollow: (event: MouseEvent<HTMLAnchorElement>, item: AreaNavItem) => void;
  onClose: () => void;
  className: string;
}) {
  const sectionChoices = (sections ?? []).filter((item) => item.href);
  return (
    <div ref={ref} role="listbox" aria-label={label} className={`flex flex-col gap-1 rounded-[24px] bg-white p-2 shadow-[0_14px_36px_-8px_rgba(43,24,21,0.28)] ring-1 ring-ink/10 ${className}`}>
      {sectionChoices.length > 1 ? (
        <>
          {sectionChoices.map((item) => (
            <SectionChoice key={item.id} item={item} onClose={onClose} />
          ))}
          <div role="separator" className="mx-2 my-1 h-px bg-[#E8DEDC]" />
        </>
      ) : null}
      {items.map((item) => {
        const selected = item.href === currentHref;
        const itemClass = `flex h-11 shrink-0 items-center justify-between gap-3 rounded-full px-4 text-sm font-medium ${focusRing} ${
          item.disabled ? "cursor-not-allowed text-brown" : selected ? "bg-ink text-white" : "text-ink hover:bg-background"
        }`;
        const content = (
          <>
            <span className="flex min-w-0 items-center gap-3">
              {item.icon ? <NavIcon name={item.icon} /> : null}
              <span className="truncate">{item.label}</span>
            </span>
            {item.badge ? <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-white">{item.badge}</span> : null}
          </>
        );
        if (item.disabled) {
          return (
            <span key={item.href} role="option" aria-selected={selected} aria-disabled="true" title={item.hint} className={itemClass}>
              {content}
            </span>
          );
        }
        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch
            data-tour={item.tour}
            role="option"
            aria-selected={selected}
            className={itemClass}
            onClick={(event) => {
              onFollow(event, item);
              onClose();
            }}
          >
            {content}
          </Link>
        );
      })}
    </div>
  );
}

function SectionChoice({ item, onClose }: { item: SectionJumpItem; onClose: () => void }) {
  const selected = item.current;
  const itemClass = `flex h-11 shrink-0 items-center justify-between gap-3 rounded-full px-4 text-sm font-medium ${focusRing} ${
    item.disabled ? "cursor-not-allowed text-brown" : selected ? "bg-ink text-white" : "text-ink hover:bg-background"
  }`;
  const content = (
    <>
      <span className="truncate">{item.label}</span>
      {item.badge ? <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-white">{item.badge}</span> : null}
    </>
  );
  if (item.disabled || !item.href) {
    return (
      <span role="option" aria-selected={selected} aria-disabled="true" title={item.hint} className={itemClass}>
        {content}
      </span>
    );
  }
  return (
    <Link
      href={item.href}
      prefetch
      data-tour={item.tour}
      role="option"
      aria-selected={selected}
      className={itemClass}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        beginSectionSwitch(item.href ?? "");
        onClose();
      }}
    >
      {content}
    </Link>
  );
}
