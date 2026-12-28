"use client";

import { useState } from "react";

function PlayMark() {
  return (
    <span className="flex size-8 items-center justify-center rounded-full bg-white/90">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="#33130F" aria-hidden="true">
        <path d="M8 5.5v13l11-6.5z" />
      </svg>
    </span>
  );
}

export function ScoutedVideoThumb({ src, href }: { src: string; href: string }) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src) && !failed;
  return (
    <a href={href} target="_blank" rel="noreferrer" className="relative block h-[112px] w-[63px] shrink-0 overflow-hidden rounded-[12px] bg-[#2A1714] sm:h-[144px] sm:w-[81px]">
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" width={81} height={144} className="h-full w-full object-cover" onError={() => setFailed(true)} />
      ) : null}
      <span className="absolute inset-0 flex items-center justify-center">
        <PlayMark />
      </span>
    </a>
  );
}
