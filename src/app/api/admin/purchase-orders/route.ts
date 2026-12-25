import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import {
  createPurchaseOrder,
  recordSupplierPayment,
} from "@/lib/services/procurement";
import { handleApiError } from "@/lib/api-utils";

const createPoSchema = z.object({
  supplierId: z.string().min(1),
  importBatchId: z.string().nullable().optional(),
  currency: z.string().length(3).default("USD"),
  exchangeRateScaled: z.number().int().positive().default(150000),
  supplierReference: z.string().optional(),
  notes: z.string().optional(),
  lines: z
    .array(
      z.object({
        productId: z.string().nullable().optional(),
        productVariantId: z.string().nullable().optional(),
        description: z.string().min(2),
        procurementType: z.enum(["CUSTOMER_COMMITTED", "GENERAL_STOCK"]).default("CUSTOMER_COMMITTED"),
        quantityOrdered: z.number().int().min(1),
        unitCostCents: z.number().int().min(0),
        weightGrams: z.number().int().positive().nullable().optional(),
      })
    )
    .min(1),
});

const paySchema = z.object({
  purchaseOrderId: z.string().min(1),
  amountCents: z.number().int().positive(),
  currency: z.string().length(3).optional(),
  exchangeRateScaled: z.number().int().positive().optional(),
  method: z.enum(["BANK_TRANSFER", "MOBILE_MONEY", "CASH", "CARD", "OTHER"]).default("BANK_TRANSFER"),
  reference: z.string().optional(),
  notes: z.string().optional(),
});

export async function GET() {
  try {
    await requirePermission("purchaseOrders:read");
    const purchaseOrders = await prisma.purchaseOrder.findMany({
      include: {
        supplier: { select: { id: true, name: true, supplierCode: true } },
        importBatch: { select: { id: true, batchNumber: true, name: true } },
        lines: true,
        payments: { orderBy: { paidAt: "desc" } },
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ purchaseOrders });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("purchaseOrders:manage");
    const body = createPoSchema.parse(await request.json());
    const po = await createPurchaseOrder({ ...body, createdById: actor.id });
    return NextResponse.json({ purchaseOrder: po }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requirePermission("supplierPayments:manage");
    const body = paySchema.parse(await request.json());
    const result = await recordSupplierPayment({ ...body, recordedById: actor.id });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
