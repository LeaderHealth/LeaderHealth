"use client";

import { AnimatePresence, motion, useReducedMotion, type Variants } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type MouseEvent, type ReactNode } from "react";

export type MonthStep = { href: string; month: string } | null;

const ease = [0.22, 1, 0.36, 1] as const;
const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
const slide: Variants = {
  enter: (direction: number) => ({ x: 14 * direction, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (direction: number) => ({ x: -14 * direction, opacity: 0 }),
};

export function MonthStepper({
  period,
  month,
  older,
  newer,
  olderEmpty,
  newerEmpty,
  heading,
  children,
}: {
  period: string;
  month: string;
  older: MonthStep;
  newer: MonthStep;
  olderEmpty: string;
  newerEmpty: string;
  heading: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [pending, startTransition] = useTransition();
  const [target, setTarget] = useState<{ month: string; direction: number } | null>(null);
  const shownMonth = pending && target ? target.month : month;
  const direction = target?.direction ?? 1;

  function go(event: MouseEvent<HTMLAnchorElement>, step: NonNullable<MonthStep>, stepDirection: number) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    setTarget({ month: step.month, direction: stepDirection });
    startTransition(() => router.push(step.href, { scroll: false }));
  }

  return (
    <>
      <div className="flex items-baseline gap-2.5">
        {heading}
        <div className="flex items-center gap-1 text-sm text-[#4A3A37]">
          <StepLink step={older} empty={olderEmpty} direction="previous" onGo={(event, step) => go(event, step, -1)} />
          <span className="relative inline-flex min-w-[8.5rem] justify-center overflow-hidden" aria-live="polite">
            <AnimatePresence initial={false} mode="popLayout" custom={direction}>
              <motion.span
                key={shownMonth}
                custom={direction}
                variants={reduce ? undefined : slide}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.24, ease }}
                className="inline-block whitespace-nowrap"
              >
                {shownMonth}
              </motion.span>
            </AnimatePresence>
          </span>
          <StepLink step={newer} empty={newerEmpty} direction="next" onGo={(event, step) => go(event, step, 1)} />
        </div>
      </div>
      <motion.div
        key={period}
        initial={target && !reduce ? { opacity: 0, y: 6 } : false}
        animate={{ opacity: pending ? 0.45 : 1, y: 0 }}
        transition={{ duration: pending ? 0.15 : 0.32, ease }}
      >
        {children}
      </motion.div>
    </>
  );
}

function StepLink({
  step,
  empty,
  direction,
  onGo,
}: {
  step: MonthStep;
  empty: string;
  direction: "previous" | "next";
  onGo: (event: MouseEvent<HTMLAnchorElement>, step: NonNullable<MonthStep>) => void;
}) {
  const icon = (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={direction === "previous" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
    </svg>
  );
  const className = `flex size-8 items-center justify-center rounded-full transition-colors duration-150 motion-reduce:transition-none ${focusRing}`;
  if (!step) return <span aria-hidden="true" title={empty} className={`${className} text-[#CDBDBA]`}>{icon}</span>;
  return (
    <Link href={step.href} scroll={false} aria-label={`Show ${step.month}`} onClick={(event) => onGo(event, step)} className={`${className} text-ink hover:bg-[#F7F3F2]`}>
      {icon}
    </Link>
  );
}
