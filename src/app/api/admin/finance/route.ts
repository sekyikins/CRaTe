import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import {
  exportImportRequestsCsv,
  getBusinessFinancialSummary,
} from "@/lib/services/finance-reports";
import { handleApiError } from "@/lib/api-utils";

const expenseSchema = z.object({
  category: z.string().min(2),
  description: z.string().min(2),
  amountCents: z.number().int().positive(),
  currency: z.string().length(3).default("GHS"),
  reference: z.string().optional(),
});

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format");

    if (format === "csv") {
      await requirePermission("reports:export");
      const csv = await exportImportRequestsCsv();
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="crate-import-requests.csv"',
        },
      });
    }

    await requirePermission("finance:read");
    const [summary, operatingExpenses, auditLogs] = await Promise.all([
      getBusinessFinancialSummary(),
      prisma.operatingExpense.findMany({ orderBy: { expenseDate: "desc" }, take: 50 }),
      prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
    ]);

    return NextResponse.json({ summary, operatingExpenses, auditLogs });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("finance:manage");
    const body = expenseSchema.parse(await request.json());
    const expense = await prisma.operatingExpense.create({
      data: {
        ...body,
        recordedById: actor.id,
      },
    });
    return NextResponse.json({ expense }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
