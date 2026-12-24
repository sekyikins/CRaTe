import { prisma } from "../prisma";
import { computeAvailableQty, getDefaultLocation } from "./inventory";
import { calculateEffectivePriceCents } from "../money";

export interface CreateProductInput {
  name: string;
  slug: string;
  shortDescription: string;
  fullDescription: string;
  categoryId?: string | null;
  brandId?: string | null;
  sku: string;
  productType?: "SIMPLE" | "VARIANT";
  basePriceCents: number;
  salePriceCents?: number | null;
  currency?: string;
  specifications?: Record<string, string>;
  optionalAttributes?: Array<{ name: string; options: string[] }>;
  featured?: boolean;
  publicationStatus?: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  preorderEnabled?: boolean;
  seoTitle?: string | null;
  seoDescription?: string | null;
  initialStock?: number;
  lowStockThreshold?: number;
  unitCostCents?: number | null;
  images?: Array<{ url: string; altText?: string; isPrimary?: boolean }>;
  variants?: Array<{
    sku: string;
    title: string;
    basePriceCents?: number | null;
    salePriceCents?: number | null;
    imageUrl?: string | null;
    initialStock?: number;
    lowStockThreshold?: number;
    unitCostCents?: number | null;
    attributeValueIds?: string[];
  }>;
  actorId?: string | null;
}

export async function createProductWithInventory(input: CreateProductInput) {
  return prisma.$transaction(async (tx) => {
    const location = await getDefaultLocation(tx);
    const productType =
      input.productType || (input.variants && input.variants.length > 0 ? "VARIANT" : "SIMPLE");

    const product = await tx.product.create({
      data: {
        name: input.name,
        slug: input.slug,
        shortDescription: input.shortDescription,
        fullDescription: input.fullDescription,
        categoryId: input.categoryId ?? null,
        brandId: input.brandId ?? null,
        sku: input.sku,
        productType,
        basePriceCents: input.basePriceCents,
        salePriceCents: input.salePriceCents ?? null,
        currency: input.currency || "USD",
        specificationsJson: input.specifications
          ? JSON.stringify(input.specifications)
          : null,
        optionalAttributesJson: input.optionalAttributes
          ? JSON.stringify(input.optionalAttributes)
          : null,
        featured: input.featured ?? false,
        publicationStatus: input.publicationStatus || "DRAFT",
        preorderEnabled: input.preorderEnabled ?? false,
        seoTitle: input.seoTitle ?? null,
        seoDescription: input.seoDescription ?? null,
        images: input.images?.length
          ? {
              create: input.images.map((img, idx) => ({
                url: img.url,
                altText: img.altText || input.name,
                isPrimary: img.isPrimary ?? idx === 0,
                sortOrder: idx,
              })),
            }
          : undefined,
      },
    });

    if (productType === "VARIANT" && input.variants && input.variants.length > 0) {
      for (const v of input.variants) {
        const variant = await tx.productVariant.create({
          data: {
            productId: product.id,
            sku: v.sku,
            title: v.title,
            basePriceCents: v.basePriceCents ?? null,
            salePriceCents: v.salePriceCents ?? null,
            imageUrl: v.imageUrl ?? null,
            attributes: v.attributeValueIds?.length
              ? {
                  create: v.attributeValueIds.map((attributeValueId) => ({
                    attributeValueId,
                  })),
                }
              : undefined,
          },
        });

        const stock = v.initialStock ?? 0;
        const inv = await tx.inventoryItem.create({
          data: {
            productId: product.id,
            variantId: variant.id,
            locationId: location.id,
            stockQty: stock,
            lowStockThreshold: v.lowStockThreshold ?? 5,
            unitCostCents: v.unitCostCents ?? null,
          },
        });

        if (stock > 0) {
          await tx.inventoryMovement.create({
            data: {
              inventoryItemId: inv.id,
              movementType: "RECEIVE",
              previousQty: 0,
              adjustmentQty: stock,
              resultingQty: stock,
              reason: "Initial variant stock",
              actorType: "ADMIN",
              actorId: input.actorId ?? null,
            },
          });
        }
      }
    } else {
      const stock = input.initialStock ?? 0;
      const inv = await tx.inventoryItem.create({
        data: {
          productId: product.id,
          variantId: null,
          locationId: location.id,
          stockQty: stock,
          lowStockThreshold: input.lowStockThreshold ?? 5,
          unitCostCents: input.unitCostCents ?? null,
        },
      });
      if (stock > 0) {
        await tx.inventoryMovement.create({
          data: {
            inventoryItemId: inv.id,
            movementType: "RECEIVE",
            previousQty: 0,
            adjustmentQty: stock,
            resultingQty: stock,
            reason: "Initial product stock",
            actorType: "ADMIN",
            actorId: input.actorId ?? null,
          },
        });
      }
    }

    return tx.product.findUniqueOrThrow({
      where: { id: product.id },
      include: {
        category: true,
        brand: true,
        images: { orderBy: { sortOrder: "asc" } },
        variants: {
          include: {
            attributes: { include: { attributeValue: { include: { attribute: true } } } },
            inventoryItems: true,
          },
        },
        inventoryItems: true,
      },
    });
  });
}

