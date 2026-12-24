import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { createReturnRequest } from "@/lib/services/returns";
import { handleApiError } from "@/lib/api-utils";

const returnSchema = z.object({
  orderId: z.string().min(1),
  requestType: z.enum(["RETURN", "EXCHANGE"]).default("RETURN"),
  reason: z.string().min(3),
  customerNotes: z.string().optional(),
  evidenceUrls: z.array(z.string().url()).optional(),
  items: z
    .array(
      z.object({
        orderItemId: z.string().min(1),
        quantity: z.number().int().min(1),
      })
    )
    .min(1),
});

export async function GET() {
  try {
    const user = await requireUser();
    const returns = await prisma.returnRequest.findMany({
      where: { userId: user.id },
      include: {
        order: { select: { orderNumber: true, totalCents: true, currency: true } },
        items: { include: { orderItem: true } },
        refunds: true,
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ returns });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = returnSchema.parse(await request.json());
    const returnRequest = await createReturnRequest({
      orderId: body.orderId,
      userId: user.id,
      requestType: body.requestType,
      reason: body.reason,
      customerNotes: body.customerNotes,
      evidenceUrls: body.evidenceUrls,
      items: body.items,
    });
    return NextResponse.json({ returnRequest }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
