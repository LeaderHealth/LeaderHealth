"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CopyId } from "@/components/affiliate/CopyId";
import {
  createResearchApplicationLinkAction,
  linkResearchAffiliateAction,
  markResearchContactedAction,
  saveResearchCreatorEmailAction,
} from "@/app/admin/affiliates/research-actions";
import { RESEARCH_STATUSES, researchCreatorOpenHref, researchStatusLabel, type ResearchStatus } from "@/lib/affiliate/research-record";
import type { ResearchCreator } from "@/lib/affiliate/research-store";
import { ScoutedCreatorAvatar } from "./ScoutedCreatorAvatar";

const ease = [0.22, 1, 0.36, 1] as const;
const OPEN_KEY = "saved-research-open";
const openListeners = new Set<() => void>();

function subscribeOpenId(onStoreChange: () => void) {
  openListeners.add(onStoreChange);
  return () => { openListeners.delete(onStoreChange); };
}

function readOpenId() {
  return sessionStorage.getItem(OPEN_KEY);
}

function writeOpenId(id: string | null) {
  if (id) sessionStorage.setItem(OPEN_KEY, id);
  else sessionStorage.removeItem(OPEN_KEY);
  openListeners.forEach((listener) => listener());
}
const fieldClass = "h-11 w-full rounded-full border border-[#CDBDBA] bg-white px-[18px] text-sm text-ink";
const quietClass = "inline-flex h-11 items-center justify-center rounded-full border border-[#CDBDBA] bg-white px-[18px] text-sm font-medium text-ink sm:h-10";
const solidClass = "inline-flex h-11 items-center justify-center rounded-full bg-ink px-[22px] text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-[#CDBDBA] disabled:text-white";

const STATUS_CHIP: Record<ResearchStatus, string> = {
  saved: "bg-[#F7F3F2] text-[#4A3A37]",
  contacted: "bg-[#FBEFD6] text-[#7A4E00]",
  invited: "bg-[#E8F1FB] text-[#1D4E89]",
  applied: "bg-[#F6E4E2] text-[#7A2E2A]",
  onboarded: "bg-[#DDF0E4] text-[#1D6340]",
};

export type SavedResearchCreator = ResearchCreator & { applicationUrl: string };

function nextStepCopy(creator: ResearchCreator) {
  if (creator.status === "onboarded") return "This creator is an affiliate. Open the profile for campaigns, posts, and marketing pay. Use Trybe only if you need an ad video.";
  if (!creator.email) return "Next: add a business email. DarkUGC does not provide one.";
  if (creator.status === "saved") return "Next: send outreach, then mark this creator contacted.";
  if (creator.status === "contacted") return "Next: create an application link and paste it into the message. Nothing is sent from this card.";
  if (creator.status === "invited") return "Next: wait for them to apply with this same email. Copy the link if you still need to send it.";
  if (creator.status === "applied") return "Next: approve the application. If they used a different email, link the affiliate account below.";
  return "";
}

function EmailForm({ creator, query, label }: { creator: ResearchCreator; query: string; label: string }) {
  return (
    <form action={saveResearchCreatorEmailAction} className="flex flex-col gap-2 sm:flex-row">
      <input type="hidden" name="id" value={creator.id} />
      <input type="hidden" name="q" value={query} />
      <label className="min-w-0 flex-1">
        <span className="mb-1.5 block text-xs font-semibold text-[#4A3A37]">{label}</span>
        <input name="email" type="email" defaultValue={creator.email} placeholder="name@brand.com" className={fieldClass} required />
      </label>
      <button type="submit" className={`${solidClass} sm:mt-6`}>{creator.email ? "Update email" : "Save email"}</button>
    </form>
  );
}

