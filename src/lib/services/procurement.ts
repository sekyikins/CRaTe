import crypto from "crypto";
import { prisma } from "../prisma";
import { convertAmountWithScaledRate } from "../money";
import { DomainError } from "../api-utils";

function genRef(prefix: string): string {
  const d = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const r = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `${prefix}-${d}-${r}`;
}

export async function createImportBatch(params: {
  batchNumber?: string;
  name: string;
  description?: string | null;
  originCountry?: string;
  destinationCountry?: string;
  openingDate?: Date | null;
  closingDate?: Date | null;
  plannedPurchaseDate?: Date | null;
  estimatedArrivalDate?: Date | null;
  createdById?: string | null;
  assignedManagerId?: string | null;
  notes?: string | null;
}) {
  return prisma.importBatch.create({
    data: {
      batchNumber: params.batchNumber?.trim() || genRef("BCH"),
      name: params.name.trim(),
      description: params.description ?? null,
      status: "DRAFT",
      originCountry: params.originCountry || "CN",
      destinationCountry: params.destinationCountry || "GH",
      openingDate: params.openingDate ?? null,
      closingDate: params.closingDate ?? null,
      plannedPurchaseDate: params.plannedPurchaseDate ?? null,
      estimatedArrivalDate: params.estimatedArrivalDate ?? null,
      createdById: params.createdById ?? null,
      assignedManagerId: params.assignedManagerId ?? null,
      notes: params.notes ?? null,
    },
  });
}

export async function updateImportBatchStatus(params: {
  importBatchId: string;
  status: string;
  actorId?: string | null;
  procurementLocked?: boolean;
}) {
  return prisma.$transaction(async (tx) => {
    const batch = await tx.importBatch.findUnique({ where: { id: params.importBatchId } });
    if (!batch) throw new DomainError("Import batch not found.", 404);

    const lock =
      params.procurementLocked ??
      (["PROCUREMENT_IN_PROGRESS", "PURCHASED", "IN_TRANSIT", "PARTIALLY_RECEIVED", "RECEIVED", "COMPLETED"].includes(
        params.status
      )
        ? true
        : batch.procurementLocked);

    const updated = await tx.importBatch.update({
      where: { id: batch.id },
      data: {
        status: params.status,
        procurementLocked: lock,
        ...(params.status === "PURCHASED" && !batch.actualPurchaseDate
          ? { actualPurchaseDate: new Date() }
          : {}),
        ...(params.status === "RECEIVED" && !batch.actualArrivalDate
          ? { actualArrivalDate: new Date() }
          : {}),
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: params.actorId ?? null,
        action: "IMPORT_BATCH_STATUS_UPDATED",
        entityType: "ImportBatch",
        entityId: batch.id,
        detailsJson: JSON.stringify({
          batchNumber: batch.batchNumber,
          previousStatus: batch.status,
          newStatus: params.status,
          procurementLocked: lock,
        }),
      },
    });

    return updated;
  });
}

/**
 * Assigns a confirmed customer ImportRequestLine to an ImportBatch.
 * Prevents duplicate allocation and over-allocation beyond confirmedQuantity.
 */
