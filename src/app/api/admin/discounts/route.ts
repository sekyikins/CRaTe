import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

const createDiscountSchema = z.object({
  code: z.string().min(2),
  discountType: z.enum(["PERCENTAGE", "FIXED_AMOUNT", "FREE_DELIVERY"]),
  value: z.number().int().min(0),
  minOrderCents: z.number().int().min(0).default(0),
  maxUses: z.number().int().positive().nullable().optional(),
  isActive: z.boolean().default(true),
});

export async function GET() {
  try {
    await requirePermission("discounts:read");
    const codes = await prisma.discountCode.findMany({
      include: { promotion: true },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ discountCodes: codes });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("discounts:manage");
    const body = createDiscountSchema.parse(await request.json());
    const discountCode = await prisma.discountCode.create({
      data: {
        code: body.code.trim().toUpperCase(),
        discountType: body.discountType,
        value: body.value,
        minOrderCents: body.minOrderCents,
        maxUses: body.maxUses ?? null,
        isActive: body.isActive,
      },
    });
    return NextResponse.json({ discountCode }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
