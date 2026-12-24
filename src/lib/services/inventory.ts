import { Prisma } from "@prisma/client";
import { prisma } from "../prisma";

export class InsufficientStockError extends Error {
  productId: string;
  variantId: string | null;
  requested: number;
  available: number;

  constructor(params: {
    productId: string;
    variantId: string | null;
    requested: number;
    available: number;
    label?: string;
  }) {
    super(
      `Insufficient stock for ${params.label || params.productId}: requested ${params.requested}, available ${params.available}`
    );
    this.name = "InsufficientStockError";
    this.productId = params.productId;
    this.variantId = params.variantId;
    this.requested = params.requested;
    this.available = params.available;
  }
}

export function computeAvailableQty(item: {
  stockQty: number;
  reservedQty: number;
  damagedQty: number;
}): number {
  return Math.max(0, item.stockQty - item.reservedQty - item.damagedQty);
}

export async function getDefaultLocation(
  tx: Prisma.TransactionClient | typeof prisma = prisma
) {
  let loc = await tx.inventoryLocation.findFirst({
    where: { isDefault: true, isActive: true },
  });
  if (!loc) {
    loc = await tx.inventoryLocation.findFirst({ where: { isActive: true } });
  }
  if (!loc) {
    loc = await tx.inventoryLocation.create({
      data: {
        code: "MAIN-01",
        name: "Primary Fulfilment Stockroom",
        isDefault: true,
        isActive: true,
      },
    });
  }
  return loc;
}

export async function getOrCreateInventoryItem(
  tx: Prisma.TransactionClient | typeof prisma,
  productId: string,
  variantId: string | null
) {
  const location = await getDefaultLocation(tx);
  let item = await tx.inventoryItem.findFirst({
    where: { productId, variantId, locationId: location.id },
  });
  if (!item) {
    item = await tx.inventoryItem.create({
      data: {
        productId,
        variantId,
        locationId: location.id,
        stockQty: 0,
        reservedQty: 0,
        soldQty: 0,
        damagedQty: 0,
      },
    });
  }
  return item;
}

/**
 * Releases expired ACTIVE stock reservations atomically.
 * Safe against concurrent sweeps because each update checks status = 'ACTIVE'.
 */
export async function releaseExpiredReservations(
  tx?: Prisma.TransactionClient,
  inventoryItemId?: string
): Promise<number> {
  const run = async (client: Prisma.TransactionClient) => {
    const now = new Date();
    const expired = await client.stockReservation.findMany({
      where: {
        status: "ACTIVE",
        expiresAt: { lte: now },
        ...(inventoryItemId ? { inventoryItemId } : {}),
      },
      include: { inventoryItem: true },
    });

    let releasedCount = 0;
    for (const res of expired) {
      const updated = await client.stockReservation.updateMany({
        where: { id: res.id, status: "ACTIVE" },
        data: { status: "EXPIRED", releasedAt: now },
      });
      if (updated.count === 0) continue;

      const inv = await client.inventoryItem.findUnique({
        where: { id: res.inventoryItemId },
      });
      if (!inv) continue;

      const prevAvailable = computeAvailableQty(inv);
      const newReserved = Math.max(0, inv.reservedQty - res.quantity);

      await client.inventoryItem.update({
        where: { id: inv.id },
        data: { reservedQty: newReserved },
      });

      const newAvailable = Math.max(0, inv.stockQty - newReserved - inv.damagedQty);

      await client.inventoryMovement.create({
        data: {
          inventoryItemId: inv.id,
          movementType: "RELEASE",
          previousQty: prevAvailable,
          adjustmentQty: res.quantity,
          resultingQty: newAvailable,
          reason: "Stock reservation expired",
          actorType: "SYSTEM",
          orderId: res.orderId,
        },
      });

      if (res.orderId) {
        await client.order.updateMany({
          where: {
            id: res.orderId,
            paymentStatus: "PENDING",
            orderStatus: "PENDING_PAYMENT",
          },
          data: {
            orderStatus: "CANCELLED",
            fulfilmentStatus: "CANCELLED",
            cancelledAt: now,
          },
        });
      }

      releasedCount++;
    }
    return releasedCount;
  };

  if (tx) return run(tx);
  return prisma.$transaction((client) => run(client));
}

