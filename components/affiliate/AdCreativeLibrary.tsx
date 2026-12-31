"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CopyId } from "./CopyId";

const ease = [0.22, 1, 0.36, 1] as const;
const copyClass =
  "inline-flex h-10 items-center rounded-full border border-[#CDBDBA] bg-white px-4 text-sm font-medium text-ink transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-ink/30 hover:bg-[#FBF8F7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-reduce:transition-none";

export type AdCreativeLibraryItem = {
  id: string;
  creator: string;
  trybeId: string;
  status: string;
  thumbnail: string;
  transcript: string;
  affiliateName: string;
  affiliateCode: string;
  adName: string;
  destination: string;
};

function statusTone(status: string) {
  const value = status.trim().toLowerCase();
  if (value === "approved") return "bg-[#DDF0E4] text-[#1D6340]";
  if (value === "rejected" || value === "declined") return "bg-[#FBE3DF] text-[#9B2C1F]";
  if (value) return "bg-[#EFECE1] text-[#5A2A24]";
  return "bg-white/90 text-[#4A3A37]";
}

export function AdCreativeLibrary({ items }: { items: AdCreativeLibraryItem[] }) {
  const reduce = useReducedMotion();
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const needle = query.trim().toLowerCase();
  const shown = useMemo(() => {
    if (!needle) return items;
    return items.filter((item) => `${item.creator} ${item.trybeId} ${item.affiliateName} ${item.affiliateCode} ${item.status}`.toLowerCase().includes(needle));
  }, [items, needle]);

  if (items.length === 0) {
    return (
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reduce ? { duration: 0 } : { duration: 0.28, ease }}
        className="rounded-2xl bg-white px-5 py-10 text-center"
      >
        <p className="text-base font-medium text-ink">No Trybe videos yet</p>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#4A3A37]">Create a program, invite an onboarded affiliate, and review the video in Trybe. Approved videos will land here as a library. Creators do not connect an ads account. Leader Health connects the brand Meta ad account in Trybe. For a partnership ad, the creator connects a Business or Creator Instagram in Trybe and approves the partnership-ad request in Instagram.</p>
      </motion.div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Search the ad creative library</span>
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpenId(null);
            }}
            placeholder="Search creator, affiliate, or trybe id"
            className="h-11 w-full rounded-full border border-[#CDBDBA] bg-white px-[18px] text-sm text-ink outline-none transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] placeholder:text-[#7A5C58] focus:border-ink/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-reduce:transition-none"
          />
        </label>
        <p className="shrink-0 text-sm text-[#4A3A37]">
          {shown.length} of {items.length} {items.length === 1 ? "video" : "videos"}
        </p>
      </div>
      {shown.length === 0 ? (
        <p className="rounded-2xl bg-white px-5 py-8 text-center text-sm text-[#4A3A37]">No videos match that search.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <AnimatePresence initial={false}>
            {shown.map((item, index) => {
              const open = openId === item.id;
              return (
                <motion.li
                  key={item.id}
                  layout={!reduce}
                  initial={reduce ? false : { opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  transition={reduce ? { duration: 0 } : { duration: 0.32, delay: Math.min(index, 8) * 0.04, ease }}
                  className="min-w-0"
                >
                  <motion.article
                    whileHover={reduce ? undefined : { y: -4 }}
                    transition={reduce ? { duration: 0 } : { duration: 0.22, ease }}
                    className="flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-[0_1px_0_rgba(51,17,16,0.04)] transition-shadow duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:shadow-[0_16px_40px_rgba(51,17,16,0.10)] motion-reduce:transition-none"
                  >
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setOpenId(open ? null : item.id)}
                      className="group relative block aspect-[4/5] w-full overflow-hidden bg-[#2A1714] text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white"
                    >
                      {item.thumbnail ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.thumbnail}
                          alt=""
                          className="h-full w-full object-cover transition duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                        />
                      ) : (
                        <span className="flex h-full items-end bg-gradient-to-br from-[#4A3A37] to-[#1A0E0C] p-3 text-xs font-medium text-white/80">No thumbnail</span>
                      )}
                      <span className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-xs font-medium ${statusTone(item.status)}`}>
                        {item.status ? item.status : "In Trybe"}
                      </span>
                    </button>
                    <div className="flex flex-1 flex-col gap-3 p-4 text-sm">
                      <div>
                        <p className="font-medium text-ink">{item.creator}</p>
                        {item.affiliateCode ? (
                          <p className="mt-1 text-[#4A3A37]">
                            Affiliate {item.affiliateName} · {item.affiliateCode}{" "}
                            <a href={`/admin/affiliates/accounts?code=${encodeURIComponent(item.affiliateCode)}&view=trybe`} className="underline underline-offset-4">
                              Open affiliate
                            </a>
                          </p>
                        ) : (
                          <p className="mt-1 text-[#4A3A37]">No affiliate linked to this Trybe creator yet.</p>
                        )}
                        <p className="mt-1 text-[#4A3A37]">trybe id {item.trybeId}</p>
                        <p className="mt-1 text-[#4A3A37]">{item.status ? `Trybe status ${item.status}. Approval stays in Trybe.` : "Approval stays in Trybe."}</p>
                      </div>
                      <div className="mt-auto flex flex-wrap gap-2">
                        <CopyId value={item.adName} label="Copy ad name" className={copyClass} />
                        <CopyId value={item.destination} label="Copy destination URL" className={copyClass} />
                      </div>
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setOpenId(open ? null : item.id)}
                        className="inline-flex h-10 items-center justify-center rounded-full bg-ink px-4 text-sm font-medium text-white transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-brown focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-reduce:transition-none"
                      >
                        {open ? "Hide transcript" : "View transcript"}
                      </button>
                      <AnimatePresence initial={false}>
                        {open ? (
                          <motion.div
                            key="transcript"
                            initial={reduce ? false : { height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                            transition={reduce ? { duration: 0 } : { duration: 0.28, ease }}
                            className="overflow-hidden"
                          >
                            <p className="whitespace-pre-line rounded-2xl bg-[#F7F3F2] px-3.5 py-3 leading-relaxed text-[#4A3A37]">
                              {item.transcript || "No transcript on this video."}
                            </p>
                          </motion.div>
                        ) : null}
                      </AnimatePresence>
                    </div>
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
