import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Package, ArrowRight } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatMoney } from "@/lib/money";
import { getCurrentUser } from "@/lib/auth";
import { isStaffRole } from "@/lib/permissions";
import { verifyResourceToken } from "@/lib/security";

export const dynamic = "force-dynamic";

export default async function OrderConfirmationPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderNumber: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const [{ orderNumber }, { token }, user] = await Promise.all([
    params,
    searchParams,
    getCurrentUser(),
  ]);
  const order = await prisma.order.findUnique({
    where: { orderNumber },
    include: {
      items: true,
      shipments: { include: { trackingEvents: { orderBy: { occurredAt: "desc" } } } },
    },
  });

  if (!order) notFound();

  const isOwner = Boolean(user && order.userId && order.userId === user.id);
  const isStaff = Boolean(user && isStaffRole(user.role));
  const hasValidToken = verifyResourceToken("order", order.orderNumber, token);
  if (order.userId && !isOwner && !isStaff && !hasValidToken) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <div className="rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
        <div className="flex items-center gap-3 text-emerald-700">
          <CheckCircle2 className="h-8 w-8" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider">
              Order Confirmed
            </p>
            <h1 className="text-2xl font-bold text-zinc-900">
              Thank you, {order.customerName}!
            </h1>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 rounded-xl bg-stone-50 p-4 text-xs border border-stone-200">
          <div>
            <p className="text-zinc-500">Order Number</p>
            <p className="mt-1 font-bold text-zinc-900">{order.orderNumber}</p>
          </div>
          <div>
            <p className="text-zinc-500">Payment</p>
            <p className="mt-1 font-bold text-emerald-700">{order.paymentStatus}</p>
          </div>
          <div>
            <p className="text-zinc-500">Order Status</p>
            <p className="mt-1 font-bold text-zinc-900">{order.orderStatus}</p>
          </div>
          <div>
            <p className="text-zinc-500">Fulfilment</p>
            <p className="mt-1 font-bold text-zinc-900">{order.fulfilmentStatus}</p>
          </div>
        </div>

        <div className="mt-6">
          <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-900">
            Items Purchased
          </h2>
          <ul className="mt-3 divide-y divide-stone-200 border-t border-b border-stone-200 text-sm">
            {order.items.map((item) => (
              <li key={item.id} className="py-3 flex justify-between">
                <div>
                  <p className="font-medium text-zinc-900">{item.productName}</p>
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

        <dl className="mt-4 space-y-1.5 text-sm">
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
            <dt>Fulfilment ({order.fulfilmentMethodName})</dt>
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
            <dt>Total Paid</dt>
            <dd>{formatMoney(order.totalCents, order.currency)}</dd>
          </div>
        </dl>

        {order.collectionInstructions && (
          <div className="mt-6 rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900">
            <p className="font-semibold">Collection Instructions</p>
            <p className="mt-1">{order.collectionInstructions}</p>
          </div>
        )}

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/account/orders"
            className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800"
          >
            <Package className="h-4 w-4" /> View Order History
          </Link>
          <Link
            href="/shop"
            className="inline-flex items-center gap-2 rounded-xl border border-stone-300 px-5 py-2.5 text-sm font-semibold text-zinc-900 hover:bg-stone-50"
          >
            Continue Shopping <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
