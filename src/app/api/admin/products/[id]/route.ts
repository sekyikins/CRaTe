import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

const patchProductSchema = z.object({
  name: z.string().min(2).optional(),
  shortDescription: z.string().optional(),
  fullDescription: z.string().optional(),
  basePriceCents: z.number().int().min(0).optional(),
  salePriceCents: z.number().int().min(0).nullable().optional(),
  featured: z.boolean().optional(),
  publicationStatus: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).optional(),
  preorderEnabled: z.boolean().optional(),
  categoryId: z.string().nullable().optional(),
  brandId: z.string().nullable().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requirePermission("products:manage");
    const { id } = await context.params;
    const body = patchProductSchema.parse(await request.json());

    const product = await prisma.product.update({
      where: { id },
      data: body,
    });

    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        actorEmail: admin.email,
        action: "PRODUCT_UPDATED",
        entityType: "Product",
        entityId: product.id,
        detailsJson: JSON.stringify(body),
      },
    });

    return NextResponse.json({ product });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requirePermission("products:manage");
    const { id } = await context.params;
    const product = await prisma.product.update({
      where: { id },
      data: { publicationStatus: "ARCHIVED" },
    });

    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        actorEmail: admin.email,
        action: "PRODUCT_ARCHIVED",
        entityType: "Product",
        entityId: product.id,
      },
    });

    return NextResponse.json({ product });
  } catch (err) {
    return handleApiError(err);
  }
}
