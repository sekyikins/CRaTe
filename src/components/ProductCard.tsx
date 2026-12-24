import Link from "next/link";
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
  availabilityStatus: string;
  totalAvailable: number;
  category?: { name: string; slug: string } | null;
  brand?: { name: string } | null;
}

export function ProductCard({ product }: { product: StorefrontProductCardItem }) {
  const discountPct = calculateDiscountPercent(
    product.basePriceCents,
    product.salePriceCents
  );

  return (
    <Link
      href={`/products/${product.slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white transition hover:border-zinc-400 hover:shadow-md"
    >
      <div className="relative aspect-4/3 w-full overflow-hidden bg-stone-100">
        {product.primaryImage ? (
          <img
            src={product.primaryImage}
            alt={product.name}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-stone-400">
            No image
          </div>
        )}

        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          {discountPct && (
            <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-xs font-semibold text-white">
              -{discountPct}%
            </span>
          )}
          {product.availabilityStatus === "OUT_OF_STOCK" && (
            <span className="rounded-full bg-zinc-900/90 px-2.5 py-0.5 text-xs font-semibold text-white">
              Out of stock
            </span>
          )}
          {product.availabilityStatus === "PREORDER" && (
            <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-semibold text-zinc-950">
              Preorder
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between text-xs text-zinc-500">
          <span>{product.category?.name || "Physical Goods"}</span>
          {product.brand && <span>{product.brand.name}</span>}
        </div>
        <h3 className="mt-1 text-base font-semibold text-zinc-900 group-hover:underline">
          {product.name}
        </h3>
        <p className="mt-1 line-clamp-2 text-xs text-zinc-600 flex-1">
          {product.shortDescription}
        </p>

        <div className="mt-4 flex items-baseline justify-between">
          <div className="flex items-baseline gap-2">
            <span className="text-base font-bold text-zinc-900">
              {formatMoney(product.effectivePriceCents, product.currency)}
            </span>
            {discountPct && (
              <span className="text-xs text-zinc-400 line-through">
                {formatMoney(product.basePriceCents, product.currency)}
              </span>
            )}
          </div>
          <span className="text-xs font-medium text-emerald-700">
            {product.availabilityStatus === "IN_STOCK"
              ? `${product.totalAvailable} in stock`
              : product.availabilityStatus === "PREORDER"
              ? "Preorder open"
              : "Unavailable"}
          </span>
        </div>
      </div>
    </Link>
  );
}
