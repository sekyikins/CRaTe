import Link from "next/link";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const categories = await prisma.productCategory.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    include: { _count: { select: { products: true } } },
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold tracking-tight text-foreground">
        Product Categories
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Explore our physical product lines by collection.
      </p>

      <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {categories.map((cat) => (
          <Link
            key={cat.id}
            href={`/categories/${cat.slug}`}
            className="group overflow-hidden rounded-none border border-border bg-white transition hover:border-zinc-400 hover:shadow-md"
          >
            <div className="aspect-4/3 bg-secondary overflow-hidden">
              {cat.imageUrl && (
                <img
                  src={cat.imageUrl}
                  alt={cat.name}
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
              )}
            </div>
            <div className="p-5">
              <h2 className="text-lg font-semibold text-foreground">{cat.name}</h2>
              {cat.description && (
                <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                  {cat.description}
                </p>
              )}
              <p className="mt-3 text-xs font-semibold text-foreground">
                {cat._count.products} product{cat._count.products === 1 ? "" : "s"} &rarr;
              </p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
