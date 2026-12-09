import Link from "next/link";
import { NavIcon, type NavIconName } from "./NavIcon";

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

const ANSWERS: { href: string; icon: NavIconName; title: string; body: string }[] = [
  { href: "/affiliates/payouts", icon: "payouts", title: "Payouts", body: "See what you’ve earned, what’s approved, and what’s been paid." },
  { href: "/affiliates/posts", icon: "content", title: "My posts", body: "Check each post’s review status and any changes requested." },
  { href: "/affiliates/contracts", icon: "content", title: "My agreement", body: "Read your rates, posting schedule, and terms." },
  { href: "/affiliates/marketing", icon: "marketing", title: "Tracking link and promo code", body: "Copy your link and code to share with your audience." },
  { href: "/affiliates/stats", icon: "stats", title: "Stats", body: "See clicks, orders, and how your posts are doing." },
  { href: "/affiliates/connect", icon: "settings", title: "Settings", body: "Connect your social accounts so posts can be tracked." },
];

export function SupportGuide({ mail, intro, embedded = false }: { mail: boolean; intro?: string; embedded?: boolean }) {
  const steps = [
    { title: "Send a ticket", body: "Pick a topic and share the details. Add screenshots or videos if they help." },
    { title: "Get a reply", body: mail ? "Leader Health answers on this page and emails you when there’s a reply." : "Leader Health answers on this page. Check back here for replies." },
    { title: "Mark it solved", body: "Close the ticket when you’re set. Send a message any time to reopen it." },
  ];
  return (
    <section aria-labelledby="support-guide-title" className={embedded ? "flex flex-col gap-6 border-t border-ink/10 p-5 sm:p-7" : "flex flex-col gap-6 rounded-[28px] bg-white p-5 sm:p-7"}>
      {intro ? <p className="text-sm text-brown">{intro}</p> : null}
      <div className="flex flex-col gap-4">
        <h3 id="support-guide-title" className="text-lg font-medium">
          How support works
        </h3>
        <ol className="grid gap-3 sm:grid-cols-3">
          {steps.map((step, index) => (
            <li key={step.title} className="flex gap-3 rounded-[20px] bg-background p-4">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-xs font-semibold text-white tabular-nums" aria-hidden>
                {index + 1}
              </span>
              <span className="flex flex-col gap-1">
                <span className="text-[15px] font-medium text-ink">{step.title}</span>
                <span className="text-[13px] leading-relaxed text-brown">{step.body}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h3 className="text-lg font-medium">Quick answers</h3>
          <p className="text-sm text-brown">Many questions are answered on these pages.</p>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2 2xl:grid-cols-3">
          {ANSWERS.map((answer) => (
            <li key={answer.href}>
              <Link
                href={answer.href}
                className={`group flex h-full items-start gap-3 rounded-[20px] border border-ink/10 p-4 transition-colors duration-200 hover:border-ink/20 hover:bg-background/60 ${focusRing}`}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-background text-accent">
                  <NavIcon name={answer.icon} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-[15px] font-medium text-ink">{answer.title}</span>
                  <span className="text-[13px] leading-relaxed text-brown">{answer.body}</span>
                </span>
                <span className="mt-2 text-brown transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden>
                  →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
