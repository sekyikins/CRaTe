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
          <h2 className="text-xl font-bold text-foreground">My Import Requests</h2>
          <p className="text-xs text-muted-foreground">
            Track sourcing requests, review formal GH₵ quotations, deposits, and arrival timelines.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/import"
            className="rounded-none border border-border bg-white px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-background"
          >
            Browse Import Listings
          </Link>
          <Link
            href="/request-import"
            className="rounded-none bg-foreground px-3 py-1.5 text-xs font-semibold text-white hover:bg-foreground/90"
          >
            Request a Product
          </Link>
        </div>
      </div>

      {feedbackMsg && (
        <div className="rounded-none bg-amber-50 border border-preorder/30 px-4 py-2.5 text-xs font-semibold text-preorder">
          {feedbackMsg}
        </div>
      )}

      {importRequests.length === 0 ? (
        <div className="rounded-none border border-border bg-white p-10 text-center space-y-3">
          <Globe className="mx-auto h-8 w-8 text-border" />
          <p className="text-sm text-muted-foreground">
            You haven&apos;t submitted any import sourcing requests yet.
          </p>
          <Link
            href="/request-import"
            className="inline-block rounded-none bg-foreground px-5 py-2 text-xs font-semibold text-white"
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
              className="rounded-none border border-border bg-white p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
                <div>
                  <p className="font-bold text-foreground font-mono">
                    {req.requestNumber}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {req.sourceType === "ADVERTISED_LISTING"
                      ? `Import Listing: ${req.importListing?.title || "Listing"}`
                      : "Custom Sourcing Request"}{" "}
                    · Submitted {formatBusinessDate(req.submittedAt, true)}
                  </p>
                </div>
                <span className="rounded-none bg-amber-100 px-3 py-1 text-xs font-bold text-preorder">
                  {req.status.replace(/_/g, " ")}
                </span>
              </div>

              {/* Lines */}
              <ul className="space-y-1.5 text-sm">
                {req.lines?.map((l: any) => (
                  <li key={l.id} className="flex justify-between gap-3">
                    <span className="text-foreground">
                      {l.description} &times; {l.requestedQuantity}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Confirmed: {l.confirmedQuantity} · Received: {l.receivedQuantity}
                    </span>
                  </li>
                ))}
              </ul>

              {/* Financial Balance Summary */}
              {bal && bal.totalQuotedCents > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-none bg-background p-3.5 text-xs border border-border">
                  <div>
                    <p className="text-muted-foreground">Quoted Total</p>
                    <p className="font-bold text-foreground">
                      {formatMoney(bal.totalQuotedCents, bal.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Deposit Required</p>
                    <p className="font-bold text-foreground">
                      {formatMoney(bal.depositRequiredCents, bal.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Net Paid</p>
                    <p className="font-bold text-stock">
                      {formatMoney(bal.netPaidCents, bal.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Outstanding</p>
                    <p className="font-bold text-preorder">
                      {formatMoney(bal.outstandingCents, bal.currency)}
                    </p>
                  </div>
                </div>
              )}

              {/* Active Quotation Pending Customer Response */}
              {activeQuote && (
                <div className="rounded-none border border-preorder/40 bg-amber-50/60 p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap justify-between gap-2">
                    <p className="font-bold text-foreground inline-flex items-center gap-1.5">
                      <Clock className="h-4 w-4 text-preorder" />
                      Quotation {activeQuote.quotationNumber} (v{activeQuote.version}) — Action Required
                    </p>
                    <p className="text-preorder">
                      Valid until {formatBusinessDate(activeQuote.validUntil)}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-foreground">
                    <span>Items: {formatMoney(activeQuote.subtotalCents, activeQuote.currency)}</span>
                    <span>Shipping: {formatMoney(activeQuote.shippingEstimateCents, activeQuote.currency)}</span>
                    <span>Clearing: {formatMoney(activeQuote.clearingEstimateCents, activeQuote.currency)}</span>
                    <span className="font-bold text-foreground">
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
                      className="inline-flex items-center gap-1.5 rounded-none bg-stock px-3.5 py-2 font-semibold text-white hover:bg-stock/90 disabled:opacity-50"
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
                      className="inline-flex items-center gap-1.5 rounded-none border border-destructive/40 bg-white px-3.5 py-2 font-semibold text-destructive hover:bg-red-50 disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              )}

              {/* Activity Timeline */}
              {req.activities?.length > 0 && (
                <div className="border-t border-border pt-3 space-y-1 text-xs">
                  <p className="font-semibold text-foreground">Activity Timeline</p>
                  {req.activities.slice(0, 4).map((act: any) => (
                    <p key={act.id} className="text-muted-foreground">
                      <span className="text-muted-foreground">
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
