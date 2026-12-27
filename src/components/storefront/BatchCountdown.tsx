"use client";

import { useEffect, useState } from "react";

interface BatchCountdownProps {
  batchNumber: string;
  batchName: string;
  closingDateIso: string | null;
  confirmedCount?: number;
}

function formatRemaining(targetMs: number): { label: string; closed: boolean } {
  const diff = targetMs - Date.now();
  if (diff <= 0) return { label: "Closed", closed: true };
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  if (days > 0) return { label: `${days}d ${hours}h`, closed: false };
  if (hours > 0) return { label: `${hours}h ${mins}m`, closed: false };
  return { label: `${mins}m`, closed: false };
}

export function BatchCountdown({
  batchNumber,
  batchName,
  closingDateIso,
  confirmedCount,
}: BatchCountdownProps) {
  const [remaining, setRemaining] = useState<{ label: string; closed: boolean } | null>(
    null
  );

  useEffect(() => {
    if (!closingDateIso) return;
    const targetMs = new Date(closingDateIso).getTime();
    if (Number.isNaN(targetMs)) return;

    const update = () => setRemaining(formatRemaining(targetMs));
    update();
    const id = setInterval(update, 60_000);
    return () => clearInterval(id);
  }, [closingDateIso]);

  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-widest">
      <span className="font-semibold text-white">{batchNumber}</span>
      <span className="text-white/70">· {batchName}</span>
      {closingDateIso && remaining && (
        <span className="tabular-nums font-medium text-amber-300">
          {remaining.closed ? "· Closed" : `· Closes in ${remaining.label}`}
        </span>
      )}
      {typeof confirmedCount === "number" && confirmedCount > 0 && (
        <span className="tabular-nums text-white/70">
          · {confirmedCount} request{confirmedCount === 1 ? "" : "s"}
        </span>
      )}
    </span>
  );
}
