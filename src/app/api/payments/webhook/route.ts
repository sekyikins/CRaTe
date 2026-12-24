import { NextResponse } from "next/server";
import { z } from "zod";
import { processPaymentWebhook } from "@/lib/services/payments";
import { handleApiError } from "@/lib/api-utils";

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
    const raw = await request.json();
    const body = webhookSchema.parse(raw);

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
