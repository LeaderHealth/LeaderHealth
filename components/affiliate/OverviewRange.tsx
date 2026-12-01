"use client";

import { useState } from "react";
import { DateRangeBar } from "./DateRangeBar";

type TileRange = "this" | "last";

export function OverviewTileRange({
  range,
  label,
  detail,
  links,
}: {
  range: TileRange;
  label: string;
  detail: string;
  links: Record<TileRange, string>;
}) {
  const [shown, setShown] = useState(range);
  const [synced, setSynced] = useState(range);
  if (synced !== range) {
    setSynced(range);
    setShown(range);
  }
  return (
    <DateRangeBar
      range={shown}
      label={label}
      labelDetail={detail}
      links={links}
      onPick={(next) => {
        if (next === "this" || next === "last") setShown(next);
      }}
      compact
    />
  );
}
