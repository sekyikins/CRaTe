import crypto from "crypto";
import { prisma } from "../prisma";
import { convertAmountWithScaledRate } from "../money";
import { getOrCreateInventoryItem } from "./inventory";
import { DomainError } from "../api-utils";

function genRef(prefix: string): string {
  const d = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const r = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `${prefix}-${d}-${r}`;
}

export async function createImportShipment(params: {
  importBatchId: string;
  origin?: string;
  destination?: string;
  carrier?: string | null;
  shippingMethod?: "AIR_FREIGHT" | "SEA_FREIGHT" | "ROAD" | "COURIER";
  trackingNumber?: string | null;
  estimatedArrivalAt?: Date | null;
  notes?: string | null;
  allocations: Array<{ purchaseOrderLineId: string; quantityShipped: number }>;
}) {
  if (!params.allocations.length) {
    throw new DomainError("Shipment must include at least one PO line allocation.", 400);
  }

  return prisma.$transaction(async (tx) => {
    const batch = await tx.importBatch.findUnique({ where: { id: params.importBatchId } });
    if (!batch) throw new DomainError("Import batch not found.", 404);

    for (const alloc of params.allocations) {
      if (alloc.quantityShipped < 1) {
        throw new DomainError("Shipped quantity must be at least 1.", 400);
      }
      const line = await tx.purchaseOrderLine.findUnique({
        where: { id: alloc.purchaseOrderLineId },
        include: { shipmentAllocations: true, purchaseOrder: true },
      });
      if (!line) throw new DomainError("Purchase order line not found.", 404);
      if (line.purchaseOrder.importBatchId !== batch.id) {
        throw new DomainError("PO line does not belong to the selected batch.", 400);
      }
      const alreadyShipped = line.shipmentAllocations.reduce((s, a) => s + a.quantityShipped, 0);
      if (alreadyShipped + alloc.quantityShipped > line.quantityOrdered) {
        throw new DomainError(
          `Cannot ship more than ordered quantity for "${line.description}" (ordered ${line.quantityOrdered}, already shipped ${alreadyShipped}).`,
          400,
          "OVER_SHIP_BLOCKED"
        );
      }
    }

    const shipment = await tx.importShipment.create({
      data: {
        shipmentNumber: genRef("SHP"),
        importBatchId: batch.id,
        origin: params.origin || "China",
        destination: params.destination || "Accra, Ghana",
        carrier: params.carrier ?? null,
        shippingMethod: params.shippingMethod || "AIR_FREIGHT",
        trackingNumber: params.trackingNumber ?? null,
        status: "PLANNED",
        estimatedArrivalAt: params.estimatedArrivalAt ?? null,
        notes: params.notes ?? null,
        allocations: {
          create: params.allocations.map((a) => ({
            purchaseOrderLineId: a.purchaseOrderLineId,
            quantityShipped: a.quantityShipped,
          })),
        },
      },
      include: { allocations: { include: { purchaseOrderLine: true } } },
    });

    return shipment;
  });
}

export async function updateImportShipmentStatus(params: {
  shipmentId: string;
  status: string;
  trackingNumber?: string | null;
  carrier?: string | null;
  notes?: string | null;
  actorId?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const shipment = await tx.importShipment.findUnique({
      where: { id: params.shipmentId },
    });
    if (!shipment) throw new DomainError("Shipment not found.", 404);

    const now = new Date();
    const updated = await tx.importShipment.update({
      where: { id: shipment.id },
      data: {
        status: params.status,
        ...(params.trackingNumber !== undefined ? { trackingNumber: params.trackingNumber } : {}),
        ...(params.carrier !== undefined ? { carrier: params.carrier } : {}),
        ...(params.notes !== undefined ? { notes: params.notes } : {}),
        ...(params.status === "DISPATCHED" && !shipment.dispatchedAt ? { dispatchedAt: now } : {}),
        ...(params.status === "ARRIVED" && !shipment.arrivedAt ? { arrivedAt: now } : {}),
      },
    });

    if (["DISPATCHED", "IN_TRANSIT"].includes(params.status)) {
      await tx.importBatch.update({
        where: { id: shipment.importBatchId },
        data: { status: "IN_TRANSIT" },
      });
    }

    await tx.auditLog.create({
      data: {
        actorId: params.actorId ?? null,
        action: "IMPORT_SHIPMENT_UPDATED",
        entityType: "ImportShipment",
        entityId: shipment.id,
        detailsJson: JSON.stringify({
          shipmentNumber: shipment.shipmentNumber,
          previousStatus: shipment.status,
          newStatus: params.status,
        }),
      },
    });

    return updated;
  });
}

