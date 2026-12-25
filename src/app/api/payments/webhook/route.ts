import { NextResponse } from "next/server";
import { z } from "zod";
import { processPaymentWebhook } from "@/lib/services/payments";
import { handleApiError } from "@/lib/api-utils";
import { verifyWebhookSignature } from "@/lib/security";

const webhookSchema = z.object({
  provider: z.string().default("mock"),
  eventId: z.string().min(1),
  eventType: z.enum([
    "payment.succeeded",
    "payment.failed",
    "payment.cancelled",
  ]),
  providerRef: z.string().optional(),
  orderId: z.string().optional(),
  failureReason: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const raw = JSON.parse(rawBody);
    const body = webhookSchema.parse(raw);

    // Enforce webhook HMAC signature verification for non-mock providers or when secret is configured
    const secret =
      body.provider === "paystack"
        ? process.env.PAYSTACK_SECRET_KEY
        : body.provider === "stripe"
        ? process.env.STRIPE_WEBHOOK_SECRET
        : process.env.PAYMENT_WEBHOOK_SECRET;

    if (body.provider !== "mock" || secret) {
      const sigHeader =
        request.headers.get("x-paystack-signature") ||
        request.headers.get("x-crate-signature") ||
        request.headers.get("stripe-signature");
      const algorithm = body.provider === "paystack" ? "sha512" : "sha256";
      if (
        !secret ||
        !verifyWebhookSignature({
          rawBody,
          signatureHeader: sigHeader,
          secret,
          algorithm,
        })
      ) {
        return NextResponse.json(
          { error: "Invalid webhook signature" },
          { status: 401 }
        );
      }
    }

    const result = await processPaymentWebhook({
      provider: body.provider,
      eventId: body.eventId,
      eventType: body.eventType,
      providerRef: body.providerRef,
      orderId: body.orderId,
      failureReason: body.failureReason,
      rawPayload: raw,
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
