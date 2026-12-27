"use client";

import Link from "next/link";
import { useState } from "react";
import { calculateDiscountPercent, formatMoney } from "@/lib/money";

export interface StorefrontProductCardItem {
  id: string;
  name: string;
  slug: string;
  shortDescription: string;
  basePriceCents: number;
  salePriceCents: number | null;
  effectivePriceCents: number;
  currency: string;
  primaryImage: string | null;
  secondaryImage?: string | null;
  availabilityStatus: string;
  totalAvailable: number;
  productType?: string;
  category?: { name: string; slug: string } | null;
  brand?: { name: string } | null;
  variants?: Array<{
    id: string;
    title: string;
    availableQty?: number;
    imageUrl?: string | null;
  }>;
}

export function ProductCard({ product }: { product: StorefrontProductCardItem }) {
  const [hovered, setHovered] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [addedLabel, setAddedLabel] = useState<string | null>(null);

  const discountPct = calculateDiscountPercent(
    product.basePriceCents,
    product.salePriceCents
  );

  const activeImage =
    hovered && product.secondaryImage
      ? product.secondaryImage
      : product.primaryImage;

  const isInStock = product.availabilityStatus === "IN_STOCK";
  const isPreorder = product.availabilityStatus === "PREORDER";
  const quickVariants = (product.variants || []).slice(0, 4);

  const handleQuickAdd = async (
    e: React.MouseEvent,
    variantId: string | null,
    label: string
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setBusyId(variantId || "simple");
    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          variantId,
          quantity: 1,
        }),
      });
      if (res.ok) {
        setAddedLabel(label);
        window.dispatchEvent(new Event("crate-cart-updated"));
        window.dispatchEvent(new Event("crate-open-cart"));
        setTimeout(() => setAddedLabel(null), 1800);
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="group flex flex-col"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="relative aspect-3/4 w-full overflow-hidden bg-[#EFEFEC]">
        <Link href={`/products/${product.slug}`} className="block h-full w-full">
          {activeImage ? (
            <img
              src={activeImage}
              alt={product.name}
              className="h-full w-full object-cover transition duration-700 ease-out group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs uppercase tracking-widest text-[#6B6B66]">
              No Image
            </div>
          )}
        </Link>

        {/* Crisp top-left availability badge */}
        <div className="pointer-events-none absolute top-3 left-3 flex flex-col items-start gap-1.5">
          {isInStock ? (
            <span className="inline-flex items-center gap-1.5 bg-white/95 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-ink">
              <span className="h-1.5 w-1.5 rounded-full bg-stock" />
              In Stock
            </span>
          ) : isPreorder ? (
            <span className="inline-flex items-center gap-1.5 bg-white/95 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-preorder border border-preorder/30">
              Pre-Order
            </span>
          ) : (
            <span className="inline-flex items-center bg-ink/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-white">
              Sold Out
            </span>
          )}

          {discountPct && (
            <span className="bg-ink px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white tabular-nums">
              -{discountPct}%
            </span>
          )}
        </div>

        {/* Desktop hover quick-add strip */}
        {isInStock && (
          <div className="hidden lg:block absolute inset-x-0 bottom-0 translate-y-full bg-white/95 backdrop-blur-sm border-t border-hairline transition-transform duration-300 ease-out group-hover:translate-y-0 group-focus-within:translate-y-0">
            {quickVariants.length > 0 ? (
              <div className="flex flex-wrap items-center justify-center gap-1 p-2">
                {quickVariants.map((v) => {
                  const soldOut =
                    typeof v.availableQty === "number" && v.availableQty <= 0;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      disabled={soldOut || busyId === v.id}
                      onClick={(e) => handleQuickAdd(e, v.id, v.title)}
                      className={`px-2 py-1 text-[10px] font-medium uppercase tracking-wider transition ${
                        soldOut
                          ? "text-[#6B6B66]/50 line-through cursor-not-allowed"
                          : "text-ink hover:bg-ink hover:text-white"
                      }`}
                    >
                      {v.title.split("/")[0].trim()}
                    </button>
                  );
                })}
              </div>
            ) : (
              <button
                type="button"
                disabled={busyId === "simple"}
                onClick={(e) => handleQuickAdd(e, null, "Added")}
                className="w-full py-2.5 text-[11px] font-semibold uppercase tracking-widest text-ink hover:bg-ink hover:text-white transition"
              >
                {addedLabel ? "Added to Bag" : busyId === "simple" ? "Adding..." : "+ Quick Add"}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Minimal editorial metadata below image */}
      <div className="mt-3 flex flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <Link
            href={`/products/${product.slug}`}
            className="text-sm font-medium text-ink hover:underline leading-snug"
          >
            {product.name}
          </Link>
          <div className="flex flex-col items-end shrink-0 tabular-nums">
            <span className="text-sm font-medium text-ink">
              {formatMoney(product.effectivePriceCents, product.currency)}
            </span>
            {discountPct && (
              <span className="text-[11px] text-[#6B6B66] line-through">
                {formatMoney(product.basePriceCents, product.currency)}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#6B6B66]">
          <span>{product.category?.name || product.brand?.name || "CRaTe"}</span>
          {isInStock && (
            <span className="tabular-nums text-stock">
              {product.totalAvailable} ready
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
