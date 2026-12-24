import { NextResponse } from "next/server";
import { listStorefrontProducts } from "@/lib/services/catalogue";
import { handleApiError } from "@/lib/api-utils";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") || undefined;
    const categorySlug = searchParams.get("category") || undefined;
    const brandSlug = searchParams.get("brand") || undefined;
    const featured =
      searchParams.get("featured") === "true" ? true : undefined;
    const inStockOnly = searchParams.get("inStock") === "true";
    const sort = (searchParams.get("sort") as
      | "newest"
      | "price_asc"
      | "price_desc"
      | "featured"
      | null) || "newest";

    const products = await listStorefrontProducts({
      q,
      categorySlug,
      brandSlug,
      featured,
      inStockOnly,
      sort,
    });

    return NextResponse.json({ products });
  } catch (err) {
    return handleApiError(err);
  }
}
