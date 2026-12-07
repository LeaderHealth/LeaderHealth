"use client";

import { Fragment, useState } from "react";
import { excludeTrafficAction, keepTrafficAction } from "@/app/admin/affiliates/payment-actions";
import { DateRangeBar } from "@/components/affiliate/DateRangeBar";
import { TimedNotice } from "@/components/affiliate/TimedNotice";
import { axisTicks, type AppliedRange } from "@/lib/affiliate/stats-board";
import type { TrafficRowStatus } from "@/lib/affiliate/traffic-review";

type Row = {
  code: string;
  name: string;
  initials: string;
  color: string;
  clicks: number;
  pageViews: number;
  promoLink: number;
  promoOrders: number;
  excluded: number;
  status: TrafficRowStatus;
  spikeHour: string;
  spikeCount: number;
  spikeLabel: string;
};

type Day = {
  date: string;
  label: string;
  parts: { code: string; clicks: number; excluded: number; flagged: boolean }[];
};

const STATUS: Record<TrafficRowStatus, [string, string, string]> = {
  clear: ["No spike", "#EFEAE9", "#4A3A37"],
  flagged: ["Needs review", "#FAE3DB", "#9B2C1F"],
};

function count(value: number) {
  return value.toLocaleString("en-US");
}

export function TrafficReview({
  month,
  range,
  rangeText,
  links,
  canReview,
  notice,
  error,
  openCode = "",
  rows,
  days,
  totals,
}: {
  month: string;
  range: AppliedRange;
  rangeText: string;
  links: Partial<Record<AppliedRange, string>>;
  canReview: boolean;
  notice: string;
  error: string;
  openCode?: string;
  rows: Row[];
  days: Day[];
  totals: { clicks: number; pageViews: number; promoLink: number; promoOrders: number; excluded: number };
}) {
  const [who, setWho] = useState(openCode || "all");
  const [review, setReview] = useState(openCode);
  const visible = (code: string) => who === "all" || who === code;
  const bars = days.map((day) => {
    const parts = day.parts.filter((part) => visible(part.code));
    const clicks = parts.reduce((sum, part) => sum + part.clicks, 0);
    const excluded = parts.reduce((sum, part) => sum + part.excluded, 0);
    const flag = parts.find((part) => part.flagged && part.clicks > 0);
    return { ...day, parts, clicks, excluded, flagCount: flag ? rows.find((row) => row.code === flag.code)?.spikeCount ?? 0 : 0 };
  });
  const max = Math.max(...bars.map((bar) => bar.clicks + bar.excluded), 0);
  const nice = Math.max(10, Math.ceil(max / 10) * 10);
  const height = (value: number) => Math.round((value / nice) * 180);
  const ticks = axisTicks(bars.map((bar) => bar.label));
  const first = ticks.start;
  const middle = ticks.middle;
  const last = ticks.end;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-[16rem] flex-1">
          <h2 className="text-3xl font-normal">Website traffic</h2>
          <p className="mt-1.5 text-[15px] text-[#4A3A37]">
            Check each affiliate’s clicks and page views. {month ? "Unusual spikes are flagged for review." : "Spike review is available for This month and Last month."}
          </p>
        </div>
        <DateRangeBar range={range} label={rangeText} options={["this", "last", "90"]} links={links} />
      </div>

      {notice ? <TimedNotice message={notice} query="notice" /> : null}
      {error ? <TimedNotice message={error} tone="warn" query="error" /> : null}

      <dl aria-label={`${rangeText} totals`} className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        <Total label="Verified link clicks" value={count(totals.clicks)} />
        <Total label="Page views" value={count(totals.pageViews)} />
        <Total label="Promo code link" value={count(totals.promoLink)} />
        <Total label="Promo code orders" value={count(totals.promoOrders)} />
        <Total label="Not counted" value={count(totals.excluded)} muted />
      </dl>

      <section aria-labelledby="traffic-chart-title" className="flex flex-col gap-3.5 rounded-3xl bg-white px-4 py-5 sm:px-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
          <h3 id="traffic-chart-title" className="text-xl font-semibold">Verified link clicks per day</h3>
          <div role="group" aria-label="Chart" className="flex flex-wrap gap-1.5 lg:ml-auto">
            <Filter pressed={who === "all"} color="#6B5A57" label="All affiliates" onClick={() => setWho("all")} />
            {rows.map((row) => (
              <Filter key={row.code} pressed={who === row.code} color={row.color} label={row.name} onClick={() => setWho(row.code)} />
            ))}
          </div>
        </div>
        {days.length === 0 ? <p className="text-sm text-[#6B5A57]">No days in this range yet.</p> : (
          <>
            <div className="flex gap-2.5">
              <div aria-hidden="true" className="flex h-[220px] w-10 flex-col justify-end">
                <div className="mb-[-8px] flex h-[180px] flex-col justify-between text-right text-xs text-[#6B5A57]">
                  <span>{count(nice)}</span>
                  <span>{count(nice / 2)}</span>
                  <span>0</span>
                </div>
              </div>
              <div role="img" aria-label={`Verified link clicks per day, ${first} to ${last}`} className="flex h-[220px] min-w-0 flex-1 items-end gap-1 border-b border-[#DCCFCC] sm:gap-2">
                {bars.map((bar) => {
                  const segments = [
                    ...bar.parts.filter((part) => part.clicks > 0).map((part) => ({ key: part.code, height: height(part.clicks), color: part.flagged ? "#9B2C1F" : rows.find((row) => row.code === part.code)?.color ?? "#33130F", hatch: false })),
                    ...(bar.excluded > 0 ? [{ key: "excluded", height: height(bar.excluded), color: "", hatch: true }] : []),
                  ];
                  return (
                    <div key={bar.date} title={`${bar.label}: ${count(bar.clicks)} counted${bar.excluded ? `, ${count(bar.excluded)} not counted` : ""}`} className="relative flex h-full min-w-0 flex-1 flex-col justify-end">
                      {bar.flagCount > 0 ? <span className="absolute left-1/2 z-10 -translate-x-1/2 rounded-full bg-[#FAE3DB] px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-[#9B2C1F]" style={{ bottom: height(bar.clicks + bar.excluded) + 6 }}>{count(bar.flagCount)} in 1 hour</span> : null}
                      {segments.map((segment, index) => (
                        <div key={segment.key} className={index === segments.length - 1 ? "rounded-t" : ""} style={{ height: segment.height, background: segment.hatch ? "repeating-linear-gradient(45deg, #E8DEDC 0 4px, #F7F3F2 4px 8px)" : segment.color }} />
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-between pl-12 text-[13px] text-[#6B5A57]"><span>{first}</span><span>{middle}</span><span>{last}</span></div>
            <div className="flex flex-wrap gap-4 pl-12 text-[13px] text-[#4A3A37]">
              <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm" style={{ background: "repeating-linear-gradient(45deg, #DCCFCC 0 3px, #F7F3F2 3px 6px)" }} />Not counted</span>
              {month ? <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm bg-[#9B2C1F]" />Flagged, waiting for review</span> : null}
            </div>
          </>
        )}
      </section>

      <section className="flex flex-col rounded-3xl bg-white px-4 py-5 sm:px-6">
        <h3 className="pb-2.5 text-xl font-semibold">By affiliate</h3>
        {rows.length === 0 ? <p className="py-6 text-sm text-[#6B5A57]">No affiliates yet.</p> : (
          <>
          <ul className="flex flex-col lg:hidden">
            {rows.map((row) => {
              const [label, background, color] = STATUS[row.status];
              const reviewing = review === row.code;
              return (
                <li key={row.code} className="border-b border-[#F0E8E6] py-4">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="flex size-[34px] shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-white">{row.initials}</span>
                    <span className="min-w-0 flex-1 text-base font-semibold">{row.name}</span>
                    {month ? <span className="rounded-full px-3 py-1 text-[13px] font-semibold whitespace-nowrap" style={{ background, color }}>{label}</span> : null}
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                    <Metric label="Verified link clicks" value={count(row.clicks)} strong />
                    <Metric label="Page views" value={count(row.pageViews)} />
                    <Metric label="Promo code link" value={count(row.promoLink)} />
                    <Metric label="Promo code orders" value={count(row.promoOrders)} />
                    <Metric label="Not counted" value={count(row.excluded)} muted />
                  </dl>
                  {canReview && !reviewing && row.status === "flagged" ? (
                    <button type="button" onClick={() => setReview(row.code)} className="mt-3 inline-flex h-[38px] items-center rounded-full bg-ink px-4 text-sm font-medium text-white">Review spike</button>
                  ) : null}
                  {reviewing ? <SpikeReview row={row} month={month} onClose={() => setReview("")} /> : null}
                </li>
              );
            })}
            <li className="pt-4">
              <span className="text-base font-semibold">Total</span>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                <Metric label="Verified link clicks" value={count(totals.clicks)} strong />
                <Metric label="Page views" value={count(totals.pageViews)} strong />
                <Metric label="Promo code link" value={count(totals.promoLink)} strong />
                <Metric label="Promo code orders" value={count(totals.promoOrders)} strong />
                <Metric label="Not counted" value={count(totals.excluded)} strong />
              </dl>
            </li>
          </ul>
          <div className="hidden overflow-x-auto lg:block">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-[#E8DEDC] text-[13px] font-semibold tracking-wide text-[#6B5A57] uppercase">
                <th scope="col" className="px-2 py-2 text-left font-semibold whitespace-nowrap">Affiliate</th>
                <th scope="col" className="px-2 py-2 text-right font-semibold whitespace-nowrap">Verified link clicks</th>
                <th scope="col" className="px-2 py-2 text-right font-semibold whitespace-nowrap">Page views</th>
                <th scope="col" className="px-2 py-2 text-right font-semibold whitespace-nowrap">Promo code link</th>
                <th scope="col" className="px-2 py-2 text-right font-semibold whitespace-nowrap">Promo code orders</th>
                <th scope="col" className="px-2 py-2 text-right font-semibold whitespace-nowrap">Not counted</th>
                {month ? <th scope="col" className="px-2 py-2 text-left font-semibold whitespace-nowrap">Status</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const [label, background, color] = STATUS[row.status];
                const reviewing = review === row.code;
                return (
                  <Fragment key={row.code}>
                    <tr className="border-b border-[#F0E8E6]">
                      <th scope="row" className="px-2 py-3.5 text-left font-semibold">
                        <span className="flex items-center gap-2.5">
                          <span className="flex size-[34px] items-center justify-center rounded-full bg-accent text-xs font-semibold text-white">{row.initials}</span>
                          <span className="text-base">{row.name}</span>
                        </span>
                      </th>
                      <td className="px-2 py-3.5 text-right text-base font-semibold tabular-nums">{count(row.clicks)}</td>
                      <td className="px-2 py-3.5 text-right text-base tabular-nums">{count(row.pageViews)}</td>
                      <td className="px-2 py-3.5 text-right text-base tabular-nums">{count(row.promoLink)}</td>
                      <td className="px-2 py-3.5 text-right text-base tabular-nums">{count(row.promoOrders)}</td>
                      <td className="px-2 py-3.5 text-right text-base text-[#6B5A57] tabular-nums">{count(row.excluded)}</td>
                      {month ? <td className="px-2 py-3.5">
                        <span className="flex flex-wrap items-center gap-2.5">
                          <span className="rounded-full px-3 py-1 text-[13px] font-semibold whitespace-nowrap" style={{ background, color }}>{label}</span>
                          {canReview && !reviewing && row.status === "flagged" ? (
                            <button type="button" onClick={() => setReview(row.code)} className="inline-flex h-[38px] items-center rounded-full bg-ink px-4 text-sm font-medium text-white">Review spike</button>
                          ) : null}
                        </span>
                      </td> : null}
                    </tr>
                    {reviewing ? (
                      <tr className="border-b border-[#F0E8E6]">
                        <td colSpan={month ? 7 : 6} className="px-2 pb-4">
                          <SpikeReview row={row} month={month} onClose={() => setReview("")} inset />
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
              <tr className="text-base font-semibold">
                <th scope="row" className="px-2 pt-3.5 text-left">Total</th>
                <td className="px-2 pt-3.5 text-right tabular-nums">{count(totals.clicks)}</td>
                <td className="px-2 pt-3.5 text-right tabular-nums">{count(totals.pageViews)}</td>
                <td className="px-2 pt-3.5 text-right tabular-nums">{count(totals.promoLink)}</td>
                <td className="px-2 pt-3.5 text-right tabular-nums">{count(totals.promoOrders)}</td>
                <td className="px-2 pt-3.5 text-right tabular-nums">{count(totals.excluded)}</td>
                {month ? <td /> : null}
              </tr>
            </tbody>
          </table>
          </div>
          </>
        )}
      </section>
    </div>
  );
}

function Metric({ label, value, strong = false, muted = false }: { label: string; value: string; strong?: boolean; muted?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-[12px] font-semibold tracking-wide text-[#6B5A57] uppercase">{label}</dt>
      <dd className={`text-base tabular-nums ${strong ? "font-semibold" : ""} ${muted ? "text-[#6B5A57]" : ""}`}>{value}</dd>
    </div>
  );
}

function Total({ label, value, muted = false }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-white px-4 py-3.5">
      <dt className="text-[12px] font-semibold tracking-wide text-[#6B5A57] uppercase">{label}</dt>
      <dd className={`text-2xl font-semibold tabular-nums ${muted ? "text-[#6B5A57]" : ""}`}>{value}</dd>
    </div>
  );
}

function SpikeReview({ row, month, onClose, inset = false }: { row: Row; month: string; onClose: () => void; inset?: boolean }) {
  return (
    <div className={`mt-3 flex flex-col gap-3 rounded-2xl border-2 border-[#E9C98A] px-4 py-4 ${inset ? "sm:ml-[42px]" : ""}`}>
      <span className="text-base font-semibold">Unusual spike: {row.spikeLabel}</span>
      <span className="text-[15px] text-[#4A3A37]">Most of these clicks arrived in one hour. That can mean automated traffic.</span>
      <div className="flex flex-wrap gap-2.5">
        <form action={excludeTrafficAction}>
          <input type="hidden" name="month" value={month} />
          <input type="hidden" name="code" value={row.code} />
          <button type="submit" className="inline-flex h-[46px] items-center rounded-full bg-ink px-5 text-[15px] font-medium text-white">Don’t count the spike ({count(row.spikeCount)} clicks)</button>
        </form>
        <form action={keepTrafficAction}>
          <input type="hidden" name="month" value={month} />
          <input type="hidden" name="code" value={row.code} />
          <button type="submit" className="inline-flex h-[46px] items-center rounded-full border border-[#CDBDBA] bg-white px-5 text-[15px] font-medium text-ink">Count it</button>
        </form>
        <button type="button" onClick={onClose} className="inline-flex h-[46px] items-center text-sm text-ink underline">Decide later</button>
      </div>
    </div>
  );
}

function Filter({ pressed, color, label, onClick }: { pressed: boolean; color: string; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={pressed} onClick={onClick} className="inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-medium" style={{ background: pressed ? "#33130F" : "#FFFFFF", color: pressed ? "#FFFFFF" : "#33130F", borderColor: pressed ? "#33130F" : "#CDBDBA" }}>
      <span className="size-2.5 rounded-full" style={{ background: color }} />
      {label}
    </button>
  );
}
