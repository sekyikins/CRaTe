import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

export async function GET() {
  try {
    const user = await requireUser();
    const orders = await prisma.order.findMany({
      where: { userId: user.id },
      include: {
        items: true,
        payments: { include: { refunds: true } },
        shipments: {
          include: { trackingEvents: { orderBy: { occurredAt: "desc" } } },
        },
        returnRequests: { include: { items: true, refunds: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ orders });
  } catch (err) {
    return handleApiError(err);
  }
}
