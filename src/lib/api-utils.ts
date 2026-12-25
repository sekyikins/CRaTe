import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "./auth";
import { InsufficientStockError } from "./services/inventory";

export class DomainError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status = 400, code?: string) {
    super(message);
    this.name = "DomainError";
    this.status = status;
    this.code = code;
  }
}

export function handleApiError(err: unknown) {
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof DomainError) {
    return NextResponse.json(
      { error: err.message, ...(err.code ? { code: err.code } : {}) },
      { status: err.status }
    );
  }
  if (err instanceof InsufficientStockError) {
    return NextResponse.json(
      {
        error: err.message,
        code: "INSUFFICIENT_STOCK",
        productId: err.productId,
        variantId: err.variantId,
        available: err.available,
      },
      { status: 409 }
    );
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      { error: "Validation failed", details: err.flatten() },
      { status: 400 }
    );
  }

  // Never expose raw Prisma errors or stack traces to clients
  const maybePrisma = err as { code?: string; name?: string; message?: string };
  if (
    maybePrisma?.name?.startsWith("Prisma") ||
    (typeof maybePrisma?.code === "string" && /^P\d{4}$/.test(maybePrisma.code))
  ) {
    console.error("[Database Error]", maybePrisma.code, maybePrisma.message);
    if (maybePrisma.code === "P2002") {
      return NextResponse.json(
        { error: "A record with that unique value already exists." },
        { status: 409 }
      );
    }
    if (maybePrisma.code === "P2025") {
      return NextResponse.json(
        { error: "The requested record was not found." },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { error: "A database error occurred while processing your request." },
      { status: 500 }
    );
  }

  if (err instanceof Error && err.message && err.message.length < 220) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }

  console.error("[Unhandled API Error]", err);
  return NextResponse.json(
    { error: "An unexpected server error occurred." },
    { status: 500 }
  );
}
