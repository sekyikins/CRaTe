import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import {
  inspectReturnItemAndUpdateRequest,
  processReturnRefund,
  reviewReturnRequest,
} from "@/lib/services/returns";
import { handleApiError } from "@/lib/api-utils";

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("review"),
    returnRequestId: z.string().min(1),
    decision: z.enum(["APPROVED", "REJECTED", "RECEIVED"]),
    adminNotes: z.string().optional(),
  }),
  z.object({
    action: z.literal("inspect"),
    returnItemId: z.string().min(1),
    condition: z.enum(["LIKE_NEW", "OPENED", "DAMAGED", "DEFECTIVE"]),
    restockDecision: z.enum(["RESTOCKED", "DAMAGED", "DISCARDED"]),
    inspectionNotes: z.string().optional(),
  }),
  z.object({
    action: z.literal("refund"),
    returnRequestId: z.string().min(1),
    amountCents: z.number().int().positive().optional(),
    reason: z.string().optional(),
  }),
]);

export async function GET() {
  try {
    await requirePermission("returns:read");
    const returns = await prisma.returnRequest.findMany({
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            customerName: true,
            totalCents: true,
            currency: true,
            paymentStatus: true,
          },
        },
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

export async function PATCH(request: Request) {
  try {
    const body = actionSchema.parse(await request.json());

    if (body.action === "review") {
      const admin = await requirePermission("returns:review");
      const updated = await reviewReturnRequest({
        returnRequestId: body.returnRequestId,
        decision: body.decision,
        adminNotes: body.adminNotes,
        reviewerUserId: admin.id,
      });
      return NextResponse.json({ returnRequest: updated });
    }

    if (body.action === "inspect") {
      const admin = await requirePermission("returns:inspect");
      const item = await inspectReturnItemAndUpdateRequest({
        returnItemId: body.returnItemId,
        condition: body.condition,
        restockDecision: body.restockDecision,
        inspectionNotes: body.inspectionNotes,
        inspectedByUserId: admin.id,
      });
      return NextResponse.json({ returnItem: item });
    }

    const admin = await requirePermission("returns:refund");
    const refund = await processReturnRefund({
      returnRequestId: body.returnRequestId,
      amountCents: body.amountCents,
      reason: body.reason,
      processedByUserId: admin.id,
    });
    return NextResponse.json({ refund });
  } catch (err) {
    return handleApiError(err);
  }
}
