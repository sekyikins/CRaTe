import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

const assistSchema = z.object({
  customerId: z.string().min(1),
  title: z.string().min(2).max(160),
  message: z.string().min(3).max(2000),
  notifyCustomer: z.boolean().default(true),
});

export async function GET(request: Request) {
  try {
    await requirePermission("customers:read");
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim();

    const customers = await prisma.user.findMany({
      where: {
        role: "CUSTOMER",
        ...(q
          ? {
              OR: [
                { fullName: { contains: q } },
                { email: { contains: q } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        isActive: true,
        createdAt: true,
        orders: {
          orderBy: { createdAt: "desc" },
          take: 5,
          select: {
            id: true,
            orderNumber: true,
            orderStatus: true,
            paymentStatus: true,
            fulfilmentStatus: true,
            totalCents: true,
            currency: true,
            createdAt: true,
          },
        },
        _count: {
          select: { orders: true, returnRequests: true, addresses: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json({ customers });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const staff = await requirePermission("customers:assist");
    const body = assistSchema.parse(await request.json());

    const customer = await prisma.user.findUnique({
      where: { id: body.customerId },
      select: { id: true, email: true, fullName: true },
    });
    if (!customer) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      if (body.notifyCustomer) {
        await tx.notification.create({
          data: {
            userId: customer.id,
            email: customer.email,
            type: "SUPPORT_ASSISTANCE",
            title: body.title,
            message: body.message,
            linkUrl: "/account",
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: staff.id,
          actorEmail: staff.email,
          action: "CUSTOMER_SUPPORT_ASSISTED",
          entityType: "User",
          entityId: customer.id,
          detailsJson: JSON.stringify({
            title: body.title,
            message: body.message,
            notifyCustomer: body.notifyCustomer,
          }),
        },
      });
    });

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
