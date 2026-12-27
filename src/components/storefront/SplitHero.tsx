"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight } from "lucide-react";

interface SplitHeroPanel {
  title: string;
  subtitle: string;
  href: string;
  imageUrl: string;
  cta: string;
}

export function SplitHero({
  left,
  right,
}: {
  left: SplitHeroPanel;
  right: SplitHeroPanel;
}) {
  const [active, setActive] = useState<"left" | "right" | null>(null);

  return (
    <section className="relative w-full overflow-hidden bg-ink">
      <div className="flex flex-col md:flex-row md:h-[78vh] md:min-h-130 md:max-h-205">
        {/* Left Panel */}
        <Link
          href={left.href}
          onMouseEnter={() => setActive("left")}
          onMouseLeave={() => setActive(null)}
          className={`group relative flex h-[48vh] min-h-85 md:h-full items-end overflow-hidden transition-[flex-grow] duration-700 ease-out ${
            active === "left"
              ? "md:flex-[1.35]"
              : active === "right"
              ? "md:flex-[0.65]"
              : "md:flex-1"
          }`}
        >
          <img
            src={left.imageUrl}
            alt={left.title}
            className="absolute inset-0 h-full w-full object-cover transition duration-1000 ease-out group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-linear-to-t from-black/70 via-black/20 to-transparent" />
          <div className="relative z-10 w-full p-6 sm:p-10 lg:p-14 text-white">
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-white/80">
              {left.subtitle}
            </p>
            <h1 className="mt-2 font-display text-3xl sm:text-5xl font-bold tracking-tight uppercase">
              {left.title}
            </h1>
            <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest border-b border-white pb-1">
              {left.cta}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </Link>

        {/* Hairline divider */}
        <div className="h-px w-full md:h-full md:w-px bg-white/20 shrink-0" />

        {/* Right Panel */}
        <Link
          href={right.href}
          onMouseEnter={() => setActive("right")}
          onMouseLeave={() => setActive(null)}
          className={`group relative flex h-[48vh] min-h-85 md:h-full items-end overflow-hidden transition-[flex-grow] duration-700 ease-out ${
            active === "right"
              ? "md:flex-[1.35]"
              : active === "left"
              ? "md:flex-[0.65]"
              : "md:flex-1"
          }`}
        >
          <img
            src={right.imageUrl}
            alt={right.title}
            className="absolute inset-0 h-full w-full object-cover transition duration-1000 ease-out group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-linear-to-t from-black/70 via-black/20 to-transparent" />
          <div className="relative z-10 w-full p-6 sm:p-10 lg:p-14 text-white">
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-white/80">
              {right.subtitle}
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-5xl font-bold tracking-tight uppercase">
              {right.title}
            </h2>
            <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest border-b border-white pb-1">
              {right.cta}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </Link>
      </div>

      {/* Center floating pill toggle linking directly to filtered views */}
      <div className="hidden md:flex pointer-events-none absolute inset-x-0 bottom-8 justify-center z-20">
        <div className="pointer-events-auto inline-flex items-center bg-white/95 backdrop-blur p-1 shadow-xl border border-hairline">
          <Link
            href="/shop?availability=in-stock"
            className="inline-flex items-center gap-1.5 bg-ink px-5 py-2 text-[11px] font-semibold uppercase tracking-widest text-white hover:bg-ink/90 transition"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#4ADE80]" />
            In Stock Now
          </Link>
          <Link
            href="/import"
            className="inline-flex items-center gap-1.5 px-5 py-2 text-[11px] font-semibold uppercase tracking-widest text-ink hover:bg-cream transition"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-preorder" />
            Pre-Order Drop
          </Link>
        </div>
      </div>
    </section>
  );
}
