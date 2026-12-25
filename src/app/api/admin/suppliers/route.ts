import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { createSupplier } from "@/lib/services/procurement";
import { handleApiError } from "@/lib/api-utils";

const createSchema = z.object({
  name: z.string().min(2),
  supplierCode: z.string().optional(),
  country: z.string().default("CN"),
  contactName: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().optional(),
  website: z.string().optional(),
  address: z.string().optional(),
  defaultCurrency: z.string().length(3).default("USD"),
  paymentTerms: z.string().optional(),
  notes: z.string().optional(),
});

export async function GET() {
  try {
    await requirePermission("suppliers:read");
    const suppliers = await prisma.supplier.findMany({
      include: { _count: { select: { purchaseOrders: true, payments: true } } },
      orderBy: { name: "asc" },
    });
    return NextResponse.json({ suppliers });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("suppliers:manage");
    const body = createSchema.parse(await request.json());
    const supplier = await createSupplier({
      ...body,
      email: body.email || null,
    });
    return NextResponse.json({ supplier }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
