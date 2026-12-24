"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ShoppingBag, AlertCircle, Clock } from "lucide-react";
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
  const router = useRouter();
  const [selectedImage, setSelectedImage] = useState(
    product.images[0]?.url || ""
  );
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(
    product.productType === "VARIANT" ? product.variants[0]?.id ?? null : null
  );
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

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
    setFeedback(null);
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
        setFeedback({ type: "error", text: data.error || "Could not add item" });
      } else {
        window.dispatchEvent(new Event("crate-cart-updated"));
        setFeedback({ type: "success", text: "Added to your shopping cart." });
      }
    } catch {
      setFeedback({ type: "error", text: "Network error while adding to cart." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
      {/* Gallery */}
      <div className="lg:col-span-7 space-y-4">
        <div className="aspect-4/3 overflow-hidden rounded-2xl border border-stone-200 bg-stone-100">
          {selectedImage ? (
            <img
              src={selectedImage}
              alt={product.name}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-stone-400">
              No image available
            </div>
          )}
        </div>
        {product.images.length > 1 && (
          <div className="flex gap-3 overflow-x-auto">
            {product.images.map((img) => (
              <button
                key={img.id}
                type="button"
                onClick={() => setSelectedImage(img.url)}
                className={`h-20 w-24 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                  selectedImage === img.url
                    ? "border-zinc-900"
                    : "border-transparent opacity-70 hover:opacity-100"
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

      {/* Details & Purchase Controls */}
      <div className="lg:col-span-5 flex flex-col">
        <div className="text-xs font-medium uppercase tracking-wider text-zinc-500">
          {product.brand?.name ? `${product.brand.name} · ` : ""}
          {product.category?.name || "Physical Product"}
        </div>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-zinc-900">
          {product.name}
        </h1>
        <p className="mt-1 text-xs text-zinc-500">
          SKU: {activeVariant?.sku || product.sku}
        </p>

        {/* Price */}
        <div className="mt-5 flex items-baseline gap-3">
          <span className="text-2xl font-bold text-zinc-900">
            {formatMoney(displayPrice, product.currency)}
          </span>
          {discountPct && (
            <>
              <span className="text-base text-zinc-400 line-through">
                {formatMoney(displayBase, product.currency)}
              </span>
              <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                Save {discountPct}%
              </span>
            </>
          )}
        </div>

        {/* Availability Badge */}
        <div className="mt-4">
          {availableQty > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 border border-emerald-200">
              <Check className="h-3.5 w-3.5" />
              In stock — {availableQty} unit{availableQty === 1 ? "" : "s"} available
            </span>
          ) : canPreorder ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900 border border-amber-200">
              <Clock className="h-3.5 w-3.5" />
              Available for Preorder
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-3 py-1 text-xs font-semibold text-zinc-700 border border-zinc-200">
              <AlertCircle className="h-3.5 w-3.5" />
              Out of Stock — Currently Unavailable
            </span>
          )}
        </div>

        <p className="mt-4 text-sm text-zinc-600 leading-relaxed">
          {product.shortDescription}
        </p>

        {/* Variant Selector */}
        {product.productType === "VARIANT" && product.variants.length > 0 && (
          <div className="mt-6">
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-700">
              Select Variant
            </label>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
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
                    className={`rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                      selected
                        ? "border-zinc-900 bg-zinc-900 text-white"
                        : "border-stone-300 bg-white text-zinc-900 hover:border-zinc-500"
                    } ${vOut ? "opacity-60" : ""}`}
                  >
                    <div className="font-medium">{v.title}</div>
                    <div
                      className={`mt-0.5 text-xs ${
                        selected ? "text-zinc-300" : "text-zinc-500"
                      }`}
                    >
                      {formatMoney(v.effectivePriceCents, product.currency)} ·{" "}
                      {v.availableQty > 0
                        ? `${v.availableQty} left`
                        : canPreorder
                        ? "Preorder"
                        : "Out of stock"}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Quantity & Add to Cart */}
        <div className="mt-6 flex items-center gap-3">
          <div className="inline-flex items-center rounded-xl border border-stone-300 bg-white">
            <button
              type="button"
              disabled={!isPurchasable || quantity <= 1}
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="px-3.5 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-stone-100 disabled:opacity-40"
            >
              -
            </button>
            <span className="w-10 text-center text-sm font-semibold">
              {quantity}
            </span>
            <button
              type="button"
              disabled={!isPurchasable || quantity >= maxQty}
              onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
              className="px-3.5 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-stone-100 disabled:opacity-40"
            >
              +
            </button>
          </div>

          <button
            type="button"
            disabled={!isPurchasable || loading}
            onClick={handleAddToCart}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-900 px-6 py-3 text-sm font-semibold text-white hover:bg-zinc-800 disabled:bg-stone-300 disabled:text-stone-600 disabled:cursor-not-allowed transition"
          >
            <ShoppingBag className="h-4 w-4" />
            {loading
              ? "Adding..."
              : !isPurchasable
              ? "Unavailable"
              : canPreorder
              ? "Preorder Now"
              : "Add to Cart"}
          </button>
        </div>

        {feedback && (
          <div
            className={`mt-4 rounded-xl px-4 py-3 text-sm flex items-center justify-between ${
              feedback.type === "success"
                ? "bg-emerald-50 text-emerald-900 border border-emerald-200"
                : "bg-rose-50 text-rose-900 border border-rose-200"
            }`}
          >
            <span>{feedback.text}</span>
            {feedback.type === "success" && (
              <button
                type="button"
                onClick={() => router.push("/cart")}
                className="font-semibold underline ml-3"
              >
                View Cart
              </button>
            )}
          </div>
        )}

        {/* Full description & Specifications */}
        <div className="mt-8 border-t border-stone-200 pt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-900">
            Description
          </h2>
          <p className="mt-2 text-sm text-zinc-600 leading-relaxed whitespace-pre-line">
            {product.fullDescription}
          </p>
        </div>

        {Object.keys(product.specifications).length > 0 && (
          <div className="mt-6 border-t border-stone-200 pt-6">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-900">
              Specifications
            </h2>
            <dl className="mt-3 divide-y divide-stone-200 border-t border-b border-stone-200">
              {Object.entries(product.specifications).map(([k, v]) => (
                <div key={k} className="flex justify-between py-2.5 text-sm">
                  <dt className="text-zinc-500">{k}</dt>
                  <dd className="font-medium text-zinc-900">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}
