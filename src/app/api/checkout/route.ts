import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, getGuestCartToken } from "@/lib/auth";
import { getOrCreateCart } from "@/lib/services/cart";
import { createOrderFromCheckout } from "@/lib/services/orders";
import { handleApiError } from "@/lib/api-utils";
import { signResourceToken } from "@/lib/security";

const checkoutSchema = z.object({
  customerName: z.string().min(2),
  guestEmail: z.string().email().optional().nullable(),
  customerPhone: z.string().optional().nullable(),
  fulfilmentMethodId: z.string().min(1),
  deliveryAddress: z
    .object({
      recipientName: z.string().optional(),
      line1: z.string().min(2),
      line2: z.string().optional(),
      city: z.string().min(1),
      stateProvince: z.string().optional(),
      postalCode: z.string().min(2),
      countryCode: z.string().min(2).max(3),
    })
    .nullable()
    .optional(),
  billingAddress: z.record(z.unknown()).nullable().optional(),
  discountCode: z.string().nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});

export async function POST(request: Request) {
  try {
    const body = checkoutSchema.parse(await request.json());
    const user = await getCurrentUser();
    const guestToken = await getGuestCartToken();
    const cart = await getOrCreateCart({ userId: user?.id, guestToken });

    const result = await createOrderFromCheckout({
      userId: user?.id ?? null,
      guestEmail: user ? user.email : body.guestEmail,
      cartId: cart.id,
      customerName: body.customerName,
      customerPhone: body.customerPhone,
      fulfilmentMethodId: body.fulfilmentMethodId,
      deliveryAddress: body.deliveryAddress ?? null,
      billingAddress: body.billingAddress ?? null,
      discountCode: body.discountCode ?? cart.discountCode,
      notes: body.notes,
    });

    return NextResponse.json(
      {
        order: result.order,
        payment: result.payment.transaction,
        initiation: result.payment.initiation,
        confirmationToken: signResourceToken("order", result.order.orderNumber),
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
