"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CreditCard, CheckCircle2, XCircle, Clock, ShieldCheck } from "lucide-react";

function PaymentResultInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const orderNumber = searchParams.get("order") || searchParams.get("orderNumber") || "";
  const reference = searchParams.get("reference") || searchParams.get("trxref") || "";
  const tokenFromQuery = searchParams.get("token") || "";
  const [token, setToken] = useState(tokenFromQuery);
  const [processing, setProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    if (token || !orderNumber) return;
    try {
      const stored = sessionStorage.getItem(`crate_order_token_${orderNumber}`);
      if (stored) setToken(stored);
    } catch {}
  }, [token, orderNumber]);

  useEffect(() => {
    if (!reference || verified) return;
    let cancelled = false;
    (async () => {
      setProcessing(true);
      setStatusMessage("Verifying payment with Paystack...");
      try {
        const res = await fetch("/api/payments/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reference }),
        });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setStatusMessage(data.error || "Payment verification failed. If you were charged, contact support with your reference.");
          return;
        }
        setVerified(true);
        if (data.status === "success") {
          if (orderNumber) {
            const t = token || (typeof window !== "undefined" ? sessionStorage.getItem(`crate_order_token_${orderNumber}`) : "") || "";
            router.push(`/orders/${encodeURIComponent(orderNumber)}/confirmation${t ? `?token=${encodeURIComponent(t)}` : ""}`);
          } else {
            setStatusMessage("Payment verified successfully.");
          }
        } else {
          setStatusMessage("Payment was not successful. If no charge was made, you can try again.");
        }
      } catch {
        if (!cancelled) setStatusMessage("Could not verify payment. Please refresh or contact support.");
      } finally {
        if (!cancelled) setProcessing(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reference, verified, orderNumber, router]);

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
          failureReason: outcome === "failed" ? "Simulated payment decline" : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMessage(data.error || "Simulation is unavailable.");
        return;
      }
      if (outcome === "succeeded") {
        const t = token || (typeof window !== "undefined" ? sessionStorage.getItem(`crate_order_token_${orderNumber}`) : "") || "";
        router.push(`/orders/${encodeURIComponent(orderNumber)}/confirmation${t ? `?token=${encodeURIComponent(t)}` : ""}`);
      } else {
        setStatusMessage("Payment failed. Any reserved stock will be released by the reservation/expiry rules.");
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
            <h1 className="text-xl font-bold text-zinc-900">Payment</h1>
            <p className="text-xs text-zinc-500">
              Order {orderNumber || "Pending"} {reference ? `• Ref ${reference}` : ""}
            </p>
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 flex gap-2.5">
          <Clock className="h-4 w-4 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Stock Reserved for Your Order</p>
            <p className="mt-0.5">
              Your items are reserved during checkout. A confirmed server-side payment is required before fulfilment.
            </p>
          </div>
        </div>

        {statusMessage && (
          <div className="mt-5 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm text-zinc-800">
            {statusMessage}
          </div>
        )}

        {!reference && (
          <>
            <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 flex gap-2.5">
              <ShieldCheck className="h-4 w-4 flex-shrink-0 mt-0.5" />
              <p>
                If you were redirected from Paystack, we will verify your payment automatically. For manual payments (MoMo/bank/cash), contact CRaTe with your order number.
              </p>
            </div>
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={processing || !orderNumber}
                onClick={() => simulate("succeeded")}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                Simulate Success (Dev)
              </button>
              <button
                type="button"
                disabled={processing || !orderNumber}
                onClick={() => simulate("failed")}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-300 bg-white px-4 py-3 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
              >
                <XCircle className="h-4 w-4" />
                Simulate Failure (Dev)
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function PaymentResultPage() {
  return (
    <Suspense
      fallback={<div className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-zinc-500">Loading payment...</div>}
    >
      <PaymentResultInner />
    </Suspense>
  );
}
