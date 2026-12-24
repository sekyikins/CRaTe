import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { listStorefrontProducts } from "@/lib/services/catalogue";
import { ProductCard } from "@/components/ProductCard";

export const dynamic = "force-dynamic";

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<{
    category?: string;
    brand?: string;
    sort?: string;
    inStock?: string;
    q?: string;
  }>;
}) {
  const params = await searchParams;
  const sort = (params.sort as
    | "newest"
    | "price_asc"
    | "price_desc"
    | "featured"
    | undefined) || "newest";

  const [products, categories, brands] = await Promise.all([
    listStorefrontProducts({
      q: params.q,
      categorySlug: params.category,
      brandSlug: params.brand,
      inStockOnly: params.inStock === "true",
      sort,
    }),
    prisma.productCategory.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.brand.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-stone-200 pb-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900">
            Shop All Products
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            {products.length} product{products.length === 1 ? "" : "s"} found
          </p>
        </div>

        <form className="flex flex-wrap items-center gap-2" method="GET" action="/shop">
          <input
            type="text"
            name="q"
            defaultValue={params.q || ""}
            placeholder="Filter by keyword..."
            className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
          />
          <select
            name="category"
            defaultValue={params.category || ""}
            className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>{c.name}</option>
            ))}
          </select>
          <select
            name="brand"
            defaultValue={params.brand || ""}
            className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="">All Brands</option>
            {brands.map((b) => (
              <option key={b.id} value={b.slug}>{b.name}</option>
            ))}
          </select>
          <select
            name="sort"
            defaultValue={sort}
            className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="newest">Newest</option>
            <option value="featured">Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
          <label className="inline-flex items-center gap-1.5 text-xs text-zinc-700 px-2">
            <input
              type="checkbox"
              name="inStock"
              value="true"
              defaultChecked={params.inStock === "true"}
            />
            In stock / Preorder
          </label>
          <button
            type="submit"
            className="rounded-lg bg-zinc-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-zinc-800"
          >
            Apply
          </button>
          {(params.q || params.category || params.brand || params.inStock) && (
            <Link
              href="/shop"
              className="text-xs font-medium text-zinc-500 hover:text-zinc-900 px-2"
            >
              Reset
            </Link>
          )}
        </form>
      </div>

      {products.length === 0 ? (
        <div className="mt-16 text-center">
          <p className="text-zinc-600">No products match your selected filters.</p>
          <Link
            href="/shop"
            className="mt-4 inline-block rounded-full bg-zinc-900 px-5 py-2 text-sm font-medium text-white"
          >
            Clear Filters
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
