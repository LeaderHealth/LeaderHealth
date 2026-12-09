"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { saveCampaignFlowAction } from "@/app/admin/affiliates/actions";
import { TimedNotice } from "@/components/affiliate/TimedNotice";
import { AGREEMENT_PLATFORMS, AGREEMENT_POST_TYPES, type AgreementPlatform } from "@/lib/affiliate/agreement-partnership";
import { FACEBOOK_PAGE_URL } from "@/lib/affiliate/post-format";
import { campaignLockReason, type CampaignEditStatus } from "@/lib/affiliate/campaign-edit";
import {
  DEFAULT_CAMPAIGN_DISCLOSURE,
  DEFAULT_CAMPAIGN_LINK_INSTRUCTIONS,
  REQUIRED_CAMPAIGN_TAG,
  campaignMixLine,
  campaignStepError,
  type CampaignFlowInput,
  type CampaignPostMixItem,
} from "@/lib/affiliate/campaign-record";

export type CampaignAffiliateOption = {
  code: string;
  name: string;
  email: string;
  campaignPay?: string;
};

export type CampaignPerformanceRates = {
  views: string;
  engagements: string;
  clicks: string;
  pageViews: string;
};

export type CampaignEditSeed = {
  previousName: string;
  listStatus: Extract<CampaignEditStatus, "draft" | "sent" | "active">;
  name: string;
  description: string;
  goals: string;
  startsOn: string;
  endsOn: string;
  platforms: string[];
  postMix: CampaignPostMixItem[];
  guidelines: string;
  disclosure: string;
  linkInstructions: string;
  amount: string;
  performancePay: boolean;
  selected: string[];
  customPrice: string[];
  campaignChoice: string[];
  amounts: Record<string, string>;
  finishedCodes: string[];
};

const EMPTY_RATES: CampaignPerformanceRates = {
  views: "Not set",
  engagements: "Not set",
  clicks: "Not set",
  pageViews: "Not set",
};

const PERFORMANCE_METRICS: { key: keyof CampaignPerformanceRates; title: string; detail: string }[] = [
  { key: "views", title: "Views", detail: "Recorded views on the live post, paid per 1,000. Counted after the tracking period, the same way as Payouts." },
  { key: "engagements", title: "Engagements", detail: "Each like, comment, share, or save. Added to the view amount. A post still cannot go over its maximum." },
  { key: "clicks", title: "Verified link clicks", detail: "A person opens the affiliate tracking link. Paid per click. Impressions are not paid." },
  { key: "pageViews", title: "Eligible public page views", detail: "A later view of a public page from that visit, paid per 1,000." },
];

const STEPS = ["1 Details", "2 Content", "3 Payment", "4 Affiliates", "5 Review"];
const inputClass = "h-[46px] w-full rounded-xl border bg-white px-3.5 text-[15px] font-normal text-ink outline-none";
const quiet = "text-sm font-normal text-[#6B5A57]";

function money(cents: number) {
  const whole = cents % 100 === 0;
  return (cents / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

function showDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value || "—";
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)));
}

function countKey(platform: string, type: string) {
  return `${platform}::${type}`;
}

function countsFromMix(mix: readonly CampaignPostMixItem[]) {
  const counts: Record<string, number> = {};
  for (const item of mix) counts[countKey(item.platform, item.type)] = item.count;
  return counts;
}

function mixFromCounts(platforms: readonly string[], counts: Record<string, number>): CampaignPostMixItem[] {
  const items: CampaignPostMixItem[] = [];
  for (const platform of AGREEMENT_PLATFORMS) {
    if (!platforms.includes(platform)) continue;
    for (const type of AGREEMENT_POST_TYPES[platform]) {
      const count = counts[countKey(platform, type)] || 0;
      if (count > 0) items.push({ platform, type, count });
    }
  }
  return items;
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "?";
}

function paymentCents(value: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) return 0;
  const dollars = Number(value);
  if (!Number.isFinite(dollars) || dollars <= 0) return 0;
  return Math.round(dollars * 100);
}