/**
 * Concurrency-safe stock reservation for an order inside a transaction.
 * Uses an atomic conditional UPDATE so two concurrent buyers cannot both claim
 * the final available unit.
 */
export async function reserveStockForOrder(
  tx: Prisma.TransactionClient,
  params: {
    orderId: string;
    cartId?: string | null;
    ttlMinutes: number;
    allowPreorder?: boolean;
    items: Array<{
      productId: string;
      variantId: string | null;
      quantity: number;
      label: string;
      preorderEnabled?: boolean;
    }>;
  }
) {
  await releaseExpiredReservations(tx);

  const expiresAt = new Date(Date.now() + params.ttlMinutes * 60 * 1000);
  const createdReservations = [];

  for (const item of params.items) {
    const inv = await getOrCreateInventoryItem(tx, item.productId, item.variantId);
    const prevAvailable = computeAvailableQty(inv);

    // Atomic conditional update: succeeds only if (stockQty - reservedQty - damagedQty) >= quantity
    const affected = await tx.$executeRaw`
      UPDATE InventoryItem
      SET reservedQty = reservedQty + ${item.quantity}, updatedAt = CURRENT_TIMESTAMP
      WHERE id = ${inv.id}
        AND (stockQty - reservedQty - damagedQty) >= ${item.quantity}
    `;

    if (affected === 0) {
      if (params.allowPreorder && item.preorderEnabled) {
        // Preorder permitted: no physical stock reserved now; handled on replenishment
        continue;
      }
      const latest = await tx.inventoryItem.findUnique({ where: { id: inv.id } });
      throw new InsufficientStockError({
        productId: item.productId,
        variantId: item.variantId,
        requested: item.quantity,
        available: latest ? computeAvailableQty(latest) : 0,
        label: item.label,
      });
    }

    const reservation = await tx.stockReservation.create({
      data: {
        inventoryItemId: inv.id,
        cartId: params.cartId ?? null,
        orderId: params.orderId,
        quantity: item.quantity,
        status: "ACTIVE",
        expiresAt,
      },
    });
    createdReservations.push(reservation);

    await tx.inventoryMovement.create({
      data: {
        inventoryItemId: inv.id,
        movementType: "RESERVE",
        previousQty: prevAvailable,
        adjustmentQty: -item.quantity,
        resultingQty: Math.max(0, prevAvailable - item.quantity),
        reason: "Checkout stock reservation",
        actorType: "SYSTEM",
        orderId: params.orderId,
      },
    });
  }

  return createdReservations;
}

/**
 * Converts ACTIVE reservations for an order into SOLD stock after confirmed payment.
 */
export async function convertReservationsToSold(
  tx: Prisma.TransactionClient,
  params: {
    orderId: string;
    actorType?: string;
    actorId?: string | null;
  }
) {
  const now = new Date();
  const reservations = await tx.stockReservation.findMany({
    where: { orderId: params.orderId, status: "ACTIVE" },
  });

  for (const res of reservations) {
    const updated = await tx.stockReservation.updateMany({
      where: { id: res.id, status: "ACTIVE" },
      data: { status: "CONVERTED", convertedAt: now },
    });
    if (updated.count === 0) continue;

    const inv = await tx.inventoryItem.findUnique({
      where: { id: res.inventoryItemId },
    });
    if (!inv) continue;

    const prevStock = inv.stockQty;
    const newStock = Math.max(0, inv.stockQty - res.quantity);
    const newReserved = Math.max(0, inv.reservedQty - res.quantity);
    const newSold = inv.soldQty + res.quantity;

    await tx.inventoryItem.update({
      where: { id: inv.id },
      data: {
        stockQty: newStock,
        reservedQty: newReserved,
        soldQty: newSold,
      },
    });

    await tx.inventoryMovement.create({
      data: {
        inventoryItemId: inv.id,
        movementType: "SALE",
        previousQty: prevStock,
        adjustmentQty: -res.quantity,
        resultingQty: newStock,
        reason: "Order payment confirmed — reserved stock converted to sold",
        actorType: params.actorType || "WEBHOOK",
        actorId: params.actorId ?? null,
        orderId: params.orderId,
      },
    });
  }
}

/**
 * Releases ACTIVE reservations for an order (on payment failure or pre-payment cancellation).
 */
