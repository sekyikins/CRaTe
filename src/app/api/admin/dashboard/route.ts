import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { getInventorySummaryReport } from "@/lib/services/inventory";
import { handleApiError } from "@/lib/api-utils";

export async function GET() {
  try {
    await requirePermission("dashboard:view");

    const [
      orders,
      inventoryReport,
      pendingReturns,
      failedShipments,
      customerCount,
      productCount,
    ] = await Promise.all([
      prisma.order.findMany({
        include: { items: true },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      getInventorySummaryReport(),
      prisma.returnRequest.count({
        where: { status: { in: ["REQUESTED", "UNDER_REVIEW", "RECEIVED"] } },
      }),
      prisma.fulfilmentShipment.count({ where: { status: "FAILED" } }),
      prisma.user.count({ where: { role: "CUSTOMER" } }),
      prisma.product.count(),
    ]);

    const paidOrders = orders.filter(
      (o) => o.paymentStatus === "PAID" || o.paymentStatus === "PARTIALLY_REFUNDED"
    );
    const totalRevenueCents = paidOrders.reduce((s, o) => s + o.totalCents, 0);
    const awaitingFulfilment = orders.filter(
      (o) =>
        o.paymentStatus === "PAID" &&
        ["UNFULFILLED", "ALLOCATED", "PREPARING"].includes(o.fulfilmentStatus)
    ).length;

    // Sales by product
    const productSalesMap = new Map<
      string,
      { productName: string; sku: string; unitsSold: number; revenueCents: number }
    >();
    for (const o of paidOrders) {
      for (const item of o.items) {
        const key = item.sku;
        const curr = productSalesMap.get(key) || {
          productName: item.productName,
          sku: item.sku,
          unitsSold: 0,
          revenueCents: 0,
        };
        curr.unitsSold += item.quantity;
        curr.revenueCents += item.lineTotalCents;
        productSalesMap.set(key, curr);
      }
    }

    return NextResponse.json({
      kpis: {
        totalRevenueCents,
        totalOrders: orders.length,
        paidOrdersCount: paidOrders.length,
        awaitingFulfilment,
        failedShipments,
        pendingReturns,
        customerCount,
        productCount,
      },
      inventorySummary: inventoryReport.summary,
      recentOrders: orders.slice(0, 10),
      salesByProduct: Array.from(productSalesMap.values()).sort(
        (a, b) => b.revenueCents - a.revenueCents
      ),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
