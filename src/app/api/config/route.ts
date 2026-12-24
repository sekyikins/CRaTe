import { NextResponse } from "next/server";
import { getStoreConfig } from "@/lib/config";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/api-utils";

export async function GET() {
  try {
    const config = await getStoreConfig();
    const methods = await prisma.fulfilmentMethod.findMany({
      where: {
        isEnabled: true,
        OR: [
          ...(config.deliveryEnabled ? [{ fulfilmentType: "DELIVERY" }] : []),
          ...(config.collectionEnabled ? [{ fulfilmentType: "COLLECTION" }] : []),
        ],
      },
      orderBy: { sortOrder: "asc" },
      include: { provider: { select: { key: true, name: true, type: true } } },
    });

    const zones = await prisma.deliveryZone.findMany({
      where: { isActive: true },
      include: { rates: { where: { isActive: true } } },
    });

    return NextResponse.json({
      config,
      fulfilmentMethods: methods,
      deliveryZones: zones,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
