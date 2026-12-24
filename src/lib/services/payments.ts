import crypto from "crypto";
import { prisma } from "../prisma";
import { getStoreConfig } from "../config";
import {
  convertReservationsToSold,
  releaseReservationsForOrder,
} from "./inventory";
import { createFulfilmentForOrder } from "./fulfilment";

export interface PaymentInitiationResult {
  provider: string;
  providerRef: string;
  clientSecret?: string;
  checkoutUrl?: string;
  status: "PENDING" | "SUCCEEDED" | "FAILED";
}

export interface RefundExecutionResult {
  providerRefundRef: string;
  status: "SUCCEEDED" | "FAILED";
  failureReason?: string;
}

export interface PaymentProvider {
  readonly key: string;
  readonly name: string;
  initiatePayment(params: {
    orderId: string;
    orderNumber: string;
    amountCents: number;
    currency: string;
    customerEmail?: string | null;
    idempotencyKey: string;
  }): Promise<PaymentInitiationResult>;
  refundPayment(params: {
    providerRef: string;
    amountCents: number;
    currency: string;
    reason: string;
  }): Promise<RefundExecutionResult>;
}

class MockPaymentProvider implements PaymentProvider {
  readonly key = "mock";
  readonly name = "Simulated Payment Gateway (Mock)";

  async initiatePayment(params: {
    orderNumber: string;
  }): Promise<PaymentInitiationResult> {
    const providerRef = `mock_pi_${params.orderNumber}_${crypto.randomBytes(4).toString("hex")}`;
    return {
      provider: this.key,
      providerRef,
      clientSecret: `mock_secret_${providerRef}`,
      status: "PENDING",
    };
  }

  async refundPayment(params: {
    providerRef: string;
    amountCents: number;
  }): Promise<RefundExecutionResult> {
    if (params.amountCents <= 0) {
      return {
        providerRefundRef: "",
        status: "FAILED",
        failureReason: "Refund amount must be positive",
      };
    }
    return {
      providerRefundRef: `mock_re_${crypto.randomBytes(6).toString("hex")}`,
      status: "SUCCEEDED",
    };
  }
}

class StripePaymentProvider implements PaymentProvider {
  readonly key = "stripe";
  readonly name = "Stripe Payment Gateway";

  private ensureConfigured() {
    if (!process.env.STRIPE_SECRET_KEY) {
      throw new Error(
        "Stripe payment provider requires STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET credentials. Use PAYMENT_PROVIDER=mock for simulated testing."
      );
    }
  }

  async initiatePayment(): Promise<PaymentInitiationResult> {
    this.ensureConfigured();
    throw new Error(
      "Stripe live checkout session creation requires installing the stripe SDK and configuring STRIPE_SECRET_KEY."
    );
  }

  async refundPayment(): Promise<RefundExecutionResult> {
    this.ensureConfigured();
    throw new Error(
      "Stripe live refund execution requires installing the stripe SDK and configuring STRIPE_SECRET_KEY."
    );
  }
}

const paymentProviders: Record<string, PaymentProvider> = {
  mock: new MockPaymentProvider(),
  stripe: new StripePaymentProvider(),
};

export async function getActivePaymentProvider(
  overrideKey?: string
): Promise<PaymentProvider> {
  const config = await getStoreConfig();
  const key = overrideKey || config.paymentProvider || "mock";
  return paymentProviders[key] || paymentProviders.mock;
}

