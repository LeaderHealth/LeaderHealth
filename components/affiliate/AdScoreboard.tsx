"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { researchMoney, researchReturn } from "@/lib/affiliate/research-record";

const ease = [0.22, 1, 0.36, 1] as const;

export type AdScoreboardItem = {
  id: string;
  name: string;
  spendCents: number | null;
  purchases: number | null;
  returnRatio: number | null;
  earningsCents: number | null;
  affiliateName: string;
  affiliateCode: string;
};

type SortKey = "spend" | "purchases" | "return" | "earnings" | "name";
type LinkFilter = "all" | "linked" | "unlinked";

const SORTS: { id: SortKey; label: string }[] = [
  { id: "spend", label: "Spend" },
  { id: "purchases", label: "Purchases" },
  { id: "return", label: "Return" },
  { id: "earnings", label: "Trybe earnings" },
  { id: "name", label: "Name" },
];

const TILES: { sort: SortKey; label: string; note: string }[] = [
  { sort: "spend", label: "Ad spend", note: "Across the creators shown" },
  { sort: "purchases", label: "Ad purchases", note: "Reporting only" },
  { sort: "return", label: "Ad return", note: "Average of collected return" },
  { sort: "earnings", label: "Trybe earnings", note: "Paid in Trybe" },
];

function collectedSum(values: Array<number | null>) {
  const known = values.filter((value): value is number => value != null);
  if (known.length === 0) return null;
  return known.reduce((total, value) => total + value, 0);
}

function sortValue(item: AdScoreboardItem, sort: SortKey) {
  if (sort === "spend") return item.spendCents;
  if (sort === "purchases") return item.purchases;
  if (sort === "return") return item.returnRatio;
  if (sort === "earnings") return item.earningsCents;
  return null;
}

