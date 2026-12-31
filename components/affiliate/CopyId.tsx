"use client";

import { useState } from "react";

export function CopyId({ value, label, className }: { value: string; label: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(value).then(() => setCopied(true));
      }}
      className={className ?? "inline-flex h-11 items-center rounded-full border border-[#CDBDBA] bg-white px-[22px] text-sm font-medium text-ink"}
    >
      {copied ? "Copied" : label}
    </button>
  );
}