/**
 * Records an import expense and allocates it across target PO lines using integer math
 * (remainder added to final line so allocations always sum exactly to baseCurrencyAmountCents).
 */
export async function recordImportExpense(params: {
  importBatchId: string;
  shipmentId?: string | null;
  purchaseOrderId?: string | null;
  category: string;
  description: string;
  originalAmountCents: number;
  originalCurrency?: string;
  exchangeRateScaled?: number;
  allocationMethod?: "BY_QUANTITY" | "BY_VALUE" | "BY_WEIGHT" | "EQUAL" | "MANUAL";
  isEstimated?: boolean;
  evidenceUrl?: string | null;
  recordedById?: string | null;
  manualAllocations?: Array<{ purchaseOrderLineId: string; allocatedAmountCents: number }>;
}) {
  if (params.originalAmountCents <= 0) {
    throw new DomainError("Expense amount must be greater than zero.", 400);
  }

  const rate = params.exchangeRateScaled ?? 10000;
  const baseAmountCents = convertAmountWithScaledRate(params.originalAmountCents, rate);
  const method = params.allocationMethod || "BY_QUANTITY";

  return prisma.$transaction(async (tx) => {
    const expense = await tx.importExpense.create({
      data: {
        expenseNumber: genRef("EXP"),
        importBatchId: params.importBatchId,
        shipmentId: params.shipmentId ?? null,
        purchaseOrderId: params.purchaseOrderId ?? null,
        category: params.category,
        description: params.description.trim(),
        originalAmountCents: params.originalAmountCents,
        originalCurrency: params.originalCurrency || "GHS",
        exchangeRateScaled: rate,
        baseCurrencyAmountCents: baseAmountCents,
        allocationMethod: method,
        isEstimated: params.isEstimated ?? false,
        evidenceUrl: params.evidenceUrl ?? null,
        recordedById: params.recordedById ?? null,
      },
    });

    // Determine target PO lines
    let targetLines = await tx.purchaseOrderLine.findMany({
      where: params.purchaseOrderId
        ? { purchaseOrderId: params.purchaseOrderId }
        : params.shipmentId
        ? { shipmentAllocations: { some: { shipmentId: params.shipmentId } } }
        : { purchaseOrder: { importBatchId: params.importBatchId } },
      include: { purchaseOrder: true },
    });

    const createdAllocations: Array<{
      importExpenseId: string;
      productId: string | null;
      productVariantId: string | null;
      purchaseOrderLineId: string;
      allocatedAmountCents: number;
      allocationBasis: string;
    }> = [];

    if (method === "MANUAL" && params.manualAllocations?.length) {
      const manualSum = params.manualAllocations.reduce(
        (s, a) => s + a.allocatedAmountCents,
        0
      );
      if (manualSum !== baseAmountCents) {
        throw new DomainError(
          `Manual allocations (${manualSum}) must equal total base expense amount (${baseAmountCents}).`,
          400
        );
      }
      for (const ma of params.manualAllocations) {
        const line = await tx.purchaseOrderLine.findUnique({
          where: { id: ma.purchaseOrderLineId },
        });
        if (!line) throw new DomainError("PO line not found for manual allocation.", 404);
        createdAllocations.push({
          importExpenseId: expense.id,
          productId: line.productId,
          productVariantId: line.productVariantId,
          purchaseOrderLineId: line.id,
          allocatedAmountCents: ma.allocatedAmountCents,
          allocationBasis: "Manual allocation",
        });
      }
    } else if (targetLines.length > 0) {
      const weights = targetLines.map((l) => {
        if (method === "EQUAL") return 1;
        if (method === "BY_VALUE") {
          return Math.max(
            1,
            convertAmountWithScaledRate(l.lineTotalCents, l.purchaseOrder.exchangeRateScaled)
          );
        }
        if (method === "BY_WEIGHT") {
          return Math.max(1, (l.weightGrams || 100) * l.quantityOrdered);
        }
        return Math.max(1, l.quantityOrdered);
      });
      const totalWeight = weights.reduce((s, w) => s + w, 0);
      let remaining = baseAmountCents;

      targetLines.forEach((line, idx) => {
        const isLast = idx === targetLines.length - 1;
        const share = isLast
          ? remaining
          : Math.round((baseAmountCents * weights[idx]) / totalWeight);
        remaining -= share;
        createdAllocations.push({
          importExpenseId: expense.id,
          productId: line.productId,
          productVariantId: line.productVariantId,
          purchaseOrderLineId: line.id,
          allocatedAmountCents: share,
          allocationBasis: `${method}: ${weights[idx]}/${totalWeight}`,
        });
      });
    }

    if (createdAllocations.length > 0) {
      await tx.importExpenseAllocation.createMany({ data: createdAllocations });
    }

    return tx.importExpense.findUniqueOrThrow({
      where: { id: expense.id },
      include: { allocations: true },
    });
  });
}