export async function assignRequestLineToBatch(params: {
  importBatchId: string;
  importRequestLineId: string;
  quantity: number;
  actorId?: string | null;
}) {
  if (params.quantity < 1) {
    throw new DomainError("Allocated quantity must be at least 1.", 400);
  }

  return prisma.$transaction(async (tx) => {
    const batch = await tx.importBatch.findUnique({ where: { id: params.importBatchId } });
    if (!batch) throw new DomainError("Import batch not found.", 404);
    if (["COMPLETED", "CANCELLED"].includes(batch.status)) {
      throw new DomainError(`Cannot allocate requests to a ${batch.status} batch.`, 400);
    }

    const line = await tx.importRequestLine.findUnique({
      where: { id: params.importRequestLineId },
      include: { importRequest: true },
    });
    if (!line) throw new DomainError("Import request line not found.", 404);
    if (
      !["CONFIRMED", "ASSIGNED_TO_IMPORT_BATCH"].includes(line.importRequest.status)
    ) {
      throw new DomainError(
        `Request ${line.importRequest.requestNumber} must be CONFIRMED before batch assignment (currently ${line.importRequest.status}).`,
        400
      );
    }

    const existing = await tx.importBatchAllocation.findUnique({
      where: {
        importBatchId_importRequestLineId: {
          importBatchId: batch.id,
          importRequestLineId: line.id,
        },
      },
    });
    if (existing) {
      throw new DomainError(
        "This request line is already allocated to this import batch.",
        409,
        "DUPLICATE_ALLOCATION"
      );
    }

    const maxAllocatable =
      line.confirmedQuantity - line.allocatedQuantity - line.cancelledQuantity;
    if (params.quantity > maxAllocatable) {
      throw new DomainError(
        `Cannot allocate ${params.quantity} unit(s): only ${Math.max(0, maxAllocatable)} unallocated confirmed unit(s) remain.`,
        409,
        "OVER_ALLOCATION"
      );
    }

    const allocation = await tx.importBatchAllocation.create({
      data: {
        importBatchId: batch.id,
        importRequestLineId: line.id,
        allocatedQuantity: params.quantity,
        status: "ACTIVE",
      },
    });

    await tx.importRequestLine.update({
      where: { id: line.id },
      data: { allocatedQuantity: { increment: params.quantity } },
    });

    if (line.importRequest.status === "CONFIRMED") {
      await tx.importRequest.update({
        where: { id: line.importRequestId },
        data: { status: "ASSIGNED_TO_IMPORT_BATCH" },
      });
    }

    await tx.importRequestActivity.create({
      data: {
        importRequestId: line.importRequestId,
        actorId: params.actorId ?? null,
        actorType: "STAFF",
        action: "ASSIGNED_TO_BATCH",
        previousStatus: line.importRequest.status,
        newStatus: "ASSIGNED_TO_IMPORT_BATCH",
        message: `Allocated ${params.quantity} unit(s) of "${line.description}" to import batch ${batch.batchNumber}.`,
      },
    });

    return allocation;
  });
}

/**
 * Removes an allocation BEFORE procurement lock.
 */
export async function removeBatchAllocation(params: {
  allocationId: string;
  actorId?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const alloc = await tx.importBatchAllocation.findUnique({
      where: { id: params.allocationId },
      include: { importBatch: true, importRequestLine: { include: { importRequest: true } } },
    });
    if (!alloc) throw new DomainError("Allocation not found.", 404);
    if (alloc.importBatch.procurementLocked || alloc.status === "LOCKED") {
      throw new DomainError(
        "Batch procurement is locked; allocations cannot be removed without administrative override.",
        409,
        "PROCUREMENT_LOCKED"
      );
    }

    await tx.importBatchAllocation.delete({ where: { id: alloc.id } });
    await tx.importRequestLine.update({
      where: { id: alloc.importRequestLineId },
      data: {
        allocatedQuantity: { decrement: alloc.allocatedQuantity },
      },
    });

    await tx.importRequestActivity.create({
      data: {
        importRequestId: alloc.importRequestLine.importRequestId,
        actorId: params.actorId ?? null,
        actorType: "STAFF",
        action: "BATCH_ALLOCATION_REMOVED",
        message: `Removed ${alloc.allocatedQuantity} unit(s) from draft batch ${alloc.importBatch.batchNumber}.`,
      },
    });

    return { removed: true };
  });
}

export async function createSupplier(params: {
  name: string;
  supplierCode?: string;
  country?: string;
  contactName?: string | null;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  address?: string | null;
  defaultCurrency?: string;
  paymentTerms?: string | null;
  notes?: string | null;
}) {
  return prisma.supplier.create({
    data: {
      name: params.name.trim(),
      supplierCode:
        params.supplierCode?.trim().toUpperCase() || genRef("SUP").slice(0, 12),
      country: params.country || "CN",
      contactName: params.contactName ?? null,
      email: params.email ?? null,
      phone: params.phone ?? null,
      website: params.website ?? null,
      address: params.address ?? null,
      defaultCurrency: params.defaultCurrency || "USD",
      paymentTerms: params.paymentTerms ?? null,
      notes: params.notes ?? null,
    },
  });
}

