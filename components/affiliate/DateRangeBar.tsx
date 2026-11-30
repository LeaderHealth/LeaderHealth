"use client";

import Link from "next/link";
import type { AppliedRange } from "@/lib/affiliate/stats-board";
import { FilterDatePicker } from "./FilterDatePicker";

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

const chips: { id: AppliedRange; label: string }[] = [
  { id: "this", label: "This month" },
  { id: "last", label: "Last month" },
  { id: "90", label: "Last 90 days" },
  { id: "custom", label: "Custom" },
];

export function DateRangeBar({
  range,
  label,
  links,
  onChange,
  custom,
}: {
  range: AppliedRange;
  label: string;
  links?: Partial<Record<AppliedRange, string>>;
  onChange?: (range: AppliedRange) => void;
  custom?: {
    from: string;
    to: string;
    onFrom: (value: string) => void;
    onTo: (value: string) => void;
    onApply: () => void;
  } | null;
}) {
  const chipClass = (selected: boolean) =>
    `inline-flex h-10 items-center rounded-full border px-4 text-sm font-medium ${focusRing} ${selected ? "border-ink bg-ink text-white" : "border-[#CDBDBA] bg-white text-ink hover:bg-[#F7F3F2]"}`;

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Date range">
          {chips.map((item) => {
            const href = links?.[item.id];
            const selected = range === item.id;
            return href ? (
              <Link key={item.id} href={href} aria-current={selected ? "true" : undefined} className={chipClass(selected)}>
                {item.label}
              </Link>
            ) : (
              <button key={item.id} type="button" aria-pressed={selected} onClick={() => onChange?.(item.id)} className={chipClass(selected)}>
                {item.label}
              </button>
            );
          })}
        </div>
        <p className="text-sm text-[#4A3A37]">{label}</p>
      </div>
      {range === "custom" && custom ? (
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-[11.5rem]">
            <FilterDatePicker label="From" placeholder="Start date" value={custom.from} onChange={custom.onFrom} variant="field" max={custom.to || undefined} />
          </div>
          <div className="w-[11.5rem]">
            <FilterDatePicker label="To" placeholder="End date" value={custom.to} onChange={custom.onTo} variant="field" min={custom.from || undefined} />
          </div>
          <button type="button" onClick={custom.onApply} className={`inline-flex h-11 items-center rounded-full bg-ink px-4 text-sm font-medium text-white hover:bg-brown ${focusRing}`}>
            Apply
          </button>
        </div>
      ) : null}
    </div>
  );
}
