"use client";

import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { acceptAffiliateAgreementAction, askAgreementQuestionAction, declineAffiliateAgreementAction } from "@/app/affiliates/agreement-actions";
import { SPONSORSHIP_DISCLOSURE_TERMS } from "@/lib/affiliate/agreement-disclosure";
import type { AgreementBoardSlot } from "@/lib/affiliate/post-agreement";
import { AgreementQuestions } from "./AgreementQuestions";
import { SlidingTabs } from "./SlidingTabs";
import { usePageTurn } from "./usePageTurn";
import type { AgreementQuestionView } from "./agreement-types";

export type MyAgreementCard = {
  mode: "waiting" | "active" | "declined";
  id: string;
  title: string;
  sentAt: string;
  monthly: string;
  postTotal: number;
  kindLine: string;
  where: string;
  runs: string;
  guidelines: string;
  fileName: string;
  pdfHref: string | null;
  signatureHref: string | null;
  openQuestion: boolean;
  questions: AgreementQuestionView[];
  summary: string;
  monthName: string;
  verified: number;
  payText: string;
  slots: AgreementBoardSlot[];
  noMonth: boolean;
  campaignPay: string;
};

function isRedirect(error: unknown) {
  return typeof error === "object" && error !== null && "digest" in error && String((error as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT");
}

const SLOTS_PER_PAGE = 5;
const pagerButton = "inline-flex h-[42px] items-center rounded-full border border-[#CDBDBA] bg-white px-[18px] text-sm font-medium text-ink transition-colors duration-200 hover:bg-background disabled:cursor-default disabled:text-[#CDBDBA] disabled:hover:bg-white motion-reduce:transition-none";
const inkButton = "inline-flex h-[50px] items-center justify-center rounded-full px-[26px] text-base font-medium";
const quietButton = "inline-flex h-[50px] items-center justify-center rounded-full border border-[#CDBDBA] bg-white px-5 text-[15px] font-medium text-ink";

export function MyAgreement({ card }: { card: MyAgreementCard }) {
  const [agreed, setAgreed] = useState(false);
  const [asking, setAsking] = useState(card.questions.length > 0);
  const [declining, setDeclining] = useState(false);
  if (card.mode === "declined") {
    return (
      <section className="rounded-[24px] bg-white p-6 text-base text-[#4A3A37]">
        You declined {card.title || "the agreement"}. If you change your mind, contact Leader Health. You can still send independent posts in{" "}
        <Link href="/affiliates/posts" className="font-medium text-ink underline underline-offset-4">My posts</Link>.
      </section>
    );
  }
  if (card.mode === "waiting") return <Review card={card} agreed={agreed} setAgreed={setAgreed} asking={asking} setAsking={setAsking} declining={declining} setDeclining={setDeclining} />;
  return <Active card={card} />;
}

function Review({
  card,
  agreed,
  setAgreed,
  asking,
  setAsking,
  declining,
  setDeclining,
}: {
  card: MyAgreementCard;
  agreed: boolean;
  setAgreed: (value: boolean) => void;
  asking: boolean;
  setAsking: (value: boolean) => void;
  declining: boolean;
  setDeclining: (value: boolean) => void;
}) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [signed, setSigned] = useState(false);
  const [saving, setSaving] = useState(false);
  const canAccept = agreed && signed && !saving && !card.openQuestion && Boolean(card.pdfHref);
  async function accept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const canvas = canvasRef.current;
    if (!canvas || !canAccept) return;
    setSaving(true);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((value) => resolve(value), "image/png"));
    if (!blob) {
      setSaving(false);
      return;
    }
    const data = new FormData(form);
    data.set("signature", new File([blob], "signature.png", { type: "image/png" }));
    try {
      await acceptAffiliateAgreementAction(data);
      router.refresh();
    } catch (error) {
      if (isRedirect(error)) throw error;
      setSaving(false);
    }
  }
  const terms = [
    ["Posts each month", card.postTotal > 0 ? String(card.postTotal) : "—"],
    ["What kind", card.kindLine || "—"],
    ["Where", card.where || "—"],
    ["Runs", card.runs || "—"],
  ];
  const posts = card.postTotal === 1 ? "1 post" : `${card.postTotal || "the"} posts`;
  return (
    <section aria-labelledby={`inv-${card.id}`} className="flex flex-col gap-[18px] rounded-[26px] border-2 border-ink bg-white px-5 py-6 sm:px-7">
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-[240px] flex-1 flex-col gap-1.5">
          <span className="self-start rounded-full bg-[#FBEFD6] px-3 py-1 text-[13px] font-semibold text-[#7A4E00]">
            {card.questions.length > 0 ? "Still negotiating" : "New agreement to review"}
          </span>
          <h2 id={`inv-${card.id}`} className="text-[26px] font-medium">{card.title || "Agreement"}</h2>
          <span className="text-[15px] text-[#4A3A37]">Sent by Leader Health{card.sentAt ? ` on ${card.sentAt}` : ""}</span>
        </div>
        {card.monthly ? (
          <div className="flex flex-col items-end">
            <span className="text-4xl font-medium">{card.monthly}</span>
            <span className="text-sm text-[#4A3A37]">each month</span>
          </div>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {terms.map(([label, value]) => (
          <div key={label} className="flex flex-col gap-1 rounded-2xl bg-[#F7F3F2] px-4 py-3.5">
            <span className="text-sm text-[#4A3A37]">{label}</span>
            <span className="text-[17px] font-semibold">{value}</span>
          </div>
        ))}
      </div>
      <CampaignPrice amount={card.campaignPay} />
      <div className="flex flex-col gap-2.5">
        <span className="text-base font-semibold">How it works</span>
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-[15px] leading-normal">
          <li>Make {posts} each month{card.kindLine ? `: ${card.kindLine}` : ""}{card.where ? ` on ${card.where}` : ""}.</li>
          <li>Send each one here for approval before you publish it.</li>
          <li>Publish the approved post with @myleaderhealth and #ad in the caption. On Facebook, tag Leader Health or include https://www.facebook.com/profile.php?id=61565482605064. At least one is required. Then add the live link. The sponsorship line and tracking link are optional.</li>
          <li>Once all {card.postTotal || "the required posts"} are verified, that month’s {card.monthly || "monthly amount"} is approved and sent to you manually.</li>
        </ol>
      </div>
      {card.guidelines ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-base font-semibold">Guidelines</span>
          <p className="whitespace-pre-wrap text-[15px] leading-normal text-[#4A3A37]">{card.guidelines}</p>
        </div>
      ) : null}
      <div className="flex flex-col gap-1.5 rounded-2xl border border-[#E8DEDC] px-4 py-3.5">
        <span className="text-base font-semibold">Sponsorship disclosure</span>
        <p className="text-[15px] leading-normal text-[#4A3A37]">{SPONSORSHIP_DISCLOSURE_TERMS}</p>
      </div>
      {card.pdfHref ? (
        <a id="pdf" href={card.pdfHref} className="flex items-center gap-3 rounded-2xl bg-[#F7F3F2] px-4 py-3 text-ink">
          <span className="grid h-11 w-9 flex-none place-items-center rounded-md bg-accent text-[11px] font-bold text-white">PDF</span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-[15px] font-semibold">{card.fileName || "Agreement.pdf"}</span>
            <span className="text-[13px] text-[#6B5A57]">Read the full agreement before accepting</span>
          </span>
          <span className="text-sm font-medium underline">Open</span>
        </a>
      ) : (
        <p className="rounded-2xl bg-[#F7F3F2] px-4 py-3 text-[15px] text-[#4A3A37]">The agreement PDF isn’t ready yet, so it can’t be accepted.</p>
      )}
      {card.questions.length > 0 ? <AgreementQuestions questions={card.questions} asker="You" waitingText="Waiting for Leader Health to reply." /> : null}
      {card.openQuestion ? <p className="text-[15px] text-[#4A3A37]">You asked a question. This agreement can’t be accepted until Leader Health replies.</p> : null}
      {!card.openQuestion && card.pdfHref ? (
        <div className="flex flex-col gap-3">
          <label className="flex cursor-pointer items-start gap-3 text-[15px] leading-normal">
            <input type="checkbox" checked={agreed} onChange={(event) => { setAgreed(event.target.checked); if (!event.target.checked) setSigned(false); }} className="mt-0.5 size-5 flex-none accent-ink" />
            I’ve read the agreement and accept its terms, including the sponsorship disclosure.
          </label>
          {agreed ? <SignaturePad id={card.id} canvasRef={canvasRef} onInk={setSigned} /> : null}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2.5">
        {!card.openQuestion ? (
          <form onSubmit={accept}>
            <input type="hidden" name="agreementId" value={card.id} />
            <input type="hidden" name="accept" value={agreed && signed ? "yes" : ""} />
            <button type="submit" disabled={!canAccept} className={`${inkButton} ${canAccept ? "bg-ink text-white" : "cursor-not-allowed bg-[#E8DEDC] text-[#5E4E4B]"}`}>
              {saving ? "Saving signature…" : "Accept agreement"}
            </button>
          </form>
        ) : null}
        <button type="button" onClick={() => setAsking(!asking)} className={quietButton}>Ask a question</button>
        <span className="flex-1" />
        <button type="button" onClick={() => setDeclining(true)} className="h-11 text-[15px] text-[#6B5A57] underline">Decline</button>
      </div>
      {asking ? (
        <form action={askAgreementQuestionAction} className="flex flex-col gap-2">
          <input type="hidden" name="agreementId" value={card.id} />
          <label htmlFor={`question-${card.id}`} className="text-sm font-medium">Your question</label>
          <textarea id={`question-${card.id}`} name="text" required maxLength={1000} rows={3} className="w-full resize-y rounded-xl border border-[#CDBDBA] bg-white px-3.5 py-2.5 text-[15px]" />
          <button type="submit" className={`${quietButton} self-start`}>Send question</button>
        </form>
      ) : null}
      {declining ? (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#FBF1EF] px-4 py-3.5">
          <span className="min-w-[240px] flex-1 text-[15px]">Decline this agreement? Leader Health will be told. You can still send independent posts.</span>
          <form action={declineAffiliateAgreementAction}>
            <input type="hidden" name="agreementId" value={card.id} />
            <button type="submit" className="inline-flex h-[46px] items-center rounded-full border border-[#F0CFC9] bg-white px-5 text-[15px] font-medium text-[#9B2C1F]">Decline agreement</button>
          </form>
          <button type="button" onClick={() => setDeclining(false)} className="h-11 text-sm underline">Keep it</button>
        </div>
      ) : null}
    </section>
  );
}

export function AgreementMonthPosts({
  id,
  monthName,
  noMonth,
  slots,
  guidelines,
  pdfHref,
  showFooter = true,
  embedded = false,
  onSlot,
  months = [],
  period = "",
  onMonth,
}: {
  id: string;
  monthName: string;
  noMonth: boolean;
  slots: AgreementBoardSlot[];
  guidelines: string;
  pdfHref: string | null;
  showFooter?: boolean;
  embedded?: boolean;
  onSlot?: (slot: AgreementBoardSlot) => void;
  months?: { period: string; monthName: string }[];
  period?: string;
  onMonth?: (period: string) => void;
}) {
  const pages = Math.max(1, Math.ceil(slots.length / SLOTS_PER_PAGE));
  const startPage = () => {
    const open = slots.findIndex((slot) => slot.actionLabel);
    return open < 0 ? 0 : Math.floor(open / SLOTS_PER_PAGE);
  };
  const [paging, setPaging] = useState(() => ({ period, page: startPage() }));
  if (paging.period !== period) setPaging({ period, page: startPage() });
  const current = Math.min(paging.period === period ? paging.page : startPage(), pages - 1);
  const { rowsRef, markTurn } = usePageTurn(`${period}:${current}`);
  const setPage = (page: number) => {
    markTurn(page > current ? 1 : -1);
    setPaging({ period, page });
  };
  const first = current * SLOTS_PER_PAGE;
  const shown = slots.slice(first, first + SLOTS_PER_PAGE);
  const switcher = Boolean(onMonth) && months.length > 1;
  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby={`posts-${id}`} className={embedded ? "flex flex-col" : "flex flex-col rounded-[26px] bg-white px-5 py-[22px] sm:px-6"}>
        <div className={`flex flex-wrap items-center gap-3 ${embedded ? "mb-1" : "mb-2.5"}`}>
          <h2 id={`posts-${id}`} className={`flex-1 ${embedded ? "text-base font-semibold" : "text-xl font-semibold"}`}>{switcher ? "Agreement posts" : `${monthName} posts`}</h2>
          {pages > 1 ? (
            <span className="text-sm text-[#4A3A37]">
              Posts {first + 1}–{first + shown.length} of {slots.length}
            </span>
          ) : null}
        </div>
        {switcher ? (
          <div className="mb-3">
            <SlidingTabs
              variant="segment"
              label="Agreement month"
              items={months.map((month) => ({
                id: month.period,
                label: month.monthName,
                current: month.period === period,
                onSelect: () => onMonth?.(month.period),
              }))}
            />
          </div>
        ) : null}
        {noMonth ? <p className="text-[15px] text-[#4A3A37]">These dates don’t include a full month, so there is no monthly post set.</p> : null}
        <div ref={rowsRef} className="flex flex-col">
          {shown.map((slot) => {
            const viewOnly = Boolean(onSlot) && !slot.actionLabel;
            return (
              <div key={slot.id} className="border-t border-[#F0E8E6]">
                <div
                  className={`group flex flex-col gap-3 rounded-2xl px-3 py-3.5 transition-colors duration-200 motion-reduce:transition-none ${onSlot ? "hover:bg-[#EFEAE9]" : ""} ${viewOnly ? "cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink" : ""}`}
                  onClick={viewOnly ? () => onSlot?.(slot) : undefined}
                  onKeyDown={viewOnly ? (event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSlot?.(slot);
                    }
                  } : undefined}
                  role={viewOnly ? "link" : undefined}
                  tabIndex={viewOnly ? 0 : undefined}
                >
                  <div className="flex flex-wrap items-center gap-3.5">
                    <span className="grid size-11 flex-none place-items-center rounded-xl bg-[#F7F3F2] text-sm font-semibold">#{slot.number}</span>
                    <span className="flex min-w-[200px] flex-1 flex-col gap-0.5">
                      <span className={`text-base font-semibold ${viewOnly ? "underline-offset-2 group-hover:underline" : ""}`}>{slot.title}</span>
                      <span className="text-sm text-[#4A3A37]">{slot.note}</span>
                    </span>
                    <span className="rounded-full px-3 py-1 text-[13px] font-semibold whitespace-nowrap" style={{ background: slot.bg, color: slot.fg }}>{slot.label}</span>
                    {slot.actionLabel && (onSlot || slot.href) ? (
                      onSlot ? (
                        <button type="button" onClick={() => onSlot(slot)} className="inline-flex h-[42px] items-center rounded-full bg-ink px-[18px] text-sm font-medium text-white transition-colors duration-200 hover:bg-brown motion-reduce:transition-none">{slot.actionLabel}</button>
                      ) : (
                        <Link href={slot.href} className="inline-flex h-[42px] items-center rounded-full bg-ink px-[18px] text-sm font-medium text-white transition-colors duration-200 hover:bg-brown motion-reduce:transition-none">{slot.actionLabel}</Link>
                      )
                    ) : null}
                  </div>
                  {slot.adminNote ? <div className="ml-0 rounded-[14px] bg-[#FBF1EF] px-3.5 py-3 text-[15px] text-[#5C1F17] sm:ml-[58px]"><b>Leader Health:</b> {slot.adminNote}</div> : null}
                </div>
              </div>
            );
          })}
        </div>
        {pages > 1 ? (
          <nav aria-label={`${monthName} post pages`} className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F0E8E6] pt-3.5">
            <button type="button" onClick={() => setPage(current - 1)} disabled={current === 0} className={pagerButton}>
              Previous
            </button>
            <span className="text-sm text-[#4A3A37]" aria-live="polite">Page {current + 1} of {pages}</span>
            <button type="button" onClick={() => setPage(current + 1)} disabled={current >= pages - 1} className={pagerButton}>
              Next
            </button>
          </nav>
        ) : null}
      </section>
      {showFooter ? (
        <section className="flex flex-wrap items-center gap-3.5 rounded-[24px] bg-white px-6 py-[18px]">
          <span className="min-w-[240px] flex-1 text-[15px] text-[#4A3A37]">{guidelines ? `Guidelines: ${guidelines}` : "The guidelines are in the agreement PDF."}</span>
          {pdfHref ? <a href={pdfHref} className="text-sm underline">Open agreement PDF</a> : null}
        </section>
      ) : null}
    </div>
  );
}

