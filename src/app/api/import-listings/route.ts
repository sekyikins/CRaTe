import { NextResponse } from "next/server";
import { listPublicImportListings } from "@/lib/services/import-requests";
import { handleApiError } from "@/lib/api-utils";

export async function GET() {
  try {
    const listings = await listPublicImportListings();
    return NextResponse.json({ listings });
  } catch (err) {
    return handleApiError(err);
  }
}