export async function listStorefrontProducts(filters?: {
  q?: string;
  categorySlug?: string;
  brandSlug?: string;
  featured?: boolean;
  inStockOnly?: boolean;
  minPriceCents?: number;
  maxPriceCents?: number;
  sort?: "newest" | "price_asc" | "price_desc" | "featured";
  limit?: number;
}) {
  const products = await prisma.product.findMany({
    where: {
      publicationStatus: "PUBLISHED",
      ...(filters?.featured !== undefined ? { featured: filters.featured } : {}),
      ...(filters?.categorySlug
        ? { category: { slug: filters.categorySlug } }
        : {}),
      ...(filters?.brandSlug ? { brand: { slug: filters.brandSlug } } : {}),
      ...(filters?.q
        ? {
            OR: [
              { name: { contains: filters.q } },
              { shortDescription: { contains: filters.q } },
              { sku: { contains: filters.q } },
            ],
          }
        : {}),
    },
    include: {
      category: true,
      brand: true,
      images: { orderBy: { sortOrder: "asc" } },
      variants: { where: { isActive: true }, include: { inventoryItems: true } },
      inventoryItems: true,
    },
    orderBy:
      filters?.sort === "featured"
        ? [{ featured: "desc" }, { createdAt: "desc" }]
        : { createdAt: "desc" },
  });

  let mapped = products.map((p) => {
    const effectivePriceCents = calculateEffectivePriceCents(
      p.basePriceCents,
      p.salePriceCents
    );
    const totalAvailable = p.inventoryItems.reduce(
      (sum, inv) => sum + computeAvailableQty(inv),
      0
    );
    const primaryImage =
      p.images.find((i) => i.isPrimary)?.url || p.images[0]?.url || null;

    return {
      ...p,
      effectivePriceCents,
      totalAvailable,
      primaryImage,
      availabilityStatus:
        totalAvailable > 0
          ? "IN_STOCK"
          : p.preorderEnabled
          ? "PREORDER"
          : "OUT_OF_STOCK",
    };
  });

  if (filters?.inStockOnly) {
    mapped = mapped.filter(
      (p) => p.totalAvailable > 0 || p.preorderEnabled
    );
  }
  if (filters?.minPriceCents !== undefined) {
    mapped = mapped.filter((p) => p.effectivePriceCents >= filters.minPriceCents!);
  }
  if (filters?.maxPriceCents !== undefined) {
    mapped = mapped.filter((p) => p.effectivePriceCents <= filters.maxPriceCents!);
  }
  if (filters?.sort === "price_asc") {
    mapped.sort((a, b) => a.effectivePriceCents - b.effectivePriceCents);
  } else if (filters?.sort === "price_desc") {
    mapped.sort((a, b) => b.effectivePriceCents - a.effectivePriceCents);
  }
  if (filters?.limit) {
    mapped = mapped.slice(0, filters.limit);
  }

  return mapped;
}

export async function getProductBySlug(slug: string) {
  const product = await prisma.product.findUnique({
    where: { slug },
    include: {
      category: true,
      brand: true,
      images: { orderBy: { sortOrder: "asc" } },
      variants: {
        where: { isActive: true },
        include: {
          attributes: {
            include: { attributeValue: { include: { attribute: true } } },
          },
          inventoryItems: true,
        },
      },
      inventoryItems: true,
    },
  });

  if (!product) return null;

  const variants = product.variants.map((v) => {
    const availableQty = v.inventoryItems.reduce(
      (s, inv) => s + computeAvailableQty(inv),
      0
    );
    const base = v.basePriceCents ?? product.basePriceCents;
    const sale = v.salePriceCents ?? product.salePriceCents;
    return {
      ...v,
      basePriceCents: base,
      salePriceCents: sale,
      effectivePriceCents: calculateEffectivePriceCents(base, sale),
      availableQty,
    };
  });

  const totalAvailable =
    product.productType === "VARIANT"
      ? variants.reduce((s, v) => s + v.availableQty, 0)
      : product.inventoryItems
          .filter((i) => i.variantId === null)
          .reduce((s, inv) => s + computeAvailableQty(inv), 0);

  return {
    ...product,
    variants,
    effectivePriceCents: calculateEffectivePriceCents(
      product.basePriceCents,
      product.salePriceCents
    ),
    totalAvailable,
    specifications: product.specificationsJson
      ? (JSON.parse(product.specificationsJson) as Record<string, string>)
      : {},
  };
}
