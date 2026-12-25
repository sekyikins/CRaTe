import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import {
  assignRequestLineToBatch,
  createImportBatch,
  removeBatchAllocation,
  updateImportBatchStatus,
} from "@/lib/services/procurement";
import { calculateBatchLandedCosts } from "@/lib/services/shipments-receiving";
import { handleApiError } from "@/lib/api-utils";

const createBatchSchema = z.object({
  name: z.string().min(2),
  batchNumber: z.string().optional(),
  description: z.string().optional(),
  originCountry: z.string().default("CN"),
  destinationCountry: z.string().default("GH"),
  estimatedArrivalDate: z.string().nullable().optional(),
  notes: z.string().optional(),
});

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("status"),
    importBatchId: z.string().min(1),
    status: z.string().min(2),
  }),
  z.object({
    action: z.literal("allocate"),
    importBatchId: z.string().min(1),
    importRequestLineId: z.string().min(1),
    quantity: z.number().int().min(1),
  }),
  z.object({
    action: z.literal("unallocate"),
    allocationId: z.string().min(1),
  }),
  z.object({
    action: z.literal("calculate_landed_cost"),
    importBatchId: z.string().min(1),
  }),
]);

export async function GET() {
  try {
    await requirePermission("importBatches:read");
    const batches = await prisma.importBatch.findMany({
      include: {
        allocations: {
          include: {
            importRequestLine: {
              include: { importRequest: { select: { id: true, requestNumber: true, status: true } } },
            },
          },
        },
        purchaseOrders: { select: { id: true, purchaseOrderNumber: true, status: true, totalBaseCents: true } },
        shipments: { select: { id: true, shipmentNumber: true, status: true } },
        expenses: { select: { id: true, expenseNumber: true, category: true, baseCurrencyAmountCents: true, isEstimated: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ batches });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("importBatches:manage");
    const body = createBatchSchema.parse(await request.json());
    const batch = await createImportBatch({
      ...body,
      estimatedArrivalDate: body.estimatedArrivalDate
        ? new Date(body.estimatedArrivalDate)
        : null,
      createdById: actor.id,
    });
    return NextResponse.json({ batch }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requirePermission("importBatches:manage");
    const body = patchSchema.parse(await request.json());

    if (body.action === "status") {
      const batch = await updateImportBatchStatus({
        importBatchId: body.importBatchId,
        status: body.status,
        actorId: actor.id,
      });
      return NextResponse.json({ batch });
    }
    if (body.action === "allocate") {
      const allocation = await assignRequestLineToBatch({
        importBatchId: body.importBatchId,
        importRequestLineId: body.importRequestLineId,
        quantity: body.quantity,
        actorId: actor.id,
      });
      return NextResponse.json({ allocation }, { status: 201 });
    }
    if (body.action === "unallocate") {
      const result = await removeBatchAllocation({
        allocationId: body.allocationId,
        actorId: actor.id,
      });
      return NextResponse.json(result);
    }

    const snapshots = await calculateBatchLandedCosts(body.importBatchId);
    return NextResponse.json({ snapshots });
  } catch (err) {
    return handleApiError(err);
  }
}
