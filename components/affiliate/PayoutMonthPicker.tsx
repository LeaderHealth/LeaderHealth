"use client";

import Link from "next/link";
import { useState } from "react";

export type PayoutMonthTile = {
  period: string;
  label: string;
  note: string;
};

function windowStart(selectedIndex: number, count: number) {
  return Math.min(Math.max(selectedIndex, 0), Math.max(0, count - 2));
}

export function PayoutMonthPicker({ months, selected }: { months: PayoutMonthTile[]; selected: string }) {
  const selectedIndex = Math.max(0, months.findIndex((item) => item.period === selected));
  const [shown, setShown] = useState(selected);
  const [start, setStart] = useState(() => windowStart(selectedIndex, months.length));
  if (shown !== selected) {
    setShown(selected);
    setStart(windowStart(selectedIndex, months.length));
  }
  const visible = months.slice(start, start + 2);
  const canNewer = start > 0;
  const canOlder = start + 2 < months.length;

  return (
    <div className="flex items-center gap-2" role="group" aria-label="Month">
      {months.length > 2 ? (
        <button
          type="button"
          aria-label="Newer months"
          disabled={!canNewer}
          onClick={() => setStart((value) => Math.max(0, value - 1))}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-[#cdbdbA] bg-white text-ink hover:bg-background disabled:cursor-default disabled:text-[#cdbdbA] disabled:hover:bg-white"
        >
          <Arrow direction="left" />
        </button>
      ) : null}
      {visible.map((item) => {
        const current = item.period === selected;
        return (
          <Link
            key={item.period}
            href={`/admin/affiliates/payouts?month=${item.period}`}
            aria-current={current ? "true" : undefined}
            className={`inline-flex min-w-[170px] shrink-0 flex-col rounded-2xl border px-4 py-2 text-left ${current ? "border-ink bg-ink text-white" : "border-[#cdbdbA] bg-white text-ink hover:bg-background"}`}
          >
            <span className="text-[15px] font-semibold">{item.label}</span>
            <span className={`text-[13px] ${current ? "text-white/85" : "text-[#6b5a57]"}`}>{item.note}</span>
          </Link>
        );
      })}
      {months.length > 2 ? (
        <button
          type="button"
          aria-label="Older months"
          disabled={!canOlder}
          onClick={() => setStart((value) => Math.min(value + 1, Math.max(0, months.length - 2)))}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-[#cdbdbA] bg-white text-ink hover:bg-background disabled:cursor-default disabled:text-[#cdbdbA] disabled:hover:bg-white"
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
