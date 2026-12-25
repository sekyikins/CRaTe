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

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const result = await createImportRequest({
      ...body,
      customerId: user.id,
      guestName: user.fullName,
      guestEmail: user.email,
      guestPhone: user.phone,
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
