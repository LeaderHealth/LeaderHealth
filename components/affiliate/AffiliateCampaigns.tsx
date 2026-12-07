"use client";

import { Fragment, useState, type ReactNode } from "react";
import Link from "next/link";
import { TimedNotice } from "@/components/affiliate/TimedNotice";
import { usePageTurn } from "@/components/affiliate/usePageTurn";
import { respondToCampaignAction } from "@/app/affiliates/campaign-actions";
import type { AffiliateActiveCampaign, AffiliateCampaignInvite, AffiliateCampaignSlot, AffiliatePastCampaign } from "@/lib/affiliate/affiliate-campaigns";
import type { PostProgress } from "@/lib/affiliate/post-progress";

const TONE: Record<PostProgress, string> = {
  todo: "bg-[#EFEAE9] text-[#4A3A37]",
  review: "bg-[#FBEFD6] text-[#7A4E00]",
  changes: "bg-[#FAE3DB] text-[#9B2C1F]",
  ready: "bg-ink text-white",
  checking: "bg-[#F3E7E1] text-[#5A2A24]",
  checkingFix: "bg-[#F3E7E1] text-[#5A2A24]",
  verified: "bg-[#DDF0E4] text-[#1D6340]",
  liveChanges: "bg-[#FAE3DB] text-[#9B2C1F]",
  pasteUpdate: "bg-[#FAE3DB] text-[#9B2C1F]",
  fix: "bg-[#FAE3DB] text-[#9B2C1F]",
};

const PAST: Record<AffiliatePastCampaign["tone"], string> = {
  completed: "bg-[#DDF0E4] text-[#1D6340]",
  declined: "bg-[#EFEAE9] text-[#4A3A37]",
};

