"use client";

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { approvePostAction, markPostCheckedAction, rejectPostAction, requestAdRightsAction, requestPostChangeAction, withdrawAdRightsAction } from "@/app/admin/affiliates/post-actions";
import { FilterDatePicker } from "@/components/affiliate/FilterDatePicker";
import { TimedNotice } from "@/components/affiliate/TimedNotice";
import { FilterDropdown } from "@/components/affiliate/FilterDropdown";
import { MediaExpand, MediaPreview } from "@/components/affiliate/MediaExpand";
import { useTourMediaPaused } from "@/components/affiliate/FeatureTour";
import { FACEBOOK_PAGE_URL } from "@/lib/affiliate/post-format";

export type ReviewSlide = {
  index: number;
  name: string;
  href: string;
  video: boolean;
  caption: string;
  cover: boolean;
  disclosure: boolean;
  ad: boolean;
  tagged: boolean;
  tracking: boolean;
  claims: string[];
};

export type ReviewCheck = { tone: "pass" | "warn"; label: string };

export type ReviewQueue = "waiting" | "changes" | "approved" | "checking" | "link" | "live" | "declined" | "withdrawn";

export type ReviewPost = {
  id: string;
  name: string;
  email: string;
  code: string;
  sent: string;
  waiting: string;
  version: number;
  batchLabel: string;
  kind: string;
  kindShort: string;
  source: string;
  excerpt: string;
  flagCount: number;
  checksPass: boolean;
  slides: ReviewSlide[];
  checks: ReviewCheck[];
  queue: ReviewQueue;
  canDecide: boolean;
  canMark: boolean;
  canSendBack: boolean;
  pastHref: string;
  suggestedNote: string;
  campaign: string;
  agreement: string;
  platform: string;
  submittedOn: string;
  dateLabel: string;
  dateValue: string;
  reviewedBy: string;
  postUrl: string | null;
  fixNote: string;
  requests: { note: string; when: string; by: string }[];
  views: number | null;
  revisions: { version: number; note: string; when: string }[];
  adRights: {
    id: string;
    amountLabel: string;
    daysLabel: string;
    note: string;
    requestStatus: "requested" | "accepted" | "declined" | "withdrawn";
    payoutStatus: "review" | "approved" | "paid" | null;
  } | null;
  canRequestRights: boolean;
};

const STATUS_LABEL: Record<ReviewQueue, string> = {
  waiting: "Pending approval",
  link: "Needs a fix",
  checking: "Checking the link",
  changes: "Changes requested",
  approved: "Ready to publish",
  live: "Verified",
  declined: "Not approved",
  withdrawn: "Withdrawn",
};

const STATUS_TONE: Record<ReviewQueue, string> = {
  waiting: "bg-[#FBEFD6] text-[#7A4E00]",
  link: "bg-[#FBEFD6] text-[#7A4E00]",
  checking: "bg-[#EFECE1] text-[#5A2A24]",
  changes: "bg-[#FBE3DF] text-[#9B2C1F]",
  approved: "bg-[#EFECE1] text-[#5A2A24]",
  live: "bg-[#DDF0E4] text-[#1D6340]",
  declined: "bg-[#EFEAE9] text-[#4A3A37]",
  withdrawn: "bg-[#EFEAE9] text-[#4A3A37]",
};

const VIEW_TITLE = {
  all: "All submissions",
  pending: "Pending approvals",
  published: "Published content",
} as const;

function unique(values: string[]) {
  return [...new Set(values.filter(Boolean))].sort((left, right) => left.localeCompare(right));
}

const quietButton =
  "inline-flex h-10 items-center justify-center rounded-full border border-[#CDBDBA] bg-white px-4 text-sm font-medium text-ink hover:bg-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

function initials(name: string) {
  const letters = name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "");
  return letters.join("") || "A";
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function markedCaption(caption: string, phrases: string[]) {
  if (!phrases.length) return caption;
  const pattern = new RegExp(phrases.map(escapeRegExp).join("|"), "ig");
  const nodes: ReactNode[] = [];
  let last = 0;
  for (const match of caption.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > last) nodes.push(caption.slice(last, start));
    nodes.push(
      <mark key={`${start}-${match[0]}`} className="rounded bg-[#FBE3C2] px-0.5 text-ink">
        {match[0]}
      </mark>,
    );
    last = start + match[0].length;
  }
  if (last < caption.length) nodes.push(caption.slice(last));
  return nodes;
}

function linkText(url: string) {
  return url.split(/([/?&])/).map((part, index) =>
    part === "?" || part === "&" || part === "/" ? (
      <span key={index}>
        {part}
        <wbr />
      </span>
    ) : (
      <span key={index}>{part}</span>
    ),
  );
}

type CaptionPiece = { kind: "text" | "link"; value: string };

