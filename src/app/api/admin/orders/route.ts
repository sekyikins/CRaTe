import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

export async function GET() {
  try {
    await requirePermission("orders:read");
    const orders = await prisma.order.findMany({
      include: {
        items: true,
        payments: { include: { refunds: true } },
        shipments: {
          include: { trackingEvents: { orderBy: { occurredAt: "desc" } } },
        },
        user: { select: { id: true, email: true, fullName: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return NextResponse.json({ orders });
  } catch (err) {
    return handleApiError(err);
  }
}
