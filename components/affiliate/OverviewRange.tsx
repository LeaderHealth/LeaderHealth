"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { AppliedRange } from "@/lib/affiliate/stats-board";
import { DateRangeBar } from "./DateRangeBar";

export function OverviewRange({
  range,
  from,
  to,
  label,
}: {
  range: AppliedRange;
  from: string;
  to: string;
  label: string;
}) {
  const router = useRouter();
  const [start, setStart] = useState(from);
  const [end, setEnd] = useState(to);
  const [syncedFrom, setSyncedFrom] = useState(from);
  const [syncedTo, setSyncedTo] = useState(to);
  if (syncedFrom !== from || syncedTo !== to) {
    setSyncedFrom(from);
    setSyncedTo(to);
    setStart(from);
    setEnd(to);
  }

  function apply() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || start > end) return;
    const params = new URLSearchParams({ range: "custom", from: start, to: end });
    router.push(`/affiliates/overview?${params.toString()}`);
  }

  return (
    <DateRangeBar
      range={range}
      label={label}
      links={{
        this: "/affiliates/overview",
        last: "/affiliates/overview?range=last",
        "90": "/affiliates/overview?range=90",
        custom: `/affiliates/overview?range=custom&from=${from}&to=${to}`,
      }}
      custom={range === "custom" ? { from: start, to: end, onFrom: setStart, onTo: setEnd, onApply: apply } : null}
    />
  );
}
