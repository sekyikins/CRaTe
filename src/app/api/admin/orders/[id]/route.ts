import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { cancelOrder } from "@/lib/services/orders";
import { handleApiError } from "@/lib/api-utils";

const actionSchema = z.object({
  action: z.enum(["cancel", "update_status"]),
  reason: z.string().optional(),
  orderStatus: z.string().optional(),
  notes: z.string().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = actionSchema.parse(await request.json());

    if (body.action === "cancel") {
      const admin = await requirePermission("orders:cancel");
      const result = await cancelOrder({
        orderId: id,
        reason: body.reason || "Cancelled by administrator",
        actorId: admin.id,
        actorType: "ADMIN",
      });
      return NextResponse.json(result);
    }

    await requirePermission("orders:manage");

    const updated = await prisma.order.update({
      where: { id },
      data: {
        ...(body.orderStatus ? { orderStatus: body.orderStatus } : {}),
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
      },
    });
    return NextResponse.json({ order: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
