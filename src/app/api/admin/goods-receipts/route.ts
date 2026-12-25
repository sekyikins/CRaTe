import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { receiveImportShipment } from "@/lib/services/shipments-receiving";
import { handleApiError } from "@/lib/api-utils";

const receiptSchema = z.object({
  shipmentId: z.string().min(1),
  idempotencyKey: z.string().optional(),
  notes: z.string().optional(),
  lines: z
    .array(
      z.object({
        purchaseOrderLineId: z.string().min(1),
        expectedQuantity: z.number().int().min(0),
        receivedQuantity: z.number().int().min(0),
        damagedQuantity: z.number().int().min(0).default(0),
        missingQuantity: z.number().int().min(0).optional(),
        excessQuantity: z.number().int().min(0).optional(),
        notes: z.string().optional(),
      })
    )
    .min(1),
});

export async function GET() {
  try {
    await requirePermission("receiving:read");
    const receipts = await prisma.goodsReceipt.findMany({
      include: {
        shipment: { select: { id: true, shipmentNumber: true, status: true } },
        receivedBy: { select: { fullName: true } },
        lines: { include: { purchaseOrderLine: true } },
      },
      orderBy: { receivedAt: "desc" },
    });
    return NextResponse.json({ receipts });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("receiving:manage");
    const body = receiptSchema.parse(await request.json());
    const result = await receiveImportShipment({
      ...body,
      receivedById: actor.id,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
