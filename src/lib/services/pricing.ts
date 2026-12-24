import { prisma } from "../prisma";
import { calculateEffectivePriceCents } from "../money";
import { getStoreConfig } from "../config";

export interface PricedLineItem {
  productId: string;
  variantId: string | null;
  productName: string;
  sku: string;
  variantLabel: string | null;
  imageUrl: string | null;
  quantity: number;
  basePriceCents: number;
  unitPriceCents: number;
  lineTotalCents: number;
  availableQty: number;
  preorderEnabled: boolean;
  isPurchasable: boolean;
  unavailableReason?: string;
}

export async function calculateDeliveryFee(params: {
  fulfilmentMethodId?: string | null;
  countryCode?: string | null;
  subtotalCents: number;
}): Promise<{
  deliveryFeeCents: number;
  fulfilmentType: "DELIVERY" | "COLLECTION";
  methodName: string | null;
  estimatedWindow: string | null;
}> {
  if (!params.fulfilmentMethodId) {
    return {
      deliveryFeeCents: 0,
      fulfilmentType: "DELIVERY",
      methodName: null,
      estimatedWindow: null,
    };
  }

  const method = await prisma.fulfilmentMethod.findUnique({
    where: { id: params.fulfilmentMethodId },
  });

  if (!method || !method.isEnabled) {
    throw new Error("Selected fulfilment method is not available");
  }

  if (method.fulfilmentType === "COLLECTION") {
    return {
      deliveryFeeCents: 0,
      fulfilmentType: "COLLECTION",
      methodName: method.name,
      estimatedWindow: method.estimatedWindow,
    };
  }

  // Delivery fee calculation: check free threshold first, then delivery zones/rates, fallback to method baseFeeCents
  if (
    method.freeThresholdCents !== null &&
    method.freeThresholdCents !== undefined &&
    params.subtotalCents >= method.freeThresholdCents
  ) {
    return {
      deliveryFeeCents: 0,
      fulfilmentType: "DELIVERY",
      methodName: method.name,
      estimatedWindow: method.estimatedWindow,
    };
  }

  let feeCents = method.baseFeeCents;
  let estimatedWindow = method.estimatedWindow;

  if (params.countryCode) {
    const zones = await prisma.deliveryZone.findMany({
      where: { isActive: true },
      include: { rates: { where: { isActive: true }, orderBy: { minSubtotalCents: "desc" } } },
    });

    const countryUpper = params.countryCode.toUpperCase();
    for (const zone of zones) {
      let countries: string[] = [];
      try {
        countries = JSON.parse(zone.countriesJson);
      } catch {
        countries = [];
      }
      if (countries.map((c) => c.toUpperCase()).includes(countryUpper)) {
        const matchingRate = zone.rates.find(
          (r) =>
            params.subtotalCents >= r.minSubtotalCents &&
            (r.maxSubtotalCents === null || params.subtotalCents <= r.maxSubtotalCents)
        );
        if (matchingRate) {
          // If express method has a higher base fee than standard zone rate, preserve the higher surcharge
          feeCents =
            method.code.includes("express") && method.baseFeeCents > matchingRate.feeCents
              ? method.baseFeeCents
              : matchingRate.feeCents;
          estimatedWindow = matchingRate.estimatedWindow || estimatedWindow;
        }
        break;
      }
    }
  }

  return {
    deliveryFeeCents: feeCents,
    fulfilmentType: "DELIVERY",
    methodName: method.name,
    estimatedWindow,
  };
}

export async function evaluateDiscountCode(params: {
  code?: string | null;
  subtotalCents: number;
  deliveryFeeCents: number;
}): Promise<{
  valid: boolean;
  discountCodeId: string | null;
  code: string | null;
  discountCents: number;
  freeDelivery: boolean;
  error?: string;
}> {
  if (!params.code || !params.code.trim()) {
    return {
      valid: false,
      discountCodeId: null,
      code: null,
      discountCents: 0,
      freeDelivery: false,
    };
  }

  const normalized = params.code.trim().toUpperCase();
  const dc = await prisma.discountCode.findUnique({
    where: { code: normalized },
  });

  if (!dc || !dc.isActive) {
    return {
      valid: false,
      discountCodeId: null,
      code: normalized,
      discountCents: 0,
      freeDelivery: false,
      error: "Discount code is invalid or inactive",
    };
  }

  const now = new Date();
  if (dc.startsAt && dc.startsAt > now) {
    return {
      valid: false,
      discountCodeId: null,
      code: normalized,
      discountCents: 0,
      freeDelivery: false,
      error: "Discount code is not yet active",
    };
  }
  if (dc.endsAt && dc.endsAt < now) {
    return {
      valid: false,
      discountCodeId: null,
      code: normalized,
      discountCents: 0,
      freeDelivery: false,
      error: "Discount code has expired",
    };
  }
  if (dc.maxUses !== null && dc.usedCount >= dc.maxUses) {
    return {
      valid: false,
      discountCodeId: null,
      code: normalized,
      discountCents: 0,
      freeDelivery: false,
      error: "Discount code usage limit reached",
    };
  }
  if (params.subtotalCents < dc.minOrderCents) {
    return {
      valid: false,
      discountCodeId: null,
      code: normalized,
      discountCents: 0,
      freeDelivery: false,
      error: `Minimum order of $${(dc.minOrderCents / 100).toFixed(2)} required`,
    };
  }

  let discountCents = 0;
  let freeDelivery = false;

  if (dc.discountType === "PERCENTAGE") {
    discountCents = Math.round((params.subtotalCents * dc.value) / 100);
  } else if (dc.discountType === "FIXED_AMOUNT") {
    discountCents = Math.min(params.subtotalCents, dc.value);
  } else if (dc.discountType === "FREE_DELIVERY") {
    freeDelivery = true;
    discountCents = 0;
  }

  return {
    valid: true,
    discountCodeId: dc.id,
    code: dc.code,
    discountCents,
    freeDelivery,
  };
}

