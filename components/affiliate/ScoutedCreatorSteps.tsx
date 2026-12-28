"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { DarkUgcCreator, DarkUgcVideoStat } from "@/lib/affiliate/darkugc";
import { researchCreatorOpenHref } from "@/lib/affiliate/research-record";
import {
  BRIEF_ANSWERS,
  BRIEF_PRESETS,
  briefBaseLines,
  generateBrief,
  briefGuards,
  briefReady,
  briefScriptText,
  bannedBriefWord,
  briefShowsNextStep,
  dmChannelLabel,
  fitChecks,
  inferBriefLang,
  outreachMessage,
  outreachPayload,
  scriptPreview,
  type BriefAnswer,
  type BriefLang,
  type BriefLen,
  type BriefPreset,
  type ReachChannel,
  type ScoutStep,
} from "@/lib/affiliate/scouted-creator-flow";
import { ScoutedVideoThumb } from "./ScoutedVideoThumb";

type SortKey = "views" | "engagement" | "newest";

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

function percentNumber(value: string) {
  const amount = Number(value.replace("%", "").trim());
  return Number.isFinite(amount) ? amount : null;
}

function dayValue(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

function prettyDay(value: string) {
  const day = dayValue(value);
  if (!day) return value;
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function sortVideos(videos: DarkUgcVideoStat[], sort: SortKey) {
  return videos.slice().sort((left, right) => {
    if (sort === "engagement") return (percentNumber(right.engagement) ?? -1) - (percentNumber(left.engagement) ?? -1);
    if (sort === "newest") return dayValue(right.posted).localeCompare(dayValue(left.posted));
    return (compactNumber(right.views) ?? -1) - (compactNumber(left.views) ?? -1);
  });
}

function ExternalIcon() {
  return (
    <svg aria-hidden="true" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 3h4v4M13 3L7 9M12 9.5V13H3V4h3.5" />
    </svg>
  );
}

function Choice({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`h-9 whitespace-nowrap rounded-full border px-3 text-[13px] font-medium sm:h-8 ${on ? "border-[#33130F] bg-[#33130F] text-white" : "border-[#E1D5D2] bg-white text-[#2A1714]"}`}
    >
      {label}
    </button>
  );
}

async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

const ease = [0.22, 1, 0.36, 1] as const;
const STEP_ORDER: ScoutStep[] = ["videos", "brief", "fit", "reach"];

function StepNav({
  back,
  nextLabel,
  nextDisabled,
  onBack,
  onNext,
}: {
  back?: string;
  nextLabel?: string;
  nextDisabled?: boolean;
  onBack?: () => void;
  onNext?: () => void;
}) {
  return (
    <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      {back && onBack ? (
        <button type="button" onClick={onBack} className="inline-flex h-11 items-center justify-center rounded-full border border-[#CDBDBA] bg-white px-4 text-sm font-medium text-[#33130F] sm:h-10">
          ← {back}
        </button>
      ) : <span className="hidden sm:block" />}
      {nextLabel && onNext ? (
        <button
          type="button"
          disabled={nextDisabled}
          onClick={onNext}
          className={`inline-flex h-11 items-center justify-center rounded-full px-4 text-sm font-semibold sm:h-10 ${nextDisabled ? "bg-[#EFEAE9] text-[#6B5A57]" : "bg-[#33130F] text-white"}`}
        >
          {nextLabel} →
        </button>
      ) : null}
    </div>
  );
}

export function ScoutedCreatorSteps({ creator, applicationUrl = "" }: { creator: DarkUgcCreator; applicationUrl?: string }) {
  const handle = creator.name.replace(/^@/, "");
  const reduce = useReducedMotion();
  const [tab, setTab] = useState<ScoutStep>("videos");
  const [dir, setDir] = useState(1);
  const [sort, setSort] = useState<SortKey>("views");
  const [refs, setRefs] = useState<string[]>([]);
  const [preset, setPreset] = useState<BriefPreset>("tired");
  const [briefSeed, setBriefSeed] = useState(0);
  const [lang, setLang] = useState<BriefLang>(() => inferBriefLang(creator));
  const [len, setLen] = useState<BriefLen>("30");
  const [answer, setAnswer] = useState<BriefAnswer>("labs");
  const [problem, setProblem] = useState<string | null>(null);
  const [relate, setRelate] = useState<string | null>(null);
  const [answerLine, setAnswerLine] = useState<string | null>(null);
  const [briefSaved, setBriefSaved] = useState(false);
  const [fitReviewed, setFitReviewed] = useState(false);
  const [fitDone, setFitDone] = useState<Record<string, boolean>>({});
  const [showPassed, setShowPassed] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [notes, setNotes] = useState<string[]>([]);
  const [channel, setChannel] = useState<ReachChannel>("dm");
  const [message, setMessage] = useState<string | null>(null);
  const [attachBrief, setAttachBrief] = useState(true);
  const [attachApp, setAttachApp] = useState(true);
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);

  const videos = useMemo(() => sortVideos(creator.topVideos, sort), [creator.topVideos, sort]);
  const defaults = briefBaseLines(preset, lang, answer);
  const problemText = problem ?? defaults[0];
  const relateText = relate ?? defaults[1];
  const answerText = answerLine ?? defaults[2];
  const ready = briefReady(problemText, relateText, answerText);
  const banned = bannedBriefWord(problemText, relateText, answerText);
  const guards = briefGuards(problemText, relateText, answerText, refs.length);
  const script = scriptPreview(problemText, relateText, answerText, len);
  const scriptText = briefScriptText(problemText, relateText, answerText, lang, len);
  const checks = useMemo(() => fitChecks(creator), [creator]);
  const openChecks = checks.filter((check) => !check.ok && !fitDone[check.key]);
  const passedChecks = checks.filter((check) => check.ok || fitDone[check.key]);
  const defaultMessage = outreachMessage({ name: creator.name, lang, len, problem: problemText });
  const messageText = message ?? defaultMessage;
  const payload = outreachPayload({ message: messageText, attachBrief, attachApp, script: scriptText, applicationUrl });
  const hasProgress = Boolean(
    refs.length
    || briefSaved
    || problem
    || relate
    || answerLine
    || fitReviewed
    || Object.keys(fitDone).length
    || notes.length
    || copied
    || message
    || tab !== "videos",
  );
  const dmLabel = dmChannelLabel(creator.platform);
  const refHooks = creator.topVideos
    .filter((video) => refs.includes(video.url) && video.openingLine)
    .map((video) => `“${video.openingLine.replace(/^["“]|["”]$/g, "").slice(0, 26)}…”`);

  function resetBrief(nextPreset = preset, nextLang = lang) {
    setPreset(nextPreset);
    setLang(nextLang);
    setBriefSeed(0);
    setProblem(null);
    setRelate(null);
    setAnswerLine(null);
    setBriefSaved(false);
    setMessage(null);
    setCopied(false);
  }

  function generateNextBrief() {
    const nextSeed = briefSeed + 1;
    const generated = generateBrief({ category: preset, lang, answer, seed: nextSeed });
    setBriefSeed(nextSeed);
    setProblem(generated.problem);
    setRelate(generated.relate);
    setAnswerLine(generated.answer);
    setBriefSaved(false);
    setMessage(null);
    setCopied(false);
    setToast("New brief generated for this category.");
  }

  function goTo(step: ScoutStep) {
    setDir(STEP_ORDER.indexOf(step) >= STEP_ORDER.indexOf(tab) ? 1 : -1);
    setTab(step);
    setToast("");
    setConfirmReset(false);
    if (step === "fit") setFitReviewed(true);
  }

  function resetProgress() {
    setDir(-1);
    setTab("videos");
    setSort("views");
    setRefs([]);
    setPreset("tired");
    setBriefSeed(0);
    setLang(inferBriefLang(creator));
    setLen("30");
    setAnswer("labs");
    setProblem(null);
    setRelate(null);
    setAnswerLine(null);
    setBriefSaved(false);
    setFitReviewed(false);
    setFitDone({});
    setShowPassed(false);
    setNoteDraft("");
    setNotes([]);
    setChannel("dm");
    setMessage(null);
    setAttachBrief(true);
    setAttachApp(true);
    setCopied(false);
    setConfirmReset(false);
    setToast("Progress reset. Start again from Review videos.");
  }

  function markFit(key: string) {
    setFitReviewed(true);
    setFitDone((current) => ({ ...current, [key]: true }));
    setToast(key === "loc" ? "Marked the audience location as checked." : "Marked as checked.");
  }

  async function copyMessage() {
    const ok = await copyText(payload);
    if (!ok) {
      setToast("Copy failed. Select the message and copy it yourself.");
      return;
    }
    setCopied(true);
    setToast(channel === "email" ? "Message copied. Paste it into the email." : "Message copied. Paste it into the DM.");
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="border-t border-[#F0E8E6] pt-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[#6B5A57]">Creator steps</span>
          {confirmReset ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-[#4A3A37]">Reset this creator’s steps?</span>
              <button type="button" onClick={resetProgress} className="inline-flex h-9 items-center rounded-full bg-[#33130F] px-3.5 text-sm font-semibold text-white">
                Confirm reset
              </button>
              <button type="button" onClick={() => setConfirmReset(false)} className="inline-flex h-9 items-center rounded-full border border-[#CDBDBA] bg-white px-3.5 text-sm font-medium text-[#33130F]">
                Keep progress
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={!hasProgress}
              onClick={() => setConfirmReset(true)}
              className={`text-sm font-medium underline underline-offset-4 ${hasProgress ? "text-[#33130F]" : "cursor-default text-[#B7A8A5] no-underline"}`}
            >
              Reset progress
            </button>
          )}
        </div>
        <ol aria-label="Steps" className="m-0 grid list-none grid-cols-2 gap-2 p-0 lg:grid-cols-4">
          {([
            ["videos", "Review videos", refs.length ? `${refs.length} in brief` : "Pick a reference"],
            ["brief", "Build the brief", briefSaved ? "Saved" : "Problem → answer"],
            ["fit", "Check fit", !fitReviewed ? "Review checks" : openChecks.length ? `${openChecks.length} to check` : "All clear"],
            ["reach", "Reach out", copied ? "Copied" : "Message them"],
          ] as const).map(([key, title, subtitle], index) => {
            const on = tab === key;
            const done = key === "videos" ? refs.length > 0 : key === "brief" ? briefSaved : key === "fit" ? fitReviewed && openChecks.length === 0 : copied;
            return (
              <motion.li
                key={key}
                className="flex min-w-0"
                initial={reduce ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={reduce ? { duration: 0 } : { duration: 0.26, delay: 0.04 + index * 0.05, ease }}
              >
                <motion.button
                  type="button"
                  aria-current={on ? "step" : undefined}
                  onClick={() => goTo(key)}
                  whileHover={reduce ? undefined : { y: -2 }}
                  whileTap={reduce ? undefined : { scale: 0.98 }}
                  className={`flex min-w-0 flex-1 items-center gap-2 rounded-2xl text-left ${on ? "border-2 border-[#33130F] bg-[#FBF8F7] px-[10px] py-2" : "border border-[#E8DEDC] bg-white px-3 py-2.5"}`}
                >
                  <motion.span
                    key={done ? "done" : on ? "on" : "todo"}
                    initial={reduce ? false : { scale: 0.72, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={reduce ? { duration: 0 } : { duration: 0.22, ease }}
                    className={`flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${done ? "bg-[#1D6340] text-white" : on ? "bg-[#33130F] text-white" : "bg-[#EFEAE9] text-[#4A3A37]"}`}
                  >
                    {done ? "✓" : index + 1}
                  </motion.span>
                  <span className="flex min-w-0 flex-col">
                    <span className="text-[13px] font-semibold leading-tight sm:text-sm">{title}</span>
                    <span className="text-xs leading-snug text-[#6B5A57]">{subtitle}</span>
                  </span>
                </motion.button>
              </motion.li>
            );
          })}
        </ol>
      </div>

      <AnimatePresence initial={false}>
        {toast ? (
          <motion.div
            key={toast}
            role="status"
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -6 }}
            transition={reduce ? { duration: 0 } : { duration: 0.2, ease }}
            className="flex items-center gap-3 rounded-[14px] bg-[#DDF0E4] px-4 py-2.5 text-sm font-medium text-[#1D6340]"
          >
            <span className="min-w-0 flex-1">{toast}</span>
            <button type="button" aria-label="Dismiss" onClick={() => setToast("")} className="size-8 rounded-full text-[#1D6340]">✕</button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence mode="wait" custom={dir} initial={false}>
        <motion.div
          key={tab}
          custom={dir}
          initial={reduce ? false : { opacity: 0, x: dir * 28 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduce ? undefined : { opacity: 0, x: dir * -18 }}
          transition={reduce ? { duration: 0 } : { duration: 0.28, ease }}
          className="overflow-hidden"
        >
      {tab === "videos" ? (
        <section aria-labelledby={`videos-${handle}`} className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 id={`videos-${handle}`} className="m-0 text-[16px] font-semibold">Top videos</h4>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13px] text-[#6B5A57]">Sort</span>
              {([["views", "Views"], ["engagement", "Engagement"], ["newest", "Newest"]] as const).map(([key, label]) => (
                <Choice key={key} label={label} on={sort === key} onClick={() => setSort(key)} />
              ))}
            </div>
          </div>
          {videos.length ? (
            <div className="grid gap-3 md:grid-cols-2">
              {videos.map((video, index) => {
                const engagement = percentNumber(video.engagement);
                const hot = engagement != null && engagement >= 10;
                const inBrief = refs.includes(video.url);
                return (
                  <motion.div
                    key={video.url}
                    initial={reduce ? false : { opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={reduce ? { duration: 0 } : { duration: 0.3, delay: 0.06 + index * 0.07, ease }}
                    className={`flex gap-3 rounded-[20px] bg-[#FBF8F7] ${inBrief ? "border-2 border-[#33130F] p-[11px]" : "border border-[#F0E8E6] p-3"}`}
                  >
                    <ScoutedVideoThumb src={video.thumbUrl} href={video.url} />
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <div className="flex flex-wrap items-baseline gap-2">
                        {video.views ? <span className="text-[22px] font-semibold leading-none">{video.views}</span> : null}
                        <span className="text-[13px] text-[#6B5A57]">{[video.views ? "views" : "", prettyDay(video.posted)].filter(Boolean).join(" · ")}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {video.format ? <span className="whitespace-nowrap rounded-full bg-[#F3E6E3] px-2 py-0.5 text-xs font-semibold text-[#4A3A37]">{video.format}</span> : null}
                        {video.engagement ? (
                          <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${hot ? "bg-[#DDF0E4] text-[#1D6340]" : "bg-[#EFEAE9] text-[#4A3A37]"}`}>
                            {video.engagement} engagement
                          </span>
                        ) : null}
                        {inBrief ? <span className="whitespace-nowrap rounded-full bg-[#33130F] px-2 py-0.5 text-xs font-semibold text-white">In brief</span> : null}
                      </div>
                      {video.openingLine ? <p className="m-0 text-sm leading-snug">“{video.openingLine.replace(/^["“]|["”]$/g, "")}”</p> : null}
                      <div className="mt-auto flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                        <button
                          type="button"
                          onClick={() => {
                            setRefs((current) => current.includes(video.url) ? current.filter((url) => url !== video.url) : [...current, video.url]);
                            setToast(inBrief ? "Removed from the brief." : "Added as a reference. It shows in the brief.");
                          }}
                          className={`inline-flex h-10 items-center justify-center rounded-full px-3 text-[13px] font-semibold sm:h-8 ${inBrief ? "bg-[#DDF0E4] text-[#1D6340]" : "bg-[#33130F] text-white"}`}
                        >
                          {inBrief ? "✓ In brief" : "Use in brief"}
                        </button>
                        <a href={video.url} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-1.5 px-1.5 text-[13px] font-medium text-[#33130F] sm:min-h-0">
                          Open video <ExternalIcon />
                        </a>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <p className="m-0 text-sm text-[#4A3A37]">DarkUGC did not return top videos for this creator.</p>
          )}
          {videos.length ? (
            <p className="m-0 text-[13px] text-[#6B5A57]">
              Showing DarkUGC’s top {creator.topVideos.length}{creator.matchingVideos ? ` of ${creator.matchingVideos} matching videos` : " videos"}.
              {creator.darkugcUrl ? <> <a href={creator.darkugcUrl} target="_blank" rel="noreferrer" className="text-[#33130F] underline underline-offset-4">See all in DarkUGC</a></> : null}
            </p>
          ) : null}
          <StepNav nextLabel="Build the brief" nextDisabled={!refs.length} onNext={() => goTo("brief")} />
        </section>
      ) : null}

      {tab === "brief" ? (
        <section aria-labelledby={`brief-${handle}`} className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h4 id={`brief-${handle}`} className="m-0 text-[16px] font-semibold">Build a Leader Health brief in their format</h4>
              <span className="text-sm text-[#4A3A37]">Pick a problem their audience has, then choose how Leader Health shows up as the answer.</span>
            </div>
            <div className="flex flex-col gap-2.5 rounded-[20px] border border-[#F0E8E6] bg-[#FBF8F7] px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex size-6 items-center justify-center rounded-full bg-[#9B2C1F] text-xs font-bold text-white">1</span>
                <span className="text-[15px] font-semibold">Problem</span>
                <span className="text-[13px] text-[#6B5A57]">What they say in the first 3 seconds</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(BRIEF_PRESETS) as BriefPreset[]).map((key) => (
                  <Choice key={key} label={BRIEF_PRESETS[key].label} on={preset === key} onClick={() => resetBrief(key, lang)} />
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={generateNextBrief} className="inline-flex h-9 items-center rounded-full bg-[#33130F] px-3.5 text-[13px] font-semibold text-white">
                  Generate brief
                </button>
                <span className="text-[13px] text-[#6B5A57]">Keeps making new briefs for {BRIEF_PRESETS[preset].label.toLowerCase()}. You can generate again as many times as you need.</span>
              </div>
              <input aria-label="Problem line" value={problemText} onChange={(event) => { setProblem(event.target.value); setBriefSaved(false); setMessage(null); setCopied(false); }} className="h-11 w-full rounded-xl border border-[#CDBDBA] bg-white px-3.5 text-[15px] text-[#2A1714]" />
            </div>
            <div className="flex flex-col gap-2.5 rounded-[20px] border border-[#F0E8E6] bg-[#FBF8F7] px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex size-6 items-center justify-center rounded-full bg-[#A0603A] text-xs font-bold text-white">2</span>
                <span className="text-[15px] font-semibold">Relate</span>
                <span className="text-[13px] text-[#6B5A57]">What they act out so viewers nod along</span>
              </div>
              <input aria-label="Relate line" value={relateText} onChange={(event) => { setRelate(event.target.value); setBriefSaved(false); }} className="h-11 w-full rounded-xl border border-[#CDBDBA] bg-white px-3.5 text-[15px] text-[#2A1714]" />
            </div>
            <div className="flex flex-col gap-2.5 rounded-[20px] border border-[#CFE6D7] bg-[#E7F4EC] px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex size-6 items-center justify-center rounded-full bg-[#1D6340] text-xs font-bold text-white">3</span>
                <span className="text-[15px] font-semibold">Leader Health answer</span>
                <span className="text-[13px] text-[#1D6340]">Show the next step, not a result</span>
              </div>
              <div role="radiogroup" aria-label="How Leader Health shows up" className="grid gap-2 md:grid-cols-3">
                {(Object.keys(BRIEF_ANSWERS) as BriefAnswer[]).map((key) => {
                  const on = answer === key;
                  return (
                    <button key={key} type="button" role="radio" aria-checked={on} onClick={() => { setAnswer(key); setAnswerLine(null); setBriefSaved(false); }} className={`rounded-[14px] bg-white text-left ${on ? "border-2 border-[#1D6340] px-[13px] py-[11px]" : "border border-[#CFE6D7] px-3.5 py-3"}`}>
                      <span className="block text-sm font-semibold">{BRIEF_ANSWERS[key].title}</span>
                      <span className="mt-1 block text-xs leading-snug text-[#4A3A37]">{BRIEF_ANSWERS[key].detail}</span>
                    </button>
                  );
                })}
              </div>
              <input aria-label="Answer line" value={answerText} onChange={(event) => { setAnswerLine(event.target.value); setBriefSaved(false); }} className="h-11 w-full rounded-xl border border-[#CDBDBA] bg-white px-3.5 text-[15px] text-[#2A1714]" />
              <div className="flex items-start gap-2.5 rounded-xl bg-white px-3 py-2.5">
                <span className="pt-0.5 text-xs font-semibold uppercase tracking-[0.06em] text-[#1D6340]">On screen</span>
                <span className="text-sm leading-snug">{BRIEF_ANSWERS[answer].onScreen}</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13px] text-[#6B5A57]">Language</span>
              <Choice label="Spanish" on={lang === "es"} onClick={() => resetBrief(preset, "es")} />
              <Choice label="English" on={lang === "en"} onClick={() => resetBrief(preset, "en")} />
              <span className="text-[13px] text-[#6B5A57] sm:ml-2">Length</span>
              {(["15", "30", "60"] as const).map((value) => (
                <Choice key={value} label={`${value}s`} on={len === value} onClick={() => { setLen(value); setMessage(null); setCopied(false); }} />
              ))}
            </div>
            <div className="flex flex-col gap-2 rounded-[18px] border border-[#E8DEDC] px-4 py-3">
              <span className="text-sm font-semibold">Before you save</span>
              {guards.map((guard) => (
                <div key={guard.label} className="flex items-start gap-2.5 text-sm leading-snug">
                  <span className={`flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${guard.tone === "ok" ? "bg-[#DDF0E4] text-[#1D6340]" : guard.tone === "opt" ? "bg-[#EFEAE9] text-[#6B5A57]" : "bg-[#FBE3DF] text-[#9B2C1F]"}`}>{guard.mark}</span>
                  <span className={guard.tone === "bad" ? "text-[#9B2C1F]" : guard.tone === "opt" ? "text-[#6B5A57]" : "text-[#2A1714]"}>{guard.label}</span>
                </div>
              ))}
              {banned ? <span role="alert" className="text-sm text-[#9B2C1F]">Remove “{banned}”. Affiliate content can’t promise results.</span> : null}
              {!banned && !briefShowsNextStep(answerText) ? <span role="alert" className="text-sm text-[#9B2C1F]">Show Leader Health as the next step before saving.</span> : null}
            </div>
          </div>
          <aside aria-label="Script preview" className="flex flex-col gap-2.5 rounded-[22px] bg-[#2A1714] p-4 text-white">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[15px] font-semibold">Script preview</span>
              <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold">{lang === "es" ? "Spanish" : "English"} · {len}s</span>
            </div>
            {script.map((line) => (
              <div key={line.title} className="flex flex-col gap-1 rounded-xl bg-white/[0.07] px-3 py-2.5" style={{ borderLeft: `3px solid ${line.color}` }}>
                <span className="text-xs text-[#F3CFCB]">{line.time} · {line.title}</span>
                <span className="text-sm leading-snug">{line.value}</span>
              </div>
            ))}
            <span className="text-xs text-[#E5D3D0]">Their hooks used as reference: {refHooks.length ? refHooks.join(", ") : "none yet"}</span>
            <button
              type="button"
              disabled={!ready && !briefSaved}
              onClick={() => { if (!ready) return; setBriefSaved(true); setToast("Brief saved on this card. Next, check fit."); }}
              className={`h-11 rounded-full text-sm font-semibold ${briefSaved ? "bg-[#DDF0E4] text-[#1D6340]" : ready ? "bg-[#F6B8B3] text-[#2A1714]" : "bg-white/20 text-[#2A1714]"}`}
            >
              {briefSaved ? "✓ Brief saved" : ready ? "Save brief" : "Fix the checks to save"}
            </button>
            <button type="button" onClick={() => { void copyText(scriptText).then((ok) => setToast(ok ? "Script copied." : "Copy failed. Select the script and copy it yourself.")); }} className="h-10 rounded-full border border-white/35 bg-transparent text-sm font-medium text-white">
              Copy script
            </button>
          </aside>
          <div className="xl:col-span-2">
            <StepNav back="Review videos" nextLabel="Check fit" nextDisabled={!briefSaved} onBack={() => goTo("videos")} onNext={() => goTo("fit")} />
          </div>
        </section>
      ) : null}

      {tab === "fit" ? (
        <section aria-labelledby={`fit-${handle}`} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h4 id={`fit-${handle}`} className="m-0 min-w-0 flex-1 text-[16px] font-semibold">
              {openChecks.length ? "Confirm the open checks before outreach" : "Ready for outreach"}
            </h4>
            <span className={`rounded-full px-3 py-1.5 text-[13px] font-semibold ${openChecks.length ? "bg-[#FBEFD6] text-[#7A4E00]" : "bg-[#DDF0E4] text-[#1D6340]"}`}>
              {openChecks.length ? `${openChecks.length} to check` : "All clear"}
            </span>
          </div>
          <div className="overflow-hidden rounded-[18px] border border-[#E8DEDC]">
            <AnimatePresence initial={false}>
              {openChecks.map((check, index) => (
                <motion.div
                  key={check.key}
                  initial={reduce ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? undefined : { opacity: 0, height: 0 }}
                  transition={reduce ? { duration: 0 } : { duration: 0.22, delay: index * 0.04, ease }}
                  className="flex flex-col gap-3 border-b border-[#F0E8E6] bg-[#FFFBF2] px-3.5 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:px-4"
                >
                  <div className="flex min-w-0 items-start gap-3 sm:flex-1 sm:items-center">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#FBEFD6] text-[13px] font-bold text-[#7A4E00]">!</span>
                    <span className="min-w-0 flex-1 text-sm leading-snug"><b className="font-semibold">{check.title}</b> · <span className="text-[#4A3A37]">{check.detail}</span></span>
                  </div>
                  <button type="button" onClick={() => markFit(check.key)} className="inline-flex h-10 w-full items-center justify-center rounded-full bg-[#33130F] px-3.5 text-[13px] font-medium text-white sm:h-8 sm:w-auto">{check.action}</button>
                </motion.div>
              ))}
            </AnimatePresence>
            <div className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#DDF0E4] text-[13px] font-bold text-[#1D6340]">✓</span>
              <span className="min-w-0 flex-1 text-sm leading-snug"><b className="font-semibold">{passedChecks.length} checks passed</b> · <span className="text-[#4A3A37]">{passedChecks.map((check) => check.title).join(" · ") || "None yet"}</span></span>
              <button type="button" aria-expanded={showPassed} onClick={() => setShowPassed((open) => !open)} className="px-1 py-2 text-[13px] font-medium text-[#33130F]">{showPassed ? "Hide details" : "Show details"}</button>
            </div>
            {showPassed ? (
              <div className="flex flex-col gap-1.5 px-4 pb-3 pl-14">
                {passedChecks.map((check) => (
                  <span key={check.key} className="text-[13px] leading-snug text-[#4A3A37]"><b className="font-semibold text-[#2A1714]">{check.title}</b> · {fitDone[check.key] ? check.doneDetail : check.detail}</span>
                ))}
              </div>
            ) : null}
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
            <label htmlFor={`note-${handle}`} className="text-xs font-semibold uppercase tracking-[0.06em] text-[#6B5A57]">Team note</label>
            <input id={`note-${handle}`} value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} placeholder="Add a note for the team" className="h-11 min-w-0 flex-1 rounded-xl border border-[#CDBDBA] bg-white px-3.5 text-[15px] text-[#2A1714]" />
            <button
              type="button"
              onClick={() => {
                const text = noteDraft.trim();
                if (!text) return;
                setNotes((current) => [text, ...current]);
                setNoteDraft("");
              }}
              className="inline-flex h-11 items-center justify-center rounded-full border border-[#CDBDBA] bg-white px-[18px] text-sm font-medium text-[#33130F] sm:w-auto"
            >
              Add
            </button>
          </div>
          <p className="m-0 text-[13px] text-[#4A3A37]"><span className="text-[#6B5A57]">You</span> · Found via DarkUGC{creator.brands[0] ? `: ${creator.brands[0]}` : ""}.</p>
          {notes.map((note) => <p key={note} className="m-0 text-[13px] text-[#4A3A37]"><span className="text-[#6B5A57]">You · just now</span> · {note}</p>)}
          <StepNav back="Build the brief" nextLabel="Reach out" nextDisabled={openChecks.length > 0} onBack={() => goTo("brief")} onNext={() => goTo("reach")} />
        </section>
      ) : null}

      {tab === "reach" ? (
        <section aria-label="Reach out" className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="flex min-w-0 flex-col gap-3">
            {!briefSaved || !fitReviewed || openChecks.length ? (
              <div className="rounded-[14px] bg-[#FBEFD6] px-4 py-3 text-sm text-[#7A4E00]">
                {!briefSaved ? "Save the brief first so it can go with your message." : !fitReviewed ? "Review the fit checks before you copy the message." : `${openChecks.length} fit item${openChecks.length > 1 ? "s are" : " is"} still open. You can copy the message anyway.`}
              </div>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13px] text-[#6B5A57]">Send by</span>
              <Choice label={dmLabel} on={channel === "dm"} onClick={() => setChannel("dm")} />
              <Choice label="Email" on={channel === "email"} onClick={() => setChannel("email")} />
              <span className="text-[13px] text-[#6B5A57] sm:ml-2">Language</span>
              <Choice label="Spanish" on={lang === "es"} onClick={() => resetBrief(preset, "es")} />
              <Choice label="English" on={lang === "en"} onClick={() => resetBrief(preset, "en")} />
            </div>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Message
              <textarea value={messageText} onChange={(event) => { setMessage(event.target.value); setCopied(false); }} rows={7} className="rounded-[14px] border border-[#CDBDBA] p-3.5 text-[15px] font-normal leading-relaxed text-[#2A1714]" />
            </label>
            <label className="flex items-center gap-2.5 text-sm">
              <input type="checkbox" checked={attachBrief} onChange={() => setAttachBrief((on) => !on)} className="size-[18px] accent-[#33130F]" />
              {`Attach the brief (${lang === "es" ? "Spanish" : "English"}, ${len}s)`}
            </label>
            <label className="flex items-center gap-2.5 text-sm">
              <input type="checkbox" checked={attachApp} onChange={() => setAttachApp((on) => !on)} className="size-[18px] accent-[#33130F]" />
              Include the affiliate application link
            </label>
          </div>
          <aside className="flex flex-col gap-3 rounded-[20px] border border-[#F0E8E6] bg-[#FBF8F7] p-4">
            <span className="text-[15px] font-semibold">Ready to copy?</span>
            <span className="text-sm leading-snug text-[#4A3A37]">Copy the message, then send it yourself by {channel === "email" ? "email" : dmLabel}. Nothing is sent from this card.</span>
            <button type="button" onClick={() => { void copyMessage(); }} className="h-11 rounded-full bg-[#33130F] text-[15px] font-semibold text-white">
              {copied ? "✓ Copied" : "Copy message"}
            </button>
            {channel === "email" ? (
              <a href={`mailto:?subject=${encodeURIComponent(creator.name)}&body=${encodeURIComponent(payload)}`} className="inline-flex h-10 items-center justify-center rounded-full border border-[#CDBDBA] bg-white text-sm font-medium text-[#33130F]">Open email</a>
            ) : (
              <a href={researchCreatorOpenHref(creator.profileUrl) || creator.profileUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[#CDBDBA] bg-white text-sm font-medium text-[#33130F]">
                Open profile <ExternalIcon />
              </a>
            )}
            <button type="button" onClick={() => { setMessage(null); setCopied(false); }} className="h-10 rounded-full border border-[#CDBDBA] bg-white text-sm font-medium text-[#33130F]">
              Reset message
            </button>
          </aside>
          <div className="xl:col-span-2">
            <StepNav back="Check fit" onBack={() => goTo("fit")} />
          </div>
        </section>
      ) : null}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
