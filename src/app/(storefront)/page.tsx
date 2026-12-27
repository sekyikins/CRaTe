import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { listStorefrontProducts } from "@/lib/services/catalogue";
import { listPublicImportListings } from "@/lib/services/import-requests";
import { ProductCard } from "@/components/ProductCard";
import { SplitHero } from "@/components/storefront/SplitHero";
import { ShopTheLook, type LookbookItem } from "@/components/storefront/ShopTheLook";
import { HomeTrackingBar } from "@/components/storefront/HomeTrackingBar";
import { Reveal } from "@/components/motion/Reveal";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [products, categories, importListings] = await Promise.all([
    listStorefrontProducts({ sort: "featured", limit: 8 }),
    prisma.productCategory.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      include: { _count: { select: { products: true } } },
    }),
    listPublicImportListings(),
  ]);

  const cardProducts = products.map((p) => ({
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
  }));

  const readyHeroImg =
    categories[0]?.imageUrl ||
    cardProducts[0]?.primaryImage ||
    "https://images.unsplash.com/photo-1593062096033-9a26b09da705?auto=format&fit=crop&w=1200&q=80";
  const importHeroImg =
    importListings[0]?.images[0] ||
    categories[1]?.imageUrl ||
    "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=1200&q=80";

  const lookbookItems: LookbookItem[] = cardProducts.slice(0, 3).map((p, idx) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    effectivePriceCents: p.effectivePriceCents,
    currency: p.currency,
    primaryImage: p.primaryImage,
    totalAvailable: p.totalAvailable,
    defaultVariantId:
      p.productType === "VARIANT" ? p.variants?.[0]?.id ?? null : null,
    productType: p.productType,
    topPct: idx === 0 ? 44 : idx === 1 ? 62 : 34,
    leftPct: idx === 0 ? 32 : idx === 1 ? 64 : 74,
  }));

  const galleryImages = cardProducts
    .filter((p) => Boolean(p.primaryImage))
    .slice(0, 5);

  return (
    <div>
      {/* 1. Split Editorial Hero */}
      <SplitHero
        left={{
          title: "Ready Stock",
          subtitle: "Curated Essentials · Ships From Ghana",
          href: "/shop?availability=in-stock",
          imageUrl: readyHeroImg,
          cta: "Shop In Stock",
        }}
        right={{
          title: "Import Drop",
          subtitle: "Consolidated Sourcing · Request Now",
          href: "/import",
          imageUrl: importHeroImg,
          cta: "Explore Pre-Orders",
        }}
      />

      {/* 2. Real Category Strip */}
      {categories.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="mb-6 flex items-end justify-between">
            <h2 className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-[#6B6B66]">
              Browse by Collection
            </h2>
            <Link
              href="/categories"
              className="text-xs font-semibold uppercase tracking-widest text-ink hover:underline"
            >
              All Categories
            </Link>
          </div>
          <div className="flex gap-5 overflow-x-auto pb-2 no-scrollbar lg:grid lg:grid-cols-4 lg:gap-6">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/categories/${cat.slug}`}
                className="group flex min-w-50 lg:min-w-0 flex-col gap-3"
              >
                <div className="aspect-4/3 w-full overflow-hidden bg-[#EFEFEC]">
                  {cat.imageUrl && (
                    <img
                      src={cat.imageUrl}
                      alt={cat.name}
                      className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                    />
                  )}
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="font-display text-sm font-semibold uppercase tracking-wider text-ink group-hover:underline">
                    {cat.name}
                  </span>
                  <span className="tabular-nums text-xs text-[#6B6B66]">
                    {cat._count.products}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 3. Shop the Drop — Featured Product Grid */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col justify-between gap-4 border-b border-hairline pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6B6B66]">
              Curated Catalogue
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight text-ink">
              Shop the Drop
            </h2>
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold uppercase tracking-widest">
            <Link
              href="/shop?availability=in-stock"
              className="text-stock hover:underline"
            >
              In Stock
            </Link>
            <Link href="/import" className="text-preorder hover:underline">
              Pre-Order
            </Link>
            <Link
              href="/shop"
              className="inline-flex items-center gap-1 text-ink hover:underline"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4 lg:gap-x-6">
          {cardProducts.slice(0, 4).map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* 4. Open Import Listings Preview (only if published listings exist) */}
      {importListings.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="border border-hairline bg-white p-6 sm:p-10">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-preorder">
                  Available for Consolidated Import
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold uppercase tracking-tight text-ink">
                  Open Pre-Order Drop
                </h2>
              </div>
              <Link
                href="/import"
                className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-ink hover:underline"
              >
                All Import Listings <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {importListings.slice(0, 3).map((l) => (
                <Link
                  key={l.id}
                  href="/import"
                  className="group flex gap-4 border border-hairline p-3 hover:border-ink transition"
                >
                  <div className="h-24 w-20 shrink-0 bg-[#EFEFEC] overflow-hidden">
                    {l.images[0] && (
                      <img
                        src={l.images[0]}
                        alt={l.title}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="flex flex-col justify-between min-w-0">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-widest text-preorder">
                        Import Request
                      </span>
                      <h3 className="mt-0.5 text-sm font-medium text-ink line-clamp-2 group-hover:underline">
                        {l.title}
                      </h3>
                    </div>
                    <p className="tabular-nums text-xs text-[#6B6B66]">
                      Est. {formatMoney(l.indicativePriceCents, l.currency)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 5. Complete the Edit Interactive Lookbook */}
      <ShopTheLook heroImage={readyHeroImg} items={lookbookItems} />

      {/* 6. Approved Product Photography Strip */}
      {galleryImages.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="mb-6 flex items-end justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6B6B66]">
                Studio &amp; Detail Archive
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold uppercase tracking-tight text-ink">
                Closer Look
              </h2>
            </div>
            <span className="text-[11px] uppercase tracking-wider text-[#6B6B66]">
              Approved product imagery
            </span>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
            {galleryImages.map((item) => (
              <Link
                key={item.id}
                href={`/products/${item.slug}`}
                className="group relative aspect-3/4 w-56 shrink-0 overflow-hidden bg-[#EFEFEC] sm:w-64"
              >
                {item.primaryImage && (
                  <img
                    src={item.primaryImage}
                    alt={item.name}
                    className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                  />
                )}
                <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/70 to-transparent p-4 text-white">
                  <p className="text-xs font-medium">{item.name}</p>
                  <p className="tabular-nums text-[11px] text-white/80">
                    {formatMoney(item.effectivePriceCents, item.currency)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 7. How Importation Works + Track Your Order */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="border-t border-hairline pt-14 grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6B6B66]">
              How Pre-Order &amp; Sourcing Works
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight text-ink">
              Three Transparent Steps
            </h2>
            <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-3">
              <div>
                <p className="tabular-nums font-display text-2xl font-bold text-ink">
                  01
                </p>
                <h3 className="mt-2 text-sm font-semibold uppercase tracking-wider text-ink">
                  Reserve or Request
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#6B6B66]">
                  Choose an open import listing or submit a custom link. We send a
                  formal GH₵ quotation before any payment.
                </p>
              </div>
              <div>
                <p className="tabular-nums font-display text-2xl font-bold text-ink">
                  02
                </p>
                <h3 className="mt-2 text-sm font-semibold uppercase tracking-wider text-ink">
                  Follow Your Batch
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#6B6B66]">
                  Once confirmed, track recorded milestones inside your CRaTe
                  account from sourcing through arrival in Ghana.
                </p>
              </div>
              <div>
                <p className="tabular-nums font-display text-2xl font-bold text-ink">
                  03
                </p>
                <h3 className="mt-2 text-sm font-semibold uppercase tracking-wider text-ink">
                  Collect or Receive
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#6B6B66]">
                  We notify you upon inspection and arrival so you can arrange
                  collection or local delivery.
                </p>
              </div>
            </div>
            <div className="mt-8">
              <Link
                href="/request-import"
                className="inline-flex items-center gap-2 border border-ink px-6 py-3 text-xs font-semibold uppercase tracking-widest text-ink hover:bg-ink hover:text-white transition"
              >
                Request a Custom Product <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col justify-center border-t lg:border-t-0 lg:border-l border-hairline pt-10 lg:pt-0 lg:pl-12">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6B6B66]">
              Order &amp; Request Lookup
            </p>
            <h3 className="mt-1 font-display text-xl font-bold uppercase tracking-tight text-ink">
              Track Your Order
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#6B6B66]">
              Enter your order or import request reference to jump to your
              verified timeline inside your account.
            </p>
            <HomeTrackingBar />
          </div>
        </div>
      </section>
    </div>
  );
}
