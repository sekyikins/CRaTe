import { prisma } from "./prisma";

export interface StoreConfiguration {
  storeName: string;
  defaultCurrency: string;
  defaultCountryCode: string;
  timezone: string;
  taxRateBps: number; // basis points, e.g. 0 or 800 = 8.00%
  guestCheckoutEnabled: boolean;
  preordersEnabled: boolean;
  deliveryEnabled: boolean;
  collectionEnabled: boolean;
  exchangesEnabled: boolean;
  reservationTtlMinutes: number;
  returnWindowDays: number;
  paymentProvider: "mock" | "paystack" | "stripe";
  defaultDepositPercent: number;
  importRequestsEnabled: boolean;
}

export const DEFAULT_STORE_CONFIG: StoreConfiguration = {
  storeName: "CRaTe",
  defaultCurrency: process.env.DEFAULT_CURRENCY || "GHS",
  defaultCountryCode: "GH",
  timezone: "Africa/Accra",
  taxRateBps: 0,
  guestCheckoutEnabled: true,
  preordersEnabled: true,
  deliveryEnabled: true,
  collectionEnabled: true,
  exchangesEnabled: true,
  reservationTtlMinutes: 15,
  returnWindowDays: 30,
  paymentProvider:
    process.env.PAYMENT_PROVIDER === "paystack"
      ? "paystack"
      : process.env.PAYMENT_PROVIDER === "stripe"
      ? "stripe"
      : "mock",
  defaultDepositPercent: 50,
  importRequestsEnabled: true,
};

export async function getStoreConfig(): Promise<StoreConfiguration> {
  const rows = await prisma.storeSetting.findMany();
  const map: Record<string, unknown> = {};
  for (const row of rows) {
    try {
      map[row.key] = JSON.parse(row.valueJson);
    } catch {
      map[row.key] = row.valueJson;
    }
  }
  return {
    ...DEFAULT_STORE_CONFIG,
    ...(map as Partial<StoreConfiguration>),
  };
}

export async function updateStoreConfig(
  patch: Partial<StoreConfiguration>,
  actor?: { id?: string; email?: string }
): Promise<StoreConfiguration> {
  const entries = Object.entries(patch).filter(([, v]) => v !== undefined);
  await prisma.$transaction(async (tx) => {
    for (const [key, value] of entries) {
      await tx.storeSetting.upsert({
        where: { key },
        create: { key, valueJson: JSON.stringify(value) },
        update: { valueJson: JSON.stringify(value) },
      });
    }
    if (entries.length > 0) {
      await tx.auditLog.create({
        data: {
          actorId: actor?.id ?? null,
          actorEmail: actor?.email ?? null,
          action: "STORE_CONFIG_UPDATED",
          entityType: "StoreSetting",
          detailsJson: JSON.stringify(patch),
        },
      });
    }
  });
  return getStoreConfig();
}
