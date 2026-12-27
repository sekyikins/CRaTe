"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Globe, Send } from "lucide-react";

export default function RequestImportPage() {
  const [user, setUser] = useState<{ fullName: string; email: string; phone?: string | null } | null>(null);
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [description, setDescription] = useState("");
  const [productUrl, setProductUrl] = useState("");
  const [referenceImage, setReferenceImage] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [brand, setBrand] = useState("");
  const [colour, setColour] = useState("");
  const [size, setSize] = useState("");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [guestAccessToken, setGuestAccessToken] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.user) setUser(d.user);
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/import-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceType: "CUSTOM",
          guestName: user ? undefined : guestName,
          guestEmail: user ? undefined : guestEmail,
          guestPhone: user ? undefined : guestPhone,
          customerNotes: notes || undefined,
          lines: [
            {
              description,
              productUrl: productUrl || null,
              referenceImages: referenceImage ? [referenceImage] : [],
              specifications: {
                ...(brand ? { Brand: brand } : {}),
                ...(colour ? { Colour: colour } : {}),
                ...(size ? { Size: size } : {}),
              },
              requestedQuantity: quantity,
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit your sourcing request.");
        return;
      }
      setSubmittedRef(data.importRequest.requestNumber);
      setGuestAccessToken(data.guestAccessToken || null);
    } catch {
      setError("Network error while submitting request.");
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedRef) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <div className="rounded-none border border-stock/30 bg-white p-8 space-y-4 shadow-none">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
          <h1 className="text-2xl font-bold text-foreground">
            Sourcing Request Submitted
          </h1>
          <p className="text-sm text-muted-foreground">
            Reference Number:{" "}
            <strong className="font-mono text-foreground">{submittedRef}</strong>
          </p>
          <p className="text-xs text-muted-foreground">
            Our sourcing team will review your item, confirm supplier pricing, and
            prepare a formal quotation in Ghana Cedis (GHS).
          </p>
          {guestAccessToken && (
            <div className="rounded-none border border-preorder/30 bg-amber-50 p-3 text-left text-xs text-amber-950 space-y-2">
              <p className="font-semibold">Save your tracking token (required for guest tracking)</p>
              <p className="font-mono break-all">{guestAccessToken}</p>
              <Link
                href={`/request-import/track?ref=${encodeURIComponent(submittedRef || "")}&token=${encodeURIComponent(guestAccessToken)}`}
                className="inline-block underline font-semibold"
              >
                Open tracking page
              </Link>
            </div>
          )}
          <div className="pt-3 flex justify-center gap-3">
            {user && (
              <Link
                href="/account"
                className="rounded-none bg-foreground px-5 py-2.5 text-sm font-semibold text-white"
              >
                View My Import Requests
              </Link>
            )}
            <Link
              href="/shop"
              className="rounded-none border border-border px-5 py-2.5 text-sm font-semibold text-foreground"
            >
              Browse Ready Stock
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="flex items-center gap-2 text-preorder text-xs font-semibold uppercase tracking-wider">
        <Globe className="h-4 w-4" /> Custom Product Sourcing
      </div>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">
        Request a Product for Importation
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Found a product abroad that isn&apos;t in our ready-stock shop? Share the
        details below and we&apos;ll send you a formal GH₵ quotation including
        estimated shipping &amp; clearing.
      </p>

      <form
        onSubmit={handleSubmit}
        className="mt-8 rounded-none border border-border bg-white p-6 space-y-5"
      >
        {!user && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-4 border-b border-border">
            <div>
              <label className="block text-xs font-semibold text-foreground">
                Full Name *
              </label>
              <input
                required
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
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
                value={guestEmail}
                onChange={(e) => setGuestEmail(e.target.value)}
                className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground">
                Ghana Phone *
              </label>
              <input
                required
                placeholder="0241234567"
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
                className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-foreground">
            Product Name &amp; Description *
          </label>
          <input
            required
            placeholder="e.g. Ergonomic Wireless Mechanical Keyboard (75% layout)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-foreground">
              Product URL (optional)
            </label>
            <input
              type="url"
              placeholder="https://..."
              value={productUrl}
              onChange={(e) => setProductUrl(e.target.value)}
              className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground">
              Reference Image URL (optional)
            </label>
            <input
              type="url"
              placeholder="https://..."
              value={referenceImage}
              onChange={(e) => setReferenceImage(e.target.value)}
              className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-foreground">
              Quantity *
            </label>
            <input
              type="number"
              required
              min={1}
              value={quantity}
              onChange={(e) => setQuantity(parseInt(e.target.value, 10) || 1)}
              className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground">
              Brand
            </label>
            <input
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground">
              Colour
            </label>
            <input
              value={colour}
              onChange={(e) => setColour(e.target.value)}
              className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground">
              Size / Model
            </label>
            <input
              value={size}
              onChange={(e) => setSize(e.target.value)}
              className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-foreground">
            Additional Instructions
          </label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Preferred shipping method (Air/Sea), urgency, or alternatives..."
            className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
          />
        </div>

        {error && (
          <p className="rounded-none bg-red-50 border border-destructive/30 px-3 py-2 text-xs text-destructive font-medium">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full h-12 inline-flex items-center justify-center gap-2 bg-foreground text-xs font-semibold uppercase tracking-widest text-primary-foreground hover:bg-foreground/90 disabled:opacity-50 active:scale-[0.985] transition-all cursor-pointer"
        >
          <Send className="size-3.5" />
          {submitting ? "Submitting Request..." : "Submit Sourcing Request"}
        </button>
      </form>
    </div>
  );
}
