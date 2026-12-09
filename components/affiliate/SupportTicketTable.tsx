"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { SUPPORT_PRIORITIES, supportFilterLabel, supportFilterOrder, supportPriorityLabel, type SupportSide } from "@/lib/affiliate/support-rules";
import {
  SUPPORT_CREATED,
  SUPPORT_SORTS,
  SUPPORT_TABLE_DEFAULT,
  sortSupportRows,
  supportCreatedLabel,
  supportCsv,
  supportRowInFilter,
  supportRowMatches,
  supportRowMatchesExtras,
  supportSortLabel,
  supportTableFiltered,
  supportTableHref,
  supportTableState,
  type SupportRow,
  type SupportSort,
  type SupportTableState,
} from "@/lib/affiliate/support-table";
import { Dropdown, type DropdownOption } from "./Dropdown";
import { QueryLink } from "./QuerySwitch";
import { SupportPriorityBadge, SupportStatusPill, supportPrimaryButton, supportSecondaryButton } from "./SupportDesk";

const ease = [0.22, 1, 0.36, 1] as const;
const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
const columns = "md:grid md:grid-cols-[minmax(0,1fr)_11.5rem_6.5rem_6rem_6rem] md:items-center md:gap-4";

function Icon({ children, size = 16 }: { children: ReactNode; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}

const icons = {
  send: <path d="M21 3L10 14M21 3l-7 18-4-7-7-4 18-7z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  download: <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M20 20l-4.2-4.2" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
  status: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M8.5 12.5l2.3 2.3 4.7-5" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="14.5" rx="2.5" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
    </>
  ),
  urgency: <path d="M6 19v-4M10 19v-7M14 19v-10M18 19V5" />,
  sort: <path d="M7 5v14M4 16l3 3 3-3M17 19V5M14 8l3-3 3 3" />,
};

function FilterChip({
  icon,
  label,
  value,
  active,
  options,
  onChange,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  active: boolean;
  options: DropdownOption[];
  onChange: (value: string) => void;
}) {
  return (
    <Dropdown
      label={label}
      options={options}
      value={value}
      onChange={onChange}
      renderValue={(option) => (
        <>
          <Icon size={15}>{icon}</Icon>
          <span className="whitespace-nowrap">
            {label}: {option?.label}
          </span>
        </>
      )}
      triggerClassName={`inline-flex min-h-10 items-center gap-2 rounded-full border pr-3 pl-3.5 text-sm font-medium transition-colors duration-200 ${
        active ? "border-ink bg-ink text-white hover:bg-brown" : "border-ink/15 bg-white text-ink hover:bg-background"
      }`}
    />
  );
}

function SortHeader({ label, sort, current, next, align = "left" }: { label: string; sort: SupportSort[]; current: SupportSort; next: () => void; align?: "left" | "right" }) {
  const on = sort.includes(current);
  const arrow = current === "oldest" ? "↑" : "↓";
  return (
    <button
      type="button"
      onClick={next}
      aria-pressed={on}
      aria-label={`Sort by ${label.toLowerCase()}${on ? `, now ${supportSortLabel(current).toLowerCase()}` : ""}`}
      className={`inline-flex min-h-8 items-center gap-1 rounded-full px-1 text-xs font-semibold tracking-wide uppercase transition-colors ${on ? "text-ink" : "text-brown hover:text-ink"} ${
        align === "right" ? "justify-self-end" : ""
      } ${focusRing}`}
    >
      {label}
      <span className={on ? "" : "opacity-0"} aria-hidden>
        {arrow}
      </span>
    </button>
  );
}

function TicketRow({ row, href }: { row: SupportRow; href: string }) {
  return (
    <QueryLink href={href} className={`group flex flex-col gap-2 px-4 py-4 transition-colors hover:bg-background/60 sm:px-5 ${columns} ${focusRing} focus-visible:-outline-offset-2`}>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="flex items-start justify-between gap-3">
          <span className="flex min-w-0 items-center gap-2">
            {row.unread ? <span className="size-2 shrink-0 rounded-full bg-[#e33d4d]" aria-label="New reply" /> : null}
            <span className={`truncate text-[15px] ${row.unread ? "font-semibold" : "font-medium"}`}>{row.subject}</span>
          </span>
          <span className="shrink-0 text-xs text-brown md:hidden">{row.updated}</span>
        </span>
        <span className="truncate text-[13px] text-brown">
          {row.affiliate ? <span className="font-medium text-ink">{row.affiliate} · </span> : null}
          {row.topic} · {row.messages} {row.messages === 1 ? "message" : "messages"}
        </span>
        <span className="truncate text-[13px] text-ink/80">{row.preview}</span>
      </span>
      <span className="flex flex-wrap items-center gap-1.5 md:contents">
        <span className="md:justify-self-start">
          <SupportStatusPill label={row.statusLabel} tone={row.tone} />
        </span>
        <span className={`md:justify-self-start ${row.status === "closed" ? "opacity-55" : ""}`}>
          <SupportPriorityBadge priority={row.priority} />
        </span>
        <span className="hidden text-sm text-brown tabular-nums md:block">{row.created}</span>
        <span className="hidden text-right text-sm text-brown tabular-nums md:block">{row.updated}</span>
      </span>
    </QueryLink>
  );
}

