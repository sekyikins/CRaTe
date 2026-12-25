import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { processPaymentWebhook } from "@/lib/services/payments";
import { handleApiError } from "@/lib/api-utils";
import { isSimulationAllowed } from "@/lib/security";

const simulateSchema = z.object({
  orderNumber: z.string().min(1),
  outcome: z.enum(["succeeded", "failed"]),
  failureReason: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    if (!isSimulationAllowed()) {
      return NextResponse.json(
        { error: "Payment simulation is disabled in production." },
        { status: 403 }
      );
    }
    const body = simulateSchema.parse(await request.json());
    const order = await prisma.order.findUnique({
      where: { orderNumber: body.orderNumber },
      include: { payments: { orderBy: { createdAt: "desc" } } },
    });
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    const paymentTx = order.payments[0];
    if (!paymentTx || paymentTx.provider !== "mock") {
      return NextResponse.json(
        { error: "Simulation is only available for mock payment transactions" },
        { status: 400 }
      );
    }

    const result = await processPaymentWebhook({
      provider: "mock",
      eventId: `evt_sim_${crypto.randomBytes(6).toString("hex")}`,
      eventType:
        body.outcome === "succeeded" ? "payment.succeeded" : "payment.failed",
      providerRef: paymentTx.providerRef ?? undefined,
      orderId: order.id,
      failureReason: body.failureReason,
    });

    const updatedOrder = await prisma.order.findUnique({
      where: { id: order.id },
      include: { items: true, shipments: true, payments: true },
    });

    return NextResponse.json({ result, order: updatedOrder });
  } catch (err) {
    return handleApiError(err);
  }
}
