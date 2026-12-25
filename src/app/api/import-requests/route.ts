import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { createImportRequest } from "@/lib/services/import-requests";
import { handleApiError } from "@/lib/api-utils";
import { checkRateLimit } from "@/lib/security";

const createRequestSchema = z.object({
  sourceType: z.enum(["ADVERTISED_LISTING", "CUSTOM"]).default("CUSTOM"),
  importListingId: z.string().nullable().optional(),
  guestName: z.string().max(120).nullable().optional(),
  guestEmail: z.string().email().nullable().optional(),
  guestPhone: z.string().max(30).nullable().optional(),
  customerNotes: z.string().max(2000).nullable().optional(),
  lines: z
    .array(
      z.object({
        productId: z.string().nullable().optional(),
        productVariantId: z.string().nullable().optional(),
        description: z.string().min(2).max(500),
        productUrl: z.string().max(1000).nullable().optional(),
        referenceImages: z.array(z.string().max(1000)).max(5).optional(),
        specifications: z.record(z.string()).optional(),
        requestedQuantity: z.number().int().min(1).max(1000),
      })
    )
    .min(1)
    .max(20),
});

export async function POST(request: Request) {
  try {
    const ip = request.headers.get("x-forwarded-for") || "local";
    const rl = checkRateLimit({
      key: `import-req:${ip}`,
      limit: 30,
      windowMs: 15 * 60 * 1000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please wait before submitting again." },
        { status: 429 }
      );
    }

    const body = createRequestSchema.parse(await request.json());
    const user = await getCurrentUser();

    const result = await createImportRequest({
      customerId: user?.id ?? null,
      guestName: user ? user.fullName : body.guestName,
      guestEmail: user ? user.email : body.guestEmail,
      guestPhone: user ? user.phone : body.guestPhone,
      sourceType: body.sourceType,
      importListingId: body.importListingId ?? null,
      customerNotes: body.customerNotes ?? null,
      lines: body.lines,
    });

    return NextResponse.json(
      {
        importRequest: result.request,
        guestAccessToken: result.guestAccessToken,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
