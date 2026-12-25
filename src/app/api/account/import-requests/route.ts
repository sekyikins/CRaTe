import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import {
  createImportRequest,
  getImportRequestBalanceSummary,
  respondToQuotation,
} from "@/lib/services/import-requests";
import { handleApiError } from "@/lib/api-utils";

const respondSchema = z.object({
  importRequestId: z.string().min(1),
  quotationId: z.string().optional(),
  decision: z.enum(["ACCEPT", "REJECT"]),
  feedback: z.string().max(1000).optional(),
});

export async function GET() {
  try {
    const user = await requireUser();
    const requests = await prisma.importRequest.findMany({
      where: { customerId: user.id },
      include: {
        importListing: { select: { id: true, title: true, slug: true, currency: true } },
        lines: true,
        quotations: { orderBy: { version: "desc" } },
        paymentAllocations: {
          where: { status: "CONFIRMED" },
          orderBy: { paidAt: "desc" },
        },
        activities: { orderBy: { createdAt: "desc" }, take: 20 },
      },
      orderBy: { createdAt: "desc" },
    });

    const enriched = await Promise.all(
      requests.map(async (r) => ({
        ...r,
        balance: await getImportRequestBalanceSummary(r.id),
      }))
    );

    return NextResponse.json({ importRequests: enriched });
  } catch (err) {
    return handleApiError(err);
  }
}

const createRequestSchema = z.object({
  sourceType: z.enum(["ADVERTISED_LISTING", "CUSTOM"]).default("CUSTOM"),
  importListingId: z.string().nullable().optional(),
  customerNotes: z.string().max(2000).nullable().optional(),
  lines: z.array(z.object({
    productId: z.string().nullable().optional(),
    productVariantId: z.string().nullable().optional(),
    description: z.string().min(2).max(500),
    productUrl: z.string().max(1000).nullable().optional(),
    referenceImages: z.array(z.string().max(1000)).max(5).optional(),
    specifications: z.record(z.string()).optional(),
    requestedQuantity: z.number().int().min(1).max(1000),
  })).min(1).max(20),
});

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = createRequestSchema.parse(await request.json());
    const result = await createImportRequest({
      customerId: user.id,
      guestName: user.fullName,
      guestEmail: user.email,
      guestPhone: user.phone,
      sourceType: body.sourceType,
      importListingId: body.importListingId ?? null,
      customerNotes: body.customerNotes ?? null,
      lines: body.lines,
    });
    return NextResponse.json({ importRequest: result.request }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    const body = respondSchema.parse(await request.json());
    const result = await respondToQuotation({
      importRequestId: body.importRequestId,
      quotationId: body.quotationId,
      customerId: user.id,
      decision: body.decision,
      feedback: body.feedback,
    });
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
