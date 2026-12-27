"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight } from "lucide-react";

export function HomeTrackingBar() {
  const router = useRouter();
  const [ref, setRef] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = ref.trim();
    if (!cleaned) return;
    router.push(`/track?ref=${encodeURIComponent(cleaned)}`);
  };

  return (
    <form onSubmit={handleSubmit} className="mt-6 flex w-full max-w-md border border-ink bg-white">
      <input
        type="text"
        value={ref}
        onChange={(e) => setRef(e.target.value)}
        placeholder="Order or Request ID (e.g. CRT-... / IMP-...)"
        className="flex-1 bg-transparent px-4 py-3 text-sm text-ink placeholder:text-[#6B6B66] focus:outline-none"
      />
      <button
        type="submit"
        className="inline-flex items-center gap-1.5 bg-ink px-5 py-3 text-xs font-semibold uppercase tracking-widest text-white hover:bg-ink/90"
      >
        Track <ArrowRight className="h-3.5 w-3.5" />
      </button>
    </form>
  );
}
