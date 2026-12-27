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
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to My Orders
      </Link>

      <div className="mt-4 rounded-none border border-border bg-white p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
              <Package className="h-5 w-5" />
              Order {order.orderNumber}
            </h1>
            <p className="text-xs text-muted-foreground mt-1">
              Placed on {new Date(order.createdAt).toLocaleString()} · {order.fulfilmentMethodName}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-none bg-secondary px-3 py-1 text-foreground">
              Order: {order.orderStatus}
            </span>
            <span className="rounded-none bg-emerald-50 px-3 py-1 text-stock">
              Payment: {order.paymentStatus}
            </span>
            <span className="rounded-none bg-amber-50 px-3 py-1 text-preorder">
              Fulfilment: {order.fulfilmentStatus}
            </span>
          </div>
        </div>

        {/* Items */}
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Items
          </h2>
          <ul className="mt-3 divide-y divide-border border-t border-b border-border text-sm">
            {order.items.map((item) => (
              <li key={item.id} className="py-3 flex justify-between gap-4">
                <div>
                  <p className="font-semibold text-foreground">{item.productName}</p>
                  <p className="text-xs text-muted-foreground">
                    SKU: {item.sku} {item.variantLabel ? `· ${item.variantLabel}` : ""} · Qty {item.quantity}
                  </p>
                </div>
                <span className="font-semibold text-foreground">
                  {formatMoney(item.lineTotalCents, order.currency)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Totals */}
        <dl className="space-y-1.5 text-sm">
          <div className="flex justify-between text-muted-foreground">
            <dt>Subtotal</dt>
            <dd>{formatMoney(order.subtotalCents, order.currency)}</dd>
          </div>
          {order.discountCents > 0 && (
            <div className="flex justify-between text-stock">
              <dt>Discount</dt>
              <dd>-{formatMoney(order.discountCents, order.currency)}</dd>
            </div>
          )}
          <div className="flex justify-between text-muted-foreground">
            <dt>Fulfilment</dt>
            <dd>
              {order.deliveryFeeCents === 0
                ? "Free"
                : formatMoney(order.deliveryFeeCents, order.currency)}
            </dd>
          </div>
          {order.taxCents > 0 && (
            <div className="flex justify-between text-muted-foreground">
              <dt>Tax</dt>
              <dd>{formatMoney(order.taxCents, order.currency)}</dd>
            </div>
          )}
          <div className="flex justify-between border-t border-border pt-2 text-base font-bold text-foreground">
            <dt>Total</dt>
            <dd>{formatMoney(order.totalCents, order.currency)}</dd>
          </div>
        </dl>

        {/* Fulfilment & Tracking Timeline */}
        {order.shipments.length > 0 && (
          <div className="rounded-none border border-border bg-background p-4 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
              <Truck className="h-4 w-4" /> Tracking &amp; Fulfilment Updates
            </h2>
            {order.shipments.map((s) => (
              <div key={s.id} className="space-y-2 text-xs">
                <p className="font-semibold text-foreground">
                  Status: {s.status}
                  {s.carrierName ? ` · Carrier: ${s.carrierName}` : ""}
                  {s.trackingNumber ? ` · Tracking #: ${s.trackingNumber}` : ""}
                </p>
                <ol className="space-y-1.5 border-l-2 border-border pl-3">
                  {s.trackingEvents.map((ev) => (
                    <li key={ev.id}>
                      <span className="font-semibold text-foreground">{ev.status}</span> —{" "}
                      <span className="text-foreground">{ev.description}</span>
                      <div className="text-[11px] text-muted-foreground">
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
