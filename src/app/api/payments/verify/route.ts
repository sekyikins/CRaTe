import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, DomainError } from "@/lib/api-utils";
import { verifyPaystackTransaction, processPaymentWebhook } from "@/lib/services/payments";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  reference: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const body = schema.parse(await request.json());
    const data = await verifyPaystackTransaction(body.reference);

    const tx = await prisma.paymentTransaction.findUnique({ where: { providerRef: body.reference } });
    if (!tx) throw new DomainError("Payment transaction not found for reference.", 404);

    if (typeof data.amount === "number" && data.amount !== tx.amountCents) {
      throw new DomainError("Verified amount does not match the order total.", 400);
    }
    if (typeof data.currency === "string" && data.currency.toUpperCase() !== tx.currency.toUpperCase()) {
      throw new DomainError("Verified currency does not match the order currency.", 400);
    }

    const status = String(data.status || "").toLowerCase();
    const eventType =
      status === "success" ? "payment.succeeded" : status === "failed" ? "payment.failed" : "payment.cancelled";

    const result = await processPaymentWebhook({
      provider: "paystack",
      eventId: `verify_${body.reference}_${status}`,
      eventType,
      providerRef: body.reference,
      failureReason: status === "success" ? undefined : data.gateway_response || "Payment not successful",
      rawPayload: data as any,
    });

    return NextResponse.json({ ok: true, status, result });
  } catch (err) {
    return handleApiError(err);
  }
}
