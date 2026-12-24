import { NextResponse } from "next/server";
import { getProductBySlug } from "@/lib/services/catalogue";
import { handleApiError } from "@/lib/api-utils";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const product = await getProductBySlug(slug);
    if (!product || product.publicationStatus !== "PUBLISHED") {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    return NextResponse.json({ product });
  } catch (err) {
    return handleApiError(err);
  }
}
