"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, ShoppingBag, AlertCircle, Clock, Maximize2, X } from "lucide-react";
import { calculateDiscountPercent, formatMoney } from "@/lib/money";

interface VariantOption {
  id: string;
  sku: string;
  title: string;
  basePriceCents: number;
  salePriceCents: number | null;
  effectivePriceCents: number;
  availableQty: number;
  imageUrl: string | null;
}

interface ProductDetailProps {
  product: {
    id: string;
    name: string;
    sku: string;
    shortDescription: string;
    fullDescription: string;
    productType: string;
    basePriceCents: number;
    salePriceCents: number | null;
    effectivePriceCents: number;
    currency: string;
    preorderEnabled: boolean;
    totalAvailable: number;
    specifications: Record<string, string>;
    category?: { name: string; slug: string } | null;
    brand?: { name: string } | null;
    images: Array<{ id: string; url: string; altText: string | null }>;
    variants: VariantOption[];
  };
  preordersGloballyEnabled: boolean;
}

export function ProductDetailClient({
  product,
  preordersGloballyEnabled,
}: ProductDetailProps) {
  const [selectedImage, setSelectedImage] = useState(
    product.images[0]?.url || ""
  );
  const [zoomOpen, setZoomOpen] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(
    product.productType === "VARIANT" ? product.variants[0]?.id ?? null : null
  );
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeVariant =
    product.productType === "VARIANT"
      ? product.variants.find((v) => v.id === selectedVariantId) ?? null
      : null;

  const displayBase = activeVariant
    ? activeVariant.basePriceCents
    : product.basePriceCents;
  const displaySale = activeVariant
    ? activeVariant.salePriceCents
    : product.salePriceCents;
  const displayPrice = activeVariant
    ? activeVariant.effectivePriceCents
    : product.effectivePriceCents;
  const discountPct = calculateDiscountPercent(displayBase, displaySale);

  const availableQty = activeVariant
    ? activeVariant.availableQty
    : product.totalAvailable;
  const canPreorder =
    availableQty <= 0 && product.preorderEnabled && preordersGloballyEnabled;
  const isPurchasable = availableQty > 0 || canPreorder;
  const maxQty = availableQty > 0 ? Math.min(availableQty, 20) : 10;

  const handleAddToCart = async () => {
    if (!isPurchasable) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          variantId: activeVariant?.id ?? null,
          quantity,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not add item to bag.");
      } else {
        window.dispatchEvent(new Event("crate-cart-updated"));
        window.dispatchEvent(new Event("crate-open-cart"));
      }
    } catch {
      setError("Network error while adding to bag.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="pb-24 lg:pb-0">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-14">
        {/* Editorial Gallery */}
        <div className="lg:col-span-7 space-y-3">
          <div className="group relative aspect-3/4 sm:aspect-4/5 w-full overflow-hidden bg-[#EFEFEC]">
            {selectedImage ? (
              <>
                <img
                  src={selectedImage}
                  alt={product.name}
                  onClick={() => setZoomOpen(true)}
                  className="h-full w-full object-cover cursor-zoom-in transition duration-700 group-hover:scale-[1.02]"
                />
                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  aria-label="Zoom image"
                  className="absolute right-4 bottom-4 inline-flex h-9 w-9 items-center justify-center bg-white/90 text-ink hover:bg-white transition"
                >
                  <Maximize2 className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </>
            ) : (
              <div className="flex h-full items-center justify-center text-xs uppercase tracking-widest text-[#6B6B66]">
                No Image Available
              </div>
            )}
          </div>

          {product.images.length > 1 && (
            <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
              {product.images.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSelectedImage(img.url)}
                  className={`h-24 w-20 shrink-0 overflow-hidden border transition ${
                    selectedImage === img.url
                      ? "border-ink opacity-100"
                      : "border-transparent opacity-60 hover:opacity-100"
                  }`}
                >
                  <img
                    src={img.url}
                    alt={img.altText || product.name}
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Details & Purchasing Column */}
        <div className="lg:col-span-5 flex flex-col lg:sticky lg:top-24 lg:self-start">
          <div className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#6B6B66]">
            {product.brand?.name ? `${product.brand.name} · ` : ""}
            {product.category?.name || "CRaTe"}
          </div>

          <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-ink">
            {product.name}
          </h1>

          <div className="mt-4 flex items-baseline gap-3 tabular-nums">
            <span className="text-2xl font-semibold text-ink">
              {formatMoney(displayPrice, product.currency)}
            </span>
            {discountPct && (
              <>
                <span className="text-base text-[#6B6B66] line-through">
                  {formatMoney(displayBase, product.currency)}
                </span>
                <span className="bg-ink px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-white">
                  -{discountPct}%
                </span>
              </>
            )}
          </div>

          {/* Crisp Availability Status */}
          <div className="mt-4">
            {availableQty > 0 ? (
              <span className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-stock">
                <Check className="h-3.5 w-3.5" />
                In Stock · {availableQty} unit{availableQty === 1 ? "" : "s"} available
              </span>
            ) : canPreorder ? (
              <span className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-preorder">
                <Clock className="h-3.5 w-3.5" />
                Pre-Order Available
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-[#6B6B66]">
                <AlertCircle className="h-3.5 w-3.5" />
                Sold Out
              </span>
            )}
          </div>

          <p className="mt-5 text-sm leading-relaxed text-[#6B6B66]">
            {product.shortDescription}
          </p>

          {/* Variant Selector (sold-out variants crossed out, never hidden) */}
          {product.productType === "VARIANT" && product.variants.length > 0 && (
            <div className="mt-7">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-widest text-ink">
                <span>Select Option</span>
                <span className="text-[#6B6B66] font-normal">
                  SKU: {activeVariant?.sku || product.sku}
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                {product.variants.map((v) => {
                  const selected = v.id === selectedVariantId;
                  const vOut = v.availableQty <= 0 && !canPreorder;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setSelectedVariantId(v.id);
                        setQuantity(1);
                        if (v.imageUrl) setSelectedImage(v.imageUrl);
                      }}
                      className={`border px-3.5 py-2.5 text-left text-xs transition ${
                        selected
                          ? "border-ink bg-ink text-white"
                          : "border-hairline bg-white text-ink hover:border-ink"
                      } ${vOut ? "opacity-55" : ""}`}
                    >
                      <div className={`font-medium ${vOut ? "line-through" : ""}`}>
                        {v.title}
                      </div>
                      <div
                        className={`mt-0.5 tabular-nums text-[11px] ${
                          selected ? "text-white/75" : "text-[#6B6B66]"
                        }`}
                      >
                        {formatMoney(v.effectivePriceCents, product.currency)} ·{" "}
                        {v.availableQty > 0
                          ? `${v.availableQty} left`
                          : canPreorder
                          ? "Pre-order"
                          : "Sold out"}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity & Primary Action */}
          <div className="mt-7 flex items-stretch gap-3">
            <div className="inline-flex items-center border border-hairline bg-white">
              <button
                type="button"
                disabled={!isPurchasable || quantity <= 1}
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="px-3.5 py-3 text-sm font-medium text-ink hover:bg-cream disabled:opacity-40"
              >
                -
              </button>
              <span className="w-10 text-center tabular-nums text-sm font-medium">
                {quantity}
              </span>
              <button
                type="button"
                disabled={!isPurchasable || quantity >= maxQty}
                onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                aria-label="Increase quantity"
                className="px-3.5 py-3 text-sm font-medium text-ink hover:bg-cream disabled:opacity-40"
              >
                +
              </button>
            </div>

            {isPurchasable ? (
              <button
                type="button"
                disabled={loading}
                onClick={handleAddToCart}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-ink px-6 py-3.5 text-xs font-semibold uppercase tracking-widest text-white hover:bg-ink/90 disabled:opacity-50 transition"
              >
                <ShoppingBag className="h-4 w-4" strokeWidth={1.5} />
                {loading
                  ? "Adding..."
                  : canPreorder
                  ? "Reserve Pre-Order"
                  : "Add to Bag"}
              </button>
            ) : (
              <Link
                href="/request-import"
                className="flex-1 inline-flex items-center justify-center border border-ink px-6 py-3.5 text-xs font-semibold uppercase tracking-widest text-ink hover:bg-ink hover:text-white transition"
              >
                Request Import Sourcing
              </Link>
            )}
          </div>

          {error && (
            <p className="mt-3 border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </p>
          )}

          {/* Description */}
          <div className="mt-10 border-t border-hairline pt-6">
            <h2 className="text-[11px] font-semibold uppercase tracking-widest text-ink">
              Details
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#6B6B66] whitespace-pre-line">
              {product.fullDescription}
            </p>
          </div>

          {/* Specifications (strictly real DB values only) */}
          {Object.keys(product.specifications).length > 0 && (
            <div className="mt-6 border-t border-hairline pt-6">
              <h2 className="text-[11px] font-semibold uppercase tracking-widest text-ink">
                Specifications
              </h2>
              <dl className="mt-3 divide-y divide-hairline border-t border-b border-hairline">
                {Object.entries(product.specifications).map(([k, v]) => (
                  <div key={k} className="flex justify-between py-3 text-sm">
                    <dt className="text-[#6B6B66]">{k}</dt>
                    <dd className="font-medium text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </div>

      {/* Sticky Mobile Bottom Purchase Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-white/95 backdrop-blur px-4 pt-3 pb-safe lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="tabular-nums text-base font-bold text-ink">
              {formatMoney(displayPrice, product.currency)}
            </p>
            <p className="truncate text-[11px] text-[#6B6B66]">
              {activeVariant?.title || (availableQty > 0 ? "In stock" : "Unavailable")}
            </p>
          </div>
          {isPurchasable ? (
            <button
              type="button"
              disabled={loading}
              onClick={handleAddToCart}
              className="bg-ink px-6 py-3 text-xs font-semibold uppercase tracking-widest text-white disabled:opacity-50"
            >
              {loading ? "Adding..." : canPreorder ? "Reserve" : "Add to Bag"}
            </button>
          ) : (
            <Link
              href="/request-import"
              className="border border-ink px-5 py-3 text-xs font-semibold uppercase tracking-widest text-ink"
            >
              Enquire
            </Link>
          )}
        </div>
      </div>

      {/* Fullscreen Image Zoom Lightbox */}
      {zoomOpen && selectedImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setZoomOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Product image preview"
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label="Close zoom"
            className="absolute right-6 top-6 text-white/80 hover:text-white"
          >
            <X className="h-6 w-6" />
          </button>
          <img
            src={selectedImage}
            alt={product.name}
            className="max-h-[90vh] max-w-[90vw] object-contain"
          />
        </div>
      )}
    </div>
  );
}
