import { prisma } from "../prisma";
import { escapeCsvCell } from "../ghana";
import { computeAvailableQty } from "./inventory";

/**
 * Operational financial summary clearly separating:
 * - Ready-stock sales revenue (earned)
 * - Customer import deposits / receipts (liability until fulfilled)
 * - Outstanding customer import receivables
 * - Supplier liabilities (unpaid PO balances)
 * - Import & operating expenses
 * - Inventory valuation
 * - Gross profit (clearly labeled if estimated costs were used)
 */
export async function getBusinessFinancialSummary() {
  const [
    orders,
    importPaymentAllocs,
    acceptedQuotations,
    purchaseOrders,
    supplierPayments,
    importExpenses,
    operatingExpenses,
    inventoryItems,
    activeRequests,
    activeBatches,
    inTransitShipments,
  ] = await Promise.all([
    prisma.order.findMany({ include: { items: true } }),
    prisma.customerPaymentAllocation.findMany({ where: { status: "CONFIRMED" } }),
    prisma.importQuotation.findMany({ where: { status: "ACCEPTED" } }),
    prisma.purchaseOrder.findMany({ where: { status: { not: "CANCELLED" } } }),
    prisma.supplierPayment.findMany(),
    prisma.importExpense.findMany(),
    prisma.operatingExpense.findMany(),
    prisma.inventoryItem.findMany(),
    prisma.importRequest.count({
      where: {
        status: {
          notIn: ["COMPLETED", "CANCELLED", "REJECTED", "EXPIRED", "REFUNDED"],
        },
      },
    }),
    prisma.importBatch.count({
      where: { status: { notIn: ["COMPLETED", "CANCELLED"] } },
    }),
    prisma.importShipment.count({
      where: { status: { in: ["DISPATCHED", "IN_TRANSIT", "CUSTOMS_PROCESSING"] } },
    }),
  ]);

  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  const paidOrders = orders.filter(
    (o) => o.paymentStatus === "PAID" || o.paymentStatus === "PARTIALLY_REFUNDED"
  );
  const readyStockRevenueCents = paidOrders.reduce((s, o) => s + o.totalCents, 0);
  const salesThisMonthCents = paidOrders
    .filter((o) => o.createdAt >= monthStart)
    .reduce((s, o) => s + o.totalCents, 0);

  let customerDepositsCents = 0;
  let customerImportRefundsCents = 0;
  for (const a of importPaymentAllocs) {
    if (a.allocationType === "REFUND") {
      customerImportRefundsCents += a.amountCents;
    } else {
      customerDepositsCents += a.amountCents;
    }
  }
  const netCustomerImportReceiptsCents = Math.max(
    0,
    customerDepositsCents - customerImportRefundsCents
  );

  const totalQuotedCommitmentsCents = acceptedQuotations.reduce(
    (s, q) => s + q.totalCents,
    0
  );
  const outstandingCustomerReceivablesCents = Math.max(
    0,
    totalQuotedCommitmentsCents - netCustomerImportReceiptsCents
  );

  const totalSupplierCommittedBaseCents = purchaseOrders.reduce(
    (s, po) => s + po.totalBaseCents,
    0
  );
  const totalSupplierPaidBaseCents = supplierPayments.reduce(
    (s, sp) => s + sp.baseAmountCents,
    0
  );
  const supplierLiabilitiesBaseCents = Math.max(
    0,
    totalSupplierCommittedBaseCents - totalSupplierPaidBaseCents
  );

  const actualImportExpensesCents = importExpenses
    .filter((e) => !e.isEstimated)
    .reduce((s, e) => s + e.baseCurrencyAmountCents, 0);
  const estimatedImportExpensesCents = importExpenses
    .filter((e) => e.isEstimated)
    .reduce((s, e) => s + e.baseCurrencyAmountCents, 0);

  const operatingExpensesCents = operatingExpenses.reduce(
    (s, e) => s + e.amountCents,
    0
  );

  let inventoryValueCents = 0;
  let readyStockUnits = 0;
  let lowStockCount = 0;
  for (const item of inventoryItems) {
    const avail = computeAvailableQty(item);
    readyStockUnits += avail;
    if (avail > 0 && avail <= item.lowStockThreshold) lowStockCount++;
    if (item.unitCostCents) inventoryValueCents += item.stockQty * item.unitCostCents;
  }

  // Approximate COGS from sold ready-stock items where cost exists
  const hasCompleteCostData = inventoryItems.every(
    (i) => i.soldQty === 0 || i.unitCostCents !== null
  );
  const totalExpensesCents = actualImportExpensesCents + operatingExpensesCents;
  const grossOperatingMarginCents =
    readyStockRevenueCents - actualImportExpensesCents - operatingExpensesCents;

  return {
    currency: "GHS",
    revenue: {
      readyStockRevenueCents,
      salesThisMonthCents,
      note: "Customer import deposits are reported separately as liabilities, not earned revenue.",
    },
    customerBalances: {
      totalDepositsReceivedCents: netCustomerImportReceiptsCents,
      totalRefundsCents: customerImportRefundsCents,
      outstandingReceivablesCents: outstandingCustomerReceivablesCents,
    },
    procurementAndPayables: {
      totalSupplierCommittedBaseCents,
      totalSupplierPaidBaseCents,
      supplierLiabilitiesBaseCents,
      actualImportExpensesCents,
      estimatedImportExpensesCents,
      operatingExpensesCents,
    },
    inventory: {
      inventoryValueCents,
      readyStockUnits,
      lowStockCount,
    },
    operations: {
      activeImportRequests: activeRequests,
      activeImportBatches: activeBatches,
      inTransitShipments,
      ordersAwaitingFulfilment: paidOrders.filter((o) =>
        ["UNFULFILLED", "ALLOCATED", "PREPARING"].includes(o.fulfilmentStatus)
      ).length,
    },
    profitability: {
      grossOperatingMarginCents,
      totalExpensesCents,
      hasCompleteCostData,
      disclaimer: hasCompleteCostData
        ? "Operational figures only; not audited accounting statements."
        : "Incomplete product cost data detected; treat margins as operational estimates.",
    },
  };
}

export async function exportImportRequestsCsv(): Promise<string> {
  const rows = await prisma.importRequest.findMany({
    include: {
      customer: { select: { fullName: true, email: true } },
      quotations: { orderBy: { version: "desc" }, take: 1 },
      paymentAllocations: { where: { status: "CONFIRMED" } },
    },
    orderBy: { createdAt: "desc" },
  });

  const headers = [
    "Request Number",
    "Source",
    "Status",
    "Customer",
    "Email",
    "Latest Quote Total (GHS)",
    "Net Paid (GHS)",
    "Submitted At (UTC)",
  ];

  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const r of rows) {
    const q = r.quotations[0];
    const paid = r.paymentAllocations.reduce(
      (s, a) => (a.allocationType === "REFUND" ? s - a.amountCents : s + a.amountCents),
      0
    );
    lines.push(
      [
        r.requestNumber,
        r.sourceType,
        r.status,
        r.customer?.fullName || r.guestName || "Guest",
        r.customer?.email || r.guestEmail || "",
        q ? (q.totalCents / 100).toFixed(2) : "",
        (paid / 100).toFixed(2),
        r.submittedAt.toISOString(),
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }
  return lines.join("\n");
}
