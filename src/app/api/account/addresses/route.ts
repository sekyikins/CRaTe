import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

const addressSchema = z.object({
  label: z.string().min(1).default("Home"),
  recipientName: z.string().min(2),
  phone: z.string().optional().nullable(),
  line1: z.string().min(2),
  line2: z.string().optional().nullable(),
  city: z.string().min(1),
  stateProvince: z.string().optional().nullable(),
  postalCode: z.string().min(2),
  countryCode: z.string().min(2).max(3).default("US"),
  isDefaultShip: z.boolean().optional(),
});

export async function GET() {
  try {
    const user = await requireUser();
    const addresses = await prisma.customerAddress.findMany({
      where: { userId: user.id },
      orderBy: [{ isDefaultShip: "desc" }, { createdAt: "desc" }],
    });
    return NextResponse.json({ addresses });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = addressSchema.parse(await request.json());
    if (body.isDefaultShip) {
      await prisma.customerAddress.updateMany({
        where: { userId: user.id },
        data: { isDefaultShip: false },
      });
    }
    const address = await prisma.customerAddress.create({
      data: {
        userId: user.id,
        label: body.label,
        recipientName: body.recipientName,
        phone: body.phone ?? null,
        line1: body.line1,
        line2: body.line2 ?? null,
        city: body.city,
        stateProvince: body.stateProvince ?? null,
        postalCode: body.postalCode,
        countryCode: body.countryCode.toUpperCase(),
        isDefaultShip: body.isDefaultShip ?? false,
      },
    });
    return NextResponse.json({ address }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Address id required" }, { status: 400 });
    }
    await prisma.customerAddress.deleteMany({
      where: { id, userId: user.id },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
