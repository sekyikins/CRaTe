"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CreditCard, CheckCircle2, XCircle, Clock } from "lucide-react";

function PaymentResultInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const orderNumber = searchParams.get("order") || "";
  const [processing, setProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const simulate = async (outcome: "succeeded" | "failed") => {
    setProcessing(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/payments/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber,
          outcome,
          failureReason:
            outcome === "failed" ? "Simulated card decline" : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMessage(data.error || "Failed to process simulated payment");
        return;
      }
      if (outcome === "succeeded") {
        router.push(`/orders/${encodeURIComponent(orderNumber)}/confirmation`);
      } else {
        setStatusMessage(
          "Payment failed. Your reserved stock has been released back to inventory."
        );
      }
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <div className="rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-zinc-900 text-white flex items-center justify-center">
            <CreditCard className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-zinc-900">
              Payment Authorization
            </h1>
            <p className="text-xs text-zinc-500">
              Order {orderNumber || "Pending"} · Simulated Payment Adapter (Mock)
            </p>
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 flex gap-2.5">
          <Clock className="h-4 w-4 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Stock Reserved for Your Order</p>
            <p className="mt-0.5">
              Your items are atomically reserved. Closing this page does not
              immediately release stock—reservations are only released upon
              explicit payment failure, cancellation, or reservation expiry.
            </p>
          </div>
        </div>

        {statusMessage && (
          <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {statusMessage}
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={processing || !orderNumber}
            onClick={() => simulate("succeeded")}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            Simulate Payment Success
          </button>
          <button
            type="button"
            disabled={processing || !orderNumber}
            onClick={() => simulate("failed")}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-300 bg-white px-4 py-3 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
          >
            <XCircle className="h-4 w-4" />
            Simulate Payment Failure
          </button>
        </div>
      </div>
    </div>
  );
}

export default function PaymentResultPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-zinc-500">
          Loading payment portal...
        </div>
      }
    >
      <PaymentResultInner />
    </Suspense>
  );
}
