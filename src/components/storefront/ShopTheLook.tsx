"use client";

import Link from "next/link";
import { useState } from "react";
import { X, ShoppingBag } from "lucide-react";
import { formatMoney } from "@/lib/money";

export interface LookbookItem {
  id: string;
  name: string;
  slug: string;
  effectivePriceCents: number;
  currency: string;
  primaryImage: string | null;
  totalAvailable: number;
  defaultVariantId: string | null;
  productType: string;
  topPct: number;
  leftPct: number;
}

export function ShopTheLook({
  heroImage,
  items,
}: {
  heroImage: string;
  items: LookbookItem[];
}) {
  const [selectedId, setSelectedId] = useState<string | null>(items[0]?.id ?? null);
  const [busyId, setBusyId] = useState<string | null>(null);

  if (items.length === 0) return null;

  const activeItem = items.find((i) => i.id === selectedId) || items[0];

  const handleQuickAdd = async (item: LookbookItem) => {
    setBusyId(item.id);
    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: item.id,
          variantId: item.defaultVariantId,
          quantity: 1,
        }),
      });
      if (res.ok) {
        window.dispatchEvent(new Event("crate-cart-updated"));
        window.dispatchEvent(new Event("crate-open-cart"));
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6B6B66]">
            Editorial Lookbook
          </p>
          <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink uppercase">
            Complete the Edit
          </h2>
        </div>
        <p className="text-xs text-[#6B6B66]">
          Tap any marker on the image to inspect or add directly to your bag.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <div className="relative lg:col-span-8 aspect-4/3 lg:aspect-16/10 overflow-hidden bg-[#EFEFEC]">
          <img
            src={heroImage}
            alt="Curated CRaTe editorial showcase"
            className="h-full w-full object-cover"
          />

          {items.map((item) => {
            const isSelected = item.id === activeItem.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                style={{ top: `${item.topPct}%`, left: `${item.leftPct}%` }}
                aria-label={`Inspect ${item.name}`}
                className="group absolute -translate-x-1/2 -translate-y-1/2 focus:outline-none"
              >
                <span className="hotspot-pulse absolute inset-0 rounded-full bg-white" />
                <span
                  className={`relative flex h-7 w-7 items-center justify-center rounded-full border-2 text-[10px] font-bold transition ${
                    isSelected
                      ? "border-ink bg-ink text-white scale-110"
                      : "border-white bg-white/95 text-ink hover:scale-110"
                  }`}
                >
                  +
                </span>
              </button>
            );
          })}
        </div>

        {/* Active Hotspot Preview Panel */}
        <div className="lg:col-span-4 flex flex-col border border-hairline bg-white p-6">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-widest text-[#6B6B66]">
            <span>Featured Piece</span>
            <button
              type="button"
              onClick={() => setSelectedId(items[0].id)}
              aria-label="Reset selection"
              className="lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 aspect-4/3 w-full overflow-hidden bg-cream">
            {activeItem.primaryImage && (
              <img
                src={activeItem.primaryImage}
                alt={activeItem.name}
                className="h-full w-full object-cover"
              />
            )}
          </div>

          <div className="mt-5 flex-1">
            <h3 className="font-display text-lg font-semibold text-ink">
              {activeItem.name}
            </h3>
            <p className="mt-1 tabular-nums text-base font-medium text-ink">
              {formatMoney(activeItem.effectivePriceCents, activeItem.currency)}
            </p>
            <p className="mt-2 text-xs text-[#6B6B66]">
              {activeItem.totalAvailable > 0
                ? `${activeItem.totalAvailable} unit(s) currently in stock`
                : "Currently out of stock"}
            </p>
          </div>

          <div className="mt-6 flex flex-col gap-2">
            {activeItem.totalAvailable > 0 && (
              <button
                type="button"
                disabled={busyId === activeItem.id}
                onClick={() => handleQuickAdd(activeItem)}
                className="inline-flex w-full items-center justify-center gap-2 bg-ink px-5 py-3 text-xs font-semibold uppercase tracking-widest text-white hover:bg-ink/90 disabled:opacity-50"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                {busyId === activeItem.id ? "Adding..." : "Add to Bag"}
              </button>
            )}
            <Link
              href={`/products/${activeItem.slug}`}
              className="w-full border border-ink px-5 py-3 text-center text-xs font-semibold uppercase tracking-widest text-ink hover:bg-cream"
            >
              View Details
            </Link>
          </div>

          {/* Selector pills */}
          <div className="mt-5 flex flex-wrap gap-1.5 border-t border-hairline pt-4">
            {items.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className={`px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider border transition ${
                  item.id === activeItem.id
                    ? "border-ink bg-ink text-white"
                    : "border-hairline text-[#6B6B66] hover:text-ink"
                }`}
              >
                0{idx + 1}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
