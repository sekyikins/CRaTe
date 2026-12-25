import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import {
  createImportShipment,
  updateImportShipmentStatus,
} from "@/lib/services/shipments-receiving";
import { handleApiError } from "@/lib/api-utils";

const createSchema = z.object({
  importBatchId: z.string().min(1),
  origin: z.string().default("China"),
  destination: z.string().default("Accra, Ghana"),
  carrier: z.string().optional(),
  shippingMethod: z.enum(["AIR_FREIGHT", "SEA_FREIGHT", "ROAD", "COURIER"]).default("AIR_FREIGHT"),
  trackingNumber: z.string().optional(),
  estimatedArrivalAt: z.string().nullable().optional(),
  notes: z.string().optional(),
  allocations: z
    .array(
      z.object({
        purchaseOrderLineId: z.string().min(1),
        quantityShipped: z.number().int().min(1),
      })
    )
    .min(1),
});

const patchSchema = z.object({
  shipmentId: z.string().min(1),
  status: z.string().min(2),
  trackingNumber: z.string().nullable().optional(),
  carrier: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

export async function GET() {
  try {
    await requirePermission("shipments:read");
    const shipments = await prisma.importShipment.findMany({
      include: {
        importBatch: { select: { id: true, batchNumber: true, name: true } },
        allocations: { include: { purchaseOrderLine: true } },
        receipts: { include: { lines: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ shipments });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("shipments:manage");
    const body = createSchema.parse(await request.json());
    const shipment = await createImportShipment({
      ...body,
      estimatedArrivalAt: body.estimatedArrivalAt ? new Date(body.estimatedArrivalAt) : null,
    });
    return NextResponse.json({ shipment }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requirePermission("shipments:manage");
    const body = patchSchema.parse(await request.json());
    const shipment = await updateImportShipmentStatus({
      ...body,
      actorId: actor.id,
    });
    return NextResponse.json({ shipment });
  } catch (err) {
    return handleApiError(err);
  }
}
