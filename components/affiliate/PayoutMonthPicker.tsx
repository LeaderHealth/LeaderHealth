"use client";

import { AnimatePresence, motion, useReducedMotion, type Variants } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useState, useTransition, type MouseEvent, type ReactNode } from "react";

export type PayoutMonthTile = {
  period: string;
  label: string;
  note: string;
};

const ease = [0.22, 1, 0.36, 1] as const;

type MonthSwitch = { pending: boolean; switched: boolean; go: (href: string) => void };

const MonthSwitchContext = createContext<MonthSwitch>({ pending: false, switched: false, go: () => {} });

export function PayoutMonthSwitch({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [switched, setSwitched] = useState(false);
  const go = (href: string) => {
    setSwitched(true);
    startTransition(() => router.push(href, { scroll: false }));
  };
  return <MonthSwitchContext.Provider value={{ pending, switched, go }}>{children}</MonthSwitchContext.Provider>;
}

export function PayoutMonthBody({ month, children }: { month: string; children: ReactNode }) {
  const { pending, switched } = useContext(MonthSwitchContext);
  const reduce = useReducedMotion();
  return (
    <motion.div
      key={month}
      className="space-y-5"
      initial={switched && !reduce ? { opacity: 0, y: 8 } : false}
      animate={{ opacity: pending ? 0.45 : 1, y: 0 }}
      transition={{ duration: pending ? 0.15 : 0.32, ease }}
    >
      {children}
    </motion.div>
  );
}

function windowStart(selectedIndex: number, count: number) {
  return Math.min(Math.max(selectedIndex, 0), Math.max(0, count - 2));
}

const slide: Variants = {
  enter: (direction: number) => ({ x: 40 * direction, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (direction: number) => ({ x: -40 * direction, opacity: 0 }),
};

export function PayoutMonthPicker({ months, selected }: { months: PayoutMonthTile[]; selected: string }) {
  const { pending, go } = useContext(MonthSwitchContext);
  const reduce = useReducedMotion();
  const selectedIndex = Math.max(0, months.findIndex((item) => item.period === selected));
  const [shown, setShown] = useState(selected);
  const [start, setStart] = useState(() => windowStart(selectedIndex, months.length));
  const [pick, setPick] = useState<string | null>(null);
  const [direction, setDirection] = useState(1);
  if (shown !== selected) {
    setShown(selected);
    if (selectedIndex < start || selectedIndex >= start + 2) setStart(windowStart(selectedIndex, months.length));
    setPick(null);
  }
  const active = pending && pick ? pick : selected;
  const visible = months.slice(start, start + 2);
  const canNewer = start > 0;
  const canOlder = start + 2 < months.length;

  function shift(step: number) {
    setDirection(step);
    setStart((value) => Math.min(Math.max(0, value + step), Math.max(0, months.length - 2)));
  }

  function choose(event: MouseEvent<HTMLAnchorElement>, period: string, href: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    if (period === active) return;
    setPick(period);
    go(href);
  }

  return (
    <div className="flex w-full items-center gap-2 sm:w-auto" role="group" aria-label="Month">
      {months.length > 2 ? (
        <button
          type="button"
          aria-label="Newer months"
          disabled={!canNewer}
          onClick={() => shift(-1)}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-[#cdbdbA] bg-white text-ink transition-colors duration-150 hover:bg-background disabled:cursor-default disabled:text-[#cdbdbA] disabled:hover:bg-white motion-reduce:transition-none"
        >
          <Arrow direction="left" />
        </button>
      ) : null}
      <div className="flex min-w-0 flex-1 gap-2 overflow-hidden p-px">
        <AnimatePresence initial={false} mode="popLayout" custom={direction}>
          {visible.map((item) => {
            const current = item.period === active;
            const href = `/admin/affiliates/payouts?month=${item.period}`;
            return (
              <motion.div
                key={item.period}
                className="min-w-0 flex-1 sm:flex-none"
                layout={reduce ? false : "position"}
                custom={direction}
                variants={reduce ? undefined : slide}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.3, ease }}
              >
                <Link
                  href={href}
                  scroll={false}
                  aria-current={item.period === selected ? "true" : undefined}
                  onClick={(event) => choose(event, item.period, href)}
                  className={`relative flex w-full min-w-0 flex-col sm:min-w-[170px] rounded-2xl border px-4 py-2 text-left transition-colors duration-200 motion-reduce:transition-none ${current ? "border-ink text-white" : "border-[#cdbdbA] bg-white text-ink hover:bg-background"}`}
                >
                  {current ? (
                    <motion.span
                      layoutId={reduce ? undefined : "payout-month-active"}
                      transition={{ duration: 0.32, ease }}
                      aria-hidden="true"
                      className="absolute -inset-px rounded-2xl bg-ink"
                    />
                  ) : null}
                  <span className="relative text-[15px] font-semibold">{item.label}</span>
                  <span className={`relative text-[13px] transition-colors duration-200 ${current ? "text-white/85" : "text-[#6b5a57]"}`}>{item.note}</span>
                </Link>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      {months.length > 2 ? (
        <button
          type="button"
          aria-label="Older months"
          disabled={!canOlder}
          onClick={() => shift(1)}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-[#cdbdbA] bg-white text-ink transition-colors duration-150 hover:bg-background disabled:cursor-default disabled:text-[#cdbdbA] disabled:hover:bg-white motion-reduce:transition-none"
        >
          <Arrow direction="right" />
        </button>
      ) : null}
    </div>
  );
}

function Arrow({ direction }: { direction: "left" | "right" }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5">
      <path
        d={direction === "left" ? "M12.5 4.5 7 10l5.5 5.5" : "M7.5 4.5 13 10l-5.5 5.5"}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
