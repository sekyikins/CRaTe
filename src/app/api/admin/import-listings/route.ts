import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { createImportListing } from "@/lib/services/import-requests";
import { handleApiError } from "@/lib/api-utils";

const createSchema = z.object({
  title: z.string().min(2),
  slug: z.string().min(2),
  description: z.string().min(2),
  productId: z.string().nullable().optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "PAUSED", "CLOSED", "ARCHIVED"]).optional(),
  indicativePriceCents: z.number().int().min(0),
  confirmedPriceCents: z.number().int().min(0).nullable().optional(),
  currency: z.string().length(3).default("GHS"),
  minimumQuantity: z.number().int().min(1).default(1),
  depositType: z.enum(["FULL", "FIXED", "PERCENTAGE", "NONE"]).default("PERCENTAGE"),
  depositValue: z.number().int().min(0).default(50),
  requestDeadline: z.string().nullable().optional(),
  estimatedArrivalStart: z.string().nullable().optional(),
  estimatedArrivalEnd: z.string().nullable().optional(),
  images: z.array(z.string()).optional(),
  originCountry: z.string().default("CN"),
});

const patchSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["DRAFT", "PUBLISHED", "PAUSED", "CLOSED", "ARCHIVED"]).optional(),
  confirmedPriceCents: z.number().int().min(0).nullable().optional(),
  indicativePriceCents: z.number().int().min(0).optional(),
});

export async function GET() {
  try {
    await requirePermission("importListings:read");
    const listings = await prisma.importListing.findMany({
      include: { _count: { select: { requests: true } } },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ listings });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("importListings:manage");
    const body = createSchema.parse(await request.json());
    const listing = await createImportListing({
      ...body,
      requestDeadline: body.requestDeadline ? new Date(body.requestDeadline) : null,
      estimatedArrivalStart: body.estimatedArrivalStart ? new Date(body.estimatedArrivalStart) : null,
      estimatedArrivalEnd: body.estimatedArrivalEnd ? new Date(body.estimatedArrivalEnd) : null,
      createdById: actor.id,
    });
    return NextResponse.json({ listing }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    await requirePermission("importListings:manage");
    const body = patchSchema.parse(await request.json());
    const listing = await prisma.importListing.update({
      where: { id: body.id },
      data: {
        ...(body.status ? { status: body.status } : {}),
        ...(body.confirmedPriceCents !== undefined ? { confirmedPriceCents: body.confirmedPriceCents } : {}),
        ...(body.indicativePriceCents !== undefined ? { indicativePriceCents: body.indicativePriceCents } : {}),
      },
    });
    return NextResponse.json({ listing });
  } catch (err) {
    return handleApiError(err);
  }
}
