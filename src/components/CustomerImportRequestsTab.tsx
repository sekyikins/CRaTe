"use client";

import Link from "next/link";
import { useState } from "react";
import { Globe, CheckCircle2, XCircle, Clock } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { formatBusinessDate } from "@/lib/ghana";

export function CustomerImportRequestsTab({
  importRequests,
  onRefresh,
}: {
  importRequests: any[];
  onRefresh: () => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const handleDecision = async (
    importRequestId: string,
    quotationId: string,
    decision: "ACCEPT" | "REJECT"
  ) => {
    setBusyId(quotationId);
    setFeedbackMsg(null);
    try {
      const res = await fetch("/api/account/import-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ importRequestId, quotationId, decision }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedbackMsg(data.error || "Could not process your response.");
        return;
      }
      setFeedbackMsg(
        decision === "ACCEPT"
          ? "Quotation accepted! Your request status has been updated."
          : "Quotation rejected."
      );
      onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-zinc-900">My Import Requests</h2>
          <p className="text-xs text-zinc-500">
            Track sourcing requests, review formal GH₵ quotations, deposits, and arrival timelines.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/import"
            className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-stone-50"
          >
            Browse Import Listings
          </Link>
          <Link
            href="/request-import"
            className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
          >
            Request a Product
          </Link>
        </div>
      </div>

      {feedbackMsg && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs font-semibold text-amber-900">
          {feedbackMsg}
        </div>
      )}

      {importRequests.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center space-y-3">
          <Globe className="mx-auto h-8 w-8 text-stone-300" />
          <p className="text-sm text-zinc-600">
            You haven&apos;t submitted any import sourcing requests yet.
          </p>
          <Link
            href="/request-import"
            className="inline-block rounded-full bg-zinc-900 px-5 py-2 text-xs font-semibold text-white"
          >
            Request a Product for Import
          </Link>
        </div>
      ) : (
        importRequests.map((req) => {
          const activeQuote = req.quotations?.find((q: any) => q.status === "SENT");
          const bal = req.balance;
          return (
            <div
              key={req.id}
              className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-stone-100 pb-3">
                <div>
                  <p className="font-bold text-zinc-900 font-mono">
                    {req.requestNumber}
                  </p>
                  <p className="text-xs text-zinc-500">
                    {req.sourceType === "ADVERTISED_LISTING"
                      ? `Import Listing: ${req.importListing?.title || "Listing"}`
                      : "Custom Sourcing Request"}{" "}
                    · Submitted {formatBusinessDate(req.submittedAt, true)}
                  </p>
                </div>
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                  {req.status.replace(/_/g, " ")}
                </span>
              </div>

              {/* Lines */}
              <ul className="space-y-1.5 text-sm">
                {req.lines?.map((l: any) => (
                  <li key={l.id} className="flex justify-between gap-3">
                    <span className="text-zinc-800">
                      {l.description} &times; {l.requestedQuantity}
                    </span>
                    <span className="text-xs text-zinc-500">
                      Confirmed: {l.confirmedQuantity} · Received: {l.receivedQuantity}
                    </span>
                  </li>
                ))}
              </ul>

              {/* Financial Balance Summary */}
              {bal && bal.totalQuotedCents > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-stone-50 p-3.5 text-xs border border-stone-200">
                  <div>
                    <p className="text-zinc-500">Quoted Total</p>
                    <p className="font-bold text-zinc-900">
                      {formatMoney(bal.totalQuotedCents, bal.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-zinc-500">Deposit Required</p>
                    <p className="font-bold text-zinc-900">
                      {formatMoney(bal.depositRequiredCents, bal.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-zinc-500">Net Paid</p>
                    <p className="font-bold text-emerald-700">
                      {formatMoney(bal.netPaidCents, bal.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-zinc-500">Outstanding</p>
                    <p className="font-bold text-amber-800">
                      {formatMoney(bal.outstandingCents, bal.currency)}
                    </p>
                  </div>
                </div>
              )}

              {/* Active Quotation Pending Customer Response */}
              {activeQuote && (
                <div className="rounded-xl border border-amber-300 bg-amber-50/60 p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap justify-between gap-2">
                    <p className="font-bold text-zinc-900 inline-flex items-center gap-1.5">
                      <Clock className="h-4 w-4 text-amber-700" />
                      Quotation {activeQuote.quotationNumber} (v{activeQuote.version}) — Action Required
                    </p>
                    <p className="text-amber-900">
                      Valid until {formatBusinessDate(activeQuote.validUntil)}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-zinc-700">
                    <span>Items: {formatMoney(activeQuote.subtotalCents, activeQuote.currency)}</span>
                    <span>Shipping: {formatMoney(activeQuote.shippingEstimateCents, activeQuote.currency)}</span>
                    <span>Clearing: {formatMoney(activeQuote.clearingEstimateCents, activeQuote.currency)}</span>
                    <span className="font-bold text-zinc-900">
                      Total: {formatMoney(activeQuote.totalCents, activeQuote.currency)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === activeQuote.id}
                      onClick={() =>
                        handleDecision(req.id, activeQuote.id, "ACCEPT")
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Accept Quotation
                    </button>
                    <button
                      type="button"
                      disabled={busyId === activeQuote.id}
                      onClick={() =>
                        handleDecision(req.id, activeQuote.id, "REJECT")
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-2 font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              )}

              {/* Activity Timeline */}
              {req.activities?.length > 0 && (
                <div className="border-t border-stone-100 pt-3 space-y-1 text-xs">
                  <p className="font-semibold text-zinc-700">Activity Timeline</p>
                  {req.activities.slice(0, 4).map((act: any) => (
                    <p key={act.id} className="text-zinc-600">
                      <span className="text-zinc-400">
                        {formatBusinessDate(act.createdAt, true)}
                      </span>{" "}
                      — {act.message}
                    </p>
                  ))}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
