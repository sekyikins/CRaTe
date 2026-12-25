import crypto from "crypto";
import { prisma } from "../prisma";
import { calculateDepositCents } from "../money";
import { normalizeGhanaPhone, validateSafeExternalUrl } from "../ghana";
import { DomainError } from "../api-utils";
import { hashToken } from "../auth";

export const IMPORT_REQUEST_TRANSITIONS: Record<string, string[]> = {
  SUBMITTED: ["UNDER_REVIEW", "REJECTED", "CANCELLED", "REQUIRES_ATTENTION"],
  UNDER_REVIEW: ["QUOTATION_PREPARED", "REJECTED", "CANCELLED", "REQUIRES_ATTENTION"],
  QUOTATION_PREPARED: ["AWAITING_CUSTOMER_ACCEPTANCE", "UNDER_REVIEW", "CANCELLED", "REQUIRES_ATTENTION"],
  AWAITING_CUSTOMER_ACCEPTANCE: [
    "AWAITING_DEPOSIT",
    "CONFIRMED",
    "QUOTATION_PREPARED",
    "REJECTED",
    "EXPIRED",
    "CANCELLED",
  ],
  AWAITING_DEPOSIT: ["CONFIRMED", "CANCELLED", "EXPIRED", "REQUIRES_ATTENTION"],
  CONFIRMED: ["ASSIGNED_TO_IMPORT_BATCH", "PURCHASED", "CANCELLED", "REFUND_PENDING", "REQUIRES_ATTENTION"],
  ASSIGNED_TO_IMPORT_BATCH: ["PURCHASED", "CONFIRMED", "CANCELLED", "REFUND_PENDING", "REQUIRES_ATTENTION"],
  PURCHASED: ["IN_TRANSIT", "PARTIALLY_RECEIVED", "ARRIVED", "REQUIRES_ATTENTION", "REFUND_PENDING"],
  IN_TRANSIT: ["PARTIALLY_RECEIVED", "ARRIVED", "REQUIRES_ATTENTION"],
  PARTIALLY_RECEIVED: ["ARRIVED", "AWAITING_BALANCE", "READY_FOR_FULFILMENT", "REQUIRES_ATTENTION"],
  ARRIVED: ["AWAITING_BALANCE", "READY_FOR_FULFILMENT", "REQUIRES_ATTENTION"],
  AWAITING_BALANCE: ["READY_FOR_FULFILMENT", "REQUIRES_ATTENTION", "REFUND_PENDING"],
  READY_FOR_FULFILMENT: ["FULFILLED", "REQUIRES_ATTENTION"],
  FULFILLED: ["COMPLETED", "REFUND_PENDING"],
  COMPLETED: ["REFUND_PENDING"],
  REFUND_PENDING: ["REFUNDED", "REQUIRES_ATTENTION"],
  REQUIRES_ATTENTION: [
    "UNDER_REVIEW",
    "CONFIRMED",
    "ASSIGNED_TO_IMPORT_BATCH",
    "PURCHASED",
    "IN_TRANSIT",
    "ARRIVED",
    "AWAITING_BALANCE",
    "READY_FOR_FULFILMENT",
    "CANCELLED",
    "REFUND_PENDING",
  ],
  REJECTED: [],
  CANCELLED: ["REFUND_PENDING"],
  EXPIRED: ["UNDER_REVIEW"],
  REFUNDED: [],
};

export function assertValidImportRequestTransition(from: string, to: string) {
  const allowed = IMPORT_REQUEST_TRANSITIONS[from] || [];
  if (!allowed.includes(to)) {
    throw new DomainError(
      `Invalid import request status transition: ${from} → ${to}`,
      400,
      "INVALID_TRANSITION"
    );
  }
}

