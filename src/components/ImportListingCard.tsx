"use client";

import { useState } from "react";
import Link from "next/link";
import { Calendar, Globe, PackagePlus, CheckCircle2 } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { formatBusinessDate } from "@/lib/ghana";
import { ShareButtons } from "@/components/ShareButtons";

export interface PublicImportListingItem {
  id: string;
  title: string;
  slug: string;
  description: string;
  indicativePriceCents: number;
  confirmedPriceCents: number | null;
  currency: string;
  minimumQuantity: number;
  depositType: string;
  depositValue: number;
  requestDeadline: string | null;
  estimatedArrivalStart: string | null;
  estimatedArrivalEnd: string | null;
  originCountry: string | null;
  images: string[];
}

export function ImportListingCard({
  listing,
  isSignedIn,
}: {
  listing: PublicImportListingItem;
  isSignedIn: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState(listing.minimumQuantity || 1);
  const [notes, setNotes] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resultRef, setResultRef] = useState<string | null>(null);
  const [guestToken, setGuestToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/import-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceType: "ADVERTISED_LISTING",
          importListingId: listing.id,
          guestName: isSignedIn ? undefined : guestName,
          guestEmail: isSignedIn ? undefined : guestEmail,
          guestPhone: isSignedIn ? undefined : guestPhone,
          customerNotes: notes || undefined,
          lines: [
            {
              description: listing.title,
              requestedQuantity: qty,
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit import request.");
        return;
      }
      setResultRef(data.importRequest.requestNumber);
      setGuestToken(data.guestAccessToken || null);
      setOpen(false);
    } catch {
      setError("Network error while submitting request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white">
      <div className="aspect-4/3 bg-stone-100 overflow-hidden relative">
        {listing.images[0] ? (
          <img
            src={listing.images[0]}
            alt={listing.title}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-stone-400 text-xs">
            Import Opportunity
          </div>
        )}
        <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-zinc-900/90 px-2.5 py-1 text-[11px] font-semibold text-amber-400">
          <Globe className="h-3 w-3" /> Import from {listing.originCountry || "CN"}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-5 space-y-3">
        <div>
          <h3 className="text-base font-bold text-zinc-900">{listing.title}</h3>
          <p className="mt-1 text-xs text-zinc-600 line-clamp-2">{listing.description}</p>
          <div className="mt-2">
            <ShareButtons title={listing.title} path={`/import?listing=${listing.slug}`} />
          </div>
        </div>

        <div className="text-xs text-zinc-600 space-y-1">
          <p>
            <strong className="text-zinc-900">
              {listing.confirmedPriceCents
                ? `Confirmed: ${formatMoney(listing.confirmedPriceCents, listing.currency)}`
                : `Est. ${formatMoney(listing.indicativePriceCents, listing.currency)}`}
            </strong>
          </p>
          <p>
            Min qty: {listing.minimumQuantity} · Deposit:{" "}
            {listing.depositType === "FULL"
              ? "100% upfront"
              : listing.depositType === "NONE"
              ? "No deposit"
              : listing.depositType === "PERCENTAGE"
              ? `${listing.depositValue}%`
              : formatMoney(listing.depositValue, listing.currency)}
          </p>
          {listing.requestDeadline && (
            <p className="inline-flex items-center gap-1 text-amber-800">
              <Calendar className="h-3.5 w-3.5" />
              Deadline: {formatBusinessDate(listing.requestDeadline)}
            </p>
          )}
        </div>

        {resultRef ? (
          <div className="mt-auto rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 space-y-1">
            <p className="font-semibold inline-flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" /> Request Submitted: {resultRef}
            </p>
            <p>
              {isSignedIn ? (
                <Link href="/account" className="underline font-semibold">
                  Track in My Account
                </Link>
              ) : guestToken ? (
                <Link href={`/request-import/track?ref=${encodeURIComponent(resultRef || "")}&token=${encodeURIComponent(guestToken)}`} className="underline font-semibold">
                  Track this request
                </Link>
              ) : (
                "Our team will contact you with your formal quotation."
              )}
            </p>
            {guestToken && <p className="font-mono break-all text-[10px] text-emerald-800">Token: {guestToken}</p>}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="mt-auto w-full inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-zinc-800 transition"
          >
            <PackagePlus className="h-4 w-4" />
            Request Import
          </button>
        )}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-bold text-zinc-900">
              Request Import — {listing.title}
            </h3>
            <p className="text-xs text-zinc-500">
              Submitting an import request asks CRaTe to confirm pricing and send a
              formal quotation. It does not charge you immediately.
            </p>

            <div>
              <label className="block text-xs font-semibold text-zinc-700">
                Quantity (Min {listing.minimumQuantity})
              </label>
              <input
                type="number"
                required
                min={listing.minimumQuantity}
                value={qty}
                onChange={(e) => setQty(parseInt(e.target.value, 10) || 1)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            {!isSignedIn && (
              <>
                <input
                  required
                  placeholder="Your Full Name"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
                <input
                  type="email"
                  required
                  placeholder="Email Address"
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Ghana Phone (e.g. 0241234567 or +233241234567)"
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-zinc-700">
                Size / Colour / Specifications
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Preferred colour, size, or notes..."
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg border border-stone-300 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {submitting ? "Submitting..." : "Submit Request"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
