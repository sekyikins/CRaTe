import { Check } from "lucide-react";
import { formatBusinessDate } from "@/lib/ghana";

export interface TimelineStep {
  key: string;
  label: string;
  timestamp?: string | null;
  description?: string | null;
  state: "completed" | "current" | "pending";
}

export function BatchTimeline({ steps }: { steps: TimelineStep[] }) {
  return (
    <ol className="relative border-l border-hairline ml-2.5 space-y-6 py-1">
      {steps.map((step) => (
        <li key={step.key} className="pl-6 relative">
          <span
            className={`absolute -left-2.25 top-0.5 flex h-4 w-4 items-center justify-center rounded-full border ${
              step.state === "completed"
                ? "border-stock bg-stock text-white"
                : step.state === "current"
                ? "border-preorder bg-preorder"
                : "border-hairline bg-white"
            }`}
          >
            {step.state === "completed" && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
          </span>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4
              className={`text-xs font-semibold uppercase tracking-widest ${
                step.state === "pending" ? "text-[#6B6B66]" : "text-ink"
              }`}
            >
              {step.label}
            </h4>
            {step.timestamp && (
              <span className="tabular-nums text-[11px] text-[#6B6B66]">
                {formatBusinessDate(step.timestamp, true)}
              </span>
            )}
          </div>
          {step.description && (
            <p className="mt-1 text-xs leading-relaxed text-[#6B6B66]">
              {step.description}
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}
