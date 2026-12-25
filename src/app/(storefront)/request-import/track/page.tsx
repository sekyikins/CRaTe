"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { formatMoney } from "@/lib/money";

function TrackInner() {
  const sp = useSearchParams();
  const [requestNumber, setRequestNumber] = useState(sp.get("ref") || "");
  const [accessToken, setAccessToken] = useState(sp.get("token") || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);
  const [claimMsg, setClaimMsg] = useState<string | null>(null);

  const lookup = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setLoading(true); setError(null); setClaimMsg(null);
    try {
      const res = await fetch("/api/import-requests/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestNumber, accessToken, action: "lookup" }),
      });
      const json = await res.json();
      if (!res.ok) { setError(json.error || "Could not find request."); setData(null); return; }
      setData(json.importRequest);
    } finally { setLoading(false); }
  };

  useEffect(() => { if (requestNumber && accessToken) { lookup(); } }, []); // eslint-disable-line

  const claim = async () => {
    setClaimMsg(null);
    const res = await fetch("/api/import-requests/lookup", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestNumber, accessToken, action: "claim" }),
    });
    const json = await res.json();
    setClaimMsg(res.ok ? "Request linked to your account. You can now see it in My Account." : (json.error || "Could not link request."));
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight text-zinc-900">Track Import Request</h1>
      <p className="mt-2 text-sm text-zinc-600">Enter your request reference and tracking token (shown after submission).</p>

      <form onSubmit={lookup} className="mt-6 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <input value={requestNumber} onChange={(e) => setRequestNumber(e.target.value)} placeholder="Request reference (e.g. IMP-...)" className="rounded-lg border border-stone-300 px-3 py-2 text-sm" required />
        <input value={accessToken} onChange={(e) => setAccessToken(e.target.value)} placeholder="Tracking token" className="rounded-lg border border-stone-300 px-3 py-2 text-sm" required />
        <button disabled={loading} className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{loading ? "Checking..." : "Track"}</button>
      </form>

      {error && <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
      {claimMsg && <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">{claimMsg}</p>}

      {data && (
        <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-mono font-bold text-zinc-900">{data.requestNumber}</p>
              <p className="text-xs text-zinc-500">{data.sourceType === "ADVERTISED_LISTING" ? `Listing: ${data.importListing?.title || ""}` : "Custom sourcing request"}</p>
            </div>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">{String(data.status).replace(/_/g, " ")}</span>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-zinc-900">Requested items</h2>
            <ul className="mt-2 space-y-1 text-sm text-zinc-700">
              {(data.lines || []).map((l: any) => (
                <li key={l.id}>• {l.description} <span className="text-zinc-500">(Qty {l.requestedQuantity})</span></li>
              ))}
            </ul>
          </div>

          {data.balance && (
            <div className="rounded-xl bg-stone-50 border border-stone-200 p-4 text-sm">
              <p><strong>Total quoted:</strong> {formatMoney(data.balance.totalQuotedCents, data.balance.currency)}</p>
              <p><strong>Paid:</strong> {formatMoney(data.balance.netPaidCents, data.balance.currency)}</p>
              <p><strong>Outstanding:</strong> {formatMoney(data.balance.outstandingCents, data.balance.currency)}</p>
            </div>
          )}

          {data.quotations?.[0] && (
            <div className="text-sm text-zinc-700">
              <p className="font-semibold text-zinc-900">Latest quotation</p>
              <p>{data.quotations[0].quotationNumber} • {data.quotations[0].status} • {formatMoney(data.quotations[0].totalCents, data.quotations[0].currency)}</p>
            </div>
          )}

          <div>
            <h2 className="text-sm font-semibold text-zinc-900">Progress</h2>
            <ul className="mt-2 space-y-2 text-xs text-zinc-600">
              {(data.activities || []).slice(0, 12).map((a: any) => (
                <li key={a.id} className="border-l-2 border-stone-200 pl-3">
                  <p className="font-medium text-zinc-800">{String(a.newStatus || a.action).replace(/_/g, " ")}</p>
                  <p>{a.message}</p>
                </li>
              ))}
            </ul>
          </div>

          <button type="button" onClick={claim} className="rounded-lg border border-stone-300 px-3 py-2 text-xs font-semibold text-zinc-800 hover:bg-stone-50">
            Link this request to my account (sign in required)
          </button>
        </div>
      )}
    </div>
  );
}

export default function TrackImportRequestPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-3xl px-4 py-12 text-sm text-zinc-500">Loading...</div>}>
      <TrackInner />
    </Suspense>
  );
}
