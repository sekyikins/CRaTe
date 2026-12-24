import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "./auth";
import { InsufficientStockError } from "./services/inventory";

export function handleApiError(err: unknown) {
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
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
  const message = err instanceof Error ? err.message : "Internal server error";
  return NextResponse.json({ error: message }, { status: 400 });
}
