import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import {
  retryFailedShipment,
  updateShipment,
} from "@/lib/services/fulfilment";
import { handleApiError } from "@/lib/api-utils";

const updateSchema = z.object({
  shipmentId: z.string().min(1),
  status: z.string().optional(),
  carrierName: z.string().nullable().optional(),
  trackingNumber: z.string().nullable().optional(),
  trackingUrl: z.string().nullable().optional(),
  assignedToUserId: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  eventDescription: z.string().nullable().optional(),
});

const retrySchema = z.object({
  shipmentId: z.string().min(1),
  fallbackToManual: z.boolean().optional(),
});

export async function GET() {
  try {
    await requirePermission("fulfilment:read");
    const [shipments, providers, methods] = await Promise.all([
      prisma.fulfilmentShipment.findMany({
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              customerName: true,
              fulfilmentType: true,
              fulfilmentMethodName: true,
              fulfilmentDestinationJson: true,
              orderStatus: true,
              paymentStatus: true,
            },
          },
          assignedTo: { select: { id: true, fullName: true } },
          trackingEvents: { orderBy: { occurredAt: "desc" } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.fulfilmentProviderConfig.findMany({ orderBy: { key: "asc" } }),
      prisma.fulfilmentMethod.findMany({
        include: { provider: true },
        orderBy: { sortOrder: "asc" },
      }),
    ]);

    return NextResponse.json({ shipments, providers, methods });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requirePermission("fulfilment:manage");
    const body = updateSchema.parse(await request.json());
    const shipment = await updateShipment({
      ...body,
      actorId: admin.id,
    });
    return NextResponse.json({ shipment });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requirePermission("fulfilment:retry");
    const body = retrySchema.parse(await request.json());
    const shipment = await retryFailedShipment(body.shipmentId, {
      fallbackToManual: body.fallbackToManual,
      actorId: admin.id,
    });
    return NextResponse.json({ shipment });
  } catch (err) {
    return handleApiError(err);
  }
}
