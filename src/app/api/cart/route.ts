import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, getOrCreateGuestCartToken } from "@/lib/auth";
import {
  addItemToCart,
  applyCartDiscount,
  getHydratedCart,
  getOrCreateCart,
} from "@/lib/services/cart";
import { handleApiError } from "@/lib/api-utils";

const addItemSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().nullable().optional(),
  quantity: z.number().int().min(1).max(99).default(1),
});

const patchCartSchema = z.object({
  discountCode: z.string().nullable(),
});

async function resolveCartId() {
  const user = await getCurrentUser();
  const guestToken = user ? null : await getOrCreateGuestCartToken();
  const cart = await getOrCreateCart({ userId: user?.id, guestToken });
  return cart.id;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const fulfilmentMethodId = searchParams.get("fulfilmentMethodId");
    const countryCode = searchParams.get("countryCode");
    const cartId = await resolveCartId();
    const cart = await getHydratedCart(cartId, {
      fulfilmentMethodId,
      countryCode,
    });
    return NextResponse.json({ cart });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const body = addItemSchema.parse(await request.json());
    const cartId = await resolveCartId();
    const cart = await addItemToCart({
      cartId,
      productId: body.productId,
      variantId: body.variantId ?? null,
      quantity: body.quantity,
    });
    return NextResponse.json({ cart }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const body = patchCartSchema.parse(await request.json());
    const cartId = await resolveCartId();
    const cart = await applyCartDiscount(cartId, body.discountCode);
    return NextResponse.json({ cart });
  } catch (err) {
    return handleApiError(err);
  }
}
