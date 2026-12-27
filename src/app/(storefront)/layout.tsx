import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { AnnouncementBar } from "@/components/storefront/AnnouncementBar";
import { CartDrawer, type SuggestedProduct } from "@/components/storefront/CartDrawer";
import { getCurrentUser } from "@/lib/auth";
import { getStoreConfig } from "@/lib/config";
import { prisma } from "@/lib/prisma";
import { computeAvailableQty } from "@/lib/services/inventory";
import { calculateEffectivePriceCents } from "@/lib/money";

export default async function StorefrontLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, config, categories, activeBatch, deliveryMethod, suggestionRows] =
    await Promise.all([
      getCurrentUser(),
      getStoreConfig(),
      prisma.productCategory.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
        select: { id: true, name: true, slug: true },
      }),
      prisma.importBatch.findFirst({
        where: { status: "OPEN_FOR_REQUESTS" },
        orderBy: { createdAt: "desc" },
        include: { _count: { select: { allocations: true } } },
      }),
      prisma.fulfilmentMethod.findFirst({
        where: {
          isEnabled: true,
          fulfilmentType: "DELIVERY",
          freeThresholdCents: { not: null },
        },
        orderBy: { sortOrder: "asc" },
        select: { freeThresholdCents: true },
      }),
      prisma.product.findMany({
        where: { publicationStatus: "PUBLISHED" },
        take: 6,
        orderBy: { featured: "desc" },
        include: {
          images: { orderBy: { sortOrder: "asc" }, take: 1 },
          variants: { where: { isActive: true }, take: 1 },
          inventoryItems: true,
        },
      }),
    ]);

  const freeThresholdCents = deliveryMethod?.freeThresholdCents ?? null;

  const suggestions: SuggestedProduct[] = suggestionRows.map((p) => {
    const totalAvailable = p.inventoryItems.reduce(
      (s, i) => s + computeAvailableQty(i),
      0
    );
    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      effectivePriceCents: calculateEffectivePriceCents(
        p.basePriceCents,
        p.salePriceCents
      ),
      currency: p.currency,
      primaryImage: p.images[0]?.url || null,
      productType: p.productType,
      defaultVariantId:
        p.productType === "VARIANT" ? p.variants[0]?.id ?? null : null,
      totalAvailable,
    };
  });

  return (
    <div className="min-h-screen flex flex-col bg-cream text-ink">
      <AnnouncementBar
        activeBatch={
          activeBatch
            ? {
                batchNumber: activeBatch.batchNumber,
                name: activeBatch.name,
                closingDateIso: activeBatch.closingDate
                  ? activeBatch.closingDate.toISOString()
                  : null,
                confirmedCount: activeBatch._count.allocations,
              }
            : null
        }
        freeDeliveryThresholdCents={freeThresholdCents}
        currency={config.defaultCurrency}
      />
      <Navbar initialUser={user} categories={categories} />
      <main className="flex-1">{children}</main>
      <Footer />
      <CartDrawer
        freeDeliveryThresholdCents={freeThresholdCents}
        suggestions={suggestions}
      />
    </div>
  );
}
