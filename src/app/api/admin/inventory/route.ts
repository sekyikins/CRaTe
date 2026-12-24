import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import {
  adjustInventory,
  getInventorySummaryReport,
} from "@/lib/services/inventory";
import { handleApiError } from "@/lib/api-utils";

const adjustSchema = z.object({
  inventoryItemId: z.string().min(1),
  adjustmentQty: z.number().int(),
  reason: z.string().min(2),
  movementType: z.enum(["ADJUSTMENT", "RECEIVE", "DAMAGE"]).default("ADJUSTMENT"),
  notes: z.string().optional(),
  lowStockThreshold: z.number().int().min(0).optional(),
  unitCostCents: z.number().int().min(0).nullable().optional(),
});

export async function GET() {
  try {
    await requirePermission("inventory:read");
    const [report, movements] = await Promise.all([
      getInventorySummaryReport(),
      prisma.inventoryMovement.findMany({
        include: {
          inventoryItem: {
            include: {
              product: { select: { name: true, sku: true } },
              variant: { select: { title: true, sku: true } },
            },
          },
          order: { select: { orderNumber: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);

    return NextResponse.json({ ...report, movements });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requirePermission("inventory:adjust");
    const body = adjustSchema.parse(await request.json());
    const result = await adjustInventory({
      ...body,
      actorId: admin.id,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
