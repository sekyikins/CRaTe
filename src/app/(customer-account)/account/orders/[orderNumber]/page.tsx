import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Package, Truck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function CustomerOrderDetailPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?next=/account/orders");
  }

  const { orderNumber } = await params;
  const order = await prisma.order.findFirst({
    where: { orderNumber, userId: user.id },
    include: {
      items: true,
      payments: { include: { refunds: true } },
      shipments: {
        include: { trackingEvents: { orderBy: { occurredAt: "desc" } } },
      },
      returnRequests: { include: { items: true, refunds: true } },
    },
  });

  if (!order) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <Link
        href="/account"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-zinc-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to My Orders
      </Link>

      <div className="mt-4 rounded-2xl border border-stone-200 bg-white p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-4">
          <div>
            <h1 className="text-2xl font-bold text-zinc-900 flex items-center gap-2">
              <Package className="h-5 w-5" />
              Order {order.orderNumber}
            </h1>
            <p className="text-xs text-zinc-500 mt-1">
              Placed on {new Date(order.createdAt).toLocaleString()} · {order.fulfilmentMethodName}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-full bg-stone-100 px-3 py-1 text-zinc-800">
              Order: {order.orderStatus}
            </span>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-800">
              Payment: {order.paymentStatus}
            </span>
            <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-900">
              Fulfilment: {order.fulfilmentStatus}
            </span>
          </div>
        </div>

        {/* Items */}
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
            Items
          </h2>
          <ul className="mt-3 divide-y divide-stone-200 border-t border-b border-stone-200 text-sm">
            {order.items.map((item) => (
              <li key={item.id} className="py-3 flex justify-between gap-4">
                <div>
                  <p className="font-semibold text-zinc-900">{item.productName}</p>
                  <p className="text-xs text-zinc-500">
                    SKU: {item.sku} {item.variantLabel ? `· ${item.variantLabel}` : ""} · Qty {item.quantity}
                  </p>
                </div>
                <span className="font-semibold text-zinc-900">
                  {formatMoney(item.lineTotalCents, order.currency)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Totals */}
        <dl className="space-y-1.5 text-sm">
          <div className="flex justify-between text-zinc-600">
            <dt>Subtotal</dt>
            <dd>{formatMoney(order.subtotalCents, order.currency)}</dd>
          </div>
          {order.discountCents > 0 && (
            <div className="flex justify-between text-emerald-700">
              <dt>Discount</dt>
              <dd>-{formatMoney(order.discountCents, order.currency)}</dd>
            </div>
          )}
          <div className="flex justify-between text-zinc-600">
            <dt>Fulfilment</dt>
            <dd>
              {order.deliveryFeeCents === 0
                ? "Free"
                : formatMoney(order.deliveryFeeCents, order.currency)}
            </dd>
          </div>
          {order.taxCents > 0 && (
            <div className="flex justify-between text-zinc-600">
              <dt>Tax</dt>
              <dd>{formatMoney(order.taxCents, order.currency)}</dd>
            </div>
          )}
          <div className="flex justify-between border-t border-stone-200 pt-2 text-base font-bold text-zinc-900">
            <dt>Total</dt>
            <dd>{formatMoney(order.totalCents, order.currency)}</dd>
          </div>
        </dl>

        {/* Fulfilment & Tracking Timeline */}
        {order.shipments.length > 0 && (
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-700 flex items-center gap-1.5">
              <Truck className="h-4 w-4" /> Tracking &amp; Fulfilment Updates
            </h2>
            {order.shipments.map((s) => (
              <div key={s.id} className="space-y-2 text-xs">
                <p className="font-semibold text-zinc-900">
                  Status: {s.status}
                  {s.carrierName ? ` · Carrier: ${s.carrierName}` : ""}
                  {s.trackingNumber ? ` · Tracking #: ${s.trackingNumber}` : ""}
                </p>
                <ol className="space-y-1.5 border-l-2 border-stone-300 pl-3">
                  {s.trackingEvents.map((ev) => (
                    <li key={ev.id}>
                      <span className="font-semibold text-zinc-900">{ev.status}</span> —{" "}
                      <span className="text-zinc-700">{ev.description}</span>
                      <div className="text-[11px] text-zinc-400">
                        {new Date(ev.occurredAt).toLocaleString()}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
