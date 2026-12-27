import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { listStorefrontProducts } from "@/lib/services/catalogue";
import { listPublicImportListings } from "@/lib/services/import-requests";
import { getCurrentUser } from "@/lib/auth";
import { ProductCard } from "@/components/ProductCard";
import { ImportListingCard } from "@/components/ImportListingCard";
import {
  AvailabilityToggle,
  type AvailabilityFilterValue,
} from "@/components/storefront/AvailabilityToggle";
import { EmptyState, ProductGridSkeleton } from "@/components/storefront/Skeletons";

export const dynamic = "force-dynamic";

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<{
    category?: string;
    brand?: string;
    sort?: string;
    inStock?: string;
    availability?: string;
    q?: string;
  }>;
}) {
  const params = await searchParams;
  const availability: AvailabilityFilterValue =
    params.availability === "in-stock" || params.inStock === "true"
      ? "in-stock"
      : params.availability === "preorder"
      ? "preorder"
      : "all";

  const sort =
    (params.sort as "newest" | "price_asc" | "price_desc" | "featured" | undefined) ||
    "newest";

  const [products, categories, brands, importListings, user] = await Promise.all([
    listStorefrontProducts({
      q: params.q,
      categorySlug: params.category,
      brandSlug: params.brand,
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
    listPublicImportListings(),
    getCurrentUser(),
  ]);

  const cardProducts = products
    .map((p) => ({
      ...p,
      secondaryImage: p.images[1]?.url || null,
      variants: p.variants.map((v) => ({
        id: v.id,
        title: v.title,
        imageUrl: v.imageUrl,
        availableQty: v.inventoryItems.reduce(
          (s, i) => s + Math.max(0, i.stockQty - i.reservedQty - i.damagedQty),
          0
        ),
      })),
    }))
    .filter((p) => {
      if (availability === "in-stock") return p.totalAvailable > 0;
      if (availability === "preorder") return p.availabilityStatus === "PREORDER";
      return true;
    });

  const showImportSection = availability === "all" || availability === "preorder";
  const filteredListings = params.q
    ? importListings.filter((l) =>
        l.title.toLowerCase().includes(params.q!.toLowerCase())
      )
    : importListings;

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-6 border-b border-hairline pb-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6B6B66]">
              CRaTe Catalogue
            </p>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight text-ink">
              {availability === "in-stock"
                ? "In Stock Now"
                : availability === "preorder"
                ? "Pre-Order & Imports"
                : "Shop All"}
            </h1>
          </div>

          <Suspense fallback={<div className="h-9 w-64 skeleton-shimmer" />}>
            <AvailabilityToggle value={availability} basePath="/shop" />
          </Suspense>
        </div>

        {/* Category Pills + Filter Form */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            <Link
              href={availability === "all" ? "/shop" : `/shop?availability=${availability}`}
              className={`shrink-0 border px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-widest transition ${
                !params.category
                  ? "border-ink bg-ink text-white"
                  : "border-hairline bg-white text-[#6B6B66] hover:text-ink"
              }`}
            >
              All
            </Link>
            {categories.map((c) => {
              const active = params.category === c.slug;
              const q = new URLSearchParams();
              q.set("category", c.slug);
              if (availability !== "all") q.set("availability", availability);
              return (
                <Link
                  key={c.id}
                  href={`/shop?${q.toString()}`}
                  className={`shrink-0 border px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-widest transition ${
                    active
                      ? "border-ink bg-ink text-white"
                      : "border-hairline bg-white text-[#6B6B66] hover:text-ink"
                  }`}
                >
                  {c.name}
                </Link>
              );
            })}
          </div>

          <form className="flex flex-wrap items-center gap-2" method="GET" action="/shop">
            {availability !== "all" && (
              <input type="hidden" name="availability" value={availability} />
            )}
            {params.category && (
              <input type="hidden" name="category" value={params.category} />
            )}
            <select
              name="brand"
              defaultValue={params.brand || ""}
              className="border border-hairline bg-white px-3 py-1.5 text-xs uppercase tracking-wider text-ink"
            >
              <option value="">All Brands</option>
              {brands.map((b) => (
                <option key={b.id} value={b.slug}>
                  {b.name}
                </option>
              ))}
            </select>
            <select
              name="sort"
              defaultValue={sort}
              className="border border-hairline bg-white px-3 py-1.5 text-xs uppercase tracking-wider text-ink"
            >
              <option value="newest">Newest</option>
              <option value="featured">Featured</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
            <button
              type="submit"
              className="bg-ink px-4 py-1.5 text-xs font-medium uppercase tracking-widest text-white hover:bg-ink/90"
            >
              Apply
            </button>
          </form>
        </div>
      </div>

      {/* Ready Stock / Store Products Grid */}
      <Suspense fallback={<ProductGridSkeleton count={4} />}>
        {cardProducts.length > 0 ? (
          <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4 lg:gap-x-6">
            {cardProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : !showImportSection || filteredListings.length === 0 ? (
          <div className="mt-10">
            <EmptyState
              title="No matching pieces found"
              description="Try clearing your filters or submit a custom sourcing request for items not yet in our catalogue."
              action={
                <div className="flex flex-wrap justify-center gap-3">
                  <Link
                    href="/shop"
                    className="bg-ink px-6 py-2.5 text-xs font-semibold uppercase tracking-widest text-white"
                  >
                    Clear Filters
                  </Link>
                  <Link
                    href="/request-import"
                    className="border border-ink px-6 py-2.5 text-xs font-semibold uppercase tracking-widest text-ink"
                  >
                    Request a Product
                  </Link>
                </div>
              }
            />
          </div>
        ) : null}
      </Suspense>

      {/* Published Import Listings (only under All / Pre-Order) */}
      {showImportSection && filteredListings.length > 0 && (
        <section className="mt-16 border-t border-hairline pt-12">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-preorder">
                Consolidated Import Requests
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold uppercase tracking-tight text-ink">
                Available for Pre-Order
              </h2>
            </div>
            <Link
              href="/request-import"
              className="text-xs font-semibold uppercase tracking-widest text-ink underline underline-offset-4"
            >
              Need something else? Custom Sourcing
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredListings.map((l) => (
              <ImportListingCard
                key={l.id}
                listing={{
                  ...l,
                  requestDeadline: l.requestDeadline
                    ? l.requestDeadline.toISOString()
                    : null,
                  estimatedArrivalStart: l.estimatedArrivalStart
                    ? l.estimatedArrivalStart.toISOString()
                    : null,
                  estimatedArrivalEnd: l.estimatedArrivalEnd
                    ? l.estimatedArrivalEnd.toISOString()
                    : null,
                }}
                isSignedIn={Boolean(user)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
