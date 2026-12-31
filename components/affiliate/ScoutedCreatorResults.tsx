"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { DarkUgcCreator } from "@/lib/affiliate/darkugc";
import { researchCreatorOpenHref } from "@/lib/affiliate/research-record";
import { FilterDropdown } from "./FilterDropdown";
import { ScoutedCreator } from "./ScoutedCreator";
import { ScoutedCreatorAvatar } from "./ScoutedCreatorAvatar";

const ease = [0.22, 1, 0.36, 1] as const;

export type ScoutedCreatorResult = {
  creator: DarkUgcCreator;
  saved: boolean;
  saveAction?: ReactNode;
  applicationUrl?: string;
};

function dayValue(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

function prettyDay(value: string) {
  const day = dayValue(value);
  if (!day) return value;
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function uniqueLabels(values: string[]) {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))].sort((left, right) => left.localeCompare(right));
}

type SortKey = "" | "followers" | "views" | "posted";

const SORTS: { value: Exclude<SortKey, "">; label: string }[] = [
  { value: "followers", label: "Highest follower count" },
  { value: "views", label: "Highest views" },
  { value: "posted", label: "Last posted" },
];

function compactNumber(value: string) {
  const match = value.trim().replace(/,/g, "").match(/^([\d.]+)\s*([KMB])?$/i);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return null;
  const unit = (match[2] ?? "").toUpperCase();
  if (unit === "K") return amount * 1_000;
  if (unit === "M") return amount * 1_000_000;
  if (unit === "B") return amount * 1_000_000_000;
  return amount;
}

function sortValue(creator: DarkUgcCreator, sort: Exclude<SortKey, "">) {
  if (sort === "followers") return compactNumber(creator.followers);
  if (sort === "views") return compactNumber(creator.typicalViews) ?? compactNumber(creator.matchingViews) ?? compactNumber(creator.libraryViews);
  const day = dayValue(creator.lastPost);
  if (!day) return null;
  const time = Date.parse(`${day}T00:00:00Z`);
  return Number.isFinite(time) ? time : null;
}

function sortCreators(items: ScoutedCreatorResult[], sort: SortKey) {
  if (!sort) return items;
  return items.slice().sort((left, right) => {
    const leftValue = sortValue(left.creator, sort);
    const rightValue = sortValue(right.creator, sort);
    if (leftValue == null && rightValue == null) return 0;
    if (leftValue == null) return 1;
    if (rightValue == null) return -1;
    return rightValue - leftValue;
  });
}

