import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { recordImportExpense } from "@/lib/services/shipments-receiving";
import { handleApiError } from "@/lib/api-utils";

const createSchema = z.object({
  importBatchId: z.string().min(1),
  shipmentId: z.string().nullable().optional(),
  purchaseOrderId: z.string().nullable().optional(),
  category: z.string().min(2),
  description: z.string().min(2),
  originalAmountCents: z.number().int().positive(),
  originalCurrency: z.string().length(3).default("GHS"),
  exchangeRateScaled: z.number().int().positive().default(10000),
  allocationMethod: z.enum(["BY_QUANTITY", "BY_VALUE", "BY_WEIGHT", "EQUAL", "MANUAL"]).default("BY_QUANTITY"),
  isEstimated: z.boolean().default(false),
});

export async function GET() {
  try {
    await requirePermission("importExpenses:read");
    const expenses = await prisma.importExpense.findMany({
      include: {
        importBatch: { select: { id: true, batchNumber: true, name: true } },
        allocations: true,
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ expenses });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("importExpenses:manage");
    const body = createSchema.parse(await request.json());
    const expense = await recordImportExpense({
      ...body,
      recordedById: actor.id,
    });
    return NextResponse.json({ expense }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