export async function initiatePaymentForOrder(
  orderId: string,
  providerOverride?: string
) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { user: true },
  });
  if (!order) throw new Error("Order not found");
  if (order.paymentStatus === "PAID") {
    throw new Error("Order is already paid");
  }

  const provider = await getActivePaymentProvider(providerOverride);
  const idempotencyKey = `pay_${order.id}_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;

  const result = await provider.initiatePayment({
    orderId: order.id,
    orderNumber: order.orderNumber,
    amountCents: order.totalCents,
    currency: order.currency,
    customerEmail: order.user?.email || order.guestEmail,
    idempotencyKey,
  });

  const txRecord = await prisma.paymentTransaction.create({
    data: {
      orderId: order.id,
      provider: provider.key,
      providerRef: result.providerRef,
      idempotencyKey,
      amountCents: order.totalCents,
      currency: order.currency,
      status: result.status,
    },
  });

  return { transaction: txRecord, initiation: result };
}

/**
 * Idempotent payment webhook processor.
 * Deduplicates by (provider, eventId) so duplicate webhooks never double-deduct stock
 * or create duplicate fulfilment tasks.
 */
export async function processPaymentWebhook(params: {
  provider: string;
  eventId: string;
  eventType: "payment.succeeded" | "payment.failed" | "payment.cancelled";
  providerRef?: string;
  orderId?: string;
  failureReason?: string;
  rawPayload?: Record<string, unknown>;
}) {
  // Check idempotency first
  const existingEvent = await prisma.paymentWebhookEvent.findUnique({
    where: {
      provider_eventId: {
        provider: params.provider,
        eventId: params.eventId,
      },
    },
  });

  if (existingEvent) {
    return { duplicate: true, processed: false };
  }

  const result = await prisma.$transaction(async (tx) => {
    // Record webhook event inside the transaction; unique constraint guards concurrent duplicates
    await tx.paymentWebhookEvent.create({
      data: {
        provider: params.provider,
        eventId: params.eventId,
        eventType: params.eventType,
        payloadJson: JSON.stringify(params.rawPayload ?? params),
      },
    });

    const paymentTx = params.providerRef
      ? await tx.paymentTransaction.findUnique({
          where: { providerRef: params.providerRef },
          include: { order: true },
        })
      : params.orderId
      ? await tx.paymentTransaction.findFirst({
          where: { orderId: params.orderId },
          orderBy: { createdAt: "desc" },
          include: { order: true },
        })
      : null;

    if (!paymentTx) {
      throw new Error("Matching payment transaction not found");
    }

    const order = paymentTx.order;

    if (params.eventType === "payment.succeeded") {
      if (order.paymentStatus === "PAID") {
        return { duplicate: true, processed: false, orderId: order.id };
      }

      await tx.paymentTransaction.update({
        where: { id: paymentTx.id },
        data: { status: "SUCCEEDED", failureReason: null },
      });

      await convertReservationsToSold(tx, {
        orderId: order.id,
        actorType: "WEBHOOK",
      });

      await tx.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: "PAID",
          orderStatus: "CONFIRMED",
          paidAt: new Date(),
        },
      });

      if (order.userId || order.guestEmail) {
        await tx.notification.create({
          data: {
            userId: order.userId,
            email: order.guestEmail,
            type: "PAYMENT_CONFIRMED",
            title: `Payment confirmed for ${order.orderNumber}`,
            message: `Your payment has been received. Order ${order.orderNumber} is now confirmed and queued for fulfilment.`,
            linkUrl: `/account/orders/${order.orderNumber}`,
          },
        });
      }

      return { duplicate: false, processed: true, orderId: order.id, shouldFulfil: true };
    }

    // payment.failed or payment.cancelled
    await tx.paymentTransaction.update({
      where: { id: paymentTx.id },
      data: {
        status: params.eventType === "payment.failed" ? "FAILED" : "CANCELLED",
        failureReason: params.failureReason || "Payment declined or cancelled",
      },
    });

    // Only release reservations if order wasn't already paid
    if (order.paymentStatus !== "PAID") {
      await releaseReservationsForOrder(tx, {
        orderId: order.id,
        reason:
          params.eventType === "payment.failed"
            ? `Payment failed: ${params.failureReason || "declined"}`
            : "Payment cancelled",
        actorType: "WEBHOOK",
      });

      await tx.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: "FAILED",
          orderStatus: "CANCELLED",
          fulfilmentStatus: "CANCELLED",
          cancelledAt: new Date(),
        },
      });
    }

    return { duplicate: false, processed: true, orderId: order.id, shouldFulfil: false };
  });

  // Trigger fulfilment outside the payment transaction so a provider failure
  // never rolls back a confirmed payment!
  if (result.shouldFulfil && result.orderId) {
    await createFulfilmentForOrder(result.orderId);
  }

  return result;
}
