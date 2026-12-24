import crypto from "crypto";
import { prisma } from "../prisma";
import { getStoreConfig } from "../config";
import { inspectAndRestockReturnItem } from "./inventory";
import { getActivePaymentProvider } from "./payments";

function generateReturnNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const rand = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `RET-${datePart}-${rand}`;
}

export async function createReturnRequest(params: {
  orderId: string;
  userId?: string | null;
  guestEmail?: string | null;
  requestType?: "RETURN" | "EXCHANGE";
  reason: string;
  customerNotes?: string;
  evidenceUrls?: string[];
  items: Array<{ orderItemId: string; quantity: number }>;
}) {
  const config = await getStoreConfig();
  const reqType = params.requestType || "RETURN";
  if (reqType === "EXCHANGE" && !config.exchangesEnabled) {
    throw new Error("Exchanges are not currently enabled");
  }

  const order = await prisma.order.findUnique({
    where: { id: params.orderId },
    include: { items: true },
  });
  if (!order) throw new Error("Order not found");

  // Enforce ownership
  if (params.userId && order.userId && order.userId !== params.userId) {
    throw new Error("You do not have access to this order");
  }

  if (order.paymentStatus !== "PAID" && order.paymentStatus !== "PARTIALLY_REFUNDED") {
    throw new Error("Returns can only be requested for paid orders");
  }

  if (!params.items.length) {
    throw new Error("Select at least one item to return");
  }

  for (const reqItem of params.items) {
    const orderItem = order.items.find((i) => i.id === reqItem.orderItemId);
    if (!orderItem) throw new Error("Order item not found on this order");
    if (reqItem.quantity < 1 || reqItem.quantity > orderItem.quantity) {
      throw new Error(`Invalid return quantity for ${orderItem.productName}`);
    }
  }

  const created = await prisma.returnRequest.create({
    data: {
      returnNumber: generateReturnNumber(),
      orderId: order.id,
      userId: params.userId ?? order.userId,
      guestEmail: params.guestEmail ?? order.guestEmail,
      requestType: reqType,
      status: "REQUESTED",
      reason: params.reason,
      customerNotes: params.customerNotes ?? null,
      evidenceUrlsJson: params.evidenceUrls
        ? JSON.stringify(params.evidenceUrls)
        : null,
      items: {
        create: params.items.map((i) => ({
          orderItemId: i.orderItemId,
          quantity: i.quantity,
          condition: "UNINSPECTED",
          restockDecision: "PENDING",
        })),
      },
    },
    include: { items: { include: { orderItem: true } } },
  });

  if (order.userId || order.guestEmail) {
    await prisma.notification.create({
      data: {
        userId: order.userId,
        email: order.guestEmail,
        type: "RETURN_UPDATED",
        title: `Return request ${created.returnNumber} submitted`,
        message: `We have received your ${reqType.toLowerCase()} request for order ${order.orderNumber}.`,
        linkUrl: "/account/returns",
      },
    });
  }

  return created;
}

export async function reviewReturnRequest(params: {
  returnRequestId: string;
  decision: "APPROVED" | "REJECTED" | "RECEIVED";
  adminNotes?: string;
  reviewerUserId?: string | null;
}) {
  const existing = await prisma.returnRequest.findUnique({
    where: { id: params.returnRequestId },
    include: { order: true },
  });
  if (!existing) throw new Error("Return request not found");

  const updated = await prisma.returnRequest.update({
    where: { id: existing.id },
    data: {
      status: params.decision,
      adminNotes: params.adminNotes ?? existing.adminNotes,
      reviewedByUserId: params.reviewerUserId ?? existing.reviewedByUserId,
      reviewedAt: new Date(),
    },
    include: { items: { include: { orderItem: true } }, refunds: true },
  });

  if (existing.userId || existing.guestEmail) {
    await prisma.notification.create({
      data: {
        userId: existing.userId,
        email: existing.guestEmail,
        type: "RETURN_UPDATED",
        title: `Return ${existing.returnNumber} — ${params.decision}`,
        message:
          params.adminNotes ||
          `Your return request status has been updated to ${params.decision}.`,
        linkUrl: "/account/returns",
      },
    });
  }

  return updated;
}

