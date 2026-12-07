"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";

export type DropdownOption = {
  value: string;
  label: string;
  /** Richer content for the menu row. The plain label is still used for type-ahead. */
  content?: ReactNode;
  count?: number;
  /** Options sharing a group sit under one heading; keep them next to each other. */
  group?: string;
};

const ease = [0.22, 1, 0.36, 1] as const;
const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

function Chevron({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`}>
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function Check() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function Spinner() {
  return <span className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none" aria-hidden />;
}

/**
 * A styled select. Works controlled (`value`) or uncontrolled (`defaultValue`), and posts with forms through `name`.
 * The menu flips left or up when it would run off the screen.
 */
export function Dropdown({
  label,
  labelledBy,
  options,
  value,
  defaultValue = "",
  onChange,
  name,
  required = false,
  requiredMessage = "Choose an option.",
  disabled = false,
  busy = false,
  placeholder = "Choose…",
  renderValue,
  triggerClassName,
  className = "inline-flex",
}: {
  label?: string;
  labelledBy?: string;
  options: DropdownOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string, element: HTMLElement) => void;
  name?: string;
  required?: boolean;
  requiredMessage?: string;
  disabled?: boolean;
  busy?: boolean;
  placeholder?: string;
  renderValue?: (option: DropdownOption | undefined, open: boolean) => ReactNode;
  triggerClassName: string;
  className?: string;
}) {
  const id = useId();
  const reduce = useReducedMotion();
  const rootRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const [inner, setInner] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState({ right: false, up: false });
  const [missing, setMissing] = useState(false);
  const current = value ?? inner;
  const selectedIndex = options.findIndex((option) => option.value === current);
  const selected = options[selectedIndex];

  function show(index = Math.max(0, selectedIndex)) {
    if (disabled || options.length === 0) return;
    setActive(index);
    setPlace({ right: false, up: false });
    setOpen(true);
  }

  function hide(refocus = true) {
    setOpen(false);
    if (refocus) buttonRef.current?.focus();
  }

  function choose(index: number) {
    const option = options[index];
    if (!option) return;
    hide();
    setMissing(false);
    if (option.value === current) return;
    flushSync(() => {
      if (value === undefined) setInner(option.value);
    });
    if (rootRef.current) onChange?.(option.value, rootRef.current);
  }

  useLayoutEffect(() => {
    if (!open) return;
    const list = listRef.current;
    if (!list) return;
    list.focus({ preventScroll: true });
    const rect = list.getBoundingClientRect();
    const button = buttonRef.current?.getBoundingClientRect();
    setPlace({
      right: rect.right > window.innerWidth - 8,
      up: rect.bottom > window.innerHeight - 8 && !!button && button.top > window.innerHeight - button.bottom,
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  useEffect(() => {
    const list = listRef.current;
    const item = list?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    if (!open || !list || !item) return;
    if (item.offsetTop < list.scrollTop) list.scrollTop = item.offsetTop;
    else if (item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = item.offsetTop + item.offsetHeight - list.clientHeight;
  }, [open, active]);

  function onButtonKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
      event.preventDefault();
      if (event.key === "ArrowUp") show(selectedIndex > 0 ? selectedIndex - 1 : 0);
      else show();
    }
  }

  function onListKey(event: KeyboardEvent<HTMLUListElement>) {
    const last = options.length - 1;
    if (event.key === "ArrowDown") setActive((index) => Math.min(last, index + 1));
    else if (event.key === "ArrowUp") setActive((index) => Math.max(0, index - 1));
    else if (event.key === "Home") setActive(0);
    else if (event.key === "End") setActive(last);
    else if (event.key === "Enter" || event.key === " ") choose(active);
    else if (event.key === "Escape") hide();
    else if (event.key === "Tab") {
      hide(false);
      return;
    } else if (event.key.length === 1 && /\S/.test(event.key)) {
      const now = event.timeStamp;
      typed.current = { text: now - typed.current.at < 700 ? typed.current.text + event.key.toLowerCase() : event.key.toLowerCase(), at: now };
      const match = options.findIndex((option) => option.label.toLowerCase().startsWith(typed.current.text));
      if (match >= 0) setActive(match);
    } else return;
    event.preventDefault();
  }

  const listId = `${id}-list`;
  return (
    <span ref={rootRef} className={`relative ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={label ? `${label}: ${selected?.label ?? placeholder}` : undefined}
        aria-labelledby={labelledBy ? `${labelledBy} ${id}-value` : undefined}
        aria-busy={busy || undefined}
        aria-describedby={missing ? `${id}-missing` : undefined}
        onClick={() => (open ? hide() : show())}
        onKeyDown={onButtonKey}
        className={`${triggerClassName} ${focusRing} ${missing ? "border-[#C4320A] ring-1 ring-[#C4320A]" : ""}`}
      >
        <span id={`${id}-value`} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          {renderValue ? renderValue(selected, open) : <span className={`truncate ${selected ? "" : "text-brown/70"}`}>{selected?.label ?? placeholder}</span>}
        </span>
        {busy ? <Spinner /> : <Chevron open={open} />}
      </button>
      {name ? (
        <input
          tabIndex={-1}
          aria-hidden
          name={name}
          value={current}
          required={required}
          onChange={() => undefined}
          onInvalid={(event) => {
            event.preventDefault();
            setMissing(true);
            buttonRef.current?.focus();
          }}
          className="pointer-events-none absolute bottom-0 left-4 h-px w-px opacity-0"
        />
      ) : null}
      {missing ? (
        <span id={`${id}-missing`} role="alert" className="text-[13px] font-medium text-[#C4320A]">
          {requiredMessage}
        </span>
      ) : null}
      <AnimatePresence>
        {open ? (
          <motion.ul
            ref={listRef}
            id={listId}
            role="listbox"
            tabIndex={-1}
            aria-label={label}
            aria-labelledby={labelledBy}
            aria-activedescendant={`${id}-option-${active}`}
            onKeyDown={onListKey}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: place.up ? 4 : -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: place.up ? 4 : -4, scale: 0.98, transition: { duration: 0.12 } }}
            transition={{ duration: 0.18, ease }}
            className={`absolute z-50 flex max-h-72 w-max max-w-[min(20rem,calc(100vw-2rem))] min-w-full flex-col gap-0.5 overflow-y-auto rounded-2xl bg-white p-1.5 shadow-[0_14px_36px_-8px_rgba(43,24,21,0.28)] ring-1 ring-ink/10 outline-none ${
              place.right ? "right-0 origin-top-right" : "left-0 origin-top-left"
            } ${place.up ? "bottom-full mb-2" : "top-full mt-2"}`}
          >
            {options.map((option, index) => {
              const isSelected = option.value === current;
              const heading = option.group && option.group !== options[index - 1]?.group ? option.group : "";
              return (
                <Fragment key={option.value}>
                {heading ? (
                  <li role="presentation" className={`px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-[0.08em] text-brown uppercase ${index > 0 ? "mt-1 border-t border-ink/10" : ""}`}>
                    {heading}
                  </li>
                ) : null}
                <li
                  id={`${id}-option-${index}`}
                  data-index={index}
                  role="option"
                  aria-selected={isSelected}
                  onPointerMove={() => setActive(index)}
                  onClick={() => choose(index)}
                  className={`flex min-h-10 cursor-pointer items-center gap-2.5 rounded-xl py-2 pr-3 pl-2.5 text-sm text-ink transition-colors duration-150 ${index === active ? "bg-background" : ""} ${isSelected ? "font-semibold" : "font-medium"}`}
                >
                  <span className={`grid size-4 shrink-0 place-items-center ${isSelected ? "text-ink" : "text-transparent"}`}>
                    <Check />
                  </span>
                  <span className="min-w-0 flex-1">{option.content ?? option.label}</span>
                  {option.count !== undefined ? (
                    <span className={`ml-3 rounded-full px-2 py-0.5 text-xs tabular-nums ${isSelected ? "bg-ink text-white" : "bg-background text-brown"} ${index === active && !isSelected ? "bg-white" : ""}`}>{option.count}</span>
                  ) : null}
                </li>
                </Fragment>
              );
            })}
          </motion.ul>
        ) : null}
      </AnimatePresence>
    </span>
  );
}