function SavedCreatorDetails({
  creator,
  query,
  affiliates,
}: {
  creator: SavedResearchCreator;
  query: string;
  affiliates: { code: string; name: string }[];
}) {
  const applyUrl = creator.applicationUrl;
  const mail = creator.email ? `mailto:${creator.email}?subject=${encodeURIComponent(creator.name)}` : "";
  const statusIndex = RESEARCH_STATUSES.indexOf(creator.status);

  return (
    <div className="flex flex-col gap-4 px-3.5 py-4 text-sm sm:px-5 sm:py-5">
      <div className="flex flex-col gap-3">
        <ol className="flex flex-wrap gap-1.5" aria-label="Recruitment progress">
          {RESEARCH_STATUSES.map((status, index) => {
            const done = index <= statusIndex;
            return (
              <li
                key={status}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${done ? "bg-ink text-white" : "bg-white text-[#7A5C58]"}`}
              >
                {researchStatusLabel(status)}
              </li>
            );
          })}
        </ol>
        <p className="rounded-2xl bg-white px-3.5 py-3 text-[#4A3A37]">{nextStepCopy(creator)}</p>
        <div className="flex flex-wrap gap-2">
          {mail ? <a href={mail} className={quietClass}>Email them</a> : null}
          {creator.affiliateCode ? <a href={`/admin/affiliates/accounts?code=${encodeURIComponent(creator.affiliateCode)}`} className={quietClass}>Open affiliate</a> : null}
        </div>
      </div>

      <section className="flex flex-col gap-2 rounded-2xl border border-[#E8DEDC] bg-white p-3.5">
        <h3 className="text-sm font-semibold text-ink">1. Business email</h3>
        {creator.email ? (
          <>
            <p className="text-[#4A3A37]">{creator.email}</p>
            <details>
              <summary className="cursor-pointer text-sm font-medium text-ink underline-offset-4 hover:underline">Change email</summary>
              <div className="mt-3">
                <EmailForm creator={creator} query={query} label="New business email" />
              </div>
            </details>
          </>
        ) : (
          <EmailForm creator={creator} query={query} label="Business email" />
        )}
      </section>

      <section className="flex flex-col gap-2 rounded-2xl border border-[#E8DEDC] bg-white p-3.5">
        <h3 className="text-sm font-semibold text-ink">2. Outreach</h3>
        {creator.status === "saved" ? (
          <>
            <p className="text-[#4A3A37]">After you email or DM them, mark this creator contacted.</p>
            <form action={markResearchContactedAction}>
              <input type="hidden" name="id" value={creator.id} />
              <input type="hidden" name="q" value={query} />
              <button type="submit" className={creator.email ? solidClass : quietClass}>Mark contacted</button>
            </form>
          </>
        ) : (
          <p className="text-[#4A3A37]">Outreach is marked {researchStatusLabel(creator.status).toLowerCase()}.</p>
        )}
      </section>

      <section className="flex flex-col gap-2 rounded-2xl border border-[#E8DEDC] bg-white p-3.5">
        <h3 className="text-sm font-semibold text-ink">3. Application link</h3>
        {!creator.email ? <p className="text-[#4A3A37]">Save a business email before creating the application link.</p> : null}
        {creator.email && !applyUrl ? <p className="text-[#4A3A37]">Create a link, then paste it into the outreach message. Nothing is sent from this card.</p> : null}
        {applyUrl ? <p className="text-[#4A3A37]">The application link is ready. Copy it into the outreach message.</p> : null}
        <div className="flex flex-wrap gap-2">
          {applyUrl ? <CopyId value={applyUrl} label="Copy application link" className={solidClass} /> : null}
          <form action={createResearchApplicationLinkAction}>
            <input type="hidden" name="id" value={creator.id} />
            <input type="hidden" name="q" value={query} />
            <input type="hidden" name="email" value={creator.email} />
            <button type="submit" className={applyUrl ? quietClass : solidClass} disabled={!creator.email}>
              {applyUrl ? "Create a new link" : "Create application link"}
            </button>
          </form>
        </div>
      </section>

      {creator.status !== "onboarded" ? (
        <details className="rounded-2xl border border-[#E8DEDC] bg-white p-3.5">
          <summary className="cursor-pointer text-sm font-semibold text-ink">Already an affiliate? Link the account</summary>
          <p className="mt-2 text-[#4A3A37]">Use this if they already have an account, or if they applied with a different email.</p>
          <form action={linkResearchAffiliateAction} className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input type="hidden" name="id" value={creator.id} />
            <input type="hidden" name="q" value={query} />
            <label className="min-w-0 flex-1">
              <span className="mb-1.5 block text-xs font-semibold text-[#4A3A37]">Affiliate account</span>
              <select name="code" defaultValue="" className={fieldClass} required>
                <option value="">Choose an affiliate account</option>
                {affiliates.map((affiliate) => (
                  <option key={affiliate.code} value={affiliate.code}>{affiliate.name} · {affiliate.code}</option>
                ))}
              </select>
            </label>
            <button type="submit" className={`${quietClass} sm:mt-6`}>Link affiliate</button>
          </form>
        </details>
      ) : (
        <p className="text-[#4A3A37]">Linked affiliate {creator.affiliateCode}.</p>
      )}
    </div>
  );
}

function CompactSavedCreator({
  creator,
  query,
  affiliates,
  open,
  onToggle,
}: {
  creator: SavedResearchCreator;
  query: string;
  affiliates: { code: string; name: string }[];
  open: boolean;
  onToggle: () => void;
}) {
  const handle = creator.name.replace(/^@/, "");
  const rowRef = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (open) rowRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open]);

  return (
    <article
      ref={rowRef}
      className={`group overflow-hidden rounded-[22px] border border-[#E8DEDC] bg-[#FBF8F7] text-[#2A1714] shadow-[0_1px_0_rgba(42,23,20,0.04)] transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:bg-white hover:shadow-[0_12px_28px_rgba(42,23,20,0.1)] motion-reduce:translate-none motion-reduce:transition-none ${open ? "ring-2 ring-[#33130F]" : ""}`}
    >
      <div className="flex flex-col gap-3 px-3.5 py-3 sm:flex-row sm:items-center sm:px-5">
        <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#33130F]">
          <span className="transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 motion-reduce:scale-100 motion-reduce:transition-none">
            <ScoutedCreatorAvatar name={creator.name} src="" size={48} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="max-w-full truncate text-[17px] font-semibold leading-none transition-colors duration-200 group-hover:text-[#33130F] motion-reduce:transition-none">{creator.name.startsWith("@") ? creator.name : `@${handle}`}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_CHIP[creator.status]}`}>{researchStatusLabel(creator.status)}</span>
              {creator.brands[0] ? <span className="max-w-[11rem] truncate rounded-full bg-[#F6B8B3] px-2 py-0.5 text-xs font-semibold sm:max-w-none">{creator.brands[0]}</span> : null}
            </span>
            <span className="flex flex-col gap-0.5 text-sm text-[#4A3A37]">
              <span>{creator.email || "No email yet"}</span>
              <span className="line-clamp-2">{nextStepCopy(creator)}</span>
            </span>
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
          <button
            type="button"
            aria-expanded={open}
            onClick={onToggle}
            className="inline-flex h-11 items-center justify-center rounded-full bg-[#33130F] px-[18px] text-sm font-semibold text-white transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#4A2A26] hover:scale-[1.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#33130F] motion-reduce:scale-100 motion-reduce:transition-none sm:h-10"
          >
            {open ? "Close" : "Open"}
          </button>
        </div>
      </div>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            key="saved-creator-details"
            initial={reduce ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={reduce ? { duration: 0 } : { duration: 0.28, ease }}
            className="overflow-hidden border-t border-[#F0E8E6]"
          >
            <SavedCreatorDetails creator={creator} query={query} affiliates={affiliates} />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </article>
  );
}

export function SavedResearchCreators({
  creators,
  query,
  affiliates,
  loadError,
}: {
  creators: SavedResearchCreator[];
  query: string;
  affiliates: { code: string; name: string }[];
  loadError: boolean;
}) {
  const storedId = useSyncExternalStore(subscribeOpenId, readOpenId, () => null);
  const openId = storedId && creators.some((creator) => creator.id === storedId) ? storedId : null;

  function toggle(id: string) {
    writeOpenId(openId === id ? null : id);
  }

  if (loadError) return <p className="text-sm text-[#4A3A37]">Saved creators are unavailable right now.</p>;
  if (creators.length === 0) return <p className="text-sm text-[#4A3A37]">No creators saved yet. Search above, then save a creator to start outreach.</p>;

  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-sm text-[#4A3A37]">
        {creators.length} saved creator{creators.length === 1 ? "" : "s"}. Open one to add a business email, send outreach, and create an application link.
      </p>
      <ul className="flex flex-col gap-2.5">
        {creators.map((creator) => {
          const open = openId === creator.id;
          return (
            <li key={creator.id}>
              <CompactSavedCreator
                creator={creator}
                query={query}
                affiliates={affiliates}
                open={open}
                onToggle={() => toggle(creator.id)}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
