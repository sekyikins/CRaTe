import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import {
  createImportQuotation,
  getImportRequestBalanceSummary,
  recordImportRequestPayment,
  transitionImportRequestStatus,
} from "@/lib/services/import-requests";
import { handleApiError } from "@/lib/api-utils";

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("transition"),
    importRequestId: z.string().min(1),
    newStatus: z.string().min(1),
    message: z.string().min(2),
    internalNotes: z.string().optional(),
  }),
  z.object({
    action: z.literal("quotation"),
    importRequestId: z.string().min(1),
    currency: z.string().length(3).default("GHS"),
    exchangeRateScaled: z.number().int().positive().default(10000),
    subtotalCents: z.number().int().min(0),
    shippingEstimateCents: z.number().int().min(0).default(0),
    clearingEstimateCents: z.number().int().min(0).default(0),
    otherChargesCents: z.number().int().min(0).default(0),
    serviceFeeCents: z.number().int().min(0).default(0),
    depositType: z.enum(["FULL", "FIXED", "PERCENTAGE", "NONE"]).default("PERCENTAGE"),
    depositValue: z.number().int().min(0).default(50),
    validUntil: z.string().min(4),
    terms: z.string().optional(),
    sendImmediately: z.boolean().default(true),
  }),
  z.object({
    action: z.literal("payment"),
    importRequestId: z.string().min(1),
    allocationType: z.enum(["DEPOSIT", "BALANCE", "FULL", "REFUND"]),
    amountCents: z.number().int().positive(),
    currency: z.string().length(3).default("GHS"),
    method: z.enum(["MOBILE_MONEY", "BANK_TRANSFER", "CASH", "PAYSTACK", "CARD", "MOCK"]),
    reference: z.string().optional(),
    notes: z.string().optional(),
  }),
]);

export async function GET(request: Request) {
  try {
    await requirePermission("importRequests:read");
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || undefined;

    const requests = await prisma.importRequest.findMany({
      where: status ? { status } : undefined,
      include: {
        customer: { select: { id: true, fullName: true, email: true, phone: true } },
        importListing: { select: { id: true, title: true } },
        lines: { include: { batchAllocations: { include: { importBatch: { select: { id: true, batchNumber: true } } } } } },
        quotations: { orderBy: { version: "desc" } },
        paymentAllocations: { orderBy: { paidAt: "desc" } },
        activities: { orderBy: { createdAt: "desc" }, take: 15 },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    const enriched = await Promise.all(
      requests.map(async (r) => ({
        ...r,
        balance: await getImportRequestBalanceSummary(r.id),
      }))
    );

    return NextResponse.json({ importRequests: enriched });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const body = actionSchema.parse(await request.json());

    if (body.action === "transition") {
      const actor = await requirePermission("importRequests:manage");
      const updated = await transitionImportRequestStatus({
        importRequestId: body.importRequestId,
        newStatus: body.newStatus,
        message: body.message,
        internalNotes: body.internalNotes,
        actorId: actor.id,
        actorType: "STAFF",
      });
      return NextResponse.json({ importRequest: updated });
    }

    if (body.action === "quotation") {
      const actor = await requirePermission("quotations:manage");
      const quotation = await createImportQuotation({
        importRequestId: body.importRequestId,
        currency: body.currency,
        exchangeRateScaled: body.exchangeRateScaled,
        subtotalCents: body.subtotalCents,
        shippingEstimateCents: body.shippingEstimateCents,
        clearingEstimateCents: body.clearingEstimateCents,
        otherChargesCents: body.otherChargesCents,
        serviceFeeCents: body.serviceFeeCents,
        depositType: body.depositType,
        depositValue: body.depositValue,
        validUntil: new Date(body.validUntil),
        terms: body.terms,
        sendImmediately: body.sendImmediately,
        createdById: actor.id,
      });
      return NextResponse.json({ quotation }, { status: 201 });
    }

    const actor = await requirePermission("customerPayments:reconcile");
    const result = await recordImportRequestPayment({
      importRequestId: body.importRequestId,
      allocationType: body.allocationType,
      amountCents: body.amountCents,
      currency: body.currency,
      method: body.method,
      reference: body.reference,
      notes: body.notes,
      reconciledById: actor.id,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
