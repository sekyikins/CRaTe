import Link from "next/link";
import { ArrowRight, ShieldCheck, Truck, RefreshCw, Layers } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { listStorefrontProducts } from "@/lib/services/catalogue";
import { ProductCard } from "@/components/ProductCard";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [featuredProducts, categories] = await Promise.all([
    listStorefrontProducts({ featured: true, limit: 4 }),
    prisma.productCategory.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      include: { _count: { select: { products: true } } },
    }),
  ]);

  return (
    <div>
      {/* Hero */}
      <section className="bg-zinc-950 text-white">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1 text-xs font-medium text-amber-400">
              Physical Commerce · Real-Time Inventory
            </span>
            <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl leading-tight">
              Tactile hardware &amp; everyday goods, built to endure.
            </h1>
            <p className="mt-5 max-w-2xl text-base sm:text-lg text-zinc-300">
              Explore precision-crafted workspace essentials, weatherproof carry,
              and architectural homewares—backed by concurrency-safe stock
              reservations, flexible delivery or collection, and transparent tracking.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/shop"
                className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-zinc-950 hover:bg-stone-200 transition"
              >
                Shop All Products
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/categories"
                className="inline-flex items-center gap-2 rounded-full border border-zinc-700 px-6 py-3 text-sm font-semibold text-white hover:bg-zinc-900 transition"
              >
                Browse Categories
              </Link>
            </div>
          </div>
          <div className="lg:col-span-5 grid grid-cols-2 gap-4">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
              <Layers className="h-5 w-5 text-amber-400" />
              <h3 className="mt-3 text-sm font-semibold">Live Stock Ledger</h3>
              <p className="mt-1 text-xs text-zinc-400">
                Real-time reservations prevent overselling at checkout.
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
              <Truck className="h-5 w-5 text-amber-400" />
              <h3 className="mt-3 text-sm font-semibold">Flexible Fulfilment</h3>
              <p className="mt-1 text-xs text-zinc-400">
                Configurable delivery zones or Click &amp; Collect counter pickup.
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
              <ShieldCheck className="h-5 w-5 text-amber-400" />
              <h3 className="mt-3 text-sm font-semibold">Verified Payments</h3>
              <p className="mt-1 text-xs text-zinc-400">
                Server-authoritative totals and idempotent webhook processing.
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
              <RefreshCw className="h-5 w-5 text-amber-400" />
              <h3 className="mt-3 text-sm font-semibold">30-Day Returns</h3>
              <p className="mt-1 text-xs text-zinc-400">
                Guided self-service return requests and tracked refunds.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Products */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-zinc-900">
              Featured Products
            </h2>
            <p className="mt-1 text-sm text-zinc-500">
              Signature releases currently in stock and ready for allocation.
            </p>
          </div>
          <Link
            href="/shop"
            className="text-sm font-semibold text-zinc-900 hover:underline inline-flex items-center gap-1"
          >
            View all <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {featuredProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-zinc-900">
              Shop by Category
            </h2>
            <p className="mt-1 text-sm text-zinc-500">
              Curated physical goods organized by environment.
            </p>
          </div>
          <Link
            href="/categories"
            className="text-sm font-semibold text-zinc-900 hover:underline inline-flex items-center gap-1"
          >
            All categories <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/categories/${cat.slug}`}
              className="group relative overflow-hidden rounded-2xl border border-stone-200 bg-zinc-900 aspect-[4/3] flex items-end p-5"
            >
              {cat.imageUrl && (
                <img
                  src={cat.imageUrl}
                  alt={cat.name}
                  className="absolute inset-0 h-full w-full object-cover opacity-70 transition duration-500 group-hover:scale-105 group-hover:opacity-60"
                />
              )}
              <div className="relative z-10 text-white">
                <h3 className="text-lg font-bold">{cat.name}</h3>
                <p className="text-xs text-zinc-200 mt-0.5">
                  {cat._count.products} product{cat._count.products === 1 ? "" : "s"}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
