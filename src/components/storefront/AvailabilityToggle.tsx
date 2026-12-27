"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { SPRING_SNAPPY } from "@/lib/motion";
import { cn } from "@/lib/utils";

export type AvailabilityFilterValue = "all" | "in-stock" | "preorder";

export function AvailabilityToggle({
  value,
  onChange,
  syncUrl = true,
  basePath = "/shop",
}: {
  value: AvailabilityFilterValue;
  onChange?: (next: AvailabilityFilterValue) => void;
  syncUrl?: boolean;
  basePath?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const options: Array<{ key: AvailabilityFilterValue; label: string; dot?: string }> = [
    { key: "all", label: "All" },
    { key: "in-stock", label: "In Stock", dot: "bg-stock" },
    { key: "preorder", label: "Pre-Order", dot: "bg-preorder" },
  ];

  const handleSelect = (key: AvailabilityFilterValue) => {
    if (onChange) onChange(key);
    if (syncUrl) {
      const next = new URLSearchParams(searchParams?.toString() || "");
      if (key === "all") {
        next.delete("availability");
      } else {
        next.set("availability", key);
      }
      const qs = next.toString();
      router.push(qs ? `${basePath}?${qs}` : basePath, { scroll: false });
    }
  };

  return (
    <div
      role="tablist"
      aria-label="Filter by availability"
      className="inline-flex w-full sm:w-auto items-center border border-border bg-surface p-1"
    >
      {options.map((opt) => {
        const active = value === opt.key;
        return (
          <button
            key={opt.key}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => handleSelect(opt.key)}
            className={cn(
              "relative flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 h-9 px-4 text-xs font-semibold uppercase tracking-widest transition-colors cursor-pointer whitespace-nowrap",
              active ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {active && (
              <motion.span
                layoutId="availability-active-pill"
                transition={SPRING_SNAPPY}
                className="absolute inset-0 bg-foreground"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {opt.dot && (
                <span
                  className={cn("size-1.5 rounded-full", active ? "bg-white" : opt.dot)}
                />
              )}
              {opt.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