function generateRef(prefix: string): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${datePart}-${rand}`;
}

export async function createImportListing(params: {
  title: string;
  slug: string;
  description: string;
  productId?: string | null;
  status?: "DRAFT" | "PUBLISHED" | "PAUSED" | "CLOSED" | "ARCHIVED";
  indicativePriceCents: number;
  confirmedPriceCents?: number | null;
  currency?: string;
  minimumQuantity?: number;
  depositType?: "FULL" | "FIXED" | "PERCENTAGE" | "NONE";
  depositValue?: number;
  requestDeadline?: Date | null;
  estimatedArrivalStart?: Date | null;
  estimatedArrivalEnd?: Date | null;
  images?: string[];
  variants?: Array<{ name: string; options: string[] }>;
  originCountry?: string;
  createdById?: string | null;
}) {
  const safeImages = (params.images || [])
    .map((u) => validateSafeExternalUrl(u))
    .filter((u): u is string => Boolean(u));

  return prisma.importListing.create({
    data: {
      title: params.title.trim(),
      slug: params.slug.trim().toLowerCase(),
      description: params.description.trim(),
      productId: params.productId ?? null,
      status: params.status || "DRAFT",
      indicativePriceCents: params.indicativePriceCents,
      confirmedPriceCents: params.confirmedPriceCents ?? null,
      currency: params.currency || "GHS",
      minimumQuantity: Math.max(1, params.minimumQuantity ?? 1),
      depositType: params.depositType || "PERCENTAGE",
      depositValue: params.depositValue ?? 50,
      requestDeadline: params.requestDeadline ?? null,
      estimatedArrivalStart: params.estimatedArrivalStart ?? null,
      estimatedArrivalEnd: params.estimatedArrivalEnd ?? null,
      imagesJson: safeImages.length ? JSON.stringify(safeImages) : null,
      variantsJson: params.variants?.length ? JSON.stringify(params.variants) : null,
      originCountry: params.originCountry || "CN",
      createdById: params.createdById ?? null,
    },
  });
}

export async function listPublicImportListings() {
  const listings = await prisma.importListing.findMany({
    where: { status: "PUBLISHED" },
    orderBy: [{ requestDeadline: "asc" }, { createdAt: "desc" }],
    include: {
      _count: { select: { requests: true } },
    },
  });
  return listings.map((l) => ({
    ...l,
    images: l.imagesJson ? (JSON.parse(l.imagesJson) as string[]) : [],
    variants: l.variantsJson
      ? (JSON.parse(l.variantsJson) as Array<{ name: string; options: string[] }>)
      : [],
  }));
}

export async function createImportRequest(params: {
  customerId?: string | null;
  guestName?: string | null;
  guestEmail?: string | null;
  guestPhone?: string | null;
  sourceType: "ADVERTISED_LISTING" | "CUSTOM";
  importListingId?: string | null;
  customerNotes?: string | null;
  lines: Array<{
    productId?: string | null;
    productVariantId?: string | null;
    description: string;
    productUrl?: string | null;
    referenceImages?: string[];
    specifications?: Record<string, string>;
    requestedQuantity: number;
  }>;
}) {
  if (!params.lines || params.lines.length === 0) {
    throw new DomainError("At least one requested product line is required.", 400);
  }

  if (!params.customerId && !params.guestEmail && !params.guestPhone) {
    throw new DomainError(
      "Guest sourcing requests require a valid email or Ghanaian phone number.",
      400
    );
  }

  let normalizedPhone: string | null = null;
  if (params.guestPhone) {
    normalizedPhone = normalizeGhanaPhone(params.guestPhone);
    if (!normalizedPhone) {
      throw new DomainError(
        "Please provide a valid Ghanaian phone number (e.g. 0241234567 or +233241234567).",
        400
      );
    }
  }

  if (params.sourceType === "ADVERTISED_LISTING") {
    if (!params.importListingId) {
      throw new DomainError("Import listing ID is required.", 400);
    }
    const listing = await prisma.importListing.findUnique({
      where: { id: params.importListingId },
    });
    if (!listing || listing.status !== "PUBLISHED") {
      throw new DomainError("Selected import listing is not open for requests.", 400);
    }
    if (listing.requestDeadline && listing.requestDeadline < new Date()) {
      throw new DomainError("The request deadline for this import listing has passed.", 400);
    }
    const totalQty = params.lines.reduce((s, l) => s + l.requestedQuantity, 0);
    if (totalQty < listing.minimumQuantity) {
      throw new DomainError(
        `Minimum quantity for this import listing is ${listing.minimumQuantity}.`,
        400
      );
    }
  }

  // Validate any supplied external URLs (no SSRF / javascript:)
  const validatedLines = params.lines.map((line) => {
    if (line.requestedQuantity < 1) {
      throw new DomainError("Requested quantity must be at least 1.", 400);
    }
    let safeUrl: string | null = null;
    if (line.productUrl) {
      safeUrl = validateSafeExternalUrl(line.productUrl);
      if (!safeUrl) {
        throw new DomainError(
          `Invalid product URL provided for "${line.description}". Use a valid http/https URL.`,
          400
        );
      }
    }
    const safeImgs = (line.referenceImages || [])
      .map((u) => validateSafeExternalUrl(u))
      .filter((u): u is string => Boolean(u));

    return {
      productId: line.productId ?? null,
      productVariantId: line.productVariantId ?? null,
      description: line.description.trim(),
      productUrl: safeUrl,
      referenceImagesJson: safeImgs.length ? JSON.stringify(safeImgs) : null,
      specificationsJson: line.specifications
        ? JSON.stringify(line.specifications)
        : null,
      requestedQuantity: line.requestedQuantity,
    };
  });

  const requestNumber = generateRef("IMP");
  const rawAccessToken = crypto.randomBytes(24).toString("hex");

  const created = await prisma.$transaction(async (tx) => {
    const req = await tx.importRequest.create({
      data: {
        requestNumber,
        customerId: params.customerId ?? null,
        guestName: params.guestName?.trim() || null,
        guestEmail: params.guestEmail?.trim().toLowerCase() || null,
        guestPhone: normalizedPhone,
        sourceType: params.sourceType,
        importListingId: params.importListingId ?? null,
        status: "SUBMITTED",
        customerNotes: params.customerNotes?.trim() || null,
        accessTokenHash: params.customerId ? null : hashToken(rawAccessToken),
        lines: { create: validatedLines },
        activities: {
          create: {
            actorId: params.customerId ?? null,
            actorType: "CUSTOMER",
            action: "REQUEST_SUBMITTED",
            previousStatus: null,
            newStatus: "SUBMITTED",
            message:
              params.sourceType === "ADVERTISED_LISTING"
                ? "Import request submitted from advertised listing."
                : "Custom sourcing request submitted.",
          },
        },
      },
      include: {
        lines: true,
        importListing: true,
        activities: { orderBy: { createdAt: "desc" } },
      },
    });

    if (params.customerId || params.guestEmail) {
      await tx.notification.create({
        data: {
          userId: params.customerId ?? null,
          email: params.guestEmail?.trim().toLowerCase() || null,
          type: "IMPORT_REQUEST_SUBMITTED",
          title: `Import request ${requestNumber} submitted`,
          message:
            "We have received your sourcing request. Our team will review it and prepare a quotation.",
          linkUrl: "/account?tab=imports",
        },
      });
    }

    return req;
  });

  return { request: created, guestAccessToken: params.customerId ? null : rawAccessToken };
}

export async function transitionImportRequestStatus(params: {
  importRequestId: string;
  newStatus: string;
  actorId?: string | null;
  actorType?: "STAFF" | "CUSTOMER" | "SYSTEM" | "WEBHOOK";
  message: string;
  internalNotes?: string;
  assignedStaffId?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const req = await tx.importRequest.findUnique({
      where: { id: params.importRequestId },
    });
    if (!req) throw new DomainError("Import request not found.", 404);

    assertValidImportRequestTransition(req.status, params.newStatus);

    const updated = await tx.importRequest.update({
      where: { id: req.id },
      data: {
        status: params.newStatus,
        ...(params.newStatus === "UNDER_REVIEW" && !req.reviewedAt
          ? { reviewedAt: new Date() }
          : {}),
        ...(params.internalNotes !== undefined
          ? { internalNotes: params.internalNotes }
          : {}),
        ...(params.assignedStaffId !== undefined
          ? { assignedStaffId: params.assignedStaffId }
          : {}),
      },
      include: {
        lines: true,
        quotations: { orderBy: { version: "desc" } },
        activities: { orderBy: { createdAt: "desc" } },
      },
    });

    await tx.importRequestActivity.create({
      data: {
        importRequestId: req.id,
        actorId: params.actorId ?? null,
        actorType: params.actorType || "STAFF",
        action: `STATUS_${params.newStatus}`,
        previousStatus: req.status,
        newStatus: params.newStatus,
        message: params.message,
      },
    });

    if (req.customerId || req.guestEmail) {
      await tx.notification.create({
        data: {
          userId: req.customerId,
          email: req.guestEmail,
          type: "IMPORT_REQUEST_UPDATED",
          title: `Import request ${req.requestNumber} — ${params.newStatus.replace(/_/g, " ")}`,
          message: params.message,
          linkUrl: "/account?tab=imports",
        },
      });
    }

    return updated;
  });
}

export async function createImportQuotation(params: {
  importRequestId: string;
  currency?: string;
  exchangeRateScaled?: number;
  lineUnitPrices?: Array<{ importRequestLineId: string; unitPriceCents: number }>;
  subtotalCents: number;
  shippingEstimateCents?: number;
  clearingEstimateCents?: number;
  otherChargesCents?: number;
  serviceFeeCents?: number;
  depositType: "FULL" | "FIXED" | "PERCENTAGE" | "NONE";
  depositValue: number;
  validUntil: Date;
  estimatedArrivalStart?: Date | null;
  estimatedArrivalEnd?: Date | null;
  terms?: string | null;
  sendImmediately?: boolean;
  createdById?: string | null;
}) {
  if (params.subtotalCents < 0) {
    throw new DomainError("Subtotal cannot be negative.", 400);
  }
  if (params.validUntil <= new Date()) {
    throw new DomainError("Quotation validity date must be in the future.", 400);
  }

  return prisma.$transaction(async (tx) => {
    const req = await tx.importRequest.findUnique({
      where: { id: params.importRequestId },
      include: { quotations: { orderBy: { version: "desc" } }, lines: true },
    });
    if (!req) throw new DomainError("Import request not found.", 404);

    if (
      ["REJECTED", "CANCELLED", "COMPLETED", "REFUNDED"].includes(req.status)
    ) {
      throw new DomainError(
        `Cannot prepare a quotation for a request in ${req.status} status.`,
        400
      );
    }

    const nextVersion = (req.quotations[0]?.version ?? 0) + 1;

    // Supersede any previously active DRAFT / SENT quotations
    await tx.importQuotation.updateMany({
      where: {
        importRequestId: req.id,
        status: { in: ["DRAFT", "SENT"] },
      },
      data: { status: "SUPERSEDED" },
    });

    const shipping = params.shippingEstimateCents ?? 0;
    const clearing = params.clearingEstimateCents ?? 0;
    const other = params.otherChargesCents ?? 0;
    const serviceFee = params.serviceFeeCents ?? 0;
    const totalCents = params.subtotalCents + shipping + clearing + other + serviceFee;
    const depositAmountCents = calculateDepositCents({
      totalCents,
      depositType: params.depositType,
      depositValue: params.depositValue,
    });

    const sendNow = params.sendImmediately !== false;
    const quotationNumber = generateRef("QTN");

    const quotation = await tx.importQuotation.create({
      data: {
        quotationNumber,
        importRequestId: req.id,
        version: nextVersion,
        status: sendNow ? "SENT" : "DRAFT",
        currency: params.currency || "GHS",
        exchangeRateScaled: params.exchangeRateScaled ?? 10000,
        subtotalCents: params.subtotalCents,
        shippingEstimateCents: shipping,
        clearingEstimateCents: clearing,
        otherChargesCents: other,
        serviceFeeCents: serviceFee,
        totalCents,
        depositType: params.depositType,
        depositValue: params.depositValue,
        depositAmountCents,
        validUntil: params.validUntil,
        estimatedArrivalStart: params.estimatedArrivalStart ?? null,
        estimatedArrivalEnd: params.estimatedArrivalEnd ?? null,
        terms: params.terms ?? null,
        createdById: params.createdById ?? null,
        sentAt: sendNow ? new Date() : null,
      },
    });

    if (params.lineUnitPrices?.length) {
      for (const lp of params.lineUnitPrices) {
        await tx.importRequestLine.updateMany({
          where: { id: lp.importRequestLineId, importRequestId: req.id },
          data: { unitPriceSnapshotCents: lp.unitPriceCents },
        });
      }
    }

    // Enforce valid transitions. Allow practical staff flow from SUBMITTED/REQUIRES_ATTENTION/EXPIRED by stepping through review.
    let currentStatus = req.status;
    const ensureTransition = (to: string) => {
      if (currentStatus === to) return;
      const allowed = IMPORT_REQUEST_TRANSITIONS[currentStatus] || [];
      if (allowed.includes(to)) {
        currentStatus = to;
        return;
      }
      // Step through UNDER_REVIEW when coming from early/reopened states.
      if (["SUBMITTED", "EXPIRED", "REQUIRES_ATTENTION"].includes(currentStatus) && to === "QUOTATION_PREPARED") {
        if (!allowed.includes("UNDER_REVIEW")) {
          assertValidImportRequestTransition(currentStatus, to);
        }
        currentStatus = "UNDER_REVIEW";
      }
      const allowed2 = IMPORT_REQUEST_TRANSITIONS[currentStatus] || [];
      if (currentStatus !== to) {
        assertValidImportRequestTransition(currentStatus, to);
        currentStatus = to;
      }
      void allowed2;
    };

    if (currentStatus !== "QUOTATION_PREPARED" && !(sendNow && currentStatus === "AWAITING_CUSTOMER_ACCEPTANCE")) {
      ensureTransition("QUOTATION_PREPARED");
    } else if (currentStatus !== "QUOTATION_PREPARED" && sendNow) {
      // already at AWAITING_CUSTOMER_ACCEPTANCE, no-op
    }
    if (sendNow) {
      ensureTransition("AWAITING_CUSTOMER_ACCEPTANCE");
    }
    const nextReqStatus = currentStatus;

    await tx.importRequest.update({
      where: { id: req.id },
      data: {
        status: nextReqStatus,
        reviewedAt: req.reviewedAt ?? new Date(),
      },
    });

    await tx.importRequestActivity.create({
      data: {
        importRequestId: req.id,
        actorId: params.createdById ?? null,
        actorType: "STAFF",
        action: sendNow ? "QUOTATION_SENT" : "QUOTATION_PREPARED",
        previousStatus: req.status,
        newStatus: nextReqStatus,
        message: `Quotation ${quotationNumber} (v${nextVersion}) ${sendNow ? "sent to customer" : "prepared"}. Total: ${params.currency || "GHS"} ${(totalCents / 100).toFixed(2)}.`,
      },
    });

    if (sendNow && (req.customerId || req.guestEmail)) {
      await tx.notification.create({
        data: {
          userId: req.customerId,
          email: req.guestEmail,
          type: "QUOTATION_READY",
          title: `Quotation ${quotationNumber} ready for ${req.requestNumber}`,
          message: `Your quotation (v${nextVersion}) is ready for review. Please accept before ${params.validUntil.toISOString().slice(0, 10)}.`,
          linkUrl: "/account?tab=imports",
        },
      });
    }

    return quotation;
  });
}

export async function respondToQuotation(params: {
  importRequestId: string;
  quotationId?: string;
  customerId?: string | null;
  decision: "ACCEPT" | "REJECT";
  feedback?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const req = await tx.importRequest.findUnique({
      where: { id: params.importRequestId },
      include: {
        quotations: { orderBy: { version: "desc" } },
        lines: true,
      },
    });
    if (!req) throw new DomainError("Import request not found.", 404);

    if (params.customerId && req.customerId && req.customerId !== params.customerId) {
      throw new DomainError("You do not have access to this import request.", 403);
    }

    if (!["AWAITING_CUSTOMER_ACCEPTANCE", "QUOTATION_PREPARED"].includes(req.status)) {
      throw new DomainError(
        `This request cannot be responded to in ${req.status} status.`,
        400,
        "INVALID_STATE"
      );
    }

    const quotation = params.quotationId
      ? req.quotations.find((q) => q.id === params.quotationId)
      : req.quotations.find((q) => q.status === "SENT");

    if (!quotation || quotation.status !== "SENT") {
      throw new DomainError("No active quotation available for response.", 400);
    }

    if (params.decision === "ACCEPT" && quotation.validUntil < new Date()) {
      await tx.importQuotation.update({
        where: { id: quotation.id },
        data: { status: "EXPIRED" },
      });
      // Only move request to EXPIRED when the transition is valid
      if (IMPORT_REQUEST_TRANSITIONS[req.status]?.includes("EXPIRED")) {
        await tx.importRequest.update({ where: { id: req.id }, data: { status: "EXPIRED" } });
        await tx.importRequestActivity.create({
          data: {
            importRequestId: req.id,
            actorId: params.customerId ?? null,
            actorType: "CUSTOMER",
            action: "QUOTATION_EXPIRED",
            previousStatus: req.status,
            newStatus: "EXPIRED",
            message: `Quotation ${quotation.quotationNumber} expired before acceptance.`,
          },
        });
      }
      throw new DomainError(
        "This quotation has expired. Please request a renewed quotation.",
        400,
        "QUOTATION_EXPIRED"
      );
    }

    const now = new Date();
    if (params.decision === "REJECT") {
      assertValidImportRequestTransition(req.status, "REJECTED");
      await tx.importQuotation.update({
        where: { id: quotation.id },
        data: {
          status: "REJECTED",
          rejectedAt: now,
          customerFeedback: params.feedback ?? null,
        },
      });
      await tx.importRequest.update({
        where: { id: req.id },
        data: { status: "REJECTED" },
      });
      await tx.importRequestActivity.create({
        data: {
          importRequestId: req.id,
          actorId: params.customerId ?? null,
          actorType: "CUSTOMER",
          action: "QUOTATION_REJECTED",
          previousStatus: req.status,
          newStatus: "REJECTED",
          message: params.feedback
            ? `Customer rejected quotation ${quotation.quotationNumber}: ${params.feedback}`
            : `Customer rejected quotation ${quotation.quotationNumber}.`,
        },
      });
      return { status: "REJECTED", quotationId: quotation.id };
    }

    // ACCEPT
    await tx.importQuotation.update({
      where: { id: quotation.id },
      data: {
        status: "ACCEPTED",
        acceptedAt: now,
        customerFeedback: params.feedback ?? null,
      },
    });

    // Set confirmedQuantity = requestedQuantity for each line
    for (const line of req.lines) {
      await tx.importRequestLine.update({
        where: { id: line.id },
        data: { confirmedQuantity: line.requestedQuantity },
      });
    }

    const nextStatus =
      quotation.depositAmountCents > 0 ? "AWAITING_DEPOSIT" : "CONFIRMED";

    assertValidImportRequestTransition(req.status, nextStatus);

    await tx.importRequest.update({
      where: { id: req.id },
      data: { status: nextStatus },
    });

    await tx.importRequestActivity.create({
      data: {
        importRequestId: req.id,
        actorId: params.customerId ?? null,
        actorType: "CUSTOMER",
        action: "QUOTATION_ACCEPTED",
        previousStatus: req.status,
        newStatus: nextStatus,
        message:
          nextStatus === "AWAITING_DEPOSIT"
            ? `Customer accepted quotation ${quotation.quotationNumber}. Deposit of ${quotation.currency} ${(quotation.depositAmountCents / 100).toFixed(2)} required.`
            : `Customer accepted quotation ${quotation.quotationNumber}. No deposit required; request confirmed.`,
      },
    });

    return {
      status: nextStatus,
      quotationId: quotation.id,
      depositRequiredCents: quotation.depositAmountCents,
    };
  });
}

export async function getImportRequestBalanceSummary(importRequestId: string) {
  const req = await prisma.importRequest.findUnique({
    where: { id: importRequestId },
    include: {
      quotations: { where: { status: "ACCEPTED" }, orderBy: { version: "desc" }, take: 1 },
      paymentAllocations: { where: { status: "CONFIRMED" } },
    },
  });
  if (!req) throw new DomainError("Import request not found.", 404);

  const accepted = req.quotations[0] || null;
  const totalQuotedCents = accepted?.totalCents ?? 0;
  const depositRequiredCents = accepted?.depositAmountCents ?? 0;

  let amountPaidCents = 0;
  let amountRefundedCents = 0;
  for (const alloc of req.paymentAllocations) {
    if (alloc.allocationType === "REFUND") {
      amountRefundedCents += alloc.amountCents;
    } else {
      amountPaidCents += alloc.amountCents;
    }
  }

  const netPaidCents = Math.max(0, amountPaidCents - amountRefundedCents);
  const outstandingCents = Math.max(0, totalQuotedCents - netPaidCents);

  return {
    currency: accepted?.currency || "GHS",
    totalQuotedCents,
    depositRequiredCents,
    amountPaidCents,
    amountRefundedCents,
    netPaidCents,
    outstandingCents,
    depositSatisfied: netPaidCents >= depositRequiredCents,
    fullyPaid: totalQuotedCents > 0 && netPaidCents >= totalQuotedCents,
  };
}

/**
 * Reconciles a customer deposit/balance/full payment or refund against an ImportRequest.
 * Never edits historical payment records; refunds are appended as REFUND allocations.
 */
export async function recordImportRequestPayment(params: {
  importRequestId: string;
  allocationType: "DEPOSIT" | "BALANCE" | "FULL" | "REFUND";
  amountCents: number;
  currency?: string;
  method: "MOBILE_MONEY" | "BANK_TRANSFER" | "CASH" | "PAYSTACK" | "CARD" | "MOCK";
  reference?: string | null;
  evidenceUrl?: string | null;
  notes?: string | null;
  reconciledById?: string | null;
  allowOverpayment?: boolean;
}) {
  if (params.amountCents <= 0) {
    throw new DomainError("Payment amount must be greater than zero.", 400);
  }

  return prisma.$transaction(async (tx) => {
    const req = await tx.importRequest.findUnique({
      where: { id: params.importRequestId },
      include: {
        quotations: { where: { status: "ACCEPTED" }, orderBy: { version: "desc" }, take: 1 },
        paymentAllocations: { where: { status: "CONFIRMED" } },
      },
    });
    if (!req) throw new DomainError("Import request not found.", 404);
    const accepted = req.quotations[0] || null;

    const quoteCurrency = accepted?.currency || "GHS";
    const currency = params.currency || quoteCurrency;
    if (accepted && currency !== quoteCurrency) {
      throw new DomainError(
        `Payment currency (${currency}) must match accepted quotation currency (${quoteCurrency}).`,
        400,
        "CURRENCY_MISMATCH"
      );
    }

    const totalQuotedCents = accepted?.totalCents ?? 0;
    const depositRequiredCents = accepted?.depositAmountCents ?? 0;
    let amountPaidCents = 0;
    let amountRefundedCents = 0;
    for (const alloc of req.paymentAllocations) {
      if (alloc.currency !== currency) {
        throw new DomainError(
          "Existing payment allocations use a different currency; manual reconciliation required.",
          400,
          "CURRENCY_MISMATCH"
        );
      }
      if (alloc.allocationType === "REFUND") amountRefundedCents += alloc.amountCents;
      else amountPaidCents += alloc.amountCents;
    }
    const netPaidCents = Math.max(0, amountPaidCents - amountRefundedCents);
    const outstandingCents = Math.max(0, totalQuotedCents - netPaidCents);

    if (params.allocationType === "REFUND") {
      if (params.amountCents > netPaidCents) {
        throw new DomainError(
          `Refund exceeds net paid amount (${currency} ${(netPaidCents / 100).toFixed(2)}).`,
          400,
          "REFUND_EXCEEDS_NET_PAID"
        );
      }
    } else {
      if (!accepted) {
        throw new DomainError(
          "An accepted quotation is required before recording customer payments.",
          400,
          "NO_ACCEPTED_QUOTATION"
        );
      }
      if (!params.allowOverpayment && params.amountCents > outstandingCents) {
        throw new DomainError(
          `Payment amount exceeds outstanding balance (${currency} ${(outstandingCents / 100).toFixed(2)}).`,
          400,
          "OVERPAYMENT_BLOCKED"
        );
      }
    }

    const allocation = await tx.customerPaymentAllocation.create({
      data: {
        importRequestId: req.id,
        importQuotationId: accepted?.id ?? null,
        allocationType: params.allocationType,
        amountCents: params.amountCents,
        currency,
        method: params.method,
        reference: params.reference ?? null,
        evidenceUrl: params.evidenceUrl
          ? validateSafeExternalUrl(params.evidenceUrl)
          : null,
        status: "CONFIRMED",
        reconciledById: params.reconciledById ?? null,
        notes: params.notes ?? null,
      },
    });

    const newNetPaid =
      params.allocationType === "REFUND"
        ? Math.max(0, netPaidCents - params.amountCents)
        : netPaidCents + params.amountCents;

    let nextStatus = req.status;
    if (
      params.allocationType !== "REFUND" &&
      req.status === "AWAITING_DEPOSIT" &&
      newNetPaid >= depositRequiredCents
    ) {
      nextStatus = "CONFIRMED";
    } else if (
      params.allocationType !== "REFUND" &&
      req.status === "AWAITING_BALANCE" &&
      accepted &&
      newNetPaid >= accepted.totalCents
    ) {
      nextStatus = "READY_FOR_FULFILMENT";
    } else if (params.allocationType === "REFUND" && req.status === "REFUND_PENDING") {
      nextStatus = "REFUNDED";
    }

    if (nextStatus !== req.status) {
      // Only apply if transition is allowed; otherwise keep status but record payment.
      const allowed = IMPORT_REQUEST_TRANSITIONS[req.status] || [];
      if (allowed.includes(nextStatus)) {
        await tx.importRequest.update({ where: { id: req.id }, data: { status: nextStatus } });
      } else {
        nextStatus = req.status;
      }
    }

    await tx.importRequestActivity.create({
      data: {
        importRequestId: req.id,
        actorId: params.reconciledById ?? null,
        actorType: params.reconciledById ? "STAFF" : "WEBHOOK",
        action: `PAYMENT_${params.allocationType}`,
        previousStatus: req.status,
        newStatus: nextStatus,
        message: `${params.allocationType} of ${currency} ${(params.amountCents / 100).toFixed(2)} recorded via ${params.method}${params.reference ? ` (ref: ${params.reference})` : ""}.`,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: params.reconciledById ?? null,
        action: `IMPORT_PAYMENT_${params.allocationType}`,
        entityType: "CustomerPaymentAllocation",
        entityId: allocation.id,
        detailsJson: JSON.stringify({
          requestNumber: req.requestNumber,
          amountCents: params.amountCents,
          method: params.method,
          reference: params.reference,
        }),
      },
    });

    if (req.customerId || req.guestEmail) {
      await tx.notification.create({
        data: {
          userId: req.customerId,
          email: req.guestEmail,
          type: "PAYMENT_CONFIRMED",
          title: `Payment recorded for ${req.requestNumber}`,
          message: `Your ${params.allocationType.toLowerCase()} payment of ${currency} ${(params.amountCents / 100).toFixed(2)} has been confirmed.`,
          linkUrl: "/account?tab=imports",
        },
      });
    }

    return { allocation, nextStatus, newNetPaid };
  });
}


export async function getImportRequestForGuest(params: { requestNumber: string; accessToken: string }) {
  const req = await prisma.importRequest.findUnique({
    where: { requestNumber: params.requestNumber.trim() },
    include: {
      lines: true,
      quotations: { orderBy: { version: "desc" } },
      activities: { orderBy: { createdAt: "desc" }, take: 30 },
      paymentAllocations: { where: { status: "CONFIRMED" }, orderBy: { paidAt: "desc" } },
      importListing: { select: { id: true, title: true, slug: true } },
    },
  });
  if (!req || !req.accessTokenHash) {
    throw new DomainError("Import request not found.", 404);
  }
  const ok = req.accessTokenHash === hashToken(params.accessToken);
  if (!ok) throw new DomainError("Invalid tracking token.", 403);
  const balance = await getImportRequestBalanceSummary(req.id);
  return { ...req, balance };
}

export async function claimImportRequestToAccount(params: { requestNumber: string; accessToken: string; customerId: string }) {
  return prisma.$transaction(async (tx) => {
    const req = await tx.importRequest.findUnique({ where: { requestNumber: params.requestNumber.trim() } });
    if (!req || !req.accessTokenHash) throw new DomainError("Import request not found.", 404);
    if (req.accessTokenHash !== hashToken(params.accessToken)) throw new DomainError("Invalid tracking token.", 403);
    if (req.customerId && req.customerId !== params.customerId) {
      throw new DomainError("This request is already linked to a different account.", 409);
    }
    const updated = await tx.importRequest.update({
      where: { id: req.id },
      data: { customerId: params.customerId, accessTokenHash: null },
    });
    await tx.importRequestActivity.create({
      data: {
        importRequestId: req.id,
        actorId: params.customerId,
        actorType: "CUSTOMER",
        action: "REQUEST_CLAIMED",
        previousStatus: req.status,
        newStatus: req.status,
        message: "Guest import request was linked to a customer account.",
      },
    });
    return updated;
  });
}
