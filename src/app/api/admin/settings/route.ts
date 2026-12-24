import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { getStoreConfig, updateStoreConfig } from "@/lib/config";
import { handleApiError } from "@/lib/api-utils";

const settingsSchema = z.object({
  storeName: z.string().min(1).optional(),
  defaultCurrency: z.string().length(3).optional(),
  taxRateBps: z.number().int().min(0).max(5000).optional(),
  guestCheckoutEnabled: z.boolean().optional(),
  preordersEnabled: z.boolean().optional(),
  deliveryEnabled: z.boolean().optional(),
  collectionEnabled: z.boolean().optional(),
  exchangesEnabled: z.boolean().optional(),
  reservationTtlMinutes: z.number().int().min(1).max(240).optional(),
  returnWindowDays: z.number().int().min(1).max(365).optional(),
  paymentProvider: z.enum(["mock", "stripe"]).optional(),
});

export async function GET() {
  try {
    await requirePermission("settings:read");
    const config = await getStoreConfig();
    return NextResponse.json({ config });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requirePermission("settings:manage");
    const body = settingsSchema.parse(await request.json());
    const config = await updateStoreConfig(body, {
      id: admin.id,
      email: admin.email,
    });
    return NextResponse.json({ config });
  } catch (err) {
    return handleApiError(err);
  }
}
