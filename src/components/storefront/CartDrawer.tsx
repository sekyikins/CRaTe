"use client";

import Link from "next/link";
import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Minus, Plus, Trash2, ArrowRight, ShoppingBag } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { MOTION_EASE, SPRING_SHEET } from "@/lib/motion";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface CartLineItem {
  id: string;
  productId: string;
  variantId: string | null;
  productName: string;
  sku: string;
  variantLabel: string | null;
  imageUrl: string | null;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
  availableQty: number;
  isPurchasable: boolean;
  unavailableReason?: string;
}

interface HydratedCart {
  id: string;
  currency: string;
  items: CartLineItem[];
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  itemCount: number;
}

export interface SuggestedProduct {
  id: string;
  name: string;
  slug: string;
  effectivePriceCents: number;
  currency: string;
  primaryImage: string | null;
  productType: string;
  defaultVariantId: string | null;
  totalAvailable: number;
}

export function CartDrawer({
  freeDeliveryThresholdCents,
  suggestions,
}: {
  freeDeliveryThresholdCents: number | null;
  suggestions: SuggestedProduct[];
}) {
  const [open, setOpen] = useState(false);
  const [cart, setCart] = useState<HydratedCart | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadCart = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/cart");
      if (res.ok) {
        const data = await res.json();
        setCart(data.cart);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCart();
    const onOpen = () => {
      setOpen(true);
      loadCart();
    };
    const onUpdate = () => loadCart();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    window.addEventListener("crate-open-cart", onOpen);
    window.addEventListener("crate-cart-updated", onUpdate);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("crate-open-cart", onOpen);
      window.removeEventListener("crate-cart-updated", onUpdate);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [loadCart]);

  // Lock body scroll while drawer is open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const updateQty = async (itemId: string, quantity: number) => {
    setBusyId(itemId);
    try {
      const res = await fetch(`/api/cart/items/${itemId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity }),
      });
      if (res.ok) {
        const data = await res.json();
        setCart(data.cart);
        window.dispatchEvent(new Event("crate-cart-updated"));
      }
    } finally {
      setBusyId(null);
    }
  };

  const removeItem = async (itemId: string) => {
    setBusyId(itemId);
    try {
      const res = await fetch(`/api/cart/items/${itemId}`, { method: "DELETE" });
      if (res.ok) {
        const data = await res.json();
        setCart(data.cart);
        window.dispatchEvent(new Event("crate-cart-updated"));
      }
    } finally {
      setBusyId(null);
    }
  };

  const quickAddSuggestion = async (product: SuggestedProduct) => {
    setBusyId(product.id);
    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          variantId: product.defaultVariantId,
          quantity: 1,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setCart(data.cart);
        window.dispatchEvent(new Event("crate-cart-updated"));
        setToast(`Added ${product.name}`);
        setTimeout(() => setToast(null), 2500);
      }
    } finally {
      setBusyId(null);
    }
  };

  const currency = cart?.currency || "GHS";
  const subtotal = cart?.subtotalCents || 0;
  const threshold = freeDeliveryThresholdCents;
  const showMeter = threshold !== null && threshold > 0 && subtotal > 0;
  const remainingForFree = showMeter ? Math.max(0, threshold - subtotal) : 0;
  const progressPct = showMeter ? Math.min(100, Math.round((subtotal / threshold) * 100)) : 0;

  const cartProductIds = new Set((cart?.items || []).map((i) => i.productId));
  const pairSuggestions = suggestions
    .filter((s) => !cartProductIds.has(s.id) && s.totalAvailable > 0)
    .slice(0, 2);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Shopping Bag"
        >
          {/* Dimming Scrim */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: MOTION_EASE }}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setOpen(false)}
          />

          {/* Slide-over Sheet */}
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={SPRING_SHEET}
            className="relative z-10 flex h-full w-full sm:max-w-md flex-col bg-surface shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border px-5 sm:px-6 h-16">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-sm font-semibold uppercase tracking-widest text-foreground">
                  Your Bag
                </h2>
                <span className="tabular-nums text-xs text-muted-foreground">
                  ({cart?.itemCount ?? 0})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close bag"
                className="flex size-10 items-center justify-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                <X className="size-5" />
              </button>
            </div>

            {/* Dynamic Free Delivery Meter */}
            {showMeter && (
              <div className="border-b border-border bg-background px-5 sm:px-6 py-3">
                <p className="text-xs text-foreground tabular-nums">
                  {remainingForFree === 0
                    ? "Free standard delivery unlocked."
                    : `Add ${formatMoney(remainingForFree, currency)} more for free standard delivery.`}
                </p>
                <div className="mt-2 h-1 w-full bg-border overflow-hidden">
                  <motion.div
                    initial={false}
                    animate={{ width: `${progressPct}%` }}
                    transition={{ duration: 0.35, ease: MOTION_EASE }}
                    className="h-full bg-stock"
                  />
                </div>
              </div>
            )}

            <AnimatePresence>
              {toast && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="bg-foreground px-5 sm:px-6 py-2 text-xs text-primary-foreground overflow-hidden"
                >
                  {toast}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5">
              {loading && !cart ? (
                <div className="flex flex-col gap-4">
                  <div className="h-24 w-full skeleton-shimmer" />
                  <div className="h-24 w-full skeleton-shimmer" />
                </div>
              ) : !cart || cart.items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                  <ShoppingBag className="size-8 text-border" strokeWidth={1.25} />
                  <p className="mt-4 font-display text-base font-medium text-foreground">
                    Your bag is empty
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Explore ready-stock essentials or browse open imports.
                  </p>
                  <div className="mt-6 flex flex-col gap-2 w-full max-w-[240px]">
                    <Link
                      href="/shop"
                      onClick={() => setOpen(false)}
                      className={cn(buttonVariants(), "w-full")}
                    >
                      Shop Ready Stock
                    </Link>
                    <Link
                      href="/import"
                      onClick={() => setOpen(false)}
                      className={cn(buttonVariants({ variant: "outline" }), "w-full")}
                    >
                      Browse Imports
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-6">
                  <ul className="divide-y divide-border">
                    <AnimatePresence initial={false}>
                      {cart.items.map((item) => (
                        <motion.li
                          key={item.id}
                          layout
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: 24 }}
                          transition={{ duration: 0.22, ease: MOTION_EASE }}
                          className="flex gap-4 py-4 first:pt-0"
                        >
                          <div className="h-24 w-20 shrink-0 bg-muted overflow-hidden">
                            {item.imageUrl && (
                              <img
                                src={item.imageUrl}
                                alt={item.productName}
                                className="h-full w-full object-cover"
                              />
                            )}
                          </div>
                          <div className="flex flex-1 flex-col justify-between min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h3 className="text-sm font-medium text-foreground truncate">
                                  {item.productName}
                                </h3>
                                {item.variantLabel && (
                                  <p className="mt-0.5 text-xs text-muted-foreground">
                                    {item.variantLabel}
                                  </p>
                                )}
                                {!item.isPurchasable && (
                                  <p className="mt-1 text-[11px] font-medium text-preorder">
                                    {item.unavailableReason || "Unavailable"}
                                  </p>
                                )}
                              </div>
                              <span className="tabular-nums text-sm font-medium text-foreground shrink-0">
                                {formatMoney(item.lineTotalCents, currency)}
                              </span>
                            </div>

                            <div className="mt-3 flex items-center justify-between">
                              <div className="inline-flex items-center border border-border">
                                <button
                                  type="button"
                                  disabled={busyId === item.id}
                                  onClick={() => updateQty(item.id, item.quantity - 1)}
                                  aria-label="Decrease quantity"
                                  className="flex size-9 items-center justify-center text-foreground hover:bg-secondary disabled:opacity-40 cursor-pointer"
                                >
                                  <Minus className="size-3" />
                                </button>
                                <span className="w-8 text-center tabular-nums text-xs font-medium">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  disabled={busyId === item.id}
                                  onClick={() => updateQty(item.id, item.quantity + 1)}
                                  aria-label="Increase quantity"
                                  className="flex size-9 items-center justify-center text-foreground hover:bg-secondary disabled:opacity-40 cursor-pointer"
                                >
                                  <Plus className="size-3" />
                                </button>
                              </div>

                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => removeItem(item.id)}
                                className="inline-flex items-center gap-1 text-[11px] uppercase tracking-wider text-muted-foreground hover:text-foreground cursor-pointer"
                              >
                                <Trash2 className="size-3" /> Remove
                              </button>
                            </div>
                          </div>
                        </motion.li>
                      ))}
                    </AnimatePresence>
                  </ul>

                  {pairSuggestions.length > 0 && (
                    <div className="border-t border-border pt-5">
                      <p className="font-display text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                        Pair It With
                      </p>
                      <div className="mt-3 flex flex-col gap-3">
                        {pairSuggestions.map((s) => (
                          <div
                            key={s.id}
                            className="flex items-center gap-3 border border-border p-2.5"
                          >
                            <div className="h-14 w-12 shrink-0 bg-muted overflow-hidden">
                              {s.primaryImage && (
                                <img
                                  src={s.primaryImage}
                                  alt={s.name}
                                  className="h-full w-full object-cover"
                                />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <Link
                                href={`/products/${s.slug}`}
                                onClick={() => setOpen(false)}
                                className="block truncate text-xs font-medium text-foreground hover:underline"
                              >
                                {s.name}
                              </Link>
                              <p className="tabular-nums text-xs text-muted-foreground">
                                {formatMoney(s.effectivePriceCents, s.currency)}
                              </p>
                            </div>
                            {s.productType === "SIMPLE" || s.defaultVariantId ? (
                              <button
                                type="button"
                                disabled={busyId === s.id}
                                onClick={() => quickAddSuggestion(s)}
                                className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                              >
                                + Add
                              </button>
                            ) : (
                              <Link
                                href={`/products/${s.slug}`}
                                onClick={() => setOpen(false)}
                                className={cn(buttonVariants({ variant: "subtle", size: "sm" }))}
                              >
                                View
                              </Link>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            {cart && cart.items.length > 0 && (
              <div className="border-t border-border bg-surface px-5 sm:px-6 pt-4 pb-safe flex flex-col gap-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="tabular-nums font-semibold text-foreground">
                    {formatMoney(cart.subtotalCents, currency)}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Delivery charges &amp; discounts are verified at checkout.
                </p>
                <div className="flex flex-col gap-2">
                  <Link
                    href="/checkout"
                    onClick={() => setOpen(false)}
                    className={cn(buttonVariants({ size: "lg" }), "w-full")}
                  >
                    Checkout <ArrowRight className="size-3.5" />
                  </Link>
                  <Link
                    href="/cart"
                    onClick={() => setOpen(false)}
                    className="text-center text-xs font-medium text-muted-foreground hover:text-foreground underline underline-offset-4 py-1.5"
                  >
                    View Full Bag
                  </Link>
                </div>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
