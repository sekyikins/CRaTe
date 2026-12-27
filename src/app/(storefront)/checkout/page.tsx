"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Truck, Store, ShieldCheck, AlertCircle } from "lucide-react";
import { formatMoney } from "@/lib/money";

interface FulfilmentMethod {
  id: string;
  code: string;
  name: string;
  description: string | null;
  fulfilmentType: "DELIVERY" | "COLLECTION";
  baseFeeCents: number;
  freeThresholdCents: number | null;
  estimatedWindow: string | null;
  collectionLocationJson: string | null;
  collectionInstructions: string | null;
}

interface CartSummary {
  currency: string;
  items: Array<{
    id: string;
    productName: string;
    variantLabel: string | null;
    quantity: number;
    lineTotalCents: number;
  }>;
  subtotalCents: number;
  discountCents: number;
  discountCode: string | null;
  deliveryFeeCents: number;
  taxCents: number;
  totalCents: number;
}

export default function CheckoutPage() {
  const router = useRouter();
  const [methods, setMethods] = useState<FulfilmentMethod[]>([]);
  const [selectedMethodId, setSelectedMethodId] = useState<string>("");
  const [cart, setCart] = useState<CartSummary | null>(null);
  const [user, setUser] = useState<{ email: string; fullName: string; phone?: string | null } | null>(null);
  const [guestCheckoutEnabled, setGuestCheckoutEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [customerName, setCustomerName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [city, setCity] = useState("");
  const [stateProvince, setStateProvince] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [countryCode, setCountryCode] = useState("US");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    async function init() {
      try {
        const [cfgRes, meRes] = await Promise.all([
          fetch("/api/config"),
          fetch("/api/auth/me"),
        ]);
        const cfgData = await cfgRes.json();
        const meData = await meRes.json();

        setGuestCheckoutEnabled(cfgData.config?.guestCheckoutEnabled ?? true);
        const availableMethods: FulfilmentMethod[] = cfgData.fulfilmentMethods || [];
        setMethods(availableMethods);
        if (availableMethods[0]) {
          setSelectedMethodId(availableMethods[0].id);
        }

        if (meData.user) {
          setUser(meData.user);
          setCustomerName(meData.user.fullName || "");
          setGuestEmail(meData.user.email || "");
          setCustomerPhone(meData.user.phone || "");

          // Load default address if available
          const addrRes = await fetch("/api/account/addresses");
          if (addrRes.ok) {
            const addrData = await addrRes.json();
            const def = addrData.addresses?.[0];
            if (def) {
              setLine1(def.line1);
              setLine2(def.line2 || "");
              setCity(def.city);
              setStateProvince(def.stateProvince || "");
              setPostalCode(def.postalCode);
              setCountryCode(def.countryCode || "US");
            }
          }
        }
      } finally {
        setLoading(false);
      }
    }
    init();
  }, []);

  useEffect(() => {
    if (!selectedMethodId) return;
    const params = new URLSearchParams({
      fulfilmentMethodId: selectedMethodId,
      countryCode,
    });
    fetch(`/api/cart?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => setCart(data.cart));
  }, [selectedMethodId, countryCode]);

  const selectedMethod = methods.find((m) => m.id === selectedMethodId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const payload = {
        customerName,
        guestEmail: user ? user.email : guestEmail,
        customerPhone: customerPhone || null,
        fulfilmentMethodId: selectedMethodId,
        deliveryAddress:
          selectedMethod?.fulfilmentType === "DELIVERY"
            ? {
                recipientName: customerName,
                line1,
                line2: line2 || undefined,
                city,
                stateProvince: stateProvince || undefined,
                postalCode,
                countryCode,
              }
            : null,
        notes: notes || null,
      };

      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Checkout failed");
        return;
      }

      window.dispatchEvent(new Event("crate-cart-updated"));
      const token = data.confirmationToken ? `&token=${encodeURIComponent(data.confirmationToken)}` : "";
      if (data.initiation?.checkoutUrl) {
        // Paystack will redirect back; include token in our callback URL by persisting in sessionStorage.
        try { sessionStorage.setItem(`crate_order_token_${data.order.orderNumber}`, data.confirmationToken || ""); } catch {}
        window.location.href = data.initiation.checkoutUrl;
        return;
      }
      router.push(
        `/payment/result?order=${encodeURIComponent(data.order.orderNumber)}${token}`
      );
    } catch {
      setError("Network error while placing order");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16 text-center text-sm text-muted-foreground">
        Preparing checkout...
      </div>
    );
  }

  if (!user && !guestCheckoutEnabled) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-foreground">Sign in to Checkout</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Guest checkout is currently disabled. Please sign in or create an account.
        </p>
        <Link
          href="/login?next=/checkout"
          className="mt-6 inline-block rounded-none bg-foreground px-6 py-3 text-sm font-semibold text-white"
        >
          Sign in / Register
        </Link>
      </div>
    );
  }

  if (cart && cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-foreground">Your cart is empty</h1>
        <Link
          href="/shop"
          className="mt-6 inline-block rounded-none bg-foreground px-6 py-3 text-sm font-semibold text-white"
        >
          Browse Products
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold tracking-tight text-foreground">Checkout</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Stock is reserved atomically when you initiate payment.
      </p>

      {error && (
        <div className="mt-6 flex items-center gap-2 rounded-none border border-destructive/30 bg-red-50 p-4 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-8">
          {/* Step 1: Customer Information */}
          <section className="rounded-none border border-border bg-white p-6">
            <h2 className="text-lg font-bold text-foreground">
              1. Customer Information
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-foreground">
                  Full Name *
                </label>
                <input
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-foreground">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  disabled={Boolean(user)}
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                  className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm disabled:bg-secondary"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-foreground">
                  Phone Number
                </label>
                <input
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
                />
              </div>
            </div>
          </section>

          {/* Step 2: Fulfilment Method */}
          <section className="rounded-none border border-border bg-white p-6">
            <h2 className="text-lg font-bold text-foreground">
              2. Fulfilment Method
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Available options reflect the store&apos;s current fulfilment configuration.
            </p>
            <div className="mt-4 space-y-3">
              {methods.map((m) => (
                <label
                  key={m.id}
                  className={`flex items-start gap-3 rounded-none border p-4 cursor-pointer transition ${
                    selectedMethodId === m.id
                      ? "border-foreground bg-background"
                      : "border-border hover:border-foreground/40"
                  }`}
                >
                  <input
                    type="radio"
                    name="fulfilmentMethod"
                    value={m.id}
                    checked={selectedMethodId === m.id}
                    onChange={() => setSelectedMethodId(m.id)}
                    className="mt-1"
                  />
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm text-foreground inline-flex items-center gap-1.5">
                        {m.fulfilmentType === "COLLECTION" ? (
                          <Store className="h-4 w-4" />
                        ) : (
                          <Truck className="h-4 w-4" />
                        )}
                        {m.name}
                      </span>
                      <span className="text-sm font-bold text-foreground">
                        {m.baseFeeCents === 0
                          ? "Free"
                          : formatMoney(m.baseFeeCents, cart?.currency || "USD")}
                      </span>
                    </div>
                    {m.description && (
                      <p className="mt-1 text-xs text-muted-foreground">{m.description}</p>
                    )}
                    {m.estimatedWindow && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Estimated: {m.estimatedWindow}
                      </p>
                    )}
                  </div>
                </label>
              ))}
            </div>
          </section>

          {/* Step 3: Delivery Address or Collection Details */}
          {selectedMethod?.fulfilmentType === "DELIVERY" ? (
            <section className="rounded-none border border-border bg-white p-6">
              <h2 className="text-lg font-bold text-foreground">
                3. Delivery Address
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-foreground">
                    Street Address *
                  </label>
                  <input
                    required
                    value={line1}
                    onChange={(e) => setLine1(e.target.value)}
                    className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-foreground">
                    Apartment, Suite, etc.
                  </label>
                  <input
                    value={line2}
                    onChange={(e) => setLine2(e.target.value)}
                    className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground">
                    City *
                  </label>
                  <input
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground">
                    State / Province
                  </label>
                  <input
                    value={stateProvince}
                    onChange={(e) => setStateProvince(e.target.value)}
                    className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground">
                    Postal Code *
                  </label>
                  <input
                    required
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground">
                    Country *
                  </label>
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm bg-white"
                  >
                    <option value="US">United States (US)</option>
                    <option value="CA">Canada (CA)</option>
                    <option value="GB">United Kingdom (GB)</option>
                    <option value="DE">Germany (DE)</option>
                    <option value="ZA">South Africa (ZA)</option>
                  </select>
                </div>
              </div>
            </section>
          ) : selectedMethod?.fulfilmentType === "COLLECTION" ? (
            <section className="rounded-none border border-stock/30 bg-emerald-50/50 p-6">
              <h2 className="text-lg font-bold text-foreground">
                3. Collection Instructions
              </h2>
              <p className="mt-2 text-sm text-foreground">
                {selectedMethod.collectionInstructions ||
                  "You will be notified as soon as your order is ready for collection."}
              </p>
            </section>
          ) : null}

          <section className="rounded-none border border-border bg-white p-6">
            <label className="block text-xs font-semibold text-foreground">
              Order Notes (optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Delivery gate code, packaging notes..."
              className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
            />
          </section>
        </div>

        {/* Review & Submit */}
        <div className="lg:col-span-5">
          <div className="sticky top-24 rounded-none border border-border bg-white p-6 space-y-5">
            <h2 className="text-lg font-bold text-foreground">Order Review</h2>

            {cart && (
              <>
                <ul className="divide-y divide-border text-sm">
                  {cart.items.map((item) => (
                    <li key={item.id} className="py-2.5 flex justify-between gap-2">
                      <div>
                        <p className="font-medium text-foreground">
                          {item.productName} &times; {item.quantity}
                        </p>
                        {item.variantLabel && (
                          <p className="text-xs text-muted-foreground">{item.variantLabel}</p>
                        )}
                      </div>
                      <span className="font-medium text-foreground">
                        {formatMoney(item.lineTotalCents, cart.currency)}
                      </span>
                    </li>
                  ))}
                </ul>

                <dl className="space-y-2 border-t border-border pt-4 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Subtotal</dt>
                    <dd>{formatMoney(cart.subtotalCents, cart.currency)}</dd>
                  </div>
                  {cart.discountCents > 0 && (
                    <div className="flex justify-between text-stock">
                      <dt>Discount ({cart.discountCode})</dt>
                      <dd>-{formatMoney(cart.discountCents, cart.currency)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">
                      {selectedMethod?.fulfilmentType === "COLLECTION"
                        ? "Collection Fee"
                        : "Delivery"}
                    </dt>
                    <dd>
                      {cart.deliveryFeeCents === 0
                        ? "Free"
                        : formatMoney(cart.deliveryFeeCents, cart.currency)}
                    </dd>
                  </div>
                  {cart.taxCents > 0 && (
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">Tax</dt>
                      <dd>{formatMoney(cart.taxCents, cart.currency)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-border pt-3 text-base font-bold text-foreground">
                    <dt>Total Due</dt>
                    <dd>{formatMoney(cart.totalCents, cart.currency)}</dd>
                  </div>
                </dl>
              </>
            )}

            <button
              type="submit"
              disabled={submitting || !selectedMethodId}
              className="w-full inline-flex items-center justify-center gap-2 rounded-none bg-foreground px-5 py-3.5 text-sm font-semibold text-white hover:bg-foreground/90 disabled:opacity-50 transition"
            >
              <ShieldCheck className="h-4 w-4" />
              {submitting ? "Reserving Stock & Initiating Payment..." : "Reserve Stock & Pay"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
