import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { isStaffRole } from "@/lib/permissions";
import {
  BatchTimeline,
  type TimelineStep,
} from "@/components/storefront/BatchTimeline";
import { HomeTrackingBar } from "@/components/storefront/HomeTrackingBar";

export const dynamic = "force-dynamic";

export default async function TrackOrderPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string }>;
}) {
  const [{ ref }, user] = await Promise.all([searchParams, getCurrentUser()]);
  const queryRef = ref?.trim().toUpperCase() || "";

  if (!queryRef) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 sm:px-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6B6B66]">
          Order &amp; Import Tracking
        </p>
        <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight text-ink">
          Track Your Order
        </h1>
        <p className="mt-3 text-sm text-[#6B6B66]">
          Enter your order reference (`CRT-...`) or import request reference
          (`IMP-...`). For privacy, full timelines require signing in to the
          owning CRaTe account.
        </p>
        <HomeTrackingBar />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <div className="border border-hairline bg-white p-10 space-y-4">
          <Lock className="mx-auto h-6 w-6 text-ink" strokeWidth={1.5} />
          <h1 className="font-display text-xl font-bold uppercase tracking-tight text-ink">
            Sign In to View {queryRef}
          </h1>
          <p className="text-sm text-[#6B6B66]">
            To protect customer privacy, order and import tracking details are
            only displayed to the authenticated account owner.
          </p>
          <Link
            href={`/login?next=${encodeURIComponent(`/track?ref=${queryRef}`)}`}
            className="inline-block bg-ink px-6 py-3 text-xs font-semibold uppercase tracking-widest text-white"
          >
            Sign In to Track
          </Link>
        </div>
      </div>
    );
  }

  const staff = isStaffRole(user.role);

  // Check ready-stock order first
  const order = await prisma.order.findFirst({
    where: {
      orderNumber: queryRef,
      ...(staff ? {} : { userId: user.id }),
    },
    include: {
      shipments: {
        include: { trackingEvents: { orderBy: { occurredAt: "asc" } } },
      },
    },
  });

  if (order) {
    const events = order.shipments.flatMap((s) => s.trackingEvents);
    const steps: TimelineStep[] = [
      {
        key: "placed",
        label: "Order Received",
        timestamp: order.createdAt.toISOString(),
        state: "completed",
      },
      {
        key: "paid",
        label: "Payment Confirmed",
        timestamp: order.paidAt ? order.paidAt.toISOString() : null,
        state: order.paymentStatus === "PAID" ? "completed" : "current",
      },
      ...events.map((ev) => ({
        key: ev.id,
        label: ev.status.replace(/_/g, " "),
        timestamp: ev.occurredAt.toISOString(),
        description: ev.description,
        state: "completed" as const,
      })),
    ];

    return (
      <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <Link
          href="/account"
          className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#6B6B66] hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Account
        </Link>
        <div className="mt-6 border border-hairline bg-white p-8 space-y-6">
          <div className="flex flex-wrap justify-between gap-2 border-b border-hairline pb-4">
            <div>
              <p className="text-[11px] uppercase tracking-widest text-[#6B6B66]">
                Ready-Stock Order
              </p>
              <h1 className="text-2xl font-bold text-ink font-mono">
                {order.orderNumber}
              </h1>
            </div>
            <span className="self-start bg-ink px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-white">
              {order.fulfilmentStatus}
            </span>
          </div>
          <BatchTimeline steps={steps} />
        </div>
      </div>
    );
  }

  // Check import request next
  const importReq = await prisma.importRequest.findFirst({
    where: {
      requestNumber: queryRef,
      ...(staff ? {} : { customerId: user.id }),
    },
    include: {
      activities: { orderBy: { createdAt: "asc" } },
    },
  });

  if (importReq) {
    const steps: TimelineStep[] = importReq.activities.map((a, idx) => ({
      key: a.id,
      label: a.action.replace(/_/g, " "),
      timestamp: a.createdAt.toISOString(),
      description: a.message,
      state:
        idx === importReq.activities.length - 1 ? "current" : "completed",
    }));

    return (
      <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <Link
          href="/account"
          className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#6B6B66] hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Account
        </Link>
        <div className="mt-6 border border-hairline bg-white p-8 space-y-6">
          <div className="flex flex-wrap justify-between gap-2 border-b border-hairline pb-4">
            <div>
              <p className="text-[11px] uppercase tracking-widest text-preorder">
                Import Sourcing Request
              </p>
              <h1 className="text-2xl font-bold text-ink font-mono">
                {importReq.requestNumber}
              </h1>
            </div>
            <span className="self-start border border-preorder bg-amber-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-preorder">
              {importReq.status.replace(/_/g, " ")}
            </span>
          </div>
          <BatchTimeline steps={steps} />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <div className="border border-hairline bg-white p-10 space-y-4">
        <h1 className="font-display text-xl font-bold text-ink">
          No Matching Record Found
        </h1>
        <p className="text-sm text-[#6B6B66]">
          We could not find an order or import request matching{" "}
          <span className="font-mono text-ink">{queryRef}</span> on your
          account.
        </p>
        <Link
          href="/track"
          className="inline-block border border-ink px-6 py-2.5 text-xs font-semibold uppercase tracking-widest text-ink"
        >
          Try Another Reference
        </Link>
      </div>
    </div>
  );
}
