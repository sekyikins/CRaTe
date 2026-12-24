import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { listStorefrontProducts } from "@/lib/services/catalogue";
import { ProductCard } from "@/components/ProductCard";

export const dynamic = "force-dynamic";

export default async function CategoryDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const category = await prisma.productCategory.findUnique({
    where: { slug },
  });
  if (!category || !category.isActive) {
    notFound();
  }

  const products = await listStorefrontProducts({ categorySlug: slug });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="text-xs text-zinc-500 mb-4">
        <Link href="/categories" className="hover:underline">Categories</Link> /{" "}
        <span className="text-zinc-900 font-medium">{category.name}</span>
      </div>
      <h1 className="text-3xl font-bold tracking-tight text-zinc-900">
        {category.name}
      </h1>
      {category.description && (
        <p className="mt-2 max-w-2xl text-sm text-zinc-600">
          {category.description}
        </p>
      )}

      {products.length === 0 ? (
        <p className="mt-12 text-sm text-zinc-500">
          No published products in this category yet.
        </p>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}
