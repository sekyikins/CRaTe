import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getImportRequestForGuest, claimImportRequestToAccount } from "@/lib/services/import-requests";
import { getCurrentUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/security";

const schema = z.object({
  requestNumber: z.string().min(3),
  accessToken: z.string().min(10),
  action: z.enum(["lookup", "claim"]).default("lookup"),
});

export async function POST(request: Request) {
  try {
    const ip = request.headers.get("x-forwarded-for") || "local";
    const limit = checkRateLimit({ key: `import-lookup:${ip}`, limit: 30, windowMs: 15 * 60 * 1000 });
    if (!limit.allowed) return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });

    const body = schema.parse(await request.json());
    if (body.action === "claim") {
      const user = await getCurrentUser();
      if (!user) return NextResponse.json({ error: "Sign in to link this request to your account." }, { status: 401 });
      const updated = await claimImportRequestToAccount({
        requestNumber: body.requestNumber,
        accessToken: body.accessToken,
        customerId: user.id,
      });
      return NextResponse.json({ ok: true, request: { id: updated.id, requestNumber: updated.requestNumber, status: updated.status } });
    }

    const req = await getImportRequestForGuest({ requestNumber: body.requestNumber, accessToken: body.accessToken });
    return NextResponse.json({ importRequest: req });
  } catch (err) {
    return handleApiError(err);
  }
}