export async function priceCartItems(
  rawItems: Array<{
    productId: string;
    variantId: string | null;
    quantity: number;
  }>,
  options?: {
    discountCode?: string | null;
    fulfilmentMethodId?: string | null;
    countryCode?: string | null;
  }
) {
  const config = await getStoreConfig();
  const pricedItems: PricedLineItem[] = [];

  for (const item of rawItems) {
    const product = await prisma.product.findUnique({
      where: { id: item.productId },
      include: {
        images: { orderBy: { sortOrder: "asc" } },
        variants: { where: { isActive: true } },
        inventoryItems: true,
      },
    });

    if (!product) {
      pricedItems.push({
        productId: item.productId,
        variantId: item.variantId,
        productName: "Unavailable Product",
        sku: "N/A",
        variantLabel: null,
        imageUrl: null,
        quantity: item.quantity,
        basePriceCents: 0,
        unitPriceCents: 0,
        lineTotalCents: 0,
        availableQty: 0,
        preorderEnabled: false,
        isPurchasable: false,
        unavailableReason: "Product no longer exists",
      });
      continue;
    }

    const variant = item.variantId
      ? product.variants.find((v) => v.id === item.variantId) ?? null
      : null;

    const inv = product.inventoryItems.find(
      (i) => i.variantId === (variant?.id ?? null)
    );
    const availableQty = inv
      ? Math.max(0, inv.stockQty - inv.reservedQty - inv.damagedQty)
      : 0;

    const basePriceCents = variant?.basePriceCents ?? product.basePriceCents;
    const salePriceCents =
      variant !== null
        ? variant.salePriceCents ?? product.salePriceCents
        : product.salePriceCents;
    const unitPriceCents = calculateEffectivePriceCents(
      basePriceCents,
      salePriceCents
    );

    const primaryImage =
      variant?.imageUrl ||
      product.images.find((img) => img.isPrimary)?.url ||
      product.images[0]?.url ||
      null;

    let isPurchasable = true;
    let unavailableReason: string | undefined;

    if (product.publicationStatus !== "PUBLISHED") {
      isPurchasable = false;
      unavailableReason = "Product is not currently published";
    } else if (product.productType === "VARIANT" && !variant) {
      isPurchasable = false;
      unavailableReason = "Please select an active product variant";
    } else if (availableQty < item.quantity) {
      if (config.preordersEnabled && product.preorderEnabled) {
        isPurchasable = true;
      } else {
        isPurchasable = false;
        unavailableReason =
          availableQty === 0
            ? "Out of stock"
            : `Only ${availableQty} unit(s) available`;
      }
    }

    pricedItems.push({
      productId: product.id,
      variantId: variant?.id ?? null,
      productName: product.name,
      sku: variant?.sku ?? product.sku,
      variantLabel: variant?.title ?? null,
      imageUrl: primaryImage,
      quantity: item.quantity,
      basePriceCents,
      unitPriceCents,
      lineTotalCents: unitPriceCents * item.quantity,
      availableQty,
      preorderEnabled: product.preorderEnabled && config.preordersEnabled,
      isPurchasable,
      unavailableReason,
    });
  }

  const subtotalCents = pricedItems.reduce((sum, i) => sum + i.lineTotalCents, 0);

  const deliveryCalc = await calculateDeliveryFee({
    fulfilmentMethodId: options?.fulfilmentMethodId,
    countryCode: options?.countryCode,
    subtotalCents,
  });

  const discountCalc = await evaluateDiscountCode({
    code: options?.discountCode,
    subtotalCents,
    deliveryFeeCents: deliveryCalc.deliveryFeeCents,
  });

  const effectiveDeliveryFeeCents = discountCalc.freeDelivery
    ? 0
    : deliveryCalc.deliveryFeeCents;
  const taxableCents = Math.max(0, subtotalCents - discountCalc.discountCents);
  const taxCents = Math.round((taxableCents * config.taxRateBps) / 10000);
  const totalCents = taxableCents + effectiveDeliveryFeeCents + taxCents;

  return {
    currency: config.defaultCurrency,
    items: pricedItems,
    subtotalCents,
    discountCents: discountCalc.discountCents,
    discountCode: discountCalc.valid ? discountCalc.code : null,
    discountCodeId: discountCalc.valid ? discountCalc.discountCodeId : null,
    discountError: discountCalc.error,
    deliveryFeeCents: effectiveDeliveryFeeCents,
    fulfilmentType: deliveryCalc.fulfilmentType,
    fulfilmentMethodName: deliveryCalc.methodName,
    estimatedWindow: deliveryCalc.estimatedWindow,
    taxCents,
    totalCents,
  };
}