export async function inspectReturnItemAndUpdateRequest(params: {
  returnItemId: string;
  condition: "LIKE_NEW" | "OPENED" | "DAMAGED" | "DEFECTIVE";
  restockDecision: "RESTOCKED" | "DAMAGED" | "DISCARDED";
  inspectionNotes?: string;
  inspectedByUserId?: string | null;
}) {
  const updatedItem = await inspectAndRestockReturnItem(params);

  const allItems = await prisma.returnItem.findMany({
    where: { returnRequestId: updatedItem.returnRequestId },
  });
  const allInspected = allItems.every((i) => i.restockDecision !== "PENDING");

  if (allInspected) {
    await prisma.returnRequest.update({
      where: { id: updatedItem.returnRequestId },
      data: { status: "INSPECTED" },
    });
  }

  return updatedItem;
}

export async function processReturnRefund(params: {
  returnRequestId: string;
  amountCents?: number;
  reason?: string;
  processedByUserId?: string | null;
}) {
  const returnReq = await prisma.returnRequest.findUnique({
    where: { id: params.returnRequestId },
    include: {
      items: { include: { orderItem: true } },
      order: {
        include: {
          payments: {
            where: { status: { in: ["SUCCEEDED", "PARTIALLY_REFUNDED"] } },
            orderBy: { createdAt: "desc" },
          },
        },
      },
      refunds: true,
    },
  });

  if (!returnReq) throw new Error("Return request not found");
  if (!["APPROVED", "RECEIVED", "INSPECTED"].includes(returnReq.status)) {
    throw new Error("Return request must be approved, received, or inspected before refunding");
  }

  const paymentTx = returnReq.order.payments[0];
  if (!paymentTx || !paymentTx.providerRef) {
    throw new Error("No refundable payment transaction found for this order");
  }

  const defaultAmount = returnReq.items.reduce(
    (sum, ri) => sum + ri.orderItem.unitPriceCents * ri.quantity,
    0
  );
  const refundAmount = params.amountCents ?? defaultAmount;

  if (refundAmount <= 0 || refundAmount > paymentTx.amountCents) {
    throw new Error("Invalid refund amount");
  }

  const provider = await getActivePaymentProvider(paymentTx.provider);
  const res = await provider.refundPayment({
    providerRef: paymentTx.providerRef,
    amountCents: refundAmount,
    currency: paymentTx.currency,
    reason: params.reason || `Return ${returnReq.returnNumber}`,
  });

  if (res.status !== "SUCCEEDED") {
    const failed = await prisma.refundRecord.create({
      data: {
        paymentTransactionId: paymentTx.id,
        returnRequestId: returnReq.id,
        provider: paymentTx.provider,
        amountCents: refundAmount,
        currency: paymentTx.currency,
        status: "FAILED",
        reason: params.reason || `Return ${returnReq.returnNumber}`,
        failureReason: res.failureReason || "Refund failed",
        processedByUserId: params.processedByUserId ?? null,
      },
    });
    throw new Error(failed.failureReason || "Refund failed");
  }

  return prisma.$transaction(async (tx) => {
    const refund = await tx.refundRecord.create({
      data: {
        paymentTransactionId: paymentTx.id,
        returnRequestId: returnReq.id,
        provider: paymentTx.provider,
        providerRefundRef: res.providerRefundRef,
        amountCents: refundAmount,
        currency: paymentTx.currency,
        status: "SUCCEEDED",
        reason: params.reason || `Return ${returnReq.returnNumber}`,
        processedByUserId: params.processedByUserId ?? null,
      },
    });

    const allRefunds = await tx.refundRecord.findMany({
      where: { paymentTransactionId: paymentTx.id, status: "SUCCEEDED" },
    });
    const totalRefunded = allRefunds.reduce((s, r) => s + r.amountCents, 0);
    const nextPayStatus =
      totalRefunded >= paymentTx.amountCents ? "REFUNDED" : "PARTIALLY_REFUNDED";

    await tx.paymentTransaction.update({
      where: { id: paymentTx.id },
      data: { status: nextPayStatus },
    });

    await tx.order.update({
      where: { id: returnReq.orderId },
      data: { paymentStatus: nextPayStatus },
    });

    await tx.returnRequest.update({
      where: { id: returnReq.id },
      data: { status: "REFUNDED" },
    });

    await tx.auditLog.create({
      data: {
        actorId: params.processedByUserId ?? null,
        action: "REFUND_PROCESSED",
        entityType: "RefundRecord",
        entityId: refund.id,
        detailsJson: JSON.stringify({
          returnNumber: returnReq.returnNumber,
          amountCents: refundAmount,
          providerRefundRef: res.providerRefundRef,
        }),
      },
    });

    return refund;
  });
}
