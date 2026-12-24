import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, getOrCreateGuestCartToken } from "@/lib/auth";
import {
  getOrCreateCart,
  removeCartItem,
  updateCartItem,
} from "@/lib/services/cart";
import { handleApiError } from "@/lib/api-utils";

const updateSchema = z.object({
  quantity: z.number().int().min(0).max(99).optional(),
  variantId: z.string().nullable().optional(),
});

async function resolveCartId() {
  const user = await getCurrentUser();
  const guestToken = user ? null : await getOrCreateGuestCartToken();
  const cart = await getOrCreateCart({ userId: user?.id, guestToken });
  return cart.id;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ itemId: string }> }
) {
  try {
    const { itemId } = await context.params;
    const body = updateSchema.parse(await request.json());
    const cartId = await resolveCartId();
    const cart = await updateCartItem({
      cartId,
      cartItemId: itemId,
      quantity: body.quantity,
      variantId: body.variantId,
    });
    return NextResponse.json({ cart });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ itemId: string }> }
) {
  try {
    const { itemId } = await context.params;
    const cartId = await resolveCartId();
    const cart = await removeCartItem(cartId, itemId);
    return NextResponse.json({ cart });
  } catch (err) {
    return handleApiError(err);
  }
}
