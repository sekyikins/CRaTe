import Link from "next/link";
import { formatMoney } from "@/lib/money";
import { BatchCountdown } from "./BatchCountdown";

interface AnnouncementBarProps {
  activeBatch: {
    batchNumber: string;
    name: string;
    closingDateIso: string | null;
    confirmedCount?: number;
  } | null;
  freeDeliveryThresholdCents: number | null;
  currency: string;
}

export function AnnouncementBar({
  activeBatch,
  freeDeliveryThresholdCents,
  currency,
}: AnnouncementBarProps) {
  return (
    <div className="bg-ink text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 py-2 text-center sm:px-6 lg:px-8">
        {activeBatch ? (
          <Link href="/import" className="hover:opacity-90 transition">
            <BatchCountdown
              batchNumber={activeBatch.batchNumber}
              batchName={activeBatch.name}
              closingDateIso={activeBatch.closingDateIso}
              confirmedCount={activeBatch.confirmedCount}
            />
          </Link>
        ) : (
          <span className="text-[11px] uppercase tracking-widest text-white/90">
            Ready stock ships from Ghana · Consolidated imports open on request
          </span>
        )}

        {freeDeliveryThresholdCents !== null && freeDeliveryThresholdCents > 0 && (
          <span className="text-[11px] uppercase tracking-widest text-white/75 tabular-nums">
            · Free standard delivery over {formatMoney(freeDeliveryThresholdCents, currency)}
          </span>
        )}
      </div>
    </div>
  );
}