export async function createPurchaseOrder(params: {
  supplierId: string;
  importBatchId?: string | null;
  currency?: string;
  exchangeRateScaled?: number;
  supplierReference?: string | null;
  expectedDeliveryDate?: Date | null;
  discountCents?: number;
  additionalChargesCents?: number;
  notes?: string | null;
  createdById?: string | null;
  lines: Array<{
    productId?: string | null;
    productVariantId?: string | null;
    description: string;
    procurementType?: "CUSTOMER_COMMITTED" | "GENERAL_STOCK";
    quantityOrdered: number;
    unitCostCents: number;
    weightGrams?: number | null;
  }>;
}) {
  if (!params.lines.length) {
    throw new DomainError("Purchase order must contain at least one line item.", 400);
  }

  const exchangeRateScaled = params.exchangeRateScaled ?? 10000;
  const computedLines = params.lines.map((l) => {
    if (l.quantityOrdered < 1 || l.unitCostCents < 0) {
      throw new DomainError("Invalid quantity or unit cost on PO line.", 400);
    }
    return {
      productId: l.productId ?? null,
      productVariantId: l.productVariantId ?? null,
      description: l.description.trim(),
      procurementType: l.procurementType || "CUSTOMER_COMMITTED",
      quantityOrdered: l.quantityOrdered,
      unitCostCents: l.unitCostCents,
      lineTotalCents: l.quantityOrdered * l.unitCostCents,
      weightGrams: l.weightGrams ?? null,
    };
  });

  const subtotalCents = computedLines.reduce((s, l) => s + l.lineTotalCents, 0);
  const discountCents = params.discountCents ?? 0;
  const additionalChargesCents = params.additionalChargesCents ?? 0;
  const totalCents = Math.max(0, subtotalCents - discountCents + additionalChargesCents);
  const totalBaseCents = convertAmountWithScaledRate(totalCents, exchangeRateScaled);

  return prisma.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.create({
      data: {
        purchaseOrderNumber: genRef("PO"),
        supplierId: params.supplierId,
        importBatchId: params.importBatchId ?? null,
        status: "SUBMITTED",
        paymentStatus: "UNPAID",
        currency: params.currency || "USD",
        exchangeRateScaled,
        supplierReference: params.supplierReference ?? null,
        orderedAt: new Date(),
        expectedDeliveryDate: params.expectedDeliveryDate ?? null,
        subtotalCents,
        discountCents,
        additionalChargesCents,
        totalCents,
        totalBaseCents,
        notes: params.notes ?? null,
        createdById: params.createdById ?? null,
        lines: { create: computedLines },
      },
      include: { lines: true, supplier: true, importBatch: true },
    });

    if (params.importBatchId) {
      await tx.importBatch.update({
        where: { id: params.importBatchId },
        data: {
          procurementLocked: true,
          status: "PROCUREMENT_IN_PROGRESS",
        },
      });
    }

    return po;
  });
}

export async function recordSupplierPayment(params: {
  purchaseOrderId: string;
  amountCents: number;
  currency?: string;
  exchangeRateScaled?: number;
  method?: "BANK_TRANSFER" | "MOBILE_MONEY" | "CASH" | "CARD" | "OTHER";
  reference?: string | null;
  evidenceUrl?: string | null;
  notes?: string | null;
  recordedById?: string | null;
}) {
  if (params.amountCents <= 0) {
    throw new DomainError("Supplier payment amount must be positive.", 400);
  }

  return prisma.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findUnique({
      where: { id: params.purchaseOrderId },
      include: { payments: true },
    });
    if (!po) throw new DomainError("Purchase order not found.", 404);
    if (po.status === "CANCELLED") {
      throw new DomainError("Cannot record payment for a cancelled purchase order.", 400);
    }

    const rate = params.exchangeRateScaled ?? po.exchangeRateScaled;
    const baseAmountCents = convertAmountWithScaledRate(params.amountCents, rate);

    const payment = await tx.supplierPayment.create({
      data: {
        paymentNumber: genRef("SPY"),
        supplierId: po.supplierId,
        purchaseOrderId: po.id,
        amountCents: params.amountCents,
        currency: params.currency || po.currency,
        exchangeRateScaled: rate,
        baseAmountCents,
        method: params.method || "BANK_TRANSFER",
        reference: params.reference ?? null,
        evidenceUrl: params.evidenceUrl ?? null,
        notes: params.notes ?? null,
        recordedById: params.recordedById ?? null,
      },
    });

    const totalPaid =
      po.payments.reduce((s, p) => s + p.amountCents, 0) + params.amountCents;
    const nextPayStatus = totalPaid >= po.totalCents ? "PAID" : "PARTIALLY_PAID";

    await tx.purchaseOrder.update({
      where: { id: po.id },
      data: { paymentStatus: nextPayStatus },
    });

    await tx.auditLog.create({
      data: {
        actorId: params.recordedById ?? null,
        action: "SUPPLIER_PAYMENT_RECORDED",
        entityType: "SupplierPayment",
        entityId: payment.id,
        detailsJson: JSON.stringify({
          purchaseOrderNumber: po.purchaseOrderNumber,
          amountCents: params.amountCents,
          baseAmountCents,
          nextPayStatus,
        }),
      },
    });

    return { payment, paymentStatus: nextPayStatus, totalPaidCents: totalPaid };
  });
}