function CompactCreator({
  creator,
  saved,
  saveAction,
  applicationUrl,
  open,
  onToggle,
}: ScoutedCreatorResult & { open: boolean; onToggle: () => void }) {
  const handle = creator.name.replace(/^@/, "");
  const rowRef = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (open) rowRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open]);
  const reachFacts = [
    creator.typicalViews ? `${creator.typicalViews} typical views` : "",
    creator.followers ? `${creator.followers} followers` : "",
  ].filter(Boolean);

  return (
    <article
      ref={rowRef}
      className={`group overflow-hidden rounded-[22px] border border-[#E8DEDC] bg-[#FBF8F7] text-[#2A1714] shadow-[0_1px_0_rgba(42,23,20,0.04)] transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:bg-white hover:shadow-[0_12px_28px_rgba(42,23,20,0.1)] motion-reduce:translate-none motion-reduce:transition-none ${open ? "ring-2 ring-[#33130F]" : ""}`}
    >
      <div className="flex flex-col gap-3 px-3.5 py-3 sm:flex-row sm:items-center sm:px-5">
        <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#33130F]">
          <span className="transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 motion-reduce:scale-100 motion-reduce:transition-none">
            <ScoutedCreatorAvatar name={creator.name} src={creator.avatarUrl} size={48} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="max-w-full truncate text-[17px] font-semibold leading-none transition-colors duration-200 group-hover:text-[#33130F] motion-reduce:transition-none">@{handle}</span>
              {creator.platform ? <span className="rounded-full bg-[#F7F3F2] px-2 py-0.5 text-xs font-semibold">{creator.platform}</span> : null}
              {creator.country ? <span className="rounded-full bg-[#F7F3F2] px-2 py-0.5 text-xs font-semibold">{creator.country}</span> : null}
              {creator.brands[0] ? <span className="max-w-[11rem] truncate rounded-full bg-[#F6B8B3] px-2 py-0.5 text-xs font-semibold sm:max-w-none">{creator.brands[0]}</span> : null}
            </span>
            {reachFacts.length || creator.lastPost ? (
              <span className="flex flex-col gap-0.5 text-sm text-[#4A3A37] sm:flex-row sm:flex-wrap sm:gap-x-1">
                {reachFacts.length ? <span>{reachFacts.join(" · ")}</span> : null}
                {creator.lastPost ? (
                  <span>
                    {reachFacts.length ? <span className="hidden sm:inline"> · </span> : null}
                    Last post {prettyDay(creator.lastPost)}
                  </span>
                ) : null}
              </span>
            ) : null}
          </span>
        </button>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:flex-wrap sm:items-center">
          <a
            href={researchCreatorOpenHref(creator.profileUrl) || creator.profileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center justify-center rounded-full border border-[#CDBDBA] bg-white px-[18px] text-sm font-medium text-ink sm:h-10"
          >
            Open Profile
          </a>
          {saved ? (
            <span className="inline-flex h-11 items-center justify-center rounded-full bg-[#DDF0E4] px-[18px] text-sm font-semibold text-[#1D6340] sm:h-10 sm:w-auto">✓ Saved</span>
          ) : (
            <div className="min-w-0 [&_button]:h-11 [&_button]:w-full [&_button]:justify-center sm:[&_button]:h-10 sm:[&_button]:w-auto">
              {saveAction}
            </div>
          )}
          <button
            type="button"
            aria-expanded={open}
            onClick={onToggle}
            className="inline-flex h-11 items-center justify-center rounded-full bg-[#33130F] px-[18px] text-sm font-semibold text-white transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#4A2A26] hover:scale-[1.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#33130F] motion-reduce:scale-100 motion-reduce:transition-none sm:h-10"
          >
            {open ? "Close" : "Review"}
          </button>
        </div>
      </div>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            key="creator-details"
            initial={reduce ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={reduce ? { duration: 0 } : { duration: 0.28, ease }}
            className="overflow-hidden border-t border-[#F0E8E6]"
          >
            <ScoutedCreator creator={creator} saved={saved} saveAction={saveAction} hideHeader applicationUrl={applicationUrl} />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </article>
  );
}

function matchesFilters(item: ScoutedCreatorResult, platform: string, country: string, brand: string) {
  if (platform && item.creator.platform !== platform) return false;
  if (country && item.creator.country !== country) return false;
  if (brand && !item.creator.brands.some((value) => value.trim() === brand)) return false;
  return true;
}

export function ScoutedCreatorResults({ items }: { items: ScoutedCreatorResult[] }) {
  const [openUrl, setOpenUrl] = useState<string | null>(null);
  const [platform, setPlatform] = useState("");
  const [country, setCountry] = useState("");
  const [brand, setBrand] = useState("");
  const [sort, setSort] = useState<SortKey>("");
  const platforms = useMemo(() => uniqueLabels(items.map((item) => item.creator.platform)), [items]);
  const countries = useMemo(() => uniqueLabels(items.map((item) => item.creator.country)), [items]);
  const brands = useMemo(() => uniqueLabels(items.flatMap((item) => item.creator.brands)), [items]);
  const filtered = sortCreators(items.filter((item) => matchesFilters(item, platform, country, brand)), sort);
  const narrowed = Boolean(platform || country || brand);
  const filtersOn = Boolean(narrowed || sort);
  const openVisible = Boolean(openUrl && filtered.some((item) => item.creator.profileUrl === openUrl));

  function closeIfHidden(nextPlatform: string, nextCountry: string, nextBrand: string) {
    if (!openUrl) return;
    const openItem = items.find((item) => item.creator.profileUrl === openUrl);
    if (!openItem || !matchesFilters(openItem, nextPlatform, nextCountry, nextBrand)) setOpenUrl(null);
  }

  function changePlatform(value: string) {
    setPlatform(value);
    closeIfHidden(value, country, brand);
  }

  function changeCountry(value: string) {
    setCountry(value);
    closeIfHidden(platform, value, brand);
  }

  function changeBrand(value: string) {
    setBrand(value);
    closeIfHidden(platform, country, value);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <FilterDropdown
          label="Platform"
          value={platform}
          onChange={changePlatform}
          options={[{ value: "", label: "All platforms" }, ...platforms.map((item) => ({ value: item, label: item }))]}
        />
        <FilterDropdown
          label="Country"
          value={country}
          onChange={changeCountry}
          options={[{ value: "", label: "All countries" }, ...countries.map((item) => ({ value: item, label: item }))]}
        />
        <FilterDropdown
          label="Brand"
          value={brand}
          onChange={changeBrand}
          options={[{ value: "", label: "All brands" }, ...brands.map((item) => ({ value: item, label: item }))]}
        />
        {SORTS.map((item) => {
          const on = sort === item.value;
          return (
            <button
              key={item.value}
              type="button"
              aria-pressed={on}
              onClick={() => setSort(on ? "" : item.value)}
              className={`inline-flex h-11 items-center rounded-full border px-[18px] text-sm font-medium transition-colors duration-[140ms] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${on ? "border-ink bg-ink text-white" : "border-[#E8DEDC] bg-white text-ink hover:border-[#CDBDBA] hover:bg-[#FBF9F8]"}`}
            >
              {item.label}
            </button>
          );
        })}
        {filtersOn ? (
          <button
            type="button"
            onClick={() => { setPlatform(""); setCountry(""); setBrand(""); setSort(""); }}
            className="h-11 rounded-full px-3 text-sm font-medium text-ink underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Clear filters
          </button>
        ) : null}
      </div>
      <p className="m-0 text-sm text-[#4A3A37]">
        {narrowed
          ? `${filtered.length} of ${items.length} creator${items.length === 1 ? "" : "s"}.`
          : `${items.length} creator${items.length === 1 ? "" : "s"}.`}{" "}
        Open one to review videos, build a brief, check fit, and reach out.
      </p>
      {filtered.length === 0 ? (
        <p className="m-0 text-sm text-[#4A3A37]">No creators match those filters.</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {filtered.map((item) => {
            const open = openVisible && openUrl === item.creator.profileUrl;
            return (
              <li key={item.creator.profileUrl}>
                <CompactCreator
                  {...item}
                  open={open}
                  onToggle={() => setOpenUrl(open ? null : item.creator.profileUrl)}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
