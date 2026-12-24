import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { createProductWithInventory } from "@/lib/services/catalogue";
import { handleApiError } from "@/lib/api-utils";

const createProductSchema = z.object({
  name: z.string().min(2),
  slug: z.string().min(2),
  shortDescription: z.string().min(2),
  fullDescription: z.string().min(2),
  categoryId: z.string().nullable().optional(),
  brandId: z.string().nullable().optional(),
  sku: z.string().min(2),
  productType: z.enum(["SIMPLE", "VARIANT"]).optional(),
  basePriceCents: z.number().int().min(0),
  salePriceCents: z.number().int().min(0).nullable().optional(),
  currency: z.string().default("USD"),
  specifications: z.record(z.string()).optional(),
  featured: z.boolean().optional(),
  publicationStatus: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).optional(),
  preorderEnabled: z.boolean().optional(),
  initialStock: z.number().int().min(0).optional(),
  lowStockThreshold: z.number().int().min(0).optional(),
  unitCostCents: z.number().int().min(0).nullable().optional(),
  images: z
    .array(
      z.object({
        url: z.string().url(),
        altText: z.string().optional(),
        isPrimary: z.boolean().optional(),
      })
    )
    .optional(),
  variants: z
    .array(
      z.object({
        sku: z.string().min(2),
        title: z.string().min(1),
        basePriceCents: z.number().int().min(0).nullable().optional(),
        salePriceCents: z.number().int().min(0).nullable().optional(),
        initialStock: z.number().int().min(0).optional(),
        lowStockThreshold: z.number().int().min(0).optional(),
        unitCostCents: z.number().int().min(0).nullable().optional(),
      })
    )
    .optional(),
});

export async function GET() {
  try {
    await requirePermission("products:read");
    const products = await prisma.product.findMany({
      include: {
        category: true,
        brand: true,
        images: { orderBy: { sortOrder: "asc" } },
        variants: { include: { inventoryItems: true } },
        inventoryItems: true,
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ products });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requirePermission("products:manage");
    const body = createProductSchema.parse(await request.json());
    const product = await createProductWithInventory({
      ...body,
      actorId: admin.id,
    });
    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
