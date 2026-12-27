import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { listPublicImportListings } from "@/lib/services/import-requests";
import { ImportListingCard } from "@/components/ImportListingCard";
import { EmptyState } from "@/components/storefront/Skeletons";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ImportListingsPage() {
  const [listings, user] = await Promise.all([
    listPublicImportListings(),
    getCurrentUser(),
  ]);

  const serialized = listings.map((l) => ({
    ...l,
    requestDeadline: l.requestDeadline ? l.requestDeadline.toISOString() : null,
    estimatedArrivalStart: l.estimatedArrivalStart
      ? l.estimatedArrivalStart.toISOString()
      : null,
    estimatedArrivalEnd: l.estimatedArrivalEnd
      ? l.estimatedArrivalEnd.toISOString()
      : null,
  }));

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-5 border-b border-border pb-8 md:flex-row md:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-preorder">
            Consolidated Import Drop
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight text-foreground">
            Available for Import
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Submit a request for open listings below. You are never charged
            immediately—we send a formal GH₵ quotation with deposit details first.
          </p>
        </div>
        <Link
          href="/request-import"
          className={cn(buttonVariants({ variant: "default" }), "shrink-0")}
        >
          Custom Sourcing <ArrowRight className="size-3.5" />
        </Link>
      </div>

      {serialized.length === 0 ? (
        <div className="mt-10">
          <EmptyState
            title="No open import listings right now"
            description="Submit a custom sourcing request with a link or description and our team will prepare a formal GH₵ quotation."
            action={
              <Link href="/request-import" className={cn(buttonVariants())}>
                Request a Product
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {serialized.map((l) => (
            <ImportListingCard
              key={l.id}
              listing={l}
              isSignedIn={Boolean(user)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
