export function ProductCardSkeleton() {
  return (
    <div className="flex flex-col">
      <div className="aspect-3/4 w-full skeleton-shimmer" />
      <div className="mt-3 space-y-2">
        <div className="h-3.5 w-3/4 skeleton-shimmer" />
        <div className="h-3.5 w-1/3 skeleton-shimmer" />
      </div>
    </div>
  );
}

export function ProductGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4 lg:gap-x-6">
      {Array.from({ length: count }).map((_, i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="border border-hairline bg-white px-6 py-16 text-center">
      <h3 className="font-display text-lg font-semibold tracking-tight text-ink">
        {title}
      </h3>
      <p className="mx-auto mt-2 max-w-md text-sm text-charcoal">
        {description}
      </p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
