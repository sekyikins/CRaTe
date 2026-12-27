"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Trash2, ShoppingBag, ArrowRight, Tag } from "lucide-react";
import { formatMoney } from "@/lib/money";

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
  discountCode: string | null;
  discountError?: string;
  items: CartLineItem[];
  subtotalCents: number;
  discountCents: number;
  deliveryFeeCents: number;
  taxCents: number;
  totalCents: number;
  itemCount: number;
}

export default function CartPage() {
  const [cart, setCart] = useState<HydratedCart | null>(null);
  const [loading, setLoading] = useState(true);
  const [promoInput, setPromoInput] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadCart = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/cart");
      const data = await res.json();
      setCart(data.cart);
      if (data.cart?.discountCode) setPromoInput(data.cart.discountCode);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCart();
  }, []);

  const updateQty = async (itemId: string, quantity: number) => {
    setUpdatingId(itemId);
    try {
      const res = await fetch(`/api/cart/items/${itemId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity }),
      });
      const data = await res.json();
      if (res.ok) {
        setCart(data.cart);
        window.dispatchEvent(new Event("crate-cart-updated"));
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const removeItem = async (itemId: string) => {
    setUpdatingId(itemId);
    try {
      const res = await fetch(`/api/cart/items/${itemId}`, { method: "DELETE" });
      const data = await res.json();
      if (res.ok) {
        setCart(data.cart);
        window.dispatchEvent(new Event("crate-cart-updated"));
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const applyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/cart", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ discountCode: promoInput.trim() || null }),
    });
    const data = await res.json();
    if (res.ok) setCart(data.cart);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16 text-center text-sm text-muted-foreground">
        Loading your cart...
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <ShoppingBag className="mx-auto h-12 w-12 text-border" />
        <h1 className="mt-4 text-2xl font-bold text-foreground">
          Your shopping cart is empty
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Browse our physical goods catalogue to add items to your cart.
        </p>
        <Link
          href="/shop"
          className="mt-6 inline-flex items-center gap-2 rounded-none bg-foreground px-6 py-3 text-sm font-semibold text-white hover:bg-foreground/90"
        >
          Continue Shopping <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  const hasUnavailable = cart.items.some((i) => !i.isPurchasable);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold tracking-tight text-foreground">
        Shopping Cart ({cart.itemCount})
      </h1>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-4">
          {cart.items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col sm:flex-row gap-4 rounded-none border border-border bg-white p-4"
            >
              <div className="h-24 w-28 flex-shrink-0 overflow-hidden rounded-none bg-secondary">
                {item.imageUrl && (
                  <img
                    src={item.imageUrl}
                    alt={item.productName}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>

              <div className="flex-1 flex flex-col justify-between">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-semibold text-foreground">
                      {item.productName}
                    </h3>
                    {item.variantLabel && (
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Variant: {item.variantLabel}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">SKU: {item.sku}</p>
                    {!item.isPurchasable && (
                      <p className="mt-1 text-xs font-semibold text-destructive">
                        {item.unavailableReason || "Unavailable"}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-foreground">
                      {formatMoney(item.lineTotalCents, cart.currency)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatMoney(item.unitPriceCents, cart.currency)} each
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between">
                  <div className="inline-flex items-center rounded-none border border-border">
                    <button
                      type="button"
                      disabled={updatingId === item.id}
                      onClick={() => updateQty(item.id, item.quantity - 1)}
                      className="px-3 py-1 text-sm font-semibold hover:bg-secondary"
                    >
                      -
                    </button>
                    <span className="w-8 text-center text-sm font-medium">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      disabled={updatingId === item.id}
                      onClick={() => updateQty(item.id, item.quantity + 1)}
                      className="px-3 py-1 text-sm font-semibold hover:bg-secondary"
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={updatingId === item.id}
                    onClick={() => removeItem(item.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Summary */}
        <div className="lg:col-span-4">
          <div className="rounded-none border border-border bg-white p-6 space-y-5">
            <h2 className="text-lg font-bold text-foreground">Order Summary</h2>

            <form onSubmit={applyPromo} className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  placeholder="Promo code (e.g. WELCOME10)"
                  className="w-full rounded-none border border-border pl-9 pr-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="rounded-none border border-foreground px-3 py-2 text-xs font-semibold text-foreground hover:bg-foreground hover:text-white transition"
              >
                Apply
              </button>
            </form>
            {cart.discountError && (
              <p className="text-xs text-destructive">{cart.discountError}</p>
            )}

            <dl className="space-y-2.5 text-sm border-t border-border pt-4">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd className="font-medium text-foreground">
                  {formatMoney(cart.subtotalCents, cart.currency)}
                </dd>
              </div>
              {cart.discountCents > 0 && (
                <div className="flex justify-between text-stock">
                  <dt>Discount ({cart.discountCode})</dt>
                  <dd>-{formatMoney(cart.discountCents, cart.currency)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Estimated Delivery</dt>
                <dd className="text-muted-foreground">Calculated at checkout</dd>
              </div>
              {cart.taxCents > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Estimated Tax</dt>
                  <dd className="font-medium text-foreground">
                    {formatMoney(cart.taxCents, cart.currency)}
                  </dd>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-3 text-base font-bold text-foreground">
                <dt>Estimated Total</dt>
                <dd>{formatMoney(cart.totalCents, cart.currency)}</dd>
              </div>
            </dl>

            <p className="text-xs text-muted-foreground">
              Final stock availability, pricing, and delivery charges are
              revalidated on the server during checkout.
            </p>

            {hasUnavailable ? (
              <div className="rounded-none bg-red-50 p-3 text-xs text-destructive border border-destructive/30">
                Please remove or adjust unavailable items before proceeding to
                checkout.
              </div>
            ) : (
              <Link
                href="/checkout"
                className="w-full inline-flex items-center justify-center gap-2 rounded-none bg-foreground px-5 py-3 text-sm font-semibold text-white hover:bg-foreground/90 transition"
              >
                Proceed to Checkout <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