function CampaignPrice({ amount }: { amount: string }) {
  if (!amount) return null;
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-[#F7F3F2] px-4 py-3.5">
      <span className="text-[17px] font-semibold">{amount} per campaign</span>
      <p className="text-[15px] leading-normal text-[#4A3A37]">This is the starting amount. A campaign can use another amount. The full amount is paid only after every required post is verified.</p>
    </div>
  );
}

function Active({ card }: { card: MyAgreementCard }) {
  return (
    <section className="flex flex-col gap-5 rounded-[26px] bg-white px-5 py-[22px] sm:px-6">
      <div className="flex flex-wrap items-center gap-5">
        <div className="flex min-w-[240px] flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[22px] font-medium">{card.title || "Agreement"}</span>
            <span className="rounded-full bg-[#DDF0E4] px-3 py-1 text-[13px] font-semibold text-[#1D6340]">Accepted</span>
          </div>
          <span className="text-sm text-[#4A3A37]">{card.summary}</span>
        </div>
        <div className="flex min-w-[220px] flex-col items-end gap-1.5">
          <span className="text-[15px] font-semibold">{card.verified} of {card.postTotal} posts verified</span>
          <div role="img" aria-label={`${card.verified} of ${card.postTotal} posts verified`} className="grid w-[220px] gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.max(card.slots.length, 1)}, minmax(0, 1fr))` }}>
            {card.slots.map((slot) => <span key={slot.id} className="h-2.5 rounded-full" style={{ background: slot.pip }} />)}
          </div>
          <span className="text-right text-[13px] text-[#4A3A37]">{card.payText}</span>
        </div>
      </div>
      <CampaignPrice amount={card.campaignPay} />
      <div className="flex flex-wrap items-center gap-3.5 border-t border-[#F0E8E6] pt-4">
        <span className="min-w-[240px] flex-1 text-[15px] text-[#4A3A37]">{card.guidelines ? `Guidelines: ${card.guidelines}` : "The guidelines are in the agreement PDF."}</span>
        {card.pdfHref ? <a href={card.pdfHref} className="text-sm underline">Open agreement PDF</a> : null}
      </div>
      {card.signatureHref ? (
        <div className="flex flex-wrap items-center gap-4 border-t border-[#F0E8E6] pt-4">
          <span className="text-[15px] font-semibold">Your signature</span>
          {/* The signature is a private file served only to this affiliate, so the image optimizer must not fetch it. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={card.signatureHref} alt="Your signature on this agreement" className="h-16 w-auto rounded-lg border border-[#E8DEDC] bg-white" />
        </div>
      ) : null}
    </section>
  );
}

function signatureFont() {
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-signature").trim();
  return family || "cursive";
}

async function paintTypedName(canvas: HTMLCanvasElement, name: string, current: () => boolean) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const trimmed = name.trim();
  if (!trimmed || !current()) return;
  const family = signatureFont();
  const face = family.split(",")[0]?.trim() || "cursive";
  try {
    await document.fonts.load(`64px ${face}`);
  } catch {
    // The canvas still draws with the fallback family.
  }
  if (!current()) return;
  ctx.fillStyle = "#33130F";
  ctx.textBaseline = "middle";
  let size = 78;
  ctx.font = `${size}px ${family}`;
  while (size > 32 && ctx.measureText(trimmed).width > canvas.width - 64) {
    size -= 4;
    ctx.font = `${size}px ${family}`;
  }
  ctx.fillText(trimmed, 32, canvas.height / 2 + 8);
}

function SignaturePad({ id, canvasRef, onInk }: { id: string; canvasRef: { current: HTMLCanvasElement | null }; onInk: (ready: boolean) => void }) {
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [mode, setMode] = useState<"draw" | "type">("draw");
  const [typed, setTyped] = useState("");
  const paintId = useRef(0);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (mode !== "type" || !canvas) return;
    const id = ++paintId.current;
    paintTypedName(canvas, typed, () => id === paintId.current).then(() => {
      if (id === paintId.current) onInk(typed.trim().length > 0);
    });
  }, [canvasRef, mode, onInk, typed]);
  function context(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#33130F";
    return ctx;
  }
  function point(event: ReactPointerEvent<HTMLCanvasElement>) {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }
  function start(event: ReactPointerEvent<HTMLCanvasElement>) {
    const ctx = context(event.currentTarget);
    if (!ctx) return;
    drawing.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    const here = point(event);
    last.current = here;
    ctx.beginPath();
    ctx.fillStyle = "#33130F";
    ctx.arc(here.x, here.y, 1.2, 0, Math.PI * 2);
    ctx.fill();
    onInk(true);
  }
  function move(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!drawing.current || !last.current) return;
    const ctx = context(event.currentTarget);
    if (!ctx) return;
    const here = point(event);
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(here.x, here.y);
    ctx.stroke();
    last.current = here;
    onInk(true);
  }
  function stop() {
    drawing.current = false;
    last.current = null;
  }
  function clear(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    onInk(false);
  }
  function useDraw() {
    setMode("draw");
    setTyped("");
    const canvas = canvasRef.current;
    if (canvas) clear(canvas);
  }
  function useType() {
    setMode("type");
    const canvas = canvasRef.current;
    if (canvas) clear(canvas);
  }
  return (
    <div className="flex flex-col gap-2">
      <span className="text-base font-semibold">Your signature</span>
      <p className="text-[15px] leading-normal text-[#4A3A37]">
        {mode === "draw"
          ? "Sign with your mouse or finger. Accepting saves this signature with the agreement."
          : "Type your name. It is saved in a signature script."}
      </p>
      {mode === "type" ? (
        <label htmlFor={`sign-name-${id}`} className="flex flex-col gap-1.5 text-sm font-medium">
          Your name
          <input
            id={`sign-name-${id}`}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            maxLength={80}
            autoComplete="name"
            className="h-12 rounded-xl border border-[#CDBDBA] bg-white px-3.5 text-base font-normal"
          />
        </label>
      ) : null}
      <canvas
        ref={(node) => {
          canvasRef.current = node;
          if (!node || node.dataset.ready === "yes") return;
          node.dataset.ready = "yes";
          const ctx = node.getContext("2d");
          if (!ctx) return;
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, node.width, node.height);
        }}
        width={640}
        height={160}
        aria-label={mode === "type" ? "Typed signature" : "Signature"}
        className={`h-40 w-full rounded-2xl border border-[#CDBDBA] bg-white ${mode === "draw" ? "touch-none" : "pointer-events-none"}`}
        onPointerDown={mode === "draw" ? start : undefined}
        onPointerMove={mode === "draw" ? move : undefined}
        onPointerUp={mode === "draw" ? stop : undefined}
        onPointerCancel={mode === "draw" ? stop : undefined}
      />
      <div className="flex flex-wrap items-center gap-4">
        {mode === "draw" ? (
          <button
            type="button"
            onClick={() => {
              const canvas = canvasRef.current;
              if (canvas) clear(canvas);
            }}
            className="text-sm text-[#6B5A57] underline"
          >
            Clear signature
          </button>
        ) : null}
        <button type="button" onClick={mode === "draw" ? useType : useDraw} className="text-sm text-[#6B5A57] underline">
          {mode === "draw" ? "Type your name instead" : "Sign by hand instead"}
        </button>
      </div>
    </div>
  );
}