function tileValue(sort: SortKey, spendTotal: number | null, purchaseTotal: number | null, returnAverage: number | null, earningsTotal: number | null) {
  if (sort === "spend") return researchMoney(spendTotal);
  if (sort === "purchases") return purchaseTotal == null ? "Not collected" : String(purchaseTotal);
  if (sort === "return") return researchReturn(returnAverage);
  return researchMoney(earningsTotal);
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function AdScoreboard({ items }: { items: AdScoreboardItem[] }) {
  const reduce = useReducedMotion();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("spend");
  const [linkFilter, setLinkFilter] = useState<LinkFilter>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const needle = query.trim().toLowerCase();

  const shown = useMemo(() => {
    const filtered = items.filter((item) => {
      if (linkFilter === "linked" && !item.affiliateCode) return false;
      if (linkFilter === "unlinked" && item.affiliateCode) return false;
      if (!needle) return true;
      return `${item.name} ${item.affiliateName} ${item.affiliateCode}`.toLowerCase().includes(needle);
    });
    return filtered.slice().sort((left, right) => {
      if (sort === "name") return left.name.localeCompare(right.name);
      const leftValue = sortValue(left, sort);
      const rightValue = sortValue(right, sort);
      if (leftValue == null && rightValue == null) return left.name.localeCompare(right.name);
      if (leftValue == null) return 1;
      if (rightValue == null) return -1;
      return rightValue - leftValue || left.name.localeCompare(right.name);
    });
  }, [items, linkFilter, needle, sort]);

  const spendTotal = collectedSum(shown.map((item) => item.spendCents));
  const purchaseTotal = collectedSum(shown.map((item) => item.purchases));
  const earningsTotal = collectedSum(shown.map((item) => item.earningsCents));
  const returnValues = shown.map((item) => item.returnRatio).filter((value): value is number => value != null);
  const returnAverage = returnValues.length ? returnValues.reduce((total, value) => total + value, 0) / returnValues.length : null;
  const topSpend = Math.max(0, ...shown.map((item) => item.spendCents ?? 0));

  if (items.length === 0) {
    return (
      <motion.div
        initial={false}
        animate={{ opacity: 1, y: 0 }}
        transition={reduce ? { duration: 0 } : { duration: 0.28, ease }}
        className="rounded-2xl bg-white px-5 py-10 text-center"
      >
        <p className="text-base font-medium text-ink">No creator results for this period</p>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#4A3A37]">Invite onboarded affiliates in Trybe after a program exists. Spend, purchases, return, and Trybe earnings will show here as reporting.</p>
      </motion.div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {TILES.map((tile, index) => {
          const active = sort === tile.sort;
          return (
            <motion.button
              key={tile.label}
              type="button"
              aria-pressed={active}
              onClick={() => setSort(tile.sort)}
              initial={false}
              animate={{ opacity: 1, y: 0 }}
              whileHover={reduce ? undefined : { y: -3 }}
              whileTap={reduce ? undefined : { scale: 0.985 }}
              transition={reduce ? { duration: 0 } : { duration: 0.28, delay: index * 0.04, ease }}
              className={`lh-rise rounded-2xl px-4 py-3.5 text-left transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-reduce:transition-none ${active ? "bg-ink text-white hover:bg-brown hover:text-white shadow-[0_12px_28px_rgba(51,17,16,0.16)]" : "bg-white text-ink hover:bg-[#FBF8F7] hover:text-ink hover:shadow-[0_10px_24px_rgba(51,17,16,0.08)]"}`}
              style={{ "--rise-step": index } as CSSProperties}
            >
              <p className={`text-sm ${active ? "text-white" : "text-[#4A3A37]"}`}>{tile.label}</p>
              <p className={`mt-1 text-2xl font-medium tracking-tight ${active ? "text-white" : "text-ink"}`}>{tileValue(tile.sort, spendTotal, purchaseTotal, returnAverage, earningsTotal)}</p>
              <p className={`mt-1 text-[13px] ${active ? "text-white" : "text-[#6B5A57]"}`}>{active ? "Sorted by this" : tile.note}</p>
            </motion.button>
          );
        })}
      </div>

      <div className="flex flex-col gap-3">
        <label className="min-w-0">
          <span className="sr-only">Search the ad scoreboard</span>
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpenId(null);
            }}
            placeholder="Search creator or affiliate"
            className="h-11 w-full rounded-full border border-[#CDBDBA] bg-white px-[18px] text-sm text-ink outline-none transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] placeholder:text-[#7A5C58] focus:border-ink/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-reduce:transition-none"
          />
        </label>
        <div className="flex flex-col gap-2">
          <p className="text-[13px] font-medium text-[#6B5A57]">Show</p>
          <div className="flex flex-wrap items-center gap-2">
            {([["all", "All creators"], ["linked", "Linked"], ["unlinked", "Unlinked"]] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={linkFilter === id}
                onClick={() => {
                  setLinkFilter(id);
                  setOpenId(null);
                }}
                className={`inline-flex h-10 items-center rounded-full border px-4 text-sm font-medium transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${linkFilter === id ? "border-ink bg-ink text-white hover:bg-brown hover:text-white" : "border-[#CDBDBA] bg-white text-ink hover:bg-[#FBF8F7] hover:text-ink"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-[13px] font-medium text-[#6B5A57]">Sort by</p>
          <div className="flex flex-wrap items-center gap-2">
            {SORTS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={sort === item.id}
                onClick={() => setSort(item.id)}
                className={`inline-flex h-10 items-center rounded-full border px-4 text-sm font-medium transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${sort === item.id ? "border-ink bg-ink text-white hover:bg-brown hover:text-white" : "border-[#CDBDBA] bg-white text-ink hover:bg-[#FBF8F7] hover:text-ink"}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <p className="text-sm text-[#4A3A37]">
          {shown.length} of {items.length} {items.length === 1 ? "creator" : "creators"} · tap a creator for details
        </p>
      </div>

      {shown.length === 0 ? (
        <motion.p
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl bg-white px-5 py-8 text-center text-sm text-[#4A3A37]"
        >
          No creators match that search.
        </motion.p>
      ) : (
        <ul className="flex flex-col gap-3">
          <AnimatePresence initial={false}>
            {shown.map((item, index) => {
              const open = openId === item.id;
              const spendShare = topSpend > 0 && item.spendCents != null ? Math.round((item.spendCents / topSpend) * 100) : 0;
              return (
                <motion.li
                  key={item.id}
                  layout={!reduce}
                  initial={false}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  transition={reduce ? { duration: 0 } : { duration: 0.3, ease }}
                >
                  <motion.article
                    whileHover={reduce ? undefined : { y: -2 }}
                    transition={reduce ? { duration: 0 } : { duration: 0.2, ease }}
                    className="lh-rise overflow-hidden rounded-2xl bg-white text-ink shadow-[0_1px_0_rgba(51,17,16,0.04)] transition-shadow duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-white hover:text-ink hover:shadow-[0_14px_36px_rgba(51,17,16,0.10)] motion-reduce:transition-none"
                    style={{ "--rise-step": Math.min(index, 8) } as CSSProperties}
                  >
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setOpenId(open ? null : item.id)}
                      className="w-full bg-transparent p-4 text-left text-sm text-ink hover:bg-transparent hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ink"
                    >
                      <span className="flex items-start gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#F3EBE9] text-sm font-medium text-ink">
                          {initials(item.name)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-start justify-between gap-3">
                            <span>
                              <span className="block font-medium text-ink">{item.name}</span>
                              <span className="mt-1 block text-[#4A3A37]">
                                {item.affiliateCode ? `Affiliate ${item.affiliateName} · ${item.affiliateCode}` : "No affiliate linked"}
                              </span>
                            </span>
                            <span className="flex items-center gap-2 text-[#7A5C58]">
                              <span className="text-xs">#{index + 1}</span>
                              <motion.span
                                aria-hidden
                                animate={{ rotate: open ? 180 : 0 }}
                                transition={reduce ? { duration: 0 } : { duration: 0.22, ease }}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#F7F3F2] text-ink"
                              >
                                ▾
                              </motion.span>
                            </span>
                          </span>
                          <span className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                            <span>
                              <span className="block text-[#7A5C58]">Ad spend</span>
                              {researchMoney(item.spendCents)}
                            </span>
                            <span>
                              <span className="block text-[#7A5C58]">Ad purchases</span>
                              {item.purchases == null ? "Not collected" : item.purchases}
                            </span>
                            <span>
                              <span className="block text-[#7A5C58]">Ad return</span>
                              {researchReturn(item.returnRatio)}
                            </span>
                            <span>
                              <span className="block text-[#7A5C58]">Trybe earnings</span>
                              {researchMoney(item.earningsCents)}
                              <span className="mt-1 block text-[#4A3A37]">Paid in Trybe</span>
                            </span>
                          </span>
                        </span>
                      </span>
                    </button>
                    <div className="px-4 pb-3">
                      <div className="mb-1.5 flex items-center justify-between text-[12px] text-[#7A5C58]">
                        <span>Share of top spend</span>
                        <span>{item.spendCents == null ? "Not collected" : `${spendShare}%`}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-[#E8DEDC]">
                        <div
                          className="h-1.5 rounded-full bg-ink transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                          style={{ width: `${spendShare}%` }}
                        />
                      </div>
                    </div>
                    <AnimatePresence initial={false}>
                      {open ? (
                        <motion.div
                          key="details"
                          initial={reduce ? false : { height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                          transition={reduce ? { duration: 0 } : { duration: 0.28, ease }}
                          className="overflow-hidden border-t border-[#F0E8E6]"
                        >
                          <div className="flex flex-col gap-3 px-4 py-4 text-sm text-[#4A3A37] sm:flex-row sm:items-center sm:justify-between">
                            <p>Reporting only. Not affiliate pay. These amounts stay off Payouts and Campaign ROI.</p>
                            {item.affiliateCode ? (
                              <a
                                href={`/admin/affiliates/accounts?code=${encodeURIComponent(item.affiliateCode)}&view=trybe`}
                                className="inline-flex h-10 items-center justify-center rounded-full bg-ink px-4 text-sm font-medium text-white transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-brown focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-reduce:transition-none"
                              >
                                Open affiliate
                              </a>
                            ) : (
                              <span>Link this Trybe creator on the affiliate Trybe tab.</span>
                            )}
                          </div>
                        </motion.div>
                      ) : null}
                    </AnimatePresence>
                  </motion.article>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}