function Chip({ pressed, onClick, children, compact = false, disabled = false }: { pressed: boolean; onClick: () => void; children: string; compact?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center whitespace-nowrap rounded-full border font-medium leading-none disabled:cursor-not-allowed disabled:opacity-60 ${compact ? "h-9 px-3 text-[13px]" : "h-10 px-4 text-sm"} ${pressed ? "border-ink bg-ink text-white" : "border-[#CDBDBA] bg-white text-ink"}`}
    >
      {children}
    </button>
  );
}

export function CampaignCreate({ affiliates, rates = EMPTY_RATES, seed = null }: { affiliates: CampaignAffiliateOption[]; rates?: CampaignPerformanceRates; seed?: CampaignEditSeed | null }) {
  const router = useRouter();
  const running = seed?.listStatus === "active";
  const sentEdit = seed?.listStatus === "sent" || running;
  const [step, setStep] = useState(0);
  const [name, setName] = useState(seed?.name ?? "");
  const [desc, setDesc] = useState(seed?.description ?? "");
  const [goal, setGoal] = useState(seed?.goals ?? "");
  const [start, setStart] = useState(seed?.startsOn ?? "");
  const [end, setEnd] = useState(seed?.endsOn ?? "");
  const [plats, setPlats] = useState<string[]>(seed?.platforms ?? []);
  const [counts, setCounts] = useState<Record<string, number>>(() => countsFromMix(seed?.postMix ?? []));
  const [guide, setGuide] = useState(seed?.guidelines ?? "");
  const [disc, setDisc] = useState(seed ? seed.disclosure : DEFAULT_CAMPAIGN_DISCLOSURE);
  const [linkI, setLinkI] = useState(seed ? seed.linkInstructions : DEFAULT_CAMPAIGN_LINK_INSTRUCTIONS);
  const [performance, setPerformance] = useState(seed?.performancePay ?? false);
  const [amt, setAmt] = useState(seed?.amount ?? "");
  const [sel, setSel] = useState<string[]>(seed?.selected ?? []);
  const [over, setOver] = useState<Record<string, string>>(seed?.amounts ?? {});
  const [customPrice, setCustomPrice] = useState<string[]>(seed?.customPrice ?? []);
  const [campaignChoice, setCampaignChoice] = useState<string[]>(seed?.campaignChoice ?? []);
  const campaignPrice = useRef(amt);
  const [err, setErr] = useState("");
  const [toast, setToast] = useState("");
  const [sent, setSent] = useState(false);
  const [sentCount, setSentCount] = useState(0);
  const [saving, setSaving] = useState(false);

  const mix = mixFromCounts(plats, counts);
  const postsN = mix.reduce((sum, item) => sum + item.count, 0);
  const mixLine = campaignMixLine(mix);
  const agreedPay = (code: string) => affiliates.find((affiliate) => affiliate.code === code)?.campaignPay ?? "";
  const choiceFor = (code: string) => {
    if (customPrice.includes(code)) return "custom" as const;
    if (campaignChoice.includes(code)) return "campaign" as const;
    if (paymentCents(agreedPay(code)) > 0) return "agreement" as const;
    return "campaign" as const;
  };
  const priceFor = (code: string) => {
    if (seed?.finishedCodes.includes(code) && seed.amounts[code]) return seed.amounts[code];
    const choice = choiceFor(code);
    if (choice === "agreement") return agreedPay(code);
    if (choice === "custom") return over[code] ?? (paymentCents(agreedPay(code)) > 0 ? agreedPay(code) : amt);
    return amt;
  };
  const flow = (): CampaignFlowInput => ({
    mode: "sent",
    previousName: seed?.previousName ?? "",
    name,
    description: desc,
    goals: goal,
    startsOn: start,
    endsOn: end,
    platforms: plats,
    contentTypes: [],
    posts: String(postsN),
    postMix: mix,
    guidelines: guide,
    disclosure: disc,
    linkInstructions: linkI,
    baseMode: "campaign",
    amount: amt,
    performancePay: performance,
    affiliates: sel.map((code) => ({ code, amount: priceFor(code) })),
  });
  const firstBad = [0, 1, 2, 3].find((item) => campaignStepError(item, flow())) ?? -1;
  const badBorder = (empty: boolean) => (err && empty ? "#9B2C1F" : "#CDBDBA");
  const unitCents = (code: string) => paymentCents(priceFor(code));
  const budget = sel.reduce((sum, code) => sum + unitCents(code), 0);
  const baseCents = paymentCents(amt);
  const estimate = baseCents;

  useEffect(() => {
    if (campaignPrice.current === amt) return;
    const previous = campaignPrice.current;
    campaignPrice.current = amt;
    setOver((current) => {
      let changed = false;
      const next = { ...current };
      for (const [code, value] of Object.entries(next)) {
        if (value === previous) {
          delete next[code];
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [amt]);

  function setAffiliatePrice(code: string, value: string) {
    setOver((current) => {
      const next = { ...current };
      if (value === amt) delete next[code];
      else next[code] = value;
      return next;
    });
    setErr("");
  }

  function chooseCampaignPrice(code: string) {
    setCustomPrice((current) => current.filter((item) => item !== code));
    setCampaignChoice((current) => (current.includes(code) ? current : [...current, code]));
    setAffiliatePrice(code, amt);
  }

  function chooseAgreementPrice(code: string) {
    setCustomPrice((current) => current.filter((item) => item !== code));
    setCampaignChoice((current) => current.filter((item) => item !== code));
    setAffiliatePrice(code, agreedPay(code));
  }

  function chooseDifferentPrice(code: string) {
    setCampaignChoice((current) => current.filter((item) => item !== code));
    setCustomPrice((current) => (current.includes(code) ? current : [...current, code]));
    setOver((current) => {
      if (current[code] != null) return current;
      const agreed = agreedPay(code);
      return { ...current, [code]: paymentCents(agreed) > 0 ? agreed : amt };
    });
    setErr("");
  }

  function togglePlatform(platform: AgreementPlatform) {
    if (running) return;
    const on = plats.includes(platform);
    setPlats(on ? plats.filter((item) => item !== platform) : [...plats, platform]);
    setCounts((current) => {
      const next = { ...current };
      if (on) {
        for (const type of AGREEMENT_POST_TYPES[platform]) delete next[countKey(platform, type)];
        return next;
      }
      if (AGREEMENT_POST_TYPES[platform].every((type) => !next[countKey(platform, type)])) next[countKey(platform, AGREEMENT_POST_TYPES[platform][0])] = 1;
      return next;
    });
    setErr("");
  }

  function changeCount(platform: AgreementPlatform, type: string, delta: number) {
    if (running) return;
    const key = countKey(platform, type);
    setCounts((current) => ({ ...current, [key]: Math.min(100, Math.max(0, (current[key] || 0) + delta)) }));
    setErr("");
  }

  function go(next: number) {
    setStep(next);
    setErr("");
    setToast("");
  }

  async function save(mode: "draft" | "sent") {
    setSaving(true);
    const result = await saveCampaignFlowAction({ ...flow(), mode });
    if (!result.ok) {
      setSaving(false);
      setErr(result.error ?? "Campaigns are unavailable right now.");
      setToast("");
      return;
    }
    if (mode === "draft") {
      router.push("/admin/affiliates/campaigns?status=draft&notice=draft");
      return;
    }
    if (sentEdit && seed) {
      router.push(`/admin/affiliates/campaigns?status=${seed.listStatus}&notice=updated`);
      return;
    }
    setSaving(false);
    setSentCount(result.count);
    setToast("");
    setErr("");
    setSent(true);
  }

  function leave() {
    if (!name.trim()) {
      router.push("/admin/affiliates/campaigns");
      return;
    }
    return save(sentEdit ? "sent" : "draft");
  }

  function next() {
    if (sentEdit && step === 4) {
      void save("sent");
      return;
    }
    const steps = step === 4 ? [0, 1, 2, 3] : [step];
    for (const item of steps) {
      const error = campaignStepError(item, flow());
      if (error) {
        setErr(error);
        setToast("");
        if (item !== step) setStep(item);
        return;
      }
    }
    if (step === 4) {
      void save("sent");
      return;
    }
    go(step + 1);
  }

  function startOver() {
    setSent(false);
    setStep(0);
    setSel([]);
    setOver({});
    setName("");
    setDesc("");
    setGoal("");
    setGuide("");
    setErr("");
    setToast("");
  }

  return (
    <div className="flex flex-col gap-5">
      <button type="button" onClick={() => void leave()} disabled={saving} className="inline-flex items-center self-start py-1 text-left text-sm text-ink disabled:opacity-50">
        ← Campaigns
      </button>
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-3xl font-normal">{running ? "Edit running campaign" : sentEdit ? "Edit campaign" : seed ? "Edit draft" : "Create campaign"}</h2>
          <p className="mt-1.5 text-[15px] text-[#4A3A37]">
            {running
              ? "Some fields stay as they were when this campaign started running. The rest can still be saved."
              : "Invite at least one affiliate. Only the people you invite will see it. Payment terms are set before they accept."}
          </p>
        </div>
        {sent ? null : (
          <button
            type="button"
            onClick={() => void save(sentEdit ? "sent" : "draft")}
            disabled={saving}
            className="inline-flex h-[46px] items-center rounded-full border border-[#CDBDBA] bg-white px-5 text-[15px] font-medium text-ink disabled:opacity-50"
          >
            {sentEdit ? "Save" : "Save draft"}
          </button>
        )}
      </div>
      {toast ? <TimedNotice message={toast} onDismiss={() => setToast("")} /> : null}
      {sent ? (
        <section className="flex flex-col items-start gap-5 rounded-3xl bg-white p-7">
          <span className="flex size-[52px] items-center justify-center rounded-full bg-[#DDF0E4] text-[#1D6340]">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12l5 5L20 7" />
            </svg>
          </span>
          <h3 className="text-2xl font-semibold">Sent to {sentCount} {sentCount === 1 ? "affiliate" : "affiliates"}</h3>
          <p className="text-[15px] text-[#4A3A37]">They’ll see it on My campaigns, with the payment terms. You’ll see each affiliate on the campaign page.</p>
          <div className="flex flex-wrap gap-2.5">
            <Link href="/admin/affiliates/campaigns" className="inline-flex h-[46px] items-center rounded-full bg-ink px-5 text-[15px] font-medium text-white">
              View campaign
            </Link>
            <button type="button" onClick={startOver} className="inline-flex h-[46px] items-center rounded-full border border-[#CDBDBA] bg-white px-5 text-[15px] font-medium text-ink">
              Create another
            </button>
          </div>
        </section>
      ) : (
        <div className="flex flex-col gap-5">
          <ol aria-label="Steps" className="grid list-none grid-cols-5 gap-2 p-0">
            {STEPS.map((label, index) => {
              const locked = !seed && index > step && firstBad !== -1 && firstBad < index;
              return (
                <li key={label}>
                  <button
                    type="button"
                    disabled={locked}
                    aria-current={index === step ? "step" : undefined}
                    onClick={() => go(index)}
                    className="flex w-full flex-col gap-2 text-left disabled:cursor-not-allowed"
                  >
                    <span className="h-[5px] rounded-[3px]" style={{ background: index <= step ? "#33130F" : "#E8DEDC" }} />
                    <span className="text-sm sm:text-[15px]" style={{ fontWeight: index === step ? 600 : 400, color: index <= step ? "#2A1714" : "#6B5A57" }}>
                      {label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="flex flex-col items-start gap-5 xl:flex-row">
            <section className="flex min-w-0 flex-1 flex-col gap-5 rounded-3xl bg-white p-5 sm:p-7">
              {step === 0 ? (
                <div className="flex flex-col gap-4">
                  <h3 className="text-[22px] font-semibold">Campaign details</h3>
                  <label htmlFor="cName" className="flex flex-col gap-1.5 text-sm font-semibold">
                    <span>Campaign name <span className="text-[#9B2C1F]">*</span></span>
                    <input id="cName" value={name} onChange={(event) => { setName(event.target.value); setErr(""); }} placeholder="e.g. Holiday TRT push" className={inputClass} style={{ borderColor: badBorder(!name.trim()) }} />
                  </label>
                  <label htmlFor="cDesc" className="flex flex-col gap-1.5 text-sm font-semibold">
                    <span>Description <span className="text-[#9B2C1F]">*</span></span>
                    <textarea id="cDesc" rows={3} value={desc} onChange={(event) => { setDesc(event.target.value); setErr(""); }} placeholder="What the campaign is about, in a few sentences" className="resize-y rounded-xl border bg-white px-3.5 py-2.5 text-[15px] font-normal leading-normal text-ink outline-none" style={{ borderColor: badBorder(!desc.trim()) }} />
                  </label>
                  <label htmlFor="cGoal" className="flex flex-col gap-1.5 text-sm font-semibold">
                    <span>Marketing goal <span className={quiet}>(optional)</span></span>
                    <input id="cGoal" value={goal} onChange={(event) => { setGoal(event.target.value); setErr(""); }} placeholder="e.g. More first-time consult bookings" className={inputClass} style={{ borderColor: "#CDBDBA" }} />
                  </label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label htmlFor="cStart" className="flex flex-col gap-1.5 text-sm font-semibold">
                      <span>Start date <span className="text-[#9B2C1F]">*</span></span>
                      <input id="cStart" type="date" value={start} disabled={running} onChange={(event) => { setStart(event.target.value); setErr(""); }} className={`${inputClass} disabled:bg-[#F7F3F2]`} style={{ borderColor: badBorder(!start.trim()) }} />
                      {running ? <span className={quiet}>{campaignLockReason("active", "startsOn")}</span> : null}
                    </label>
                    <label htmlFor="cEnd" className="flex flex-col gap-1.5 text-sm font-semibold">
                      <span>End date <span className="text-[#9B2C1F]">*</span></span>
                      <input id="cEnd" type="date" value={end} min={running ? seed?.endsOn : undefined} onChange={(event) => { setEnd(event.target.value); setErr(""); }} className={inputClass} style={{ borderColor: badBorder(!end.trim()) }} />
                    </label>
                  </div>
                  <div className="flex flex-col gap-2">
                    <span className="text-sm font-semibold">Platforms <span className="text-[#9B2C1F]">*</span></span>
                    <div role="group" aria-label="Platforms" className="flex flex-wrap gap-2">
                      {AGREEMENT_PLATFORMS.map((platform) => (
                        <Chip key={platform} pressed={plats.includes(platform)} disabled={running} onClick={() => togglePlatform(platform)}>
                          {platform}
                        </Chip>
                      ))}
                    </div>
                    {running ? <span className={quiet}>{campaignLockReason("active", "platforms")}</span> : null}
                  </div>
                </div>
              ) : null}
              {step === 1 ? (
                <div className="flex flex-col gap-4">
                  <h3 className="text-[22px] font-semibold">Content requirements</h3>
                  <div className="flex flex-col gap-2">
                    <span className="text-sm font-semibold">Posts on each platform <span className="text-[#9B2C1F]">*</span></span>
                    <p className={quiet}>Each affiliate posts this many of each type. A platform needs at least one post.</p>
                    {AGREEMENT_PLATFORMS.filter((platform) => plats.includes(platform)).length === 0 ? <p className={quiet}>Choose a platform in Details to set its posts.</p> : null}
                    <div className="grid gap-3 sm:grid-cols-2">
                      {AGREEMENT_PLATFORMS.filter((platform) => plats.includes(platform)).map((platform) => {
                        const subtotal = AGREEMENT_POST_TYPES[platform].reduce((sum, type) => sum + (counts[countKey(platform, type)] || 0), 0);
                        return (
                          <div key={platform} className="flex flex-col gap-1 rounded-2xl border px-4 py-3.5" style={{ borderColor: err && subtotal === 0 ? "#9B2C1F" : "#E8DEDC" }}>
                            <div className="flex items-baseline justify-between pb-1.5">
                              <span className="text-[15px] font-semibold">{platform}</span>
                              <span className={`text-sm font-semibold ${subtotal ? "text-ink" : "text-[#9B2C1F]"}`}>{subtotal === 1 ? "1 post" : `${subtotal} posts`}</span>
                            </div>
                            {AGREEMENT_POST_TYPES[platform].map((type) => {
                              const count = counts[countKey(platform, type)] || 0;
                              return (
                                <div key={type} className="flex items-center gap-2.5 border-t border-[#F0E8E6] py-1.5">
                                  <span className="flex-1 text-[15px]">{type}</span>
                                  <button type="button" aria-label={`One less ${type} on ${platform}`} disabled={running} onClick={() => changeCount(platform, type, -1)} className="inline-flex size-9 items-center justify-center rounded-full border border-[#CDBDBA] bg-white text-lg text-ink disabled:opacity-50" style={{ opacity: count ? 1 : 0.4 }}>−</button>
                                  <span aria-live="polite" className="w-7 text-center text-[17px] font-semibold">{count}</span>
                                  <button type="button" aria-label={`One more ${type} on ${platform}`} disabled={running} onClick={() => changeCount(platform, type, 1)} className="inline-flex size-9 items-center justify-center rounded-full border border-[#CDBDBA] bg-white text-lg text-ink disabled:opacity-50">+</button>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                    {running ? <span className={quiet}>{campaignLockReason("active", "posts")}</span> : null}
                  </div>
                  <label htmlFor="cGuide" className="flex flex-col gap-1.5 text-sm font-semibold">
                    <span>Guidelines and instructions <span className="text-[#9B2C1F]">*</span></span>
                    <textarea id="cGuide" rows={3} value={guide} disabled={running} onChange={(event) => { setGuide(event.target.value); setErr(""); }} placeholder="What to show, key points, anything to avoid" className="resize-y rounded-xl border bg-white px-3.5 py-2.5 text-[15px] font-normal leading-normal text-ink outline-none disabled:bg-[#F7F3F2]" style={{ borderColor: badBorder(!guide.trim()) }} />
                    {running ? <span className={quiet}>{campaignLockReason("active", "guidelines")}</span> : null}
                  </label>
                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-semibold">Caption tag <span className="text-[#9B2C1F]">*</span></span>
                    <p className="flex h-[46px] items-center rounded-xl border border-[#CDBDBA] bg-[#F7F3F2] px-3.5 text-[15px] font-medium text-ink">{REQUIRED_CAMPAIGN_TAG}</p>
                    <span className="text-[13px] font-normal text-[#6B5A57]">Required in the caption so the post can track.</span>
                    {plats.includes("Facebook") ? (
                      <>
                        <p className="flex min-h-[46px] items-center break-all rounded-xl border border-[#CDBDBA] bg-[#F7F3F2] px-3.5 py-2 text-[15px] font-medium text-ink">{FACEBOOK_PAGE_URL}</p>
                        <span className="text-[13px] font-normal text-[#6B5A57]">Required on a Facebook post. Tag the Leader Health page or include this link.</span>
                      </>
                    ) : null}
                  </div>
                  <label htmlFor="cDisc" className="flex flex-col gap-1.5 text-sm font-semibold">
                    <span>FTC disclosure <span className={quiet}>(optional)</span></span>
                    <input id="cDisc" value={disc} disabled={running} onChange={(event) => { setDisc(event.target.value); setErr(""); }} className={`${inputClass} disabled:bg-[#F7F3F2]`} style={{ borderColor: "#CDBDBA" }} />
                    <span className="text-[13px] font-normal text-[#6B5A57]">{running ? campaignLockReason("active", "disclosure") : "Optional in the caption."}</span>
                  </label>
                  <label htmlFor="cLink" className="flex flex-col gap-1.5 text-sm font-semibold">
                    <span>Tracking link instructions <span className={quiet}>(optional)</span></span>
                    <input id="cLink" value={linkI} disabled={running} onChange={(event) => { setLinkI(event.target.value); setErr(""); }} className={`${inputClass} disabled:bg-[#F7F3F2]`} style={{ borderColor: "#CDBDBA" }} />
                    <span className="text-[13px] font-normal text-[#6B5A57]">{running ? campaignLockReason("active", "linkInstructions") : "Optional in the caption."}</span>
                  </label>
                </div>
              ) : null}
              {step === 2 ? (
                <div className="flex flex-col gap-4">
                  <h3 className="text-[22px] font-semibold">Payment</h3>
                  <div className="flex flex-col gap-2">
                    <span className="text-sm font-semibold">Fixed base payment <span className="text-[#9B2C1F]">*</span></span>
                    <p className="inline-flex h-10 w-fit items-center rounded-full bg-ink px-4 text-sm font-medium text-white">Per campaign</p>
                  </div>
                  <label htmlFor="cAmt" className="flex max-w-xs flex-col gap-1.5 text-sm font-semibold">
                    <span>Amount for the whole campaign</span>
                    <span className="flex h-[50px] items-center rounded-xl border bg-white px-3.5" style={{ borderColor: badBorder(paymentCents(amt) === 0) }}>
                      <span aria-hidden="true" className="pr-1.5 text-lg text-[#6B5A57]">$</span>
                      <input id="cAmt" inputMode="decimal" value={amt} onChange={(event) => { setAmt(event.target.value); setErr(""); }} className="min-w-0 flex-1 border-0 bg-transparent text-lg font-normal text-ink outline-none" />
                    </span>
                  </label>
                  <div className="flex flex-col gap-4 rounded-2xl border border-[#E8DEDC] bg-[#FBF9F8] p-4">
                    <div className="flex items-start gap-3.5">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={performance}
                        aria-label="Performance-based payments"
                        disabled={running}
                        onClick={() => { setPerformance((on) => !on); setErr(""); }}
                        className={`relative mt-0.5 h-6 w-10 shrink-0 rounded-full transition-colors duration-200 ease-out motion-reduce:transition-none ${performance ? "bg-ink" : "bg-[#DCCFCC]"}`}
                      >
                        <span className={`absolute top-[3px] left-[3px] size-[18px] rounded-full bg-white shadow-[0_1px_2px_rgba(51,19,15,0.18)] transition-transform duration-200 ease-out motion-reduce:transition-none ${performance ? "translate-x-4" : "translate-x-0"}`} />
                      </button>
                      <span className="flex flex-col gap-1">
                        <span className="text-[15px] font-semibold text-ink">Add performance-based payments</span>
                        <span className="text-sm font-normal text-[#6B5A57]">
                          {performance
                            ? "Included with this campaign, on top of the fixed base. Amounts are calculated after the results are recorded, so they are not in the estimate."
                            : "Off for this campaign. Turn it on to add these amounts on top of the fixed base. The rates are the same for every affiliate."}
                        </span>
                      </span>
                    </div>
                    {running ? <p className={quiet}>{campaignLockReason("active", "performancePay")}</p> : null}
                    <div className="grid gap-3 sm:grid-cols-2">
                      {PERFORMANCE_METRICS.map((metric) => (
                        <div key={metric.key} className="flex flex-col gap-1 rounded-xl bg-white px-3.5 py-3">
                          <span className="text-sm font-semibold">{metric.title}</span>
                          <span className="text-sm text-ink">{rates[metric.key]}</span>
                          <span className="text-[13px] leading-snug text-[#6B5A57]">{metric.detail}</span>
                        </div>
                      ))}
                    </div>
                    <p className="text-[13px] leading-snug text-[#6B5A57]">Lab commission stays on the affiliate account and is not part of this campaign payment.</p>
                  </div>
                  <div className="flex flex-col gap-1 rounded-2xl bg-[#F7F3F2] px-4 py-4">
                    <span className="text-sm text-[#4A3A37]">Estimated payment per affiliate</span>
                    <span className="text-[26px] font-semibold">{money(estimate)}</span>
                    <span className="text-[13px] text-[#6B5A57]">
                      One payment when all posts are verified. An affiliate with a campaign price set on their agreement uses that amount instead.
                      {performance ? " Performance pay is added after results." : ""}
                    </span>
                  </div>
                </div>
              ) : null}
              {step === 3 ? (
                <div className="flex flex-col gap-4">
                  <h3 className="text-[22px] font-semibold">Invite affiliates <span className="text-[#9B2C1F]">*</span></h3>
                  <p className="text-sm text-[#4A3A37]">Invite at least one affiliate. Someone with a campaign price set on their agreement starts on that amount. Choose this campaign’s price, or a different price, only when they should be paid something else.</p>
                  {running ? <p className={quiet}>{campaignLockReason("active", "invites")}</p> : null}
                  {affiliates.length === 0 ? <p className="text-sm text-[#6B5A57]">No affiliate accounts yet.</p> : null}
                  {affiliates.map((affiliate) => {
                    const on = sel.includes(affiliate.code);
                    return (
                      <div key={affiliate.code} className="@container flex flex-col rounded-2xl border-[1.5px] px-3.5 py-3" style={{ borderColor: on ? "#33130F" : "#E8DEDC" }}>
                        <div className="flex flex-col gap-3 @min-[740px]:flex-row @min-[740px]:items-center @min-[740px]:justify-between">
                          <label className={`flex min-h-11 min-w-0 flex-1 items-center gap-3 ${running ? "" : "cursor-pointer"}`}>
                            <input
                              type="checkbox"
                              checked={on}
                              disabled={running}
                              onChange={() => {
                                setSel(on ? sel.filter((code) => code !== affiliate.code) : [...sel, affiliate.code]);
                                setErr("");
                              }}
                              className="size-5 shrink-0 accent-ink"
                            />
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-white">{initials(affiliate.name)}</span>
                            <span className="flex min-w-0 flex-col">
                              <span className="truncate text-base font-semibold leading-5">{affiliate.name}</span>
                              <span className="text-[13px] leading-5 text-[#6B5A57]">
                                {affiliate.email.includes("@") ? (
                                  <>
                                    {affiliate.email.slice(0, affiliate.email.lastIndexOf("@"))}
                                    <wbr />
                                    {affiliate.email.slice(affiliate.email.lastIndexOf("@"))}
                                  </>
                                ) : (
                                  affiliate.email
                                )}
                              </span>
                            </span>
                          </label>
                          {on ? (
                            <div className="flex flex-wrap items-center gap-1.5 pl-20 @min-[740px]:shrink-0 @min-[740px]:flex-nowrap @min-[740px]:pl-0">
                              {paymentCents(affiliate.campaignPay ?? "") > 0 ? (
                                <Chip compact disabled={seed?.finishedCodes.includes(affiliate.code)} pressed={choiceFor(affiliate.code) === "agreement"} onClick={() => chooseAgreementPrice(affiliate.code)}>
                                  {`${money(paymentCents(affiliate.campaignPay ?? ""))} campaign price on agreement`}
                                </Chip>
                              ) : null}
                              <Chip compact disabled={seed?.finishedCodes.includes(affiliate.code)} pressed={choiceFor(affiliate.code) === "campaign"} onClick={() => chooseCampaignPrice(affiliate.code)}>
                                {baseCents > 0 ? `${money(baseCents)} this campaign` : "This campaign"}
                              </Chip>
                              <Chip compact disabled={seed?.finishedCodes.includes(affiliate.code)} pressed={choiceFor(affiliate.code) === "custom"} onClick={() => chooseDifferentPrice(affiliate.code)}>
                                Different price
                              </Chip>
                            </div>
                          ) : null}
                        </div>
                        {on && seed?.finishedCodes.includes(affiliate.code) ? (
                          <p className={`mt-2 ${quiet}`}>Locked. This affiliate already has every required post verified, so the price stays put.</p>
                        ) : null}
                        {on && customPrice.includes(affiliate.code) ? (
                          <div className="mt-3 flex items-center gap-3 border-t border-[#EFE7E5] pt-3 pl-20 @min-[740px]:justify-end @min-[740px]:pl-0">
                            <label htmlFor={`price-${affiliate.code}`} className="text-[13px] text-[#6B5A57]">
                              Campaign price for {affiliate.name}
                            </label>
                            <span className="flex h-9 items-center rounded-full border border-[#CDBDBA] bg-white px-3 focus-within:border-ink">
                              <span aria-hidden="true" className="text-[#6B5A57]">$</span>
                              <input
                                id={`price-${affiliate.code}`}
                                inputMode="decimal"
                                placeholder="0"
                                value={priceFor(affiliate.code)}
                                disabled={seed?.finishedCodes.includes(affiliate.code)}
                                onChange={(event) => setAffiliatePrice(affiliate.code, event.target.value)}
                                className="w-[72px] border-0 bg-transparent pl-1 text-[15px] font-semibold text-ink outline-none"
                              />
                            </span>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
              {step === 4 ? (
                <div className="flex flex-col gap-3.5">
                  <h3 className="text-[22px] font-semibold">{sentEdit ? "Review" : "Review and send"}</h3>
                  {[
                    { title: "Details", lines: [name, `${showDay(start)} – ${showDay(end)} · ${plats.join(", ")}`, ...(goal.trim() ? [`Goal: ${goal.trim()}`] : [])], edit: 0 },
                    { title: "Content", lines: [`${postsN > 0 ? mixLine : "Add posts for each platform"} per affiliate`, `Tag ${REQUIRED_CAMPAIGN_TAG} in the caption`, ...(plats.includes("Facebook") ? [`On Facebook, tag the Leader Health page or add ${FACEBOOK_PAGE_URL}`] : []), ...(disc.trim() ? [`Disclosure: “${disc.trim()}”`] : []), ...(linkI.trim() ? [`Tracking link: ${linkI.trim()}`] : [])], edit: 1 },
                    { title: "Payment", lines: [`${money(baseCents)} per campaign, fixed`, performance ? "Performance-based pay: on. Views, engagements, verified link clicks, and eligible page views." : "Performance-based pay: off"], edit: 2 },
                    {
                      title: "Affiliates",
                      lines: sel.length ? sel.map((code) => {
                        const affiliate = affiliates.find((item) => item.code === code);
                        const unit = money(unitCents(code));
                        const total = choiceFor(code) === "agreement" ? `${unit} campaign price on agreement` : `${unit} this campaign`;
                        return `${affiliate?.name ?? code} · ${total}`;
                      }) : ["Invite at least one affiliate."],
                      edit: 3,
                    },
                  ].map((block) => (
                    <div key={block.title} className="flex items-start gap-3.5 rounded-2xl border border-[#E8DEDC] px-4 py-3.5">
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <span className="text-[13px] font-semibold tracking-[0.06em] text-[#6B5A57] uppercase">{block.title}</span>
                        {block.lines.map((line) => (
                          <span key={line} className="text-[15px]">{line}</span>
                        ))}
                      </div>
                      <button type="button" onClick={() => go(block.edit)} className="h-8 text-sm text-ink underline">
                        Edit
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
              {err ? <p role="alert" className="text-sm text-[#9B2C1F]">{err}</p> : null}
              <div className="flex items-center gap-2.5 border-t border-[#E8DEDC] pt-5">
                {step > 0 ? (
                  <button type="button" onClick={() => go(step - 1)} className="inline-flex h-[46px] items-center rounded-full border border-[#CDBDBA] bg-white px-5 text-[15px] font-medium text-ink">
                    Back
                  </button>
                ) : null}
                <span className="flex-1" />
                <button type="button" onClick={next} disabled={saving} className="inline-flex h-[46px] items-center rounded-full bg-ink px-5 text-[15px] font-medium text-white disabled:opacity-50">
                  {step === 4 ? (sentEdit ? "Save" : "Create & send campaign") : "Continue"}
                </button>
              </div>
            </section>
            <aside className="flex w-full flex-col gap-3 rounded-3xl bg-white p-5 xl:w-80 xl:shrink-0">
              <span className="text-[13px] font-semibold tracking-[0.06em] text-[#6B5A57] uppercase">Summary</span>
              <span className="text-lg font-semibold">{name.trim() || "Untitled campaign"}</span>
              <span className="text-sm text-[#4A3A37]">{showDay(start)} – {showDay(end)}</span>
              <span className="text-sm text-[#4A3A37]">
                {postsN > 0 ? mixLine : "No posts yet"} · {plats.join(", ") || "no platform"}
              </span>
              <div className="flex flex-col gap-1 border-t border-[#F0E8E6] pt-3">
                <span className="text-[13px] text-[#6B5A57]">{sel.length ? `${sel.length} ${sel.length === 1 ? "affiliate" : "affiliates"} invited` : "Invite at least one affiliate"}</span>
                <span className="text-2xl font-semibold">{money(budget)}</span>
                <span className="text-[13px] text-[#6B5A57]">Estimated total, base payments only</span>
              </div>
            </aside>
          </div>
        </div>
      )}
    </div>
  );
}
