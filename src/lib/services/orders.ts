import crypto from "crypto";
import { prisma } from "../prisma";
import { getStoreConfig } from "../config";
import { priceCartItems } from "./pricing";
import {
  getOrCreateInventoryItem,
  releaseReservationsForOrder,
  reserveStockForOrder,
} from "./inventory";
import { getActivePaymentProvider, initiatePaymentForOrder } from "./payments";

export interface CheckoutInput {
  userId?: string | null;
  guestEmail?: string | null;
  cartId?: string | null;
  items?: Array<{ productId: string; variantId?: string | null; quantity: number }>;
  customerName: string;
  customerPhone?: string | null;
  billingAddress?: Record<string, unknown> | null;
  deliveryAddress?: {
    recipientName?: string;
    line1: string;
    line2?: string;
    city: string;
    stateProvince?: string;
    postalCode: string;
    countryCode: string;
  } | null;
  fulfilmentMethodId: string;
  discountCode?: string | null;
  notes?: string | null;
  paymentProvider?: string;
}

function generateOrderNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `CRT-${datePart}-${randPart}`;
}

export async function createOrderFromCheckout(input: CheckoutInput) {
  const config = await getStoreConfig();

  if (!input.userId && !config.guestCheckoutEnabled) {
    throw new Error("Guest checkout is currently disabled. Please sign in to place an order.");
  }
  if (!input.userId && !input.guestEmail) {
    throw new Error("Customer email is required for guest checkout.");
  }

  // Load items from cart if cartId provided, otherwise from explicit items
  let rawItems: Array<{ productId: string; variantId: string | null; quantity: number }> = [];
  if (input.cartId) {
    const cart = await prisma.shoppingCart.findUnique({
      where: { id: input.cartId },
      include: { items: true },
    });
    if (!cart || cart.items.length === 0) {
      throw new Error("Shopping cart is empty");
    }
    rawItems = cart.items.map((i) => ({
      productId: i.productId,
      variantId: i.variantId,
      quantity: i.quantity,
    }));
  } else if (input.items && input.items.length > 0) {
    rawItems = input.items.map((i) => ({
      productId: i.productId,
      variantId: i.variantId ?? null,
      quantity: i.quantity,
    }));
  } else {
    throw new Error("No items provided for checkout");
  }

  // Verify fulfilment method against store settings
  const method = await prisma.fulfilmentMethod.findUnique({
    where: { id: input.fulfilmentMethodId },
  });
  if (!method || !method.isEnabled) {
    throw new Error("Selected fulfilment method is not available");
  }
  if (method.fulfilmentType === "DELIVERY" && !config.deliveryEnabled) {
    throw new Error("Delivery is not currently enabled");
  }
  if (method.fulfilmentType === "COLLECTION" && !config.collectionEnabled) {
    throw new Error("Collection is not currently enabled");
  }
  if (method.fulfilmentType === "DELIVERY" && !input.deliveryAddress?.line1) {
    throw new Error("Delivery address is required for delivery orders");
  }

  // Authoritative server-side price, availability, discount, and delivery calculation
  const pricing = await priceCartItems(rawItems, {
    discountCode: input.discountCode,
    fulfilmentMethodId: method.id,
    countryCode: input.deliveryAddress?.countryCode,
  });

  const unavailable = pricing.items.find((i) => !i.isPurchasable);
  if (unavailable) {
    throw new Error(
      `${unavailable.productName}: ${unavailable.unavailableReason || "Unavailable"}`
    );
  }

  const orderNumber = generateOrderNumber();

  // Atomically create Order + OrderItems + Reserve Stock
  const order = await prisma.$transaction(async (tx) => {
    const createdOrder = await tx.order.create({
      data: {
        orderNumber,
        userId: input.userId ?? null,
        guestEmail: input.guestEmail ?? null,
        customerName: input.customerName,
        customerPhone: input.customerPhone ?? null,
        billingAddressJson: input.billingAddress
          ? JSON.stringify(input.billingAddress)
          : null,
        fulfilmentType: method.fulfilmentType,
        fulfilmentMethodId: method.id,
        fulfilmentMethodName: method.name,
        fulfilmentDestinationJson:
          method.fulfilmentType === "COLLECTION"
            ? method.collectionLocationJson
            : JSON.stringify(input.deliveryAddress),
        collectionInstructions:
          method.fulfilmentType === "COLLECTION"
            ? method.collectionInstructions
            : null,
        subtotalCents: pricing.subtotalCents,
        discountCents: pricing.discountCents,
        deliveryFeeCents: pricing.deliveryFeeCents,
        taxCents: pricing.taxCents,
        totalCents: pricing.totalCents,
        currency: pricing.currency,
        discountCodeId: pricing.discountCodeId,
        discountCodeSnapshot: pricing.discountCode,
        orderStatus: "PENDING_PAYMENT",
        paymentStatus: "PENDING",
        fulfilmentStatus: "UNFULFILLED",
        notes: input.notes ?? null,
        items: {
          create: pricing.items.map((item) => ({
            productId: item.productId,
            variantId: item.variantId,
            productName: item.productName,
            sku: item.sku,
            variantLabel: item.variantLabel,
            imageUrl: item.imageUrl,
            quantity: item.quantity,
            unitPriceCents: item.unitPriceCents,
            discountCents: 0,
            lineTotalCents: item.lineTotalCents,
          })),
        },
      },
      include: { items: true },
    });

    await reserveStockForOrder(tx, {
      orderId: createdOrder.id,
      cartId: input.cartId,
      ttlMinutes: config.reservationTtlMinutes,
      allowPreorder: config.preordersEnabled,
      items: pricing.items.map((i) => ({
        productId: i.productId,
        variantId: i.variantId,
        quantity: i.quantity,
        label: i.variantLabel ? `${i.productName} (${i.variantLabel})` : i.productName,
        preorderEnabled: i.preorderEnabled,
      })),
    });

    if (pricing.discountCodeId) {
      await tx.discountCode.update({
        where: { id: pricing.discountCodeId },
        data: { usedCount: { increment: 1 } },
      });
    }

    if (input.cartId) {
      await tx.cartItem.deleteMany({ where: { cartId: input.cartId } });
      await tx.shoppingCart.update({
        where: { id: input.cartId },
        data: { discountCode: null },
      });
    }

    return createdOrder;
  });

  // Initiate payment transaction via active PaymentProvider
  const payment = await initiatePaymentForOrder(order.id, input.paymentProvider);

  return { order, payment };
}

