import Link from "next/link";
import { listStorefrontProducts } from "@/lib/services/catalogue";
import { ProductCard } from "@/components/ProductCard";

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const query = q?.trim() || "";
  const products = query
    ? await listStorefrontProducts({ q: query })
    : await listStorefrontProducts({ limit: 8 });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold tracking-tight text-foreground">
        {query ? `Search results for "${query}"` : "Search Catalogue"}
      </h1>

      <form action="/search" method="GET" className="mt-4 flex max-w-lg gap-2">
        <input
          type="search"
          name="q"
          defaultValue={query}
          placeholder="Search by product name, description, or SKU..."
          className="flex-1 rounded-none border border-border bg-white px-4 py-2 text-sm"
        />
        <button
          type="submit"
          className="rounded-none bg-foreground px-5 py-2 text-sm font-semibold text-white hover:bg-foreground/90"
        >
          Search
        </button>
      </form>

      <p className="mt-4 text-sm text-muted-foreground">
        {products.length} matching product{products.length === 1 ? "" : "s"}
      </p>

      {products.length === 0 ? (
        <div className="mt-10 rounded-none border border-border bg-white p-10 text-center">
          <p className="text-sm text-muted-foreground">
            No products matched &ldquo;{query}&rdquo;.
          </p>
          <Link
            href="/shop"
            className="mt-4 inline-block rounded-none bg-foreground px-5 py-2 text-sm font-medium text-white"
          >
            Browse All Products
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}