function csvDate(iso: string) {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function download(rows: SupportRow[], side: SupportSide) {
  const blob = new Blob([supportCsv(rows, csvDate, side)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `leader-health-support-tickets-${csvDate(new Date().toISOString()).slice(0, 10)}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const sideCopy = {
  affiliate: {
    title: "Your support tickets",
    search: "Search by subject, topic, message, file name, or ticket ID…",
    empty: "No support tickets yet. Create one to get started.",
  },
  admin: {
    title: "Affiliate support tickets",
    search: "Search by subject, affiliate, topic, message, file name, or ticket ID…",
    empty: "No tickets yet. Affiliates can open one from Support in their dashboard.",
  },
} as const;

/** A support ticket list. Search, filters, and sort run in the browser and stay in the URL. */
export function SupportTicketTable({ rows, base, now, side = "affiliate", children }: { rows: SupportRow[]; base: string; now: number; side?: SupportSide; children?: ReactNode }) {
  const copy = sideCopy[side];
  const canCreate = side === "affiliate";
  const params = useSearchParams();
  const reduce = useReducedMotion();
  const fromUrl = supportTableState((key) => params.get(key));
  const [search, setSearch] = useState(fromUrl.q);
  const state: SupportTableState = { ...fromUrl, q: search.replace(/\s+/g, " ").trim().slice(0, 100) };

  function update(next: Partial<SupportTableState>) {
    const live = new URLSearchParams(window.location.search);
    window.history.replaceState(null, "", supportTableHref(base, { ...supportTableState((key) => live.get(key)), ...next }));
  }

  function changeSearch(value: string) {
    setSearch(value);
    update({ q: value.replace(/\s+/g, " ").trim().slice(0, 100) });
  }

  function reset(filter: SupportTableState["filter"]) {
    setSearch("");
    window.history.replaceState(null, "", supportTableHref(base, { ...SUPPORT_TABLE_DEFAULT, filter, sort: state.sort }));
  }

  const shown = sortSupportRows(
    rows.filter((row) => supportRowMatches(row, state, now)),
    state.sort,
    side,
  );
  const extras = rows.filter((row) => supportRowMatchesExtras(row, state, now));
  const statusOptions = supportFilterOrder(side).map((item) => ({
    value: item,
    label: supportFilterLabel(item, side),
    count: extras.filter((row) => supportRowInFilter(row, item)).length,
  }));
  const createHref = supportTableHref(base, state, { new: "1" });
  const filtered = supportTableFiltered(state);

  return (
    <section aria-labelledby="support-table-title" className="rounded-[28px] bg-white">
      <div className="relative z-10 flex flex-col gap-3 rounded-t-[28px] border-b border-ink/10 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#e33d4d] text-white">
              <Icon size={18}>{icons.send}</Icon>
            </span>
            <div className="flex min-w-0 flex-col">
              <h3 id="support-table-title" className="text-lg leading-tight font-medium">
                {copy.title}
              </h3>
              <p className="text-sm text-brown tabular-nums" aria-live="polite">
                {shown.length} of {rows.length}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => download(shown, side)} disabled={shown.length === 0} className={`${supportSecondaryButton} min-h-10 px-4 disabled:cursor-not-allowed disabled:opacity-50`}>
              <Icon size={15}>{icons.download}</Icon>
              Export CSV
            </button>
            {canCreate ? (
              <QueryLink href={createHref} className={`${supportPrimaryButton} min-h-10 px-4`}>
                <Icon size={15}>{icons.plus}</Icon>
                Create support ticket
              </QueryLink>
            ) : null}
          </div>
        </div>

        <label className="relative flex items-center">
          <span className="sr-only">Search tickets</span>
          <span className="pointer-events-none absolute left-4 text-brown">
            <Icon size={16}>{icons.search}</Icon>
          </span>
          <input
            type="search"
            value={search}
            maxLength={100}
            onChange={(event) => changeSearch(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && search) {
                event.preventDefault();
                changeSearch("");
              }
            }}
            placeholder={copy.search}
            className={`min-h-11 w-full rounded-full border border-ink/15 bg-white pr-11 pl-11 text-[15px] text-ink placeholder:text-brown/70 [&::-webkit-search-cancel-button]:hidden ${focusRing}`}
          />
          {search ? (
            <button type="button" onClick={() => changeSearch("")} aria-label="Clear search" className={`absolute right-2 grid size-8 place-items-center rounded-full text-brown transition-colors hover:bg-background hover:text-ink ${focusRing}`}>
              <Icon size={14}>{icons.close}</Icon>
            </button>
          ) : null}
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <FilterChip icon={icons.status} label="Status" value={state.filter} active={state.filter !== "active"} options={statusOptions} onChange={(value) => update({ filter: value as SupportTableState["filter"] })} />
          <FilterChip
            icon={icons.calendar}
            label="Created"
            value={state.created}
            active={state.created !== "any"}
            options={SUPPORT_CREATED.map((item) => ({ value: item, label: supportCreatedLabel(item) }))}
            onChange={(value) => update({ created: value as SupportTableState["created"] })}
          />
          <FilterChip
            icon={icons.urgency}
            label="Urgency"
            value={state.urgency}
            active={state.urgency !== "any"}
            options={[
              { value: "any", label: "Any" },
              ...[...SUPPORT_PRIORITIES].reverse().map((item) => ({ value: item, label: supportPriorityLabel(item), content: <SupportPriorityBadge priority={item} /> })),
            ]}
            onChange={(value) => update({ urgency: value as SupportTableState["urgency"] })}
          />
          <FilterChip
            icon={icons.sort}
            label="Sort"
            value={state.sort}
            active={state.sort !== "attention"}
            options={SUPPORT_SORTS.map((item) => ({ value: item, label: supportSortLabel(item) }))}
            onChange={(value) => update({ sort: value as SupportSort })}
          />
          {filtered && rows.length ? (
            <button type="button" onClick={() => reset(SUPPORT_TABLE_DEFAULT.filter)} className={`inline-flex min-h-10 items-center rounded-full px-3 text-sm font-medium text-ink underline-offset-4 hover:underline ${focusRing}`}>
              Clear filters
            </button>
          ) : null}
        </div>
      </div>

      <div className={children ? "overflow-hidden" : "overflow-hidden rounded-b-[28px]"}>
        {shown.length ? (
          <>
            <div className={`hidden border-b border-ink/10 px-5 py-2 ${columns}`}>
              <SortHeader label="Ticket" sort={["attention"]} current={state.sort} next={() => update({ sort: "attention" })} />
              <span className="text-xs font-semibold tracking-wide text-brown uppercase">Status</span>
              <SortHeader label="Urgency" sort={["urgency"]} current={state.sort} next={() => update({ sort: "urgency" })} />
              <SortHeader label="Created" sort={["newest", "oldest"]} current={state.sort} next={() => update({ sort: state.sort === "newest" ? "oldest" : "newest" })} />
              <SortHeader label="Updated" sort={["updated"]} current={state.sort} next={() => update({ sort: "updated" })} align="right" />
            </div>
            <ul className="divide-y divide-ink/10" aria-label="Tickets">
              <AnimatePresence initial={false}>
                {shown.map((row) => (
                  <motion.li
                    key={row.id}
                    layout={reduce ? false : "position"}
                    initial={reduce ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, transition: { duration: 0.12 } }}
                    transition={{ duration: 0.24, ease }}
                  >
                    <TicketRow row={row} href={supportTableHref(base, state, { ticket: row.id })} />
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </>
        ) : (
          <div className="flex flex-col items-center gap-4 px-6 py-14 text-center">
            {rows.length === 0 ? (
              <>
                <p className="max-w-md text-[15px] text-brown">{copy.empty}</p>
                {canCreate ? (
                  <QueryLink href={createHref} className={`${supportPrimaryButton} min-h-10 px-4`}>
                    <Icon size={15}>{icons.plus}</Icon>
                    Create support ticket
                  </QueryLink>
                ) : null}
              </>
            ) : (
              <>
                <p className="max-w-md text-[15px] text-brown">
                  {state.q ? `No tickets match “${state.q}”` : "No tickets match these filters"}
                  {state.filter !== "all" ? ` in ${supportFilterLabel(state.filter, side)}` : ""}.
                </p>
                <button type="button" onClick={() => reset("all")} className={`${supportSecondaryButton} min-h-10 px-4`}>
                  Show all tickets
                </button>
              </>
            )}
          </div>
        )}
      </div>
      {children}
    </section>
  );
}