function captionPieces(caption: string): CaptionPiece[] {
  const pattern = /https?:\/\/[^\s<>]+/gi;
  const pieces: CaptionPiece[] = [];
  let last = 0;
  for (const match of caption.matchAll(pattern)) {
    const start = match.index ?? 0;
    const raw = match[0];
    const url = raw.replace(/[),.;]+$/, "");
    if (start > last) pieces.push({ kind: "text", value: caption.slice(last, start) });
    pieces.push({ kind: "link", value: url });
    if (url.length < raw.length) pieces.push({ kind: "text", value: raw.slice(url.length) });
    last = start + raw.length;
  }
  if (last < caption.length) pieces.push({ kind: "text", value: caption.slice(last) });
  return pieces.filter((piece) => piece.kind === "link" || piece.value.trim());
}

const filterFocus = "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#E33D4D]";

export function PostReviewQueue({ posts, initialId, notice, view }: { posts: ReviewPost[]; initialId: string; notice: string; view: "all" | "pending" | "published" }) {
  const [affiliate, setAffiliate] = useState("");
  const [platform, setPlatform] = useState("");
  const [campaign, setCampaign] = useState("");
  const [status, setStatus] = useState("");
  const [day, setDay] = useState("");
  const [query, setQuery] = useState("");
  const [newestFirst, setNewestFirst] = useState(false);
  const [selectedId, setSelectedId] = useState(initialId);
  const [note, setNote] = useState("");
  const [notedFor, setNotedFor] = useState("");
  const [noteError, setNoteError] = useState(false);
  const [rightsFee, setRightsFee] = useState("150");
  const [rightsDays, setRightsDays] = useState("30");
  const [thumbsLive, setThumbsLive] = useState(false);
  const affiliates = useMemo(() => {
    const seen = new Map<string, string>();
    for (const post of posts) seen.set(post.code, post.name);
    return [...seen.entries()].sort((left, right) => left[1].localeCompare(right[1]));
  }, [posts]);
  const platforms = useMemo(() => unique(posts.map((post) => post.platform)), [posts]);
  const campaigns = useMemo(() => unique(posts.map((post) => post.campaign)), [posts]);
  const statuses = useMemo(() => unique(posts.map((post) => post.queue)) as ReviewQueue[], [posts]);
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return posts.filter((post) => {
      if (affiliate && post.code !== affiliate) return false;
      if (platform && post.platform !== platform) return false;
      if (campaign && post.campaign !== campaign) return false;
      if (status && post.queue !== status) return false;
      if (day && post.submittedOn !== day) return false;
      if (!needle) return true;
      const haystack = [post.name, post.email, post.code, post.excerpt, post.campaign, ...post.slides.map((slide) => slide.caption)].join(" ").toLowerCase();
      return haystack.includes(needle);
    });
  }, [affiliate, campaign, day, platform, posts, query, status]);
  const ordered = useMemo(() => (newestFirst ? [...visible].reverse() : visible), [newestFirst, visible]);
  const selected = ordered.find((post) => post.id === selectedId) ?? ordered[0] ?? null;
  const activeNote = selected && notedFor === selected.id ? note : selected?.suggestedNote ?? "";
  const nextId = selected ? ordered.find((post) => post.id !== selected.id && ordered.indexOf(post) > ordered.indexOf(selected))?.id ?? ordered.find((post) => post.id !== selected.id)?.id ?? "" : "";
  const noteReady = activeNote.trim().length > 0;
  const filtersOn = Boolean(affiliate || platform || campaign || status || day || query.trim());
  useEffect(() => {
    const id = window.setTimeout(() => setThumbsLive(true), 1200);
    return () => window.clearTimeout(id);
  }, []);
  const approving = Boolean(selected?.canDecide && !noteReady);
  const noteHelp = selected?.canDecide
    ? "Required to request changes or decline. Approve when it’s ready."
    : "This post stays in Published content. The affiliate updates the live post, then pastes the link so you can see the fix.";

  function choose(id: string) {
    setSelectedId(id);
    setNotedFor("");
    setNote("");
    setNoteError(false);
  }

  function updateNote(value: string) {
    if (!selected) return;
    setNotedFor(selected.id);
    setNote(value);
    setNoteError(false);
  }

  function blockWithoutNote(event: FormEvent<HTMLFormElement>) {
    if (activeNote.trim()) return;
    event.preventDefault();
    setNoteError(true);
  }

  function addReply(value: string) {
    const current = activeNote.trim();
    updateNote(current ? `${current}\n\n${value}` : value);
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <h2 className="text-[28px] font-medium tracking-tight">{VIEW_TITLE[view]}</h2>
        <div className="flex flex-wrap gap-2">
          <FilterDropdown
            label="Affiliate"
            value={affiliate}
            onChange={(value) => { setAffiliate(value); setSelectedId(""); }}
            options={[{ value: "", label: "All affiliates" }, ...affiliates.map(([code, name]) => ({ value: code, label: name }))]}
          />
          <FilterDropdown
            label="Platform"
            value={platform}
            onChange={(value) => { setPlatform(value); setSelectedId(""); }}
            options={[{ value: "", label: "All platforms" }, ...platforms.map((item) => ({ value: item, label: item }))]}
          />
          <FilterDropdown
            label="Campaign"
            value={campaign}
            onChange={(value) => { setCampaign(value); setSelectedId(""); }}
            options={[{ value: "", label: "All campaigns" }, ...campaigns.map((item) => ({ value: item, label: item }))]}
          />
          <FilterDropdown
            label="Status"
            value={status}
            onChange={(value) => { setStatus(value); setSelectedId(""); }}
            options={[{ value: "", label: "All statuses" }, ...statuses.map((item) => ({ value: item, label: STATUS_LABEL[item] }))]}
          />
          <FilterDatePicker label="Submitted date" placeholder="Any date" value={day} onChange={(value) => { setDay(value); setSelectedId(""); }} />
          {affiliate || platform || campaign || status || day ? (
            <button
              type="button"
              onClick={() => { setAffiliate(""); setPlatform(""); setCampaign(""); setStatus(""); setDay(""); setSelectedId(""); }}
              className={`h-11 rounded-full px-3 text-sm font-medium text-ink underline underline-offset-4 ${filterFocus}`}
            >
              Clear filters
            </button>
          ) : null}
        </div>
      </div>
      {notice ? <TimedNotice message={notice} tone="plain" query="notice" /> : null}
      <div className="flex flex-col items-stretch gap-5 lg:flex-row">
        <section className="flex w-full shrink-0 flex-col gap-2.5 rounded-[24px] bg-white p-4 lg:w-[340px]">
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search affiliate or caption" className="h-11 rounded-full border border-[#CDBDBA] px-4 text-sm outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink" />
          <div className="flex items-center justify-between px-1">
            <p className="text-[13px] text-[#6B5A57]">{ordered.length === 1 ? "1 post" : `${ordered.length} posts`}</p>
            <button type="button" onClick={() => setNewestFirst((current) => !current)} className="text-[13px] font-medium text-ink">
              {newestFirst ? "Newest first" : "Oldest first"} ⇅
            </button>
          </div>
          <ul className="flex flex-col gap-2">
            {ordered.length ? ordered.map((post) => {
              const current = selected?.id === post.id;
              const statusLabel = post.queue === "live" && post.fixNote ? "Live but changes requested" : post.queue === "checking" && post.fixNote ? "Checking the update" : STATUS_LABEL[post.queue];
              return (
                <li key={post.id}>
                  <div className={`flex w-full items-start gap-3 rounded-2xl border p-2 text-left ${current ? "border-[#33130F] bg-[#F7F3F2]" : "border-transparent bg-white hover:bg-[#FBF8F7]"}`}>
                    <Thumb post={post} live={thumbsLive} />
                    <button type="button" onClick={() => choose(post.id)} className="min-w-0 flex-1 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-[#2A1714]">{post.name}</span>
                        <span className="shrink-0 text-xs text-[#6B5A57]">{post.queue === "waiting" ? post.waiting : post.sent}</span>
                      </span>
                      <span className="mt-0.5 block truncate text-[13px] text-[#6B5A57]">{post.excerpt || "No caption yet"}</span>
                      <span className="mt-1.5 flex flex-wrap gap-1">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_TONE[post.queue]}`}>{statusLabel}</span>
                        <span className="rounded-full bg-[#EFEAE9] px-2 py-0.5 text-[11px] text-[#4A3A37]">{post.kindShort}</span>
                        <span className="rounded-full bg-[#EFECE1] px-2 py-0.5 text-[11px] text-[#4A3A37]">{post.source}</span>
                        {post.flagCount ? <span className="rounded-full bg-[#FBEFD6] px-2 py-0.5 text-[11px] font-medium text-[#7A4E00]">{post.flagCount} flag{post.flagCount === 1 ? "" : "s"}</span> : null}
                        {!post.flagCount && post.checksPass ? <span className="rounded-full bg-[#DDF0E4] px-2 py-0.5 text-[11px] font-medium text-[#1D6340]">Tag found</span> : null}
                      </span>
                    </span>
                    </button>
                  </div>
                </li>
              );
            }) : <li className="px-2 py-6 text-sm text-[#6B5A57]">No posts in this list.</li>}
          </ul>
        </section>
        {selected ? (
          <ReviewDetail
            post={selected}
            view={view}
            nextId={nextId}
            note={activeNote}
            noteError={noteError}
            noteHelp={noteHelp}
            approving={approving}
            rightsFee={rightsFee}
            rightsDays={rightsDays}
            onNote={updateNote}
            onReply={addReply}
            onBlock={blockWithoutNote}
            onFee={setRightsFee}
            onDays={setRightsDays}
            onMedia={() => setThumbsLive(true)}
          />
        ) : (
          <section className="flex min-h-[520px] min-w-0 flex-1 flex-col items-center justify-center gap-3 rounded-[24px] bg-white px-8 py-16 text-center">
            <span className="grid size-14 place-items-center rounded-full bg-[#DDF0E4] text-2xl text-[#1D6340]">✓</span>
            <h3 className="text-xl font-medium text-[#2A1714]">{view === "pending" && !filtersOn ? "You’re all caught up" : "No posts match"}</h3>
            <p className="max-w-sm text-sm leading-relaxed text-[#6B5A57]">
              {view === "pending" && !filtersOn
                ? "No posts are waiting for approval. New submissions show up here, oldest first."
                : "Try another filter or clear the search."}
            </p>
          </section>
        )}
      </div>
    </div>
  );
}

function ReviewDetail({
  post,
  view,
  nextId,
  note,
  noteError,
  noteHelp,
  approving,
  rightsFee,
  rightsDays,
  onNote,
  onReply,
  onBlock,
  onFee,
  onDays,
  onMedia,
}: {
  post: ReviewPost;
  view: "all" | "pending" | "published";
  nextId: string;
  note: string;
  noteError: boolean;
  noteHelp: string;
  approving: boolean;
  rightsFee: string;
  rightsDays: string;
  onNote: (value: string) => void;
  onReply: (value: string) => void;
  onBlock: (event: FormEvent<HTMLFormElement>) => void;
  onFee: (value: string) => void;
  onDays: (value: string) => void;
  onMedia: () => void;
}) {
  const returnTo = view === "all" ? "" : view;
  const hidden = (
    <>
      <input type="hidden" name="id" value={post.id} />
      <input type="hidden" name="return" value={returnTo} />
      <input type="hidden" name="next" value={nextId} />
    </>
  );
  const statusLabel = post.queue === "live" && post.fixNote ? "Live but changes requested" : post.queue === "checking" && post.fixNote ? "Checking the update" : STATUS_LABEL[post.queue];
  const facebook = /facebook/i.test(`${post.platform} ${post.kind}`);
  const primaryAction = approving ? approvePostAction : requestPostChangeAction;
  const primaryLabel = approving ? "Approve" : post.canDecide ? "Request changes" : post.fixNote && post.queue !== "live" ? "Request more changes" : "Send note";
  const declineLabel = post.canDecide ? "Decline" : "Take down";
  const fields = [
    { label: "Email", value: post.email },
    { label: "Ref", value: post.code },
    { label: "Sent", value: post.sent },
    { label: "Version", value: post.batchLabel ? `${post.version} · post ${post.batchLabel}` : String(post.version) },
    { label: "Agreement", value: post.agreement },
    { label: "Campaign", value: post.campaign },
    { label: post.dateLabel || "Reviewed", value: post.dateValue },
    { label: "Reviewed by", value: post.reviewedBy },
    { label: "Platform", value: post.platform },
  ].filter((field) => field.value);
  return (
    <section className="flex min-w-0 flex-1 flex-col gap-6 rounded-[24px] bg-white px-5 py-6 sm:px-8 sm:py-7">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-xs font-semibold text-white">{initials(post.name)}</span>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h3 className="text-lg font-semibold text-[#2A1714]">{post.name} · {post.kind}</h3>
            <span className="rounded-full bg-[#EFEAE9] px-2.5 py-0.5 text-[11px] font-semibold text-[#4A3A37]">{post.source}</span>
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${STATUS_TONE[post.queue]}`}>{statusLabel}</span>
          </div>
        </div>
        <a href={post.pastHref} className="text-sm font-medium text-[#2A1714] underline underline-offset-4">Affiliate’s past posts →</a>
      </header>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-[18px] bg-[#FBF8F7] p-4 sm:grid-cols-4">
        {fields.map((field) => (
          <div key={field.label} className="min-w-0">
            <dt className="text-[11px] font-semibold tracking-wide text-[#6B5A57] uppercase">{field.label}</dt>
            <dd className="mt-0.5 text-[13px] break-words text-[#2A1714]">{field.value}</dd>
          </div>
        ))}
      </dl>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-3">
            <p className="text-[11px] font-semibold tracking-wide text-[#6B5A57]">SLIDES AND CAPTIONS · IN POSTING ORDER</p>
            {post.slides.map((slide) => (
              <SlideCard key={`${post.id}-${slide.index}`} slide={slide} canDecide={post.canDecide} onAdd={onReply} onReady={onMedia} />
            ))}
          </div>
          <div className="rounded-2xl bg-[#FBF8F7] p-4">
            <h4 className="text-sm font-semibold">Automatic checks</h4>
            <ul className="mt-3 flex flex-col gap-2">
              {post.checks.map((check) => (
                <li key={check.label} className={`text-sm ${check.tone === "warn" ? "text-[#7A4E00]" : "text-[#1D6340]"}`}>
                  {check.tone === "warn" ? "!" : "✓"} {check.label}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[13px] leading-relaxed text-[#6B5A57]">Checks help, but every slide and caption still needs a look.</p>
          </div>
          {post.revisions.length ? (
            <div className="rounded-2xl bg-[#FBF8F7] p-4 text-sm">
              <h4 className="font-semibold">Revision history</h4>
              <ul className="mt-2 flex flex-col gap-2">
                {post.revisions.map((revision) => (
                  <li key={`${revision.version}-${revision.when}`}>
                    <p className="text-[#6B5A57]">Version {revision.version}{revision.when ? ` · ${revision.when}` : ""}</p>
                    {revision.note ? <p className="mt-1 whitespace-pre-wrap">{revision.note}</p> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
        <div className="flex flex-col gap-4">
          <PublishedCard post={post} returnTo={returnTo} nextId={nextId} />
          <RightsCard post={post} returnTo={returnTo} fee={rightsFee} days={rightsDays} onFee={onFee} onDays={onDays} />
        </div>
      </div>
      {post.canDecide || post.canSendBack ? (
        <footer className="grid items-start gap-5 border-t border-[#F0E8E6] pt-5 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div>
            <label htmlFor="review-note" className="text-sm font-semibold text-[#2A1714]">Note to affiliate</label>
            <textarea
              id="review-note"
              rows={4}
              value={note}
              onChange={(event) => onNote(event.target.value)}
              className="mt-2 w-full resize-y rounded-2xl border bg-white px-3 py-2 text-sm leading-relaxed outline-none"
              style={{ borderColor: noteError ? "#9B2C1F" : "#CDBDBA" }}
            />
            {noteError ? <p className="mt-2 text-[13px] text-[#9B2C1F]">Write a note first. Decline and request changes need one.</p> : null}
            <p className="mt-3 text-[13px] text-[#6B5A57]">Saved replies</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className="rounded-full border border-dashed border-[#CDBDBA] px-3 py-1 text-[13px] text-[#2A1714]" onClick={() => onReply(post.suggestedNote || "Please remove the treatment claim. We can’t make treatment claims in affiliate posts.")}>＋ Treatment claim</button>
              <button type="button" className="rounded-full border border-dashed border-[#CDBDBA] px-3 py-1 text-[13px] text-[#2A1714]" onClick={() => onReply("Please add #ad in the caption.")}>＋ Missing #ad</button>
              {facebook ? (
                <button type="button" className="rounded-full border border-dashed border-[#CDBDBA] px-3 py-1 text-[13px] text-[#2A1714]" onClick={() => onReply(`Please tag the Leader Health Facebook page, or add ${FACEBOOK_PAGE_URL}. The post will not track without that.`)}>＋ Missing Facebook page</button>
              ) : (
                <button type="button" className="rounded-full border border-dashed border-[#CDBDBA] px-3 py-1 text-[13px] text-[#2A1714]" onClick={() => onReply("Please tag @myleaderhealth in the caption. The post will not track without that tag.")}>＋ Missing @myleaderhealth</button>
              )}
              <button type="button" className="rounded-full border border-dashed border-[#CDBDBA] px-3 py-1 text-[13px] text-[#2A1714]" onClick={() => onReply("Please resend the video as an MP4, MOV, or WebM under 200 MB. A video saved from TikTok is fine when it is an MP4. Photos need to be under 200 MB.")}>＋ Media quality</button>
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <p className="text-[13px] leading-relaxed text-[#6B5A57]">{noteHelp}</p>
            {post.slides.length > 1 && post.canDecide ? (
              <p className="text-[13px] leading-relaxed text-[#6B5A57]">Approving covers all {post.slides.length} slides. To fix one slide, write a note and request changes.</p>
            ) : null}
            <form action={primaryAction} onSubmit={approving ? undefined : onBlock}>
              {hidden}
              {approving ? null : <input type="hidden" name="note" value={note} />}
              <button type="submit" className="inline-flex h-11 w-full items-center justify-center rounded-full bg-ink px-4 text-sm font-medium text-white">{primaryLabel}</button>
            </form>
            <form action={rejectPostAction} onSubmit={onBlock}>
              {hidden}
              <input type="hidden" name="note" value={note} />
              <button type="submit" className="inline-flex h-11 w-full items-center justify-center rounded-full border border-[#CDBDBA] bg-white px-4 text-sm font-medium text-[#9B2C1F]">{declineLabel}</button>
            </form>
          </div>
        </footer>
      ) : null}
    </section>
  );
}

function PublishedCard({ post, returnTo, nextId }: { post: ReviewPost; returnTo: string; nextId: string }) {
  const live = post.queue === "live" || post.queue === "link" || post.queue === "checking" || Boolean(post.postUrl);
  const chip = post.queue === "link"
    ? ["Needs a fix", "bg-[#FBEFD6] text-[#7A4E00]"]
    : post.queue === "checking"
      ? [post.fixNote ? "Checking the update" : "Checking the link", "bg-[#EFECE1] text-[#5A2A24]"]
      : post.queue === "live"
        ? [post.fixNote ? "Live but changes requested" : "Verified", post.fixNote ? "bg-[#FBE3DF] text-[#9B2C1F]" : "bg-[#DDF0E4] text-[#1D6340]"]
        : ["Not live yet", "bg-[#EFEAE9] text-[#4A3A37]"];
  return (
    <div className="flex flex-col gap-3 rounded-[18px] border border-[#E8DEDC] bg-white p-4 shadow-[0_12px_32px_-20px_rgba(51,19,15,0.35)]">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-sm font-semibold">Published post</h4>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${chip[1]}`}>{chip[0]}</span>
      </div>
      {post.postUrl ? (
        <a href={post.postUrl} target="_blank" rel="noopener noreferrer" className="block break-all text-[13px] leading-relaxed underline decoration-[#CDBDBA] underline-offset-4">{post.postUrl}</a>
      ) : (
        <p className="text-[13px] leading-relaxed text-[#6B5A57]">{live ? "No live link on file." : "The link shows up here after the affiliate publishes."}</p>
      )}
      {post.requests.length ? <RequestLog requests={post.requests} /> : post.fixNote ? <blockquote className="whitespace-pre-line rounded-xl bg-[#FBF6EC] px-3 py-2 text-[13px] leading-relaxed text-[#2A1714]">{post.fixNote}</blockquote> : null}
      <div className="grid grid-cols-2 gap-3 border-t border-[#E8DEDC] pt-3">
        <div>
          <p className="text-[11px] font-semibold tracking-wide text-[#6B5A57] uppercase">Views on file</p>
          <p className="mt-1 text-sm text-[#2A1714]">{post.views == null ? "Not on file" : post.views.toLocaleString("en-US")}</p>
        </div>
        <div>
          <p className="text-[11px] font-semibold tracking-wide text-[#6B5A57] uppercase">Ad rights</p>
          <p className="mt-1 text-sm text-[#2A1714]">{rightsLabel(post)}</p>
        </div>
      </div>
      {post.canMark ? (
        <form action={markPostCheckedAction} className="flex flex-col gap-3 border-t border-[#E8DEDC] pt-3">
          <input type="hidden" name="id" value={post.id} />
          <input type="hidden" name="return" value={returnTo} />
          <input type="hidden" name="next" value={nextId} />
          <p className="text-[13px] leading-relaxed text-[#6B5A57]">{post.fixNote ? "Open the link and confirm the requested change is in the live post. It counts toward the agreement again only after you count it again." : "Open the link and confirm the caption tags @myleaderhealth. The sponsorship line and tracking link are optional."}</p>
          <button type="submit" className="inline-flex h-10 w-full items-center justify-center rounded-full bg-ink px-4 text-sm font-medium text-white">{post.fixNote ? "Count it again" : "Mark as checked"}</button>
        </form>
      ) : null}
    </div>
  );
}

function rightsLabel(post: ReviewPost) {
  const rights = post.adRights;
  if (!rights) return "Not requested";
  if (rights.requestStatus === "requested") return "Requested";
  if (rights.requestStatus === "declined") return "Declined";
  if (rights.requestStatus === "withdrawn") return "Withdrawn";
  if (rights.payoutStatus === "paid") return "Paid";
  if (rights.payoutStatus === "approved") return "Approved";
  return "Accepted";
}

function RightsCard({ post, returnTo, fee, days, onFee, onDays }: { post: ReviewPost; returnTo: string; fee: string; days: string; onFee: (value: string) => void; onDays: (value: string) => void }) {
  const rights = post.adRights;
  if (post.canRequestRights) {
    const amount = fee.trim() || "0";
    const length = days.trim() || "0";
    return (
      <form action={requestAdRightsAction} className="flex flex-col gap-3 rounded-[18px] border border-[#E8DEDC] bg-white p-4">
        <h4 className="text-sm font-semibold">Request advertising rights</h4>
        <p className="text-[13px] leading-relaxed text-[#6B5A57]">The fee is owed when the affiliate accepts, not when the days end.</p>
        {rights ? <p className="text-[13px] leading-relaxed text-[#6B5A57]">Last request: {rights.amountLabel} for {rights.daysLabel}. {rights.requestStatus === "declined" ? "Declined." : rights.requestStatus === "withdrawn" ? "Withdrawn." : rights.payoutStatus === "paid" ? "Paid." : "Finished."} A new request is separate.</p> : null}
        <input type="hidden" name="id" value={post.id} />
        <input type="hidden" name="return" value={returnTo} />
        <div className="grid grid-cols-2 gap-3">
          <label className="text-[13px] font-medium" htmlFor="rights-amount">Fee
            <input id="rights-amount" name="amount" inputMode="decimal" required value={fee} onChange={(event) => onFee(event.target.value)} className="mt-1 h-10 w-full rounded-full border border-[#CDBDBA] bg-white px-3 text-sm" />
          </label>
          <label className="text-[13px] font-medium" htmlFor="rights-days">Days
            <input id="rights-days" name="days" inputMode="numeric" required value={days} onChange={(event) => onDays(event.target.value)} className="mt-1 h-10 w-full rounded-full border border-[#CDBDBA] bg-white px-3 text-sm" />
          </label>
        </div>
        <label className="text-[13px] font-medium" htmlFor="rights-note">Note
          <input id="rights-note" name="note" maxLength={200} placeholder="Where you plan to run it" className="mt-1 h-10 w-full rounded-full border border-[#CDBDBA] bg-white px-3 text-sm" />
        </label>
        <button type="submit" className="inline-flex h-11 items-center justify-center rounded-full bg-ink px-4 text-sm font-medium text-white">Send request · ${amount} for {length} days</button>
      </form>
    );
  }
  if (rights?.requestStatus === "requested") {
    return (
      <div className="flex flex-col gap-3 rounded-[18px] bg-[#FBEFD6] p-4 text-sm text-[#7A4E00]">
        <p>Request sent: {rights.amountLabel} for {rights.daysLabel}. Waiting for the affiliate to accept. Nothing is owed yet.</p>
        {rights.note ? <p>{rights.note}</p> : null}
        <form action={withdrawAdRightsAction}>
          <input type="hidden" name="rightsId" value={rights.id} />
          <input type="hidden" name="id" value={post.id} />
          <input type="hidden" name="return" value={returnTo} />
          <button type="submit" className={quietButton}>Withdraw request</button>
        </form>
      </div>
    );
  }
  if (rights && rights.requestStatus !== "requested") {
    const detail = rights.requestStatus === "declined"
      ? "Declined. The rest of this post’s pay is unchanged."
      : rights.requestStatus === "withdrawn"
        ? "Withdrawn. The rest of this post’s pay is unchanged."
        : rights.payoutStatus === "paid"
          ? "Paid."
          : rights.payoutStatus === "approved"
            ? "Approved, not sent."
            : "Accepted. Needs approval.";
    return (
      <div className="rounded-[18px] border border-[#E8DEDC] bg-white p-4 text-sm">
        <h4 className="font-semibold">Advertising rights</h4>
        <p className="mt-2 text-[13px] leading-relaxed text-[#6B5A57]">{rights.amountLabel} for {rights.daysLabel}.{rights.note ? ` ${rights.note}` : ""}</p>
        <p className="mt-1 text-[13px] leading-relaxed text-[#6B5A57]">{detail}</p>
      </div>
    );
  }
  return (
    <div className="rounded-[18px] border border-[#E8DEDC] bg-[#FBF8F7] p-4 text-sm text-[#6B5A57]">
      <h4 className="font-semibold text-[#2A1714]">Request advertising rights</h4>
      <p className="mt-2 leading-relaxed">Available once the post is live and verified.</p>
    </div>
  );
}


function RequestLog({ requests }: { requests: { note: string; when: string; by: string }[] }) {
  if (!requests.length) return null;
  const rows = [...requests].reverse();
  return (
    <ol className="flex flex-col gap-2">
      {rows.map((entry, index) => (
        <li key={`${entry.when}-${entry.note}-${index}`} className="rounded-xl border border-[#E8DEDC] bg-[#FBF6EC] px-3 py-2">
          <p className="text-[11px] font-medium text-brown">{index === 0 ? "Latest request" : "Earlier request"}{entry.when ? ` · ${entry.when}` : ""}{entry.by ? ` · ${entry.by}` : ""}</p>
          <p className="mt-1 whitespace-pre-line text-[13px] leading-relaxed text-[#2A1714]">{entry.note}</p>
        </li>
      ))}
    </ol>
  );
}

function linkRows(url: string) {
  try {
    const parsed = new URL(url);
    const rows = [{ label: "Page", value: `${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname}` }];
    for (const [key, value] of parsed.searchParams) rows.push({ label: key, value });
    return rows.length > 1 ? rows : [];
  } catch {
    return [];
  }
}

function LinkCheck({ url }: { url: string }) {
  const rows = linkRows(url);
  if (!rows.length) {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className="text-sm leading-relaxed underline decoration-[#CDBDBA] underline-offset-2 [overflow-wrap:break-word]">
        {linkText(url)}
      </a>
    );
  }
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="flex flex-col divide-y divide-[#E8DEDC] overflow-hidden rounded-xl bg-background">
      {rows.map((row) => (
        <span key={`${row.label}-${row.value}`} className="grid grid-cols-[7rem_minmax(0,1fr)] items-baseline gap-3 px-3 py-2">
          <span className="truncate text-[12px] text-brown" title={row.label}>{row.label}</span>
          <span className="min-w-0 text-sm [overflow-wrap:break-word]">{row.value}</span>
        </span>
      ))}
    </a>
  );
}

function SlideCard({ slide, canDecide, onAdd, onReady }: { slide: ReviewSlide; canDecide: boolean; onAdd: (value: string) => void; onReady: () => void }) {
  const [failed, setFailed] = useState(false);
  const [seenHref, setSeenHref] = useState(slide.href);
  if (slide.href !== seenHref) {
    setSeenHref(slide.href);
    setFailed(false);
  }
  const pieces = captionPieces(slide.caption);
  const links = pieces.filter((piece) => piece.kind === "link").map((piece) => piece.value);
  const text = pieces.filter((piece) => piece.kind === "text").map((piece) => piece.value).join("").trim();
  return (
    <article className={`grid items-start gap-3 rounded-2xl border p-3 ${failed ? "grid-cols-1" : "grid-cols-[minmax(7rem,11rem)_minmax(0,1fr)]"} ${slide.claims.length ? "border-[#E2C48A] bg-[#FFF9F1]" : "border-[#E8DEDC]"}`}>
      {failed ? null : <SlideMedia slide={slide} onFail={() => setFailed(true)} onReady={onReady} />}
      <div className="flex min-h-0 min-w-0 flex-col gap-2">
        {failed ? (
          <p className="text-sm text-brown">This {slide.video ? "reel" : "photo"} was not saved with the post. Ask the affiliate to send it again.</p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">Slide {slide.index}</span>
          <span className="min-w-0 max-w-56 truncate text-[13px] text-brown" title={slide.name}>{slide.name}</span>
          {slide.cover ? <span className="rounded-full bg-[#EFEAE9] px-2 py-0.5 text-[11px] text-[#4A3A37]">Cover</span> : null}
          {slide.video ? <span className="rounded-full bg-[#EFEAE9] px-2 py-0.5 text-[11px] text-[#4A3A37]">Video</span> : null}
          {slide.disclosure ? <span className="rounded-full bg-[#DDF0E4] px-2 py-0.5 text-[11px] font-medium text-[#1D6340]">Disclosure</span> : null}
          {slide.tagged ? <span className="rounded-full bg-[#DDF0E4] px-2 py-0.5 text-[11px] font-medium text-[#1D6340]">@myleaderhealth</span> : null}
          {slide.tracking ? <span className="rounded-full bg-[#DDF0E4] px-2 py-0.5 text-[11px] font-medium text-[#1D6340]">Tracking link</span> : null}
          {slide.claims.length ? <span className="rounded-full bg-[#FBEFD6] px-2 py-0.5 text-[11px] font-medium text-[#7A4E00]">{slide.claims.length} flag{slide.claims.length === 1 ? "" : "s"}</span> : null}
        </div>
        {text ? <p className="whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:break-word]">{markedCaption(text, slide.claims)}</p> : null}
        {links.length ? links.map((url) => <LinkCheck key={url} url={url} />) : text ? null : <p className="text-sm text-brown">No caption on this slide</p>}
        {slide.claims.length && canDecide ? (
          <button type="button" className="text-[13px] underline underline-offset-4" onClick={() => onAdd(`Slide ${slide.index}: please remove “${slide.claims[0]}.” We can’t make treatment claims in affiliate posts.`)}>
            Add to note: slide {slide.index}
          </button>
        ) : null}
      </div>
    </article>
  );
}

function SlideMedia({ slide, onFail, onReady }: { slide: ReviewSlide; onFail: () => void; onReady: () => void }) {
  const paused = useTourMediaPaused();
  if (paused) {
    return <span className="relative block aspect-[4/5] w-full overflow-hidden rounded-xl bg-[#E8DEDC]"><span className="absolute left-2 top-2 grid size-6 place-items-center rounded-full bg-ink text-[11px] font-semibold text-white">{slide.index}</span></span>;
  }
  return (
    <MediaExpand
      src={slide.href}
      media={slide.video ? "video" : "photo"}
      label={`Slide ${slide.index}`}
      className="relative block aspect-[4/5] w-full cursor-zoom-in overflow-hidden rounded-xl bg-[#E8DEDC] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      {slide.video ? (
        <video
          src={slide.href}
          muted
          playsInline
          preload="metadata"
          fetchPriority="high"
          className="pointer-events-none absolute inset-0 h-full w-full object-contain"
          onLoadedData={onReady}
          onError={onFail}
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={slide.href} alt="" fetchPriority="high" className="absolute inset-0 h-full w-full object-contain" onLoad={onReady} onError={onFail} />
      )}
      <span className="pointer-events-none absolute left-2 top-2 grid size-6 place-items-center rounded-full bg-ink text-[11px] font-semibold text-white">{slide.index}</span>
    </MediaExpand>
  );
}

function Thumb({ post, live }: { post: ReviewPost; live: boolean }) {
  const cover = post.slides[0];
  if (!cover || !live) return <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-[#E8DEDC] text-[10px] text-brown">{cover?.video ? "Video" : "File"}</span>;
  return (
    <MediaExpand src={cover.href} media={cover.video ? "video" : "photo"} label={post.excerpt || "Post"}>
      <MediaPreview src={cover.href} media={cover.video ? "video" : "photo"} className="size-14 shrink-0 rounded-xl object-cover" />
    </MediaExpand>
  );
}
