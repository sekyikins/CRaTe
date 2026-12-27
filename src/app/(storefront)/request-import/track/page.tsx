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
      <h1 className="text-3xl font-bold tracking-tight text-foreground">Track Import Request</h1>
      <p className="mt-2 text-sm text-muted-foreground">Enter your request reference and tracking token (shown after submission).</p>

      <form onSubmit={lookup} className="mt-6 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <input value={requestNumber} onChange={(e) => setRequestNumber(e.target.value)} placeholder="Request reference (e.g. IMP-...)" className="rounded-none border border-border px-3 py-2 text-sm" required />
        <input value={accessToken} onChange={(e) => setAccessToken(e.target.value)} placeholder="Tracking token" className="rounded-none border border-border px-3 py-2 text-sm" required />
        <button disabled={loading} className="rounded-none bg-foreground px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{loading ? "Checking..." : "Track"}</button>
      </form>

      {error && <p className="mt-4 rounded-none border border-destructive/30 bg-red-50 px-3 py-2 text-sm text-destructive">{error}</p>}
      {claimMsg && <p className="mt-4 rounded-none border border-preorder/30 bg-amber-50 px-3 py-2 text-sm text-preorder">{claimMsg}</p>}

      {data && (
        <div className="mt-6 rounded-none border border-border bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-mono font-bold text-foreground">{data.requestNumber}</p>
              <p className="text-xs text-muted-foreground">{data.sourceType === "ADVERTISED_LISTING" ? `Listing: ${data.importListing?.title || ""}` : "Custom sourcing request"}</p>
            </div>
            <span className="rounded-none bg-amber-100 px-3 py-1 text-xs font-bold text-preorder">{String(data.status).replace(/_/g, " ")}</span>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-foreground">Requested items</h2>
            <ul className="mt-2 space-y-1 text-sm text-foreground">
              {(data.lines || []).map((l: any) => (
                <li key={l.id}>• {l.description} <span className="text-muted-foreground">(Qty {l.requestedQuantity})</span></li>
              ))}
            </ul>
          </div>

          {data.balance && (
            <div className="rounded-none bg-background border border-border p-4 text-sm">
              <p><strong>Total quoted:</strong> {formatMoney(data.balance.totalQuotedCents, data.balance.currency)}</p>
              <p><strong>Paid:</strong> {formatMoney(data.balance.netPaidCents, data.balance.currency)}</p>
              <p><strong>Outstanding:</strong> {formatMoney(data.balance.outstandingCents, data.balance.currency)}</p>
            </div>
          )}

          {data.quotations?.[0] && (
            <div className="text-sm text-foreground">
              <p className="font-semibold text-foreground">Latest quotation</p>
              <p>{data.quotations[0].quotationNumber} • {data.quotations[0].status} • {formatMoney(data.quotations[0].totalCents, data.quotations[0].currency)}</p>
            </div>
          )}

          <div>
            <h2 className="text-sm font-semibold text-foreground">Progress</h2>
            <ul className="mt-2 space-y-2 text-xs text-muted-foreground">
              {(data.activities || []).slice(0, 12).map((a: any) => (
                <li key={a.id} className="border-l-2 border-border pl-3">
                  <p className="font-medium text-foreground">{String(a.newStatus || a.action).replace(/_/g, " ")}</p>
                  <p>{a.message}</p>
                </li>
              ))}
            </ul>
          </div>

          <button type="button" onClick={claim} className="rounded-none border border-border px-3 py-2 text-xs font-semibold text-foreground hover:bg-background">
            Link this request to my account (sign in required)
          </button>
        </div>
      )}
    </div>
  );
}

export default function TrackImportRequestPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-3xl px-4 py-12 text-sm text-muted-foreground">Loading...</div>}>
      <TrackInner />
    </Suspense>
  );
}
