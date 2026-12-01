"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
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
  onPick,
  custom,
  compact = false,
  labelDetail,
  options,
}: {
  options?: AppliedRange[];
  compact?: boolean;
  labelDetail?: string;
  range: AppliedRange;
  label?: string;
  links?: Partial<Record<AppliedRange, string>>;
  onChange?: (range: AppliedRange) => void;
  onPick?: (range: AppliedRange) => void;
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

  const groupRef = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const group = groupRef.current;
    if (!compact || !group) return;
    const measure = () => {
      const target = group.querySelector<HTMLElement>(`[data-range="${range}"]`);
      setThumb(target ? { left: target.offsetLeft, width: target.offsetWidth } : null);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(group);
    return () => observer.disconnect();
  }, [compact, range]);

  if (compact) {
    const segmentClass = (selected: boolean) =>
      `relative z-[1] inline-flex h-8 items-center justify-center whitespace-nowrap rounded-full px-4 text-[13px] font-medium transition-colors duration-300 motion-reduce:transition-none ${focusRing} ${
        selected ? `text-white ${thumb ? "" : "bg-ink shadow-sm"}` : "text-[#4A3A37] hover:text-ink"
      }`;
    return (
      <div className="flex w-full flex-col gap-2 @xl:w-auto @xl:items-end">
        <div className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1.5 @xl:w-auto @xl:justify-end">
          {label ? (
            <p className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-[#4A3A37]" title={labelDetail && labelDetail !== label ? labelDetail : undefined}>
              <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 text-[#8A7672]" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                <rect x="2.5" y="3.5" width="11" height="10" rx="2" />
                <path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" />
              </svg>
              {label}
            </p>
          ) : null}
          <div ref={groupRef} className="relative ml-auto flex w-fit rounded-full border border-[#E3D8D6] bg-[#F7F3F2] p-1" role="group" aria-label="Date range">
            {thumb ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-1 left-0 rounded-full bg-ink shadow-sm transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                style={{ width: thumb.width, transform: `translateX(${thumb.left}px)` }}
              />
            ) : null}
            {chips.filter((item) => item.id === "this" || item.id === "last").map((item) => {
              const href = links?.[item.id];
              const selected = range === item.id;
              return href ? (
                <Link key={item.id} data-range={item.id} href={href} scroll={false} onClick={() => onPick?.(item.id)} aria-current={selected ? "true" : undefined} className={segmentClass(selected)}>
                  {item.label}
                </Link>
              ) : (
                <button key={item.id} data-range={item.id} type="button" aria-pressed={selected} onClick={() => onChange?.(item.id)} className={segmentClass(selected)}>
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Date range">
          {chips.filter((item) => !options || options.includes(item.id)).map((item) => {
            const href = links?.[item.id];
            const selected = range === item.id;
            return href ? (
              <Link key={item.id} href={href} scroll={onPick ? false : undefined} onClick={() => onPick?.(item.id)} aria-current={selected ? "true" : undefined} className={chipClass(selected)}>
                {item.label}
              </Link>
            ) : (
              <button key={item.id} type="button" aria-pressed={selected} onClick={() => onChange?.(item.id)} className={chipClass(selected)}>
                {item.label}
              </button>
            );
          })}
        </div>
        {label ? <p className="text-sm text-[#4A3A37]">{label}</p> : null}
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
