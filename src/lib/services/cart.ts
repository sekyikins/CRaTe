import { prisma } from "../prisma";
import { hashToken } from "../auth";
import { priceCartItems } from "./pricing";
import { releaseExpiredReservations } from "./inventory";

export async function getOrCreateCart(identity: {
  userId?: string | null;
  guestToken?: string | null;
}) {
  if (identity.userId) {
    let cart = await prisma.shoppingCart.findFirst({
      where: { userId: identity.userId },
      include: { items: true },
    });
    if (!cart) {
      cart = await prisma.shoppingCart.create({
        data: { userId: identity.userId },
        include: { items: true },
      });
    }

    // Merge guest cart into authenticated user cart if present
    if (identity.guestToken) {
      const guestHash = hashToken(identity.guestToken);
      const guestCart = await prisma.shoppingCart.findUnique({
        where: { guestTokenHash: guestHash },
        include: { items: true },
      });
      if (guestCart && guestCart.items.length > 0) {
        for (const gi of guestCart.items) {
          const existing = cart.items.find(
            (ci) => ci.productId === gi.productId && ci.variantId === gi.variantId
          );
          if (existing) {
            await prisma.cartItem.update({
              where: { id: existing.id },
              data: { quantity: existing.quantity + gi.quantity },
            });
          } else {
            await prisma.cartItem.create({
              data: {
                cartId: cart.id,
                productId: gi.productId,
                variantId: gi.variantId,
                quantity: gi.quantity,
              },
            });
          }
        }
        await prisma.shoppingCart.delete({ where: { id: guestCart.id } });
        cart = (await prisma.shoppingCart.findUnique({
          where: { id: cart.id },
          include: { items: true },
        }))!;
      }
    }
    return cart;
  }

  if (!identity.guestToken) {
    throw new Error("Guest token or authenticated user required");
  }

  const guestTokenHash = hashToken(identity.guestToken);
  let cart = await prisma.shoppingCart.findUnique({
    where: { guestTokenHash },
    include: { items: true },
  });
  if (!cart) {
    cart = await prisma.shoppingCart.create({
      data: { guestTokenHash },
      include: { items: true },
    });
  }
  return cart;
}

export async function getHydratedCart(
  cartId: string,
  options?: { fulfilmentMethodId?: string | null; countryCode?: string | null }
) {
  await releaseExpiredReservations();

  const cart = await prisma.shoppingCart.findUnique({
    where: { id: cartId },
    include: { items: { orderBy: { createdAt: "asc" } } },
  });
  if (!cart) return null;

  const priced = await priceCartItems(
    cart.items.map((i) => ({
      productId: i.productId,
      variantId: i.variantId,
      quantity: i.quantity,
    })),
    {
      discountCode: cart.discountCode,
      fulfilmentMethodId: options?.fulfilmentMethodId,
      countryCode: options?.countryCode,
    }
  );

  return {
    id: cart.id,
    discountCode: cart.discountCode,
    items: cart.items.map((ci, idx) => ({
      id: ci.id,
      ...priced.items[idx],
    })),
    currency: priced.currency,
    subtotalCents: priced.subtotalCents,
    discountCents: priced.discountCents,
    discountError: priced.discountError,
    deliveryFeeCents: priced.deliveryFeeCents,
    taxCents: priced.taxCents,
    totalCents: priced.totalCents,
    itemCount: cart.items.reduce((sum, i) => sum + i.quantity, 0),
  };
}

export async function addItemToCart(params: {
  cartId: string;
  productId: string;
  variantId?: string | null;
  quantity: number;
}) {
  if (params.quantity < 1) throw new Error("Quantity must be at least 1");

  const product = await prisma.product.findUnique({
    where: { id: params.productId },
    include: { variants: { where: { isActive: true } } },
  });
  if (!product || product.publicationStatus !== "PUBLISHED") {
    throw new Error("Product is not available for purchase");
  }
  if (product.productType === "VARIANT" && !params.variantId) {
    throw new Error("Please select a product variant");
  }

  const variantId = params.variantId ?? null;
  const existing = await prisma.cartItem.findFirst({
    where: { cartId: params.cartId, productId: params.productId, variantId },
  });

  if (existing) {
    await prisma.cartItem.update({
      where: { id: existing.id },
      data: { quantity: existing.quantity + params.quantity },
    });
  } else {
    await prisma.cartItem.create({
      data: {
        cartId: params.cartId,
        productId: params.productId,
        variantId,
        quantity: params.quantity,
      },
    });
  }

  return getHydratedCart(params.cartId);
}

export async function updateCartItem(params: {
  cartId: string;
  cartItemId: string;
  quantity?: number;
  variantId?: string | null;
}) {
  const item = await prisma.cartItem.findFirst({
    where: { id: params.cartItemId, cartId: params.cartId },
  });
  if (!item) throw new Error("Cart item not found");

  if (params.quantity !== undefined && params.quantity <= 0) {
    await prisma.cartItem.delete({ where: { id: item.id } });
  } else {
    await prisma.cartItem.update({
      where: { id: item.id },
      data: {
        ...(params.quantity !== undefined ? { quantity: params.quantity } : {}),
        ...(params.variantId !== undefined ? { variantId: params.variantId } : {}),
      },
    });
  }

  return getHydratedCart(params.cartId);
}

export async function removeCartItem(cartId: string, cartItemId: string) {
  await prisma.cartItem.deleteMany({
    where: { id: cartItemId, cartId },
  });
  return getHydratedCart(cartId);
}

export async function applyCartDiscount(cartId: string, code: string | null) {
  await prisma.shoppingCart.update({
    where: { id: cartId },
    data: { discountCode: code ? code.trim().toUpperCase() : null },
  });
  return getHydratedCart(cartId);
}
