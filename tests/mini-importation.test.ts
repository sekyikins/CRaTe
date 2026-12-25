import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createProductWithInventory } from "@/lib/services/catalogue";
import { computeAvailableQty } from "@/lib/services/inventory";
import {
  createImportListing,
  createImportQuotation,
  createImportRequest,
  getImportRequestBalanceSummary,
  recordImportRequestPayment,
  respondToQuotation,
  transitionImportRequestStatus,
} from "@/lib/services/import-requests";
import {
  assignRequestLineToBatch,
  createImportBatch,
  createPurchaseOrder,
  createSupplier,
  recordSupplierPayment,
  removeBatchAllocation,
} from "@/lib/services/procurement";
import {
  calculateBatchLandedCosts,
  createImportShipment,
  receiveImportShipment,
  recordImportExpense,
} from "@/lib/services/shipments-receiving";
import { getBusinessFinancialSummary } from "@/lib/services/finance-reports";
import { isValidGhanaPhone, normalizeGhanaPhone, validateSafeExternalUrl } from "@/lib/ghana";
import { convertAmountWithScaledRate, formatMoney } from "@/lib/money";
import { verifyWebhookSignature } from "@/lib/security";
import crypto from "crypto";

describe("CRaTe Mini-Importation Platform — End-to-End Business Workflows", () => {
  let staffId: string;
  let customerAId: string;
  let customerBId: string;
  let listingId: string;
  let generalProductId: string;

  beforeAll(async () => {
    const staff = await prisma.user.create({
      data: { email: "imp-staff@crate.shop", passwordHash: "h", fullName: "Import Manager", role: "MANAGER" },
    });
    staffId = staff.id;

    const cA = await prisma.user.create({
      data: { email: "cust-a@example.com", passwordHash: "h", fullName: "Ama Mensah", phone: "+233241112222", role: "CUSTOMER" },
    });
    customerAId = cA.id;

    const cB = await prisma.user.create({
      data: { email: "cust-b@example.com", passwordHash: "h", fullName: "Kojo Owusu", phone: "+233201113333", role: "CUSTOMER" },
    });
    customerBId = cB.id;

    const prod = await createProductWithInventory({
      name: "Imported Desk Lamp",
      slug: "imported-desk-lamp-test",
      shortDescription: "LED desk lamp",
      fullDescription: "Rechargeable LED lamp for ready stock.",
      sku: "IMP-LMP-01",
      basePriceCents: 35000,
      currency: "GHS",
      publicationStatus: "PUBLISHED",
      initialStock: 0,
    });
    generalProductId = prod.id;

    const listing = await createImportListing({
      title: "Designer Handbag — Guangzhou Import",
      slug: "designer-handbag-gz-test",
      description: "Consolidated import to Accra.",
      status: "PUBLISHED",
      indicativePriceCents: 40000,
      currency: "GHS",
      minimumQuantity: 1,
      depositType: "PERCENTAGE",
      depositValue: 50,
      requestDeadline: new Date(Date.now() + 10 * 86400000),
      createdById: staffId,
    });
    listingId = listing.id;
  });

  it("Ghana helpers: normalizes +233 & 0-prefixed phones, formats GH₵, and blocks unsafe URLs", () => {
    expect(normalizeGhanaPhone("024 123 4567")).toBe("+233241234567");
    expect(normalizeGhanaPhone("+233501234567")).toBe("+233501234567");
    expect(isValidGhanaPhone("12345")).toBe(false);
    expect(formatMoney(12550, "GHS")).toContain("GH₵");
    expect(convertAmountWithScaledRate(10000, 152500)).toBe(152500);
    expect(validateSafeExternalUrl("https://example.com/item")).toBeTruthy();
    expect(validateSafeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(validateSafeExternalUrl("http://127.0.0.1/secret")).toBeNull();
  });

  it("Webhook HMAC verification validates authentic signatures and rejects forged ones", () => {
    const raw = JSON.stringify({ eventId: "e1", eventType: "payment.succeeded" });
    const sig = crypto.createHmac("sha256", "sec123").update(raw).digest("hex");
    expect(verifyWebhookSignature({ rawBody: raw, signatureHeader: sig, secret: "sec123" })).toBe(true);
    expect(verifyWebhookSignature({ rawBody: raw, signatureHeader: "bad", secret: "sec123" })).toBe(false);
  });

  it("Full Import Request lifecycle: advertised & custom requests, invalid transition guard, quotation versioning, expiry, acceptance, and deposit/balance", async () => {
    // 1. Advertised listing request
    const { request: advReq } = await createImportRequest({
      customerId: customerAId,
      sourceType: "ADVERTISED_LISTING",
      importListingId: listingId,
      lines: [{ description: "Designer Handbag (Black)", requestedQuantity: 2 }],
    });
    expect(advReq.status).toBe("SUBMITTED");

    // 2. Reject invalid direct jump SUBMITTED -> COMPLETED
    await expect(
      transitionImportRequestStatus({
        importRequestId: advReq.id,
        newStatus: "COMPLETED",
        message: "Attempt invalid jump",
        actorId: staffId,
      })
    ).rejects.toThrow();

    // 3. Prepare quotation v1 (sent) then revise to v2 (v1 superseded)
    const q1 = await createImportQuotation({
      importRequestId: advReq.id,
      currency: "GHS",
      subtotalCents: 60000,
      shippingEstimateCents: 10000,
      clearingEstimateCents: 5000,
      serviceFeeCents: 5000,
      depositType: "PERCENTAGE",
      depositValue: 50,
      validUntil: new Date(Date.now() + 7 * 86400000),
      sendImmediately: true,
      createdById: staffId,
    });
    expect(q1.totalCents).toBe(80000);
    expect(q1.depositAmountCents).toBe(40000);

    const q2 = await createImportQuotation({
      importRequestId: advReq.id,
      currency: "GHS",
      subtotalCents: 70000,
      shippingEstimateCents: 10000,
      clearingEstimateCents: 5000,
      serviceFeeCents: 5000,
      depositType: "PERCENTAGE",
      depositValue: 50,
      validUntil: new Date(Date.now() + 7 * 86400000),
      sendImmediately: true,
      createdById: staffId,
    });
    expect(q2.version).toBe(2);
    expect(q2.totalCents).toBe(90000);
    expect(q2.depositAmountCents).toBe(45000);

    const q1Fresh = await prisma.importQuotation.findUniqueOrThrow({ where: { id: q1.id } });
    expect(q1Fresh.status).toBe("SUPERSEDED");

    // 4. Customer B cannot accept Customer A's quotation
    await expect(
      respondToQuotation({
        importRequestId: advReq.id,
        quotationId: q2.id,
        customerId: customerBId,
        decision: "ACCEPT",
      })
    ).rejects.toThrow();

    // 5. Customer A accepts v2 -> AWAITING_DEPOSIT
    const accepted = await respondToQuotation({
      importRequestId: advReq.id,
      quotationId: q2.id,
      customerId: customerAId,
      decision: "ACCEPT",
    });
    expect(accepted.status).toBe("AWAITING_DEPOSIT");

    // 6. Overpayment blocked
    await expect(
      recordImportRequestPayment({
        importRequestId: advReq.id,
        allocationType: "FULL",
        amountCents: 999999,
        method: "MOBILE_MONEY",
        reconciledById: staffId,
      })
    ).rejects.toThrow();

    // 7. Record 50% deposit via MoMo -> CONFIRMED
    const dep = await recordImportRequestPayment({
      importRequestId: advReq.id,
      allocationType: "DEPOSIT",
      amountCents: 45000,
      method: "MOBILE_MONEY",
      reference: "MOMO-TX-001",
      reconciledById: staffId,
    });
    expect(dep.nextStatus).toBe("CONFIRMED");

    const bal = await getImportRequestBalanceSummary(advReq.id);
    expect(bal.netPaidCents).toBe(45000);
    expect(bal.outstandingCents).toBe(45000);

    // 8. Custom sourcing request & expired quotation check
    const { request: customReq } = await createImportRequest({
      customerId: customerBId,
      sourceType: "CUSTOM",
      lines: [
        {
          description: "Wireless Mechanical Keyboard",
          productUrl: "https://example.com/kb",
          requestedQuantity: 1,
        },
      ],
    });
    const expQ = await createImportQuotation({
      importRequestId: customReq.id,
      subtotalCents: 40000,
      depositType: "FULL",
      depositValue: 100,
      validUntil: new Date(Date.now() + 60_000),
      sendImmediately: true,
      createdById: staffId,
    });
    await prisma.importQuotation.update({
      where: { id: expQ.id },
      data: { validUntil: new Date(Date.now() - 60_000) },
    });
    await expect(
      respondToQuotation({
        importRequestId: customReq.id,
        quotationId: expQ.id,
        customerId: customerBId,
        decision: "ACCEPT",
      })
    ).rejects.toThrow(/expired/i);
  });

  it("Batch allocation, procurement lock, Supplier PO, Import Expenses, Landed Cost, and Goods Receiving (partial + damaged + general stock)", async () => {
    const batch = await createImportBatch({
      name: "Test Consolidation Batch",
      originCountry: "CN",
      destinationCountry: "GH",
      createdById: staffId,
    });

    const reqLine = await prisma.importRequestLine.findFirstOrThrow({
      where: { confirmedQuantity: 2 },
    });

    // Allocate & remove before procurement lock
    const alloc1 = await assignRequestLineToBatch({
      importBatchId: batch.id,
      importRequestLineId: reqLine.id,
      quantity: 2,
      actorId: staffId,
    });

    // Duplicate allocation blocked
    await expect(
      assignRequestLineToBatch({
        importBatchId: batch.id,
        importRequestLineId: reqLine.id,
        quantity: 1,
        actorId: staffId,
      })
    ).rejects.toThrow(/already allocated/i);

    // Can remove before lock
    await removeBatchAllocation({ allocationId: alloc1.id, actorId: staffId });

    // Re-allocate before creating PO
    const alloc2 = await assignRequestLineToBatch({
      importBatchId: batch.id,
      importRequestLineId: reqLine.id,
      quantity: 2,
      actorId: staffId,
    });

    const supplier = await createSupplier({
      name: "Shenzhen Test Factory",
      country: "CN",
      defaultCurrency: "USD",
    });

    // PO with both CUSTOMER_COMMITTED and GENERAL_STOCK lines
    const po = await createPurchaseOrder({
      supplierId: supplier.id,
      importBatchId: batch.id,
      currency: "USD",
      exchangeRateScaled: 150000, // 1 USD = 15.00 GHS
      createdById: staffId,
      lines: [
        {
          description: "Designer Handbag (Committed)",
          procurementType: "CUSTOMER_COMMITTED",
          quantityOrdered: 2,
          unitCostCents: 2000, // $20 = GH₵300
        },
        {
          productId: generalProductId,
          description: "Imported Desk Lamp (General Stock)",
          procurementType: "GENERAL_STOCK",
          quantityOrdered: 5,
          unitCostCents: 1000, // $10 = GH₵150
        },
      ],
    });
    expect(po.totalCents).toBe(9000); // $90
    expect(po.totalBaseCents).toBe(135000); // GH₵1,350

    // Allocation now locked by procurement!
    await expect(
      removeBatchAllocation({ allocationId: alloc2.id, actorId: staffId })
    ).rejects.toThrow(/locked/i);

    // Partial supplier payment
    const sp = await recordSupplierPayment({
      purchaseOrderId: po.id,
      amountCents: 4500,
      method: "BANK_TRANSFER",
      recordedById: staffId,
    });
    expect(sp.paymentStatus).toBe("PARTIALLY_PAID");

    // Record freight expense allocated BY_QUANTITY (GH₵700 across 7 total units -> GH₵100/unit)
    const exp = await recordImportExpense({
      importBatchId: batch.id,
      category: "FREIGHT",
      description: "Air freight Accra",
      originalAmountCents: 70000,
      originalCurrency: "GHS",
      exchangeRateScaled: 10000,
      allocationMethod: "BY_QUANTITY",
      recordedById: staffId,
    });
    const allocSum = exp.allocations.reduce((s, a) => s + a.allocatedAmountCents, 0);
    expect(allocSum).toBe(70000); // exact integer conservation

    // Calculate landed costs
    const snaps = await calculateBatchLandedCosts(batch.id);
    expect(snaps).toHaveLength(2);
    const lampSnap = snaps.find((s) => s.productId === generalProductId)!;
    expect(lampSnap.supplierUnitCostBaseCents).toBe(15000); // GH₵150
    expect(lampSnap.landedUnitCostBaseCents).toBe(25000); // GH₵150 + GH₵100

    // Create shipment for PO lines
    const committedLine = po.lines.find((l) => l.procurementType === "CUSTOMER_COMMITTED")!;
    const generalLine = po.lines.find((l) => l.procurementType === "GENERAL_STOCK")!;

    const shipment = await createImportShipment({
      importBatchId: batch.id,
      origin: "China",
      destination: "Accra, Ghana",
      shippingMethod: "AIR_FREIGHT",
      trackingNumber: "AWB-GH-001",
      allocations: [
        { purchaseOrderLineId: committedLine.id, quantityShipped: 2 },
        { purchaseOrderLineId: generalLine.id, quantityShipped: 5 },
      ],
    });

    // Partial + Damaged receiving with idempotency key
    const r1 = await receiveImportShipment({
      shipmentId: shipment.id,
      idempotencyKey: "grn-idem-001",
      receivedById: staffId,
      lines: [
        { purchaseOrderLineId: committedLine.id, expectedQuantity: 2, receivedQuantity: 2, damagedQuantity: 0 },
        { purchaseOrderLineId: generalLine.id, expectedQuantity: 5, receivedQuantity: 3, damagedQuantity: 1, missingQuantity: 1 },
      ],
    });
    expect(r1.duplicate).toBe(false);
    expect(r1.receipt.status).toBe("DISCREPANCY");

    // Duplicate receipt prevented
    const rDup = await receiveImportShipment({
      shipmentId: shipment.id,
      idempotencyKey: "grn-idem-001",
      receivedById: staffId,
      lines: [
        { purchaseOrderLineId: generalLine.id, expectedQuantity: 5, receivedQuantity: 3 },
      ],
    });
    expect(rDup.duplicate).toBe(true);

    // Check Inventory: 3 good general stock units available, 1 damaged quarantined!
    const lampInv = await prisma.inventoryItem.findFirstOrThrow({
      where: { productId: generalProductId },
    });
    expect(lampInv.stockQty).toBe(4);
    expect(lampInv.damagedQty).toBe(1);
    expect(computeAvailableQty(lampInv)).toBe(3);

    // Check Financial Summary distinguishes deposits from revenue
    const fin = await getBusinessFinancialSummary();
    expect(fin.customerBalances.totalDepositsReceivedCents).toBe(45000);
    expect(fin.procurementAndPayables.supplierLiabilitiesBaseCents).toBe(67500);
    expect(fin.procurementAndPayables.actualImportExpensesCents).toBe(70000);
  });

  it("blocks over-ship and over-receive (Mode B guardrails)", async () => {
    const { createProduct } = await import("@/lib/services/catalogue");
    const { createSupplier } = await import("@/lib/services/suppliers");
    const { createPurchaseOrder } = await import("@/lib/services/procurement");
    const { createImportShipment, receiveImportShipment } = await import("@/lib/services/shipments-receiving");

    const product = await createProduct({
      name: "Guardrail Item",
      basePriceCents: 10000,
      salePriceCents: 10000,
      categoryId: "cat-general",
      images: ["https://example.com/g.png"],
      initialStock: 0,
      isImportOnly: true,
    } as any);
    const supplier = await createSupplier({ name: "Guard Supplier" } as any);
    const batch = await prisma.importBatch.create({ data: { batchNumber: "BATCH-GUARD-1", sourceCountry: "China", destination: "Accra", status: "PO_CREATED" } });
    const po = await createPurchaseOrder({
      supplierId: supplier.id,
      importBatchId: batch.id,
      lines: [{ productId: product.id, description: "Guardrail Item", quantityOrdered: 5, unitCostBaseCents: 5000 }],
    } as any);
    const lineId = po.lines[0].id;

    await expect(createImportShipment({
      importBatchId: batch.id,
      allocations: [{ purchaseOrderLineId: lineId, quantityShipped: 6 }],
    } as any)).rejects.toMatchObject({ code: "OVER_SHIP_BLOCKED" });

    const shipment = await createImportShipment({
      importBatchId: batch.id,
      allocations: [{ purchaseOrderLineId: lineId, quantityShipped: 5 }],
    } as any);

    await expect(receiveImportShipment({
      shipmentId: shipment.id,
      idempotencyKey: "grn-over-1",
      lines: [{ purchaseOrderLineId: lineId, expectedQuantity: 5, receivedQuantity: 6 }],
    } as any)).rejects.toMatchObject({ code: "OVER_RECEIVE_BLOCKED" });
  });
});
