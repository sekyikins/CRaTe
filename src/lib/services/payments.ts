import crypto from "crypto";
import { prisma } from "../prisma";
import { getStoreConfig } from "../config";
import {
  convertReservationsToSold,
  releaseReservationsForOrder,
} from "./inventory";
import { createFulfilmentForOrder } from "./fulfilment";
import { DomainError } from "../api-utils";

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
    amountCents: number;
  }): Promise<RefundExecutionResult> {
    if (params.amountCents <= 0) {
      return { providerRefundRef: "", status: "FAILED", failureReason: "Refund amount must be positive" };
    }
    return {
      providerRefundRef: `mock_re_${crypto.randomBytes(6).toString("hex")}`,
      status: "SUCCEEDED",
    };
  }
}

class PaystackPaymentProvider implements PaymentProvider {
  readonly key = "paystack";
  readonly name = "Paystack Payment Gateway";

  private getSecret() {
    const key = process.env.PAYSTACK_SECRET_KEY;
    if (!key) {
      throw new DomainError(
        "Paystack is not configured. Use manual reconciliation (MoMo/Bank/Cash) or configure PAYSTACK_SECRET_KEY.",
        400,
        "PAYMENT_PROVIDER_NOT_CONFIGURED"
      );
    }
    return key;
  }

  async initiatePayment(params: {
    orderId: string;
    orderNumber: string;
    amountCents: number;
    currency: string;
    customerEmail?: string | null;
    idempotencyKey: string;
  }): Promise<PaymentInitiationResult> {
    const secret = this.getSecret();
    const callbackUrl = process.env.APP_URL
      ? `${process.env.APP_URL.replace(/\/$/, "")}/payment/result?orderNumber=${encodeURIComponent(params.orderNumber)}`
      : undefined;

    const res = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: params.customerEmail || `customer+${params.orderNumber}@example.com`,
        amount: params.amountCents,
        currency: params.currency || "GHS",
        reference: params.idempotencyKey,
        callback_url: callbackUrl,
        metadata: {
          orderId: params.orderId,
          orderNumber: params.orderNumber,
        },
      }),
    });

    const data = (await res.json().catch(() => ({}))) as any;
    if (!res.ok || !data?.status) {
      throw new DomainError(
        data?.message || "Paystack could not initialize this transaction.",
        502,
        "PAYSTACK_INIT_FAILED"
      );
    }

    return {
      provider: this.key,
      providerRef: String(data.data?.reference || params.idempotencyKey),
      checkoutUrl: data.data?.authorization_url,
      status: "PENDING",
    };
  }

  async refundPayment(): Promise<RefundExecutionResult> {
    this.getSecret();
    throw new DomainError(
      "Paystack refund API is not wired in this build. Record refunds manually with an audit note.",
      400,
      "REFUND_NOT_SUPPORTED"
    );
  }
}

class StripePaymentProvider implements PaymentProvider {
  readonly key = "stripe";
  readonly name = "Stripe (disabled)";

  async initiatePayment(): Promise<PaymentInitiationResult> {
    throw new DomainError(
      "Stripe is not enabled for this CRaTe deployment. Use Paystack or manual reconciliation.",
      400,
      "PROVIDER_DISABLED"
    );
  }
  async refundPayment(): Promise<RefundExecutionResult> {
    throw new DomainError("Stripe is not enabled for this deployment.", 400, "PROVIDER_DISABLED");
  }
}

const paymentProviders: Record<string, PaymentProvider> = {
  mock: new MockPaymentProvider(),
  paystack: new PaystackPaymentProvider(),
  stripe: new StripePaymentProvider(),
};

export async function getActivePaymentProvider(overrideKey?: string): Promise<PaymentProvider> {
  const config = await getStoreConfig();
  const key = overrideKey || config.paymentProvider || "mock";
  return paymentProviders[key] || paymentProviders.mock;
}

export async function initiatePaymentForOrder(orderId: string, providerOverride?: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { user: true },
  });
  if (!order) throw new DomainError("Order not found", 404);
  if (order.paymentStatus === "PAID") {
    throw new DomainError("Order is already paid", 400);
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

export async function verifyPaystackTransaction(reference: string) {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) throw new DomainError("Paystack is not configured.", 400);
  const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${secret}` },
  });
  const data = (await res.json().catch(() => ({}))) as any;
  if (!res.ok || !data?.status) {
    throw new DomainError(data?.message || "Could not verify Paystack transaction.", 502);
  }
  return data.data as {
    status: string;
    reference: string;
    amount: number;
    currency: string;
    gateway_response?: string;
  };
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
      throw new DomainError("Matching payment transaction not found", 404);
    }

    const order = paymentTx.order;
    if (!order) {
      throw new DomainError("Matching order not found for payment transaction", 404);
    }

    // Amount/currency verification guard (when payload provides them).
    const payload = (params.rawPayload || {}) as any;
    const payloadAmount = payload?.data?.amount ?? payload?.amount;
    const payloadCurrency = payload?.data?.currency ?? payload?.currency;
    if (typeof payloadAmount === "number" && payloadAmount !== paymentTx.amountCents) {
      throw new DomainError("Payment amount mismatch.", 400, "PAYMENT_AMOUNT_MISMATCH");
    }
    if (typeof payloadCurrency === "string" && payloadCurrency.toUpperCase() !== paymentTx.currency.toUpperCase()) {
      throw new DomainError("Payment currency mismatch.", 400, "PAYMENT_CURRENCY_MISMATCH");
    }

    if (params.eventType === "payment.succeeded") {
      if (order.paymentStatus === "PAID") {
        if (paymentTx.status !== "SUCCEEDED") {
          await tx.paymentTransaction.update({ where: { id: paymentTx.id }, data: { status: "SUCCEEDED", failureReason: null } });
        }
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

    await tx.paymentTransaction.update({
      where: { id: paymentTx.id },
      data: {
        status: params.eventType === "payment.failed" ? "FAILED" : "CANCELLED",
        failureReason: params.failureReason || "Payment declined or cancelled",
      },
    });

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

  if (result.shouldFulfil && result.orderId) {
    await createFulfilmentForOrder(result.orderId);
  }

  return result;
}