export async function releaseReservationsForOrder(
  tx: Prisma.TransactionClient,
  params: {
    orderId: string;
    reason: string;
    actorType?: string;
    actorId?: string | null;
  }
) {
  const now = new Date();
  const reservations = await tx.stockReservation.findMany({
    where: { orderId: params.orderId, status: "ACTIVE" },
  });

  for (const res of reservations) {
    const updated = await tx.stockReservation.updateMany({
      where: { id: res.id, status: "ACTIVE" },
      data: { status: "RELEASED", releasedAt: now },
    });
    if (updated.count === 0) continue;

    const inv = await tx.inventoryItem.findUnique({
      where: { id: res.inventoryItemId },
    });
    if (!inv) continue;

    const prevAvailable = computeAvailableQty(inv);
    const newReserved = Math.max(0, inv.reservedQty - res.quantity);

    await tx.inventoryItem.update({
      where: { id: inv.id },
      data: { reservedQty: newReserved },
    });

    const newAvailable = Math.max(0, inv.stockQty - newReserved - inv.damagedQty);

    await tx.inventoryMovement.create({
      data: {
        inventoryItemId: inv.id,
        movementType: "RELEASE",
        previousQty: prevAvailable,
        adjustmentQty: res.quantity,
        resultingQty: newAvailable,
        reason: params.reason,
        actorType: params.actorType || "SYSTEM",
        actorId: params.actorId ?? null,
        orderId: params.orderId,
      },
    });
  }
}

/**
 * Manual admin inventory adjustment with mandatory ledger trail.
 */
export async function adjustInventory(params: {
  inventoryItemId: string;
  adjustmentQty: number;
  reason: string;
  movementType?: "ADJUSTMENT" | "RECEIVE" | "DAMAGE";
  actorId?: string | null;
  notes?: string | null;
  lowStockThreshold?: number;
  unitCostCents?: number | null;
}) {
  return prisma.$transaction(async (tx) => {
    const inv = await tx.inventoryItem.findUnique({
      where: { id: params.inventoryItemId },
    });
    if (!inv) {
      throw new Error("Inventory item not found");
    }

    const type = params.movementType || "ADJUSTMENT";
    const previousQty = inv.stockQty;
    let newStockQty = inv.stockQty;
    let newDamagedQty = inv.damagedQty;

    if (type === "DAMAGE") {
      // Marking existing stock as damaged (adjustmentQty > 0 increases damagedQty)
      const delta = Math.abs(params.adjustmentQty);
      if (delta > computeAvailableQty(inv)) {
        throw new Error("Cannot mark more units as damaged than available stock");
      }
      newDamagedQty = inv.damagedQty + delta;
    } else {
      newStockQty = inv.stockQty + params.adjustmentQty;
      if (newStockQty < inv.reservedQty + inv.damagedQty) {
        throw new Error(
          `Resulting stock (${newStockQty}) cannot be less than reserved + damaged (${inv.reservedQty + inv.damagedQty})`
        );
      }
    }

    const updated = await tx.inventoryItem.update({
      where: { id: inv.id },
      data: {
        stockQty: newStockQty,
        damagedQty: newDamagedQty,
        ...(params.lowStockThreshold !== undefined
          ? { lowStockThreshold: params.lowStockThreshold }
          : {}),
        ...(params.unitCostCents !== undefined
          ? { unitCostCents: params.unitCostCents }
          : {}),
      },
    });

    const movement = await tx.inventoryMovement.create({
      data: {
        inventoryItemId: inv.id,
        movementType: type,
        previousQty,
        adjustmentQty: type === "DAMAGE" ? -Math.abs(params.adjustmentQty) : params.adjustmentQty,
        resultingQty: type === "DAMAGE" ? computeAvailableQty(updated) : newStockQty,
        reason: params.reason,
        actorType: "ADMIN",
        actorId: params.actorId ?? null,
        notes: params.notes ?? null,
      },
    });

    return { inventory: updated, movement };
  });
}

/**
 * Inspects a returned item and explicitly decides whether it is restocked, marked damaged, or discarded.
 * Returned items NEVER automatically become available inventory until this inspection approves RESTOCKED.
 */