function contentHref(campaign: string, slot: AffiliateCampaignSlot) {
  if (slot.postId) return `/affiliates/posts?post=${encodeURIComponent(slot.postId)}&return=campaigns`;
  const params = new URLSearchParams({ compose: "1", campaign, return: "campaigns", slot: slot.number.replace(/^#/, "") });
  return `/affiliates/posts?${params.toString()}`;
}

export function AffiliateCampaigns({
  invites,
  active,
  past,
  disclosure,
  toast,
  error,
}: {
  invites: AffiliateCampaignInvite[];
  active: AffiliateActiveCampaign[];
  past: AffiliatePastCampaign[];
  disclosure: string;
  toast: string;
  error: string;
}) {
  const [declining, setDeclining] = useState("");

  return (
    <div className="flex flex-col gap-7 rounded-[28px] bg-white p-4 sm:p-8">
      <div className="flex flex-col gap-1.5">
        <h2 className="text-[30px] font-medium tracking-tight">My campaigns</h2>
        <p className="text-[15px] leading-normal text-[#4A3A37]">Campaigns Leader Health invited you to. You can still send posts outside a campaign in My posts.</p>
      </div>
      {toast ? <TimedNotice message={toast} query="notice" /> : null}
      {error ? <TimedNotice message={error} tone="warn" query="error" /> : null}

      <section className="flex flex-col gap-3">
        <h3 className="text-xl font-semibold">New invitations</h3>
        {invites.length === 0 ? <p className="rounded-[14px] bg-[#F7F3F2] px-4 py-4 text-[15px] text-[#6B5A57]">No new invitations.</p> : null}
        {invites.map((invite) => (
          <article key={invite.name} className="flex flex-col gap-4 rounded-[22px] border-2 border-ink p-[22px]">
            <div className="flex flex-wrap items-start gap-4">
              <div className="flex min-w-0 flex-1 basis-[22rem] flex-col gap-1.5">
                <span className="w-fit rounded-full bg-[#FBEFD6] px-2.5 py-0.5 text-[13px] font-semibold text-[#7A4E00]">New invitation</span>
                <h4 className="text-[22px] font-semibold">{invite.name}</h4>
                {invite.description ? <p className="text-[15px] leading-normal text-[#4A3A37]">{invite.description}</p> : null}
              </div>
              <div className="flex flex-col items-end gap-0.5">
                <span className="text-[30px] font-medium">{invite.total}</span>
                <span className="text-[13px] text-[#6B5A57]">{invite.terms}</span>
                {invite.performance ? <span className="max-w-64 text-right text-[13px] text-[#6B5A57]">{invite.performance}</span> : null}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Fact label="Content" value={invite.content} />
              <Fact label="Deadline" value={invite.due} />
              <Fact label="Paid" value={invite.postsRequired > 1 ? "The full amount when every required post is verified." : "Paid when that post is verified."} />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold">Guidelines</span>
              <p className="text-[15px] leading-normal text-[#4A3A37]">{invite.guidelines || "No extra guidelines."}</p>
              <p className="text-[13px] text-[#6B5A57]">Every caption needs @myleaderhealth so the post can track. “{disclosure}” and your tracking link are optional.</p>
            </div>
            {declining === invite.name ? (
              <div className="flex flex-wrap items-center gap-3 rounded-[14px] bg-[#FBF1EC] px-4 py-3.5">
                <span className="min-w-[16rem] flex-1 text-[15px]">Decline this campaign? It can’t be undone.</span>
                <form action={respondToCampaignAction}>
                  <input type="hidden" name="name" value={invite.name} />
                  <input type="hidden" name="decision" value="decline" />
                  <button type="submit" className="inline-flex h-[46px] items-center rounded-full border border-[#EDCFC4] bg-white px-5 text-[15px] font-medium text-[#9B2C1F]">Decline campaign</button>
                </form>
                <button type="button" onClick={() => setDeclining("")} className="inline-flex h-11 items-center text-sm text-ink underline">Keep it</button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2.5">
                <form action={respondToCampaignAction}>
                  <input type="hidden" name="name" value={invite.name} />
                  <input type="hidden" name="decision" value="accept" />
                  <button type="submit" className="inline-flex h-[46px] items-center rounded-full bg-ink px-[22px] text-[15px] font-medium text-white">Accept campaign</button>
                </form>
                <button type="button" onClick={() => setDeclining(invite.name)} className="inline-flex h-[46px] items-center rounded-full border border-[#CDBDBA] bg-white px-5 text-[15px] font-medium text-ink">Decline</button>
              </div>
            )}
          </article>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="text-xl font-semibold">Active campaigns</h3>
        {active.length === 0 ? <p className="rounded-[14px] bg-[#F7F3F2] px-4 py-4 text-[15px] text-[#6B5A57]">No active campaigns.</p> : null}
        {active.map((campaign) => (
          <article key={campaign.name} className="flex flex-col gap-4 rounded-[22px] border border-[#E8DEDC] p-[22px]">
            <div className="flex flex-wrap items-center gap-3.5">
              <div className="flex min-w-0 flex-1 basis-[18rem] flex-col gap-1">
                <h4 className="text-xl font-semibold">{campaign.name}</h4>
                <p className="text-sm text-[#4A3A37]">{campaign.content} · due {campaign.due} · {campaign.terms}</p>
                {campaign.performance ? <p className="text-[13px] text-[#6B5A57]">{campaign.performance}</p> : null}
              </div>
              <span className="rounded-full bg-[#F3E7E1] px-3 py-1 text-[13px] font-semibold text-[#5A2A24]">{campaign.status}</span>
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between text-sm">
                <span>{campaign.progressText}</span>
                <span className="text-[#6B5A57]">{campaign.earned}</span>
              </div>
              <div role="img" aria-label={campaign.progressText} className="h-2 overflow-hidden rounded bg-[#E8DEDC]">
                <div className="h-2 bg-[#1D6340]" style={{ width: `${campaign.progressPct}%` }} />
              </div>
            </div>
            <PagedSlots name={campaign.name} slots={campaign.posts}>
              {(slot) => {
                const viewOnly = Boolean(slot.postId && !slot.actionLabel);
                const row = (
                  <>
                    <span className="grid size-11 flex-none place-items-center rounded-xl bg-[#F7F3F2] text-sm font-semibold">{slot.number}</span>
                    <span className="flex min-w-[200px] flex-1 flex-col gap-0.5">
                      <span className={`text-base font-semibold text-ink ${viewOnly ? "underline-offset-2 group-hover:underline" : ""}`}>{slot.title}</span>
                      <span className="text-sm text-[#4A3A37]">{slot.note}</span>
                    </span>
                    <span className={`whitespace-nowrap rounded-full px-3 py-1 text-[13px] font-semibold ${TONE[slot.tone]}`}>{slot.label}</span>
                    {slot.actionLabel ? (
                      <Link href={contentHref(campaign.name, slot)} className="inline-flex h-[42px] items-center rounded-full bg-ink px-[18px] text-sm font-medium text-white transition-colors duration-200 hover:bg-brown motion-reduce:transition-none">{slot.actionLabel}</Link>
                    ) : null}
                  </>
                );
                const rowClass = `group flex flex-wrap items-center gap-3.5 rounded-2xl px-3 py-3.5 transition-colors duration-200 motion-reduce:transition-none ${viewOnly || slot.actionLabel ? "hover:bg-[#EFEAE9]" : ""}`;
                return (
                  <div key={slot.key} className="flex flex-col gap-3 border-t border-[#F0E8E6]">
                    {viewOnly ? (
                      <Link href={contentHref(campaign.name, slot)} className={rowClass}>{row}</Link>
                    ) : (
                      <div className={rowClass}>{row}</div>
                    )}
                    {slot.adminNote ? <div className="mb-3 ml-0 rounded-[14px] bg-[#FBF1EF] px-3.5 py-3 text-[15px] text-[#5C1F17] sm:ml-[58px]"><b>Leader Health:</b> {slot.adminNote}</div> : null}
                  </div>
                );
              }}
            </PagedSlots>
          </article>
        ))}
      </section>

      <section>
        <h3 className="mb-2 text-xl font-semibold">Past</h3>
        {past.length === 0 ? <p className="text-[15px] text-[#6B5A57]">No past campaigns.</p> : null}
        {past.map((item) => (
          <div key={item.name} className="flex items-center gap-3 border-t border-[#F0E8E6] py-3.5">
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[15px] font-medium">{item.name}</span>
              <span className="text-[13px] text-[#6B5A57]">{item.meta}</span>
            </span>
            <span className={`rounded-full px-3 py-1 text-[13px] font-semibold ${PAST[item.tone]}`}>{item.label}</span>
          </div>
        ))}
      </section>
    </div>
  );
}

const SLOTS_PER_PAGE = 5;
const pagerButton = "inline-flex h-[42px] items-center rounded-full border border-[#CDBDBA] bg-white px-[18px] text-sm font-medium text-ink transition-colors duration-200 hover:bg-background disabled:cursor-default disabled:text-[#CDBDBA] disabled:hover:bg-white motion-reduce:transition-none";

function PagedSlots({ name, slots, children }: { name: string; slots: AffiliateCampaignSlot[]; children: (slot: AffiliateCampaignSlot) => ReactNode }) {
  const pages = Math.max(1, Math.ceil(slots.length / SLOTS_PER_PAGE));
  const [page, setPage] = useState(() => {
    const open = slots.findIndex((slot) => slot.actionLabel);
    return open < 0 ? 0 : Math.floor(open / SLOTS_PER_PAGE);
  });
  const current = Math.min(page, pages - 1);
  const { rowsRef, markTurn } = usePageTurn(String(current));
  const first = current * SLOTS_PER_PAGE;
  const shown = slots.slice(first, first + SLOTS_PER_PAGE);
  const go = (next: number) => {
    markTurn(next > current ? 1 : -1);
    setPage(next);
  };
  return (
    <>
      <div ref={rowsRef} className="flex flex-col">
        {shown.map((slot) => <Fragment key={slot.key}>{children(slot)}</Fragment>)}
      </div>
      {pages > 1 ? (
        <nav aria-label={`${name} post pages`} className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F0E8E6] pt-3.5">
          <button type="button" onClick={() => go(current - 1)} disabled={current === 0} className={pagerButton}>Previous</button>
          <span className="text-sm text-[#4A3A37]" aria-live="polite">Posts {first + 1}–{first + shown.length} of {slots.length}</span>
          <button type="button" onClick={() => go(current + 1)} disabled={current >= pages - 1} className={pagerButton}>Next</button>
        </nav>
      ) : null}
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-[14px] bg-[#F7F3F2] px-3.5 py-3">
      <span className="text-[13px] text-[#6B5A57]">{label}</span>
      <span className="text-[15px] font-semibold">{value}</span>
    </div>
  );
}

