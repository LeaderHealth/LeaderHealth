import Link from "next/link";

export function BackToSite({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/"
      className={`group inline-flex w-fit items-center gap-2 rounded-full border border-[#33130F]/15 bg-white/70 py-1.5 pr-4 pl-1.5 text-[13px] font-medium text-[#33130F] shadow-[0_1px_2px_rgba(51,19,15,0.06)] backdrop-blur-sm transition-colors duration-200 hover:border-[#33130F]/30 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#33130F] motion-reduce:transition-none ${className}`}
    >
      <span
        aria-hidden
        className="grid size-6 place-items-center rounded-full bg-[#33130F] text-white transition-transform duration-200 ease-out group-hover:-translate-x-0.5 motion-reduce:transition-none"
      >
        <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9.5 3.5 5 8l4.5 4.5" />
        </svg>
      </span>
      Back to Leader Health
    </Link>
  );
}
