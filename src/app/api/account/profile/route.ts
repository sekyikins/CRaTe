import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

const updateProfileSchema = z.object({
  fullName: z.string().min(2),
  phone: z.string().nullable().optional(),
});

export async function GET() {
  try {
    const user = await requireUser();
    const addresses = await prisma.customerAddress.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ user, addresses });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    const body = updateProfileSchema.parse(await request.json());
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        fullName: body.fullName.trim(),
        phone: body.phone?.trim() || null,
      },
      select: { id: true, email: true, fullName: true, phone: true, role: true },
    });
    return NextResponse.json({ user: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