/**
 * Cancels an order accounting for order progress, payment status, and inventory reservations.
 */
export async function cancelOrder(params: {
  orderId: string;
  reason: string;
  actorId?: string | null;
  actorType?: "ADMIN" | "CUSTOMER" | "SYSTEM";
}) {
  const order = await prisma.order.findUnique({
    where: { id: params.orderId },
    include: {
      items: true,
      payments: { orderBy: { createdAt: "desc" } },
      shipments: true,
    },
  });

  if (!order) throw new Error("Order not found");
  if (order.orderStatus === "CANCELLED") {
    throw new Error("Order is already cancelled");
  }
  if (
    ["DISPATCHED", "OUT_FOR_DELIVERY", "DELIVERED", "COLLECTED"].includes(
      order.fulfilmentStatus
    )
  ) {
    throw new Error(
      "Order has already been dispatched or delivered; please submit a return request instead."
    );
  }

  // If paid, issue refund via payment adapter first
  let refundRecord = null;
  const succeededPayment = order.payments.find((p) => p.status === "SUCCEEDED");
  if (order.paymentStatus === "PAID" && succeededPayment?.providerRef) {
    const provider = await getActivePaymentProvider(succeededPayment.provider);
    const refundRes = await provider.refundPayment({
      providerRef: succeededPayment.providerRef,
      amountCents: succeededPayment.amountCents,
      currency: succeededPayment.currency,
      reason: params.reason,
    });
    if (refundRes.status !== "SUCCEEDED") {
      throw new Error(refundRes.failureReason || "Refund failed during order cancellation");
    }

    refundRecord = await prisma.refundRecord.create({
      data: {
        paymentTransactionId: succeededPayment.id,
        provider: succeededPayment.provider,
        providerRefundRef: refundRes.providerRefundRef,
        amountCents: succeededPayment.amountCents,
        currency: succeededPayment.currency,
        status: "SUCCEEDED",
        reason: `Order cancelled: ${params.reason}`,
        processedByUserId: params.actorId ?? null,
      },
    });
  }

  const updatedOrder = await prisma.$transaction(async (tx) => {
    // 1. Release any ACTIVE reservations
    await releaseReservationsForOrder(tx, {
      orderId: order.id,
      reason: `Order cancelled: ${params.reason}`,
      actorType: params.actorType || "ADMIN",
      actorId: params.actorId ?? null,
    });

    // 2. If stock was already converted to SOLD (paid order cancelled before dispatch), restock explicitly
    if (order.paymentStatus === "PAID") {
      for (const item of order.items) {
        if (!item.productId) continue;
        const inv = await getOrCreateInventoryItem(tx, item.productId, item.variantId);
        const prevStock = inv.stockQty;
        const newStock = inv.stockQty + item.quantity;
        await tx.inventoryItem.update({
          where: { id: inv.id },
          data: {
            stockQty: newStock,
            soldQty: Math.max(0, inv.soldQty - item.quantity),
          },
        });
        await tx.inventoryMovement.create({
          data: {
            inventoryItemId: inv.id,
            movementType: "RELEASE",
            previousQty: prevStock,
            adjustmentQty: item.quantity,
            resultingQty: newStock,
            reason: `Pre-dispatch cancellation restock (${order.orderNumber}): ${params.reason}`,
            actorType: params.actorType || "ADMIN",
            actorId: params.actorId ?? null,
            orderId: order.id,
          },
        });
      }
    }

    // 3. Cancel active shipments
    await tx.fulfilmentShipment.updateMany({
      where: {
        orderId: order.id,
        status: { notIn: ["CANCELLED", "DELIVERED", "COLLECTED"] },
      },
      data: { status: "CANCELLED" },
    });

    if (succeededPayment && refundRecord) {
      await tx.paymentTransaction.update({
        where: { id: succeededPayment.id },
        data: { status: "REFUNDED" },
      });
    }

    const cancelled = await tx.order.update({
      where: { id: order.id },
      data: {
        orderStatus: "CANCELLED",
        fulfilmentStatus: "CANCELLED",
        paymentStatus: refundRecord ? "REFUNDED" : order.paymentStatus,
        cancelledAt: new Date(),
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: params.actorId ?? null,
        action: "ORDER_CANCELLED",
        entityType: "Order",
        entityId: order.id,
        detailsJson: JSON.stringify({
          orderNumber: order.orderNumber,
          reason: params.reason,
          refunded: Boolean(refundRecord),
        }),
      },
    });

    return cancelled;
  });

  return { order: updatedOrder, refund: refundRecord };
}
