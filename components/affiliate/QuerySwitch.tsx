"use client";

import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useState, useTransition, type ComponentProps, type FormEvent, type MouseEvent, type ReactNode } from "react";

const ease = [0.22, 1, 0.36, 1] as const;

type QuerySwitch = { pending: boolean; switched: boolean; target: string | null; go: (href: string) => void };

const QuerySwitchContext = createContext<QuerySwitch>({ pending: false, switched: false, target: null, go: () => {} });

export function useQuerySwitch() {
  return useContext(QuerySwitchContext);
}

export function QuerySwitchProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [switched, setSwitched] = useState(false);
  const [target, setTarget] = useState<string | null>(null);
  const go = (href: string) => {
    setSwitched(true);
    setTarget(href);
    startTransition(() => router.push(href, { scroll: false }));
  };
  return <QuerySwitchContext.Provider value={{ pending, switched, target: pending ? target : null, go }}>{children}</QuerySwitchContext.Provider>;
}

export function QueryForm({ action, children, ...rest }: Omit<ComponentProps<"form">, "action" | "onSubmit"> & { action: string }) {
  const { go } = useQuerySwitch();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [name, value] of new FormData(event.currentTarget)) {
      if (typeof value === "string" && value.trim()) params.set(name, value);
    }
    const text = params.toString();
    go(text ? `${action}?${text}` : action);
  }
  return (
    <form action={action} onSubmit={submit} {...rest}>
      {children}
    </form>
  );
}

export function QuerySubmit({ className, children }: { className: string; children: ReactNode }) {
  const { pending } = useQuerySwitch();
  return (
    <button type="submit" aria-busy={pending || undefined} className={`${className} transition-opacity duration-150 ${pending ? "opacity-70" : ""}`}>
      {children}
    </button>
  );
}

export function QueryLink({ href, onClick, ...rest }: ComponentProps<typeof Link> & { href: string }) {
  const { go } = useQuerySwitch();
  function click(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    go(href);
  }
  return <Link href={href} onClick={click} {...rest} />;
}

export function QueryBody({ view, className, children }: { view: string; className?: string; children: ReactNode }) {
  const { pending, switched } = useQuerySwitch();
  const reduce = useReducedMotion();
  return (
    <motion.div
      key={view}
      className={className}
      initial={switched && !reduce ? { opacity: 0, y: 8 } : false}
      animate={{ opacity: pending ? 0.45 : 1, y: 0 }}
      transition={{ duration: pending ? 0.15 : 0.32, ease }}
    >
      {children}
    </motion.div>
  );
}