/**
 * Calculates and persists LandedCostSnapshot records for every PO line in a batch.
 * Never overwrites the original supplier purchase price.
 */
export async function calculateBatchLandedCosts(importBatchId: string) {
  const poLines = await prisma.purchaseOrderLine.findMany({
    where: { purchaseOrder: { importBatchId } },
    include: {
      purchaseOrder: true,
      expenseAllocations: { include: { importExpense: true } },
    },
  });

  const snapshots = [];
  for (const line of poLines) {
    const supplierUnitCostBaseCents = convertAmountWithScaledRate(
      line.unitCostCents,
      line.purchaseOrder.exchangeRateScaled
    );
    const totalAllocatedExpense = line.expenseAllocations.reduce(
      (s, a) => s + a.allocatedAmountCents,
      0
    );
    const hasEstimated = line.expenseAllocations.some(
      (a) => a.importExpense.isEstimated
    );
    const qty = Math.max(1, line.quantityOrdered);
    const expensePerUnit = Math.round(totalAllocatedExpense / qty);
    const landedUnitCostBaseCents = supplierUnitCostBaseCents + expensePerUnit;

    const snap = await prisma.landedCostSnapshot.create({
      data: {
        purchaseOrderLineId: line.id,
        productId: line.productId,
        productVariantId: line.productVariantId,
        quantity: line.quantityOrdered,
        supplierUnitCostBaseCents,
        allocatedExpenseBaseCents: totalAllocatedExpense,
        landedUnitCostBaseCents,
        isEstimated: hasEstimated,
        allocationSummary: `Supplier: ${supplierUnitCostBaseCents} + Expense/unit: ${expensePerUnit} (${line.expenseAllocations.length} expenses)`,
      },
    });
    snapshots.push(snap);
  }

  return snapshots;
}

/**
 * Records a GoodsReceipt against an ImportShipment (idempotent via idempotencyKey).
 * Supports partial/multi-receipts, damaged, missing, and excess quantities.
 * Integrates directly with existing InventoryItem + InventoryMovement ledger:
 * - GENERAL_STOCK good units -> added to physical stockQty (available for storefront sale).
 * - DAMAGED units -> added to stockQty AND damagedQty (quarantined, NOT available for sale).
 * - CUSTOMER_COMMITTED good units -> tracked separately via PO line receivedQuantity; NOT released to general storefront stock!
 */
