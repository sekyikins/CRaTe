import Link from "next/link";
import { notFound } from "next/navigation";
import { getStoreConfig } from "@/lib/config";
import { getProductBySlug, listStorefrontProducts } from "@/lib/services/catalogue";
import { ProductDetailClient } from "@/components/ProductDetailClient";
import { ProductCard } from "@/components/ProductCard";
import { ShareButtons } from "@/components/ShareButtons";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [product, config] = await Promise.all([
    getProductBySlug(slug),
    getStoreConfig(),
  ]);

  if (!product || product.publicationStatus !== "PUBLISHED") {
    notFound();
  }

  const related = (
    await listStorefrontProducts({
      categorySlug: product.category?.slug,
      limit: 5,
    })
  )
    .filter((p) => p.id !== product.id)
    .slice(0, 4);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
        <div className="text-xs text-zinc-500 flex items-center gap-1.5">
          <Link href="/shop" className="hover:underline">Shop</Link>
          <span>/</span>
          {product.category && (
            <>
              <Link href={`/categories/${product.category.slug}`} className="hover:underline">
                {product.category.name}
              </Link>
              <span>/</span>
            </>
          )}
          <span className="text-zinc-900 font-medium">{product.name}</span>
        </div>
        <ShareButtons title={product.name} path={`/products/${product.slug}`} />
      </div>

      <ProductDetailClient
        product={product}
        preordersGloballyEnabled={config.preordersEnabled}
      />

      {related.length > 0 && (
        <section className="mt-16 border-t border-stone-200 pt-10">
          <h2 className="text-xl font-bold text-zinc-900">
            Related &amp; Recommended Products
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