export async function inspectAndRestockReturnItem(params: {
  returnItemId: string;
  condition: "LIKE_NEW" | "OPENED" | "DAMAGED" | "DEFECTIVE";
  restockDecision: "RESTOCKED" | "DAMAGED" | "DISCARDED";
  inspectionNotes?: string;
  inspectedByUserId?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const returnItem = await tx.returnItem.findUnique({
      where: { id: params.returnItemId },
      include: {
        orderItem: true,
        returnRequest: true,
      },
    });
    if (!returnItem) throw new Error("Return item not found");
    if (returnItem.restockDecision !== "PENDING") {
      throw new Error("Return item has already been inspected and processed");
    }

    const now = new Date();
    const updatedItem = await tx.returnItem.update({
      where: { id: returnItem.id },
      data: {
        condition: params.condition,
        restockDecision: params.restockDecision,
        inspectionNotes: params.inspectionNotes ?? null,
        inspectedByUserId: params.inspectedByUserId ?? null,
        inspectedAt: now,
        restockedAt: params.restockDecision === "RESTOCKED" ? now : null,
      },
    });

    if (returnItem.orderItem.productId) {
      const inv = await getOrCreateInventoryItem(
        tx,
        returnItem.orderItem.productId,
        returnItem.orderItem.variantId
      );

      if (params.restockDecision === "RESTOCKED") {
        const prevStock = inv.stockQty;
        const newStock = inv.stockQty + returnItem.quantity;
        await tx.inventoryItem.update({
          where: { id: inv.id },
          data: { stockQty: newStock },
        });
        await tx.inventoryMovement.create({
          data: {
            inventoryItemId: inv.id,
            movementType: "RETURN_RESTOCK",
            previousQty: prevStock,
            adjustmentQty: returnItem.quantity,
            resultingQty: newStock,
            reason: `Approved restock from return ${returnItem.returnRequest.returnNumber} (${params.condition})`,
            actorType: "ADMIN",
            actorId: params.inspectedByUserId ?? null,
            orderId: returnItem.returnRequest.orderId,
            notes: params.inspectionNotes ?? null,
          },
        });
      } else if (params.restockDecision === "DAMAGED") {
        const prevDamaged = inv.damagedQty;
        await tx.inventoryItem.update({
          where: { id: inv.id },
          data: {
            stockQty: inv.stockQty + returnItem.quantity,
            damagedQty: inv.damagedQty + returnItem.quantity,
          },
        });
        await tx.inventoryMovement.create({
          data: {
            inventoryItemId: inv.id,
            movementType: "DAMAGE",
            previousQty: prevDamaged,
            adjustmentQty: returnItem.quantity,
            resultingQty: prevDamaged + returnItem.quantity,
            reason: `Returned unit quarantined as damaged (${returnItem.returnRequest.returnNumber})`,
            actorType: "ADMIN",
            actorId: params.inspectedByUserId ?? null,
            orderId: returnItem.returnRequest.orderId,
            notes: params.inspectionNotes ?? null,
          },
        });
      }
    }

    return updatedItem;
  });
}

export async function getInventorySummaryReport() {
  await releaseExpiredReservations();

  const items = await prisma.inventoryItem.findMany({
    include: {
      product: { select: { id: true, name: true, slug: true, sku: true, publicationStatus: true } },
      variant: { select: { id: true, title: true, sku: true } },
      location: { select: { id: true, code: true, name: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  let totalStock = 0;
  let totalAvailable = 0;
  let totalReserved = 0;
  let totalSold = 0;
  let totalDamaged = 0;
  let totalValuationCents = 0;

  const enriched = items.map((item) => {
    const availableQty = computeAvailableQty(item);
    totalStock += item.stockQty;
    totalAvailable += availableQty;
    totalReserved += item.reservedQty;
    totalSold += item.soldQty;
    totalDamaged += item.damagedQty;
    if (item.unitCostCents) {
      totalValuationCents += item.stockQty * item.unitCostCents;
    }
    return {
      ...item,
      availableQty,
      isLowStock: availableQty > 0 && availableQty <= item.lowStockThreshold,
      isOutOfStock: availableQty <= 0,
    };
  });

  return {
    summary: {
      totalStock,
      totalAvailable,
      totalReserved,
      totalSold,
      totalDamaged,
      totalValuationCents,
      lowStockCount: enriched.filter((i) => i.isLowStock).length,
      outOfStockCount: enriched.filter((i) => i.isOutOfStock).length,
    },
    items: enriched,
  };
}