export async function receiveImportShipment(params: {
  shipmentId: string;
  idempotencyKey?: string | null;
  receivedById?: string | null;
  notes?: string | null;
  lines: Array<{
    purchaseOrderLineId: string;
    expectedQuantity: number;
    receivedQuantity: number;
    damagedQuantity?: number;
    missingQuantity?: number;
    excessQuantity?: number;
    notes?: string | null;
  }>;
}) {
  if (!params.lines.length) {
    throw new DomainError("Goods receipt must include at least one line.", 400);
  }

  if (params.idempotencyKey) {
    const existing = await prisma.goodsReceipt.findUnique({
      where: { idempotencyKey: params.idempotencyKey },
      include: { lines: true },
    });
    if (existing) {
      return { duplicate: true, receipt: existing };
    }
  }

  return prisma.$transaction(async (tx) => {
    const shipment = await tx.importShipment.findUnique({
      where: { id: params.shipmentId },
      include: { allocations: true },
    });
    if (!shipment) throw new DomainError("Import shipment not found.", 404);

    let hasDiscrepancy = false;
    const processedLines = params.lines.map((l) => {
      const damaged = Math.max(0, l.damagedQuantity ?? 0);
      const missing = Math.max(
        0,
        l.missingQuantity ?? Math.max(0, l.expectedQuantity - l.receivedQuantity - damaged)
      );
      const excess = Math.max(
        0,
        l.excessQuantity ?? Math.max(0, l.receivedQuantity + damaged - l.expectedQuantity)
      );
      if (damaged > 0 || missing > 0 || excess > 0) hasDiscrepancy = true;
      return {
        purchaseOrderLineId: l.purchaseOrderLineId,
        expectedQuantity: l.expectedQuantity,
        receivedQuantity: Math.max(0, l.receivedQuantity),
        damagedQuantity: damaged,
        missingQuantity: missing,
        excessQuantity: excess,
        notes: l.notes ?? null,
      };
    });

    const receiptNumber = genRef("GRN");
    const receipt = await tx.goodsReceipt.create({
      data: {
        receiptNumber,
        shipmentId: shipment.id,
        idempotencyKey: params.idempotencyKey ?? null,
        receivedById: params.receivedById ?? null,
        status: hasDiscrepancy ? "DISCREPANCY" : "CONFIRMED",
        notes: params.notes ?? null,
        lines: { create: processedLines },
      },
      include: { lines: true },
    });

    // Update PO lines & post inventory ledger movements
    for (const rLine of processedLines) {
      const poLine = await tx.purchaseOrderLine.findUnique({
        where: { id: rLine.purchaseOrderLineId },
        include: { purchaseOrder: true },
      });
      if (!poLine) throw new DomainError("Purchase order line not found.", 404);
      if (poLine.purchaseOrder.importBatchId !== shipment.importBatchId) {
        throw new DomainError("Purchase order line does not belong to this shipment batch.", 400);
      }

      const newQtyReceived = poLine.quantityReceived + rLine.receivedQuantity;
      const allowedMax = poLine.quantityOrdered + rLine.excessQuantity;
      if (newQtyReceived > allowedMax) {
        throw new DomainError(
          `Received quantity exceeds ordered quantity for "${poLine.description}" (ordered ${poLine.quantityOrdered}, already received ${poLine.quantityReceived}, attempting ${rLine.receivedQuantity}).`,
          400,
          "OVER_RECEIVE_BLOCKED"
        );
      }
      await tx.purchaseOrderLine.update({
        where: { id: poLine.id },
        data: { quantityReceived: newQtyReceived },
      });

      // Only GENERAL_STOCK good units enter general storefront available stock.
      // Damaged units are quarantined via damagedQty so they cannot be sold.
      if (poLine.productId) {
        const inv = await getOrCreateInventoryItem(
          tx,
          poLine.productId,
          poLine.productVariantId
        );

        if (poLine.procurementType === "GENERAL_STOCK" && rLine.receivedQuantity > 0) {
          const prevStock = inv.stockQty;
          const nextStock = prevStock + rLine.receivedQuantity;
          await tx.inventoryItem.update({
            where: { id: inv.id },
            data: { stockQty: nextStock },
          });
          await tx.inventoryMovement.create({
            data: {
              inventoryItemId: inv.id,
              movementType: "RECEIVE",
              previousQty: prevStock,
              adjustmentQty: rLine.receivedQuantity,
              resultingQty: nextStock,
              reason: `General stock received via ${receiptNumber} (${shipment.shipmentNumber})`,
              actorType: "ADMIN",
              actorId: params.receivedById ?? null,
              notes: rLine.notes,
            },
          });
        }

        if (rLine.damagedQuantity > 0) {
          const freshInv = await tx.inventoryItem.findUniqueOrThrow({ where: { id: inv.id } });
          await tx.inventoryItem.update({
            where: { id: inv.id },
            data: {
              stockQty: freshInv.stockQty + rLine.damagedQuantity,
              damagedQty: freshInv.damagedQty + rLine.damagedQuantity,
            },
          });
          await tx.inventoryMovement.create({
            data: {
              inventoryItemId: inv.id,
              movementType: "DAMAGE",
              previousQty: freshInv.damagedQty,
              adjustmentQty: rLine.damagedQuantity,
              resultingQty: freshInv.damagedQty + rLine.damagedQuantity,
              reason: `Damaged goods quarantined on receipt ${receiptNumber} (${shipment.shipmentNumber})`,
              actorType: "ADMIN",
              actorId: params.receivedById ?? null,
              notes: rLine.notes,
            },
          });
        }
      }

      // Check PO completion status
      const allPoLines = await tx.purchaseOrderLine.findMany({
        where: { purchaseOrderId: poLine.purchaseOrderId },
      });
      const allFulfilled = allPoLines.every(
        (l) => l.quantityReceived >= l.quantityOrdered
      );
      const anyReceived = allPoLines.some((l) => l.quantityReceived > 0);
      if (anyReceived) {
        await tx.purchaseOrder.update({
          where: { id: poLine.purchaseOrderId },
          data: { status: allFulfilled ? "FULFILLED" : "PARTIALLY_FULFILLED" },
        });
      }

      // Propagate customer-committed received quantities to allocated import request lines.
      // This keeps the customer-facing request lifecycle in sync with physical receiving.
      if (poLine.procurementType === "CUSTOMER_COMMITTED" && rLine.receivedQuantity > 0) {
        const batchId = poLine.purchaseOrder.importBatchId || shipment.importBatchId;
        if (batchId) {
          const allocations = await tx.importBatchAllocation.findMany({
            where: {
              importBatchId: batchId,
              status: { in: ["ACTIVE", "LOCKED"] },
              ...(poLine.productVariantId
                ? { importRequestLine: { productVariantId: poLine.productVariantId } }
                : poLine.productId
                ? { importRequestLine: { productId: poLine.productId } }
                : {}),
            },
            include: { importRequestLine: { include: { importRequest: true } } },
            orderBy: { createdAt: "asc" },
          });

          let remainingToAllocate = rLine.receivedQuantity;
          for (const alloc of allocations) {
            if (remainingToAllocate <= 0) break;
            const line = alloc.importRequestLine;
            const needed = Math.max(
              0,
              (line.confirmedQuantity || line.allocatedQuantity || line.requestedQuantity) -
                line.receivedQuantity -
                line.cancelledQuantity
            );
            if (needed <= 0) continue;
            const take = Math.min(needed, remainingToAllocate);
            remainingToAllocate -= take;

            const newReceived = line.receivedQuantity + take;
            const fulfilledTarget =
              line.confirmedQuantity || line.allocatedQuantity || line.requestedQuantity;
            await tx.importRequestLine.update({
              where: { id: line.id },
              data: {
                receivedQuantity: newReceived,
                // fulfilledQuantity is finalized when handed over; keep <= received
                fulfilledQuantity: Math.min(line.fulfilledQuantity, newReceived),
                purchasedQuantity: Math.max(line.purchasedQuantity, line.allocatedQuantity || line.confirmedQuantity || line.requestedQuantity),
              },
            });

            const req = line.importRequest;
            const allReqLines = await tx.importRequestLine.findMany({ where: { importRequestId: req.id } });
            const totalExpected = allReqLines.reduce(
              (s, l) => s + (l.id === line.id ? (l.confirmedQuantity || l.allocatedQuantity || l.requestedQuantity) : (l.confirmedQuantity || l.allocatedQuantity || l.requestedQuantity)),
              0
            );
            const totalReceivedForReq = allReqLines.reduce(
              (s, l) => s + (l.id === line.id ? newReceived : l.receivedQuantity),
              0
            );
            const allReceived = totalExpected > 0 && totalReceivedForReq >= totalExpected;
            const anyLineReceived = totalReceivedForReq > 0;

            // Determine next request status based on payment + receipt.
            const acceptedQuote = await tx.importQuotation.findFirst({
              where: { importRequestId: req.id, status: "ACCEPTED" },
              orderBy: { version: "desc" },
            });
            const confirmedAllocations = await tx.customerPaymentAllocation.findMany({
              where: { importRequestId: req.id, status: "CONFIRMED" },
            });
            let netPaid = 0;
            for (const a of confirmedAllocations) {
              if (a.allocationType === "REFUND") netPaid -= a.amountCents;
              else netPaid += a.amountCents;
            }
            netPaid = Math.max(0, netPaid);
            const fullyPaid = acceptedQuote ? netPaid >= acceptedQuote.totalCents : false;

            let nextReqStatus = req.status;
            if (anyLineReceived && !allReceived) {
              nextReqStatus = "PARTIALLY_RECEIVED";
            } else if (allReceived) {
              nextReqStatus = fullyPaid ? "READY_FOR_FULFILMENT" : "AWAITING_BALANCE";
            }

            const allowed = (await import("./import-requests")).IMPORT_REQUEST_TRANSITIONS[req.status] || [];
            // Allow some practical jumps from procurement states.
            const canMove =
              nextReqStatus === req.status ||
              allowed.includes(nextReqStatus) ||
              (req.status === "PURCHASED" && ["PARTIALLY_RECEIVED", "ARRIVED", "AWAITING_BALANCE", "READY_FOR_FULFILMENT"].includes(nextReqStatus)) ||
              (req.status === "IN_TRANSIT" && ["PARTIALLY_RECEIVED", "ARRIVED", "AWAITING_BALANCE", "READY_FOR_FULFILMENT"].includes(nextReqStatus)) ||
              (req.status === "CONFIRMED" && ["PARTIALLY_RECEIVED", "ARRIVED", "AWAITING_BALANCE", "READY_FOR_FULFILMENT"].includes(nextReqStatus)) ||
              (req.status === "ASSIGNED_TO_IMPORT_BATCH" && ["PURCHASED", "IN_TRANSIT", "PARTIALLY_RECEIVED", "ARRIVED", "AWAITING_BALANCE", "READY_FOR_FULFILMENT"].includes(nextReqStatus));

            if (canMove && nextReqStatus !== req.status) {
              // Ensure intermediate transitions are valid; fall back to direct update only for known-safe operational progress.
              const safeDirect = ["PARTIALLY_RECEIVED", "ARRIVED", "AWAITING_BALANCE", "READY_FOR_FULFILMENT"].includes(nextReqStatus);
              if (allowed.includes(nextReqStatus) || safeDirect) {
                await tx.importRequest.update({ where: { id: req.id }, data: { status: nextReqStatus } });
                await tx.importRequestActivity.create({
                  data: {
                    importRequestId: req.id,
                    actorType: "SYSTEM",
                    action: "GOODS_RECEIVED",
                    previousStatus: req.status,
                    newStatus: nextReqStatus,
                    message: `Received ${take} unit(s) for ${req.requestNumber} (${receiptNumber}).`,
                  },
                });
                if (req.customerId || req.guestEmail) {
                  await tx.notification.create({
                    data: {
                      userId: req.customerId,
                      email: req.guestEmail,
                      type: "IMPORT_REQUEST_UPDATED",
                      title: `Update on ${req.requestNumber}`,
                      message:
                        nextReqStatus === "READY_FOR_FULFILMENT"
                          ? "Your imported goods have arrived and are ready for fulfilment."
                          : nextReqStatus === "AWAITING_BALANCE"
                          ? "Your imported goods have arrived. Outstanding balance is due before fulfilment."
                          : "Part of your imported goods has been received.",
                      linkUrl: "/account?tab=imports",
                    },
                  });
                }
              }
            }
          }
        }
      }
    }

    // Update shipment & batch statuses based on aggregate received vs shipped
    const allShipmentReceipts = await tx.goodsReceiptLine.findMany({
      where: { goodsReceipt: { shipmentId: shipment.id } },
    });
    const totalShipped = shipment.allocations.reduce(
      (s, a) => s + a.quantityShipped,
      0
    );
    const totalReceived = allShipmentReceipts.reduce(
      (s, r) => s + r.receivedQuantity,
      0
    );
    const nextShipmentStatus =
      totalReceived >= totalShipped ? "RECEIVED" : "PARTIALLY_RECEIVED";

    await tx.importShipment.update({
      where: { id: shipment.id },
      data: {
        status: nextShipmentStatus,
        arrivedAt: shipment.arrivedAt ?? new Date(),
      },
    });

    await tx.importBatch.update({
      where: { id: shipment.importBatchId },
      data: {
        status: nextShipmentStatus,
        actualArrivalDate: new Date(),
      },
    });

    return { duplicate: false, receipt, nextShipmentStatus };
  });
}
