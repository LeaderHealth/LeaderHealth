"use client";

import { useState } from "react";

export function ScoutedCreatorAvatar({
  name,
  src,
  size = 56,
  tone = "light",
}: {
  name: string;
  src: string;
  size?: number;
  tone?: "light" | "dark";
}) {
  const [failed, setFailed] = useState(false);
  const letter = name.replace(/^@/, "").slice(0, 1).toUpperCase() || "?";
  const dark = tone === "dark";
  const frame = dark
    ? "border-[3px] border-[#F6B8B3] bg-[#5A2A24] text-[#F3CFCB]"
    : "bg-[#F7F1EF] text-ink";
  if (!src || failed) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-full font-medium ${frame}`}
        style={{ width: size, height: size, fontSize: size >= 80 ? 12 : 18 }}
        aria-hidden="true"
      >
        {dark ? "Photo" : letter}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      className={`shrink-0 rounded-full object-cover ${dark ? "border-[3px] border-[#F6B8B3]" : ""}`}
      style={{ width: size, height: size }}
      onError={() => setFailed(true)}
    />
  );
}
